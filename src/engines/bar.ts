import { randomUUID } from "node:crypto";
import {
  barIngredientSuggestions,
  canStoreUnmatched,
  isCherryGarnish,
  resolveBarIngredient,
} from "./bar-match.js";
import { defaultBarPath, readBar, writeBar } from "./bar-store.js";
import { findCocktails, isBarItemAvailable } from "./find-cocktails.js";
import { pourFromServings, withPourRatio } from "./pour-ratio.js";
import { swapBarIngredient } from "./swap.js";
import type { BarItem, BarItemCategory, BarOpenFill } from "../types.js";

export { defaultBarPath, readBar, writeBar } from "./bar-store.js";

export type BarAction = "add" | "update" | "remove" | "list" | "low_stock" | "what_can_i_make";

export interface ManageBarItemInput {
  name?: string;
  category?: BarItemCategory;
  brand?: string;
  abv?: number;
  proof?: number;
  quantity?: number;
  sealedCount?: number;
  openFill?: BarOpenFill;
  bottleSizeMl?: number;
  /** Pour per cocktail in US fl oz. Overrides the label-based estimate and the catalog default. */
  defaultPourOz?: number;
  /** Typical spirit pour paired with this mixer, in US fl oz. */
  pairedSpiritOz?: number;
  /** Cocktails the bottle makes (label). With bottleSizeMl, estimates defaultPourOz when it is omitted. */
  servingsPerBottle?: number;
  notes?: string;
}

export interface ManageBarInput {
  action: BarAction;
  item?: ManageBarItemInput;
  itemId?: string;
  quantity?: number;
  category?: BarItemCategory;
}

export class BarLookupError extends Error {
  readonly suggestions: string[];

  constructor(name: string, suggestions: string[]) {
    super(`No bar ingredient matched "${name}".`);
    this.name = "BarLookupError";
    this.suggestions = suggestions;
  }
}

export async function manageBar(input: ManageBarInput, barPath = defaultBarPath()): Promise<unknown> {
  switch (input.action) {
    case "add":
      return addItem(input, barPath);
    case "update":
      return updateItem(input, barPath);
    case "remove":
      return removeItem(input, barPath);
    case "list":
      return listItems(barPath, input.category);
    case "low_stock":
      return lowStock(barPath);
    case "what_can_i_make":
      return whatCanIMake(barPath);
  }
}

async function addItem(input: ManageBarInput, barPath: string): Promise<unknown> {
  if (!input.item?.name) {
    throw new Error("add requires an item with name.");
  }
  const name = input.item.name;
  const matched = resolveBarIngredient(name, input.item.brand, input.item.category);
  if (!matched && !canStoreUnmatched(name, input.item.category)) {
    throw new BarLookupError(name, barIngredientSuggestions(name));
  }
  const bar = await readBar(barPath);
  const item = buildItem({
    ...input.item,
    name,
    category:
      input.item.category ??
      (matched ? categoryFromIngredient(matched.category) : isCherryGarnish(name) ? "garnish" : "other"),
  }, matched?.id);
  bar.items.push(item);
  await writeBar(barPath, bar);
  return {
    action: "add",
    item: withPourRatio(item),
    matchedIngredient: matched
      ? { id: matched.id, name: matched.name, category: matched.category }
      : null,
    inventoryCount: bar.items.length,
    barPath,
  };
}

