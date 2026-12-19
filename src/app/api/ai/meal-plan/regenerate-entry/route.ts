import { NextResponse } from "next/server";
import type { MealSlot } from "@prisma/client";
import OpenAI from "openai";
import { AuthError, requireFamilySession } from "@/lib/auth";
import { AiConfigError } from "@/lib/ai/client";
import {
  classifyDishProteinType,
  isVegetarianOrVeganDiets,
  normalizeDietaryPreferences,
} from "@/lib/ai/meal-plan-protein";
import { generateSingleSlotReplacement } from "@/lib/ai/meal-plan-slot-swap";
import { regenerateMealPlanEntrySchema } from "@/lib/ai/schemas";
import {
  addDays,
  formatUtcDate,
  getMondayOfWeek,
  parseUtcDate,
} from "@/lib/date-utils";
import {
  findPairedLeftoverEntry,
  type MealPlanEntryIdentity,
} from "@/lib/meal-plan-operations";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { apiError } from "@/lib/security";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const session = await requireFamilySession();

    const burst = checkRateLimit(
      `ai-meal-plan-regenerate-burst:${session.familyId}`,
      RATE_LIMITS.AI_BURST.limit,
      RATE_LIMITS.AI_BURST.windowMs,
    );
    if (!burst.allowed) {
      return apiError(
        `Zbyt wiele zapytań AI w krótkim czasie. Odczekaj ${burst.retryAfterSeconds} s.`,
        429,
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return apiError("Nieprawidłowy format danych JSON.", 400);
    }

    const parsed = regenerateMealPlanEntrySchema.safeParse(body);
    if (!parsed.success) {
      return apiError(
        parsed.error.issues[0]?.message ??
          "Nieprawidłowe parametry ponownej generacji posiłku.",
        400,
      );
    }

    const params = parsed.data;

    const entry = await prisma.mealPlanEntry.findFirst({
      where: {
        id: params.entryId,
        familyId: session.familyId,
      },
      include: {
        dish: {
          select: {
            id: true,
            name: true,
            category: true,
            tags: true,
            ingredients: {
              select: {
                name: true,
                shoppingCategory: true,
              },
            },
          },
        },
      },
    });

    if (!entry) {
      return apiError("Nie znaleziono wpisu w kalendarzu.", 404);
    }

    const entryDateStr = formatUtcDate(entry.date);
    const weekMondayStr = getMondayOfWeek(entryDateStr);
    // Include +7 so a Sunday Day 1 entry finds its Monday Day 2 leftover entry
    const weekEndScanStr = addDays(weekMondayStr, 7);

    const [family, weekEntries] = await Promise.all([
      prisma.family.findUnique({
        where: { id: session.familyId },
        select: {
          defaultDiets: true,
          defaultServings: true,
          defaultMeatPercent: true,
          defaultMeatScope: true,
          defaultFishPreference: true,
          defaultMeatlessOrFishFriday: true,
          defaultAllowedMeatTypes: true,
        },
      }),
      prisma.mealPlanEntry.findMany({
        where: {
          familyId: session.familyId,
          date: {
            gte: parseUtcDate(weekMondayStr),
            lte: parseUtcDate(weekEndScanStr),
          },
        },
        orderBy: [{ date: "asc" }, { createdAt: "asc" }],
        select: {
          id: true,
          date: true,
          slot: true,
          dishId: true,
          customTitle: true,
          isLeftover: true,
          dish: {
            select: {
              name: true,
            },
          },
        },
      }),
    ]);

    const prefs = normalizeDietaryPreferences(family);

    const entryIdentity: MealPlanEntryIdentity = {
      id: entry.id,
      date: entryDateStr,
      slot: entry.slot,
      dishId: entry.dishId,
      customTitle: entry.customTitle,
      isLeftover: entry.isLeftover,
    };
    const weekIdentities: MealPlanEntryIdentity[] = weekEntries.map((item) => ({
      id: item.id,
      date: formatUtcDate(item.date),
      slot: item.slot,
      dishId: item.dishId,
      customTitle: item.customTitle,
      isLeftover: item.isLeftover,
    }));

    const pairedLeftover = findPairedLeftoverEntry(
      entryIdentity,
      weekIdentities,
    );

    const weekSundayStr = addDays(weekMondayStr, 6);
    const planSlotsSet = new Set<MealSlot>([entry.slot]);
    const otherDraftDishes: Array<{
      date: string;
      slot: MealSlot;
      dishName: string;
    }> = [];

    for (const item of weekEntries) {
      const itemDateStr = formatUtcDate(item.date);
      if (itemDateStr <= weekSundayStr) {
        planSlotsSet.add(item.slot);
      }
      if (item.id === entry.id || item.id === pairedLeftover?.id) {
        continue;
      }
      if (itemDateStr > weekSundayStr) {
        continue;
      }
      const dishName = item.dish?.name ?? item.customTitle ?? "";
      if (!dishName.trim()) {
        continue;
      }
      otherDraftDishes.push({
        date: itemDateStr,
        slot: item.slot,
        dishName: dishName.trim().slice(0, 120),
      });
    }

    const currentDishName =
      entry.dish?.name ?? entry.customTitle ?? "Posiłek";
    const currentProteinType = entry.dish
      ? classifyDishProteinType({
          name: entry.dish.name,
          tags: entry.dish.tags,
          ingredients: entry.dish.ingredients,
        })
      : classifyDishProteinType({
          name: currentDishName,
          tags: [],
          ingredients: [],
        });

    const diets =
      params.diets && params.diets.length > 0
        ? params.diets
        : prefs.defaultDiets;
    const isStrictVege = isVegetarianOrVeganDiets(diets);
    const meatPercent = isStrictVege
      ? 0
      : (params.meatPercent ?? prefs.defaultMeatPercent);
    const meatScope = params.meatScope ?? prefs.defaultMeatScope;
    const fishPreference = isStrictVege
      ? "NONE"
      : (params.fishPreference ?? prefs.defaultFishPreference);
    const meatlessOrFishFriday = isStrictVege
      ? false
      : (params.meatlessOrFishFriday ?? prefs.defaultMeatlessOrFishFriday);
    const allowedMeatTypes =
      isStrictVege || meatPercent === 0
        ? []
        : (params.allowedMeatTypes ?? prefs.defaultAllowedMeatTypes);

    const result = await generateSingleSlotReplacement(session.familyId, {
      date: entryDateStr,
      slot: entry.slot,
      planSlots: Array.from(planSlotsSet),
      servings: entry.servings,
      source: params.source,
      cuisine: params.cuisine,
      diets,
      meatPercent,
      meatScope,
      fishPreference,
      desiredProteinType: params.desiredProteinType,
      currentProteinType,
      allowedMeatTypes,
      meatlessOrFishFriday,
      avoidLast14Days: params.avoidLast14Days,
      minRatingThreshold: params.minRatingThreshold,
      notes: params.notes,
      currentDishName,
      otherDraftDishes: otherDraftDishes.slice(0, 60),
      excludeTitles: params.excludeTitles,
      logContext: "/api/ai/meal-plan/regenerate-entry",
    });

    if (!result.ok) {
      return apiError(result.message, result.status);
    }

    return NextResponse.json(
      {
        model: result.model,
        proposal: result.entry,
        pairedLeftoverEntry: pairedLeftover
          ? {
              id: pairedLeftover.id,
              date: pairedLeftover.date,
            }
          : null,
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    if (error instanceof AiConfigError) {
      return apiError(error.message, error.status);
    }
    if (error instanceof OpenAI.APIError) {
      console.error(
        `[AI] Błąd OpenAI API (status=${error.status ?? "unknown"}) w /api/ai/meal-plan/regenerate-entry.`,
      );
      return apiError(
        error.status === 401
          ? "Klucz API OpenAI został odrzucony (401). Sprawdź klucz w zakładce Rodzina → Ustawienia AI."
          : "Nie udało się wygenerować alternatywnego posiłku z OpenAI. Sprawdź model w Ustawieniach AI.",
        502,
      );
    }
    console.error(
      "[AI] Nieoczekiwany błąd w POST /api/ai/meal-plan/regenerate-entry.",
    );
    return apiError(
      "Wystąpił błąd podczas ponownej generacji posiłku.",
      500,
    );
  }
}
