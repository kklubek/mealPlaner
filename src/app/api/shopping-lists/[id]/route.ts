import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { AuthError, requireFamilySession } from "@/lib/auth";
import { apiError } from "@/lib/security";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(
  _request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  try {
    const session = await requireFamilySession();
    const { id } = await context.params;

    const list = await prisma.shoppingList.findFirst({
      where: {
        id,
        familyId: session.familyId,
      },
      include: {
        items: {
          orderBy: [{ shoppingCategory: "asc" }, { createdAt: "asc" }],
        },
      },
    });

    if (!list) {
      return apiError("Nie znaleziono listy zakupów.", 404);
    }

    return NextResponse.json({ list }, { status: 200 });
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[Shopping] Błąd podczas pobierania listy zakupów.");
    return apiError("Nie udało się pobrać listy zakupów.", 500);
  }
}

export async function DELETE(
  _request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  try {
    const session = await requireFamilySession();
    const { id } = await context.params;

    const result = await prisma.shoppingList.deleteMany({
      where: {
        id,
        familyId: session.familyId,
      },
    });

    if (result.count === 0) {
      return apiError("Nie znaleziono listy zakupów.", 404);
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[Shopping] Błąd podczas usuwania listy zakupów.");
    return apiError("Nie udało się usunąć listy zakupów.", 500);
  }
}
