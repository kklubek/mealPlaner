export type ProteinType = "MEAT" | "FISH" | "VEGETARIAN";
export type DesiredProteinType = "ANY" | ProteinType;
export type MeatScope = "MAIN_ONLY" | "ALL_SLOTS";
export type FishPreference = "NONE" | "OCCASIONAL" | "ANY";
export type MeatType =
  | "CHICKEN"
  | "TURKEY"
  | "PORK"
  | "BEEF"
  | "DUCK"
  | "VEAL"
  | "LAMB"
  | "RABBIT";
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

export const ALL_MEAT_TYPES: readonly MeatType[] = [
  "CHICKEN",
  "TURKEY",
  "PORK",
  "BEEF",
  "DUCK",
  "VEAL",
  "LAMB",
  "RABBIT",
];

export const COMMON_MEAT_TYPES: readonly MeatType[] = [
  "CHICKEN",
  "TURKEY",
  "PORK",
  "BEEF",
];

export const MEAT_TYPE_LABELS: Record<MeatType, string> = {
  CHICKEN: "Kurczak",
  TURKEY: "Indyk",
  PORK: "Wieprzowina",
  BEEF: "Wołowina",
  DUCK: "Kaczka / gęś",
  VEAL: "Cielęcina",
  LAMB: "Jagnięcina",
  RABBIT: "Królik",
};

export interface FamilyDietaryPreferences {
  defaultDiets: DietValue[];
  defaultServings: number;
  defaultMeatPercent: number;
  defaultMeatScope: MeatScope;
  defaultFishPreference: FishPreference;
  defaultMeatlessOrFishFriday: boolean;
  defaultAllowedMeatTypes: MeatType[];
}

export const DEFAULT_FAMILY_PREFERENCES: FamilyDietaryPreferences = {
  defaultDiets: ["STANDARD"],
  defaultServings: 4,
  defaultMeatPercent: 50,
  defaultMeatScope: "MAIN_ONLY",
  defaultFishPreference: "OCCASIONAL",
  defaultMeatlessOrFishFriday: false,
  defaultAllowedMeatTypes: [],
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
  `${WORD_START_BOUNDARY}(?:kurczak|indyk|drób|drobi|wieprz|wołow|wolow|cielęc|cielec|schab|karkówk|karkowk|polędwic|poledwic|szynk|boczek|boczk|kiełbas|kielbas|parówk|parowk|kabanos|salami|bekon|żeber|zeber|mielon|łopatka|lopatka|udk|udek|podudzi|skrzydełk|skrzydelek|pierś z|piers z|kaczk|gęś|gęs|ges(?:i|ią|$|[^a-ząćęłńóśźż])|jagnięc|jagniec|królik|krolik|dziczyzn|sarnin|baran(?:in|i)|wątróbk|watrobk|kaszank|chorizo|prosciutto|pancetta|pepperoni|bulion drobiowy|bulion wołowy|bulion mięsny|wywar mięsny|rosół|rosol|szarpana|golonk|bitki|karczek|pieczeń|pieczen|stek(?:u|i|iem|ów|$|[^a-ząćęłńóśźż]))`,
  "i",
);

