export interface ExtractedJsonLdRecipe {
  name: string | null;
  description: string | null;
  recipeYield: string | null;
  prepTimeMinutes: number | null;
  cookTimeMinutes: number | null;
  totalTimeMinutes: number | null;
  recipeCategory: string[];
  recipeCuisine: string[];
  keywords: string[];
  recipeIngredient: string[];
  recipeInstructions: string[];
}

export interface ExtractedRecipeSource {
  extractionMode: "JSON_LD" | "HTML_TEXT";
  pageTitle: string | null;
  pageDescription: string | null;
  sourceUrl: string;
  jsonLd: ExtractedJsonLdRecipe | null;
  fallbackText: string;
}

const NAMED_HTML_ENTITIES: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  ndash: "–",
  mdash: "—",
  laquo: "«",
  raquo: "»",
  bdquo: "„",
  rdquo: "”",
  ldquo: "“",
  lsquo: "‘",
  rsquo: "’",
  hellip: "…",
  frac12: "½",
  frac14: "¼",
  frac34: "¾",
  deg: "°",
  times: "×",
  bull: "•",
  middot: "·",
};

export function decodeHtmlEntities(input: string): string {
  return input.replace(
    /&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi,
    (fullMatch, entity: string) => {
      const lower = entity.toLowerCase();
      if (lower.startsWith("#x")) {
        const codePoint = Number.parseInt(lower.slice(2), 16);
        if (
          Number.isInteger(codePoint) &&
          codePoint >= 0x1 &&
          codePoint <= 0x10ffff &&
          !(codePoint >= 0xd800 && codePoint <= 0xdfff)
        ) {
          return String.fromCodePoint(codePoint);
        }
        return fullMatch;
      }

      if (lower.startsWith("#")) {
        const codePoint = Number.parseInt(lower.slice(1), 10);
        if (
          Number.isInteger(codePoint) &&
          codePoint >= 0x1 &&
          codePoint <= 0x10ffff &&
          !(codePoint >= 0xd800 && codePoint <= 0xdfff)
        ) {
          return String.fromCodePoint(codePoint);
        }
        return fullMatch;
      }

      return NAMED_HTML_ENTITIES[lower] ?? fullMatch;
    },
  );
}

export function parseIso8601DurationMinutes(raw: unknown): number | null {
  if (typeof raw !== "string") {
    return null;
  }
  const trimmed = raw.trim().toUpperCase();
  if (!trimmed) {
    return null;
  }

  const match =
    /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(trimmed);
  if (!match) {
    return null;
  }

  const days = match[1] ? Number.parseInt(match[1], 10) : 0;
  const hours = match[2] ? Number.parseInt(match[2], 10) : 0;
  const minutes = match[3] ? Number.parseInt(match[3], 10) : 0;
  const seconds = match[4] ? Number.parseInt(match[4], 10) : 0;

  if (days === 0 && hours === 0 && minutes === 0 && seconds === 0) {
    return null;
  }

  const totalMinutes = Math.round(days * 1440 + hours * 60 + minutes + seconds / 60);
  if (!Number.isFinite(totalMinutes) || totalMinutes <= 0) {
    return null;
  }

  return Math.min(600, Math.max(1, totalMinutes));
}

function cleanText(raw: string): string {
  return decodeHtmlEntities(raw)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isRecipeType(typeValue: unknown): boolean {
  if (typeof typeValue === "string") {
    const normalized = typeValue.trim().toLowerCase();
    return (
      normalized === "recipe" ||
      normalized.endsWith("/recipe") ||
      normalized.endsWith(":recipe")
    );
  }
  if (Array.isArray(typeValue)) {
    return typeValue.some((item) => isRecipeType(item));
  }
  return false;
}

function collectRecipeObjects(
  node: unknown,
  found: Record<string, unknown>[],
  depth = 0,
): void {
  if (depth > 10 || node === null || typeof node !== "object") {
    return;
  }

  if (Array.isArray(node)) {
    for (const item of node) {
      collectRecipeObjects(item, found, depth + 1);
    }
    return;
  }

  const record = node as Record<string, unknown>;
  if (isRecipeType(record["@type"])) {
    found.push(record);
  }

  if (Array.isArray(record["@graph"])) {
    collectRecipeObjects(record["@graph"], found, depth + 1);
  }

  if (record.mainEntity && typeof record.mainEntity === "object") {
    collectRecipeObjects(record.mainEntity, found, depth + 1);
  }
}

function normalizeStringList(value: unknown, splitCommas = false): string[] {
  const rawItems: string[] = [];
  if (typeof value === "string") {
    if (splitCommas) {
      rawItems.push(...value.split(","));
    } else {
      rawItems.push(value);
    }
  } else if (Array.isArray(value)) {
    for (const item of value) {
      if (typeof item === "string") {
        if (splitCommas) {
          rawItems.push(...item.split(","));
        } else {
          rawItems.push(item);
        }
      }
    }
  }

  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of rawItems) {
    const cleaned = cleanText(raw);
    const lower = cleaned.toLowerCase();
    if (cleaned && !seen.has(lower)) {
      seen.add(lower);
      result.push(cleaned);
    }
  }
  return result;
}

