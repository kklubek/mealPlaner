import { z } from "zod";
import { isSafeHttpUrl } from "@/lib/security";

export const dishCategorySchema = z.enum([
  "BREAKFAST",
  "SOUP",
  "MAIN_COURSE",
  "ONE_POT",
  "DINNER",
  "SNACK_DESSERT",
]);

export const ingredientUnitSchema = z.enum([
  "G",
  "KG",
  "ML",
  "L",
  "SZT",
  "LYZKA",
  "LYZECZKA",
  "SZKLANKA",
  "OPAKOWANIE",
]);

export const shoppingCategorySchema = z.enum([
  "PRODUCE",
  "MEAT_FISH",
  "DAIRY",
  "BAKERY",
  "DRY_GOODS",
  "SPICES",
  "OTHER",
]);

export const ingredientInputSchema = z.object({
  name: z
    .string({ required_error: "Nazwa składnika jest wymagana." })
    .trim()
    .min(1, "Nazwa składnika nie może być pusta.")
    .max(120, "Nazwa składnika może mieć maksymalnie 120 znaków."),
  amount: z
    .number({ invalid_type_error: "Ilość składnika musi być liczbą." })
    .finite("Ilość składnika musi być skończoną liczbą.")
    .positive("Ilość składnika musi być większa od zera.")
    .max(100000, "Ilość składnika jest zbyt duża."),
  unit: ingredientUnitSchema,
  shoppingCategory: shoppingCategorySchema,
});

export const dishPayloadSchema = z.object({
  name: z
    .string({ required_error: "Nazwa potrawy jest wymagana." })
    .trim()
    .min(2, "Nazwa potrawy musi mieć co najmniej 2 znaki.")
    .max(120, "Nazwa potrawy może mieć maksymalnie 120 znaków."),
  category: dishCategorySchema,
  defaultServings: z
    .number({ invalid_type_error: "Liczba porcji musi być liczbą." })
    .int("Liczba porcji musi być liczbą całkowitą.")
    .min(1, "Minimalna liczba porcji to 1.")
    .max(30, "Maksymalna liczba porcji to 30.")
    .default(4),
  prepTimeMinutes: z
    .number({ invalid_type_error: "Czas przygotowania musi być liczbą." })
    .int("Czas przygotowania musi być liczbą całkowitą.")
    .min(1, "Czas przygotowania musi wynosić co najmniej 1 minutę.")
    .max(600, "Czas przygotowania może wynosić maksymalnie 600 minut.")
    .nullable()
    .optional(),
  instructions: z
    .string()
    .trim()
    .max(20000, "Przepis może mieć maksymalnie 20 000 znaków.")
    .nullable()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : null)),
  sourceUrl: z
    .string()
    .trim()
    .max(2048, "Link zewnętrzny jest zbyt długi.")
    .nullable()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : null))
    .refine(
      (value) => value === null || isSafeHttpUrl(value),
      "Link zewnętrzny musi zaczynać się od http:// lub https://.",
    ),
  tags: z
    .array(
      z
        .string()
        .trim()
        .min(1, "Tag nie może być pusty.")
        .max(40, "Tag może mieć maksymalnie 40 znaków."),
    )
    .max(20, "Potrawa może mieć maksymalnie 20 tagów.")
    .default([])
    .transform((items) => {
      const seen = new Set<string>();
      const unique: string[] = [];
      for (const item of items) {
        const lower = item.toLowerCase();
        if (!seen.has(lower)) {
          seen.add(lower);
          unique.push(item);
        }
      }
      return unique;
    }),
  ingredients: z
    .array(ingredientInputSchema)
    .max(100, "Potrawa może mieć maksymalnie 100 składników.")
    .default([]),
});

export const dishEnrichRequestSchema = z.object({
  name: z
    .string({ required_error: "Podaj nazwę potrawy przed wywołaniem AI." })
    .trim()
    .min(2, "Nazwa potrawy musi mieć co najmniej 2 znaki.")
    .max(120, "Nazwa potrawy może mieć maksymalnie 120 znaków."),
  category: dishCategorySchema,
  defaultServings: z
    .number({ invalid_type_error: "Liczba porcji musi być liczbą." })
    .int()
    .min(1)
    .max(30)
    .default(4),
  notes: z
    .string()
    .trim()
    .max(500, "Uwagi mogą mieć maksymalnie 500 znaków.")
    .optional(),
});

