import type { DishCategory, MealSlot } from "@prisma/client";
import type {
  DietValue,
  FishPreference,
  MeatScope,
  MeatType,
  ProteinType,
} from "@/lib/ai/meal-plan-protein";
import type { DishRatingSummary } from "@/lib/dish-ratings";
import type { IngredientDto } from "@/components/dishes/types";

export interface DraftGenerationConfigDto {
  slots: MealSlot[];
  source: "DB_ONLY" | "MIXED" | "AI_ONLY";
  cuisine: string;
  diets: DietValue[];
  meatPercent: number;
  meatScope: MeatScope;
  fishPreference: FishPreference;
  allowedMeatTypes: MeatType[];
  meatlessOrFishFriday: boolean;
  avoidLast14Days: boolean;
  minRatingThreshold?: number | null;
  notes: string;
}

export interface DishSummaryDto {
  id: string;
  name: string;
  category: DishCategory;
  defaultServings: number;
  prepTimeMinutes: number | null;
  ratingSummary: DishRatingSummary;
}

export interface DishOptionDto extends DishSummaryDto {
  proteinType: ProteinType;
  tags: string[];
}

export interface MealPlanEntryDto {
  id: string;
  dishId: string | null;
  customTitle: string | null;
  date: string; // YYYY-MM-DD (or ISO prefix)
  slot: MealSlot;
  servings: number;
  isLeftover: boolean;
  notes: string | null;
  dish: DishSummaryDto | null;
}

export interface DraftNewDishDto {
  name: string;
  category: DishCategory;
  defaultServings: number;
  prepTimeMinutes: number | null;
  instructions: string | null;
  tags: string[];
  ingredients: IngredientDto[];
}

export interface DraftEntryDto {
  draftKey: string;
  date: string;
  slot: MealSlot;
  sourceType: "FROM_DB" | "AI_NEW";
  dishId: string | null;
  dishName: string;
  dishCategory: DishCategory;
  proteinType: ProteinType;
  servings: number;
  isLeftover: boolean;
  notes: string | null;
  newDish: DraftNewDishDto | null;
}
