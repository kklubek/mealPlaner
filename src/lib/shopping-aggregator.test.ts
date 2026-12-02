import assert from "node:assert/strict";
import test from "node:test";
import {
  aggregateShoppingIngredients,
  formatDisplayName,
  normalizeIngredientName,
  type AggregatableMealPlanEntry,
} from "./shopping-aggregator.ts";

test("normalizeIngredientName i formatDisplayName poprawnie czyszczą białe znaki", () => {
  assert.equal(normalizeIngredientName("  Pierś   z kurczaka "), "pierś z kurczaka");
  assert.equal(formatDisplayName("  pierś   z kurczaka "), "Pierś z kurczaka");
});

test("skaluje ilości po porcjach oraz pomija wpisy isLeftover=true i dish=null", () => {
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
    amount: 300,
    unit: "G",
    shoppingCategory: "PRODUCE",
  });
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
