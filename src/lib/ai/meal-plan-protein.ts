export type ProteinType = "MEAT" | "FISH" | "VEGETARIAN";
export type DesiredProteinType = "ANY" | ProteinType;
export type MeatScope = "MAIN_ONLY" | "ALL_SLOTS";
export type FishPreference = "NONE" | "OCCASIONAL" | "ANY";
export type DietValue =
  | "STANDARD"
  | "VEGETARIAN"
  | "VEGAN"
  | "GLUTEN_FREE"
  | "LACTOSE_FREE"
  | "KETO"
  | "LOW_CALORIE"
  | "KID_FRIENDLY";
export type MealSlotCode = "BREAKFAST" | "SOUP" | "MAIN" | "DINNER" | "SNACK";

export interface FamilyDietaryPreferences {
  defaultDiets: DietValue[];
  defaultServings: number;
  defaultMeatPercent: number;
  defaultMeatScope: MeatScope;
  defaultFishPreference: FishPreference;
  defaultMeatlessOrFishFriday: boolean;
}

export const DEFAULT_FAMILY_PREFERENCES: FamilyDietaryPreferences = {
  defaultDiets: ["STANDARD"],
  defaultServings: 4,
  defaultMeatPercent: 50,
  defaultMeatScope: "MAIN_ONLY",
  defaultFishPreference: "OCCASIONAL",
  defaultMeatlessOrFishFriday: false,
};

const VALID_DIETS = new Set<DietValue>([
  "STANDARD",
  "VEGETARIAN",
  "VEGAN",
  "GLUTEN_FREE",
  "LACTOSE_FREE",
  "KETO",
  "LOW_CALORIE",
  "KID_FRIENDLY",
]);

const WORD_START_BOUNDARY = "(?:^|[^a-ząćęłńóśźż0-9])";

const FISH_REGEX = new RegExp(
  `${WORD_START_BOUNDARY}(?:ryb(?:a|y|e|ę|ą|ie|n|k|$|[^a-ząćęłńóśźż])|łosos|losos|dorsz|tuńczyk|tunczyk|pstrąg|pstrag|makrel|śledź|sledz|śledzi|sledzi|mintaj|morszczuk|halibut|sandacz|karp(?:ia|iem|ie|$|[^a-ząćęłńóśźż])|flądr|fladr|sardynk|szprot|krewetk|kalmar|ośmiornic|osmiornic|małż|malz|owoce morza|mirun|tilapi|filet rybny|paluszki rybne|anchois)`,
  "i",
);

const MEAT_REGEX = new RegExp(
  `${WORD_START_BOUNDARY}(?:kurczak|indyk|drób|drobi|wieprz|wołow|wolow|cielęc|cielec|schab|karkówk|karkowk|polędwic|poledwic|szynk|boczek|boczku|kiełbas|kielbas|parówk|parowk|kabanos|salami|bekon|żeber|zeber|mielon|łopatka|lopatka|udk|udek|podudzi|skrzydełk|skrzydelek|pierś z|piers z|kaczk|gęś|gęs|ges(?:i|ią|$|[^a-ząćęłńóśźż])|jagnięc|jagniec|królik|krolik|wątróbk|watrobk|kaszank|chorizo|prosciutto|pancetta|pepperoni|bulion drobiowy|bulion wołowy|bulion mięsny|wywar mięsny|rosół|rosol|szarpana|golonk|bitki|karczek|pieczeń|pieczen|stek(?:u|i|iem|ów|$|[^a-ząćęłńóśźż]))`,
  "i",
);

const PLANT_SUBSTITUTE_REGEX = new RegExp(
  `${WORD_START_BOUNDARY}(?:tofu|sojow|roślinn|roslinn|wegańs|wegans|wege|bezmięsn|bezmiesn|soczewic|ciecierzyc|fasol|warzywn|grzybow|pieczark|kalafior|dyni|bakłażan|baklazan|seitan|tempeh|jackfruit)`,
  "i",
);

const VEGE_EXPLICIT_REGEX = new RegExp(
  `${WORD_START_BOUNDARY}(?:wegetariań|wegetarian|wegań|wegan|bez mięsa|bezmięsn|bezmiesn|vegetarian|vegan)`,
  "i",
);

/**
 * Returns true if the selected diets strictly exclude meat and fish.
 */
export function isVegetarianOrVeganDiets(diets: readonly string[]): boolean {
  return diets.some((diet) => diet === "VEGETARIAN" || diet === "VEGAN");
}

/**
 * Normalizes and enforces consistency across family dietary preferences.
 */
