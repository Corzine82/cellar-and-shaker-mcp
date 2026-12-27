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

export type VolumeUnit = "oz" | "ml";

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
