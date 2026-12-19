export type DishRatingScore = 1 | 2 | 3 | 4 | 5;

export interface DishRatingSummary {
  averageScore: number | null;
  ratingsCount: number;
  myScore: number | null;
}

export interface DishRatingItemDto {
  userId: string;
  userName: string;
  score: number;
  updatedAt: string;
}

export type DishRatingSortOption =
  | "updated"
  | "rating_desc"
  | "rating_asc"
  | "name";

export type DishRatingFilterOption = "all" | "favorites" | "unrated_by_me";

export type MinRatingThreshold = 2 | 3 | 4 | 5;

export const DISH_RATING_LABELS: Record<DishRatingScore, string> = {
  1: "Nie smakowało",
  2: "Średnie",
  3: "W porządku",
  4: "Smaczne",
  5: "Hit rodzinny!",
};

export const MIN_RATING_THRESHOLD_OPTIONS: ReadonlyArray<{
  value: MinRatingThreshold;
  label: string;
}> = [
  { value: 2, label: "2 ★" },
  { value: 3, label: "3 ★" },
  { value: 4, label: "4 ★" },
  { value: 5, label: "5 ★" },
];

export const EMPTY_RATING_SUMMARY: DishRatingSummary = {
  averageScore: null,
  ratingsCount: 0,
  myScore: null,
};

/**
 * Computes average family rating (rounded to 1 decimal place), total vote count,
 * and the current user's own rating if provided.
 */
export function computeDishRatingSummary(
  ratings: ReadonlyArray<{ userId?: string; score: number }>,
  currentUserId?: string,
): DishRatingSummary {
  if (ratings.length === 0) {
    return {
      averageScore: null,
      ratingsCount: 0,
      myScore: null,
    };
  }

  let sum = 0;
  let myScore: number | null = null;

  for (const rating of ratings) {
    sum += rating.score;
    if (currentUserId && rating.userId === currentUserId) {
      myScore = rating.score;
    }
  }

  const averageScore = Math.round((sum / ratings.length) * 10) / 10;

  return {
    averageScore,
    ratingsCount: ratings.length,
    myScore,
  };
}

/**
 * Checks whether a dish meets an optional minimum rating threshold.
 * Unrated dishes (averageScore === null) are always kept allowed.
 */
export function isDishAllowedByMinRating(
  averageScore: number | null,
  minRatingThreshold: number | null | undefined,
): boolean {
  if (minRatingThreshold === null || minRatingThreshold === undefined) {
    return true;
  }
  if (averageScore === null) {
    return true;
  }
  return averageScore >= minRatingThreshold;
}

/**
 * Formats an average score with a Polish decimal comma (e.g. "4,5").
 */
export function formatPolishAverageScore(score: number): string {
  return (Math.round(score * 10) / 10).toLocaleString("pl-PL", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

/**
 * Returns the Polish pluralized label for the number of ratings.
 */
export function formatRatingsCountLabel(count: number): string {
  if (count === 1) {
    return "1 ocena";
  }
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} oceny`;
  }
  return `${count} ocen`;
}

/**
 * Sorts dishes deterministically according to the selected sort option.
 * Unrated dishes are always placed last when sorting by rating.
 */
export function sortDishesWithRatings<
  T extends {
    name: string;
    updatedAt: string;
    ratingSummary: DishRatingSummary;
  },
>(dishes: readonly T[], sort: DishRatingSortOption): T[] {
  const copy = [...dishes];

  copy.sort((a, b) => {
    if (sort === "name") {
      return a.name.localeCompare(b.name, "pl");
    }

    if (sort === "rating_desc" || sort === "rating_asc") {
      const aScore = a.ratingSummary.averageScore;
      const bScore = b.ratingSummary.averageScore;

      if (aScore === null && bScore === null) {
        return a.name.localeCompare(b.name, "pl");
      }
      if (aScore === null) {
        return 1;
      }
      if (bScore === null) {
        return -1;
      }

      if (aScore !== bScore) {
        return sort === "rating_desc" ? bScore - aScore : aScore - bScore;
      }

      if (a.ratingSummary.ratingsCount !== b.ratingSummary.ratingsCount) {
        return b.ratingSummary.ratingsCount - a.ratingSummary.ratingsCount;
      }

      return b.updatedAt.localeCompare(a.updatedAt) || a.name.localeCompare(b.name, "pl");
    }

    // Default: "updated" (newest first)
    return b.updatedAt.localeCompare(a.updatedAt) || a.name.localeCompare(b.name, "pl");
  });

  return copy;
}
