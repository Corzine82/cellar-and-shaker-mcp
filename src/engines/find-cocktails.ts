import {
  loadBarIngredients,
  loadCocktailIngredientLinks,
  loadCocktailRecipes,
} from "../data/catalog.js";
import { isCherryGarnish, isShelfCategory, resolveBarIngredient } from "./bar-match.js";
import { catalogForBarItem, effectivePourRatio, type PourRatio } from "./pour-ratio.js";
import { findBestMatch, normalizeQuery } from "../lib/fuzzy.js";
import type {
  BarIngredientRecord,
  BarItem,
  CocktailIngredientLink,
  CocktailRecipeRecord,
} from "../types.js";
import { defaultBarPath, readBar } from "./bar-store.js";

const SHELF_CATEGORIES = new Set(["spirit", "liqueur", "vermouth", "amaro"]);

const INGREDIENT_FAMILIES: string[][] = [
  ["cointreau", "dry-curacao", "grand-marnier", "blue-curacao"],
  ["white-rum", "aged-rum"],
  ["aged-rum", "dark-rum"],
  ["bourbon", "rye"],
  ["sweet-vermouth", "carpano-antica", "punt-e-mes"],
];

export interface FindCocktailBarItem {
  name: string;
  brand?: string;
  category?: string;
  ingredientId?: string;
  defaultPourOz?: number;
  pairedSpiritOz?: number;
}

export interface FindCocktailsInput {
  query?: string;
  baseSpirit?: string;
  ingredient?: string;
  maxMissing?: number;
  includeRecipe?: boolean;
  shoppingList?: boolean;
  barItems?: FindCocktailBarItem[];
}

export interface CocktailMatchIngredient {
  ingredientId: string;
  name: string;
  category: string;
  amountOz: number;
  role: string;
  shelf: boolean;
  /** Pour per cocktail (oz) when this pantry item is a commercial mixer with a known ratio. */
  defaultPourOz?: number;
  /** Spirit pour (oz) typically paired with that mixer pour. */
  pairedSpiritOz?: number;
  pourRatioSource?: "bottle" | "catalog";
}

/** A commercial mixer in the bar whose drink matches this cocktail (e.g. Old Fashioned mixer for an Old Fashioned). */
export interface BarMixerMatch {
  barItemName: string;
  brand?: string;
  ingredientId: string;
  name: string;
  defaultPourOz: number;
  pairedSpiritOz?: number;
  pourRatioSource: "bottle" | "catalog";
}

export interface CocktailMatch {
  id: string;
  name: string;
  family: string;
  baseSpirit: string;
  technique: string;
  method: string;
  style: string;
  glassware: string;
  garnish: string | null;
  ice: string | null;
  methodNotes: string | null;
  isClassic: boolean;
  ready: boolean;
  missingShelfCount: number;
  missingShelfBottles: Array<{ ingredientId: string; name: string; category: string }>;
  pantryItems: CocktailMatchIngredient[];
  inBarPantryItems: CocktailMatchIngredient[];
  missingPantryItems: CocktailMatchIngredient[];
  ingredients?: CocktailMatchIngredient[];
  /** Commercial mixers in the bar made for this drink, with their pour ratios. Only present when non-empty. */
  barMixers?: BarMixerMatch[];
}

export interface FindCocktailsResult {
  source: "bar.json" | "barItems";
  barPath?: string;
  catalogCount: number;
  cocktailCount: number;
  cocktails: CocktailMatch[];
  shoppingList?: Array<{
    ingredientId: string;
    ingredient: string;
    unlocksCount: number;
    unlocks: string[];
  }>;
}

