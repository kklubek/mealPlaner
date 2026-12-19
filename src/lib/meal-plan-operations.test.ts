import assert from "node:assert/strict";
import test from "node:test";
import {
  computeMovedPairedLeftoverDate,
  filterAndSortDishesForSwap,
  findPairedLeftoverEntry,
  findSwapCandidateInSlot,
  isSamePlannedMeal,
  type MealPlanEntryIdentity,
  type SwappableDishCandidate,
} from "./meal-plan-operations.ts";

test("isSamePlannedMeal porównuje po dishId lub znormalizowanym customTitle", () => {
  assert.equal(
    isSamePlannedMeal(
      { dishId: "d1", customTitle: null },
      { dishId: "d1", customTitle: null },
    ),
    true,
  );
  assert.equal(
    isSamePlannedMeal(
      { dishId: "d1", customTitle: null },
      { dishId: "d2", customTitle: null },
    ),
    false,
  );
  assert.equal(
    isSamePlannedMeal(
      { dishId: null, customTitle: "  Zupa  Pomidorowa " },
      { dishId: null, customTitle: "zupa pomidorowa" },
    ),
    true,
  );
  assert.equal(
    isSamePlannedMeal(
      { dishId: "d1", customTitle: "Zupa" },
      { dishId: null, customTitle: "Zupa" },
    ),
    false,
  );
});

test("findPairedLeftoverEntry znajduje powiązany Dzień 2 dla dishId i customTitle", () => {
  const entries: MealPlanEntryIdentity[] = [
    {
      id: "e1",
      date: "2026-12-21T00:00:00.000Z",
      slot: "SOUP",
      dishId: "dish-soup",
      customTitle: null,
      isLeftover: false,
    },
    {
      id: "e2",
      date: "2026-12-22",
      slot: "SOUP",
      dishId: "dish-soup",
      customTitle: null,
      isLeftover: true,
    },
    {
      id: "e3",
      date: "2026-12-23",
      slot: "MAIN",
      dishId: null,
      customTitle: "Leczo domowe",
      isLeftover: false,
    },
    {
      id: "e4",
      date: "2026-12-24",
      slot: "MAIN",
      dishId: null,
      customTitle: "leczo domowe",
      isLeftover: true,
    },
  ];

  assert.equal(findPairedLeftoverEntry(entries[0]!, entries)?.id, "e2");
  assert.equal(findPairedLeftoverEntry(entries[1]!, entries), null);
  assert.equal(findPairedLeftoverEntry(entries[2]!, entries)?.id, "e4");
});

test("findPairedLeftoverEntry ignoruje inne sloty, inne potrawy i dni niekolejne", () => {
  const source: MealPlanEntryIdentity = {
    id: "e1",
    date: "2026-12-21",
    slot: "SOUP",
    dishId: "dish-1",
    customTitle: null,
    isLeftover: false,
  };

  const candidates: MealPlanEntryIdentity[] = [
    source,
    {
      id: "wrong-slot",
      date: "2026-12-22",
      slot: "MAIN",
      dishId: "dish-1",
      customTitle: null,
      isLeftover: true,
    },
    {
      id: "wrong-dish",
      date: "2026-12-22",
      slot: "SOUP",
      dishId: "dish-2",
      customTitle: null,
      isLeftover: true,
    },
    {
      id: "not-leftover",
      date: "2026-12-22",
      slot: "SOUP",
      dishId: "dish-1",
      customTitle: null,
      isLeftover: false,
    },
    {
      id: "wrong-day",
      date: "2026-12-23",
      slot: "SOUP",
      dishId: "dish-1",
      customTitle: null,
      isLeftover: true,
    },
  ];

  assert.equal(findPairedLeftoverEntry(source, candidates), null);
});

test("computeMovedPairedLeftoverDate poprawnie przekracza koniec miesiąca i roku", () => {
  assert.equal(computeMovedPairedLeftoverDate("2026-12-31"), "2027-01-01");
  assert.equal(
    computeMovedPairedLeftoverDate("2026-12-21T00:00:00.000Z"),
    "2026-12-22",
  );
});

test("findSwapCandidateInSlot pomija sourceId oraz excludeIds i preferuje wpis niebędący Dniem 2", () => {
  const entries: MealPlanEntryIdentity[] = [
    {
      id: "src",
      date: "2026-12-21",
      slot: "MAIN",
      dishId: "d1",
      customTitle: null,
      isLeftover: false,
    },
    {
      id: "paired",
      date: "2026-12-22",
      slot: "MAIN",
      dishId: "d1",
      customTitle: null,
      isLeftover: true,
    },
    {
      id: "target-leftover",
      date: "2026-12-23",
      slot: "MAIN",
      dishId: "d2",
      customTitle: null,
      isLeftover: true,
    },
    {
      id: "target-fresh",
      date: "2026-12-23",
      slot: "MAIN",
      dishId: "d3",
      customTitle: null,
      isLeftover: false,
    },
  ];

  assert.equal(
    findSwapCandidateInSlot("src", "2026-12-22", "MAIN", entries, new Set(["paired"])),
    null,
  );
  assert.equal(
    findSwapCandidateInSlot("src", "2026-12-23", "MAIN", entries)?.id,
    "target-fresh",
  );
});

test("filterAndSortDishesForSwap filtruje po nazwie/tagu i slocie oraz sortuje wg dopasowania i ocen", () => {
  const dishes: SwappableDishCandidate[] = [
    {
      id: "d-soup",
      name: "Krem z dyni",
      category: "SOUP",
      tags: ["jesienne", "szybkie"],
      ratingSummary: { averageScore: 5, ratingsCount: 2 },
    },
    {
      id: "d-main-low",
      name: "Kotlet mielony",
      category: "MAIN_COURSE",
      tags: ["klasyczne"],
      ratingSummary: { averageScore: 3, ratingsCount: 1 },
    },
    {
      id: "d-main-high",
      name: "Gulasz wołowy",
      category: "ONE_POT",
      tags: ["na 2 dni", "szybkie"],
      ratingSummary: { averageScore: 4.5, ratingsCount: 3 },
    },
    {
      id: "d-main-unrated",
      name: "Pierogi ruskie",
      category: "MAIN_COURSE",
      tags: ["bez mięsa"],
      ratingSummary: { averageScore: null, ratingsCount: 0 },
    },
    {
      id: "d-current",
      name: "Bigos",
      category: "ONE_POT",
      tags: ["klasyczne"],
      ratingSummary: { averageScore: 5, ratingsCount: 4 },
    },
  ];

  const allSorted = filterAndSortDishesForSwap(dishes, {
    query: "",
    categoryFilter: "ALL",
    slot: "MAIN",
    currentDishId: "d-current",
  });
  assert.deepEqual(
    allSorted.map((d) => d.id),
    ["d-main-high", "d-main-low", "d-main-unrated", "d-soup", "d-current"],
  );

  const slotMatch = filterAndSortDishesForSwap(dishes, {
    query: "",
    categoryFilter: "SLOT_MATCH",
    slot: "SOUP",
  });
  assert.deepEqual(
    slotMatch.map((d) => d.id),
    ["d-soup"],
  );

  const byTag = filterAndSortDishesForSwap(dishes, {
    query: "szybkie",
    categoryFilter: "ALL",
    slot: "MAIN",
  });
  assert.deepEqual(
    byTag.map((d) => d.id),
    ["d-main-high", "d-soup"],
  );
});
