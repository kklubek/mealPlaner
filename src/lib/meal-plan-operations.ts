import type { DishCategory, MealSlot } from "@prisma/client";
import { SLOT_COMPATIBLE_CATEGORIES } from "./ai/meal-plan-diversity.ts";

export interface MealPlanEntryIdentity {
  id: string;
  date: string;
  slot: MealSlot;
  dishId: string | null;
  customTitle: string | null;
  isLeftover: boolean;
}

export interface SwappableDishCandidate {
  id: string;
  name: string;
  category: DishCategory;
  tags: readonly string[];
  ratingSummary: {
    averageScore: number | null;
    ratingsCount: number;
  };
}

export type SwapCategoryFilter = DishCategory | "ALL" | "SLOT_MATCH";

function addUtcDays(dateStr: string, days: number): string {
  const dt = new Date(`${dateStr}T00:00:00.000Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function normalizeEntryDateString(date: string): string {
  return date.slice(0, 10);
}

function normalizeCustomTitle(title: string | null): string {
  return (title ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

export function isSamePlannedMeal(
  a: Pick<MealPlanEntryIdentity, "dishId" | "customTitle">,
  b: Pick<MealPlanEntryIdentity, "dishId" | "customTitle">,
): boolean {
  if (a.dishId !== null && b.dishId !== null) {
    return a.dishId === b.dishId;
  }
  if (a.dishId === null && b.dishId === null) {
    const titleA = normalizeCustomTitle(a.customTitle);
    const titleB = normalizeCustomTitle(b.customTitle);
    return titleA.length > 0 && titleA === titleB;
  }
  return false;
}

/**
 * Finds the paired "Day 2" (isLeftover) entry linked to a Day 1 meal entry.
 * Returns null if the source itself is already marked as leftover.
 */
export function findPairedLeftoverEntry<T extends MealPlanEntryIdentity>(
  source: T,
  allEntries: readonly T[],
): T | null {
  if (source.isLeftover) {
    return null;
  }

  const nextDateStr = addUtcDays(normalizeEntryDateString(source.date), 1);

  for (const candidate of allEntries) {
    if (candidate.id === source.id) {
      continue;
    }
    if (!candidate.isLeftover || candidate.slot !== source.slot) {
      continue;
    }
    if (normalizeEntryDateString(candidate.date) !== nextDateStr) {
      continue;
    }
    if (isSamePlannedMeal(source, candidate)) {
      return candidate;
    }
  }

  return null;
}

/**
 * Computes the new date for a paired Day 2 leftover entry when Day 1 moves to targetDate.
 */
export function computeMovedPairedLeftoverDate(targetDate: string): string {
  return addUtcDays(normalizeEntryDateString(targetDate), 1);
}

/**
 * Finds an existing entry occupying targetDate + targetSlot to offer atomic swapping.
 * Prefers a non-leftover entry when multiple entries share the same slot.
 */
export function findSwapCandidateInSlot<T extends MealPlanEntryIdentity>(
  sourceId: string,
  targetDate: string,
  targetSlot: MealSlot,
  allEntries: readonly T[],
  excludeIds?: ReadonlySet<string>,
): T | null {
  const normalizedTarget = normalizeEntryDateString(targetDate);
  let fallback: T | null = null;

  for (const entry of allEntries) {
    if (entry.id === sourceId) {
      continue;
    }
    if (excludeIds?.has(entry.id)) {
      continue;
    }
    if (
      entry.slot !== targetSlot ||
      normalizeEntryDateString(entry.date) !== normalizedTarget
    ) {
      continue;
    }
    if (!entry.isLeftover) {
      return entry;
    }
    if (!fallback) {
      fallback = entry;
    }
  }

  return fallback;
}

/**
 * Filters and sorts family dishes for replacing an existing meal plan entry.
 * Prioritizes slot-compatible categories when categoryFilter === "ALL",
 * then higher average rating, then alphabetical order (pl).
 */
export function filterAndSortDishesForSwap<T extends SwappableDishCandidate>(
  dishes: readonly T[],
  options: {
    query: string;
    categoryFilter: SwapCategoryFilter;
    slot: MealSlot;
    currentDishId?: string | null;
  },
): T[] {
  const normalizedQuery = options.query.trim().toLowerCase();
  const compatibleCategories = SLOT_COMPATIBLE_CATEGORIES[options.slot];
  const compatibleSet = new Set<DishCategory>(compatibleCategories);

  const filtered = dishes.filter((dish) => {
    if (options.categoryFilter === "SLOT_MATCH") {
      if (!compatibleSet.has(dish.category)) {
        return false;
      }
    } else if (
      options.categoryFilter !== "ALL" &&
      dish.category !== options.categoryFilter
    ) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    if (dish.name.toLowerCase().includes(normalizedQuery)) {
      return true;
    }

    return dish.tags.some((tag) => tag.toLowerCase().includes(normalizedQuery));
  });

  return [...filtered].sort((a, b) => {
    if (options.currentDishId) {
      const aIsCurrent = a.id === options.currentDishId ? 1 : 0;
      const bIsCurrent = b.id === options.currentDishId ? 1 : 0;
      if (aIsCurrent !== bIsCurrent) {
        return aIsCurrent - bIsCurrent;
      }
    }

    if (options.categoryFilter === "ALL") {
      const aCompat = compatibleSet.has(a.category) ? 0 : 1;
      const bCompat = compatibleSet.has(b.category) ? 0 : 1;
      if (aCompat !== bCompat) {
        return aCompat - bCompat;
      }
    }

    const aScore = a.ratingSummary.averageScore;
    const bScore = b.ratingSummary.averageScore;
    if (aScore !== null && bScore !== null && aScore !== bScore) {
      return bScore - aScore;
    }
    if (aScore !== null && bScore === null) {
      return -1;
    }
    if (aScore === null && bScore !== null) {
      return 1;
    }

    return a.name.localeCompare(b.name, "pl", { sensitivity: "base" });
  });
}
