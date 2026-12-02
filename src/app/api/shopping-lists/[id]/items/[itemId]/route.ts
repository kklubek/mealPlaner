import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { AuthError, requireFamilySession } from "@/lib/auth";
import { apiError } from "@/lib/security";
import { shoppingListItemUpdateSchema } from "@/lib/ai/schemas";

interface RouteContext {
  params: Promise<{ id: string; itemId: string }>;
}

export async function PATCH(
  request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  try {
    const session = await requireFamilySession();
    const { id, itemId } = await context.params;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return apiError("Nieprawidłowy format danych JSON.", 400);
    }

    const parsed = shoppingListItemUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(
        parsed.error.issues[0]?.message ?? "Nieprawidłowe dane aktualizacji pozycji.",
        400,
      );
    }

    const existing = await prisma.shoppingListItem.findFirst({
      where: {
        id: itemId,
        shoppingListId: id,
        shoppingList: {
          familyId: session.familyId,
        },
      },
      select: { id: true },
    });

    if (!existing) {
      return apiError("Nie znaleziono produktu na liście zakupów.", 404);
    }

    const updated = await prisma.shoppingListItem.update({
      where: { id: existing.id },
      data: {
        ...(parsed.data.checked !== undefined ? { checked: parsed.data.checked } : {}),
        ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
        ...(parsed.data.amount !== undefined ? { amount: parsed.data.amount } : {}),
        ...(parsed.data.unit !== undefined ? { unit: parsed.data.unit } : {}),
        ...(parsed.data.shoppingCategory !== undefined
          ? { shoppingCategory: parsed.data.shoppingCategory }
          : {}),
      },
    });

    return NextResponse.json({ item: updated }, { status: 200 });
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[Shopping] Błąd podczas aktualizacji pozycji listy.");
    return apiError("Nie udało się zaktualizować produktu na liście.", 500);
  }
}

export async function DELETE(
  _request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  try {
    const session = await requireFamilySession();
    const { id, itemId } = await context.params;

    const result = await prisma.shoppingListItem.deleteMany({
      where: {
        id: itemId,
        shoppingListId: id,
        shoppingList: {
          familyId: session.familyId,
        },
      },
    });

    if (result.count === 0) {
      return apiError("Nie znaleziono produktu na liście zakupów.", 404);
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[Shopping] Błąd podczas usuwania pozycji listy.");
    return apiError("Nie udało się usunąć produktu z listy.", 500);
  }
}
