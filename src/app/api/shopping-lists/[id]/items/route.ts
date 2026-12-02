import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { AuthError, requireFamilySession } from "@/lib/auth";
import { apiError } from "@/lib/security";
import { shoppingListItemCreateSchema } from "@/lib/ai/schemas";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(
  request: Request,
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

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return apiError("Nieprawidłowy format danych JSON.", 400);
    }

    const parsed = shoppingListItemCreateSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(
        parsed.error.issues[0]?.message ?? "Nieprawidłowe dane produktu.",
        400,
      );
    }

    const item = await prisma.shoppingListItem.create({
      data: {
        shoppingListId: list.id,
        name: parsed.data.name,
        amount: parsed.data.amount,
        unit: parsed.data.unit,
        shoppingCategory: parsed.data.shoppingCategory,
        checked: false,
        isManual: true,
      },
    });

    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[Shopping] Błąd podczas dodawania produktu ręcznego.");
    return apiError("Nie udało się dodać produktu do listy zakupów.", 500);
  }
}
