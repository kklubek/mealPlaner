import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { AuthError, requireFamilySession } from "@/lib/auth";
import { addDays, formatUtcDate, parseUtcDate } from "@/lib/date-utils";
import { apiError } from "@/lib/security";
import { computeDishRatingSummary } from "@/lib/dish-ratings";
import { mealPlanCopySchema } from "@/lib/ai/schemas";

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const session = await requireFamilySession();

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return apiError("Nieprawidłowy format danych JSON.", 400);
    }

    const parsed = mealPlanCopySchema.safeParse(body);
    if (!parsed.success) {
      return apiError(
        parsed.error.issues[0]?.message ?? "Nieprawidłowe dane kopiowania posiłku.",
        400,
      );
    }

    const source = await prisma.mealPlanEntry.findFirst({
      where: {
        id: parsed.data.entryId,
        familyId: session.familyId,
      },
      select: {
        dishId: true,
        customTitle: true,
        date: true,
        slot: true,
        servings: true,
        notes: true,
      },
    });

    if (!source) {
      return apiError("Nie znaleziono wpisu źródłowego w kalendarzu.", 404);
    }

    const sourceDateStr = formatUtcDate(source.date);
    const targetDateStr = parsed.data.targetDate ?? addDays(sourceDateStr, 1);

    const rawCopied = await prisma.mealPlanEntry.create({
      data: {
        familyId: session.familyId,
        dishId: source.dishId,
        customTitle: source.customTitle,
        date: parseUtcDate(targetDateStr),
        slot: source.slot,
        servings: source.servings,
        isLeftover: parsed.data.isLeftover,
        notes: source.notes,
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

    const copied = {
      ...rawCopied,
      dish: rawCopied.dish
        ? {
            id: rawCopied.dish.id,
            name: rawCopied.dish.name,
            category: rawCopied.dish.category,
            defaultServings: rawCopied.dish.defaultServings,
            prepTimeMinutes: rawCopied.dish.prepTimeMinutes,
            ratingSummary: computeDishRatingSummary(
              rawCopied.dish.ratings,
              session.userId,
            ),
          }
        : null,
    };

    return NextResponse.json({ entry: copied }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[MealPlans] Błąd podczas kopiowania wpisu kalendarza.");
    return apiError("Nie udało się skopiować posiłku.", 500);
  }
}
