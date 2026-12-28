export type WineColor = "red" | "white" | "rose" | "sparkling" | "dessert" | "fortified";

export type { BudgetTier, QualityTier } from "./lib/tiers.js";
import type { BudgetTier, QualityTier } from "./lib/tiers.js";

export type DrinkingStatus =
  | "too-young"
  | "entering-window"
  | "peak"
  | "mature"
  | "past-peak";

export type ColorPreference = "red" | "white" | "rose" | "sparkling" | "any";

export interface DrinkingWindow {
  /** Earliest age in years when the wine starts to open. */
  start: number;
  peakStart: number;
  peakEnd: number;
  /** Age in years after which the wine is past peak. */
  end: number;
}

export interface ServingTemp {
  minF: number;
  maxF: number;
  minC: number;
  maxC: number;
}

export interface VarietalProfile {
  id: string;
  name: string;
  aliases: string[];
  kind: "varietal" | "style";
  color: WineColor;
  body: 1 | 2 | 3 | 4 | 5;
  acidity: 1 | 2 | 3 | 4 | 5;
  tannin: 0 | 1 | 2 | 3 | 4 | 5;
  sweetness: 0 | 1 | 2 | 3 | 4 | 5;
  alcoholRange: { min: number; max: number };
  oakTypical: "none" | "light" | "moderate" | "heavy";
  keyAromatics: string[];
  benchmarkRegions: string[];
  servingTemp: ServingTemp;
  glassware: string;
  decantMinutes: number;
  drinkingWindowYears: Record<QualityTier, DrinkingWindow>;
  pairingStyleId: string;
  notes: string;
}

export interface WineStyle {
  id: string;
  name: string;
  color: WineColor;
  body: 1 | 2 | 3 | 4 | 5;
  acidity: 1 | 2 | 3 | 4 | 5;
  tannin: 0 | 1 | 2 | 3 | 4 | 5;
  sweetness: 0 | 1 | 2 | 3 | 4 | 5;
  alcohol: 1 | 2 | 3 | 4 | 5;
  oak: 0 | 1 | 2 | 3 | 4 | 5;
  aromaticIntensity: 1 | 2 | 3 | 4 | 5;
  aromatics: string[];
  servingTemp: ServingTemp;
  glassware: string;
  typicalBudget: BudgetTier;
  examples: string[];
}

export interface DishInput {
  dishName: string;
  proteinOrBase: string;
  sauceOrPrep: string;
  fat: number;
  acid: number;
  heat: number;
  sweetness: number;
  umami: number;
  weight: number;
  budgetTier?: BudgetTier;
  colorPreference?: ColorPreference;
}

export interface PairingMatch {
  styleId: string;
  styleName: string;
  color: WineColor;
  fitScore: number;
  whyItWorks: string;
  clashWarnings: string[];
  servingTemp: {
    fahrenheit: string;
    celsius: string;
  };
  glassware: string;
  examples: string[];
  typicalBudget: BudgetTier;
  typicalBudgetLabel: string;
}

export interface PairingResult {
  dish: DishInput;
  matches: PairingMatch[];
  notableClashes: Array<{
    styleId: string;
    styleName: string;
    fitScore: number;
    clashWarnings: string[];
  }>;
}

export type VolumeUnit = "oz" | "ml" | "dash" | "barspoon";

export type CocktailMethod = "shaken" | "stirred" | "built" | "blended";

export type CocktailStyle = "sour" | "spirit-forward" | "highball" | "tiki" | "daisy";

export interface IngredientChemistry {
  id: string;
  name: string;
  aliases: string[];
  category:
    | "spirit"
    | "liqueur"
    | "vermouth"
    | "amaro"
    | "wine"
    | "juice"
    | "syrup"
    | "mixer"
    | "bitters"
    | "other";
  abv: number;
  /** Approximate grams of sugar per 100 ml. */
  sugarPercent: number;
  /** Approximate titratable acid as grams per 100 ml. */
  acidPercent: number;
  /** Typical pour of this commercial mixer per cocktail, in US fl oz. */
  defaultPourOz?: number;
  /** Typical spirit pour paired with this commercial mixer, in US fl oz. */
  pairedSpiritOz?: number;
  notes?: string;
}

