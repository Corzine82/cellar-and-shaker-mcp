import { loadBarIngredients } from "../data/catalog.js";
import type { BarIngredientRecord, BarItem, BarItemCategory, BarItemView, PourRatioSource } from "../types.js";
import { resolveBarIngredient } from "./bar-match.js";

/** US fluid ounce in milliliters, as used for label-based pour estimates. */
const ML_PER_FL_OZ = 29.5735;

export interface PourRatio {
  defaultPourOz?: number;
  pairedSpiritOz?: number;
  source: PourRatioSource;
}

function positive(value: number | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/**
 * Estimate the pour per cocktail from the label: bottle size divided by the number of
 * cocktails it makes, rounded to 0.01 oz (375 mL / 25 -> 0.51 oz).
 */
export function pourFromServings(bottleSizeMl: number | undefined, servingsPerBottle: number | undefined): number | undefined {
  if (!positive(bottleSizeMl) || !positive(servingsPerBottle)) return undefined;
  return Math.round((bottleSizeMl / ML_PER_FL_OZ / servingsPerBottle) * 100) / 100;
}

export interface PourRatioItem {
  name: string;
  brand?: string;
  category?: string;
  ingredientId?: string;
  defaultPourOz?: number;
  pairedSpiritOz?: number;
}

/** Catalog ingredient a stored bar item corresponds to, if any. */
export function catalogForBarItem(item: PourRatioItem): BarIngredientRecord | undefined {
  const ingredients = loadBarIngredients();
  if (item.ingredientId) {
    const stored = ingredients.find((entry) => entry.id === item.ingredientId);
    if (stored) return stored;
  }
  return resolveBarIngredient(item.name, item.brand, item.category as BarItemCategory | undefined);
}

/**
 * Effective pour ratio for a bar item: the bottle's own values win; otherwise the matched
 * catalog ingredient's. Returns undefined when neither has a default pour.
 */
export function effectivePourRatio(
  item: PourRatioItem,
  catalog: BarIngredientRecord | undefined = catalogForBarItem(item),
): PourRatio | undefined {
  if (positive(item.defaultPourOz)) {
    const ratio: PourRatio = { defaultPourOz: item.defaultPourOz, source: "bottle" };
    const paired = positive(item.pairedSpiritOz) ? item.pairedSpiritOz : catalog?.pairedSpiritOz;
    if (positive(paired)) ratio.pairedSpiritOz = paired;
    return ratio;
  }
  if (catalog && positive(catalog.defaultPourOz)) {
    const ratio: PourRatio = { defaultPourOz: catalog.defaultPourOz, source: "catalog" };
    const paired = positive(item.pairedSpiritOz) ? item.pairedSpiritOz : catalog.pairedSpiritOz;
    if (positive(paired)) ratio.pairedSpiritOz = paired;
    return ratio;
  }
  return undefined;
}

/** Copy of a bar item with effectiveDefaultPourOz / effectivePairedSpiritOz / pourRatioSource when known. */
export function withPourRatio(item: BarItem): BarItemView {
  const ratio = effectivePourRatio(item);
  if (!ratio) return { ...item };
  const view: BarItemView = { ...item };
  if (ratio.defaultPourOz !== undefined) view.effectiveDefaultPourOz = ratio.defaultPourOz;
  if (ratio.pairedSpiritOz !== undefined) view.effectivePairedSpiritOz = ratio.pairedSpiritOz;
  view.pourRatioSource = ratio.source;
  return view;
}
