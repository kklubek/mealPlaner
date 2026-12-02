import type { IngredientUnit, ShoppingCategory } from "@prisma/client";

export interface AggregatableIngredient {
  name: string;
  amount: number;
  unit: IngredientUnit;
  shoppingCategory: ShoppingCategory;
}

export interface AggregatableMealPlanEntry {
  servings: number;
  isLeftover: boolean;
  dish: {
    defaultServings: number;
    ingredients: readonly AggregatableIngredient[];
  } | null;
}

export interface AggregatedShoppingItem {
  name: string;
  amount: number;
  unit: IngredientUnit;
  shoppingCategory: ShoppingCategory;
}

export const CATEGORY_ORDER: readonly ShoppingCategory[] = [
  "PRODUCE",
  "MEAT_FISH",
  "DAIRY",
  "BAKERY",
  "DRY_GOODS",
  "SPICES",
  "OTHER",
];

export function normalizeIngredientName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

export function formatDisplayName(name: string): string {
  const collapsed = name.trim().replace(/\s+/g, " ");
  if (!collapsed) {
    return "";
  }
  return collapsed.charAt(0).toUpperCase() + collapsed.slice(1);
}

function roundToTwoDecimals(value: number): number {
  return Math.round(value * 100) / 100;
}

function toBaseUnit(
  amount: number,
  unit: IngredientUnit,
): { baseAmount: number; baseUnit: IngredientUnit } {
  if (unit === "KG") {
    return { baseAmount: amount * 1000, baseUnit: "G" };
  }
  if (unit === "L") {
    return { baseAmount: amount * 1000, baseUnit: "ML" };
  }
  return { baseAmount: amount, baseUnit: unit };
}

function fromBaseUnit(
  baseAmount: number,
  baseUnit: IngredientUnit,
): { amount: number; unit: IngredientUnit } {
  if (baseUnit === "G" && baseAmount >= 1000) {
    return { amount: roundToTwoDecimals(baseAmount / 1000), unit: "KG" };
  }
  if (baseUnit === "ML" && baseAmount >= 1000) {
    return { amount: roundToTwoDecimals(baseAmount / 1000), unit: "L" };
  }
  return { amount: roundToTwoDecimals(baseAmount), unit: baseUnit };
}

export function aggregateShoppingIngredients(
  entries: readonly AggregatableMealPlanEntry[],
): AggregatedShoppingItem[] {
  const buckets = new Map<
    string,
    {
      displayName: string;
      baseAmount: number;
      baseUnit: IngredientUnit;
      shoppingCategory: ShoppingCategory;
    }
  >();

  for (const entry of entries) {
    if (entry.isLeftover || !entry.dish) {
      continue;
    }

    const baseServings = Math.max(entry.dish.defaultServings, 1);
    const scaleFactor = entry.servings / baseServings;

    for (const ingredient of entry.dish.ingredients) {
      const normalizedName = normalizeIngredientName(ingredient.name);
      if (!normalizedName || !Number.isFinite(ingredient.amount) || ingredient.amount <= 0) {
        continue;
      }

      const scaledAmount = ingredient.amount * scaleFactor;
      const { baseAmount, baseUnit } = toBaseUnit(scaledAmount, ingredient.unit);
      const bucketKey = `${normalizedName}::${baseUnit}`;

      const existing = buckets.get(bucketKey);
      if (!existing) {
        buckets.set(bucketKey, {
          displayName: formatDisplayName(ingredient.name),
          baseAmount,
          baseUnit,
          shoppingCategory: ingredient.shoppingCategory,
        });
      } else {
        existing.baseAmount += baseAmount;
        if (
          existing.shoppingCategory === "OTHER" &&
          ingredient.shoppingCategory !== "OTHER"
        ) {
          existing.shoppingCategory = ingredient.shoppingCategory;
        }
      }
    }
  }

  const aggregated: AggregatedShoppingItem[] = [];
  for (const bucket of buckets.values()) {
    const { amount, unit } = fromBaseUnit(bucket.baseAmount, bucket.baseUnit);
    if (amount <= 0) {
      continue;
    }
    aggregated.push({
      name: bucket.displayName,
      amount,
      unit,
      shoppingCategory: bucket.shoppingCategory,
    });
  }

  aggregated.sort((a, b) => {
    const catDiff =
      CATEGORY_ORDER.indexOf(a.shoppingCategory) -
      CATEGORY_ORDER.indexOf(b.shoppingCategory);
    if (catDiff !== 0) {
      return catDiff;
    }
    return a.name.localeCompare(b.name, "pl");
  });

  return aggregated;
}