// Strict schema for OpenAI Responses API Structured Outputs (all fields required)
export const aiDishEnrichOutputSchema = z.object({
  prepTimeMinutes: z.number(),
  defaultServings: z.number(),
  instructions: z.string(),
  tags: z.array(z.string()),
  ingredients: z.array(
    z.object({
      name: z.string(),
      amount: z.number(),
      unit: ingredientUnitSchema,
      shoppingCategory: shoppingCategorySchema,
    }),
  ),
});

export const dishImportUrlRequestSchema = z.object({
  url: z
    .string({ required_error: "Podaj link do przepisu." })
    .trim()
    .min(1, "Podaj link do przepisu.")
    .max(2048, "Link zewnętrzny jest zbyt długi.")
    .refine(
      (value) => isSafeHttpUrl(value),
      "Link zewnętrzny musi zaczynać się od http:// lub https://.",
    ),
});

// Strict schema for OpenAI Responses API Structured Outputs (all fields required)
export const aiDishImportOutputSchema = z.object({
  isRecipeFound: z.boolean(),
  notFoundReason: z.string().nullable(),
  name: z.string(),
  category: dishCategorySchema,
  defaultServings: z.number(),
  prepTimeMinutes: z.number().nullable(),
  instructions: z.string(),
  tags: z.array(z.string()),
  ingredients: z.array(
    z.object({
      name: z.string(),
      amount: z.number(),
      unit: ingredientUnitSchema,
      shoppingCategory: shoppingCategorySchema,
    }),
  ),
});

export const mealSlotSchema = z.enum([
  "BREAKFAST",
  "SOUP",
  "MAIN",
  "DINNER",
  "SNACK",
]);

export const ideasModeSchema = z.enum(["INGREDIENTS", "TASTE_DISCOVERY"]);

export const difficultySchema = z.enum(["ANY", "EASY", "MEDIUM", "ADVANCED"]);

export const cookingMethodSchema = z.enum([
  "ANY",
  "ONE_POT",
  "OVEN",
  "PAN",
  "BOILED_STEAM",
  "NO_COOK",
  "AIRFRYER",
  "GRILL",
]);

export const dietSchema = z.enum([
  "STANDARD",
  "VEGETARIAN",
  "VEGAN",
  "GLUTEN_FREE",
  "LACTOSE_FREE",
  "KETO",
  "LOW_CALORIE",
  "KID_FRIENDLY",
]);

export const meatTypeSchema = z.enum([
  "CHICKEN",
  "TURKEY",
  "PORK",
  "BEEF",
  "DUCK",
  "VEAL",
  "LAMB",
  "RABBIT",
]);

export const ideasRequestSchema = z.object({
  mode: ideasModeSchema.default("INGREDIENTS"),
  cuisine: z.string().trim().max(60, "Nazwa kuchni jest zbyt długa.").optional().default(""),
  diets: z.array(dietSchema).max(8).optional().default([]),
  allowedMeatTypes: z.array(meatTypeSchema).max(8).optional().default([]),
  mealType: z.union([dishCategorySchema, z.literal("ANY")]).optional().default("ANY"),
  maxPrepTimeMinutes: z
    .number({ invalid_type_error: "Czas musi być liczbą." })
    .int()
    .min(5)
    .max(300)
    .nullable()
    .optional()
    .default(null),
  ingredientsOrCraving: z
    .string()
    .trim()
    .max(500, "Opis składników lub zachcianki może mieć maksymalnie 500 znaków.")
    .optional()
    .default(""),
  difficulty: difficultySchema.optional().default("ANY"),
  cookingMethod: cookingMethodSchema.optional().default("ANY"),
  useFamilyTasteProfile: z.boolean().optional().default(false),
  useWebSearch: z.boolean().optional().default(false),
  excludeTitles: z
    .array(z.string().trim().min(1).max(120))
    .max(30, "Przekroczono limit wykluczonych tytułów.")
    .optional()
    .default([]),
});

