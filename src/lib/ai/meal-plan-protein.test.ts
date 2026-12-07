import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  classifyDishProteinType,
  computeProteinGuidance,
  formatProteinPreviewSummary,
  normalizeDietaryPreferences,
  resolveDishProteinType,
  summarizeDraftProteinBalance,
} from "./meal-plan-protein.ts";

describe("classifyDishProteinType", () => {
  it("classifies meat dishes from ingredients", () => {
    const result = classifyDishProteinType({
      name: "Makaron z kurczakiem",
      ingredients: [
        { name: "Makaron penne", shoppingCategory: "DRY_GOODS" },
        { name: "Pierś z kurczaka", shoppingCategory: "MEAT_FISH" },
      ],
    });
    assert.equal(result, "MEAT");
  });

  it("classifies fish and seafood dishes from ingredients", () => {
    assert.equal(
      classifyDishProteinType({
        name: "Pieczony łosoś z ziemniakami",
        ingredients: [
          { name: "Filet z łososia", shoppingCategory: "MEAT_FISH" },
          { name: "Ziemniaki", shoppingCategory: "PRODUCE" },
        ],
      }),
      "FISH",
    );

    assert.equal(
      classifyDishProteinType({
        name: "Makaron z krewetkami",
        ingredients: [{ name: "Krewetki tygrysie", shoppingCategory: "MEAT_FISH" }],
      }),
      "FISH",
    );
  });

  it("handles vegetarian dishes and plant-based lookalikes without false positives", () => {
    assert.equal(
      classifyDishProteinType({
        name: "Bolognese z soczewicy",
        ingredients: [
          { name: "Czerwona soczewica", shoppingCategory: "DRY_GOODS" },
          { name: "Passata pomidorowa", shoppingCategory: "DRY_GOODS" },
        ],
      }),
      "VEGETARIAN",
    );

    assert.equal(
      classifyDishProteinType({
        name: "Kotlet sojowy w panierce",
        ingredients: [
          { name: "Kotlety sojowe", shoppingCategory: "DRY_GOODS" },
          { name: "Bułka tarta", shoppingCategory: "BAKERY" },
        ],
      }),
      "VEGETARIAN",
    );

    assert.equal(
      classifyDishProteinType({
        name: "Zupa grzybowa na bulionie warzywnym",
        ingredients: [
          { name: "Grzyby leśne", shoppingCategory: "PRODUCE" },
          { name: "Bulion warzywny", shoppingCategory: "OTHER" },
          { name: "Marchewka drobno pokrojona", shoppingCategory: "PRODUCE" },
        ],
      }),
      "VEGETARIAN",
    );
  });

  it("detects bacon inside a legume soup as MEAT", () => {
    const result = classifyDishProteinType({
      name: "Zupa z soczewicy",
      ingredients: [
        { name: "Soczewica", shoppingCategory: "DRY_GOODS" },
        { name: "Boczek wędzony", shoppingCategory: "MEAT_FISH" },
      ],
    });
    assert.equal(result, "MEAT");
  });

  it("falls back to tags and name when ingredients are absent", () => {
    assert.equal(
      classifyDishProteinType({
        name: "Wegetariański rosół",
        tags: ["bez mięsa"],
      }),
      "VEGETARIAN",
    );
    assert.equal(
      classifyDishProteinType({ name: "Dorsz po grecku" }),
      "FISH",
    );
    assert.equal(
      classifyDishProteinType({ name: "Gulasz wołowy" }),
      "MEAT",
    );
  });

  it("corrects AI proteinType when ingredients contradict it", () => {
    assert.equal(
      resolveDishProteinType("VEGETARIAN", {
        name: "Risotto",
        ingredients: [{ name: "Pierś z kurczaka", shoppingCategory: "MEAT_FISH" }],
      }),
      "MEAT",
    );
    assert.equal(
      resolveDishProteinType("MEAT", {
        name: "Naleśniki z serem",
        ingredients: [
          { name: "Mąka pszenna", shoppingCategory: "DRY_GOODS" },
          { name: "Twaróg", shoppingCategory: "DAIRY" },
        ],
      }),
      "VEGETARIAN",
    );
  });
});