export async function findCocktails(
  input: FindCocktailsInput = {},
  barPath?: string,
): Promise<FindCocktailsResult> {
  const ingredients = loadBarIngredients();
  const recipes = loadCocktailRecipes();
  const links = loadCocktailIngredientLinks();
  const linksByCocktail = groupLinks(links);
  const ingredientById = new Map(ingredients.map((item) => [item.id, item]));

  const usingOverride = Array.isArray(input.barItems);
  const resolvedBarPath = barPath ?? defaultBarPath();
  const stockItems: Array<BarItem | FindCocktailBarItem> = usingOverride
    ? input.barItems ?? []
    : (await readBar(resolvedBarPath)).items;
  const stock = expandStock(stockIngredientIds(stockItems, ingredients));
  const pourRatios = stockPourRatios(stockItems);
  const barMixers = stockCommercialMixers(stockItems);

  const includeRecipe = input.includeRecipe !== false;
  const matches = recipes
    .map((recipe) =>
      matchRecipe(
        recipe,
        linksByCocktail.get(recipe.id) ?? [],
        ingredientById,
        stock,
        includeRecipe,
        pourRatios,
        barMixers,
      ),
    )
    .filter((match) => matchesFilters(match, input, ingredientById, linksByCocktail))
    .sort(compareMatches);

  const result: FindCocktailsResult = {
    source: usingOverride ? "barItems" : "bar.json",
    catalogCount: recipes.length,
    cocktailCount: matches.length,
    cocktails: matches,
  };
  if (!usingOverride) result.barPath = resolvedBarPath;
  if (input.shoppingList) {
    result.shoppingList = buildShoppingList(matches);
  }
  return result;
}

function matchRecipe(
  recipe: CocktailRecipeRecord,
  links: CocktailIngredientLink[],
  ingredientById: Map<string, BarIngredientRecord>,
  stock: Set<string>,
  includeRecipe: boolean,
  pourRatios: Map<string, PourRatio> = new Map(),
  barMixers: BarMixerMatch[] = [],
): CocktailMatch {
  const resolved = links
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((link) => toMatchIngredient(link, ingredientById.get(link.ingredientId)));

  const shelf = resolved.filter((item) => item.shelf);
  const pantryItems = resolved.filter((item) => !item.shelf);
  const missingShelfBottles = shelf
    .filter((item) => !stock.has(item.ingredientId))
    .map((item) => ({
      ingredientId: item.ingredientId,
      name: item.name,
      category: item.category,
    }));
  const inBarPantryItems = pantryItems
    .filter((item) => stock.has(item.ingredientId))
    .map((item) => withPantryPour(item, pourRatios.get(item.ingredientId) ?? catalogPour(ingredientById.get(item.ingredientId))));
  const mixersForDrink = barMixers.filter((mixer) => mixerFitsRecipe(mixer.ingredientId, recipe));
  const missingPantryItems = pantryItems.filter((item) => !stock.has(item.ingredientId));

  const match: CocktailMatch = {
    id: recipe.id,
    name: recipe.name,
    family: recipe.family,
    baseSpirit: recipe.baseSpirit,
    technique: recipe.technique,
    method: recipe.technique,
    style: recipe.style,
    glassware: recipe.glassware,
    garnish: recipe.garnish,
    ice: recipe.ice,
    methodNotes: recipe.methodNotes,
    isClassic: recipe.isClassic,
    ready: missingShelfBottles.length === 0,
    missingShelfCount: missingShelfBottles.length,
    missingShelfBottles,
    pantryItems,
    inBarPantryItems,
    missingPantryItems,
  };
  if (includeRecipe) match.ingredients = resolved;
  if (mixersForDrink.length > 0) match.barMixers = mixersForDrink;
  return match;
}

function toMatchIngredient(
  link: CocktailIngredientLink,
  ingredient: BarIngredientRecord | undefined,
): CocktailMatchIngredient {
  const category = ingredient?.category ?? "other";
  return {
    ingredientId: link.ingredientId,
    name: ingredient?.name ?? link.ingredientId,
    category,
    amountOz: link.amountOz,
    role: link.role,
    shelf: SHELF_CATEGORIES.has(category),
  };
}

function matchesFilters(
  match: CocktailMatch,
  input: FindCocktailsInput,
  ingredientById: Map<string, BarIngredientRecord>,
  linksByCocktail: Map<string, CocktailIngredientLink[]>,
): boolean {
  if (input.maxMissing !== undefined && match.missingShelfCount > input.maxMissing) {
    return false;
  }
  if (input.query) {
    const needle = normalizeQuery(input.query);
    const haystack = normalizeQuery(
      [match.name, match.id, match.family, match.style, match.baseSpirit].join(" "),
    );
    if (!haystack.includes(needle)) return false;
  }
  if (input.baseSpirit) {
    const wanted = normalizeQuery(input.baseSpirit);
    const actual = normalizeQuery(match.baseSpirit);
    if (actual !== wanted && !actual.includes(wanted) && !wanted.includes(actual)) {
      if (!spiritFamilyMatch(wanted, actual)) return false;
    }
  }
  if (input.ingredient) {
    const hit = findBestMatch(input.ingredient, [...ingredientById.values()]);
    const links = linksByCocktail.get(match.id) ?? [];
    if (hit) {
      const family = expandStock(new Set([hit.item.id]));
      if (!links.some((link) => family.has(link.ingredientId) || link.ingredientId === hit.item.id)) {
        return false;
      }
    } else {
      const needle = normalizeQuery(input.ingredient);
      const names = links.map((link) => ingredientById.get(link.ingredientId)?.name ?? link.ingredientId);
      if (!names.some((name) => normalizeQuery(name).includes(needle))) return false;
    }
  }
  return true;
}