export const aiIdeasOutputSchema = z.object({
  ideas: z.array(
    z.object({
      name: z.string(),
      description: z.string(),
      matchReason: z.string().nullable(),
      category: dishCategorySchema,
      defaultServings: z.number(),
      prepTimeMinutes: z.number(),
      difficultyLabel: z.string(),
      instructions: z.string(),
      tags: z.array(z.string()),
      sourceUrl: z.string().nullable(),
      ingredients: z.array(
        z.object({
          name: z.string(),
          amount: z.number(),
          unit: ingredientUnitSchema,
          shoppingCategory: shoppingCategorySchema,
        }),
      ),
    }),
  ),
});

export const mealPlanEntryCreateSchema = z.object({
  dishId: z.string({ required_error: "Wybierz potrawę." }).trim().min(1),
  date: z
    .string({ required_error: "Wybierz datę." })
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Nieprawidłowy format daty (oczekiwano RRRR-MM-DD)."),
  slot: mealSlotSchema,
  servings: z
    .number({ invalid_type_error: "Liczba porcji musi być liczbą." })
    .int("Liczba porcji musi być liczbą całkowitą.")
    .min(1, "Minimalna liczba porcji to 1.")
    .max(30, "Maksymalna liczba porcji to 30.")
    .default(4),
  isLeftover: z.boolean().optional().default(false),
  notes: z
    .string()
    .trim()
    .max(500, "Notatka może mieć maksymalnie 500 znaków.")
    .nullable()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : null)),
});

export const mealPlanEntryUpdateSchema = z
  .object({
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Nieprawidłowy format daty (oczekiwano RRRR-MM-DD).")
      .optional(),
    slot: mealSlotSchema.optional(),
    dishId: z.string().trim().min(1).optional(),
    servings: z
      .number({ invalid_type_error: "Liczba porcji musi być liczbą." })
      .int("Liczba porcji musi być liczbą całkowitą.")
      .min(1, "Minimalna liczba porcji to 1.")
      .max(30, "Maksymalna liczba porcji to 30.")
      .optional(),
    isLeftover: z.boolean().optional(),
    updatePairedLeftover: z.boolean().optional().default(false),
    notes: z
      .string()
      .trim()
      .max(500, "Notatka może mieć maksymalnie 500 znaków.")
      .nullable()
      .optional()
      .transform((value) =>
        value === undefined ? undefined : value && value.length > 0 ? value : null,
      ),
  })
  .refine(
    (data) =>
      data.date !== undefined ||
      data.slot !== undefined ||
      data.dishId !== undefined ||
      data.servings !== undefined ||
      data.isLeftover !== undefined ||
      data.notes !== undefined,
    { message: "Brak pól do aktualizacji." },
  );

export const mealPlanCopySchema = z.object({
  entryId: z.string({ required_error: "Brak identyfikatora wpisu." }).trim().min(1),
  targetDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Nieprawidłowy format daty docelowej.")
    .optional(),
  isLeftover: z.boolean().optional().default(true),
});

export const mealPlanMoveSchema = z.object({
  targetDate: z
    .string({ required_error: "Wybierz datę docelową." })
    .regex(
      /^\d{4}-\d{2}-\d{2}$/,
      "Nieprawidłowy format daty docelowej (oczekiwano RRRR-MM-DD).",
    ),
  targetSlot: mealSlotSchema.optional(),
  movePairedLeftover: z.boolean().optional().default(true),
  swapWithEntryId: z.string().trim().min(1).nullable().optional().default(null),
  isLeftover: z.boolean().optional(),
});

export const weeklyPlanSourceSchema = z.enum(["DB_ONLY", "MIXED", "AI_ONLY"]);

export const proteinTypeSchema = z.enum(["MEAT", "FISH", "VEGETARIAN"]);

export const desiredProteinTypeSchema = z.enum([
  "ANY",
  "MEAT",
  "FISH",
  "VEGETARIAN",
]);

export const meatScopeSchema = z.enum(["MAIN_ONLY", "ALL_SLOTS"]);

export const fishPreferenceSchema = z.enum(["NONE", "OCCASIONAL", "ANY"]);

