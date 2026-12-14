import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ALL_MEAT_TYPES,
  buildMeatTypesPromptContext,
  classifyDishMeatTypes,
  classifyDishProteinType,
  computeProteinGuidance,
  formatProteinPreviewSummary,
  isDishAllowedByMeatTypes,
  normalizeAllowedMeatTypes,
  normalizeDietaryPreferences,
  resolveDishProteinType,
  resolveSlotProteinConstraint,
  summarizeDraftProteinBalance,
  validateDishAgainstSlotConstraint,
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
      defaultAllowedMeatTypes: ["BEEF", "CHICKEN", "CHICKEN"],
    });

    assert.deepEqual(normalized, {
      defaultDiets: ["VEGETARIAN"],
      defaultServings: 30,
      defaultMeatPercent: 0,
      defaultMeatScope: "ALL_SLOTS",
      defaultFishPreference: "NONE",
      defaultMeatlessOrFishFriday: false,
      defaultAllowedMeatTypes: ["CHICKEN", "BEEF"],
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

describe("normalizeAllowedMeatTypes and buildMeatTypesPromptContext", () => {
  it("deduplicates, orders canonically, ignores invalid values, and collapses all 8 to []", () => {
    assert.deepEqual(
      normalizeAllowedMeatTypes(["BEEF", "INVALID", "CHICKEN", "BEEF", "TURKEY"]),
      ["CHICKEN", "TURKEY", "BEEF"],
    );
    assert.deepEqual(normalizeAllowedMeatTypes([...ALL_MEAT_TYPES]), []);
    assert.deepEqual(normalizeAllowedMeatTypes([]), []);
  });

  it("builds allowed and disallowed labels and clears them when disabled", () => {
    const active = buildMeatTypesPromptContext(["BEEF", "CHICKEN"], false);
    assert.deepEqual(active.allowedMeatTypes, ["CHICKEN", "BEEF"]);
    assert.deepEqual(active.allowedMeatLabels, ["Kurczak", "Wołowina"]);
    assert.equal(active.disallowedMeatLabels.includes("Jagnięcina"), true);
    assert.equal(active.disallowedMeatLabels.includes("Królik"), true);
    assert.equal(active.disallowedMeatLabels.includes("Kurczak"), false);

    const disabled = buildMeatTypesPromptContext(["BEEF", "CHICKEN"], true);
    assert.deepEqual(disabled, {
      allowedMeatTypes: [],
      allowedMeatLabels: [],
      disallowedMeatLabels: [],
    });
  });
});

describe("classifyDishMeatTypes and isDishAllowedByMeatTypes", () => {
  it("detects all 8 meat species and handles cured poultry without false PORK match", () => {
    assert.deepEqual(
      classifyDishMeatTypes({
        name: "Gulasz z królika",
        ingredients: [{ name: "Comber z królika" }],
      }),
      ["RABBIT"],
    );
    assert.deepEqual(
      classifyDishMeatTypes({
        name: "Jagnięcina duszona",
        ingredients: [{ name: "Łopatka jagnięca" }],
      }),
      ["LAMB"],
    );
    assert.deepEqual(
      classifyDishMeatTypes({
        name: "Sznycel cielęcy",
        ingredients: [{ name: "Sznycel z cielęciny" }],
      }),
      ["VEAL"],
    );
    assert.deepEqual(
      classifyDishMeatTypes({
        name: "Pierś z kaczki",
        ingredients: [{ name: "Pierś z kaczki" }],
      }),
      ["DUCK"],
    );
    assert.deepEqual(
      classifyDishMeatTypes({
        name: "Kanapki z szynką z indyka",
        ingredients: [{ name: "Szynka z indyka" }],
      }),
      ["TURKEY"],
    );
    assert.deepEqual(
      classifyDishMeatTypes({
        name: "Parówki drobiowe",
        ingredients: [{ name: "Parówki z kurczaka" }],
      }),
      ["CHICKEN"],
    );
    assert.deepEqual(
      classifyDishMeatTypes({
        name: "Chili con carne",
        ingredients: [
          { name: "Wołowina mielona" },
          { name: "Boczek wędzony" },
        ],
      }),
      ["PORK", "BEEF"],
    );
    assert.deepEqual(
      classifyDishMeatTypes({
        name: "Kotlety sojowe z indyczką (zamiennik)",
        ingredients: [{ name: "Kotlety sojowe" }],
        tags: ["wegańskie"],
      }),
      [],
    );
  });

  it("filters meat dishes against allowedMeatTypes while keeping veg/fish/unspecified", () => {
    const allowed = ["CHICKEN", "TURKEY", "BEEF"] as const;

    assert.equal(
      isDishAllowedByMeatTypes(
        { name: "Kurczak curry", ingredients: [{ name: "Pierś z kurczaka" }] },
        allowed,
      ),
      true,
    );
    assert.equal(
      isDishAllowedByMeatTypes(
        { name: "Tagine z jagnięciny", ingredients: [{ name: "Jagnięcina" }] },
        allowed,
      ),
      false,
    );
    assert.equal(
      isDishAllowedByMeatTypes(
        {
          name: "Chili z wołowiną i boczkiem",
          ingredients: [{ name: "Wołowina mielona" }, { name: "Boczek" }],
        },
        allowed,
      ),
      false,
    );
    assert.equal(
      isDishAllowedByMeatTypes(
        {
          name: "Pieczony łosoś",
          proteinType: "FISH",
          ingredients: [{ name: "Łosoś" }],
        },
        allowed,
      ),
      true,
    );
    assert.equal(
      isDishAllowedByMeatTypes(
        {
          name: "Zupa na bulionie mięsnym",
          proteinType: "MEAT",
          ingredients: [{ name: "Bulion mięsny" }],
        },
        allowed,
      ),
      true,
    );
    assert.equal(
      isDishAllowedByMeatTypes(
        { name: "Gulasz z królika", ingredients: [{ name: "Królik" }] },
        [],
      ),
      true,
    );
  });

  it("propagates allowedMeatTypes into computeProteinGuidance and formatProteinPreviewSummary", () => {
    const guidance = computeProteinGuidance({
      targetDates: ["2026-12-07", "2026-12-08"],
      slots: ["MAIN"],
      meatPercent: 50,
      meatScope: "MAIN_ONLY",
      fishPreference: "NONE",
      diets: ["STANDARD"],
      meatlessOrFishFriday: false,
      allowedMeatTypes: ["CHICKEN", "BEEF"],
    });

    assert.deepEqual(guidance.allowedMeatTypes, ["CHICKEN", "BEEF"]);
    assert.deepEqual(guidance.allowedMeatLabels, ["Kurczak", "Wołowina"]);
    assert.equal(
      formatProteinPreviewSummary(guidance).includes("(mięso: Kurczak, Wołowina)"),
      true,
    );

    const zeroMeat = computeProteinGuidance({
      targetDates: ["2026-12-07"],
      slots: ["MAIN"],
      meatPercent: 0,
      meatScope: "MAIN_ONLY",
      fishPreference: "NONE",
      diets: ["STANDARD"],
      meatlessOrFishFriday: false,
      allowedMeatTypes: ["CHICKEN"],
    });
    assert.deepEqual(zeroMeat.allowedMeatTypes, []);

    const vegan = computeProteinGuidance({
      targetDates: ["2026-12-07"],
      slots: ["MAIN"],
      meatPercent: 100,
      meatScope: "MAIN_ONLY",
      fishPreference: "ANY",
      diets: ["VEGAN"],
      meatlessOrFishFriday: false,
      allowedMeatTypes: ["CHICKEN"],
    });
    assert.deepEqual(vegan.allowedMeatTypes, []);
  });

  it("handles poultry cuts, ribs, bacon declension, and game meat accurately", () => {
    assert.deepEqual(
      classifyDishMeatTypes({
        name: "Udko z indyka pieczone",
        ingredients: [{ name: "Udko z indyka" }],
      }),
      ["TURKEY"],
    );
    assert.deepEqual(
      classifyDishMeatTypes({
        name: "Żeberka wołowe duszone",
        ingredients: [{ name: "Żeberka wołowe" }],
      }),
      ["BEEF"],
    );
    assert.deepEqual(
      classifyDishMeatTypes({
        name: "Żeberka pieczone",
        ingredients: [{ name: "Żeberka" }],
      }),
      ["PORK"],
    );
    assert.deepEqual(
      classifyDishMeatTypes({
        name: "Zupa grochowa z boczkiem",
        ingredients: [{ name: "Groch" }, { name: "Z boczkiem wędzonym" }],
      }),
      ["PORK"],
    );
    assert.equal(
      isDishAllowedByMeatTypes(
        {
          name: "Gulasz z dziczyzny",
          proteinType: "MEAT",
          ingredients: [{ name: "Dziczyzna" }],
        },
        ["CHICKEN", "PORK"],
      ),
      false,
    );
  });
});

describe("resolveSlotProteinConstraint and validateDishAgainstSlotConstraint", () => {
  it("enforces MEAT-only for MAIN when meatPercent=100, while allowing soup flexibility in MAIN_ONLY", () => {
    const mainConstraint = resolveSlotProteinConstraint({
      date: "2026-12-07", // Monday
      slot: "MAIN",
      planSlots: ["SOUP", "MAIN"],
      diets: ["STANDARD"],
      meatPercent: 100,
      meatScope: "MAIN_ONLY",
      fishPreference: "OCCASIONAL",
      meatlessOrFishFriday: false,
      desiredProteinType: "ANY",
      allowedMeatTypes: ["CHICKEN", "PORK"],
    });

    assert.equal(mainConstraint.slotInMeatScope, true);
    assert.deepEqual(mainConstraint.allowedProteinTypes, ["MEAT"]);
    assert.equal(mainConstraint.requiredProteinType, "MEAT");
    assert.deepEqual(mainConstraint.allowedMeatTypes, ["CHICKEN", "PORK"]);

    const soupConstraint = resolveSlotProteinConstraint({
      date: "2026-12-07",
      slot: "SOUP",
      planSlots: ["SOUP", "MAIN"],
      diets: ["STANDARD"],
      meatPercent: 100,
      meatScope: "MAIN_ONLY",
      fishPreference: "OCCASIONAL",
      meatlessOrFishFriday: false,
      desiredProteinType: "ANY",
      allowedMeatTypes: ["CHICKEN", "PORK"],
    });
    assert.equal(soupConstraint.slotInMeatScope, false);
    assert.deepEqual(soupConstraint.allowedProteinTypes, [
      "MEAT",
      "FISH",
      "VEGETARIAN",
    ]);

    const soupAllSlots = resolveSlotProteinConstraint({
      date: "2026-12-07",
      slot: "SOUP",
      planSlots: ["SOUP", "MAIN"],
      diets: ["STANDARD"],
      meatPercent: 100,
      meatScope: "ALL_SLOTS",
      fishPreference: "OCCASIONAL",
      meatlessOrFishFriday: false,
      desiredProteinType: "ANY",
      allowedMeatTypes: ["CHICKEN"],
    });
    assert.equal(soupAllSlots.slotInMeatScope, true);
    assert.deepEqual(soupAllSlots.allowedProteinTypes, ["MEAT"]);
    assert.equal(soupAllSlots.requiredProteinType, "MEAT");
  });

  it("handles Friday meatless exception, 0% meat, strict vege, NONE fish, and explicit overrides", () => {
    const fridayMeatless = resolveSlotProteinConstraint({
      date: "2026-12-11", // Friday
      slot: "MAIN",
      planSlots: ["MAIN"],
      diets: ["STANDARD"],
      meatPercent: 100,
      meatScope: "MAIN_ONLY",
      fishPreference: "OCCASIONAL",
      meatlessOrFishFriday: true,
      desiredProteinType: "ANY",
      allowedMeatTypes: ["CHICKEN"],
    });
    assert.equal(fridayMeatless.isFridayMeatlessSlot, true);
    assert.deepEqual(fridayMeatless.allowedProteinTypes, ["FISH", "VEGETARIAN"]);
    assert.equal(fridayMeatless.requiredProteinType, null);
    assert.deepEqual(fridayMeatless.allowedMeatTypes, []);

    const zeroMeatNoFish = resolveSlotProteinConstraint({
      date: "2026-12-07",
      slot: "MAIN",
      diets: ["STANDARD"],
      meatPercent: 0,
      meatScope: "MAIN_ONLY",
      fishPreference: "NONE",
      meatlessOrFishFriday: false,
      desiredProteinType: "ANY",
      allowedMeatTypes: ["CHICKEN"],
    });
    assert.deepEqual(zeroMeatNoFish.allowedProteinTypes, ["VEGETARIAN"]);
    assert.equal(zeroMeatNoFish.requiredProteinType, "VEGETARIAN");

    const zeroMeatWithFish = resolveSlotProteinConstraint({
      date: "2026-12-07",
      slot: "MAIN",
      diets: ["STANDARD"],
      meatPercent: 0,
      meatScope: "MAIN_ONLY",
      fishPreference: "OCCASIONAL",
      meatlessOrFishFriday: false,
      desiredProteinType: "ANY",
    });
    assert.deepEqual(zeroMeatWithFish.allowedProteinTypes, [
      "FISH",
      "VEGETARIAN",
    ]);

    const strictVege = resolveSlotProteinConstraint({
      date: "2026-12-07",
      slot: "MAIN",
      diets: ["VEGETARIAN"],
      meatPercent: 100,
      meatScope: "ALL_SLOTS",
      fishPreference: "ANY",
      meatlessOrFishFriday: false,
      desiredProteinType: "ANY",
    });
    assert.deepEqual(strictVege.allowedProteinTypes, ["VEGETARIAN"]);
    assert.equal(strictVege.effectiveFishPreference, "NONE");

    const explicitVegAt100 = resolveSlotProteinConstraint({
      date: "2026-12-07",
      slot: "MAIN",
      diets: ["STANDARD"],
      meatPercent: 100,
      meatScope: "MAIN_ONLY",
      fishPreference: "NONE",
      meatlessOrFishFriday: false,
      desiredProteinType: "VEGETARIAN",
      allowedMeatTypes: ["CHICKEN"],
    });
    assert.deepEqual(explicitVegAt100.allowedProteinTypes, ["VEGETARIAN"]);
    assert.equal(explicitVegAt100.requiredProteinType, "VEGETARIAN");
    assert.deepEqual(explicitVegAt100.allowedMeatTypes, []);
  });

  it("validates candidates against protein type, meat species, and explicit AI meat species requirement", () => {
    const meatOnlyChicken = resolveSlotProteinConstraint({
      date: "2026-12-07",
      slot: "MAIN",
      diets: ["STANDARD"],
      meatPercent: 100,
      meatScope: "MAIN_ONLY",
      fishPreference: "NONE",
      meatlessOrFishFriday: false,
      desiredProteinType: "ANY",
      allowedMeatTypes: ["CHICKEN"],
    });

    assert.equal(
      validateDishAgainstSlotConstraint(
        {
          name: "Pierogi z serem",
          proteinType: "VEGETARIAN",
          ingredients: [{ name: "Twaróg" }],
        },
        meatOnlyChicken,
      )?.code,
      "DISALLOWED_PROTEIN_TYPE",
    );

    assert.equal(
      validateDishAgainstSlotConstraint(
        {
          name: "Kurczak z boczkiem",
          proteinType: "MEAT",
          ingredients: [{ name: "Pierś z kurczaka" }, { name: "Boczek" }],
        },
        meatOnlyChicken,
      )?.code,
      "DISALLOWED_MEAT_TYPE",
    );

    assert.equal(
      validateDishAgainstSlotConstraint(
        {
          name: "Pulpety z mięsa mielonego",
          proteinType: "MEAT",
          ingredients: [{ name: "Mięso mielone" }],
        },
        meatOnlyChicken,
        { requireExplicitAllowedMeatSpecies: true },
      )?.code,
      "UNSPECIFIED_MEAT_WHEN_RESTRICTED",
    );

    assert.equal(
      validateDishAgainstSlotConstraint(
        {
          name: "Zupa na bulionie mięsnym",
          proteinType: "MEAT",
          ingredients: [{ name: "Bulion mięsny" }],
        },
        meatOnlyChicken,
        { requireExplicitAllowedMeatSpecies: false },
      ),
      null,
    );

    assert.equal(
      validateDishAgainstSlotConstraint(
        {
          name: "Kurczak w sosie curry",
          proteinType: "MEAT",
          ingredients: [{ name: "Pierś z kurczaka" }, { name: "Mleko kokosowe" }],
        },
        meatOnlyChicken,
        { requireExplicitAllowedMeatSpecies: true },
      ),
      null,
    );

    const noFishNoMeat = resolveSlotProteinConstraint({
      date: "2026-12-07",
      slot: "MAIN",
      diets: ["STANDARD"],
      meatPercent: 0,
      meatScope: "MAIN_ONLY",
      fishPreference: "NONE",
      meatlessOrFishFriday: false,
      desiredProteinType: "ANY",
    });

    assert.equal(
      validateDishAgainstSlotConstraint(
        {
          name: "Pieczony łosoś",
          proteinType: "FISH",
          ingredients: [{ name: "Łosoś" }],
        },
        noFishNoMeat,
      )?.code,
      "DISALLOWED_PROTEIN_TYPE",
    );

    assert.equal(
      validateDishAgainstSlotConstraint(
        {
          name: "Gulasz wołowy",
          proteinType: "MEAT",
          ingredients: [{ name: "Wołowina" }],
        },
        noFishNoMeat,
      )?.code,
      "DISALLOWED_PROTEIN_TYPE",
    );
  });
});
