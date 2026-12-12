import assert from "node:assert/strict";
import test from "node:test";
import {
  buildRecentMealsContext,
  buildRejectedDraftDishesContext,
  computeMealPlanOutputBudget,
  computeMixingGuidance,
  dedupeTitles,
  extractKeyIngredients,
  normalizeAiNewDish,
  pickMealPlanDiversityProfile,
  pickSlotDiversityCue,
  shuffleArray,
} from "./meal-plan-diversity.ts";

test("extractKeyIngredients pomija podstawowe przyprawy/tłuszcze i ogranicza liczbę pozycji", () => {
  const result = extractKeyIngredients(
    [
      "Sól",
      "pieprz czarny",
      "Oliwa z oliwek",
      "woda",
      "Pierś z kurczaka",
      "  pierś   z kurczaka ",
      "Ryż jaśminowy",
      "Mleczko kokosowe",
      "Papryka czerwona",
      "Imbir świeży",
      "Kolendra",
    ],
    4,
  );

  assert.deepEqual(result, [
    "Pierś z kurczaka",
    "Ryż jaśminowy",
    "Mleczko kokosowe",
    "Papryka czerwona",
  ]);
});

test("buildRecentMealsContext obsługuje Dish oraz customTitle i deduplikuje dania 2-dniowe", () => {
  const result = buildRecentMealsContext(
    [
      {
        date: "2026-12-05",
        slotLabel: "Zupa",
        isLeftover: true,
        dishName: "Zupa pomidorowa",
        customTitle: null,
        categoryLabel: "Zupa",
        tags: ["klasyczna"],
        ingredientNames: ["Passata pomidorowa", "Bulion", "Sól"],
      },
      {
        date: "2026-12-04",
        slotLabel: "Zupa",
        isLeftover: false,
        dishName: "Zupa pomidorowa",
        customTitle: null,
        categoryLabel: "Zupa",
        tags: ["klasyczna", "z ryżem"],
        ingredientNames: ["Passata pomidorowa", "Bulion", "Śmietana 18%", "Ryż"],
      },
      {
        date: "2026-12-04",
        slotLabel: "Obiad / Drugie danie",
        isLeftover: false,
        dishName: null,
        customTitle: "  Kurczak curry z ryżem ",
        categoryLabel: null,
        tags: [],
        ingredientNames: [],
      },
    ],
    40,
  );

  assert.equal(result.length, 2);
  assert.equal(result[0]?.name, "Zupa pomidorowa");
  assert.equal(result[0]?.date, "2026-12-05");
  assert.deepEqual(result[0]?.keyIngredients, ["Passata pomidorowa", "Bulion"]);

  assert.equal(result[1]?.name, "Kurczak curry z ryżem");
  assert.equal(result[1]?.category, null);
});

test("computeMixingGuidance dla MIXED skaluje udział bazy przy małej liczbie świeżych dań", () => {
  const baseDishes = [
    { id: "d1", name: "Pomidorowa", category: "SOUP" as const },
    { id: "d2", name: "Rosół", category: "SOUP" as const },
    { id: "d3", name: "Schabowy", category: "MAIN_COURSE" as const },
    { id: "d4", name: "Risotto", category: "ONE_POT" as const },
  ];

  // 4 dni, sloty SOUP (2 unikalne przy cookTwoDays) + MAIN (4 unikalne) = 6 potrzebnych
  // Tylko 1 świeża potrawa w bazie (d4), bo d1..d3 były użyte ostatnio
  const smallFresh = computeMixingGuidance({
    source: "MIXED",
    daysCount: 4,
    slots: ["SOUP", "MAIN"],
    cookTwoDaysForSoupsAndOnePot: true,
    avoidLast14Days: true,
    dishes: baseDishes,
    recentlyUsedDishIds: new Set(["d1", "d2", "d3"]),
    excludeTitles: [],
  });

  assert.equal(smallFresh.estimatedUniqueMealsNeeded, 6);
  assert.equal(smallFresh.freshEligibleDishesCount, 1);
  assert.equal(smallFresh.maxFromDbUniqueDishes, 1);
  assert.equal(smallFresh.recommendedDbPercent, 17);
  assert.equal(smallFresh.recommendedAiNewPercent, 83);

  // Gdy wykluczymy również d4 przez excludeTitles -> 0% bazy, 100% AI_NEW
  const zeroFresh = computeMixingGuidance({
    source: "MIXED",
    daysCount: 4,
    slots: ["SOUP", "MAIN"],
    cookTwoDaysForSoupsAndOnePot: true,
    avoidLast14Days: true,
    dishes: baseDishes,
    recentlyUsedDishIds: new Set(["d1", "d2", "d3"]),
    excludeTitles: ["risotto"],
  });

  assert.equal(zeroFresh.freshEligibleDishesCount, 0);
  assert.equal(zeroFresh.maxFromDbUniqueDishes, 0);
  assert.equal(zeroFresh.recommendedDbPercent, 0);
  assert.equal(zeroFresh.recommendedAiNewPercent, 100);
});

