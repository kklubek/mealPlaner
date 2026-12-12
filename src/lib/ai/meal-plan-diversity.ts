import type {
  DishCategory,
  IngredientUnit,
  MealSlot,
  ShoppingCategory,
} from "@prisma/client";

export interface NormalizedNewDish {
  name: string;
  category: DishCategory;
  defaultServings: number;
  prepTimeMinutes: number;
  instructions: string;
  tags: string[];
  ingredients: Array<{
    name: string;
    amount: number;
    unit: IngredientUnit;
    shoppingCategory: ShoppingCategory;
  }>;
}

export interface RawAiNewDishInput {
  name: string;
  category: DishCategory;
  defaultServings: number;
  prepTimeMinutes: number;
  instructions: string;
  tags: readonly string[];
  ingredients: ReadonlyArray<{
    name: string;
    amount: number;
    unit: IngredientUnit;
    shoppingCategory: ShoppingCategory;
  }>;
}

export interface RawRecentMealInput {
  date: string;
  slotLabel: string;
  isLeftover: boolean;
  dishName: string | null;
  customTitle: string | null;
  categoryLabel: string | null;
  tags: readonly string[];
  ingredientNames: readonly string[];
}

export interface RecentMealContextItem {
  date: string;
  slot: string;
  name: string;
  category: string | null;
  tags: string[];
  keyIngredients: string[];
}

export interface MixingGuidance {
  estimatedUniqueMealsNeeded: number;
  freshEligibleDishesCount: number;
  recommendedDbPercent: number;
  recommendedAiNewPercent: number;
  maxFromDbUniqueDishes: number;
}

export interface MealPlanOutputBudget {
  estimatedUniqueNewDishes: number;
  initialMaxOutputTokens: number;
  retryMaxOutputTokens: number;
  useCompactInstructions: boolean;
}

export interface RejectedDraftDishInput {
  dishName: string;
  dishCategory: DishCategory;
  proteinType: "MEAT" | "FISH" | "VEGETARIAN";
  tags?: readonly string[];
  ingredientNames?: readonly string[];
}

export interface RejectedDraftDishContext {
  name: string;
  category: string;
  proteinType: "MEAT" | "FISH" | "VEGETARIAN";
  tags: string[];
  keyIngredients: string[];
}

export interface MealPlanDiversityProfile {
  variationSeed: string;
  isRegeneration: boolean;
  culinaryAngles: string[];
  soupDirections: string[];
  cookingFocus: string[];
  carbDirections: string[];
}

export interface SlotDiversityCue {
  variationSeed: string;
  culinaryAngle: string | null;
  cookingFocus: string;
  soupDirection: string | null;
  carbDirection: string | null;
}

export const SLOT_COMPATIBLE_CATEGORIES: Record<MealSlot, readonly DishCategory[]> = {
  BREAKFAST: ["BREAKFAST"],
  SOUP: ["SOUP"],
  MAIN: ["MAIN_COURSE", "ONE_POT"],
  DINNER: ["DINNER", "ONE_POT", "BREAKFAST", "MAIN_COURSE"],
  SNACK: ["SNACK_DESSERT"],
};

const BASIC_PANTRY_INGREDIENTS = new Set([
  "sól",
  "sól morska",
  "pieprz",
  "pieprz czarny",
  "pieprz świeżo mielony",
  "woda",
  "olej",
  "olej roślinny",
  "olej rzepakowy",
  "oliwa",
  "oliwa z oliwek",
]);

function normalizeWhitespace(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

/**
 * Extracts key non-staple ingredients from a dish to give AI flavor/protein/base context.
 */
export function extractKeyIngredients(
  ingredientNames: readonly string[],
  maxCount = 5,
): string[] {
  if (maxCount <= 0) {
    return [];
  }

  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of ingredientNames) {
    const cleaned = normalizeWhitespace(raw).slice(0, 60);
    if (!cleaned) {
      continue;
    }
    const lower = cleaned.toLowerCase();
    if (BASIC_PANTRY_INGREDIENTS.has(lower) || seen.has(lower)) {
      continue;
    }
    seen.add(lower);
    result.push(cleaned);
    if (result.length >= maxCount) {
      break;
    }
  }

  return result;
}

/**
 * Deduplicates and caps excluded dish titles while preserving the most recent entries.
 */
