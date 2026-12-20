import assert from "node:assert/strict";
import test from "node:test";
import {
  aggregateShoppingIngredients,
  formatDisplayName,
  normalizeIngredientName,
  selectEntriesForShoppingRange,
  type AggregatableMealPlanEntry,
} from "./shopping-aggregator.ts";

test("normalizeIngredientName i formatDisplayName poprawnie czyszczą białe znaki", () => {
  assert.equal(normalizeIngredientName("  Pierś   z kurczaka "), "pierś z kurczaka");
  assert.equal(formatDisplayName("  pierś   z kurczaka "), "Pierś z kurczaka");
});

test("bez przekazanego range skaluje ilości po porcjach i pomija dish=null (zachowując isLeftover)", () => {
  const entries: AggregatableMealPlanEntry[] = [
    {
      servings: 6,
      isLeftover: false,
      dish: {
        defaultServings: 4,
        ingredients: [
          { name: "Marchew", amount: 200, unit: "G", shoppingCategory: "PRODUCE" },
        ],
      },
    },
    {
      servings: 6,
      isLeftover: true,
      dish: {
        defaultServings: 4,
        ingredients: [
          { name: "Marchew", amount: 200, unit: "G", shoppingCategory: "PRODUCE" },
        ],
      },
    },
    {
      servings: 4,
      isLeftover: false,
      dish: null,
    },
  ];

  const result = aggregateShoppingIngredients(entries);
  assert.equal(result.length, 1);
  assert.deepEqual(result[0], {
    name: "Marchew",
    amount: 600,
    unit: "G",
    shoppingCategory: "PRODUCE",
  });
});

test("para 2-dniowa w zakresie sumuje porcje obu dni (defaultServings=4, 4+4=8 porcji)", () => {
  const entries: AggregatableMealPlanEntry[] = [
    {
      date: "2026-12-14",
      slot: "SOUP",
      dishId: "dish-soup",
      servings: 4,
      isLeftover: false,
      dish: {
        id: "dish-soup",
        defaultServings: 4,
        ingredients: [
          { name: "Marchew", amount: 200, unit: "G", shoppingCategory: "PRODUCE" },
        ],
      },
    },
    {
      date: "2026-12-15",
      slot: "SOUP",
      dishId: "dish-soup",
      servings: 4,
      isLeftover: true,
      dish: {
        id: "dish-soup",
        defaultServings: 4,
        ingredients: [
          { name: "Marchew", amount: 200, unit: "G", shoppingCategory: "PRODUCE" },
        ],
      },
    },
  ];

  const result = aggregateShoppingIngredients(entries, {
    dateFrom: "2026-12-14",
    dateTo: "2026-12-20",
  });
  assert.deepEqual(result, [
    { name: "Marchew", amount: 400, unit: "G", shoppingCategory: "PRODUCE" },
  ]);
});

test("przepis 2-dniowy (defaultServings=8) z dziennymi porcjami 4+4 daje 1x składniki", () => {
  const entries: AggregatableMealPlanEntry[] = [
    {
      date: "2026-12-14",
      slot: "MAIN",
      dishId: "dish-stew",
      servings: 4,
      isLeftover: false,
      dish: {
        id: "dish-stew",
        defaultServings: 8,
        ingredients: [
          { name: "Wołowina", amount: 800, unit: "G", shoppingCategory: "MEAT_FISH" },
        ],
      },
    },
    {
      date: "2026-12-15",
      slot: "MAIN",
      dishId: "dish-stew",
      servings: 4,
      isLeftover: true,
      dish: {
        id: "dish-stew",
        defaultServings: 8,
        ingredients: [
          { name: "Wołowina", amount: 800, unit: "G", shoppingCategory: "MEAT_FISH" },
        ],
      },
    },
  ];

  const result = aggregateShoppingIngredients(entries, {
    dateFrom: "2026-12-14",
    dateTo: "2026-12-20",
  });
  assert.deepEqual(result, [
    { name: "Wołowina", amount: 800, unit: "G", shoppingCategory: "MEAT_FISH" },
  ]);
});

test("różna liczba porcji w Dniu 1 i Dniu 2 (4p + 2p) sumuje się do 6 porcji", () => {
  const entries: AggregatableMealPlanEntry[] = [
    {
      date: "2026-12-14",
      slot: "MAIN",
      dishId: "dish-curry",
      servings: 4,
      isLeftover: false,
      dish: {
        id: "dish-curry",
        defaultServings: 4,
        ingredients: [
          { name: "Ryż", amount: 200, unit: "G", shoppingCategory: "DRY_GOODS" },
        ],
      },
    },
    {
      date: "2026-12-15",
      slot: "MAIN",
      dishId: "dish-curry",
      servings: 2,
      isLeftover: true,
      dish: {
        id: "dish-curry",
        defaultServings: 4,
        ingredients: [
          { name: "Ryż", amount: 200, unit: "G", shoppingCategory: "DRY_GOODS" },
        ],
      },
    },
  ];

  const result = aggregateShoppingIngredients(entries, {
    dateFrom: "2026-12-14",
    dateTo: "2026-12-20",
  });
  assert.deepEqual(result, [
    { name: "Ryż", amount: 300, unit: "G", shoppingCategory: "DRY_GOODS" },
  ]);
});

