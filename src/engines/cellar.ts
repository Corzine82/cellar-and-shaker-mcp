import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { randomUUID } from "node:crypto";
import { lookupVarietal } from "./varietal.js";
import { pairDish, scoreBottleAgainstDish } from "./pairing.js";
import { assessDrinkingWindow, isDrinkingNow } from "../lib/drinking-window.js";
import {
  DEFAULT_TIER,
  normalizeTier,
  tierLabel,
  type QualityTier,
} from "../lib/tiers.js";
import type { CellarBottle, CellarFile, DishInput, DrinkingStatus } from "../types.js";

export type CellarAction = "add" | "remove" | "list" | "recommend_for_dish" | "drinking_now";

export interface ManageCellarInput {
  action: CellarAction;
  bottle?: {
    producer: string;
    wine: string;
    region?: string;
    vintage?: number;
    quantity?: number;
    notes?: string;
    qualityTier?: QualityTier | string;
  };
  bottleId?: string;
  quantity?: number;
  dish?: DishInput;
  currentYear?: number;
}

export interface CellarBottleView extends CellarBottle {
  drinkingStatus?: DrinkingStatus;
  drinkingSummary?: string;
  matchedVarietal?: string;
  qualityTierLabel?: string;
}

export function defaultCellarPath(): string {
  return process.env.CELLAR_PATH ?? join(homedir(), ".cellar-and-shaker-mcp", "cellar.json");
}

export async function manageCellar(
  input: ManageCellarInput,
  cellarPath = defaultCellarPath(),
): Promise<unknown> {
  switch (input.action) {
    case "add":
      return addBottle(input, cellarPath);
    case "remove":
      return removeBottle(input, cellarPath);
    case "list":
      return listBottles(cellarPath, input.currentYear);
    case "recommend_for_dish":
      return recommendForDish(input, cellarPath);
    case "drinking_now":
      return drinkingNow(cellarPath, input.currentYear);
  }
}

async function addBottle(input: ManageCellarInput, cellarPath: string): Promise<unknown> {
  if (!input.bottle) {
    throw new Error("add requires a bottle with producer and wine.");
  }
  const cellar = await readCellar(cellarPath);
  const bottle: CellarBottle = {
    id: randomUUID(),
    producer: input.bottle.producer,
    wine: input.bottle.wine,
    quantity: input.bottle.quantity ?? 1,
    addedAt: new Date().toISOString(),
  };
  if (input.bottle.region) bottle.region = input.bottle.region;
  if (input.bottle.vintage !== undefined) bottle.vintage = input.bottle.vintage;
  if (input.bottle.notes) bottle.notes = input.bottle.notes;
  const qualityTier = normalizeTier(input.bottle.qualityTier);
  if (qualityTier) bottle.qualityTier = qualityTier;

  cellar.bottles.push(bottle);
  await writeCellar(cellarPath, cellar);
  return {
    action: "add",
    bottle: decorateBottle(bottle, input.currentYear),
    inventoryCount: cellar.bottles.length,
    cellarPath,
  };
}

async function removeBottle(input: ManageCellarInput, cellarPath: string): Promise<unknown> {
  if (!input.bottleId) {
    throw new Error("remove requires bottleId.");
  }
  const cellar = await readCellar(cellarPath);
  const index = cellar.bottles.findIndex((bottle) => bottle.id === input.bottleId);
  if (index < 0) {
    throw new Error(`No bottle with id ${input.bottleId} is in the cellar.`);
  }

  const bottle = cellar.bottles[index];
  if (!bottle) {
    throw new Error(`No bottle with id ${input.bottleId} is in the cellar.`);
  }

  const consume = input.quantity ?? bottle.quantity;
  if (consume <= 0) {
    throw new Error("quantity to remove must be greater than 0.");
  }

  let remaining = bottle.quantity - consume;
  if (remaining <= 0) {
    cellar.bottles.splice(index, 1);
    remaining = 0;
  } else {
    bottle.quantity = remaining;
  }

  await writeCellar(cellarPath, cellar);
  return {
    action: "remove",
    bottleId: input.bottleId,
    consumed: consume,
    remaining,
    inventoryCount: cellar.bottles.length,
    cellarPath,
  };
}