export function dedupeTitles(
  titles: readonly string[],
  maxCount = 50,
): string[] {
  if (maxCount <= 0) {
    return [];
  }

  const map = new Map<string, string>();
  for (const raw of titles) {
    const cleaned = normalizeWhitespace(raw).slice(0, 120);
    if (!cleaned) {
      continue;
    }
    const lower = cleaned.toLowerCase();
    if (map.has(lower)) {
      map.delete(lower);
    }
    map.set(lower, cleaned);
  }

  const values = Array.from(map.values());
  return values.length > maxCount ? values.slice(values.length - maxCount) : values;
}

/**
 * Builds a compact, deduplicated recent/neighboring meals list including customTitle entries.
 * Assumes input entries are ordered by date descending (newest first).
 */
export function buildRecentMealsContext(
  entries: readonly RawRecentMealInput[],
  maxItems = 40,
): RecentMealContextItem[] {
  if (maxItems <= 0) {
    return [];
  }

  const byName = new Map<
    string,
    RecentMealContextItem & { isLeftover: boolean }
  >();

  for (const entry of entries) {
    const resolvedName = normalizeWhitespace(
      entry.dishName?.trim() || entry.customTitle?.trim() || "",
    ).slice(0, 120);
    if (!resolvedName) {
      continue;
    }

    const key = resolvedName.toLowerCase();
    const cleanedTags = dedupeTitles(entry.tags, 5).map((t) => t.slice(0, 40));
    const keyIngredients = extractKeyIngredients(entry.ingredientNames, 5);

    const existing = byName.get(key);
    if (!existing) {
      byName.set(key, {
        date: entry.date,
        slot: entry.slotLabel,
        name: resolvedName,
        category: entry.categoryLabel,
        tags: cleanedTags,
        keyIngredients,
        isLeftover: entry.isLeftover,
      });
      continue;
    }

    // Keep the newest date (already set on first encounter), but enrich metadata if needed
    if (!existing.category && entry.categoryLabel) {
      existing.category = entry.categoryLabel;
    }
    if (existing.tags.length === 0 && cleanedTags.length > 0) {
      existing.tags = cleanedTags;
    }
    if (existing.keyIngredients.length === 0 && keyIngredients.length > 0) {
      existing.keyIngredients = keyIngredients;
    }
    if (existing.isLeftover && !entry.isLeftover) {
      existing.isLeftover = false;
    }
  }

  return Array.from(byName.values())
    .slice(0, maxItems)
    .map((item) => ({
      date: item.date,
      slot: item.slot,
      name: item.name,
      category: item.category,
      tags: item.tags,
      keyIngredients: item.keyIngredients,
    }));
}

/**
 * Computes adaptive DB vs AI_NEW mixing guidance based on fresh eligible dishes in the family library.
 */
export function computeMixingGuidance(args: {
  source: "DB_ONLY" | "MIXED" | "AI_ONLY";
  daysCount: number;
  slots: readonly MealSlot[];
  cookTwoDaysForSoupsAndOnePot: boolean;
  avoidLast14Days: boolean;
  dishes: ReadonlyArray<{ id: string; name: string; category: DishCategory }>;
  recentlyUsedDishIds: ReadonlySet<string>;
  excludeTitles: readonly string[];
}): MixingGuidance {
  const {
    source,
    daysCount,
    slots,
    cookTwoDaysForSoupsAndOnePot,
    avoidLast14Days,
    dishes,
    recentlyUsedDishIds,
    excludeTitles,
  } = args;

  let estimatedUniqueMealsNeeded = 0;
  for (const slot of slots) {
    if (slot === "SOUP" && cookTwoDaysForSoupsAndOnePot) {
      estimatedUniqueMealsNeeded += Math.ceil(daysCount / 2);
    } else {
      estimatedUniqueMealsNeeded += daysCount;
    }
  }
  estimatedUniqueMealsNeeded = Math.max(1, estimatedUniqueMealsNeeded);

  const compatibleCategories = new Set<DishCategory>();
  for (const slot of slots) {
    for (const category of SLOT_COMPATIBLE_CATEGORIES[slot]) {
      compatibleCategories.add(category);
    }
  }

  const excludedLowerSet = new Set(
    excludeTitles
      .map((title) => normalizeWhitespace(title).toLowerCase())
      .filter(Boolean),
  );

  let freshEligibleDishesCount = 0;
  for (const dish of dishes) {
    if (!compatibleCategories.has(dish.category)) {
      continue;
    }
    const normalizedDishName = normalizeWhitespace(dish.name).toLowerCase();
    if (excludedLowerSet.has(normalizedDishName)) {
      continue;
    }
    if (avoidLast14Days && recentlyUsedDishIds.has(dish.id)) {
      continue;
    }
    freshEligibleDishesCount += 1;
  }

  if (source === "DB_ONLY") {
    return {
      estimatedUniqueMealsNeeded,
      freshEligibleDishesCount,
      recommendedDbPercent: 100,
      recommendedAiNewPercent: 0,
      maxFromDbUniqueDishes: estimatedUniqueMealsNeeded,
    };
  }

  if (source === "AI_ONLY") {
    return {
      estimatedUniqueMealsNeeded,
      freshEligibleDishesCount,
      recommendedDbPercent: 0,
      recommendedAiNewPercent: 100,
      maxFromDbUniqueDishes: 0,
    };
  }

  const idealDbCount = Math.round(estimatedUniqueMealsNeeded * 0.7);
  const achievableDbCount = Math.min(idealDbCount, freshEligibleDishesCount);
  const recommendedDbPercent = Math.min(
    70,
    Math.round((achievableDbCount / estimatedUniqueMealsNeeded) * 100),
  );

  return {
    estimatedUniqueMealsNeeded,
    freshEligibleDishesCount,
    recommendedDbPercent,
    recommendedAiNewPercent: 100 - recommendedDbPercent,
    maxFromDbUniqueDishes: achievableDbCount,
  };
}