export function normalizeDietaryPreferences(
  raw?: Partial<{
    defaultDiets: readonly string[] | null;
    defaultServings: number | null;
    defaultMeatPercent: number | null;
    defaultMeatScope: string | null;
    defaultFishPreference: string | null;
    defaultMeatlessOrFishFriday: boolean | null;
  }> | null,
): FamilyDietaryPreferences {
  const rawDiets = Array.isArray(raw?.defaultDiets) ? raw.defaultDiets : [];
  const uniqueValidDiets: DietValue[] = [];
  const seen = new Set<DietValue>();

  for (const item of rawDiets) {
    if (VALID_DIETS.has(item as DietValue)) {
      const typed = item as DietValue;
      if (!seen.has(typed)) {
        seen.add(typed);
        uniqueValidDiets.push(typed);
      }
    }
  }

  const nonStandard = uniqueValidDiets.filter((d) => d !== "STANDARD");
  const normalizedDiets: DietValue[] =
    nonStandard.length > 0 ? nonStandard : ["STANDARD"];

  const rawServings =
    typeof raw?.defaultServings === "number" && Number.isFinite(raw.defaultServings)
      ? Math.round(raw.defaultServings)
      : DEFAULT_FAMILY_PREFERENCES.defaultServings;
  const defaultServings = Math.min(30, Math.max(1, rawServings));

  const rawMeatPercent =
    typeof raw?.defaultMeatPercent === "number" &&
    Number.isFinite(raw.defaultMeatPercent)
      ? Math.round(raw.defaultMeatPercent)
      : DEFAULT_FAMILY_PREFERENCES.defaultMeatPercent;
  const clampedMeatPercent = Math.min(100, Math.max(0, rawMeatPercent));

  const defaultMeatScope: MeatScope =
    raw?.defaultMeatScope === "ALL_SLOTS" ? "ALL_SLOTS" : "MAIN_ONLY";

  const validFishPreference: FishPreference =
    raw?.defaultFishPreference === "NONE" ||
    raw?.defaultFishPreference === "OCCASIONAL" ||
    raw?.defaultFishPreference === "ANY"
      ? raw.defaultFishPreference
      : DEFAULT_FAMILY_PREFERENCES.defaultFishPreference;

  const isStrictVege = isVegetarianOrVeganDiets(normalizedDiets);

  return {
    defaultDiets: normalizedDiets,
    defaultServings,
    defaultMeatPercent: isStrictVege ? 0 : clampedMeatPercent,
    defaultMeatScope,
    defaultFishPreference: isStrictVege ? "NONE" : validFishPreference,
    defaultMeatlessOrFishFriday: isStrictVege
      ? false
      : Boolean(raw?.defaultMeatlessOrFishFriday),
  };
}

export interface ClassifiableDishInput {
  name: string;
  tags?: readonly string[];
  ingredients?: ReadonlyArray<{
    name: string;
    shoppingCategory?: string;
  }>;
}

/**
 * Automatically classifies a dish as MEAT, FISH, or VEGETARIAN using ingredients first,
 * then tags and title without requiring manual dish tagging.
 */
export function classifyDishProteinType(dish: ClassifiableDishInput): ProteinType {
  const ingredients = dish.ingredients ?? [];

  if (ingredients.length > 0) {
    let hasMeat = false;
    let hasFish = false;

    for (const ing of ingredients) {
      const name = ing.name.trim();
      if (!name) {
        continue;
      }
      if (PLANT_SUBSTITUTE_REGEX.test(name)) {
        continue;
      }

      if (FISH_REGEX.test(name)) {
        hasFish = true;
        continue;
      }

      if (MEAT_REGEX.test(name) || ing.shoppingCategory === "MEAT_FISH") {
        hasMeat = true;
      }
    }

    if (hasMeat) {
      return "MEAT";
    }
    if (hasFish) {
      return "FISH";
    }
    return "VEGETARIAN";
  }

  const combinedMeta = `${dish.name} ${(dish.tags ?? []).join(" ")}`.trim();
  if (!combinedMeta) {
    return "VEGETARIAN";
  }

  if (
    VEGE_EXPLICIT_REGEX.test(combinedMeta) ||
    PLANT_SUBSTITUTE_REGEX.test(combinedMeta)
  ) {
    return "VEGETARIAN";
  }
  if (FISH_REGEX.test(combinedMeta)) {
    return "FISH";
  }
  if (MEAT_REGEX.test(combinedMeta)) {
    return "MEAT";
  }

  return "VEGETARIAN";
}

/**
 * Resolves final protein type for an AI dish, overriding obvious ingredient mismatches.
 */