async function listBottles(cellarPath: string, currentYear?: number): Promise<unknown> {
  const cellar = await readCellar(cellarPath);
  const bottles = cellar.bottles.map((bottle) => decorateBottle(bottle, currentYear));
  return {
    action: "list",
    cellarPath,
    bottleCount: bottles.length,
    totalQuantity: bottles.reduce((sum, bottle) => sum + bottle.quantity, 0),
    bottles,
  };
}

async function drinkingNow(cellarPath: string, currentYear?: number): Promise<unknown> {
  const cellar = await readCellar(cellarPath);
  const bottles = cellar.bottles
    .map((bottle) => decorateBottle(bottle, currentYear))
    .filter((bottle) => bottle.drinkingStatus !== undefined && isDrinkingNow(bottle.drinkingStatus));

  return {
    action: "drinking_now",
    cellarPath,
    bottles,
  };
}

async function recommendForDish(input: ManageCellarInput, cellarPath: string): Promise<unknown> {
  if (!input.dish) {
    throw new Error("recommend_for_dish requires dish attributes.");
  }
  const dish = input.dish;
  const cellar = await readCellar(cellarPath);
  const dishPairing = pairDish(dish, 3);

  const ranked = cellar.bottles
    .map((bottle) => {
      const varietal = lookupVarietal(bottle.wine);
      const styleId = varietal?.pairingStyleId;
      const scored = styleId ? scoreBottleAgainstDish(dish, styleId) : undefined;
      return {
        bottle: decorateBottle(bottle, input.currentYear),
        matchedVarietal: varietal?.name ?? null,
        pairingStyle: scored?.style.name ?? null,
        fitScore: scored?.fitScore ?? 0,
        whyItWorks: scored?.whyItWorks ?? "Could not map this bottle to a curated wine style.",
        clashWarnings: scored?.clashWarnings ?? [],
      };
    })
    .sort((a, b) => b.fitScore - a.fitScore || a.bottle.producer.localeCompare(b.bottle.producer));

  return {
    action: "recommend_for_dish",
    cellarPath,
    dish,
    styleSuggestions: dishPairing.matches,
    cellarMatches: ranked,
  };
}

function decorateBottle(bottle: CellarBottle, currentYear?: number): CellarBottleView {
  const qualityTier = normalizeTier(bottle.qualityTier) ?? (bottle.qualityTier ? DEFAULT_TIER : undefined);
  const view: CellarBottleView = { ...bottle };
  if (qualityTier) {
    view.qualityTier = qualityTier;
    view.qualityTierLabel = tierLabel(qualityTier);
  }
  const varietal = lookupVarietal(bottle.wine);
  if (varietal) {
    view.matchedVarietal = varietal.name;
  }
  if (bottle.vintage !== undefined && varietal) {
    const assessment = assessDrinkingWindow(
      bottle.vintage,
      varietal.drinkingWindowYears[qualityTier ?? DEFAULT_TIER],
      qualityTier ?? DEFAULT_TIER,
      currentYear,
    );
    view.drinkingStatus = assessment.status;
    view.drinkingSummary = assessment.summary;
  }
  return view;
}

export async function readCellar(cellarPath: string): Promise<CellarFile> {
  try {
    const raw = await readFile(cellarPath, "utf8");
    const parsed = JSON.parse(raw) as Partial<CellarFile>;
    if (!parsed || !Array.isArray(parsed.bottles)) {
      return { version: 1, bottles: [] };
    }
    return { version: 1, bottles: parsed.bottles.map(normalizeBottleRecord) };
  } catch (error) {
    if (isNotFound(error)) {
      return { version: 1, bottles: [] };
    }
    throw error;
  }
}

export async function writeCellar(cellarPath: string, cellar: CellarFile): Promise<void> {
  await mkdir(dirname(cellarPath), { recursive: true });
  const tempPath = `${cellarPath}.${process.pid}.${Date.now()}.tmp`;
  const payload = `${JSON.stringify(cellar, null, 2)}\n`;
  await writeFile(tempPath, payload, "utf8");
  await rename(tempPath, cellarPath);
}

function normalizeBottleRecord(bottle: CellarBottle): CellarBottle {
  const qualityTier = normalizeTier(bottle.qualityTier);
  if (!qualityTier || qualityTier === bottle.qualityTier) return bottle;
  return { ...bottle, qualityTier };
}

function isNotFound(error: unknown): boolean {
  return Boolean(
    error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code?: string }).code === "ENOENT",
  );
}
