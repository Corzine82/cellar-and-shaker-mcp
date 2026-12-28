import { loadBarIngredients } from "../data/catalog.js";
import { findBestMatch, normalizeQuery, rankClosest } from "../lib/fuzzy.js";
import type { BarIngredientRecord } from "../types.js";

/** Bottled spirits and modifiers that "what can I make" treats as shelf bottles. */
const SHELF_CATEGORIES = new Set(["spirit", "liqueur", "vermouth", "amaro"]);

export function isShelfCategory(category: string | undefined): boolean {
  return category !== undefined && SHELF_CATEGORIES.has(category);
}

/** Cherry garnishes (Luxardo cherries, cocktail cherries, maraschino cherries) are not maraschino liqueur. */
export function isCherryGarnish(name: string): boolean {
  const tokens = normalizeQuery(name).split(" ");
  if (!tokens.includes("cherry") && !tokens.includes("cherries")) return false;
  // "cherry liqueur" / "cherry heering" style names are bottles, not garnishes.
  return !tokens.includes("liqueur") && !tokens.includes("heering") && !tokens.includes("brandy");
}

function acceptable(
  hit: BarIngredientRecord,
  name: string,
  category: string | undefined,
): boolean {
  if (isCherryGarnish(name) && hit.id === "maraschino") return false;
  // An explicit non-shelf category (other, garnish, mixer, syrup, juice, bitters, ...) must not
  // resolve to a shelf bottle through a loose name or brand match.
  if (category !== undefined && !isShelfCategory(category) && isShelfCategory(hit.category)) {
    return false;
  }
  return true;
}

/**
 * Resolve a bar item to a catalog ingredient.
 * Returns the ingredient, or undefined when nothing acceptable matches.
 */
export function resolveBarIngredient(
  name: string,
  brand?: string,
  category?: string,
): BarIngredientRecord | undefined {
  const ingredients = loadBarIngredients();
  const nameHit = findBestMatch(name, ingredients);
  if (nameHit && acceptable(nameHit.item, name, category)) return nameHit.item;

  // A cherry garnish name is decisive: never fall back to the brand ("Luxardo" -> maraschino liqueur).
  if (brand && !isCherryGarnish(name)) {
    const brandHit = findBestMatch(brand, ingredients);
    if (brandHit && acceptable(brandHit.item, name, category)) return brandHit.item;
  }
  return undefined;
}

/**
 * True when an unmatched item may still be stored: cherry garnishes, or items the caller
 * explicitly filed under a non-shelf category.
 */
export function canStoreUnmatched(name: string, category?: string): boolean {
  if (isCherryGarnish(name)) return true;
  return category !== undefined && !isShelfCategory(category);
}

export function barIngredientSuggestions(name: string, limit = 8): string[] {
  return rankClosest(name, loadBarIngredients(), limit).map((entry) => entry.item.name);
}