function spiritFamilyMatch(wanted: string, actual: string): boolean {
  const whiskey = new Set(["whiskey", "whisky", "bourbon", "rye"]);
  const rum = new Set(["rum", "white rum", "aged rum", "dark rum"]);
  if (whiskey.has(wanted) && whiskey.has(actual)) return true;
  if (rum.has(wanted) && rum.has(actual)) return true;
  return false;
}

function compareMatches(a: CocktailMatch, b: CocktailMatch): number {
  if (a.ready !== b.ready) return a.ready ? -1 : 1;
  if (a.missingShelfCount !== b.missingShelfCount) return a.missingShelfCount - b.missingShelfCount;
  if (a.isClassic !== b.isClassic) return a.isClassic ? -1 : 1;
  return a.name.localeCompare(b.name);
}

function buildShoppingList(matches: CocktailMatch[]) {
  const unlocks = new Map<string, { ingredientId: string; ingredient: string; unlocks: string[] }>();
  for (const match of matches) {
    if (match.missingShelfCount !== 1) continue;
    const missing = match.missingShelfBottles[0];
    if (!missing) continue;
    const current = unlocks.get(missing.ingredientId) ?? {
      ingredientId: missing.ingredientId,
      ingredient: missing.name,
      unlocks: [],
    };
    current.unlocks.push(match.name);
    unlocks.set(missing.ingredientId, current);
  }
  return [...unlocks.values()]
    .sort((a, b) => b.unlocks.length - a.unlocks.length || a.ingredient.localeCompare(b.ingredient))
    .map((entry) => ({
      ingredientId: entry.ingredientId,
      ingredient: entry.ingredient,
      unlocksCount: entry.unlocks.length,
      unlocks: entry.unlocks,
    }));
}

function groupLinks(links: CocktailIngredientLink[]): Map<string, CocktailIngredientLink[]> {
  const grouped = new Map<string, CocktailIngredientLink[]>();
  for (const link of links) {
    const current = grouped.get(link.cocktailId) ?? [];
    current.push(link);
    grouped.set(link.cocktailId, current);
  }
  return grouped;
}

function catalogPour(ingredient: BarIngredientRecord | undefined): PourRatio | undefined {
  if (!ingredient || !(typeof ingredient.defaultPourOz === "number" && ingredient.defaultPourOz > 0)) return undefined;
  const ratio: PourRatio = { defaultPourOz: ingredient.defaultPourOz, source: "catalog" };
  if (typeof ingredient.pairedSpiritOz === "number" && ingredient.pairedSpiritOz > 0) {
    ratio.pairedSpiritOz = ingredient.pairedSpiritOz;
  }
  return ratio;
}

function withPantryPour(item: CocktailMatchIngredient, ratio: PourRatio | undefined): CocktailMatchIngredient {
  if (!ratio || ratio.defaultPourOz === undefined) return item;
  const out: CocktailMatchIngredient = { ...item, defaultPourOz: ratio.defaultPourOz, pourRatioSource: ratio.source };
  if (ratio.pairedSpiritOz !== undefined) out.pairedSpiritOz = ratio.pairedSpiritOz;
  return out;
}

function isAvailable(item: BarItem | FindCocktailBarItem): boolean {
  return !("quantity" in item) || isBarItemAvailable(item);
}

/** Pour ratio per stocked catalog ingredient. A bottle's own ratio beats the catalog default. */
export function stockPourRatios(items: Array<BarItem | FindCocktailBarItem>): Map<string, PourRatio> {
  const ratios = new Map<string, PourRatio>();
  for (const item of items) {
    if (!isAvailable(item)) continue;
    const catalog = catalogForBarItem(item);
    if (!catalog) continue;
    const ratio = effectivePourRatio(item, catalog);
    if (!ratio) continue;
    const existing = ratios.get(catalog.id);
    if (!existing || (existing.source === "catalog" && ratio.source === "bottle")) {
      ratios.set(catalog.id, ratio);
    }
  }
  return ratios;
}

