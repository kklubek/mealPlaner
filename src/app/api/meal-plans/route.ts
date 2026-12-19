import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AuthError, requireFamilySession } from "@/lib/auth";
import { apiError } from "@/lib/security";
import { computeDishRatingSummary } from "@/lib/dish-ratings";
import { mealPlanEntryCreateSchema } from "@/lib/ai/schemas";

export const dynamic = "force-dynamic";

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function parseUtcDate(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const session = await requireFamilySession();
    const { searchParams } = new URL(request.url);
    const from = searchParams.get("from")?.trim() ?? "";
    const to = searchParams.get("to")?.trim() ?? "";

    const where: Prisma.MealPlanEntryWhereInput = {
      familyId: session.familyId,
    };

    if (from || to) {
      if ((from && !DATE_REGEX.test(from)) || (to && !DATE_REGEX.test(to))) {
        return apiError("Nieprawidłowy format zakresu dat (wymagano RRRR-MM-DD).", 400);
      }
      where.date = {
        ...(from ? { gte: parseUtcDate(from) } : {}),
        ...(to ? { lte: parseUtcDate(to) } : {}),
      };
    }

    const rawEntries = await prisma.mealPlanEntry.findMany({
      where,
      orderBy: [{ date: "asc" }, { createdAt: "asc" }],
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

    const entries = rawEntries.map((entry) => ({
      ...entry,
      dish: entry.dish
        ? {
            id: entry.dish.id,
            name: entry.dish.name,
            category: entry.dish.category,
            defaultServings: entry.dish.defaultServings,
            prepTimeMinutes: entry.dish.prepTimeMinutes,
            ratingSummary: computeDishRatingSummary(
              entry.dish.ratings,
              session.userId,
            ),
          }
        : null,
    }));

    return NextResponse.json({ entries }, { status: 200 });
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[MealPlans] Błąd podczas pobierania kalendarza.");
    return apiError("Nie udało się pobrać planu posiłków.", 500);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const session = await requireFamilySession();

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return apiError("Nieprawidłowy format danych JSON.", 400);
    }

    const parsed = mealPlanEntryCreateSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(
        parsed.error.issues[0]?.message ?? "Nieprawidłowe dane wpisu kalendarza.",
        400,
      );
    }

    const { dishId, date, slot, servings, isLeftover, notes } = parsed.data;

    const dish = await prisma.dish.findFirst({
      where: {
        id: dishId,
        familyId: session.familyId,
      },
      select: { id: true },
    });

    if (!dish) {
      return apiError("Wybrana potrawa nie należy do Twojej Rodziny.", 404);
    }

    const rawEntry = await prisma.mealPlanEntry.create({
      data: {
        familyId: session.familyId,
        dishId: dish.id,
        date: parseUtcDate(date),
        slot,
        servings,
        isLeftover,
        notes: notes ?? null,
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

    const entry = {
      ...rawEntry,
      dish: rawEntry.dish
        ? {
            id: rawEntry.dish.id,
            name: rawEntry.dish.name,
            category: rawEntry.dish.category,
            defaultServings: rawEntry.dish.defaultServings,
            prepTimeMinutes: rawEntry.dish.prepTimeMinutes,
            ratingSummary: computeDishRatingSummary(
              rawEntry.dish.ratings,
              session.userId,
            ),
          }
        : null,
    };

    return NextResponse.json({ entry }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[MealPlans] Błąd podczas dodawania wpisu do kalendarza.");
    return apiError("Nie udało się dodać posiłku do kalendarza.", 500);
  }
}