export function resolveDishProteinType(
  aiProteinType: ProteinType | null | undefined,
  dish: ClassifiableDishInput,
): ProteinType {
  const fromIngredients =
    dish.ingredients && dish.ingredients.length > 0
      ? classifyDishProteinType(dish)
      : null;

  if (fromIngredients === "MEAT" || fromIngredients === "FISH") {
    return fromIngredients;
  }

  if (
    aiProteinType === "MEAT" ||
    aiProteinType === "FISH" ||
    aiProteinType === "VEGETARIAN"
  ) {
    if (fromIngredients === "VEGETARIAN" && aiProteinType !== "VEGETARIAN") {
      return "VEGETARIAN";
    }
    return aiProteinType;
  }

  return classifyDishProteinType(dish);
}

export interface ProteinGuidance {
  isStrictVegetarianOrVegan: boolean;
  requestedMeatPercent: number;
  effectiveMeatPercent: number;
  requestedScope: MeatScope;
  effectiveScope: MeatScope;
  appliedToAllSlotsFallback: boolean;
  fishPreference: FishPreference;
  meatlessOrFishFriday: boolean;
  evaluatedSlotsCount: number;
  fridayDatesCount: number;
  fridayExceptionApplied: boolean;
  targetMeatCount: number;
  targetNonMeatCount: number;
  targetFishCount: number | null;
  targetVegetarianCount: number | null;
  availableDishesByProtein?: {
    meat: number;
    fish: number;
    vegetarian: number;
  };
}

/**
 * Deterministically converts percentage & dietary settings into concrete integer meal targets.
 */
export function computeProteinGuidance(args: {
  targetDates: readonly string[];
  slots: readonly MealSlotCode[];
  meatPercent: number;
  meatScope: MeatScope;
  fishPreference: FishPreference;
  diets: readonly string[];
  meatlessOrFishFriday: boolean;
  availableDishesByProtein?: {
    meat: number;
    fish: number;
    vegetarian: number;
  };
}): ProteinGuidance {
  const {
    targetDates,
    slots,
    meatPercent,
    meatScope,
    fishPreference,
    diets,
    meatlessOrFishFriday,
    availableDishesByProtein,
  } = args;

  const isStrictVegetarianOrVegan = isVegetarianOrVeganDiets(diets);
  const clampedMeatPercent = Math.min(100, Math.max(0, Math.round(meatPercent)));
  const effectiveMeatPercent = isStrictVegetarianOrVegan ? 0 : clampedMeatPercent;
  const effectiveFishPreference: FishPreference = isStrictVegetarianOrVegan
    ? "NONE"
    : fishPreference;
  const effectiveMeatlessOrFishFriday = isStrictVegetarianOrVegan
    ? false
    : meatlessOrFishFriday;

  const hasMainSlot = slots.includes("MAIN");
  const effectiveScope: MeatScope =
    meatScope === "MAIN_ONLY" && hasMainSlot ? "MAIN_ONLY" : "ALL_SLOTS";
  const appliedToAllSlotsFallback = meatScope === "MAIN_ONLY" && !hasMainSlot;

  const slotsPerDay =
    effectiveScope === "MAIN_ONLY" ? 1 : Math.max(1, slots.length);
  const evaluatedSlotsCount = Math.max(1, targetDates.length * slotsPerDay);

  let fridayDatesCount = 0;
  for (const dateStr of targetDates) {
    const parsed = new Date(`${dateStr}T00:00:00.000Z`);
    if (!Number.isNaN(parsed.getTime()) && parsed.getUTCDay() === 5) {
      fridayDatesCount += 1;
    }
  }
  const fridayEvaluatedSlotsCount = fridayDatesCount * slotsPerDay;

  const rawMeatTarget = Math.round(
    (evaluatedSlotsCount * effectiveMeatPercent) / 100,
  );
  const maxMeatAllowed = effectiveMeatlessOrFishFriday
    ? Math.max(0, evaluatedSlotsCount - fridayEvaluatedSlotsCount)
    : evaluatedSlotsCount;

  const targetMeatCount = Math.min(rawMeatTarget, maxMeatAllowed);
  const fridayExceptionApplied =
    effectiveMeatlessOrFishFriday && rawMeatTarget > maxMeatAllowed;
  const targetNonMeatCount = Math.max(0, evaluatedSlotsCount - targetMeatCount);

  let targetFishCount: number | null = null;
  let targetVegetarianCount: number | null = null;

  if (effectiveFishPreference === "NONE" || targetNonMeatCount === 0) {
    targetFishCount = 0;
    targetVegetarianCount = targetNonMeatCount;
  } else if (effectiveFishPreference === "OCCASIONAL") {
    const idealFish =
      targetDates.length <= 4 ? 1 : targetDates.length <= 10 ? 2 : 3;
    targetFishCount = Math.min(
      targetNonMeatCount,
      Math.min(idealFish, Math.max(1, Math.floor(targetNonMeatCount / 2))),
    );
    targetVegetarianCount = targetNonMeatCount - targetFishCount;
  }

  return {
    isStrictVegetarianOrVegan,
    requestedMeatPercent: clampedMeatPercent,
    effectiveMeatPercent,
    requestedScope: meatScope,
    effectiveScope,
    appliedToAllSlotsFallback,
    fishPreference: effectiveFishPreference,
    meatlessOrFishFriday: effectiveMeatlessOrFishFriday,
    evaluatedSlotsCount,
    fridayDatesCount,
    fridayExceptionApplied,
    targetMeatCount,
    targetNonMeatCount,
    targetFishCount,
    targetVegetarianCount,
    ...(availableDishesByProtein ? { availableDishesByProtein } : {}),
  };
}

