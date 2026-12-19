import { NextResponse } from "next/server";
import type { MealSlot } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AuthError, requireFamilySession } from "@/lib/auth";
import { AiConfigError, getOpenAiClient, resolveAiModel } from "@/lib/ai/client";
import {
  expandUniqueDishInstructions,
  type DishForInstructionExpansion,
} from "@/lib/ai/recipe-instructions";
import { parseUtcDate } from "@/lib/date-utils";
import { checkRateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { apiError } from "@/lib/security";
import { commitDraftSchema } from "@/lib/ai/schemas";

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const session = await requireFamilySession();

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return apiError("Nieprawidłowy format danych JSON.", 400);
    }

    const parsed = commitDraftSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(
        parsed.error.issues[0]?.message ?? "Nieprawidłowe dane planu do zatwierdzenia.",
        400,
      );
    }

    const {
      saveNewDishesToLibrary,
      overwriteExistingSlots,
      expandNewDishInstructions,
      entries,
    } = parsed.data;

    // Collect and validate referenced dish IDs upfront
    const referencedDishIds = Array.from(
      new Set(
        entries
          .filter((entry) => entry.sourceType === "FROM_DB" && entry.dishId)
          .map((entry) => entry.dishId as string),
      ),
    );

    const familyDishes =
      referencedDishIds.length > 0
        ? await prisma.dish.findMany({
            where: {
              familyId: session.familyId,
              id: { in: referencedDishIds },
            },
            select: { id: true },
          })
        : [];

    const validDishIds = new Set(familyDishes.map((d) => d.id));
    for (const id of referencedDishIds) {
      if (!validDishIds.has(id)) {
        return apiError(
          "Jedna z wybranych potraw z bazy nie należy do Twojej Rodziny lub została usunięta.",
          400,
        );
      }
    }

    let expandedInstructionsByKey = new Map<string, string>();
    let expandedDishesCount = 0;
    let expansionFailedCount = 0;

    if (saveNewDishesToLibrary && expandNewDishInstructions) {
      const seenNewDishKeys = new Set<string>();
      const uniqueNewDishes: Array<{
        key: string;
        dish: DishForInstructionExpansion;
      }> = [];

      for (const entry of entries) {
        if (entry.sourceType !== "AI_NEW" || !entry.newDish) {
          continue;
        }
        const key = entry.newDish.name.trim().toLowerCase();
        if (!key || seenNewDishKeys.has(key)) {
          continue;
        }
        seenNewDishKeys.add(key);
        uniqueNewDishes.push({
          key,
          dish: {
            name: entry.newDish.name,
            category: entry.newDish.category,
            defaultServings: entry.newDish.defaultServings,
            prepTimeMinutes: entry.newDish.prepTimeMinutes ?? null,
            instructions: entry.newDish.instructions ?? null,
            ingredients: entry.newDish.ingredients.map((ing) => ({
              name: ing.name,
              amount: ing.amount,
              unit: ing.unit,
            })),
          },
        });
      }

      if (uniqueNewDishes.length > 0) {
        const burst = checkRateLimit(
          `ai-commit-expand-burst:${session.familyId}`,
          RATE_LIMITS.AI_BURST.limit,
          RATE_LIMITS.AI_BURST.windowMs,
        );
        if (!burst.allowed) {
          return apiError(
            `Zbyt wiele zapytań AI w krótkim czasie. Odczekaj ${burst.retryAfterSeconds} s.`,
            429,
          );
        }

        const hourly = checkRateLimit(
          `ai-hourly:${session.familyId}`,
          RATE_LIMITS.AI_HOURLY.limit,
          RATE_LIMITS.AI_HOURLY.windowMs,
        );
        if (!hourly.allowed) {
          return apiError(
            `Osiągnięto godzinny limit zapytań AI dla Rodziny. Spróbuj ponownie za ${hourly.retryAfterSeconds} s.`,
            429,
          );
        }

        const { model } = await resolveAiModel(session.familyId);
        const client = await getOpenAiClient(session.familyId, { timeoutMs: 35_000 });
        const expansionResult = await expandUniqueDishInstructions(
          client,
          model,
          uniqueNewDishes,
        );
        expandedInstructionsByKey = expansionResult.instructionsByKey;
        expandedDishesCount = expansionResult.expandedCount;
        expansionFailedCount = expansionResult.failedCount;
      }
    }

    const result = await prisma.$transaction(async (tx) => {
      if (overwriteExistingSlots) {
        const slotPairs = new Map<string, { date: string; slot: MealSlot }>();
        for (const entry of entries) {
          slotPairs.set(`${entry.date}::${entry.slot}`, {
            date: entry.date,
            slot: entry.slot,
          });
        }
        for (const pair of slotPairs.values()) {
          await tx.mealPlanEntry.deleteMany({
            where: {
              familyId: session.familyId,
              date: parseUtcDate(pair.date),
              slot: pair.slot,
            },
          });
        }
      }

      // Deduplicate new AI dishes by lowercase name so a 2-day soup creates one Dish record
      const createdDishIdByName = new Map<string, string>();
      let createdDishesCount = 0;

      if (saveNewDishesToLibrary) {
        for (const entry of entries) {
          if (entry.sourceType !== "AI_NEW" || !entry.newDish) {
            continue;
          }
          const key = entry.newDish.name.trim().toLowerCase();
          if (createdDishIdByName.has(key)) {
            continue;
          }

          const finalInstructions =
            expandedInstructionsByKey.get(key) ??
            entry.newDish.instructions ??
            null;

          const createdDish = await tx.dish.create({
            data: {
              familyId: session.familyId,
              name: entry.newDish.name,
              category: entry.newDish.category,
              defaultServings: entry.newDish.defaultServings,
              prepTimeMinutes: entry.newDish.prepTimeMinutes ?? null,
              instructions: finalInstructions,
              tags: entry.newDish.tags,
              ingredients: {
                create: entry.newDish.ingredients.map((ing) => ({
                  name: ing.name,
                  amount: ing.amount,
                  unit: ing.unit,
                  shoppingCategory: ing.shoppingCategory,
                })),
              },
            },
            select: { id: true },
          });

          createdDishIdByName.set(key, createdDish.id);
          createdDishesCount += 1;
        }
      }

      let createdEntriesCount = 0;
      for (const entry of entries) {
        let resolvedDishId: string | null = null;
        let resolvedCustomTitle: string | null = null;

        if (entry.sourceType === "FROM_DB" && entry.dishId) {
          resolvedDishId = entry.dishId;
        } else if (entry.newDish) {
          const key = entry.newDish.name.trim().toLowerCase();
          if (saveNewDishesToLibrary && createdDishIdByName.has(key)) {
            resolvedDishId = createdDishIdByName.get(key) ?? null;
          } else {
            resolvedCustomTitle = entry.newDish.name;
          }
        }

        if (!resolvedDishId && !resolvedCustomTitle) {
          continue;
        }

        await tx.mealPlanEntry.create({
          data: {
            familyId: session.familyId,
            dishId: resolvedDishId,
            customTitle: resolvedCustomTitle,
            date: parseUtcDate(entry.date),
            slot: entry.slot,
            servings: entry.servings,
            isLeftover: entry.isLeftover,
            notes: entry.notes ?? null,
          },
        });
        createdEntriesCount += 1;
      }

      return {
        createdEntriesCount,
        createdDishesCount,
        expandedDishesCount,
        expansionFailedCount,
      };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    if (error instanceof AiConfigError) {
      return apiError(error.message, error.status);
    }
    console.error("[MealPlans] Błąd podczas zatwierdzania planu Draft.");
    return apiError("Nie udało się zapisać zatwierdzonego planu posiłków.", 500);
  }
}
