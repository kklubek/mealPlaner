import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AuthError, requireSession } from "@/lib/auth";
import { getRegistrationAccessCode } from "@/lib/env";
import { apiError, generateInviteCode, timingSafeStringEqual } from "@/lib/security";
import { checkRateLimit, getClientIp, RATE_LIMITS } from "@/lib/rate-limit";

const createFamilySchema = z.object({
  name: z
    .string({ required_error: "Nazwa Rodziny jest wymagana." })
    .trim()
    .min(2, "Nazwa Rodziny musi mieć co najmniej 2 znaki.")
    .max(80, "Nazwa Rodziny może mieć maksymalnie 80 znaków."),
  accessCode: z
    .string()
    .trim()
    .max(128, "Kod dostępu jest zbyt długi.")
    .optional()
    .default(""),
});

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const session = await requireSession();
    if (session.familyId !== null) {
      return apiError("Należysz już do Rodziny.", 409);
    }

    const ip = getClientIp(request);
    const rate = checkRateLimit(
      `family-create:${ip}:${session.userId}`,
      RATE_LIMITS.FAMILY_CREATE.limit,
      RATE_LIMITS.FAMILY_CREATE.windowMs,
    );
    if (!rate.allowed) {
      return apiError(
        `Zbyt wiele prób utworzenia Rodziny. Spróbuj ponownie za ${rate.retryAfterSeconds} s.`,
        429,
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return apiError("Nieprawidłowy format danych JSON.", 400);
    }

    const parsed = createFamilySchema.safeParse(body);
    if (!parsed.success) {
      return apiError(
        parsed.error.issues[0]?.message ?? "Nieprawidłowe dane Rodziny.",
        400,
      );
    }

    const serverAccessCode = getRegistrationAccessCode();
    if (serverAccessCode !== null) {
      if (
        !parsed.data.accessCode ||
        !timingSafeStringEqual(parsed.data.accessCode, serverAccessCode)
      ) {
        console.warn(`[Security] Nieudana weryfikacja kodu serwera przy tworzeniu Rodziny (IP=${ip}).`);
        return apiError("Nieprawidłowy kod dostępu serwera.", 403);
      }
    }

    const family = await prisma.$transaction(async (tx) => {
      const created = await tx.family.create({
        data: {
          name: parsed.data.name,
          inviteCode: generateInviteCode(),
        },
        select: {
          id: true,
          name: true,
          inviteCode: true,
          aiModel: true,
          createdAt: true,
        },
      });

      await tx.user.update({
        where: { id: session.userId },
        data: {
          familyId: created.id,
          role: "OWNER",
        },
      });

      return created;
    });

    return NextResponse.json({ family }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[Family] Błąd podczas tworzenia Rodziny.");
    return apiError("Nie udało się utworzyć Rodziny.", 500);
  }
}