test("granica tygodnia: Dzień 1 w niedzielę + Dzień 2 w poniedziałek trafiają do tygodnia 1, a nie tygodnia 2", () => {
  const entries: AggregatableMealPlanEntry[] = [
    {
      date: "2026-12-20", // niedziela (dateTo tyg. 1)
      slot: "SOUP",
      dishId: "dish-pomidorowa",
      servings: 4,
      isLeftover: false,
      dish: {
        id: "dish-pomidorowa",
        defaultServings: 4,
        ingredients: [
          { name: "Passata", amount: 500, unit: "ML", shoppingCategory: "DRY_GOODS" },
        ],
      },
    },
    {
      date: "2026-12-21", // poniedziałek (dateTo + 1)
      slot: "SOUP",
      dishId: "dish-pomidorowa",
      servings: 4,
      isLeftover: true,
      dish: {
        id: "dish-pomidorowa",
        defaultServings: 4,
        ingredients: [
          { name: "Passata", amount: 500, unit: "ML", shoppingCategory: "DRY_GOODS" },
        ],
      },
    },
    {
      date: "2026-12-21", // świeży posiłek w poniedziałek - nie może trafić do tyg. 1
      slot: "MAIN",
      dishId: "dish-kotlet",
      servings: 4,
      isLeftover: false,
      dish: {
        id: "dish-kotlet",
        defaultServings: 4,
        ingredients: [
          { name: "Schab", amount: 600, unit: "G", shoppingCategory: "MEAT_FISH" },
        ],
      },
    },
  ];

  const week1 = aggregateShoppingIngredients(entries, {
    dateFrom: "2026-12-14",
    dateTo: "2026-12-20",
  });
  assert.deepEqual(week1, [
    { name: "Passata", amount: 1, unit: "L", shoppingCategory: "DRY_GOODS" },
  ]);

  const week2 = aggregateShoppingIngredients(entries, {
    dateFrom: "2026-12-21",
    dateTo: "2026-12-27",
  });
  assert.deepEqual(week2, [
    { name: "Schab", amount: 600, unit: "G", shoppingCategory: "MEAT_FISH" },
  ]);
});

test("osierocony isLeftover bez Dnia 1 w zakresie oraz dish=null są pomijane", () => {
  const entries: AggregatableMealPlanEntry[] = [
    {
      date: "2026-12-14",
      slot: "MAIN",
      dishId: "dish-freezer",
      servings: 4,
      isLeftover: true,
      dish: {
        id: "dish-freezer",
        defaultServings: 4,
        ingredients: [
          { name: "Fasola", amount: 300, unit: "G", shoppingCategory: "DRY_GOODS" },
        ],
      },
    },
    {
      date: "2026-12-15",
      slot: "DINNER",
      dishId: null,
      servings: 2,
      isLeftover: false,
      dish: null,
    },
  ];

  const result = aggregateShoppingIngredients(entries, {
    dateFrom: "2026-12-14",
    dateTo: "2026-12-20",
  });
  assert.deepEqual(result, []);
});

test("obsługuje ten sam dzień (niezależnie od kolejności), odstęp 2 dni oraz pomija odstęp > 3 dni i przerwany łańcuch po dateTo", () => {
  const entries: AggregatableMealPlanEntry[] = [
    // Ten sam dzień: leftover podany przed fresh w tablicy wejściowej
    {
      date: "2026-12-14",
      slot: "DINNER",
      dishId: "dish-a",
      servings: 2,
      isLeftover: true,
      dish: {
        id: "dish-a",
        defaultServings: 2,
        ingredients: [{ name: "Cukinia", amount: 1, unit: "SZT", shoppingCategory: "PRODUCE" }],
      },
    },
    {
      date: "2026-12-14",
      slot: "MAIN",
      dishId: "dish-a",
      servings: 2,
      isLeftover: false,
      dish: {
        id: "dish-a",
        defaultServings: 2,
        ingredients: [{ name: "Cukinia", amount: 1, unit: "SZT", shoppingCategory: "PRODUCE" }],
      },
    },
    // Odstęp 2 dni w obrębie zakresu (pn -> śr)
    {
      date: "2026-12-16",
      slot: "MAIN",
      dishId: "dish-a",
      servings: 2,
      isLeftover: true,
      dish: {
        id: "dish-a",
        defaultServings: 2,
        ingredients: [{ name: "Cukinia", amount: 1, unit: "SZT", shoppingCategory: "PRODUCE" }],
      },
    },
    // Odstęp 4 dni od Dnia 1 (pn -> pt) -> poza oknem 3 dni, pominięte
    {
      date: "2026-12-18",
      slot: "MAIN",
      dishId: "dish-a",
      servings: 2,
      isLeftover: true,
      dish: {
        id: "dish-a",
        defaultServings: 2,
        ingredients: [{ name: "Cukinia", amount: 1, unit: "SZT", shoppingCategory: "PRODUCE" }],
      },
    },
    // Po dateTo: ciągły łańcuch dzień po dniu (nd 20 -> pn 21), ale z przerwą do śr 23
    {
      date: "2026-12-20",
      slot: "SOUP",
      dishId: "dish-b",
      servings: 2,
      isLeftover: false,
      dish: {
        id: "dish-b",
        defaultServings: 2,
        ingredients: [{ name: "Por", amount: 1, unit: "SZT", shoppingCategory: "PRODUCE" }],
      },
    },
    {
      date: "2026-12-21",
      slot: "SOUP",
      dishId: "dish-b",
      servings: 2,
      isLeftover: true,
      dish: {
        id: "dish-b",
        defaultServings: 2,
        ingredients: [{ name: "Por", amount: 1, unit: "SZT", shoppingCategory: "PRODUCE" }],
      },
    },
    {
      date: "2026-12-23",
      slot: "SOUP",
      dishId: "dish-b",
      servings: 2,
      isLeftover: true,
      dish: {
        id: "dish-b",
        defaultServings: 2,
        ingredients: [{ name: "Por", amount: 1, unit: "SZT", shoppingCategory: "PRODUCE" }],
      },
    },
  ];

  const selected = selectEntriesForShoppingRange(entries, {
    dateFrom: "2026-12-14",
    dateTo: "2026-12-20",
  });
  assert.equal(selected.length, 5);

  const result = aggregateShoppingIngredients(entries, {
    dateFrom: "2026-12-14",
    dateTo: "2026-12-20",
  });
  assert.deepEqual(result, [
    { name: "Cukinia", amount: 3, unit: "SZT", shoppingCategory: "PRODUCE" },
    { name: "Por", amount: 2, unit: "SZT", shoppingCategory: "PRODUCE" },
  ]);
});