export const dishRatingUpsertSchema = z.object({
  score: z
    .number({ invalid_type_error: "Ocena musi być liczbą." })
    .int("Ocena musi być liczbą całkowitą.")
    .min(1, "Minimalna ocena to 1 gwiazdka.")
    .max(5, "Maksymalna ocena to 5 gwiazdek."),
});

export const minRatingThresholdSchema = z
  .number({ invalid_type_error: "Próg oceny musi być liczbą." })
  .int("Próg oceny musi być liczbą całkowitą.")
  .min(2, "Minimalny próg to 2 gwiazdki.")
  .max(5, "Maksymalny próg to 5 gwiazdek.");

export const familyDietaryPreferencesSchema = z.object({
  defaultDiets: z
    .array(dietSchema)
    .min(1, "Wybierz co najmniej jedną opcję diety.")
    .max(8, "Wybrano zbyt wiele diet."),
  defaultServings: z
    .number({ invalid_type_error: "Liczba porcji musi być liczbą." })
    .int("Liczba porcji musi być liczbą całkowitą.")
    .min(1, "Minimalna liczba porcji to 1.")
    .max(30, "Maksymalna liczba porcji to 30."),
  defaultMeatPercent: z
    .number({ invalid_type_error: "Udział mięsa musi być liczbą." })
    .int("Udział mięsa musi być liczbą całkowitą.")
    .min(0, "Udział mięsa nie może być mniejszy niż 0%.")
    .max(100, "Udział mięsa nie może być większy niż 100%."),
  defaultMeatScope: meatScopeSchema,
  defaultFishPreference: fishPreferenceSchema,
  defaultMeatlessOrFishFriday: z.boolean(),
  defaultAllowedMeatTypes: z.array(meatTypeSchema).max(8).optional().default([]),
});

export const weeklyPlanRequestSchema = z.object({
  startDate: z
    .string({ required_error: "Wybierz datę początkową." })
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Nieprawidłowy format daty początkowej."),
  daysCount: z
    .number({ invalid_type_error: "Liczba dni musi być liczbą." })
    .int()
    .min(1, "Minimalny zakres to 1 dzień.")
    .max(14, "Maksymalny zakres to 14 dni.")
    .default(7),
  slots: z
    .array(mealSlotSchema)
    .min(1, "Wybierz co najmniej jeden slot posiłku.")
    .max(5, "Wybrano zbyt wiele slotów.")
    .transform((items) => Array.from(new Set(items))),
  source: weeklyPlanSourceSchema.default("MIXED"),
  defaultServings: z
    .number({ invalid_type_error: "Liczba porcji musi być liczbą." })
    .int()
    .min(1)
    .max(30)
    .default(4),
  cuisine: z.string().trim().max(60).optional().default(""),
  diets: z.array(dietSchema).max(8).optional().default([]),
  meatPercent: z
    .number({ invalid_type_error: "Udział mięsa musi być liczbą." })
    .int("Udział mięsa musi być liczbą całkowitą.")
    .min(0, "Udział mięsa nie może być mniejszy niż 0%.")
    .max(100, "Udział mięsa nie może być większy niż 100%.")
    .optional()
    .default(50),
  meatScope: meatScopeSchema.optional().default("MAIN_ONLY"),
  fishPreference: fishPreferenceSchema.optional().default("OCCASIONAL"),
  allowedMeatTypes: z.array(meatTypeSchema).max(8).optional().default([]),
  cookTwoDaysForSoupsAndOnePot: z.boolean().optional().default(true),
  meatlessOrFishFriday: z.boolean().optional().default(false),
  avoidLast14Days: z.boolean().optional().default(true),
  minRatingThreshold: minRatingThresholdSchema.nullable().optional().default(null),
  notes: z
    .string()
    .trim()
    .max(500, "Dodatkowe uwagi mogą mieć maksymalnie 500 znaków.")
    .optional()
    .default(""),
  excludeTitles: z
    .array(z.string().trim().min(1).max(120))
    .max(50, "Przekroczono limit wykluczonych tytułów.")
    .optional()
    .default([]),
});

