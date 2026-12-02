import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { AuthError, requireOwnerSession } from "@/lib/auth";
import { apiError, generateInviteCode } from "@/lib/security";
import { checkRateLimit, RATE_LIMITS } from "@/lib/rate-limit";

export async function POST(): Promise<NextResponse> {
  try {
    const session = await requireOwnerSession();

    const rate = checkRateLimit(
      `invite-rotate:${session.familyId}`,
      RATE_LIMITS.INVITE_ROTATE.limit,
      RATE_LIMITS.INVITE_ROTATE.windowMs,
    );
    if (!rate.allowed) {
      return apiError(
        `Zbyt wiele zmian kodu zaproszenia. Spróbuj ponownie za ${rate.retryAfterSeconds} s.`,
        429,
      );
    }

    const newInviteCode = generateInviteCode();
    await prisma.family.update({
      where: { id: session.familyId },
      data: { inviteCode: newInviteCode },
      select: { id: true },
    });

    console.info(`[Security] Zrotowano kod zaproszenia dla Rodziny=${session.familyId}`);
    return NextResponse.json({ inviteCode: newInviteCode }, { status: 200 });
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[Family] Błąd podczas rotacji kodu zaproszenia.");
    return apiError("Nie udało się wygenerować nowego kodu zaproszenia.", 500);
  }
}
