import type { IngredientUnit, MealSlot, ShoppingCategory } from "@prisma/client";

export const MAX_LEFTOVER_LOOKAHEAD_DAYS = 3;

export interface AggregatableIngredient {
  name: string;
  amount: number;
  unit: IngredientUnit;
  shoppingCategory: ShoppingCategory;
}

export interface AggregatableMealPlanEntry {
  date?: string; // YYYY-MM-DD (UTC)
  slot?: MealSlot;
  dishId?: string | null;
  servings: number;
  isLeftover: boolean;
  dish: {
    id?: string;
    defaultServings: number;
    ingredients: readonly AggregatableIngredient[];
  } | null;
}

export interface ShoppingRangeOptions {
  dateFrom: string; // YYYY-MM-DD
  dateTo: string; // YYYY-MM-DD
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

const MS_PER_DAY = 86_400_000;

function normalizeDateOnly(date: string): string {
  return date.slice(0, 10);
}

function addUtcDays(dateStr: string, days: number): string {
  const dt = new Date(`${dateStr}T00:00:00.000Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function diffUtcDays(laterDate: string, earlierDate: string): number {
  const laterMs = Date.parse(`${laterDate}T00:00:00.000Z`);
  const earlierMs = Date.parse(`${earlierDate}T00:00:00.000Z`);
  return Math.round((laterMs - earlierMs) / MS_PER_DAY);
}

function hasFreshAnchorWithinWindow(
  anchorDates: readonly string[] | undefined,
  entryDate: string,
): boolean {
  if (!anchorDates) {
    return false;
  }
  for (const anchorDate of anchorDates) {
    const gap = diffUtcDays(entryDate, anchorDate);
    if (gap >= 0 && gap <= MAX_LEFTOVER_LOOKAHEAD_DAYS) {
      return true;
    }
  }
  return false;
}

/**
 * Selects entries that should contribute ingredients to a shopping list for [dateFrom, dateTo].
 * - Fresh entries (isLeftover === false) within [dateFrom, dateTo] are always included.
 * - Leftover entries within [dateFrom, dateTo] are included when anchored to a fresh entry
 *   of the same dish within MAX_LEFTOVER_LOOKAHEAD_DAYS days (including same day).
 * - Leftover entries right after dateTo (up to MAX_LEFTOVER_LOOKAHEAD_DAYS) are included
 *   only as a consecutive day-by-day chain (same dishId and slot) from an included entry
 *   still anchored within MAX_LEFTOVER_LOOKAHEAD_DAYS days of a fresh entry in [dateFrom, dateTo].
 */
export function selectEntriesForShoppingRange<
  T extends AggregatableMealPlanEntry,
>(entries: readonly T[], range: ShoppingRangeOptions): T[] {
  const dateFrom = normalizeDateOnly(range.dateFrom);
  const dateTo = normalizeDateOnly(range.dateTo);

  const candidates: Array<{
    entry: T;
    entryDate: string;
    dishId: string;
  }> = [];

  for (const entry of entries) {
    if (!entry.dish || !entry.date) {
      continue;
    }
    const dishId = entry.dishId ?? entry.dish.id ?? null;
    if (!dishId) {
      continue;
    }
    candidates.push({
      entry,
      entryDate: normalizeDateOnly(entry.date),
      dishId,
    });
  }

  candidates.sort((a, b) => {
    const dateCmp = a.entryDate.localeCompare(b.entryDate);
    if (dateCmp !== 0) {
      return dateCmp;
    }
    if (a.entry.isLeftover !== b.entry.isLeftover) {
      return a.entry.isLeftover ? 1 : -1;
    }
    return 0;
  });

  const freshAnchorDatesByDishId = new Map<string, string[]>();
  const includedChainKeys = new Set<string>();
  const selected: T[] = [];

  for (const { entry, entryDate, dishId } of candidates) {
    if (entryDate < dateFrom) {
      continue;
    }

    if (entryDate <= dateTo) {
      if (!entry.isLeftover) {
        selected.push(entry);
        const anchors = freshAnchorDatesByDishId.get(dishId);
        if (anchors) {
          anchors.push(entryDate);
        } else {
          freshAnchorDatesByDishId.set(dishId, [entryDate]);
        }
        if (entry.slot) {
          includedChainKeys.add(`${dishId}::${entry.slot}::${entryDate}`);
        }
      } else if (
        hasFreshAnchorWithinWindow(
          freshAnchorDatesByDishId.get(dishId),
          entryDate,
        )
      ) {
        selected.push(entry);
        if (entry.slot) {
          includedChainKeys.add(`${dishId}::${entry.slot}::${entryDate}`);
        }
      }
      continue;
    }

    // entryDate > dateTo: only allow consecutive leftover chains anchored inside [dateFrom, dateTo]
    if (
      !entry.isLeftover ||
      !entry.slot ||
      diffUtcDays(entryDate, dateTo) > MAX_LEFTOVER_LOOKAHEAD_DAYS
    ) {
      continue;
    }

    const prevDayKey = `${dishId}::${entry.slot}::${addUtcDays(entryDate, -1)}`;
    if (
      includedChainKeys.has(prevDayKey) &&
      hasFreshAnchorWithinWindow(
        freshAnchorDatesByDishId.get(dishId),
        entryDate,
      )
    ) {
      selected.push(entry);
      includedChainKeys.add(`${dishId}::${entry.slot}::${entryDate}`);
    }
  }

  return selected;
}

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
  range?: ShoppingRangeOptions,
): AggregatedShoppingItem[] {
  const effectiveEntries = range
    ? selectEntriesForShoppingRange(entries, range)
    : entries;

  const buckets = new Map<
    string,
    {
      displayName: string;
      baseAmount: number;
      baseUnit: IngredientUnit;
      shoppingCategory: ShoppingCategory;
    }
  >();

  for (const entry of effectiveEntries) {
    if (!entry.dish) {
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