test("computeMixingGuidance obsługuje DB_ONLY, AI_ONLY i dużą bazę MIXED", () => {
  const manyDishes = Array.from({ length: 10 }, (_, idx) => ({
    id: `m-${idx}`,
    name: `Danie ${idx}`,
    category: "MAIN_COURSE" as const,
  }));

  const fullMixed = computeMixingGuidance({
    source: "MIXED",
    daysCount: 5,
    slots: ["MAIN"],
    cookTwoDaysForSoupsAndOnePot: true,
    avoidLast14Days: true,
    dishes: manyDishes,
    recentlyUsedDishIds: new Set(),
    excludeTitles: [],
  });
  assert.equal(fullMixed.recommendedDbPercent, 70);
  assert.equal(fullMixed.recommendedAiNewPercent, 30);

  const dbOnly = computeMixingGuidance({
    source: "DB_ONLY",
    daysCount: 5,
    slots: ["MAIN"],
    cookTwoDaysForSoupsAndOnePot: true,
    avoidLast14Days: true,
    dishes: manyDishes,
    recentlyUsedDishIds: new Set(),
    excludeTitles: [],
  });
  assert.equal(dbOnly.recommendedDbPercent, 100);
  assert.equal(dbOnly.recommendedAiNewPercent, 0);

  const aiOnly = computeMixingGuidance({
    source: "AI_ONLY",
    daysCount: 5,
    slots: ["MAIN"],
    cookTwoDaysForSoupsAndOnePot: true,
    avoidLast14Days: true,
    dishes: manyDishes,
    recentlyUsedDishIds: new Set(),
    excludeTitles: [],
  });
  assert.equal(aiOnly.recommendedDbPercent, 0);
  assert.equal(aiOnly.recommendedAiNewPercent, 100);
});

test("dedupeTitles deduplikuje bez względu na wielkość liter i zachowuje najnowsze", () => {
  const result = dedupeTitles(
    ["Zupa pomidorowa", "Spaghetti", "  zupa   pomidorowa ", "Curry", "Tacos"],
    3,
  );
  assert.deepEqual(result, ["zupa pomidorowa", "Curry", "Tacos"]);
});

test("normalizeAiNewDish normalizuje pola i odrzuca zbyt krótkie nazwy", () => {
  assert.equal(
    normalizeAiNewDish(
      {
        name: "A",
        category: "MAIN_COURSE",
        defaultServings: 4,
        prepTimeMinutes: 30,
        instructions: "1. Krok",
        tags: [],
        ingredients: [],
      },
      4,
    ),
    null,
  );

  const valid = normalizeAiNewDish(
    {
      name: "  Szakszuka z fetą ",
      category: "BREAKFAST",
      defaultServings: 0,
      prepTimeMinutes: 25,
      instructions: "1. Podsmaż cebulę.",
      tags: ["szybkie", "SZYBKIE", "bez mięsa"],
      ingredients: [
        { name: "Jajka", amount: 4, unit: "SZT", shoppingCategory: "DAIRY" },
        { name: "", amount: 10, unit: "G", shoppingCategory: "OTHER" },
      ],
    },
    2,
  );

  assert.ok(valid);
  assert.equal(valid.name, "Szakszuka z fetą");
  assert.equal(valid.defaultServings, 2);
  assert.deepEqual(valid.tags, ["szybkie", "bez mięsa"]);
  assert.equal(valid.ingredients.length, 1);
});