describe("normalizeDietaryPreferences", () => {
  it("enforces 0% meat, NONE fish, and disables Friday rule for vegetarian/vegan diets", () => {
    const normalized = normalizeDietaryPreferences({
      defaultDiets: ["STANDARD", "VEGETARIAN"],
      defaultServings: 40,
      defaultMeatPercent: 80,
      defaultMeatScope: "ALL_SLOTS",
      defaultFishPreference: "ANY",
      defaultMeatlessOrFishFriday: true,
    });

    assert.deepEqual(normalized, {
      defaultDiets: ["VEGETARIAN"],
      defaultServings: 30,
      defaultMeatPercent: 0,
      defaultMeatScope: "ALL_SLOTS",
      defaultFishPreference: "NONE",
      defaultMeatlessOrFishFriday: false,
    });
  });

  it("keeps standard meat/fish preferences when non-vegetarian", () => {
    const normalized = normalizeDietaryPreferences({
      defaultDiets: ["STANDARD"],
      defaultServings: 4,
      defaultMeatPercent: 75,
      defaultMeatScope: "MAIN_ONLY",
      defaultFishPreference: "OCCASIONAL",
      defaultMeatlessOrFishFriday: true,
    });

    assert.equal(normalized.defaultMeatPercent, 75);
    assert.equal(normalized.defaultFishPreference, "OCCASIONAL");
    assert.equal(normalized.defaultMeatlessOrFishFriday, true);
  });
});

