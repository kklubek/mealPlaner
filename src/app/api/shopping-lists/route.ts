import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { AuthError, requireFamilySession } from "@/lib/auth";
import { addDays, formatPolishDayMonth, formatUtcDate, parseUtcDate } from "@/lib/date-utils";
import {
  aggregateShoppingIngredients,
  MAX_LEFTOVER_LOOKAHEAD_DAYS,
} from "@/lib/shopping-aggregator";
import { apiError } from "@/lib/security";
import { shoppingListGenerateSchema } from "@/lib/ai/schemas";

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  try {
    const session = await requireFamilySession();

    const lists = await prisma.shoppingList.findMany({
      where: { familyId: session.familyId },
      orderBy: { createdAt: "desc" },
      take: 20,
      include: {
        items: {
          orderBy: [{ shoppingCategory: "asc" }, { createdAt: "asc" }],
        },
      },
    });

    return NextResponse.json({ lists }, { status: 200 });
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[Shopping] Błąd podczas pobierania list zakupów.");
    return apiError("Nie udało się pobrać list zakupów.", 500);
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

    const parsed = shoppingListGenerateSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(
        parsed.error.issues[0]?.message ?? "Nieprawidłowe dane generatora listy zakupów.",
        400,
      );
    }

    const { dateFrom, dateTo, title } = parsed.data;
    const fromDate = parseUtcDate(dateFrom);
    const toDate = parseUtcDate(dateTo);
    const lookaheadToDate = parseUtcDate(
      addDays(dateTo, MAX_LEFTOVER_LOOKAHEAD_DAYS),
    );

    const mealEntries = await prisma.mealPlanEntry.findMany({
      where: {
        familyId: session.familyId,
        dishId: { not: null },
        date: {
          gte: fromDate,
          lte: lookaheadToDate,
        },
      },
      select: {
        date: true,
        slot: true,
        dishId: true,
        servings: true,
        isLeftover: true,
        dish: {
          select: {
            id: true,
            defaultServings: true,
            ingredients: {
              select: {
                name: true,
                amount: true,
                unit: true,
                shoppingCategory: true,
              },
            },
          },
        },
      },
    });

    const aggregatedItems = aggregateShoppingIngredients(
      mealEntries.map((entry) => ({
        ...entry,
        date: formatUtcDate(entry.date),
      })),
      { dateFrom, dateTo },
    );
    const resolvedTitle =
      title ||
      (dateFrom === dateTo
        ? `Zakupy (${formatPolishDayMonth(dateFrom)})`
        : `Zakupy (${formatPolishDayMonth(dateFrom)} – ${formatPolishDayMonth(dateTo)})`);

    const createdList = await prisma.shoppingList.create({
      data: {
        familyId: session.familyId,
        title: resolvedTitle,
        dateFrom: fromDate,
        dateTo: toDate,
        items: {
          create: aggregatedItems.map((item) => ({
            name: item.name,
            amount: item.amount,
            unit: item.unit,
            shoppingCategory: item.shoppingCategory,
            checked: false,
            isManual: false,
          })),
        },
      },
      include: {
        items: {
          orderBy: [{ shoppingCategory: "asc" }, { createdAt: "asc" }],
        },
      },
    });

    return NextResponse.json({ list: createdList }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[Shopping] Błąd podczas generowania listy zakupów.");
    return apiError("Nie udało się wygenerować listy zakupów.", 500);
  }
}
