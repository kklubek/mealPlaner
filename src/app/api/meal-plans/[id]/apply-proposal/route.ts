import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { AuthError, requireFamilySession } from "@/lib/auth";
import { classifyDishProteinType } from "@/lib/ai/meal-plan-protein";
import { applyRegeneratedProposalSchema } from "@/lib/ai/schemas";
import { addDays, formatUtcDate, parseUtcDate } from "@/lib/date-utils";
import {
  mealPlanEntryInclude,
  serializeMealPlanEntry,
} from "@/lib/meal-plan-entry-dto";
import {
  findPairedLeftoverEntry,
  type MealPlanEntryIdentity,
} from "@/lib/meal-plan-operations";
import { apiError } from "@/lib/security";
import type { DishOptionDto } from "@/components/plan/types";

interface RouteContext {
  params: Promise<{ id: string }>;
}

class ApplyProposalError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function POST(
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

    const parsed = applyRegeneratedProposalSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(
        parsed.error.issues[0]?.message ??
          "Nieprawidłowe dane propozycji do zastosowania.",
        400,
      );
    }

    const {
      sourceType,
      dishId,
      saveNewDishToLibrary,
      updatePairedLeftover,
      servings,
      notes,
      newDish,
    } = parsed.data;

    if (sourceType === "FROM_DB" && !dishId) {
      return apiError("Brak identyfikatora potrawy z bazy Rodziny.", 400);
    }
    if (sourceType === "AI_NEW" && !newDish) {
      return apiError("Brak danych nowej potrawy wygenerowanej przez AI.", 400);
    }

    const result = await prisma.$transaction(async (tx) => {
      const include = mealPlanEntryInclude(session.familyId);

      const existing = await tx.mealPlanEntry.findFirst({
        where: {
          id,
          familyId: session.familyId,
        },
        select: {
          id: true,
          date: true,
          slot: true,
          dishId: true,
          customTitle: true,
          isLeftover: true,
        },
      });

      if (!existing) {
        throw new ApplyProposalError(
          "Nie znaleziono wpisu w kalendarzu.",
          404,
        );
      }

      let pairedIdToUpdate: string | null = null;
      if (updatePairedLeftover && !existing.isLeftover) {
        const nextDateStr = addDays(formatUtcDate(existing.date), 1);
        const candidates = await tx.mealPlanEntry.findMany({
          where: {
            familyId: session.familyId,
            date: parseUtcDate(nextDateStr),
            slot: existing.slot,
            isLeftover: true,
          },
          select: {
            id: true,
            date: true,
            slot: true,
            dishId: true,
            customTitle: true,
            isLeftover: true,
          },
        });

        const sourceIdentity: MealPlanEntryIdentity = {
          id: existing.id,
          date: formatUtcDate(existing.date),
          slot: existing.slot,
          dishId: existing.dishId,
          customTitle: existing.customTitle,
          isLeftover: existing.isLeftover,
        };
        const candidateIdentities: MealPlanEntryIdentity[] = candidates.map(
          (item) => ({
            id: item.id,
            date: formatUtcDate(item.date),
            slot: item.slot,
            dishId: item.dishId,
            customTitle: item.customTitle,
            isLeftover: item.isLeftover,
          }),
        );

        const paired = findPairedLeftoverEntry(sourceIdentity, [
          sourceIdentity,
          ...candidateIdentities,
        ]);
        if (paired) {
          pairedIdToUpdate = paired.id;
        }
      }

      let targetDishId: string | null = null;
      let targetCustomTitle: string | null = null;
      let createdDishDto: DishOptionDto | null = null;

      if (sourceType === "FROM_DB") {
        const ownedDish = await tx.dish.findFirst({
          where: {
            id: dishId as string,
            familyId: session.familyId,
          },
          select: { id: true },
        });
        if (!ownedDish) {
          throw new ApplyProposalError(
            "Wybrana potrawa nie należy do Twojej Rodziny.",
            404,
          );
        }
        targetDishId = ownedDish.id;
        targetCustomTitle = null;
      } else if (newDish) {
        if (saveNewDishToLibrary) {
          const createdDish = await tx.dish.create({
            data: {
              familyId: session.familyId,
              name: newDish.name,
              category: newDish.category,
              defaultServings: newDish.defaultServings,
              prepTimeMinutes: newDish.prepTimeMinutes ?? null,
              instructions: newDish.instructions ?? null,
              tags: newDish.tags,
              ingredients: {
                create: newDish.ingredients.map((ing) => ({
                  name: ing.name,
                  amount: ing.amount,
                  unit: ing.unit,
                  shoppingCategory: ing.shoppingCategory,
                })),
              },
            },
            select: {
              id: true,
              name: true,
              category: true,
              defaultServings: true,
              prepTimeMinutes: true,
              tags: true,
              ingredients: {
                select: {
                  name: true,
                  shoppingCategory: true,
                },
              },
            },
          });

          targetDishId = createdDish.id;
          targetCustomTitle = null;
          createdDishDto = {
            id: createdDish.id,
            name: createdDish.name,
            category: createdDish.category,
            defaultServings: createdDish.defaultServings,
            prepTimeMinutes: createdDish.prepTimeMinutes,
            tags: createdDish.tags,
            proteinType: classifyDishProteinType({
              name: createdDish.name,
              tags: createdDish.tags,
              ingredients: createdDish.ingredients,
            }),
            ratingSummary: {
              averageScore: null,
              ratingsCount: 0,
              myScore: null,
            },
          };
        } else {
          targetDishId = null;
          targetCustomTitle = newDish.name;
        }
      }

      const updatedMainRaw = await tx.mealPlanEntry.update({
        where: { id: existing.id },
        data: {
          dishId: targetDishId,
          customTitle: targetCustomTitle,
          ...(servings !== undefined ? { servings } : {}),
          ...(notes !== undefined ? { notes } : {}),
        },
        include,
      });

      const entries = [serializeMealPlanEntry(updatedMainRaw, session.userId)];

      if (pairedIdToUpdate) {
        const updatedPairedRaw = await tx.mealPlanEntry.update({
          where: { id: pairedIdToUpdate },
          data: {
            dishId: targetDishId,
            customTitle: targetCustomTitle,
            ...(notes !== undefined ? { notes } : {}),
          },
          include,
        });
        entries.push(serializeMealPlanEntry(updatedPairedRaw, session.userId));
      }

      return {
        entries,
        createdDish: createdDishDto,
      };
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    if (error instanceof ApplyProposalError) {
      return apiError(error.message, error.status);
    }
    if (error instanceof AuthError) {
      return apiError(error.message, error.status);
    }
    console.error("[MealPlans] Błąd podczas zapisywania nowej propozycji AI.");
    return apiError(
      "Nie udało się zastosować wygenerowanej propozycji w kalendarzu.",
      500,
    );
  }
}
