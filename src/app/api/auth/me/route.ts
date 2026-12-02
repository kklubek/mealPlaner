import { NextResponse } from "next/server";
import { AuthError, requireSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  try {
    const session = await requireSession();
    const family = session.familyId
      ? await prisma.family.findUnique({
          where: { id: session.familyId },
          select: { id: true, name: true },
        })
      : null;

    return NextResponse.json({
      user: {
        id: session.userId,
        email: session.email,
        name: session.name,
        familyId: session.familyId,
        role: session.role,
      },
      family,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    return apiError("Nie udało się pobrać danych sesji.", 500);
  }
}
