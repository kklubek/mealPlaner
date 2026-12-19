import type { DishCategory, MealSlot } from "@prisma/client";
import { computeDishRatingSummary } from "@/lib/dish-ratings";
import { formatUtcDate } from "@/lib/date-utils";
import type { MealPlanEntryDto } from "@/components/plan/types";

export function mealPlanEntryInclude(familyId: string) {
  return {
    dish: {
      select: {
        id: true,
        name: true,
        category: true,
        defaultServings: true,
        prepTimeMinutes: true,
        ratings: {
          where: { familyId },
          select: { userId: true, score: true },
        },
      },
    },
  } as const;
}

interface RawMealPlanEntryWithDish {
  id: string;
  dishId: string | null;
  customTitle: string | null;
  date: Date;
  slot: MealSlot;
  servings: number;
  isLeftover: boolean;
  notes: string | null;
  dish: {
    id: string;
    name: string;
    category: DishCategory;
    defaultServings: number;
    prepTimeMinutes: number | null;
    ratings: ReadonlyArray<{ userId: string; score: number }>;
  } | null;
}

export function serializeMealPlanEntry(
  raw: RawMealPlanEntryWithDish,
  currentUserId: string,
): MealPlanEntryDto {
  return {
    id: raw.id,
    dishId: raw.dishId,
    customTitle: raw.customTitle,
    date: formatUtcDate(raw.date),
    slot: raw.slot,
    servings: raw.servings,
    isLeftover: raw.isLeftover,
    notes: raw.notes,
    dish: raw.dish
      ? {
          id: raw.dish.id,
          name: raw.dish.name,
          category: raw.dish.category,
          defaultServings: raw.dish.defaultServings,
          prepTimeMinutes: raw.dish.prepTimeMinutes,
          ratingSummary: computeDishRatingSummary(
            raw.dish.ratings,
            currentUserId,
          ),
        }
      : null,
  };
}