export interface CocktailIngredientInput {
  name: string;
  amount: number;
  unit: VolumeUnit;
  abv?: number;
  sugarPercent?: number;
  acidPercent?: number;
}

export type AvaProminence = "flagship" | "primary" | "notable";

export interface AvaRecord {
  id: string;
  ttbId: string;
  name: string;
  aka: string[];
  state: string | null;
  states: string[];
  multiState: boolean;
  counties: string[];
  countiesByState: Record<string, string[]>;
  established: string | null;
  establishedYear: number | null;
  effectiveDate: string | null;
  cfrSection: string;
  within: string[];
  contains: string[];
  partialOverlapWithin: string[];
  partialOverlapContains: string[];
  areaSqMi: number | null;
  petitioner: string | null;
  notes: string | null;
  curated: boolean;
  parentAva: string | null;
  macroRegion: string | null;
  climate: string | null;
  elevationNote: string | null;
  soils: string | null;
  summary: string | null;
  signatureStyles: string | null;
}

export interface AvaVarietalLink {
  avaId: string;
  varietalId: string;
  varietalName: string;
  prominence: AvaProminence;
  notes: string;
  inspectVarietalId: string | null;
}

export interface WineryRecord {
  id: string;
  name: string;
  legalName: string | null;
  city: string | null;
  state: string;
  zip: string | null;
  county: string | null;
  avaId: string | null;
  permitNumber: string | null;
  isFeatured: boolean;
  summary: string | null;
}

export interface WineryWineRecord {
  id: string;
  wineryId: string;
  name: string;
  varietalId: string;
  varietalName: string;
  varietalLabel: string;
  color: string;
  qualityTier: QualityTier;
  avaId: string | null;
  notes: string;
  inspectVarietalId: string | null;
}

export type BarItemCategory =
  | "spirit"
  | "liqueur"
  | "vermouth"
  | "amaro"
  | "bitters"
  | "syrup"
  | "mixer"
  | "juice"
  | "wine"
  | "other"
  | "citrus"
  | "garnish";

export type BarOpenFill = "Full" | "3/4" | "1/2" | "1/4" | "Low";

export type BarIngredientCategory = IngredientChemistry["category"];

export interface BarIngredientRecord extends IngredientChemistry {}

export interface CocktailRecipeRecord {
  id: string;
  name: string;
  family: string;
  baseSpirit: string;
  technique: string;
  style: string;
  glassware: string;
  garnish: string | null;
  ice: string | null;
  methodNotes: string | null;
  isClassic: boolean;
}

export interface CocktailIngredientLink {
  cocktailId: string;
  sortOrder: number;
  ingredientId: string;
  amountOz: number;
  role: string;
}

export interface BarItem {
  id: string;
  name: string;
  category: BarItemCategory;
  brand?: string;
  ingredientId?: string;
  abv?: number;
  proof?: number;
  quantity: number;
  sealedCount?: number;
  openFill?: BarOpenFill;
  bottleSizeMl?: number;
  /** Pour of this bottle per cocktail, in US fl oz (explicit, or computed from bottle size / servings). */
  defaultPourOz?: number;
  /** Typical spirit pour paired with this bottle, in US fl oz. */
  pairedSpiritOz?: number;
  /** Number of cocktails the bottle makes, as printed on the label. */
  servingsPerBottle?: number;
  notes?: string;
  addedAt: string;
}

/** Where an effective pour ratio came from. */
export type PourRatioSource = "bottle" | "catalog";

/** A bar item as returned by manage_bar, with the effective pour ratio when one is known. */
export interface BarItemView extends BarItem {
  effectiveDefaultPourOz?: number;
  effectivePairedSpiritOz?: number;
  pourRatioSource?: PourRatioSource;
}

export interface BarFile {
  version: 1;
  items: BarItem[];
}

export interface CellarBottle {
  id: string;
  producer: string;
  wine: string;
  region?: string;
  vintage?: number;
  quantity: number;
  notes?: string;
  qualityTier?: QualityTier;
  addedAt: string;
}

export interface CellarFile {
  version: 1;
  bottles: CellarBottle[];
}
