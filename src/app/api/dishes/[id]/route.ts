import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { AuthError, requireFamilySession } from "@/lib/auth";
import { apiError } from "@/lib/security";
import { dishPayloadSchema } from "@/lib/ai/schemas";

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

    const dish = await prisma.dish.findFirst({
      where: {
        id,
        familyId: session.familyId,
      },
      include: {
        ingredients: {
          orderBy: { id: "asc" },
        },
      },
    });

    if (!dish) {
      return apiError("Nie znaleziono potrawy.", 404);
    }

    return NextResponse.json({ dish }, { status: 200 });
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[Dishes] Błąd podczas pobierania szczegółów potrawy.");
    return apiError("Nie udało się pobrać szczegółów potrawy.", 500);
  }
}

export async function PATCH(
  request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  try {
    const session = await requireFamilySession();
    const { id } = await context.params;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return apiError("Nieprawidłowy format danych JSON.", 400);
    }

    const parsed = dishPayloadSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(
        parsed.error.issues[0]?.message ?? "Nieprawidłowe dane potrawy.",
        400,
      );
    }

    const {
      name,
      category,
      defaultServings,
      prepTimeMinutes,
      instructions,
      sourceUrl,
      tags,
      ingredients,
    } = parsed.data;

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.dish.findFirst({
        where: { id, familyId: session.familyId },
        select: { id: true },
      });

      if (!existing) {
        return null;
      }

      await tx.dish.update({
        where: { id: existing.id },
        data: {
          name,
          category,
          defaultServings,
          prepTimeMinutes: prepTimeMinutes ?? null,
          instructions: instructions ?? null,
          sourceUrl: sourceUrl ?? null,
          tags,
        },
      });

      await tx.ingredient.deleteMany({
        where: { dishId: existing.id },
      });

      if (ingredients.length > 0) {
        await tx.ingredient.createMany({
          data: ingredients.map((item) => ({
            dishId: existing.id,
            name: item.name,
            amount: item.amount,
            unit: item.unit,
            shoppingCategory: item.shoppingCategory,
          })),
        });
      }

      return tx.dish.findFirst({
        where: { id: existing.id, familyId: session.familyId },
        include: {
          ingredients: {
            orderBy: { id: "asc" },
          },
        },
      });
    });

    if (!updated) {
      return apiError("Nie znaleziono potrawy.", 404);
    }

    return NextResponse.json({ dish: updated }, { status: 200 });
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[Dishes] Błąd podczas aktualizacji potrawy.");
    return apiError("Nie udało się zaktualizować potrawy.", 500);
  }
}

export async function DELETE(
  _request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  try {
    const session = await requireFamilySession();
    const { id } = await context.params;

    const result = await prisma.dish.deleteMany({
      where: {
        id,
        familyId: session.familyId,
      },
    });

    if (result.count === 0) {
      return apiError("Nie znaleziono potrawy.", 404);
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[Dishes] Błąd podczas usuwania potrawy.");
    return apiError("Nie udało się usunąć potrawy.", 500);
  }
}