export const swapDraftSlotRequestSchema = z.object({
  date: z
    .string({ required_error: "Wybierz datę." })
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Nieprawidłowy format daty."),
  slot: mealSlotSchema,
  planSlots: z
    .array(mealSlotSchema)
    .max(5)
    .optional()
    .default([])
    .transform((items) => Array.from(new Set(items))),
  servings: z
    .number({ invalid_type_error: "Liczba porcji musi być liczbą." })
    .int("Liczba porcji musi być liczbą całkowitą.")
    .min(1)
    .max(30)
    .default(4),
  source: weeklyPlanSourceSchema.default("MIXED"),
  cuisine: z.string().trim().max(60).optional().default(""),
  diets: z.array(dietSchema).max(8).optional().default([]),
  meatPercent: z
    .number({ invalid_type_error: "Udział mięsa musi być liczbą." })
    .int("Udział mięsa musi być liczbą całkowitą.")
    .min(0, "Udział mięsa nie może być mniejszy niż 0%.")
    .max(100, "Udział mięsa nie może być większy niż 100%.")
    .optional()
    .default(50),
  meatScope: meatScopeSchema.optional().default("MAIN_ONLY"),
  fishPreference: fishPreferenceSchema.optional().default("OCCASIONAL"),
  desiredProteinType: desiredProteinTypeSchema.optional().default("ANY"),
  currentProteinType: proteinTypeSchema.optional(),
  allowedMeatTypes: z.array(meatTypeSchema).max(8).optional().default([]),
  meatlessOrFishFriday: z.boolean().optional().default(false),
  avoidLast14Days: z.boolean().optional().default(true),
  minRatingThreshold: minRatingThresholdSchema.nullable().optional().default(null),
  notes: z
    .string()
    .trim()
    .max(500, "Dodatkowe uwagi mogą mieć maksymalnie 500 znaków.")
    .optional()
    .default(""),
  currentDishName: z
    .string({ required_error: "Brak nazwy bieżącej potrawy." })
    .trim()
    .min(1, "Nazwa bieżącej potrawy nie może być pusta.")
    .max(120, "Nazwa bieżącej potrawy może mieć maksymalnie 120 znaków."),
  otherDraftDishes: z
    .array(
      z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        slot: mealSlotSchema,
        dishName: z.string().trim().min(1).max(120),
      }),
    )
    .max(60)
    .optional()
    .default([]),
  excludeTitles: z
    .array(z.string().trim().min(1).max(120))
    .max(50, "Przekroczono limit wykluczonych tytułów.")
    .optional()
    .default([]),
});

export const aiRecipeInstructionsOutputSchema = z.object({
  instructions: z.string(),
});

export const aiWeeklyPlanNewDishSchema = z.object({
  tempKey: z.string(),
  name: z.string(),
  category: dishCategorySchema,
  proteinType: proteinTypeSchema,
  defaultServings: z.number(),
  prepTimeMinutes: z.number(),
  instructions: z.string(),
  tags: z.array(z.string()),
  ingredients: z.array(
    z.object({
      name: z.string(),
      amount: z.number(),
      unit: ingredientUnitSchema,
      shoppingCategory: shoppingCategorySchema,
    }),
  ),
});

export const aiWeeklyPlanOutputSchema = z.object({
  planSummary: z.string(),
  newDishes: z.array(aiWeeklyPlanNewDishSchema),
  entries: z.array(
    z.object({
      date: z.string(),
      slot: mealSlotSchema,
      sourceType: z.enum(["FROM_DB", "AI_NEW"]),
      dishId: z.string().nullable(),
      newDishKey: z.string().nullable(),
      servings: z.number(),
      isLeftover: z.boolean(),
      notes: z.string().nullable(),
    }),
  ),
});

export const aiSwapSlotNewDishSchema = z.object({
  name: z.string(),
  category: dishCategorySchema,
  proteinType: proteinTypeSchema,
  defaultServings: z.number(),
  prepTimeMinutes: z.number(),
  instructions: z.string(),
  tags: z.array(z.string()),
  ingredients: z.array(
    z.object({
      name: z.string(),
      amount: z.number(),
      unit: ingredientUnitSchema,
      shoppingCategory: shoppingCategorySchema,
    }),
  ),
});