async function updateItem(input: ManageBarInput, barPath: string): Promise<unknown> {
  if (!input.itemId) {
    throw new Error("update requires itemId.");
  }
  if (!input.item) {
    throw new Error("update requires item fields to change.");
  }
  const bar = await readBar(barPath);
  const item = bar.items.find((entry) => entry.id === input.itemId);
  if (!item) {
    throw new Error(`No item with id ${input.itemId} is in the bar.`);
  }

  if (input.item.name) {
    const name = input.item.name;
    const category = input.item.category ?? item.category;
    const matched = resolveBarIngredient(name, input.item.brand ?? item.brand, category);
    if (!matched && !canStoreUnmatched(name, category)) {
      throw new BarLookupError(name, barIngredientSuggestions(name));
    }
    item.name = name;
    if (matched) item.ingredientId = matched.id;
    else delete item.ingredientId;
    if (!input.item.category && matched) item.category = categoryFromIngredient(matched.category);
  }
  if (input.item.category) item.category = input.item.category;
  if (input.item.brand !== undefined) item.brand = input.item.brand;
  if (input.item.abv !== undefined) item.abv = input.item.abv;
  if (input.item.proof !== undefined) {
    item.proof = input.item.proof;
    if (input.item.abv === undefined) item.abv = input.item.proof / 2;
  }
  if (input.item.bottleSizeMl !== undefined) item.bottleSizeMl = input.item.bottleSizeMl;
  if (input.item.servingsPerBottle !== undefined) item.servingsPerBottle = input.item.servingsPerBottle;
  if (input.item.pairedSpiritOz !== undefined) item.pairedSpiritOz = input.item.pairedSpiritOz;
  if (input.item.defaultPourOz !== undefined) {
    item.defaultPourOz = input.item.defaultPourOz;
  } else if (input.item.bottleSizeMl !== undefined || input.item.servingsPerBottle !== undefined) {
    // Re-estimate from the label when size or servings change and no explicit pour is given.
    const estimated = pourFromServings(item.bottleSizeMl, item.servingsPerBottle);
    if (estimated !== undefined) item.defaultPourOz = estimated;
  }
  if (input.item.notes !== undefined) item.notes = input.item.notes;
  if (input.item.sealedCount !== undefined) item.sealedCount = input.item.sealedCount;
  if (input.item.openFill !== undefined) item.openFill = input.item.openFill;
  if (input.item.quantity !== undefined) item.quantity = input.item.quantity;
  item.quantity = quantityFromStock(item);

  await writeBar(barPath, bar);
  return {
    action: "update",
    item: withPourRatio(item),
    inventoryCount: bar.items.length,
    barPath,
  };
}

async function removeItem(input: ManageBarInput, barPath: string): Promise<unknown> {
  if (!input.itemId) {
    throw new Error("remove requires itemId.");
  }
  const bar = await readBar(barPath);
  const index = bar.items.findIndex((item) => item.id === input.itemId);
  if (index < 0) {
    throw new Error(`No item with id ${input.itemId} is in the bar.`);
  }
  const item = bar.items[index];
  if (!item) {
    throw new Error(`No item with id ${input.itemId} is in the bar.`);
  }

  const consume = input.quantity ?? Math.max(item.quantity, 1);
  if (consume <= 0) {
    throw new Error("quantity to remove must be greater than 0.");
  }

  let remaining = item.quantity - consume;
  if (remaining <= 0) {
    bar.items.splice(index, 1);
    remaining = 0;
  } else {
    item.quantity = remaining;
    if (item.sealedCount !== undefined) {
      item.sealedCount = Math.max(0, item.sealedCount - consume);
    }
  }

  await writeBar(barPath, bar);
  return {
    action: "remove",
    itemId: input.itemId,
    consumed: consume,
    remaining,
    inventoryCount: bar.items.length,
    barPath,
  };
}

async function listItems(barPath: string, category?: BarItemCategory): Promise<unknown> {
  const bar = await readBar(barPath);
  const items = category ? bar.items.filter((item) => item.category === category) : bar.items;
  return {
    action: "list",
    barPath,
    itemCount: items.length,
    totalQuantity: items.reduce((sum, item) => sum + item.quantity, 0),
    items: items.map(withPourRatio),
  };
}

async function lowStock(barPath: string): Promise<unknown> {
  const bar = await readBar(barPath);
  const items = bar.items.filter(isLowStock);
  return {
    action: "low_stock",
    barPath,
    itemCount: items.length,
    items: items.map(withPourRatio),
  };
}

