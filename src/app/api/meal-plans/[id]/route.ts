import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { AuthError, requireFamilySession } from "@/lib/auth";
import { parseUtcDate } from "@/lib/date-utils";
import { apiError } from "@/lib/security";
import { computeDishRatingSummary } from "@/lib/dish-ratings";
import { mealPlanEntryUpdateSchema } from "@/lib/ai/schemas";

interface RouteContext {
  params: Promise<{ id: string }>;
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

    const parsed = mealPlanEntryUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(
        parsed.error.issues[0]?.message ?? "Nieprawidłowe dane aktualizacji wpisu.",
        400,
      );
    }

    const existing = await prisma.mealPlanEntry.findFirst({
      where: {
        id,
        familyId: session.familyId,
      },
      select: { id: true },
    });

    if (!existing) {
      return apiError("Nie znaleziono wpisu w kalendarzu.", 404);
    }

    if (parsed.data.dishId !== undefined) {
      const dish = await prisma.dish.findFirst({
        where: {
          id: parsed.data.dishId,
          familyId: session.familyId,
        },
        select: { id: true },
      });
      if (!dish) {
        return apiError("Wybrana potrawa nie należy do Twojej Rodziny.", 404);
      }
    }

    const rawUpdated = await prisma.mealPlanEntry.update({
      where: { id: existing.id },
      data: {
        ...(parsed.data.date !== undefined
          ? { date: parseUtcDate(parsed.data.date) }
          : {}),
        ...(parsed.data.slot !== undefined ? { slot: parsed.data.slot } : {}),
        ...(parsed.data.dishId !== undefined
          ? { dishId: parsed.data.dishId, customTitle: null }
          : {}),
        ...(parsed.data.servings !== undefined
          ? { servings: parsed.data.servings }
          : {}),
        ...(parsed.data.isLeftover !== undefined
          ? { isLeftover: parsed.data.isLeftover }
          : {}),
        ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
      },
      include: {
        dish: {
          select: {
            id: true,
            name: true,
            category: true,
            defaultServings: true,
            prepTimeMinutes: true,
            ratings: {
              where: { familyId: session.familyId },
              select: { userId: true, score: true },
            },
          },
        },
      },
    });

    const updated = {
      ...rawUpdated,
      dish: rawUpdated.dish
        ? {
            id: rawUpdated.dish.id,
            name: rawUpdated.dish.name,
            category: rawUpdated.dish.category,
            defaultServings: rawUpdated.dish.defaultServings,
            prepTimeMinutes: rawUpdated.dish.prepTimeMinutes,
            ratingSummary: computeDishRatingSummary(
              rawUpdated.dish.ratings,
              session.userId,
            ),
          }
        : null,
    };

    return NextResponse.json({ entry: updated }, { status: 200 });
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[MealPlans] Błąd podczas aktualizacji wpisu kalendarza.");
    return apiError("Nie udało się zaktualizować wpisu w kalendarzu.", 500);
  }
}

export async function DELETE(
  _request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  try {
    const session = await requireFamilySession();
    const { id } = await context.params;

    const result = await prisma.mealPlanEntry.deleteMany({
      where: {
        id,
        familyId: session.familyId,
      },
    });

    if (result.count === 0) {
      return apiError("Nie znaleziono wpisu w kalendarzu.", 404);
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[MealPlans] Błąd podczas usuwania wpisu kalendarza.");
    return apiError("Nie udało się usunąć wpisu z kalendarza.", 500);
  }
}