function normalizeYield(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }
  if (typeof value === "string") {
    const cleaned = cleanText(value);
    return cleaned || null;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const normalized = normalizeYield(item);
      if (normalized) {
        return normalized;
      }
    }
  }
  return null;
}

function extractInstructionSteps(node: unknown, depth = 0): string[] {
  if (depth > 8 || node === null || node === undefined) {
    return [];
  }

  if (typeof node === "string") {
    const lines = decodeHtmlEntities(node)
      .replace(/<[^>]+>/g, "\n")
      .split(/\r?\n+/)
      .map((line) => line.replace(/\s+/g, " ").trim())
      .filter(Boolean);
    return lines;
  }

  if (Array.isArray(node)) {
    const steps: string[] = [];
    for (const item of node) {
      steps.push(...extractInstructionSteps(item, depth + 1));
    }
    return steps;
  }

  if (typeof node === "object") {
    const obj = node as Record<string, unknown>;
    const typeVal = typeof obj["@type"] === "string" ? obj["@type"].toLowerCase() : "";

    if (typeVal.includes("howtosection")) {
      const sectionSteps: string[] = [];
      const sectionName = typeof obj.name === "string" ? cleanText(obj.name) : "";
      if (sectionName) {
        sectionSteps.push(`${sectionName}:`);
      }
      if (obj.itemListElement !== undefined) {
        sectionSteps.push(...extractInstructionSteps(obj.itemListElement, depth + 1));
      }
      return sectionSteps;
    }

    if (typeof obj.text === "string") {
      return extractInstructionSteps(obj.text, depth + 1);
    }
    if (typeof obj.description === "string") {
      return extractInstructionSteps(obj.description, depth + 1);
    }
    if (typeof obj.name === "string") {
      const cleaned = cleanText(obj.name);
      return cleaned ? [cleaned] : [];
    }
    if (obj.itemListElement !== undefined) {
      return extractInstructionSteps(obj.itemListElement, depth + 1);
    }
  }

  return [];
}

function toExtractedJsonLdRecipe(
  raw: Record<string, unknown>,
): ExtractedJsonLdRecipe {
  const name = typeof raw.name === "string" ? cleanText(raw.name) || null : null;
  const description =
    typeof raw.description === "string" ? cleanText(raw.description) || null : null;

  return {
    name,
    description,
    recipeYield: normalizeYield(raw.recipeYield),
    prepTimeMinutes: parseIso8601DurationMinutes(raw.prepTime),
    cookTimeMinutes: parseIso8601DurationMinutes(raw.cookTime),
    totalTimeMinutes: parseIso8601DurationMinutes(raw.totalTime),
    recipeCategory: normalizeStringList(raw.recipeCategory, true).slice(0, 10),
    recipeCuisine: normalizeStringList(raw.recipeCuisine, true).slice(0, 10),
    keywords: normalizeStringList(raw.keywords, true).slice(0, 20),
    recipeIngredient: normalizeStringList(raw.recipeIngredient, false).slice(0, 100),
    recipeInstructions: extractInstructionSteps(raw.recipeInstructions).slice(0, 150),
  };
}

function scoreJsonLdRecipe(recipe: ExtractedJsonLdRecipe): number {
  let score = 0;
  if (recipe.name) score += 2;
  if (recipe.recipeIngredient.length > 0) score += 10 + Math.min(recipe.recipeIngredient.length, 20);
  if (recipe.recipeInstructions.length > 0) score += 10 + Math.min(recipe.recipeInstructions.length, 20);
  return score;
}