function formatMeatMealsWord(count: number, isMainOnly: boolean): string {
  if (isMainOnly) {
    if (count === 1) return "obiadu";
    return "obiadów";
  }
  if (count === 1) return "posiłku";
  return "posiłków";
}

/**
 * Formats a concise Polish preview sentence summarizing protein targets for UI controls.
 */
export function formatProteinPreviewSummary(guidance: ProteinGuidance): string {
  if (guidance.isStrictVegetarianOrVegan) {
    return "Wyłącznie posiłki bezmięsne (wymuszone przez wybraną dietę).";
  }

  const isMainOnly = guidance.effectiveScope === "MAIN_ONLY";
  const nounGenitive = formatMeatMealsWord(
    guidance.evaluatedSlotsCount,
    isMainOnly,
  );
  const total = guidance.evaluatedSlotsCount;
  const meat = guidance.targetMeatCount;
  const nonMeat = guidance.targetNonMeatCount;

  if (meat === 0) {
    if (guidance.fishPreference === "NONE") {
      return `Bez mięsa i bez ryb — wszystkie ${total} ${nounGenitive} roślinne lub nabiałowo-jajeczne.`;
    }
    if (guidance.targetFishCount !== null && guidance.targetVegetarianCount !== null) {
      return `Bez mięsa — docelowo ${guidance.targetFishCount} rybne i ${guidance.targetVegetarianCount} bezmięsne (z ${total} ${nounGenitive}).`;
    }
    return `Bez mięsa — wszystkie ${total} ${nounGenitive} bezmięsne lub rybne.`;
  }

  if (nonMeat === 0) {
    return `Codziennie mięso — wszystkie ${total} ${nounGenitive} z mięsem.`;
  }

  const parts: string[] = [`${meat} z ${total} ${nounGenitive} z mięsem`];
  if (guidance.targetFishCount !== null && guidance.targetVegetarianCount !== null) {
    if (guidance.targetFishCount > 0) {
      parts.push(`${guidance.targetFishCount} rybne`);
    }
    if (guidance.targetVegetarianCount > 0) {
      parts.push(`${guidance.targetVegetarianCount} bezmięsne`);
    }
  } else {
    parts.push(`${nonMeat} bezmięsne lub rybne`);
  }

  const suffix = guidance.fridayExceptionApplied
    ? " (piątek bezmięsny/rybny jako wyjątek)"
    : "";

  return `Docelowo: ${parts.join(", ")}${suffix}.`;
}

export interface DraftProteinBalanceSummary {
  scopeLabel: string;
  total: number;
  meat: number;
  fish: number;
  vegetarian: number;
}

/**
 * Summarizes actual MEAT / FISH / VEGETARIAN counts in a generated draft.
 */
export function summarizeDraftProteinBalance(
  entries: ReadonlyArray<{
    slot: MealSlotCode;
    proteinType: ProteinType;
  }>,
  meatScope: MeatScope,
): DraftProteinBalanceSummary {
  const hasMain = entries.some((entry) => entry.slot === "MAIN");
  const filterToMain = meatScope === "MAIN_ONLY" && hasMain;
  const relevant = filterToMain
    ? entries.filter((entry) => entry.slot === "MAIN")
    : entries;

  let meat = 0;
  let fish = 0;
  let vegetarian = 0;

  for (const entry of relevant) {
    if (entry.proteinType === "MEAT") {
      meat += 1;
    } else if (entry.proteinType === "FISH") {
      fish += 1;
    } else {
      vegetarian += 1;
    }
  }

  return {
    scopeLabel: filterToMain ? "Bilans obiadów" : "Bilans planu",
    total: relevant.length,
    meat,
    fish,
    vegetarian,
  };
}
