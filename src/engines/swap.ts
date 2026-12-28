import { loadBarIngredients } from "../data/catalog.js";
import { SUBSTITUTIONS } from "../data/substitutions.js";
import { findBestMatch, rankClosest } from "../lib/fuzzy.js";
import type { SubstitutionOption } from "../data/substitutions.js";
import type { BarIngredientRecord } from "../types.js";

export interface SwapBarIngredientInput {
  ingredient: string;
  cocktailContext?: string;
}

export interface SwapBarIngredientResult {
  query: string;
  matchedIngredient: string;
  matchScore: number;
  cocktailContext?: string;
  substitutions: Array<SubstitutionOption & { rank: number }>;
  notes: string[];
}

export interface SwapFallbackResult {
  query: string;
  matchedIngredient: null;
  cocktailContext?: string;
  substitutions: [];
  suggestions: string[];
  notes: string[];
}

export function swapBarIngredient(
  input: SwapBarIngredientInput,
): SwapBarIngredientResult | SwapFallbackResult {
  const hit = findBestMatch(input.ingredient, SUBSTITUTIONS);
  if (!hit) {
    const suggestions = rankFallbackSuggestions(input.ingredient);
    const fallback: SwapFallbackResult = {
      query: input.ingredient,
      matchedIngredient: null,
      substitutions: [],
      suggestions,
      notes: [
        `No curated substitution sheet matched "${input.ingredient}".`,
        "Suggestions are ranked by category relevance first, then by name similarity.",
      ],
    };
    if (input.cocktailContext) {
      fallback.cocktailContext = input.cocktailContext;
    }
    return fallback;
  }

  const notes = [
    "Substitutions keep the drink drinkable; they rarely clone the original bottle.",
    "After swapping, rebalance sweetness and proof before changing the garnish.",
  ];

  if (input.cocktailContext) {
    notes.push(contextNote(hit.item.name, input.cocktailContext));
  }

  const result: SwapBarIngredientResult = {
    query: input.ingredient,
    matchedIngredient: hit.item.name,
    matchScore: hit.score,
    substitutions: hit.item.substitutions.map((option, index) => ({
      rank: index + 1,
      ...option,
    })),
    notes,
  };
  if (input.cocktailContext) {
    result.cocktailContext = input.cocktailContext;
  }
  return result;
}

let substitutionCategories: Map<string, BarIngredientRecord["category"]> | undefined;

function rankFallbackSuggestions(query: string): string[] {
  const ingredients = loadBarIngredients();
  const queryHit = findBestMatch(query, ingredients);
  const queryCategory = queryHit?.item.category ?? inferCategoryFromQuery(query, ingredients);
  const ranked = rankClosest(query, SUBSTITUTIONS, SUBSTITUTIONS.length);
  const categories = substitutionCategoryMap(ingredients);

  return ranked
    .map((entry) => ({
      name: entry.item.name,
      score: entry.score,
      category: categories.get(entry.item.id),
    }))
    .sort((a, b) => {
      const aCat = queryCategory && a.category === queryCategory ? 1 : 0;
      const bCat = queryCategory && b.category === queryCategory ? 1 : 0;
      return bCat - aCat || b.score - a.score || a.name.localeCompare(b.name);
    })
    .slice(0, 8)
    .map((entry) => entry.name);
}

function substitutionCategoryMap(
  ingredients: BarIngredientRecord[],
): Map<string, BarIngredientRecord["category"]> {
  if (substitutionCategories) return substitutionCategories;
  const categories = new Map<string, BarIngredientRecord["category"]>();
  const byId = new Map(ingredients.map((item) => [item.id, item]));
  for (const record of SUBSTITUTIONS) {
    const category =
      byId.get(record.id)?.category ??
      findBestMatch(record.name, ingredients)?.item.category ??
      findBestMatch(record.id.replace(/-/g, " "), ingredients)?.item.category;
    if (category) categories.set(record.id, category);
  }
  substitutionCategories = categories;
  return categories;
}

function inferCategoryFromQuery(
  query: string,
  ingredients: BarIngredientRecord[],
): BarIngredientRecord["category"] | undefined {
  const closest = rankClosest(query, ingredients, 1)[0];
  if (closest && closest.score >= 60) return closest.item.category;
  const needle = query.toLowerCase();
  if (/liqueur|amaro|vermouth|bitters|syrup|rum|gin|whiskey|tequila|mezcal/.test(needle)) {
    if (needle.includes("amaro")) return "amaro";
    if (needle.includes("vermouth")) return "vermouth";
    if (needle.includes("bitters")) return "bitters";
    if (needle.includes("syrup")) return "syrup";
    if (needle.includes("liqueur")) return "liqueur";
    return "spirit";
  }
  return undefined;
}

function contextNote(ingredient: string, context: string): string {
  const drink = context.toLowerCase();
  if (drink.includes("negroni") && /campari|vermouth/i.test(ingredient)) {
    return "In a Negroni, keep the 1:1:1 structure and only change one bitter or vermouth variable at a time.";
  }
  if (drink.includes("last word") && /chartreuse|maraschino/i.test(ingredient)) {
    return "A Last Word is equal parts; if the substitute is sweeter, drop the maraschino or Chartreuse by a barspoon.";
  }
  if (drink.includes("margarita") && /cointreau|triple sec|cura/i.test(ingredient)) {
    return "In a Margarita, keep tequila and lime constant and only retune the orange liqueur.";
  }
  if (drink.includes("sazerac") && /peychaud|rye|absinthe/i.test(ingredient)) {
    return "A Sazerac depends on rye, Peychaud's, and an anise rinse; swap only one of those pillars.";
  }
  if (drink.includes("espresso martini") && /kahl|coffee/i.test(ingredient)) {
    return "In an Espresso Martini, keep espresso and vodka constant and only retune the coffee liqueur.";
  }
  return `Context noted: ${context}. Taste the drink after the swap and correct sugar or citrus in 0.125 oz steps.`;
}