test("computeMealPlanOutputBudget dobiera pełny budżet 16k i tryb zwięzły dla planu 7-dniowego w AI_ONLY/MIXED", () => {
  const aiOnly7Days = computeMealPlanOutputBudget({
    source: "AI_ONLY",
    daysCount: 7,
    slotsCount: 2,
    mixingGuidance: {
      estimatedUniqueMealsNeeded: 11,
      maxFromDbUniqueDishes: 0,
    },
  });
  assert.equal(aiOnly7Days.estimatedUniqueNewDishes, 11);
  assert.equal(aiOnly7Days.initialMaxOutputTokens, 16000);
  assert.equal(aiOnly7Days.useCompactInstructions, true);
  assert.ok(aiOnly7Days.retryMaxOutputTokens >= 24000);

  const mixed7DaysSmallDb = computeMealPlanOutputBudget({
    source: "MIXED",
    daysCount: 7,
    slotsCount: 2,
    mixingGuidance: {
      estimatedUniqueMealsNeeded: 11,
      maxFromDbUniqueDishes: 3,
    },
  });
  assert.equal(mixed7DaysSmallDb.estimatedUniqueNewDishes, 8);
  assert.equal(mixed7DaysSmallDb.initialMaxOutputTokens, 14120);
  assert.equal(mixed7DaysSmallDb.useCompactInstructions, true);
  assert.ok(mixed7DaysSmallDb.retryMaxOutputTokens >= 24000);
});

test("computeMealPlanOutputBudget obsługuje DB_ONLY oraz krótkie plany MIXED", () => {
  const dbOnly7Days = computeMealPlanOutputBudget({
    source: "DB_ONLY",
    daysCount: 7,
    slotsCount: 2,
    mixingGuidance: {
      estimatedUniqueMealsNeeded: 11,
      maxFromDbUniqueDishes: 11,
    },
  });
  assert.equal(dbOnly7Days.estimatedUniqueNewDishes, 0);
  assert.equal(dbOnly7Days.initialMaxOutputTokens, 8000);
  assert.equal(dbOnly7Days.retryMaxOutputTokens, 16000);
  assert.equal(dbOnly7Days.useCompactInstructions, false);

  const shortMixed = computeMealPlanOutputBudget({
    source: "MIXED",
    daysCount: 3,
    slotsCount: 2,
    mixingGuidance: {
      estimatedUniqueMealsNeeded: 5,
      maxFromDbUniqueDishes: 3,
    },
  });
  assert.equal(shortMixed.estimatedUniqueNewDishes, 2);
  assert.equal(shortMixed.useCompactInstructions, false);
  assert.ok(shortMixed.initialMaxOutputTokens >= 12000);
});

test("shuffleArray nie mutuje oryginału, zachowuje elementy i jest deterministyczne dla podanego rng", () => {
  const original = ["a", "b", "c", "d", "e"];
  let seed = 42;
  const deterministicRng = () => {
    seed = (seed * 1664525 + 1013904223) % 0x100000000;
    return seed / 0x100000000;
  };

  const shuffled = shuffleArray(original, deterministicRng);
  assert.deepEqual(original, ["a", "b", "c", "d", "e"]);
  assert.equal(shuffled.length, original.length);
  assert.deepEqual([...shuffled].sort(), [...original].sort());

  let seed2 = 42;
  const deterministicRng2 = () => {
    seed2 = (seed2 * 1664525 + 1013904223) % 0x100000000;
    return seed2 / 0x100000000;
  };
  assert.deepEqual(shuffled, shuffleArray(original, deterministicRng2));
});

