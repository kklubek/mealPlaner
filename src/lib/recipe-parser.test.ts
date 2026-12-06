import assert from "node:assert/strict";
import test from "node:test";
import {
  decodeHtmlEntities,
  extractRecipeSourceFromHtml,
  parseIso8601DurationMinutes,
} from "./recipe-parser.ts";

test("parseIso8601DurationMinutes poprawnie parsuje czasy przygotowania i odrzuca puste/błędne wartości", () => {
  assert.equal(parseIso8601DurationMinutes("PT30M"), 30);
  assert.equal(parseIso8601DurationMinutes("PT1H15M"), 75);
  assert.equal(parseIso8601DurationMinutes("P0DT2H"), 120);
  assert.equal(parseIso8601DurationMinutes("PT20H"), 600);
  assert.equal(parseIso8601DurationMinutes("PT0M"), null);
  assert.equal(parseIso8601DurationMinutes("invalid"), null);
  assert.equal(parseIso8601DurationMinutes(null), null);
});

test("extractRecipeSourceFromHtml wyciąga pełny przepis schema.org/Recipe z @graph oraz sekcji HowToSection", () => {
  const html = `
    <!doctype html>
    <html lang="pl">
      <head>
        <title>Krem z pomidorów - Blog</title>
        <meta property="og:title" content="Zupa krem z pieczonych pomidorów" />
        <script type="application/ld+json">
          {
            "@context": "https://schema.org",
            "@graph": [
              { "@type": "WebSite", "name": "Blog" },
              {
                "@type": "Recipe",
                "name": "Zupa krem z pieczonych pomidorów",
                "recipeYield": ["4 porcje"],
                "prepTime": "PT15M",
                "totalTime": "PT45M",
                "recipeCategory": "Zupy",
                "keywords": "zupa, wegetariańska, pomidory",
                "recipeIngredient": [
                  "1 kg pomidorów malinowych",
                  "1 cebula",
                  "500 ml bulionu warzywnego"
                ],
                "recipeInstructions": [
                  {
                    "@type": "HowToSection",
                    "name": "Pieczenie",
                    "itemListElement": [
                      { "@type": "HowToStep", "text": "Pomidory przekrój na pół i piecz 25 minut." }
                    ]
                  },
                  {
                    "@type": "HowToSection",
                    "name": "Gotowanie",
                    "itemListElement": [
                      { "@type": "HowToStep", "text": "Zblenduj z gorącym bulionem." }
                    ]
                  }
                ]
              }
            ]
          }
        </script>
      </head>
      <body>
        <main><p>Treść strony, która nie musi być wysyłana przy kompletnym JSON-LD.</p></main>
      </body>
    </html>
  `;

  const result = extractRecipeSourceFromHtml(html, "https://example.com/zupa");
  assert.equal(result.extractionMode, "JSON_LD");
  assert.equal(result.pageTitle, "Zupa krem z pieczonych pomidorów");
  assert.equal(result.fallbackText, "");
  assert.ok(result.jsonLd);
  assert.equal(result.jsonLd.name, "Zupa krem z pieczonych pomidorów");
  assert.equal(result.jsonLd.recipeYield, "4 porcje");
  assert.equal(result.jsonLd.prepTimeMinutes, 15);
  assert.equal(result.jsonLd.totalTimeMinutes, 45);
  assert.deepEqual(result.jsonLd.recipeIngredient, [
    "1 kg pomidorów malinowych",
    "1 cebula",
    "500 ml bulionu warzywnego",
  ]);
  assert.deepEqual(result.jsonLd.recipeInstructions, [
    "Pieczenie:",
    "Pomidory przekrój na pół i piecz 25 minut.",
    "Gotowanie:",
    "Zblenduj z gorącym bulionem.",
  ]);
});

test("extractRecipeSourceFromHtml dekoduje encje HTML w bezpośrednim obiekcie Recipe", () => {
  const html = `
    <html>
      <head>
        <script type="application/ld+json">
          {
            "@context": "https://schema.org",
            "@type": ["Recipe"],
            "name": "Naleśniki &bdquo;domowe&rdquo;",
            "recipeIngredient": ["&frac12; szklanki mleka", "2&nbsp;jajka"],
            "recipeInstructions": "Wymieszaj składniki i smaż na patelni."
          }
        </script>
      </head>
      <body></body>
    </html>
  `;

  const result = extractRecipeSourceFromHtml(html, "https://example.com/nalesniki");
  assert.equal(result.extractionMode, "JSON_LD");
  assert.ok(result.jsonLd);
  assert.equal(result.jsonLd.name, "Naleśniki „domowe”");
  assert.deepEqual(result.jsonLd.recipeIngredient, ["½ szklanki mleka", "2 jajka"]);
  assert.deepEqual(result.jsonLd.recipeInstructions, [
    "Wymieszaj składniki i smaż na patelni.",
  ]);
});

test("extractRecipeSourceFromHtml używa oczyszczonego tekstu HTML jako fallbacku bez JSON-LD i usuwa szum", () => {
  const html = `
    <html>
      <head>
        <title>Leczo warzywne</title>
        <style>.hidden { display: none; }</style>
        <script>console.log("tracking");</script>
      </head>
      <body>
        <nav>Menu główne | Kontakt</nav>
        <article>
          <h1>Leczo warzywne</h1>
          <p>Składniki: 2 papryki, 1 cukinia, 400 g pomidorów z puszki.</p>
          <p>Pokrój warzywa i duś przez 25 minut.</p>
        </article>
        <footer>Copyright 2026</footer>
      </body>
    </html>
  `;

  const result = extractRecipeSourceFromHtml(html, "https://example.com/leczo");
  assert.equal(result.extractionMode, "HTML_TEXT");
  assert.equal(result.jsonLd, null);
  assert.equal(result.pageTitle, "Leczo warzywne");
  assert.ok(result.fallbackText.includes("Składniki: 2 papryki"));
  assert.ok(result.fallbackText.includes("Pokrój warzywa i duś przez 25 minut."));
  assert.equal(result.fallbackText.includes("Menu główne"), false);
  assert.equal(result.fallbackText.includes("Copyright"), false);
  assert.equal(result.fallbackText.includes("tracking"), false);
});

test("extractRecipeSourceFromHtml dołącza tekst fallbackowy gdy JSON-LD jest niekompletne", () => {
  const html = `
    <html>
      <head>
        <script type="application/ld+json">
          {
            "@type": "Recipe",
            "name": "Risotto z grzybami",
            "recipeIngredient": ["300 g ryżu arborio"]
          }
        </script>
      </head>
      <body>
        <main>
          <p>Podsmaż ryż na maśle i dolewaj stopniowo gorący bulion przez 18 minut.</p>
        </main>
      </body>
    </html>
  `;

  const result = extractRecipeSourceFromHtml(html, "https://example.com/risotto");
  assert.equal(result.extractionMode, "JSON_LD");
  assert.ok(result.jsonLd);
  assert.equal(result.jsonLd.recipeInstructions.length, 0);
  assert.ok(result.fallbackText.includes("Podsmaż ryż na maśle"));
});

test("decodeHtmlEntities obsługuje encje nazwane i numeryczne", () => {
  assert.equal(
    decodeHtmlEntities("Zupa &#8222;Babci&#8221; &amp; &#xBD; łyżki"),
    "Zupa „Babci” & ½ łyżki",
  );
});
