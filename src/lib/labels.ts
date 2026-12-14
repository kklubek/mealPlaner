import type {
  DishCategory,
  FamilyRole,
  IngredientUnit,
  MealSlot,
  ShoppingCategory,
} from "@prisma/client";
import {
  ALL_MEAT_TYPES,
  MEAT_TYPE_LABELS,
  type DesiredProteinType,
  type FishPreference,
  type MeatScope,
  type MeatType,
  type ProteinType,
} from "@/lib/ai/meal-plan-protein";

export const FAMILY_ROLE_LABELS: Record<FamilyRole, string> = {
  OWNER: "Właściciel",
  MEMBER: "Członek",
};

export const DISH_CATEGORY_LABELS: Record<DishCategory, string> = {
  BREAKFAST: "Śniadanie",
  SOUP: "Zupa",
  MAIN_COURSE: "Drugie danie",
  ONE_POT: "Obiad jednodaniowy",
  DINNER: "Kolacja",
  SNACK_DESSERT: "Przekąska/Deser",
};

export const INGREDIENT_UNIT_LABELS: Record<IngredientUnit, string> = {
  G: "g",
  KG: "kg",
  ML: "ml",
  L: "l",
  SZT: "szt",
  LYZKA: "łyżka",
  LYZECZKA: "łyżeczka",
  SZKLANKA: "szklanka",
  OPAKOWANIE: "opakowanie",
};

export const SHOPPING_CATEGORY_LABELS: Record<ShoppingCategory, string> = {
  PRODUCE: "Warzywa i owoce",
  MEAT_FISH: "Mięso i ryby",
  DAIRY: "Nabiał",
  BAKERY: "Pieczywo",
  DRY_GOODS: "Produkty sypkie",
  SPICES: "Przyprawy",
  OTHER: "Inne",
};

export const SHOPPING_CATEGORY_ORDER: readonly ShoppingCategory[] = [
  "PRODUCE",
  "MEAT_FISH",
  "DAIRY",
  "BAKERY",
  "DRY_GOODS",
  "SPICES",
  "OTHER",
];

export const MEAL_SLOT_LABELS: Record<MealSlot, string> = {
  BREAKFAST: "Śniadanie",
  SOUP: "Zupa",
  MAIN: "Obiad / Drugie danie",
  DINNER: "Kolacja",
  SNACK: "Przekąska",
};

export const MEAL_SLOT_ORDER: readonly MealSlot[] = [
  "BREAKFAST",
  "SOUP",
  "MAIN",
  "DINNER",
  "SNACK",
];

export const DIET_OPTIONS = [
  { value: "STANDARD", label: "Standardowa" },
  { value: "VEGETARIAN", label: "Wegetariańska" },
  { value: "VEGAN", label: "Wegańska" },
  { value: "GLUTEN_FREE", label: "Bez glutenu" },
  { value: "LACTOSE_FREE", label: "Bez laktozy" },
  { value: "KETO", label: "Keto" },
  { value: "LOW_CALORIE", label: "Niskokaloryczna" },
  { value: "KID_FRIENDLY", label: "Przyjazna dzieciom" },
] as const;

export const DIFFICULTY_OPTIONS = [
  { value: "ANY", label: "Dowolny" },
  { value: "EASY", label: "Proste" },
  { value: "MEDIUM", label: "Średnie" },
  { value: "ADVANCED", label: "Ambitne" },
] as const;

export const COOKING_METHOD_OPTIONS = [
  { value: "ANY", label: "Dowolny" },
  { value: "ONE_POT", label: "Jednogarnkowe" },
  { value: "OVEN", label: "Z piekarnika" },
  { value: "PAN", label: "Z patelni" },
  { value: "BOILED_STEAM", label: "Gotowane / na parze" },
  { value: "NO_COOK", label: "Bez gotowania / na zimno" },
  { value: "AIRFRYER", label: "Airfryer" },
  { value: "GRILL", label: "Grill" },
] as const;

export const MEAT_PERCENT_PRESETS = [
  { value: 0, label: "Bez mięsa" },
  { value: 30, label: "Sporadycznie" },
  { value: 50, label: "Pół na pół" },
  { value: 75, label: "Głównie mięsne" },
  { value: 100, label: "Codziennie mięso" },
] as const;

export const MEAT_SCOPE_OPTIONS: ReadonlyArray<{
  value: MeatScope;
  label: string;
}> = [
  { value: "MAIN_ONLY", label: "Dotyczy obiadów" },
  { value: "ALL_SLOTS", label: "Wszystkich posiłków" },
];

export const FISH_PREFERENCE_OPTIONS: ReadonlyArray<{
  value: FishPreference;
  label: string;
}> = [
  { value: "NONE", label: "Bez ryb" },
  { value: "OCCASIONAL", label: "1–2× w tyg." },
  { value: "ANY", label: "Dowolnie" },
];

export const PROTEIN_TYPE_LABELS: Record<ProteinType, string> = {
  MEAT: "Mięsne",
  FISH: "Rybne",
  VEGETARIAN: "Bezmięsne",
};

export const DESIRED_PROTEIN_OPTIONS: ReadonlyArray<{
  value: DesiredProteinType;
  label: string;
}> = [
  { value: "ANY", label: "Dowolne" },
  { value: "MEAT", label: "Mięsne" },
  { value: "FISH", label: "Rybne" },
  { value: "VEGETARIAN", label: "Bezmięsne" },
];

export const MEAT_TYPE_OPTIONS: ReadonlyArray<{
  value: MeatType;
  label: string;
}> = ALL_MEAT_TYPES.map((value) => ({
  value,
  label: MEAT_TYPE_LABELS[value],
}));
