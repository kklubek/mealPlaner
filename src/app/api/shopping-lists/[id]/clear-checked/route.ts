import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { AuthError, requireFamilySession } from "@/lib/auth";
import { apiError } from "@/lib/security";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(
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
      select: { id: true },
    });

    if (!list) {
      return apiError("Nie znaleziono listy zakupów.", 404);
    }

    const result = await prisma.shoppingListItem.deleteMany({
      where: {
        shoppingListId: list.id,
        checked: true,
      },
    });

    return NextResponse.json({ deletedCount: result.count }, { status: 200 });
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[Shopping] Błąd podczas czyszczenia kupionych pozycji.");
    return apiError("Nie udało się usunąć kupionych produktów.", 500);
  }
}
