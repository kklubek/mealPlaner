export interface ExtractedStructuredRecipe {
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

export type ExtractedJsonLdRecipe = ExtractedStructuredRecipe;

export interface ExtractedRecipeSource {
  extractionMode: "JSON_LD" | "MICRODATA" | "HTML_TEXT";
  pageTitle: string | null;
  pageDescription: string | null;
  sourceUrl: string;
  structuredRecipe: ExtractedStructuredRecipe | null;
  fallbackText: string;
}

const MAX_RECIPE_NAME_CHARS = 250;
const MAX_RECIPE_DESCRIPTION_CHARS = 1000;
const MAX_RECIPE_YIELD_CHARS = 120;
const MAX_TAG_VALUE_CHARS = 80;
const MAX_INGREDIENT_ITEMS = 100;
const MAX_INGREDIENT_ITEM_CHARS = 250;
const MAX_INGREDIENTS_TOTAL_CHARS = 6000;
const MAX_INSTRUCTION_STEPS = 150;
const MAX_INSTRUCTION_STEP_CHARS = 1500;
const MAX_INSTRUCTIONS_TOTAL_CHARS = 10000;
const MAX_BALANCED_SCAN_CHARS = 200_000;

const VOID_HTML_ELEMENTS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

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

  const totalMinutes = Math.round(
    days * 1440 + hours * 60 + minutes + seconds / 60,
  );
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

function limitStringsWithTotalBudget(
  items: string[],
  maxItems: number,
  maxItemChars: number,
  maxTotalChars: number,
): string[] {
  const result: string[] = [];
  let totalChars = 0;

  for (const item of items) {
    if (result.length >= maxItems || totalChars >= maxTotalChars) {
      break;
    }
    const remainingBudget = maxTotalChars - totalChars;
    const clipped = item.trim().slice(0, Math.min(maxItemChars, remainingBudget));
    if (!clipped) {
      continue;
    }
    result.push(clipped);
    totalChars += clipped.length;
  }

  return result;
}

function applyFieldLimits(
  recipe: ExtractedStructuredRecipe,
): ExtractedStructuredRecipe {
  return {
    name: recipe.name ? recipe.name.trim().slice(0, MAX_RECIPE_NAME_CHARS) || null : null,
    description: recipe.description
      ? recipe.description.trim().slice(0, MAX_RECIPE_DESCRIPTION_CHARS) || null
      : null,
    recipeYield: recipe.recipeYield
      ? recipe.recipeYield.trim().slice(0, MAX_RECIPE_YIELD_CHARS) || null
      : null,
    prepTimeMinutes: recipe.prepTimeMinutes,
    cookTimeMinutes: recipe.cookTimeMinutes,
    totalTimeMinutes: recipe.totalTimeMinutes,
    recipeCategory: recipe.recipeCategory
      .map((item) => item.trim().slice(0, MAX_TAG_VALUE_CHARS))
      .filter(Boolean)
      .slice(0, 10),
    recipeCuisine: recipe.recipeCuisine
      .map((item) => item.trim().slice(0, MAX_TAG_VALUE_CHARS))
      .filter(Boolean)
      .slice(0, 10),
    keywords: recipe.keywords
      .map((item) => item.trim().slice(0, MAX_TAG_VALUE_CHARS))
      .filter(Boolean)
      .slice(0, 20),
    recipeIngredient: limitStringsWithTotalBudget(
      recipe.recipeIngredient,
      MAX_INGREDIENT_ITEMS,
      MAX_INGREDIENT_ITEM_CHARS,
      MAX_INGREDIENTS_TOTAL_CHARS,
    ),
    recipeInstructions: limitStringsWithTotalBudget(
      recipe.recipeInstructions,
      MAX_INSTRUCTION_STEPS,
      MAX_INSTRUCTION_STEP_CHARS,
      MAX_INSTRUCTIONS_TOTAL_CHARS,
    ),
  };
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

function splitHtmlToLines(htmlFragment: string): string[] {
  const withBreaks = htmlFragment.replace(
    /<\/?(?:p|div|section|article|li|tr|h[1-6]|br|hr|dt|dd|blockquote)\b[^>]*>/gi,
    "\n",
  );
  return decodeHtmlEntities(withBreaks)
    .replace(/<[^>]+>/g, " ")
    .split(/\r?\n+/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

function extractInstructionSteps(node: unknown, depth = 0): string[] {
  if (depth > 8 || node === null || node === undefined) {
    return [];
  }

  if (typeof node === "string") {
    return splitHtmlToLines(node);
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

function toExtractedStructuredRecipe(
  raw: Record<string, unknown>,
): ExtractedStructuredRecipe {
  const name = typeof raw.name === "string" ? cleanText(raw.name) || null : null;
  const description =
    typeof raw.description === "string" ? cleanText(raw.description) || null : null;

  return applyFieldLimits({
    name,
    description,
    recipeYield: normalizeYield(raw.recipeYield),
    prepTimeMinutes: parseIso8601DurationMinutes(raw.prepTime),
    cookTimeMinutes: parseIso8601DurationMinutes(raw.cookTime),
    totalTimeMinutes: parseIso8601DurationMinutes(raw.totalTime),
    recipeCategory: normalizeStringList(raw.recipeCategory, true),
    recipeCuisine: normalizeStringList(raw.recipeCuisine, true),
    keywords: normalizeStringList(raw.keywords, true),
    recipeIngredient: normalizeStringList(raw.recipeIngredient, false),
    recipeInstructions: extractInstructionSteps(raw.recipeInstructions),
  });
}

function scoreStructuredRecipe(recipe: ExtractedStructuredRecipe): number {
  let score = 0;
  if (recipe.name) score += 2;
  if (recipe.description) score += 1;
  if (recipe.recipeIngredient.length > 0) {
    score += 10 + Math.min(recipe.recipeIngredient.length, 20);
  }
  if (recipe.recipeInstructions.length > 0) {
    score += 10 + Math.min(recipe.recipeInstructions.length, 20);
  }
  return score;
}

function extractHtmlAttribute(tagHtml: string, attrName: string): string | null {
  const regex = new RegExp(
    `\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>/]+))`,
    "i",
  );
  const match = regex.exec(tagHtml);
  const val = match?.[1] ?? match?.[2] ?? match?.[3];
  return val ? cleanText(val) : null;
}

function hasItemScopeAttribute(tagHtml: string): boolean {
  return /\bitemscope(?=\s*=|\s|>|\/|$)/i.test(tagHtml);
}

function findRawTextCloseIndex(
  html: string,
  tagName: "script" | "style",
  fromIndex: number,
  maxEnd: number,
): number {
  const closePattern = new RegExp(`</${tagName}\\b[^>]*>`, "i");
  const slice = html.slice(fromIndex, maxEnd);
  const match = closePattern.exec(slice);
  if (!match) {
    return maxEnd;
  }
  return fromIndex + match.index + match[0].length;
}

const HTML_TAG_STICKY_RE =
  /<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)(?:\s+(?:"[^"]*"|'[^']*'|[^>"'])*)?\s*(\/?)>/y;

export function extractBalancedElementInnerHtml(
  html: string,
  targetTagName: string,
  openTagEndIndex: number,
): string {
  const normalizedTarget = targetTagName.toLowerCase();
  if (VOID_HTML_ELEMENTS.has(normalizedTarget)) {
    return "";
  }

  let depth = 1;
  let pos = openTagEndIndex;
  const maxEnd = Math.min(html.length, openTagEndIndex + MAX_BALANCED_SCAN_CHARS);

  while (pos < maxEnd) {
    const ltIndex = html.indexOf("<", pos);
    if (ltIndex === -1 || ltIndex >= maxEnd) {
      break;
    }

    if (html.startsWith("<!--", ltIndex)) {
      const commentEnd = html.indexOf("-->", ltIndex + 4);
      if (commentEnd === -1) {
        break;
      }
      pos = commentEnd + 3;
      continue;
    }

    HTML_TAG_STICKY_RE.lastIndex = ltIndex;
    const tagMatch = HTML_TAG_STICKY_RE.exec(html);
    if (!tagMatch) {
      pos = ltIndex + 1;
      continue;
    }

    const isClosing = tagMatch[1] === "/";
    const tagName = (tagMatch[2] ?? "").toLowerCase();
    const isSelfClosing = tagMatch[3] === "/";
    const tagEnd = ltIndex + tagMatch[0].length;

    if (!isClosing && !isSelfClosing && (tagName === "script" || tagName === "style")) {
      pos = findRawTextCloseIndex(html, tagName, tagEnd, maxEnd);
      continue;
    }

    if (tagName === normalizedTarget) {
      if (isClosing) {
        depth -= 1;
        if (depth === 0) {
          return html.slice(openTagEndIndex, ltIndex);
        }
      } else if (!isSelfClosing && !VOID_HTML_ELEMENTS.has(tagName)) {
        depth += 1;
      }
    }

    pos = tagEnd;
  }

  return html.slice(openTagEndIndex, maxEnd);
}

interface MicrodataCandidate {
  recipe: ExtractedStructuredRecipe;
  containerText: string;
}

function appendUniqueStrings(target: string[], additions: string[]): void {
  const seen = new Set(target.map((item) => item.toLowerCase()));
  for (const item of additions) {
    const cleaned = item.trim();
    const lower = cleaned.toLowerCase();
    if (cleaned && !seen.has(lower)) {
      seen.add(lower);
      target.push(cleaned);
    }
  }
}

function parseMicrodataContainer(containerHtml: string): MicrodataCandidate {
  const recipe: ExtractedStructuredRecipe = {
    name: null,
    description: null,
    recipeYield: null,
    prepTimeMinutes: null,
    cookTimeMinutes: null,
    totalTimeMinutes: null,
    recipeCategory: [],
    recipeCuisine: [],
    keywords: [],
    recipeIngredient: [],
    recipeInstructions: [],
  };

  const stack: Array<{ tagName: string; startedNestedScope: boolean }> = [];
  let nestedScopeDepth = 0;
  let pos = 0;
  const maxEnd = containerHtml.length;

  while (pos < maxEnd) {
    const ltIndex = containerHtml.indexOf("<", pos);
    if (ltIndex === -1) {
      break;
    }

    if (containerHtml.startsWith("<!--", ltIndex)) {
      const commentEnd = containerHtml.indexOf("-->", ltIndex + 4);
      if (commentEnd === -1) {
        break;
      }
      pos = commentEnd + 3;
      continue;
    }

    HTML_TAG_STICKY_RE.lastIndex = ltIndex;
    const tagMatch = HTML_TAG_STICKY_RE.exec(containerHtml);
    if (!tagMatch) {
      pos = ltIndex + 1;
      continue;
    }

    const fullTag = tagMatch[0];
    const isClosing = tagMatch[1] === "/";
    const tagName = (tagMatch[2] ?? "").toLowerCase();
    const isSelfClosing = tagMatch[3] === "/" || VOID_HTML_ELEMENTS.has(tagName);
    const tagEnd = ltIndex + fullTag.length;

    if (isClosing) {
      for (let i = stack.length - 1; i >= 0; i--) {
        const entry = stack[i];
        if (entry?.tagName === tagName) {
          const popped = stack.splice(i);
          for (const item of popped) {
            if (item.startedNestedScope) {
              nestedScopeDepth = Math.max(0, nestedScopeDepth - 1);
            }
          }
          break;
        }
      }
      pos = tagEnd;
      continue;
    }

    if (!isSelfClosing && (tagName === "script" || tagName === "style")) {
      pos = findRawTextCloseIndex(containerHtml, tagName, tagEnd, maxEnd);
      continue;
    }

    const hasItemScope = hasItemScopeAttribute(fullTag);

    if (nestedScopeDepth === 0 && !hasItemScope) {
      const itemPropAttr = extractHtmlAttribute(fullTag, "itemprop");
      if (itemPropAttr) {
        const propNames = itemPropAttr
          .split(/\s+/)
          .map((item) => item.trim().toLowerCase())
          .filter(Boolean);

        const contentAttr = extractHtmlAttribute(fullTag, "content");
        const datetimeAttr =
          tagName === "time" ? extractHtmlAttribute(fullTag, "datetime") : null;
        const valueAttr =
          tagName === "data" ? extractHtmlAttribute(fullTag, "value") : null;

        const innerHtml = isSelfClosing
          ? ""
          : extractBalancedElementInnerHtml(containerHtml, tagName, tagEnd);

        const rawScalarValue =
          contentAttr ?? valueAttr ?? (innerHtml ? cleanText(innerHtml) : "");

        for (const propName of propNames) {
          if (propName === "name" && !recipe.name && rawScalarValue) {
            recipe.name = rawScalarValue;
          } else if (
            propName === "description" &&
            !recipe.description &&
            rawScalarValue
          ) {
            recipe.description = rawScalarValue;
          } else if (
            propName === "recipeyield" &&
            !recipe.recipeYield &&
            rawScalarValue
          ) {
            recipe.recipeYield = rawScalarValue;
          } else if (propName === "preptime" && recipe.prepTimeMinutes === null) {
            recipe.prepTimeMinutes = parseIso8601DurationMinutes(
              contentAttr ?? datetimeAttr ?? rawScalarValue,
            );
          } else if (propName === "cooktime" && recipe.cookTimeMinutes === null) {
            recipe.cookTimeMinutes = parseIso8601DurationMinutes(
              contentAttr ?? datetimeAttr ?? rawScalarValue,
            );
          } else if (propName === "totaltime" && recipe.totalTimeMinutes === null) {
            recipe.totalTimeMinutes = parseIso8601DurationMinutes(
              contentAttr ?? datetimeAttr ?? rawScalarValue,
            );
          } else if (propName === "recipecategory" && rawScalarValue) {
            appendUniqueStrings(
              recipe.recipeCategory,
              rawScalarValue.split(",").map((s) => s.trim()),
            );
          } else if (propName === "recipecuisine" && rawScalarValue) {
            appendUniqueStrings(
              recipe.recipeCuisine,
              rawScalarValue.split(",").map((s) => s.trim()),
            );
          } else if (propName === "keywords" && rawScalarValue) {
            appendUniqueStrings(
              recipe.keywords,
              rawScalarValue.split(",").map((s) => s.trim()),
            );
          } else if (propName === "recipeingredient" || propName === "ingredients") {
            if (contentAttr) {
              appendUniqueStrings(recipe.recipeIngredient, [contentAttr]);
            } else if (innerHtml && /<li\b/i.test(innerHtml)) {
              appendUniqueStrings(recipe.recipeIngredient, splitHtmlToLines(innerHtml));
            } else if (rawScalarValue) {
              appendUniqueStrings(recipe.recipeIngredient, [rawScalarValue]);
            }
          } else if (propName === "recipeinstructions") {
            if (contentAttr) {
              recipe.recipeInstructions.push(...splitHtmlToLines(contentAttr));
            } else if (innerHtml) {
              recipe.recipeInstructions.push(...splitHtmlToLines(innerHtml));
            } else if (rawScalarValue) {
              recipe.recipeInstructions.push(rawScalarValue);
            }
          }
        }
      }
    }

    if (!isSelfClosing) {
      stack.push({ tagName, startedNestedScope: hasItemScope });
      if (hasItemScope) {
        nestedScopeDepth += 1;
      }
    }

    pos = tagEnd;
  }

  return {
    recipe: applyFieldLimits(recipe),
    containerText: extractFallbackPageContent(containerHtml),
  };
}

export function extractMicrodataRecipe(html: string): MicrodataCandidate | null {
  const candidates: MicrodataCandidate[] = [];
  let pos = 0;

  while (pos < html.length) {
    const ltIndex = html.indexOf("<", pos);
    if (ltIndex === -1) {
      break;
    }

    if (html.startsWith("<!--", ltIndex)) {
      const commentEnd = html.indexOf("-->", ltIndex + 4);
      if (commentEnd === -1) {
        break;
      }
      pos = commentEnd + 3;
      continue;
    }

    HTML_TAG_STICKY_RE.lastIndex = ltIndex;
    const tagMatch = HTML_TAG_STICKY_RE.exec(html);
    if (!tagMatch) {
      pos = ltIndex + 1;
      continue;
    }

    const fullTag = tagMatch[0];
    const isClosing = tagMatch[1] === "/";
    const tagName = (tagMatch[2] ?? "").toLowerCase();
    const isSelfClosing = tagMatch[3] === "/" || VOID_HTML_ELEMENTS.has(tagName);
    const tagEnd = ltIndex + fullTag.length;

    if (!isClosing && !isSelfClosing && (tagName === "script" || tagName === "style")) {
      pos = findRawTextCloseIndex(html, tagName, tagEnd, html.length);
      continue;
    }

    if (!isClosing && !isSelfClosing) {
      const itemType = extractHtmlAttribute(fullTag, "itemtype");
      if (itemType && /schema\.org\/recipe\b/i.test(itemType)) {
        const containerHtml = extractBalancedElementInnerHtml(html, tagName, tagEnd);
        candidates.push(parseMicrodataContainer(containerHtml));
        if (candidates.length >= 5) {
          break;
        }
      }
    }

    pos = tagEnd;
  }

  let best: MicrodataCandidate | null = null;
  let bestScore = -1;
  for (const candidate of candidates) {
    const score =
      scoreStructuredRecipe(candidate.recipe) +
      (candidate.containerText.length >= 80 ? 3 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }

  return best;
}

function extractMetaAttribute(tagHtml: string, attrName: string): string | null {
  const regex = new RegExp(
    `\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>/]+))`,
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
    pageTitle: pageTitle ? pageTitle.slice(0, MAX_RECIPE_NAME_CHARS) : null,
    pageDescription: pageDescription
      ? pageDescription.slice(0, MAX_RECIPE_DESCRIPTION_CHARS)
      : null,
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

  const jsonLdCandidates: ExtractedStructuredRecipe[] = [];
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
        jsonLdCandidates.push(toExtractedStructuredRecipe(rawRecipe));
      }
    } catch {
      // Ignore malformed JSON-LD blocks on third-party pages
    }
  }

  let bestJsonLd: ExtractedStructuredRecipe | null = null;
  let bestJsonLdScore = -1;
  for (const candidate of jsonLdCandidates) {
    const score = scoreStructuredRecipe(candidate);
    if (score > bestJsonLdScore) {
      bestJsonLdScore = score;
      bestJsonLd = candidate;
    }
  }

  const jsonLdHasRecipeContent =
    bestJsonLd !== null &&
    (bestJsonLd.recipeIngredient.length > 0 || bestJsonLd.recipeInstructions.length > 0);

  if (bestJsonLd && (jsonLdHasRecipeContent || !extractMicrodataRecipe(html))) {
    const hasCompleteJsonLd =
      bestJsonLd.recipeIngredient.length > 0 &&
      bestJsonLd.recipeInstructions.length > 0;

    return {
      extractionMode: "JSON_LD",
      pageTitle,
      pageDescription,
      sourceUrl,
      structuredRecipe: bestJsonLd,
      fallbackText: hasCompleteJsonLd
        ? ""
        : extractFallbackPageContent(html).slice(0, 8_000),
    };
  }

  const microdata = extractMicrodataRecipe(html);
  if (microdata) {
    const hasCompleteMicrodata =
      microdata.recipe.recipeIngredient.length > 0 &&
      microdata.recipe.recipeInstructions.length > 0;

    let fallbackText = "";
    if (!hasCompleteMicrodata) {
      fallbackText =
        microdata.containerText.length >= 80
          ? microdata.containerText.slice(0, 8_000)
          : extractFallbackPageContent(html).slice(0, 14_000);
    }

    return {
      extractionMode: "MICRODATA",
      pageTitle,
      pageDescription,
      sourceUrl,
      structuredRecipe: microdata.recipe,
      fallbackText,
    };
  }

  return {
    extractionMode: "HTML_TEXT",
    pageTitle,
    pageDescription,
    sourceUrl,
    structuredRecipe: null,
    fallbackText: extractFallbackPageContent(html).slice(0, 14_000),
  };
}

export function serializeAiInputPayload(
  source: ExtractedRecipeSource,
  maxChars = 16_000,
): string {
  const clonedRecipe: ExtractedStructuredRecipe | null = source.structuredRecipe
    ? {
        ...source.structuredRecipe,
        recipeCategory: [...source.structuredRecipe.recipeCategory],
        recipeCuisine: [...source.structuredRecipe.recipeCuisine],
        keywords: [...source.structuredRecipe.keywords],
        recipeIngredient: [...source.structuredRecipe.recipeIngredient],
        recipeInstructions: [...source.structuredRecipe.recipeInstructions],
      }
    : null;

  let pageText = source.fallbackText;

  const buildPayload = () => ({
    sourceUrl: source.sourceUrl,
    extractionMode: source.extractionMode,
    pageTitle: source.pageTitle,
    pageDescription: source.pageDescription,
    structuredRecipe: clonedRecipe,
    ...(pageText ? { pageText } : {}),
  });

  let serialized = JSON.stringify(buildPayload());
  if (serialized.length <= maxChars) {
    return serialized;
  }

  if (pageText) {
    const excess = serialized.length - maxChars;
    const nextLen = Math.max(0, pageText.length - excess - 100);
    pageText = pageText.slice(0, nextLen);
    serialized = JSON.stringify(buildPayload());
    while (serialized.length > maxChars && pageText.length > 0) {
      pageText = pageText.slice(0, Math.floor(pageText.length * 0.8));
      serialized = JSON.stringify(buildPayload());
    }
    if (serialized.length <= maxChars) {
      return serialized;
    }
  }

  if (clonedRecipe) {
    if (clonedRecipe.description && serialized.length > maxChars) {
      clonedRecipe.description = clonedRecipe.description.slice(0, 300);
      serialized = JSON.stringify(buildPayload());
    }

    while (
      serialized.length > maxChars &&
      clonedRecipe.recipeInstructions.length > 1
    ) {
      clonedRecipe.recipeInstructions.pop();
      serialized = JSON.stringify(buildPayload());
    }

    if (
      serialized.length > maxChars &&
      clonedRecipe.recipeInstructions.length === 1 &&
      clonedRecipe.recipeInstructions[0]
    ) {
      clonedRecipe.recipeInstructions[0] =
        clonedRecipe.recipeInstructions[0].slice(0, 400);
      serialized = JSON.stringify(buildPayload());
    }

    while (
      serialized.length > maxChars &&
      clonedRecipe.recipeIngredient.length > 1
    ) {
      clonedRecipe.recipeIngredient.pop();
      serialized = JSON.stringify(buildPayload());
    }
  }

  if (serialized.length > maxChars) {
    return JSON.stringify({
      sourceUrl: source.sourceUrl.slice(0, 512),
      extractionMode: source.extractionMode,
      pageTitle: source.pageTitle ? source.pageTitle.slice(0, 120) : null,
      pageDescription: null,
      structuredRecipe: clonedRecipe
        ? {
            ...clonedRecipe,
            description: null,
            recipeCategory: [],
            recipeCuisine: [],
            keywords: [],
            recipeIngredient: clonedRecipe.recipeIngredient.slice(0, 20),
            recipeInstructions: clonedRecipe.recipeInstructions.slice(0, 10),
          }
        : null,
    }).slice(0, maxChars);
  }

  return serialized;
}