function extractMetaAttribute(tagHtml: string, attrName: string): string | null {
  const regex = new RegExp(
    `\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,
    "i",
  );
  const match = regex.exec(tagHtml);
  const val = match?.[1] ?? match?.[2] ?? match?.[3];
  return val ? cleanText(val) : null;
}

function extractPageMetadata(html: string): {
  pageTitle: string | null;
  pageDescription: string | null;
} {
  const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  let pageTitle = titleMatch?.[1] ? cleanText(titleMatch[1]) : null;
  let pageDescription: string | null = null;

  const metaTagRegex = /<meta\b[^>]*>/gi;
  let metaMatch: RegExpExecArray | null;
  while ((metaMatch = metaTagRegex.exec(html)) !== null) {
    const tag = metaMatch[0];
    const nameOrProp = (
      extractMetaAttribute(tag, "property") ??
      extractMetaAttribute(tag, "name") ??
      ""
    ).toLowerCase();
    const content = extractMetaAttribute(tag, "content");
    if (!content) {
      continue;
    }

    if (nameOrProp === "og:title") {
      pageTitle = content;
    } else if (
      (nameOrProp === "description" || nameOrProp === "og:description") &&
      !pageDescription
    ) {
      pageDescription = content;
    }
  }

  return {
    pageTitle: pageTitle || null,
    pageDescription: pageDescription || null,
  };
}

export function extractFallbackPageContent(html: string): string {
  let text = html;

  // Strip comments and non-content elements
  text = text.replace(/<!--[\s\S]*?-->/g, " ");
  text = text.replace(
    /<(script|style|noscript|svg|iframe|template|nav|footer|aside|form)\b[^>]*>[\s\S]*?<\/\1>/gi,
    "\n",
  );

  // Convert block-level elements and line breaks to newlines
  text = text.replace(
    /<\/?(?:p|div|section|article|header|main|li|tr|h[1-6]|br|hr|dt|dd|blockquote)\b[^>]*>/gi,
    "\n",
  );

  // Remove remaining HTML tags
  text = text.replace(/<[^>]+>/g, " ");

  // Decode entities and normalize line whitespace
  text = decodeHtmlEntities(text);
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t\f\v]+/g, " ").trim())
    .filter(Boolean);

  return lines.join("\n");
}

export function extractRecipeSourceFromHtml(
  html: string,
  sourceUrl: string,
): ExtractedRecipeSource {
  const { pageTitle, pageDescription } = extractPageMetadata(html);

  const jsonLdScriptRegex =
    /<script\b[^>]*type\s*=\s*(?:"application\/ld\+json[^"]*"|'application\/ld\+json[^']*'|application\/ld\+json[^\s>]*)[^>]*>([\s\S]*?)<\/script>/gi;

  const candidates: ExtractedJsonLdRecipe[] = [];
  let scriptMatch: RegExpExecArray | null;

  while ((scriptMatch = jsonLdScriptRegex.exec(html)) !== null) {
    const rawJson = (scriptMatch[1] ?? "")
      .trim()
      .replace(/^<!--/, "")
      .replace(/-->$/, "")
      .trim();

    if (!rawJson) {
      continue;
    }

    try {
      const parsed: unknown = JSON.parse(rawJson);
      const rawRecipes: Record<string, unknown>[] = [];
      collectRecipeObjects(parsed, rawRecipes);
      for (const rawRecipe of rawRecipes) {
        candidates.push(toExtractedJsonLdRecipe(rawRecipe));
      }
    } catch {
      // Ignore malformed JSON-LD blocks on third-party pages
    }
  }

  let bestJsonLd: ExtractedJsonLdRecipe | null = null;
  let bestScore = -1;
  for (const candidate of candidates) {
    const score = scoreJsonLdRecipe(candidate);
    if (score > bestScore) {
      bestScore = score;
      bestJsonLd = candidate;
    }
  }

  const hasCompleteJsonLd =
    bestJsonLd !== null &&
    bestJsonLd.recipeIngredient.length > 0 &&
    bestJsonLd.recipeInstructions.length > 0;

  let fallbackText = "";
  if (!hasCompleteJsonLd) {
    const cleanedText = extractFallbackPageContent(html);
    fallbackText = bestJsonLd
      ? cleanedText.slice(0, 8_000)
      : cleanedText.slice(0, 14_000);
  }

  return {
    extractionMode: bestJsonLd ? "JSON_LD" : "HTML_TEXT",
    pageTitle,
    pageDescription,
    sourceUrl,
    jsonLd: bestJsonLd,
    fallbackText,
  };
}
