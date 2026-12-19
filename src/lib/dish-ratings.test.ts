import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeDishRatingSummary,
  formatPolishAverageScore,
  formatRatingsCountLabel,
  isDishAllowedByMinRating,
  sortDishesWithRatings,
} from "./dish-ratings.ts";

describe("dish-ratings helpers", () => {
  it("computes empty summary when there are no ratings", () => {
    assert.deepEqual(computeDishRatingSummary([], "u1"), {
      averageScore: null,
      ratingsCount: 0,
      myScore: null,
    });
  });

  it("computes summary for a single rating", () => {
    assert.deepEqual(
      computeDishRatingSummary([{ userId: "u1", score: 5 }], "u1"),
      {
        averageScore: 5,
        ratingsCount: 1,
        myScore: 5,
      },
    );
  });

  it("rounds average score to one decimal place and identifies current user score", () => {
    const summary = computeDishRatingSummary(
      [
        { userId: "u1", score: 5 },
        { userId: "u2", score: 4 },
        { userId: "u3", score: 4 },
      ],
      "u2",
    );
    assert.deepEqual(summary, {
      averageScore: 4.3,
      ratingsCount: 3,
      myScore: 4,
    });

    const summaryWithoutMatch = computeDishRatingSummary(
      [
        { userId: "u1", score: 2 },
        { userId: "u3", score: 3 },
      ],
      "u9",
    );
    assert.deepEqual(summaryWithoutMatch, {
      averageScore: 2.5,
      ratingsCount: 2,
      myScore: null,
    });
  });

  it("filters by minimum rating threshold while always keeping unrated dishes", () => {
    assert.equal(isDishAllowedByMinRating(null, null), true);
    assert.equal(isDishAllowedByMinRating(null, 4), true);
    assert.equal(isDishAllowedByMinRating(1, null), true);
    assert.equal(isDishAllowedByMinRating(1, undefined), true);
    assert.equal(isDishAllowedByMinRating(2.9, 3), false);
    assert.equal(isDishAllowedByMinRating(3, 3), true);
    assert.equal(isDishAllowedByMinRating(3.5, 3), true);
    assert.equal(isDishAllowedByMinRating(4.9, 5), false);
    assert.equal(isDishAllowedByMinRating(5, 5), true);
  });

  it("formats average score and Polish plural forms correctly", () => {
    assert.equal(formatPolishAverageScore(4), "4,0");
    assert.equal(formatPolishAverageScore(4.66), "4,7");

    assert.equal(formatRatingsCountLabel(0), "0 ocen");
    assert.equal(formatRatingsCountLabel(1), "1 ocena");
    assert.equal(formatRatingsCountLabel(2), "2 oceny");
    assert.equal(formatRatingsCountLabel(4), "4 oceny");
    assert.equal(formatRatingsCountLabel(5), "5 ocen");
    assert.equal(formatRatingsCountLabel(12), "12 ocen");
    assert.equal(formatRatingsCountLabel(22), "22 oceny");
    assert.equal(formatRatingsCountLabel(25), "25 ocen");
  });

  it("sorts dishes by rating with tie-breakers and keeps unrated dishes last", () => {
    const items = [
      {
        name: "Bigos",
        updatedAt: "2026-12-01T10:00:00.000Z",
        ratingSummary: { averageScore: null, ratingsCount: 0, myScore: null },
      },
      {
        name: "Rosół",
        updatedAt: "2026-12-02T10:00:00.000Z",
        ratingSummary: { averageScore: 4.5, ratingsCount: 1, myScore: null },
      },
      {
        name: "Pierogi",
        updatedAt: "2026-12-03T10:00:00.000Z",
        ratingSummary: { averageScore: 4.5, ratingsCount: 3, myScore: 5 },
      },
      {
        name: "Krupnik",
        updatedAt: "2026-12-04T10:00:00.000Z",
        ratingSummary: { averageScore: 2, ratingsCount: 2, myScore: 2 },
      },
      {
        name: "Barszcz",
        updatedAt: "2026-12-05T10:00:00.000Z",
        ratingSummary: { averageScore: null, ratingsCount: 0, myScore: null },
      },
    ];

    assert.deepEqual(
      sortDishesWithRatings(items, "rating_desc").map((d) => d.name),
      ["Pierogi", "Rosół", "Krupnik", "Barszcz", "Bigos"],
    );

    assert.deepEqual(
      sortDishesWithRatings(items, "rating_asc").map((d) => d.name),
      ["Krupnik", "Pierogi", "Rosół", "Barszcz", "Bigos"],
    );

    assert.deepEqual(
      sortDishesWithRatings(items, "name").map((d) => d.name),
      ["Barszcz", "Bigos", "Krupnik", "Pierogi", "Rosół"],
    );

    assert.deepEqual(
      sortDishesWithRatings(items, "updated").map((d) => d.name),
      ["Barszcz", "Krupnik", "Pierogi", "Rosół", "Bigos"],
    );
  });
});
