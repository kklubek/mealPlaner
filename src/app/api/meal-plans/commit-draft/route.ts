import { NextResponse } from "next/server";
import type { MealSlot } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AuthError, requireFamilySession } from "@/lib/auth";
import { parseUtcDate } from "@/lib/date-utils";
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

    const { saveNewDishesToLibrary, overwriteExistingSlots, entries } = parsed.data;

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

          const createdDish = await tx.dish.create({
            data: {
              familyId: session.familyId,
              name: entry.newDish.name,
              category: entry.newDish.category,
              defaultServings: entry.newDish.defaultServings,
              prepTimeMinutes: entry.newDish.prepTimeMinutes ?? null,
              instructions: entry.newDish.instructions ?? null,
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

      return { createdEntriesCount, createdDishesCount };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[MealPlans] Błąd podczas zatwierdzania planu Draft.");
    return apiError("Nie udało się zapisać zatwierdzonego planu posiłków.", 500);
  }
}
