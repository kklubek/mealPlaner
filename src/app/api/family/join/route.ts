import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AuthError, requireSession } from "@/lib/auth";
import { apiError } from "@/lib/security";
import { checkRateLimit, getClientIp, RATE_LIMITS } from "@/lib/rate-limit";

const joinFamilySchema = z.object({
  inviteCode: z
    .string({ required_error: "Kod zaproszenia jest wymagany." })
    .trim()
    .min(4, "Kod zaproszenia jest zbyt krótki.")
    .max(64, "Kod zaproszenia jest zbyt długi."),
});

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const session = await requireSession();
    if (session.familyId !== null) {
      return apiError("Należysz już do Rodziny.", 409);
    }

    const ip = getClientIp(request);
    const rate = checkRateLimit(
      `family-join:${ip}:${session.userId}`,
      RATE_LIMITS.FAMILY_JOIN.limit,
      RATE_LIMITS.FAMILY_JOIN.windowMs,
    );
    if (!rate.allowed) {
      console.warn(`[Security] Przekroczono limit prób dołączenia do Rodziny (IP=${ip}).`);
      return apiError(
        `Zbyt wiele prób użycia kodu zaproszenia. Spróbuj ponownie za ${rate.retryAfterSeconds} s.`,
        429,
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return apiError("Nieprawidłowy format danych JSON.", 400);
    }

    const parsed = joinFamilySchema.safeParse(body);
    if (!parsed.success) {
      return apiError(
        parsed.error.issues[0]?.message ?? "Nieprawidłowy kod zaproszenia.",
        400,
      );
    }

    const normalizedCode = parsed.data.inviteCode.toUpperCase();
    const family = await prisma.family.findUnique({
      where: { inviteCode: normalizedCode },
      select: { id: true, name: true },
    });

    if (!family) {
      return apiError("Nieprawidłowy kod zaproszenia Rodziny.", 404);
    }

    await prisma.user.update({
      where: { id: session.userId },
      data: {
        familyId: family.id,
        role: "MEMBER",
      },
    });

    return NextResponse.json({ family }, { status: 200 });
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[Family] Błąd podczas dołączania do Rodziny.");
    return apiError("Nie udało się dołączyć do Rodziny.", 500);
  }
}
