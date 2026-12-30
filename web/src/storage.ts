import { lookupVarietal } from "../../src/engines/varietal.js";
import { assessDrinkingWindow, isDrinkingNow } from "../../src/lib/drinking-window.js";
import { DEFAULT_TIER, normalizeTier, tierLabel, type QualityTier } from "../../src/lib/tiers.js";
import type { CellarBottle, DrinkingStatus } from "../../src/types.js";

const BAR_KEY = "cellar-and-shaker.bar";
const CELLAR_KEY = "cellar-and-shaker.cellar";

export interface CellarBottleView extends CellarBottle {
  drinkingStatus?: DrinkingStatus;
  drinkingSummary?: string;
  matchedVarietal?: string;
  qualityTierLabel?: string;
  drinkingNow?: boolean;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function loadBarIds(): string[] {
  const parsed = readJson<{ ingredientIds?: unknown }>(BAR_KEY, {});
  if (!Array.isArray(parsed.ingredientIds)) return [];
  return parsed.ingredientIds.filter((id): id is string => typeof id === "string");
}

export function saveBarIds(ids: string[]): void {
  const unique = [...new Set(ids)];
  localStorage.setItem(BAR_KEY, JSON.stringify({ version: 1, ingredientIds: unique }));
}

export function toggleBarId(id: string): string[] {
  const current = new Set(loadBarIds());
  if (current.has(id)) current.delete(id);
  else current.add(id);
  const next = [...current];
  saveBarIds(next);
  return next;
}

export function loadCellar(): CellarBottle[] {
  const parsed = readJson<{ bottles?: unknown }>(CELLAR_KEY, {});
  if (!Array.isArray(parsed.bottles)) return [];
  return parsed.bottles.filter(isBottle);
}

export function saveCellar(bottles: CellarBottle[]): void {
  localStorage.setItem(CELLAR_KEY, JSON.stringify({ version: 1, bottles }));
}

export function addCellarBottle(input: {
  producer: string;
  wine: string;
  region?: string;
  vintage?: number;
  quantity?: number;
  notes?: string;
  qualityTier?: string;
}): CellarBottle {
  const bottle: CellarBottle = {
    id: crypto.randomUUID(),
    producer: input.producer.trim(),
    wine: input.wine.trim(),
    quantity: input.quantity && input.quantity > 0 ? input.quantity : 1,
    addedAt: new Date().toISOString(),
  };
  if (input.region?.trim()) bottle.region = input.region.trim();
  if (input.vintage !== undefined) bottle.vintage = input.vintage;
  if (input.notes?.trim()) bottle.notes = input.notes.trim();
  const tier = normalizeTier(input.qualityTier);
  if (tier) bottle.qualityTier = tier;
  const bottles = loadCellar();
  bottles.push(bottle);
  saveCellar(bottles);
  return bottle;
}

export function removeCellarBottle(id: string): void {
  saveCellar(loadCellar().filter((bottle) => bottle.id !== id));
}

export function decorateBottle(bottle: CellarBottle, currentYear = new Date().getFullYear()): CellarBottleView {
  const qualityTier = normalizeTier(bottle.qualityTier) ?? (bottle.qualityTier ? DEFAULT_TIER : undefined);
  const view: CellarBottleView = { ...bottle };
  if (qualityTier) {
    view.qualityTier = qualityTier;
    view.qualityTierLabel = tierLabel(qualityTier);
  }
  const varietal = lookupVarietal(bottle.wine);
  if (varietal) view.matchedVarietal = varietal.name;
  if (bottle.vintage !== undefined && varietal) {
    const assessment = assessDrinkingWindow(
      bottle.vintage,
      varietal.drinkingWindowYears[qualityTier ?? DEFAULT_TIER],
      qualityTier ?? DEFAULT_TIER,
      currentYear,
    );
    view.drinkingStatus = assessment.status;
    view.drinkingSummary = assessment.summary;
    view.drinkingNow = isDrinkingNow(assessment.status);
  }
  return view;
}

export function cellarViews(): CellarBottleView[] {
  return loadCellar().map((bottle) => decorateBottle(bottle));
}

function isBottle(value: unknown): value is CellarBottle {
  if (!value || typeof value !== "object") return false;
  const bottle = value as Partial<CellarBottle>;
  return typeof bottle.id === "string" && typeof bottle.producer === "string" && typeof bottle.wine === "string";
}

export type { QualityTier };