/**
 * Computes output token budget and conciseness mode for weekly meal plan generation.
 */
export function computeMealPlanOutputBudget(args: {
  source: "DB_ONLY" | "MIXED" | "AI_ONLY";
  daysCount: number;
  slotsCount: number;
  mixingGuidance: Pick<
    MixingGuidance,
    "estimatedUniqueMealsNeeded" | "maxFromDbUniqueDishes"
  >;
}): MealPlanOutputBudget {
  const totalSlots = Math.max(1, args.daysCount * args.slotsCount);
  const estimatedUniqueNewDishes =
    args.source === "DB_ONLY"
      ? 0
      : args.source === "AI_ONLY"
        ? Math.max(1, args.mixingGuidance.estimatedUniqueMealsNeeded)
        : Math.max(
            1,
            args.mixingGuidance.estimatedUniqueMealsNeeded -
              args.mixingGuidance.maxFromDbUniqueDishes,
          );

  const useCompactInstructions =
    args.source !== "DB_ONLY" &&
    (estimatedUniqueNewDishes >= 7 || totalSlots >= 14);

  const initialMaxOutputTokens =
    args.source === "DB_ONLY"
      ? Math.min(16000, Math.max(8000, totalSlots * 350))
      : Math.min(
          16000,
          Math.max(12000, estimatedUniqueNewDishes * 950 + totalSlots * 180 + 4000),
        );

  const retryMaxOutputTokens =
    args.source === "DB_ONLY"
      ? 16000
      : Math.min(
          32000,
          Math.max(24000, estimatedUniqueNewDishes * 1200 + totalSlots * 250 + 6000),
        );

  return {
    estimatedUniqueNewDishes,
    initialMaxOutputTokens,
    retryMaxOutputTokens,
    useCompactInstructions,
  };
}

/**
 * Validates and normalizes an AI-generated new dish payload.
 */
export function normalizeAiNewDish(
  rawNewDish: RawAiNewDishInput,
  fallbackServings: number,
): NormalizedNewDish | null {
  const cleanName = normalizeWhitespace(rawNewDish.name).slice(0, 120);
  if (cleanName.length < 2) {
    return null;
  }

  const seenTags = new Set<string>();
  const cleanTags: string[] = [];
  for (const rawTag of rawNewDish.tags) {
    const cleaned = rawTag.trim().slice(0, 40);
    const lower = cleaned.toLowerCase();
    if (cleaned && !seenTags.has(lower) && cleanTags.length < 10) {
      seenTags.add(lower);
      cleanTags.push(cleaned);
    }
  }

  const cleanIngredients = rawNewDish.ingredients
    .map((ing) => ({
      name: ing.name.trim().slice(0, 120),
      amount: Number(ing.amount.toFixed(2)),
      unit: ing.unit,
      shoppingCategory: ing.shoppingCategory,
    }))
    .filter(
      (ing) =>
        ing.name.length > 0 && Number.isFinite(ing.amount) && ing.amount > 0,
    )
    .slice(0, 50);

  return {
    name: cleanName,
    category: rawNewDish.category,
    defaultServings: Math.min(
      30,
      Math.max(1, Math.round(rawNewDish.defaultServings || fallbackServings)),
    ),
    prepTimeMinutes: Math.min(
      600,
      Math.max(1, Math.round(rawNewDish.prepTimeMinutes || 35)),
    ),
    instructions: rawNewDish.instructions.trim().slice(0, 20000),
    tags: cleanTags,
    ingredients: cleanIngredients,
  };
}

