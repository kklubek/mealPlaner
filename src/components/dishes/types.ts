import type {
  DishCategory,
  IngredientUnit,
  ShoppingCategory,
} from "@prisma/client";
import type { DishRatingItemDto, DishRatingSummary } from "@/lib/dish-ratings";

export interface IngredientDto {
  id?: string;
  name: string;
  amount: number;
  unit: IngredientUnit;
  shoppingCategory: ShoppingCategory;
}

export interface DishDto {
  id: string;
  name: string;
  category: DishCategory;
  defaultServings: number;
  prepTimeMinutes: number | null;
  instructions: string | null;
  sourceUrl: string | null;
  tags: string[];
  ingredients: IngredientDto[];
  ratingSummary: DishRatingSummary;
  ratings?: DishRatingItemDto[];
  createdAt: string;
  updatedAt: string;
}

export interface DishEnrichSuggestionDto {
  prepTimeMinutes: number;
  defaultServings: number;
  instructions: string;
  tags: string[];
  ingredients: IngredientDto[];
}

export interface DishUrlImportResultDto {
  name: string;
  category: DishCategory;
  defaultServings: number;
  prepTimeMinutes: number | null;
  instructions: string;
  sourceUrl: string;
  tags: string[];
  ingredients: IngredientDto[];
}
