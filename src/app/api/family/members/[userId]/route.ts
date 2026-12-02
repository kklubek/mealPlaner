import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { AuthError, requireFamilySession } from "@/lib/auth";
import { apiError } from "@/lib/security";

interface RouteContext {
  params: Promise<{ userId: string }>;
}

export async function DELETE(
  _request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  try {
    const session = await requireFamilySession();
    const { userId } = await context.params;

    if (!userId) {
      return apiError("Nieprawidłowy identyfikator członka.", 400);
    }

    if (userId === session.userId) {
      if (session.role === "OWNER") {
        const memberCount = await prisma.user.count({
          where: { familyId: session.familyId },
        });

        if (memberCount > 1) {
          return apiError(
            "Jako właściciel nie możesz opuścić Rodziny, dopóki należą do niej inni członkowie. Najpierw usuń pozostałych członków.",
            400,
          );
        }

        await prisma.$transaction(async (tx) => {
          await tx.user.update({
            where: { id: session.userId },
            data: { familyId: null, role: null },
          });
          await tx.family.delete({
            where: { id: session.familyId },
          });
        });

        return NextResponse.json({ ok: true, familyDeleted: true });
      }

      await prisma.user.update({
        where: { id: session.userId },
        data: { familyId: null, role: null },
      });

      return NextResponse.json({ ok: true, familyDeleted: false });
    }

    if (session.role !== "OWNER") {
      return apiError("Tylko właściciel Rodziny może usuwać innych członków.", 403);
    }

    const result = await prisma.user.updateMany({
      where: {
        id: userId,
        familyId: session.familyId,
      },
      data: {
        familyId: null,
        role: null,
      },
    });

    if (result.count === 0) {
      return apiError("Nie znaleziono takiego członka w Twojej Rodzinie.", 404);
    }

    return NextResponse.json({ ok: true, familyDeleted: false });
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[Family] Błąd podczas usuwania członka Rodziny.");
    return apiError("Nie udało się usunąć członka Rodziny.", 500);
  }
}