test("buildRejectedDraftDishesContext deduplikuje, wydobywa kluczowe składniki i pilnuje limitu", () => {
  const categoryLabels = {
    BREAKFAST: "Śniadanie",
    SOUP: "Zupa",
    MAIN_COURSE: "Obiad / Drugie danie",
    ONE_POT: "Jednogarnkowe",
    DINNER: "Kolacja",
    SNACK_DESSERT: "Przekąska / Deser",
  };

  const result = buildRejectedDraftDishesContext(
    [
      {
        dishName: "Krem z pomidorów",
        dishCategory: "SOUP",
        proteinType: "VEGETARIAN",
        tags: ["krem", "wegetariańskie"],
        ingredientNames: ["Sól", "Oliwa z oliwek", "Passata pomidorowa", "Bazylia", "Czosnek"],
      },
      {
        dishName: "  krem   z pomidorów ",
        dishCategory: "SOUP",
        proteinType: "VEGETARIAN",
        tags: ["duplikat"],
        ingredientNames: ["Grzanki"],
      },
      {
        dishName: "Łosoś pieczony",
        dishCategory: "MAIN_COURSE",
        proteinType: "FISH",
        tags: ["ryba"],
        ingredientNames: ["Filet z łososia", "Cytryna", "Koperek", "Pieprz"],
      },
      {
        dishName: "Kurczak tikka masala",
        dishCategory: "MAIN_COURSE",
        proteinType: "MEAT",
        tags: ["indyjskie"],
        ingredientNames: ["Pierś z kurczaka", "Ryż basmati", "Jogurt grecki"],
      },
    ],
    categoryLabels,
    2,
  );

  assert.equal(result.length, 2);
  assert.equal(result[0]?.name, "Krem z pomidorów");
  assert.equal(result[0]?.category, "Zupa");
  assert.equal(result[0]?.proteinType, "VEGETARIAN");
  assert.deepEqual(result[0]?.keyIngredients, [
    "Passata pomidorowa",
    "Bazylia",
    "Czosnek",
  ]);
  assert.equal(result[1]?.name, "Łosoś pieczony");
  assert.equal(result[1]?.proteinType, "FISH");
});

test("pickMealPlanDiversityProfile respektuje kuchnię, slot SOUP i flagę regeneracji", () => {
  const anyCuisineProfile = pickMealPlanDiversityProfile({
    cuisine: "",
    slots: ["SOUP", "MAIN"],
    isRegeneration: true,
    rng: () => 0.37,
  });

  assert.equal(anyCuisineProfile.isRegeneration, true);
  assert.match(anyCuisineProfile.variationSeed, /^[0-9a-f]{8}$/);
  assert.equal(anyCuisineProfile.culinaryAngles.length, 3);
  assert.equal(new Set(anyCuisineProfile.culinaryAngles).size, 3);
  assert.equal(anyCuisineProfile.soupDirections.length, 3);
  assert.equal(anyCuisineProfile.cookingFocus.length, 3);
  assert.equal(anyCuisineProfile.carbDirections.length, 3);

  const italianOnlyProfile = pickMealPlanDiversityProfile({
    cuisine: "Włoska",
    slots: ["MAIN"],
    isRegeneration: false,
    rng: () => 0.5,
  });

  assert.equal(italianOnlyProfile.isRegeneration, false);
  assert.deepEqual(italianOnlyProfile.culinaryAngles, []);
  assert.deepEqual(italianOnlyProfile.soupDirections, []);
  assert.equal(italianOnlyProfile.cookingFocus.length, 3);
  assert.equal(italianOnlyProfile.carbDirections.length, 3);
});

test("pickSlotDiversityCue dostosowuje wskazówki do kuchni i slotu", () => {
  const soupCue = pickSlotDiversityCue({
    cuisine: "Dowolna",
    slot: "SOUP",
    rng: () => 0.25,
  });
  assert.match(soupCue.variationSeed, /^[0-9a-f]{8}$/);
  assert.ok(soupCue.culinaryAngle);
  assert.ok(soupCue.soupDirection);
  assert.equal(soupCue.carbDirection, null);

  const mainFixedCuisineCue = pickSlotDiversityCue({
    cuisine: "Polska",
    slot: "MAIN",
    rng: () => 0.75,
  });
  assert.equal(mainFixedCuisineCue.culinaryAngle, null);
  assert.equal(mainFixedCuisineCue.soupDirection, null);
  assert.ok(mainFixedCuisineCue.carbDirection);
  assert.ok(mainFixedCuisineCue.cookingFocus);
});