export const aiSwapSlotOutputSchema = z.object({
  sourceType: z.enum(["FROM_DB", "AI_NEW"]),
  dishId: z.string().nullable(),
  newDish: aiSwapSlotNewDishSchema.nullable(),
  notes: z.string().nullable(),
});

export const commitDraftEntrySchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Nieprawidłowy format daty."),
  slot: mealSlotSchema,
  sourceType: z.enum(["FROM_DB", "AI_NEW"]),
  dishId: z.string().trim().min(1).nullable(),
  servings: z.number().int().min(1).max(30),
  isLeftover: z.boolean().default(false),
  notes: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : null)),
  newDish: z
    .object({
      name: z.string().trim().min(2).max(120),
      category: dishCategorySchema,
      defaultServings: z.number().int().min(1).max(30).default(4),
      prepTimeMinutes: z.number().int().min(1).max(600).nullable().optional(),
      instructions: z.string().trim().max(20000).nullable().optional(),
      tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
      ingredients: z.array(ingredientInputSchema).max(100).default([]),
    })
    .nullable()
    .optional(),
});

export const commitDraftSchema = z.object({
  saveNewDishesToLibrary: z.boolean().default(true),
  overwriteExistingSlots: z.boolean().default(false),
  expandNewDishInstructions: z.boolean().default(false),
  entries: z
    .array(commitDraftEntrySchema)
    .min(1, "Plan nie zawiera żadnych posiłków do zapisania.")
    .max(100, "Zbyt wiele pozycji w planie."),
});

export const shoppingListGenerateSchema = z
  .object({
    title: z
      .string()
      .trim()
      .max(120, "Nazwa listy może mieć maksymalnie 120 znaków.")
      .optional()
      .default(""),
    dateFrom: z
      .string({ required_error: "Wybierz datę początkową." })
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Nieprawidłowy format daty początkowej."),
    dateTo: z
      .string({ required_error: "Wybierz datę końcową." })
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Nieprawidłowy format daty końcowej."),
  })
  .refine((data) => data.dateFrom <= data.dateTo, {
    message: "Data początkowa nie może być późniejsza niż data końcowa.",
  })
  .refine(
    (data) => {
      const fromMs = Date.parse(`${data.dateFrom}T00:00:00.000Z`);
      const toMs = Date.parse(`${data.dateTo}T00:00:00.000Z`);
      return (toMs - fromMs) / 86_400_000 <= 30;
    },
    { message: "Zakres dat listy zakupów może obejmować maksymalnie 31 dni." },
  );

export const shoppingListItemCreateSchema = z.object({
  name: z
    .string({ required_error: "Nazwa produktu jest wymagana." })
    .trim()
    .min(1, "Nazwa produktu nie może być pusta.")
    .max(120, "Nazwa produktu może mieć maksymalnie 120 znaków."),
  amount: z
    .number({ invalid_type_error: "Ilość musi być liczbą." })
    .finite()
    .positive("Ilość musi być większa od zera.")
    .max(100000)
    .nullable()
    .optional()
    .default(null),
  unit: ingredientUnitSchema.nullable().optional().default(null),
  shoppingCategory: shoppingCategorySchema.optional().default("OTHER"),
});

export const shoppingListItemUpdateSchema = z
  .object({
    checked: z.boolean().optional(),
    name: z
      .string()
      .trim()
      .min(1, "Nazwa produktu nie może być pusta.")
      .max(120, "Nazwa produktu może mieć maksymalnie 120 znaków.")
      .optional(),
    amount: z
      .number({ invalid_type_error: "Ilość musi być liczbą." })
      .finite()
      .positive("Ilość musi być większa od zera.")
      .max(100000)
      .nullable()
      .optional(),
    unit: ingredientUnitSchema.nullable().optional(),
    shoppingCategory: shoppingCategorySchema.optional(),
  })
  .refine(
    (data) =>
      data.checked !== undefined ||
      data.name !== undefined ||
      data.amount !== undefined ||
      data.unit !== undefined ||
      data.shoppingCategory !== undefined,
    { message: "Brak pól do aktualizacji." },
  );