const CULINARY_ANGLE_POOL = [
  "kuchnia grecka i bałkańska (oliwki, cytryna, oregano, feta, grillowane warzywa)",
  "kuchnia wietnamska i tajska (trawa cytrynowa, imbir, limonka, sos rybny/sojowy, świeże zioła)",
  "kuchnia meksykańska i tex-mex (kumin, kolendra, czarna fasola, kukurydza, limonka, wędzona papryka)",
  "kuchnia bliskowschodnia i marokańska (kmin rzymski, cynamon, harissa, ciecierzyca, tahini, granat)",
  "nowoczesna kuchnia polska i środkowoeuropejska (majeranek, chrzan, koper, kiszonki, leśne grzyby, jabłka)",
  "kuchnia południowych Włoch i Toskanii (kapary, suszone pomidory, rozmaryn, biała fasola, cytryna, szałwia)",
  "domowa kuchnia japońska i koreańska (pasta miso, sezam, imbir, gochujang, ryż, marynowane warzywa)",
  "kuchnia hiszpańska i portugalska (wędzona papryka, szafran/kurkuma, ciecierzyca, pomidory, czosnek, pietruszka)",
  "domowa kuchnia indyjska (masala, kurkuma, imbir, czosnek, soczewica, jogurt/mleczko kokosowe)",
  "kuchnia skandynawska i alpejska (koperek, musztarda, pieczone warzywa korzeniowe, ziołowe sosy, kwaśna śmietana)",
  "francuskie bistro (tymianek, estragon, musztarda dijon, por, pieczarki, duszenie w bulionie)",
  "kuchnia gruzińska i kaukaska (orzechy włoskie, kolendra, czosnek, bakłażan, granat, cząber)",
] as const;

const SOUP_DIRECTION_POOL = [
  "zupa na warzywach korzeniowych lub kapustnych (np. kapuśniak, barszcz ukraiński, zupa z młodej kapusty lub porowo-ziemniaczana)",
  "aromatyczna zupa azjatycka lub rozgrzewająca z imbirem, curry lub mleczkiem kokosowym",
  "krem z nietypowych pieczonych warzyw (kalafior, dynia, pieczony seler, burak, batat lub zielony groszek z miętą)",
  "sycąca zupa strączkowa lub śródziemnomorska (minestrone, toskańska z białą fasolą, harira lub zupa z soczewicy)",
  "kwaśna lub ziołowa zupa tradycyjna (ogórkowa, szczawiowa, żurek/zalewajka lub koperkowa z lanym ciastem)",
  "gęsta zupa z kaszą, makaronem lub kluseczkami (krupnik, zupa gulaszowa, grzybowa lub zupa z pulpecikami)",
] as const;

const COOKING_FOCUS_POOL = [
  "dania z jednej blachy z piekarnika (pieczone mięso/ryba/tofu razem z warzywami i przyprawami)",
  "szybki stir-fry z patelni lub woka z chrupiącymi warzywami i wyrazistą glazurą",
  "aromatyczne danie duszone, potrawka, curry lub gulasz w głębokim sosie",
  "zapiekanka z piekarnika, tarta wytrawna lub warzywa faszerowane",
  "komponowane miski (bowle) z kaszą lub ryżem, pieczonym dodatkiem, świeżą surówką i sosem",
  "kotleciki, pulpeciki lub szaszłyki z wyrazistą marynatą albo sosem ziołowym",
  "placki, tortille, pita lub naleśniki wytrawne z ciepłym nadzieniem",
  "danie jednogarnkowe z patelni na bazie makaronu, gnocchi lub orzo w sosie",
] as const;

const CARB_DIRECTION_POOL = [
  "kasza pęczak, bulgur lub kuskus z ziołami",
  "ziemniaki pieczone, purée z dodatkami (chrzan/czosnek/por), kopytka lub gnocchi",
  "ryż jaśminowy, basmati lub brązowy",
  "różnorodne makarony (orzo, udon, makaron ryżowy, tagliatelle lub muszelki)",
  "pieczywo płaskie i wrapy (tortilla, pita, naan lub chrupiące grzanki)",
  "kasza gryczana, jaglana lub komosa ryżowa (quinoa)",
  "bataty, polenta lub placki warzywne/ziemniaczane",
] as const;

function pickRandomDistinct<T>(
  pool: readonly T[],
  count: number,
  rng: () => number,
): T[] {
  if (count <= 0 || pool.length === 0) {
    return [];
  }
  return shuffleArray(pool, rng).slice(0, Math.min(count, pool.length));
}

