import type { DishCategory, MealSlot } from "@prisma/client";
import type { IngredientDto } from "@/components/dishes/types";

export interface DishOptionDto {
  id: string;
  name: string;
  category: DishCategory;
  defaultServings: number;
  prepTimeMinutes: number | null;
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
  dish: DishOptionDto | null;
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
  servings: number;
  isLeftover: boolean;
  notes: string | null;
  newDish: DraftNewDishDto | null;
}