/** Commercial mixers (catalog entries with a default pour) currently in the bar. */
export function stockCommercialMixers(items: Array<BarItem | FindCocktailBarItem>): BarMixerMatch[] {
  const mixers: BarMixerMatch[] = [];
  for (const item of items) {
    if (!isAvailable(item)) continue;
    const catalog = catalogForBarItem(item);
    if (!catalog || catalog.category !== "mixer") continue;
    const ratio = effectivePourRatio(item, catalog);
    if (!ratio || ratio.defaultPourOz === undefined) continue;
    const mixer: BarMixerMatch = {
      barItemName: item.name,
      ingredientId: catalog.id,
      name: catalog.name,
      defaultPourOz: ratio.defaultPourOz,
      pourRatioSource: ratio.source,
    };
    if (item.brand) mixer.brand = item.brand;
    if (ratio.pairedSpiritOz !== undefined) mixer.pairedSpiritOz = ratio.pairedSpiritOz;
    if (!mixers.some((entry) => entry.ingredientId === mixer.ingredientId && entry.barItemName === mixer.barItemName)) {
      mixers.push(mixer);
    }
  }
  return mixers;
}

/** "old-fashioned-mixer" -> "old fashioned"; "bloody-mary-mix" -> "bloody mary". */
function mixerDrinkKey(ingredientId: string): string {
  return normalizeQuery(ingredientId.replace(/-(mixer|mix)$/, ""));
}

function mixerFitsRecipe(ingredientId: string, recipe: CocktailRecipeRecord): boolean {
  const key = mixerDrinkKey(ingredientId);
  if (!key) return false;
  const haystack = ` ${normalizeQuery([recipe.id, recipe.name, recipe.family].join(" "))} `;
  return haystack.includes(` ${key} `);
}

export function stockIngredientIds(
  items: Array<BarItem | FindCocktailBarItem>,
  ingredients = loadBarIngredients(),
): Set<string> {
  const ids = new Set<string>();
  for (const item of items) {
    if ("quantity" in item && !isBarItemAvailable(item)) continue;
    const cherry = isCherryGarnish(item.name);
    const nonShelf = item.category !== undefined && !isShelfCategory(item.category);
    const blocked = (id: string) => {
      if (cherry && id === "maraschino") return true;
      if (!nonShelf) return false;
      const record = ingredients.find((entry) => entry.id === id);
      return record !== undefined && isShelfCategory(record.category);
    };
    if ("ingredientId" in item && item.ingredientId && !blocked(item.ingredientId)) {
      ids.add(item.ingredientId);
    }
    const byName = resolveBarIngredient(item.name, undefined, item.category);
    if (byName && !blocked(byName.id)) ids.add(byName.id);
    // Brand is a fallback signal only; a cherry garnish never inherits its brand's bottle
    // ("Luxardo" would otherwise count as maraschino liqueur).
    if (item.brand && !cherry) {
      const byBrand = resolveBarIngredient(item.brand, undefined, item.category);
      if (byBrand && !blocked(byBrand.id)) ids.add(byBrand.id);
    }
    for (const query of [item.name].filter((value): value is string => Boolean(value))) {
      const citrus = citrusAlias(query);
      if (citrus) ids.add(citrus);
    }
  }
  return ids;
}

export function expandStock(stock: Set<string>): Set<string> {
  const expanded = new Set(stock);
  for (const family of INGREDIENT_FAMILIES) {
    if (family.some((id) => stock.has(id))) {
      for (const id of family) expanded.add(id);
    }
  }
  return expanded;
}

export function isBarItemAvailable(item: BarItem): boolean {
  if ((item.sealedCount ?? 0) > 0) return true;
  if (item.openFill) return true;
  if (item.sealedCount === undefined && item.openFill === undefined && item.quantity > 0) return true;
  return false;
}

function citrusAlias(query: string): string | undefined {
  const needle = normalizeQuery(query);
  if (needle.includes("lemon")) return "lemon-juice";
  if (needle.includes("lime")) return "lime-juice";
  if (needle.includes("orange") && !needle.includes("liqueur") && !needle.includes("bitters")) {
    return "orange-juice";
  }
  if (needle.includes("grapefruit") && !needle.includes("soda")) return "grapefruit-juice";
  return undefined;
}


