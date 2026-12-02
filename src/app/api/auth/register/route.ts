import { NextResponse } from "next/server";
import { z } from "zod";
import type { FamilyRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getRegistrationAccessCode } from "@/lib/env";
import { hashPassword, setSessionCookie } from "@/lib/auth";
import { signSessionToken } from "@/lib/session-token";
import { apiError, timingSafeStringEqual } from "@/lib/security";
import { checkRateLimit, getClientIp, RATE_LIMITS } from "@/lib/rate-limit";

const registerSchema = z.object({
  email: z
    .string({ required_error: "Adres e-mail jest wymagany." })
    .trim()
    .toLowerCase()
    .email("Podaj prawidłowy adres e-mail.")
    .max(254, "Adres e-mail jest zbyt długi."),
  name: z
    .string({ required_error: "Imię jest wymagane." })
    .trim()
    .min(2, "Imię musi mieć co najmniej 2 znaki.")
    .max(80, "Imię może mieć maksymalnie 80 znaków."),
  password: z
    .string({ required_error: "Hasło jest wymagane." })
    .min(10, "Hasło musi mieć co najmniej 10 znaków.")
    .max(128, "Hasło może mieć maksymalnie 128 znaków."),
  accessOrInviteCode: z
    .string()
    .trim()
    .max(128, "Kod jest zbyt długi.")
    .optional()
    .default(""),
});

export async function POST(request: Request): Promise<NextResponse> {
  const ip = getClientIp(request);
  const rate = checkRateLimit(
    `register:${ip}`,
    RATE_LIMITS.REGISTER.limit,
    RATE_LIMITS.REGISTER.windowMs,
  );
  if (!rate.allowed) {
    console.warn(`[Security] Przekroczono limit rejestracji dla IP=${ip}`);
    return apiError(
      `Zbyt wiele prób rejestracji. Spróbuj ponownie za ${rate.retryAfterSeconds} s.`,
      429,
      { retryAfterSeconds: rate.retryAfterSeconds },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("Nieprawidłowy format danych JSON.", 400);
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? "Nieprawidłowe dane rejestracji.";
    return apiError(firstIssue, 400);
  }

  const { email, name, password, accessOrInviteCode } = parsed.data;

  try {
    const serverAccessCode = getRegistrationAccessCode();
    let assignedFamilyId: string | null = null;
    let assignedRole: FamilyRole | null = null;

    if (serverAccessCode !== null) {
      if (!accessOrInviteCode) {
        return apiError(
          "Wymagany jest kod dostępu serwera lub kod zaproszenia Rodziny.",
          403,
        );
      }

      const matchesServerCode = timingSafeStringEqual(accessOrInviteCode, serverAccessCode);
      if (!matchesServerCode) {
        const family = await prisma.family.findUnique({
          where: { inviteCode: accessOrInviteCode.toUpperCase() },
          select: { id: true },
        });

        if (!family) {
          console.warn(`[Security] Nieudana weryfikacja kodu rejestracji dla IP=${ip}`);
          return apiError(
            "Nieprawidłowy kod dostępu serwera lub kod zaproszenia Rodziny.",
            403,
          );
        }

        assignedFamilyId = family.id;
        assignedRole = "MEMBER";
      }
    } else if (accessOrInviteCode) {
      const family = await prisma.family.findUnique({
        where: { inviteCode: accessOrInviteCode.toUpperCase() },
        select: { id: true },
      });

      if (!family) {
        return apiError("Nieprawidłowy kod zaproszenia Rodziny.", 400);
      }

      assignedFamilyId = family.id;
      assignedRole = "MEMBER";
    }

    const existing = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existing) {
      return apiError(
        "Nie udało się utworzyć konta. Sprawdź dane lub spróbuj się zalogować.",
        400,
      );
    }

    const passwordHash = await hashPassword(password);
    const createdUser = await prisma.user.create({
      data: {
        email,
        name,
        passwordHash,
        familyId: assignedFamilyId,
        role: assignedRole,
      },
      select: {
        id: true,
        email: true,
        name: true,
        familyId: true,
        role: true,
      },
    });

    const token = await signSessionToken(createdUser.id);
    const response = NextResponse.json({ user: createdUser }, { status: 201 });
    setSessionCookie(response, token, request);
    return response;
  } catch {
    console.error("[Auth] Błąd podczas rejestracji użytkownika.");
    return apiError("Wystąpił błąd serwera podczas rejestracji.", 500);
  }
}