test("sumuje g + kg i automatycznie konwertuje >= 1000 g na kg", () => {
  const entries: AggregatableMealPlanEntry[] = [
    {
      servings: 4,
      isLeftover: false,
      dish: {
        defaultServings: 4,
        ingredients: [
          { name: "Ziemniaki", amount: 600, unit: "G", shoppingCategory: "PRODUCE" },
        ],
      },
    },
    {
      servings: 4,
      isLeftover: false,
      dish: {
        defaultServings: 4,
        ingredients: [
          { name: "  ziemniaki ", amount: 0.5, unit: "KG", shoppingCategory: "PRODUCE" },
        ],
      },
    },
  ];

  const result = aggregateShoppingIngredients(entries);
  assert.equal(result.length, 1);
  assert.deepEqual(result[0], {
    name: "Ziemniaki",
    amount: 1.1,
    unit: "KG",
    shoppingCategory: "PRODUCE",
  });
});

test("sumuje ml + l i automatycznie konwertuje >= 1000 ml na l", () => {
  const entries: AggregatableMealPlanEntry[] = [
    {
      servings: 4,
      isLeftover: false,
      dish: {
        defaultServings: 4,
        ingredients: [
          { name: "Mleko", amount: 750, unit: "ML", shoppingCategory: "DAIRY" },
        ],
      },
    },
    {
      servings: 4,
      isLeftover: false,
      dish: {
        defaultServings: 4,
        ingredients: [
          { name: "mleko", amount: 0.5, unit: "L", shoppingCategory: "DAIRY" },
        ],
      },
    },
  ];

  const result = aggregateShoppingIngredients(entries);
  assert.equal(result.length, 1);
  assert.deepEqual(result[0], {
    name: "Mleko",
    amount: 1.25,
    unit: "L",
    shoppingCategory: "DAIRY",
  });
});

test("rozdziela niekompatybilne jednostki i sortuje po działach sklepowych", () => {
  const entries: AggregatableMealPlanEntry[] = [
    {
      servings: 2,
      isLeftover: false,
      dish: {
        defaultServings: 2,
        ingredients: [
          { name: "Sól", amount: 1, unit: "LYZECZKA", shoppingCategory: "SPICES" },
          { name: "Pomidory", amount: 2, unit: "SZT", shoppingCategory: "PRODUCE" },
          { name: "Pomidory", amount: 400, unit: "G", shoppingCategory: "OTHER" },
          { name: "Pomidory", amount: 150, unit: "G", shoppingCategory: "PRODUCE" },
        ],
      },
    },
  ];

  const result = aggregateShoppingIngredients(entries);
  assert.equal(result.length, 3);
  assert.equal(result[0]?.shoppingCategory, "PRODUCE");
  assert.equal(result[1]?.shoppingCategory, "PRODUCE");
  assert.equal(result[2]?.shoppingCategory, "SPICES");

  const gramsTomatoes = result.find((i) => i.name === "Pomidory" && i.unit === "G");
  const pcsTomatoes = result.find((i) => i.name === "Pomidory" && i.unit === "SZT");
  assert.equal(gramsTomatoes?.amount, 550);
  assert.equal(gramsTomatoes?.shoppingCategory, "PRODUCE");
  assert.equal(pcsTomatoes?.amount, 2);
});