const TURKEY_TYPE_REGEX = new RegExp(
  `${WORD_START_BOUNDARY}(?:indyk|indycz)`,
  "i",
);
const DUCK_TYPE_REGEX = new RegExp(
  `${WORD_START_BOUNDARY}(?:kaczk|kacz(?:ego|ym|ej|a|e|ę)|gęś|gęs|ges(?:i|ią|$|[^a-ząćęłńóśźż]))`,
  "i",
);
const CHICKEN_EXPLICIT_REGEX = new RegExp(
  `${WORD_START_BOUNDARY}(?:kurczak|kurcz|kurzęc|kurzec)`,
  "i",
);
const POULTRY_GENERIC_REGEX = new RegExp(
  `${WORD_START_BOUNDARY}(?:drób|drobiow|skrzydełk|skrzydelek|podudzi|udk[ao]|udek|udkiem|bulion drobiowy)`,
  "i",
);
const BEEF_TYPE_REGEX = new RegExp(
  `${WORD_START_BOUNDARY}(?:wołow|wolow|antrykot|rostbef|bresaola|bulion wołow|bulion wolow|stek(?:u|i|iem|ów|$|[^a-ząćęłńóśźż]))`,
  "i",
);
const VEAL_TYPE_REGEX = new RegExp(
  `${WORD_START_BOUNDARY}(?:cielęc|cielec|cielak)`,
  "i",
);
const LAMB_TYPE_REGEX = new RegExp(
  `${WORD_START_BOUNDARY}(?:jagnięc|jagniec|baran(?:in|i))`,
  "i",
);
const RABBIT_TYPE_REGEX = new RegExp(
  `${WORD_START_BOUNDARY}(?:królik|krolik|królicz|krolicz)`,
  "i",
);
const PORK_EXPLICIT_REGEX = new RegExp(
  `${WORD_START_BOUNDARY}(?:wieprz|schab|karkówk|karkowk|karczek|boczek|boczk|bekon|golonk|chorizo|pancetta|prosciutto|salami|kaszank|smalec)`,
  "i",
);
const CURED_MEAT_GENERIC_REGEX = new RegExp(
  `${WORD_START_BOUNDARY}(?:szynk|kiełbas|kielbas|parówk|parowk|kabanos|żeberk|zeberk|żeberek|zeberek)`,
  "i",
);
const OTHER_DISALLOWED_MEAT_REGEX = new RegExp(
  `${WORD_START_BOUNDARY}(?:dziczyzn|sarnin|jeleń|jeleni|z dzika|bażant|bazant|przepiórk|przepiork|perliczk|koźlęc|kozlec|konin|strusin)`,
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

const VALID_MEAT_TYPES = new Set<MeatType>(ALL_MEAT_TYPES);

/**
 * Normalizes allowed meat types: filters invalid entries, deduplicates,
 * sorts in canonical order, and collapses selecting all 8 types to [] ("Dowolne").
 */
export function normalizeAllowedMeatTypes(
  raw?: readonly string[] | null,
): MeatType[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return [];
  }

  const selected = new Set<MeatType>();
  for (const item of raw) {
    if (VALID_MEAT_TYPES.has(item as MeatType)) {
      selected.add(item as MeatType);
    }
  }

  if (selected.size === 0 || selected.size >= ALL_MEAT_TYPES.length) {
    return [];
  }

  return ALL_MEAT_TYPES.filter((meatType) => selected.has(meatType));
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
    defaultAllowedMeatTypes: readonly string[] | null;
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
    defaultAllowedMeatTypes: normalizeAllowedMeatTypes(
      raw?.defaultAllowedMeatTypes,
    ),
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

function detectMeatTypesInText(text: string, target: Set<MeatType>): void {
  const hasTurkey = TURKEY_TYPE_REGEX.test(text);
  const hasDuck = DUCK_TYPE_REGEX.test(text);
  const hasChickenExplicit = CHICKEN_EXPLICIT_REGEX.test(text);
  const hasChicken =
    hasChickenExplicit ||
    (!hasTurkey && !hasDuck && POULTRY_GENERIC_REGEX.test(text));
  const hasBeef = BEEF_TYPE_REGEX.test(text);
  const hasVeal = VEAL_TYPE_REGEX.test(text);
  const hasLamb = LAMB_TYPE_REGEX.test(text);
  const hasRabbit = RABBIT_TYPE_REGEX.test(text);

  if (hasChicken) target.add("CHICKEN");
  if (hasTurkey) target.add("TURKEY");
  if (hasBeef) target.add("BEEF");
  if (hasDuck) target.add("DUCK");
  if (hasVeal) target.add("VEAL");
  if (hasLamb) target.add("LAMB");
  if (hasRabbit) target.add("RABBIT");

  const hasOtherSpecificSpecies =
    hasChicken || hasTurkey || hasDuck || hasBeef || hasVeal || hasLamb || hasRabbit;

  if (
    PORK_EXPLICIT_REGEX.test(text) ||
    (!hasOtherSpecificSpecies && CURED_MEAT_GENERIC_REGEX.test(text))
  ) {
    target.add("PORK");
  }
}

/**
 * Checks whether a dish contains meat species outside the 8 tracked MeatType options (e.g. game meat).
 */
export function hasOtherDisallowedMeatSpecies(dish: ClassifiableDishInput): boolean {
  const ingredients = dish.ingredients ?? [];

  if (ingredients.length > 0) {
    for (const ing of ingredients) {
      const name = ing.name.trim();
      if (!name || PLANT_SUBSTITUTE_REGEX.test(name)) {
        continue;
      }
      if (OTHER_DISALLOWED_MEAT_REGEX.test(name)) {
        return true;
      }
    }
  }

  const combinedMeta = `${dish.name} ${(dish.tags ?? []).join(" ")}`.trim();
  if (
    combinedMeta &&
    !VEGE_EXPLICIT_REGEX.test(combinedMeta) &&
    (ingredients.length > 0 || !PLANT_SUBSTITUTE_REGEX.test(combinedMeta))
  ) {
    if (OTHER_DISALLOWED_MEAT_REGEX.test(combinedMeta)) {
      return true;
    }
  }

  return false;
}

/**
 * Classifies specific meat species used in a dish (from ingredients first, then title/tags).
 */
export function classifyDishMeatTypes(dish: ClassifiableDishInput): MeatType[] {
  const detected = new Set<MeatType>();
  const ingredients = dish.ingredients ?? [];

  if (ingredients.length > 0) {
    for (const ing of ingredients) {
      const name = ing.name.trim();
      if (!name || PLANT_SUBSTITUTE_REGEX.test(name)) {
        continue;
      }
      detectMeatTypesInText(name, detected);
    }
  }

  const combinedMeta = `${dish.name} ${(dish.tags ?? []).join(" ")}`.trim();
  if (
    combinedMeta &&
    !VEGE_EXPLICIT_REGEX.test(combinedMeta) &&
    (ingredients.length > 0 || !PLANT_SUBSTITUTE_REGEX.test(combinedMeta))
  ) {
    detectMeatTypesInText(combinedMeta, detected);
  }

  return ALL_MEAT_TYPES.filter((meatType) => detected.has(meatType));
}

/**
 * Checks whether a dish is compatible with the allowed meat species filter.
 */
export function isDishAllowedByMeatTypes(
  dish: ClassifiableDishInput & { proteinType?: ProteinType },
  allowedMeatTypes: readonly MeatType[],
): boolean {
  const normalizedAllowed = normalizeAllowedMeatTypes(allowedMeatTypes);
  if (normalizedAllowed.length === 0) {
    return true;
  }

  const proteinType = dish.proteinType ?? classifyDishProteinType(dish);
  if (proteinType !== "MEAT") {
    return true;
  }

  if (hasOtherDisallowedMeatSpecies(dish)) {
    return false;
  }

  const detected = classifyDishMeatTypes(dish);
  if (detected.length === 0) {
    return true;
  }

  return detected.every((meatType) => normalizedAllowed.includes(meatType));
}

export interface MeatTypesPromptContext {
  allowedMeatTypes: MeatType[];
  allowedMeatLabels: string[];
  disallowedMeatLabels: string[];
}

/**
 * Builds Polish allowed/disallowed meat labels for AI prompts.
 */
export function buildMeatTypesPromptContext(
  allowedMeatTypes: readonly string[] | null | undefined,
  disabled: boolean,
): MeatTypesPromptContext {
  if (disabled) {
    return {
      allowedMeatTypes: [],
      allowedMeatLabels: [],
      disallowedMeatLabels: [],
    };
  }

  const normalized = normalizeAllowedMeatTypes(allowedMeatTypes);
  if (normalized.length === 0) {
    return {
      allowedMeatTypes: [],
      allowedMeatLabels: [],
      disallowedMeatLabels: [],
    };
  }

  const allowedSet = new Set(normalized);
  return {
    allowedMeatTypes: normalized,
    allowedMeatLabels: normalized.map((mt) => MEAT_TYPE_LABELS[mt]),
    disallowedMeatLabels: ALL_MEAT_TYPES.filter((mt) => !allowedSet.has(mt)).map(
      (mt) => MEAT_TYPE_LABELS[mt],
    ),
  };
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
  allowedMeatTypes: MeatType[];
  allowedMeatLabels: string[];
  disallowedMeatLabels: string[];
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
  allowedMeatTypes?: readonly string[];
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
    ...buildMeatTypesPromptContext(
      args.allowedMeatTypes,
      isStrictVegetarianOrVegan || effectiveMeatPercent === 0,
    ),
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
  const meatScopeSuffix =
    guidance.targetMeatCount > 0 && guidance.allowedMeatLabels.length > 0
      ? ` (mięso: ${guidance.allowedMeatLabels.join(", ")})`
      : "";

  return `Docelowo: ${parts.join(", ")}${suffix}${meatScopeSuffix}.`;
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

export interface SlotProteinConstraint {
  isStrictVegetarianOrVegan: boolean;
  isFridayMeatlessSlot: boolean;
  slotInMeatScope: boolean;
  effectiveMeatPercent: number;
  effectiveFishPreference: FishPreference;
  allowedProteinTypes: ProteinType[];
  requiredProteinType: ProteinType | null;
  allowedMeatTypes: MeatType[];
  allowedMeatLabels: string[];
  disallowedMeatLabels: string[];
}

/**
 * Deterministically resolves allowed protein types and allowed meat species for a single draft slot.
 */
export function resolveSlotProteinConstraint(args: {
  date: string;
  slot: MealSlotCode;
  planSlots?: readonly MealSlotCode[];
  diets: readonly string[];
  meatPercent?: number;
  meatScope?: MeatScope;
  fishPreference: FishPreference;
  meatlessOrFishFriday: boolean;
  desiredProteinType: DesiredProteinType;
  allowedMeatTypes?: readonly string[];
}): SlotProteinConstraint {
  const isStrictVegetarianOrVegan = isVegetarianOrVeganDiets(args.diets);
  const rawMeatPercent =
    typeof args.meatPercent === "number" && Number.isFinite(args.meatPercent)
      ? Math.round(args.meatPercent)
      : 50;
  const effectiveMeatPercent = isStrictVegetarianOrVegan
    ? 0
    : Math.min(100, Math.max(0, rawMeatPercent));
  const effectiveFishPreference: FishPreference = isStrictVegetarianOrVegan
    ? "NONE"
    : args.fishPreference;
  const effectiveMeatlessFriday = isStrictVegetarianOrVegan
    ? false
    : args.meatlessOrFishFriday;

  const parsedDate = new Date(`${args.date}T00:00:00.000Z`);
  const isFriday = !Number.isNaN(parsedDate.getTime()) && parsedDate.getUTCDay() === 5;
  const isFridayMeatlessSlot = effectiveMeatlessFriday && isFriday;

  const effectivePlanSlots =
    args.planSlots && args.planSlots.length > 0 ? args.planSlots : [args.slot];
  const hasMain = effectivePlanSlots.includes("MAIN");
  const requestedScope = args.meatScope ?? "MAIN_ONLY";
  const effectiveScope: MeatScope =
    requestedScope === "MAIN_ONLY" && hasMain ? "MAIN_ONLY" : "ALL_SLOTS";
  const slotInMeatScope =
    effectiveScope === "ALL_SLOTS" || args.slot === "MAIN";

  let allowedProteinTypes: ProteinType[];
  if (isStrictVegetarianOrVegan) {
    allowedProteinTypes = ["VEGETARIAN"];
  } else if (args.desiredProteinType !== "ANY") {
    const desired = args.desiredProteinType;
    const isDesiredAllowed =
      (desired === "MEAT" &&
        !isFridayMeatlessSlot &&
        effectiveMeatPercent > 0) ||
      (desired === "FISH" && effectiveFishPreference !== "NONE") ||
      desired === "VEGETARIAN";

    if (isDesiredAllowed) {
      allowedProteinTypes = [desired];
    } else {
      allowedProteinTypes = [];
    }
  } else {
    const nextAllowed: ProteinType[] = [];
    const strictMeatOnlySlot =
      effectiveMeatPercent === 100 && slotInMeatScope && !isFridayMeatlessSlot;

    if (!isFridayMeatlessSlot && effectiveMeatPercent > 0) {
      nextAllowed.push("MEAT");
    }
    if (effectiveFishPreference !== "NONE" && !strictMeatOnlySlot) {
      nextAllowed.push("FISH");
    }
    if (!strictMeatOnlySlot) {
      nextAllowed.push("VEGETARIAN");
    }
    allowedProteinTypes = nextAllowed;
  }

  const requiredProteinType: ProteinType | null =
    allowedProteinTypes.length === 1 ? (allowedProteinTypes[0] ?? null) : null;
  const meatDisabled =
    isStrictVegetarianOrVegan || !allowedProteinTypes.includes("MEAT");

  return {
    isStrictVegetarianOrVegan,
    isFridayMeatlessSlot,
    slotInMeatScope,
    effectiveMeatPercent,
    effectiveFishPreference,
    allowedProteinTypes,
    requiredProteinType,
    ...buildMeatTypesPromptContext(args.allowedMeatTypes, meatDisabled),
  };
}

export interface SlotConstraintViolation {
  code:
    | "DISALLOWED_PROTEIN_TYPE"
    | "DISALLOWED_MEAT_TYPE"
    | "UNSPECIFIED_MEAT_WHEN_RESTRICTED";
  message: string;
}

const PROTEIN_TYPE_PL_LABELS: Record<ProteinType, string> = {
  MEAT: "mięsne",
  FISH: "rybne",
  VEGETARIAN: "bezmięsne",
};

/**
 * Validates a DB or AI candidate dish against resolved single-slot protein and meat-species constraints.
 */
export function validateDishAgainstSlotConstraint(
  dish: ClassifiableDishInput & {
    proteinType?: ProteinType;
    meatTypes?: readonly MeatType[];
  },
  constraint: SlotProteinConstraint,
  options?: { requireExplicitAllowedMeatSpecies?: boolean },
): SlotConstraintViolation | null {
  const proteinType = dish.proteinType ?? classifyDishProteinType(dish);

  if (!constraint.allowedProteinTypes.includes(proteinType)) {
    const allowedText = constraint.allowedProteinTypes
      .map((item) => PROTEIN_TYPE_PL_LABELS[item])
      .join(" lub ");
    return {
      code: "DISALLOWED_PROTEIN_TYPE",
      message: `Propozycja „${dish.name}” ma typ ${PROTEIN_TYPE_PL_LABELS[proteinType]}, ale dla tego slotu dozwolone są wyłącznie dania: ${allowedText || "brak"}.`,
    };
  }

  if (proteinType === "MEAT" && constraint.allowedMeatTypes.length > 0) {
    if (hasOtherDisallowedMeatSpecies(dish)) {
      return {
        code: "DISALLOWED_MEAT_TYPE",
        message: `Propozycja „${dish.name}” zawiera niedozwolony gatunek mięsa. Dozwolone gatunki: ${constraint.allowedMeatLabels.join(", ")}.`,
      };
    }

    const detected =
      dish.meatTypes !== undefined
        ? [...dish.meatTypes]
        : classifyDishMeatTypes(dish);

    const disallowedDetected = detected.filter(
      (mt) => !constraint.allowedMeatTypes.includes(mt),
    );
    if (disallowedDetected.length > 0) {
      const disallowedNames = disallowedDetected
        .map((mt) => MEAT_TYPE_LABELS[mt])
        .join(", ");
      return {
        code: "DISALLOWED_MEAT_TYPE",
        message: `Propozycja „${dish.name}” zawiera zakazany gatunek mięsa (${disallowedNames}). Dozwolone gatunki: ${constraint.allowedMeatLabels.join(", ")}.`,
      };
    }

    if (options?.requireExplicitAllowedMeatSpecies && detected.length === 0) {
      return {
        code: "UNSPECIFIED_MEAT_WHEN_RESTRICTED",
        message: `Propozycja „${dish.name}” nie wskazuje jednoznacznie dozwolonego gatunku mięsa w nazwie lub składnikach. Użyj jawnie jednego z gatunków: ${constraint.allowedMeatLabels.join(", ")}.`,
      };
    }
  }

  return null;
}