describe("computeProteinGuidance", () => {
  const weekDates = [
    "2026-12-07", // Pon
    "2026-12-08", // Wt
    "2026-12-09", // Śr
    "2026-12-10", // Czw
    "2026-12-11", // Pt
    "2026-12-12", // Sob
    "2026-12-13", // Nd
  ];

  it("computes MAIN_ONLY counts for 0%, 30%, 50%, 75%, 100%", () => {
    const g0 = computeProteinGuidance({
      targetDates: weekDates,
      slots: ["SOUP", "MAIN"],
      meatPercent: 0,
      meatScope: "MAIN_ONLY",
      fishPreference: "NONE",
      diets: ["STANDARD"],
      meatlessOrFishFriday: false,
    });
    assert.equal(g0.evaluatedSlotsCount, 7);
    assert.equal(g0.targetMeatCount, 0);
    assert.equal(g0.targetFishCount, 0);
    assert.equal(g0.targetVegetarianCount, 7);

    const g30 = computeProteinGuidance({
      targetDates: weekDates,
      slots: ["SOUP", "MAIN"],
      meatPercent: 30,
      meatScope: "MAIN_ONLY",
      fishPreference: "OCCASIONAL",
      diets: ["STANDARD"],
      meatlessOrFishFriday: false,
    });
    assert.equal(g30.targetMeatCount, 2);
    assert.equal(g30.targetNonMeatCount, 5);
    assert.equal(g30.targetFishCount, 2);
    assert.equal(g30.targetVegetarianCount, 3);

    const g50 = computeProteinGuidance({
      targetDates: weekDates,
      slots: ["SOUP", "MAIN"],
      meatPercent: 50,
      meatScope: "MAIN_ONLY",
      fishPreference: "OCCASIONAL",
      diets: ["STANDARD"],
      meatlessOrFishFriday: false,
    });
    assert.equal(g50.targetMeatCount, 4);
    assert.equal(g50.targetFishCount, 1);
    assert.equal(g50.targetVegetarianCount, 2);

    const g75 = computeProteinGuidance({
      targetDates: weekDates,
      slots: ["SOUP", "MAIN"],
      meatPercent: 75,
      meatScope: "MAIN_ONLY",
      fishPreference: "OCCASIONAL",
      diets: ["STANDARD"],
      meatlessOrFishFriday: false,
    });
    assert.equal(g75.targetMeatCount, 5);
    assert.equal(g75.targetFishCount, 1);
    assert.equal(g75.targetVegetarianCount, 1);

    const g100 = computeProteinGuidance({
      targetDates: weekDates,
      slots: ["SOUP", "MAIN"],
      meatPercent: 100,
      meatScope: "MAIN_ONLY",
      fishPreference: "OCCASIONAL",
      diets: ["STANDARD"],
      meatlessOrFishFriday: false,
    });
    assert.equal(g100.targetMeatCount, 7);
    assert.equal(g100.targetNonMeatCount, 0);
    assert.equal(g100.fridayExceptionApplied, false);
  });

  it("applies Friday exception when 100% meat + meatlessOrFishFriday is enabled", () => {
    const guidance = computeProteinGuidance({
      targetDates: weekDates,
      slots: ["MAIN"],
      meatPercent: 100,
      meatScope: "MAIN_ONLY",
      fishPreference: "OCCASIONAL",
      diets: ["STANDARD"],
      meatlessOrFishFriday: true,
    });

    assert.equal(guidance.fridayDatesCount, 1);
    assert.equal(guidance.fridayExceptionApplied, true);
    assert.equal(guidance.targetMeatCount, 6);
    assert.equal(guidance.targetNonMeatCount, 1);
    assert.equal(guidance.targetFishCount, 1);
    assert.equal(guidance.targetVegetarianCount, 0);
    assert.match(formatProteinPreviewSummary(guidance), /piątek bezmięsny\/rybny/);
  });

  it("supports ALL_SLOTS and fallback when MAIN is not selected", () => {
    const allSlots = computeProteinGuidance({
      targetDates: weekDates,
      slots: ["BREAKFAST", "DINNER"],
      meatPercent: 50,
      meatScope: "MAIN_ONLY",
      fishPreference: "ANY",
      diets: ["STANDARD"],
      meatlessOrFishFriday: false,
    });

    assert.equal(allSlots.effectiveScope, "ALL_SLOTS");
    assert.equal(allSlots.appliedToAllSlotsFallback, true);
    assert.equal(allSlots.evaluatedSlotsCount, 14);
    assert.equal(allSlots.targetMeatCount, 7);
    assert.equal(allSlots.targetFishCount, null);
    assert.equal(allSlots.targetVegetarianCount, null);
  });

  it("forces vegetarian targets when VEGAN diet is selected", () => {
    const guidance = computeProteinGuidance({
      targetDates: weekDates,
      slots: ["MAIN"],
      meatPercent: 100,
      meatScope: "MAIN_ONLY",
      fishPreference: "ANY",
      diets: ["VEGAN"],
      meatlessOrFishFriday: true,
    });

    assert.equal(guidance.isStrictVegetarianOrVegan, true);
    assert.equal(guidance.effectiveMeatPercent, 0);
    assert.equal(guidance.fishPreference, "NONE");
    assert.equal(guidance.meatlessOrFishFriday, false);
    assert.equal(guidance.targetMeatCount, 0);
    assert.equal(guidance.targetVegetarianCount, 7);
  });
});

describe("summarizeDraftProteinBalance", () => {
  it("counts MAIN entries in MAIN_ONLY mode when MAIN is present", () => {
    const summary = summarizeDraftProteinBalance(
      [
        { slot: "SOUP", proteinType: "VEGETARIAN" },
        { slot: "MAIN", proteinType: "MEAT" },
        { slot: "MAIN", proteinType: "FISH" },
        { slot: "MAIN", proteinType: "VEGETARIAN" },
      ],
      "MAIN_ONLY",
    );

    assert.deepEqual(summary, {
      scopeLabel: "Bilans obiadów",
      total: 3,
      meat: 1,
      fish: 1,
      vegetarian: 1,
    });
  });

  it("counts all entries in ALL_SLOTS mode", () => {
    const summary = summarizeDraftProteinBalance(
      [
        { slot: "SOUP", proteinType: "VEGETARIAN" },
        { slot: "MAIN", proteinType: "MEAT" },
      ],
      "ALL_SLOTS",
    );

    assert.deepEqual(summary, {
      scopeLabel: "Bilans planu",
      total: 2,
      meat: 1,
      fish: 0,
      vegetarian: 1,
    });
  });
});
