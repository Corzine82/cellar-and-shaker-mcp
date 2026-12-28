import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { VARIETALS } from "./varietals.js";
import type {
  AvaProminence,
  AvaRecord,
  AvaVarietalLink,
  BarIngredientRecord,
  CocktailIngredientLink,
  CocktailRecipeRecord,
  IngredientChemistry,
  QualityTier,
  WineryRecord,
  WineryWineRecord,
} from "../types.js";

interface AvaJson {
  ava_id: string;
  ttb_id: string;
  name: string;
  aka: string[];
  state: string | null;
  states: string[];
  multi_state: boolean;
  counties: string[];
  counties_by_state: Record<string, string[]>;
  established: string | null;
  established_year: number | null;
  effective_date: string | null;
  cfr_section: string;
  within: string[];
  contains: string[];
  partial_overlap_within: string[];
  partial_overlap_contains: string[];
  area_sq_mi: number | null;
  petitioner: string | null;
  notes: string | null;
  curated: boolean;
  parent_ava: string | null;
  macro_region: string | null;
  climate: string | null;
  elevation_note: string | null;
  soils: string | null;
  summary: string | null;
  signature_styles: string | null;
}

interface AvaVarietalJson {
  ava_id: string;
  varietal_id: string;
  varietal_name: string;
  prominence: AvaProminence;
  notes: string;
}

interface WineryJson {
  id: string;
  name: string;
  legal_name: string | null;
  city: string | null;
  state: string;
  zip: string | null;
  county: string | null;
  ava_id: string | null;
  permit_number: string | null;
  is_featured: number | boolean;
  summary: string | null;
}

interface WineryWineJson {
  id: string;
  winery_id: string;
  name: string;
  varietal_id: string;
  varietal_name: string;
  varietal_label: string;
  color: string;
  quality_tier: QualityTier;
  ava_id: string | null;
  notes: string;
}

export interface NamedAva extends AvaRecord {
  aliases: string[];
}

const VARIETAL_IDS = new Set(VARIETALS.map((entry) => entry.id));

const AVA_ALIASES: Record<string, string[]> = {
  "napa-valley": ["napa", "napa valley ava"],
  "russian-river-valley": ["russian river", "rrv"],
  "sta-rita-hills": ["sta rita hills", "santa rita hills", "srh", "sta. rita hills"],
  "willamette-valley": ["willamette"],
  "walla-walla-valley": ["walla walla"],
  "paso-robles": ["paso"],
  "sonoma-coast": ["sonoma coast ava"],
  "finger-lakes": ["finger lakes ava"],
  "columbia-valley": ["columbia valley ava"],
  "santa-lucia-highlands": ["slh"],
  "santa-cruz-mountains": ["scm"],
  "los-carneros": ["carneros"],
  "north-fork-of-long-island": ["north fork", "long island north fork"],
  "texas-hill-country": ["hill country"],
  "california-shenandoah-valley": ["shenandoah valley", "amador shenandoah"],
};

let dataDir: string | undefined;
let avas: NamedAva[] | undefined;
let avaVarietals: AvaVarietalLink[] | undefined;
let wineryWines: WineryWineRecord[] | undefined;
let wineries: WineryRecord[] | undefined;
let barIngredients: BarIngredientRecord[] | undefined;
let cocktailRecipes: CocktailRecipeRecord[] | undefined;
let cocktailIngredientLinks: CocktailIngredientLink[] | undefined;