export type DishPayloadInput = z.infer<typeof dishPayloadSchema>;
export type DishEnrichOutput = z.infer<typeof aiDishEnrichOutputSchema>;
export type AiDishImportOutput = z.infer<typeof aiDishImportOutputSchema>;
export type AiRecipeInstructionsOutput = z.infer<
  typeof aiRecipeInstructionsOutputSchema
>;
export type IdeasRequestInput = z.infer<typeof ideasRequestSchema>;
export type AiIdeasOutput = z.infer<typeof aiIdeasOutputSchema>;
export type WeeklyPlanRequestInput = z.infer<typeof weeklyPlanRequestSchema>;
export type AiWeeklyPlanOutput = z.infer<typeof aiWeeklyPlanOutputSchema>;
export type SwapDraftSlotRequestInput = z.infer<
  typeof swapDraftSlotRequestSchema
>;
export type AiSwapSlotOutput = z.infer<typeof aiSwapSlotOutputSchema>;

export const regenerateMealPlanEntrySchema = z.object({
  entryId: z
    .string({ required_error: "Brak identyfikatora wpisu." })
    .trim()
    .min(1),
  source: weeklyPlanSourceSchema.default("MIXED"),
  cuisine: z.string().trim().max(60).optional().default(""),
  diets: z.array(dietSchema).max(8).optional(),
  meatPercent: z
    .number({ invalid_type_error: "Udział mięsa musi być liczbą." })
    .int("Udział mięsa musi być liczbą całkowitą.")
    .min(0, "Udział mięsa nie może być mniejszy niż 0%.")
    .max(100, "Udział mięsa nie może być większy niż 100%.")
    .optional(),
  meatScope: meatScopeSchema.optional(),
  fishPreference: fishPreferenceSchema.optional(),
  desiredProteinType: desiredProteinTypeSchema.optional().default("ANY"),
  allowedMeatTypes: z.array(meatTypeSchema).max(8).optional(),
  meatlessOrFishFriday: z.boolean().optional(),
  avoidLast14Days: z.boolean().optional().default(true),
  minRatingThreshold: minRatingThresholdSchema.nullable().optional().default(null),
  notes: z
    .string()
    .trim()
    .max(500, "Dodatkowe uwagi mogą mieć maksymalnie 500 znaków.")
    .optional()
    .default(""),
  excludeTitles: z
    .array(z.string().trim().min(1).max(120))
    .max(50, "Przekroczono limit wykluczonych tytułów.")
    .optional()
    .default([]),
});

export const applyRegeneratedProposalSchema = z.object({
  sourceType: z.enum(["FROM_DB", "AI_NEW"]),
  dishId: z.string().trim().min(1).nullable().optional().default(null),
  saveNewDishToLibrary: z.boolean().optional().default(true),
  updatePairedLeftover: z.boolean().optional().default(true),
  servings: z
    .number({ invalid_type_error: "Liczba porcji musi być liczbą." })
    .int("Liczba porcji musi być liczbą całkowitą.")
    .min(1, "Minimalna liczba porcji to 1.")
    .max(30, "Maksymalna liczba porcji to 30.")
    .optional(),
  notes: z
    .string()
    .trim()
    .max(500, "Notatka może mieć maksymalnie 500 znaków.")
    .nullable()
    .optional()
    .transform((value) =>
      value === undefined ? undefined : value && value.length > 0 ? value : null,
    ),
  newDish: z
    .object({
      name: z.string().trim().min(2).max(120),
      category: dishCategorySchema,
      defaultServings: z.number().int().min(1).max(30).default(4),
      prepTimeMinutes: z.number().int().min(1).max(600).nullable().optional(),
      instructions: z.string().trim().max(20000).nullable().optional(),
      tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
      ingredients: z.array(ingredientInputSchema).max(100).default([]),
    })
    .nullable()
    .optional()
    .default(null),
});

export type MealPlanMoveInput = z.infer<typeof mealPlanMoveSchema>;
export type RegenerateMealPlanEntryInput = z.infer<
  typeof regenerateMealPlanEntrySchema
>;
export type ApplyRegeneratedProposalInput = z.infer<
  typeof applyRegeneratedProposalSchema
>;