async function whatCanIMake(barPath: string): Promise<unknown> {
  const found = await findCocktails({ maxMissing: 1, includeRecipe: true, shoppingList: true }, barPath);
  const readyToMake = found.cocktails.filter((cocktail) => cocktail.ready);
  const oneBottleAway = found.cocktails
    .filter((cocktail) => cocktail.missingShelfCount === 1)
    .map((cocktail) => {
      const missingIngredient = cocktail.missingShelfBottles[0]?.name ?? "";
      const swap = swapBarIngredient({
        ingredient: missingIngredient,
        cocktailContext: cocktail.name,
      });
      return {
        ...cocktail,
        missingIngredient,
        substitutions: swap.matchedIngredient ? swap.substitutions : [],
      };
    });

  const shoppingSuggestions = (found.shoppingList ?? []).slice(0, 8);

  return {
    action: "what_can_i_make",
    barPath,
    catalogCount: found.catalogCount,
    readyToMake,
    oneBottleAway,
    shoppingSuggestions,
  };
}

function categoryFromIngredient(category: string): BarItemCategory {
  if (category === "juice") return "juice";
  if (
    category === "spirit" ||
    category === "liqueur" ||
    category === "vermouth" ||
    category === "amaro" ||
    category === "bitters" ||
    category === "syrup" ||
    category === "mixer" ||
    category === "wine" ||
    category === "other"
  ) {
    return category;
  }
  return "other";
}

function buildItem(input: ManageBarItemInput & { name: string; category: BarItemCategory }, ingredientId: string | undefined): BarItem {
  const item: BarItem = {
    id: randomUUID(),
    name: input.name,
    category: input.category,
    quantity: 1,
    addedAt: new Date().toISOString(),
  };
  if (ingredientId) item.ingredientId = ingredientId;
  if (input.brand) item.brand = input.brand;
  if (input.proof !== undefined) {
    item.proof = input.proof;
    item.abv = input.abv ?? input.proof / 2;
  } else if (input.abv !== undefined) {
    item.abv = input.abv;
  }
  if (input.bottleSizeMl !== undefined) item.bottleSizeMl = input.bottleSizeMl;
  if (input.servingsPerBottle !== undefined) item.servingsPerBottle = input.servingsPerBottle;
  if (input.pairedSpiritOz !== undefined) item.pairedSpiritOz = input.pairedSpiritOz;
  if (input.defaultPourOz !== undefined) {
    item.defaultPourOz = input.defaultPourOz;
  } else {
    const estimated = pourFromServings(input.bottleSizeMl, input.servingsPerBottle);
    if (estimated !== undefined) item.defaultPourOz = estimated;
  }
  if (input.notes) item.notes = input.notes;
  if (input.sealedCount !== undefined) item.sealedCount = input.sealedCount;
  if (input.openFill) item.openFill = input.openFill;
  if (input.quantity !== undefined) item.quantity = input.quantity;
  if (item.sealedCount === undefined && item.openFill === undefined && input.quantity === undefined) {
    item.sealedCount = 1;
  }
  item.quantity = quantityFromStock(item);
  return item;
}

function quantityFromStock(item: BarItem): number {
  if (item.sealedCount !== undefined || item.openFill !== undefined) {
    return (item.sealedCount ?? 0) + (item.openFill ? 1 : 0);
  }
  return item.quantity;
}

function isLowStock(item: BarItem): boolean {
  const sealed = item.sealedCount ?? (item.openFill ? 0 : item.quantity);
  if (sealed > 0) return false;
  if (item.openFill === "1/4" || item.openFill === "Low") return true;
  if (!item.openFill && !isBarItemAvailable({ ...item, sealedCount: sealed })) return true;
  if (!item.openFill && (item.quantity ?? 0) <= 0) return true;
  return false;
}