export function resolveDataDir(): string {
  if (dataDir) return dataDir;

  const starts = [dirname(fileURLToPath(import.meta.url)), process.cwd()];
  for (const start of starts) {
    let dir = start;
    for (let i = 0; i < 8; i += 1) {
      const candidate = join(dir, "data");
      if (existsSync(join(candidate, "avas.json")) && existsSync(join(candidate, "wineries.json.gz"))) {
        dataDir = candidate;
        return candidate;
      }
      const parent = dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }

  throw new Error("Could not find the local data/ catalog directory.");
}

function readJsonFile<T>(filename: string): T {
  return JSON.parse(readFileSync(join(resolveDataDir(), filename), "utf8")) as T;
}

function inspectVarietalId(varietalId: string): string | null {
  return VARIETAL_IDS.has(varietalId) ? varietalId : null;
}

function mapAva(row: AvaJson): NamedAva {
  const aliases = [
    ...(AVA_ALIASES[row.ava_id] ?? []),
    ...(row.aka ?? []),
    row.cfr_section,
    row.ttb_id,
    `CFR ${row.ttb_id}`,
  ];
  return {
    id: row.ava_id,
    name: row.name,
    aliases,
    ttbId: row.ttb_id,
    aka: row.aka ?? [],
    state: row.state,
    states: row.states ?? [],
    multiState: Boolean(row.multi_state),
    counties: row.counties ?? [],
    countiesByState: row.counties_by_state ?? {},
    established: row.established,
    establishedYear: row.established_year,
    effectiveDate: row.effective_date,
    cfrSection: row.cfr_section,
    within: row.within ?? [],
    contains: row.contains ?? [],
    partialOverlapWithin: row.partial_overlap_within ?? [],
    partialOverlapContains: row.partial_overlap_contains ?? [],
    areaSqMi: row.area_sq_mi,
    petitioner: row.petitioner,
    notes: row.notes,
    curated: Boolean(row.curated),
    parentAva: row.parent_ava,
    macroRegion: row.macro_region,
    climate: row.climate,
    elevationNote: row.elevation_note,
    soils: row.soils,
    summary: row.summary,
    signatureStyles: row.signature_styles,
  };
}

function mapAvaVarietal(row: AvaVarietalJson): AvaVarietalLink {
  return {
    avaId: row.ava_id,
    varietalId: row.varietal_id,
    varietalName: row.varietal_name,
    prominence: row.prominence,
    notes: row.notes,
    inspectVarietalId: inspectVarietalId(row.varietal_id),
  };
}

function mapWinery(row: WineryJson): WineryRecord {
  return {
    id: row.id,
    name: row.name,
    legalName: row.legal_name,
    city: row.city,
    state: row.state,
    zip: row.zip,
    county: row.county,
    avaId: row.ava_id,
    permitNumber: row.permit_number,
    isFeatured: Boolean(row.is_featured),
    summary: row.summary,
  };
}

function mapWineryWine(row: WineryWineJson): WineryWineRecord {
  return {
    id: row.id,
    wineryId: row.winery_id,
    name: row.name,
    varietalId: row.varietal_id,
    varietalName: row.varietal_name,
    varietalLabel: row.varietal_label,
    color: row.color,
    qualityTier: row.quality_tier,
    avaId: row.ava_id,
    notes: row.notes,
    inspectVarietalId: inspectVarietalId(row.varietal_id),
  };
}

export function loadAvas(): NamedAva[] {
  avas ??= readJsonFile<AvaJson[]>("avas.json").map(mapAva);
  return avas;
}

export function loadAvaVarietals(): AvaVarietalLink[] {
  avaVarietals ??= readJsonFile<AvaVarietalJson[]>("ava_varietals.json").map(mapAvaVarietal);
  return avaVarietals;
}

export function loadWineryWines(): WineryWineRecord[] {
  wineryWines ??= readJsonFile<WineryWineJson[]>("winery_wines.json").map(mapWineryWine);
  return wineryWines;
}

export function loadWineries(): WineryRecord[] {
  if (!wineries) {
    const compressed = readFileSync(join(resolveDataDir(), "wineries.json.gz"));
    const parsed = JSON.parse(gunzipSync(compressed).toString("utf8")) as WineryJson[];
    wineries = parsed.map(mapWinery);
  }
  return wineries;
}

export function loadBarIngredients(): BarIngredientRecord[] {
  barIngredients ??= readJsonFile<IngredientChemistry[]>("bar_ingredients.json").map((row) => ({
    id: row.id,
    name: row.name,
    aliases: row.aliases ?? [],
    category: row.category,
    abv: row.abv,
    sugarPercent: row.sugarPercent,
    acidPercent: row.acidPercent,
    ...(row.defaultPourOz !== undefined ? { defaultPourOz: row.defaultPourOz } : {}),
    ...(row.pairedSpiritOz !== undefined ? { pairedSpiritOz: row.pairedSpiritOz } : {}),
  }));
  return barIngredients;
}

export function loadCocktailRecipes(): CocktailRecipeRecord[] {
  cocktailRecipes ??= readJsonFile<CocktailRecipeRecord[]>("cocktails.json");
  return cocktailRecipes;
}

export function loadCocktailIngredientLinks(): CocktailIngredientLink[] {
  cocktailIngredientLinks ??= readJsonFile<CocktailIngredientLink[]>("cocktail_ingredients.json");
  return cocktailIngredientLinks;
}

export function catalogCounts(): {
  avas: number;
  avaVarietals: number;
  wineries: number;
  wineryWines: number;
  barIngredients: number;
  cocktails: number;
  cocktailIngredients: number;
} {
  return {
    avas: loadAvas().length,
    avaVarietals: loadAvaVarietals().length,
    wineries: loadWineries().length,
    wineryWines: loadWineryWines().length,
    barIngredients: loadBarIngredients().length,
    cocktails: loadCocktailRecipes().length,
    cocktailIngredients: loadCocktailIngredientLinks().length,
  };
}
