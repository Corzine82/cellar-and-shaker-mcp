import { SUBSTITUTIONS } from "../data/substitutions.js";
import { findBestMatch, findBestMatches } from "../lib/fuzzy.js";
import type { SubstitutionOption } from "../data/substitutions.js";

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
    const suggestions = findBestMatches(input.ingredient, SUBSTITUTIONS, 6).map(
      (entry) => entry.item.name,
    );
    const fallback: SwapFallbackResult = {
      query: input.ingredient,
      matchedIngredient: null,
      substitutions: [],
      suggestions:
        suggestions.length > 0
          ? suggestions
          : SUBSTITUTIONS.slice(0, 8).map((entry) => entry.name),
      notes: [
        `No curated substitution sheet matched "${input.ingredient}".`,
        "Try a common bar bottle name, or rebuild the drink around a similar category: bitter aperitivo, orange liqueur, sweet vermouth, or citrus.",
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
  return `Context noted: ${context}. Taste the drink after the swap and correct sugar or citrus in 0.125 oz steps.`;
}