function generateVariationSeed(rng: () => number): string {
  const value = Math.floor(rng() * 0xffffffff) >>> 0;
  return value.toString(16).padStart(8, "0");
}

/**
 * Returns a new Fisher-Yates shuffled copy of the input array without mutating it.
 */
export function shuffleArray<T>(
  items: readonly T[],
  rng: () => number = Math.random,
): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const rawIndex = Math.floor(rng() * (i + 1));
    const j = Math.max(0, Math.min(i, rawIndex));
    const temp = copy[i];
    copy[i] = copy[j] as T;
    copy[j] = temp as T;
  }
  return copy;
}

/**
 * Builds a compact, deduplicated summary of dishes from recent unaccepted drafts
 * so regeneration avoids repeating similar archetypes and key ingredients.
 */
export function buildRejectedDraftDishesContext(
  entries: readonly RejectedDraftDishInput[],
  categoryLabels: Record<DishCategory, string>,
  maxItems = 25,
): RejectedDraftDishContext[] {
  if (maxItems <= 0) {
    return [];
  }

  const byName = new Map<string, RejectedDraftDishContext>();

  for (const entry of entries) {
    const cleanName = normalizeWhitespace(entry.dishName).slice(0, 120);
    if (!cleanName) {
      continue;
    }

    const key = cleanName.toLowerCase();
    const cleanedTags = dedupeTitles(entry.tags ?? [], 5).map((tag) =>
      tag.slice(0, 40),
    );
    const keyIngredients = extractKeyIngredients(entry.ingredientNames ?? [], 5);

    const existing = byName.get(key);
    if (!existing) {
      byName.set(key, {
        name: cleanName,
        category: categoryLabels[entry.dishCategory],
        proteinType: entry.proteinType,
        tags: cleanedTags,
        keyIngredients,
      });
      continue;
    }

    if (existing.tags.length === 0 && cleanedTags.length > 0) {
      existing.tags = cleanedTags;
    }
    if (existing.keyIngredients.length === 0 && keyIngredients.length > 0) {
      existing.keyIngredients = keyIngredients;
    }
  }

  return Array.from(byName.values()).slice(0, maxItems);
}

/**
 * Picks a randomized culinary inspiration profile to steer AI away from repetitive defaults.
 */
export function pickMealPlanDiversityProfile(args: {
  cuisine: string;
  slots: readonly MealSlot[];
  isRegeneration: boolean;
  rng?: () => number;
}): MealPlanDiversityProfile {
  const rng = args.rng ?? Math.random;
  const trimmedCuisine = normalizeWhitespace(args.cuisine).toLowerCase();
  const isAnyCuisine = trimmedCuisine === "" || trimmedCuisine === "dowolna";

  return {
    variationSeed: generateVariationSeed(rng),
    isRegeneration: args.isRegeneration,
    culinaryAngles: isAnyCuisine
      ? pickRandomDistinct(CULINARY_ANGLE_POOL, 3, rng)
      : [],
    soupDirections: args.slots.includes("SOUP")
      ? pickRandomDistinct(SOUP_DIRECTION_POOL, 3, rng)
      : [],
    cookingFocus: pickRandomDistinct(COOKING_FOCUS_POOL, 3, rng),
    carbDirections: pickRandomDistinct(CARB_DIRECTION_POOL, 3, rng),
  };
}

/**
 * Picks lightweight culinary diversity cues for single-slot replacement.
 */
export function pickSlotDiversityCue(args: {
  cuisine: string;
  slot: MealSlot;
  rng?: () => number;
}): SlotDiversityCue {
  const rng = args.rng ?? Math.random;
  const trimmedCuisine = normalizeWhitespace(args.cuisine).toLowerCase();
  const isAnyCuisine = trimmedCuisine === "" || trimmedCuisine === "dowolna";

  return {
    variationSeed: generateVariationSeed(rng),
    culinaryAngle: isAnyCuisine
      ? (pickRandomDistinct(CULINARY_ANGLE_POOL, 1, rng)[0] ?? null)
      : null,
    cookingFocus:
      pickRandomDistinct(COOKING_FOCUS_POOL, 1, rng)[0] ??
      COOKING_FOCUS_POOL[0],
    soupDirection:
      args.slot === "SOUP"
        ? (pickRandomDistinct(SOUP_DIRECTION_POOL, 1, rng)[0] ?? null)
        : null,
    carbDirection:
      args.slot === "MAIN" || args.slot === "DINNER"
        ? (pickRandomDistinct(CARB_DIRECTION_POOL, 1, rng)[0] ?? null)
        : null,
  };
}
