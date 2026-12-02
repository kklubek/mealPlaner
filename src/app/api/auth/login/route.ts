import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { setSessionCookie, verifyPassword } from "@/lib/auth";
import { signSessionToken } from "@/lib/session-token";
import { apiError } from "@/lib/security";
import { checkRateLimit, getClientIp, RATE_LIMITS } from "@/lib/rate-limit";

const loginSchema = z.object({
  email: z
    .string({ required_error: "Adres e-mail jest wymagany." })
    .trim()
    .toLowerCase()
    .email("Podaj prawidłowy adres e-mail.")
    .max(254),
  password: z
    .string({ required_error: "Hasło jest wymagane." })
    .min(1, "Hasło jest wymagane.")
    .max(128, "Hasło jest zbyt długie."),
});

export async function POST(request: Request): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("Nieprawidłowy format danych JSON.", 400);
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("Nieprawidłowy adres e-mail lub hasło.", 400);
  }

  const { email, password } = parsed.data;
  const ip = getClientIp(request);

  const rate = checkRateLimit(
    `login:${ip}:${email}`,
    RATE_LIMITS.LOGIN.limit,
    RATE_LIMITS.LOGIN.windowMs,
  );

  if (!rate.allowed) {
    console.warn(`[Security] Zablokowano próbę logowania (rate-limit) dla IP=${ip}`);
    return apiError(
      `Zbyt wiele nieudanych prób logowania. Spróbuj ponownie za ${rate.retryAfterSeconds} s.`,
      429,
      { retryAfterSeconds: rate.retryAfterSeconds },
    );
  }

  try {
    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        name: true,
        passwordHash: true,
        familyId: true,
        role: true,
      },
    });

    const isValid = await verifyPassword(password, user?.passwordHash);
    if (!user || !isValid) {
      console.warn(`[Security] Nieudane logowanie dla IP=${ip}`);
      return apiError("Nieprawidłowy adres e-mail lub hasło.", 401);
    }

    const token = await signSessionToken(user.id);
    const response = NextResponse.json(
      {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          familyId: user.familyId,
          role: user.role,
        },
      },
      { status: 200 },
    );
    setSessionCookie(response, token, request);
    return response;
  } catch {
    console.error("[Auth] Błąd serwera podczas logowania.");
    return apiError("Wystąpił błąd serwera podczas logowania.", 500);
  }
}
