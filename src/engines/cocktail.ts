import { INGREDIENTS } from "../data/ingredients.js";
import { findBestMatch, rankClosest } from "../lib/fuzzy.js";
import { fromMl, round, toMl } from "../lib/units.js";
import type {
  CocktailIngredientInput,
  CocktailMethod,
  CocktailStyle,
  IngredientChemistry,
  VolumeUnit,
} from "../types.js";

export const METHOD_DILUTION: Record<CocktailMethod, number> = {
  shaken: 0.3,
  stirred: 0.22,
  built: 0.15,
  blended: 0.45,
};

interface StyleTarget {
  abv: [number, number];
  sugarPercent: [number, number];
  acidPercent: [number, number];
  sugarAcidRatio: [number, number];
  dilution: [number, number];
}

export const STYLE_TARGETS: Record<CocktailStyle, StyleTarget> = {
  sour: {
    abv: [14, 22],
    sugarPercent: [6, 11],
    acidPercent: [0.55, 1.15],
    sugarAcidRatio: [7, 14],
    dilution: [0.22, 0.38],
  },
  daisy: {
    abv: [15, 23],
    sugarPercent: [7, 12],
    acidPercent: [0.5, 1.05],
    sugarAcidRatio: [8, 16],
    dilution: [0.22, 0.38],
  },
  "spirit-forward": {
    abv: [20, 32],
    sugarPercent: [0, 10],
    acidPercent: [0, 0.45],
    sugarAcidRatio: [0, 40],
    dilution: [0.16, 0.28],
  },
  highball: {
    abv: [7, 15],
    sugarPercent: [2, 12],
    acidPercent: [0, 0.8],
    sugarAcidRatio: [4, 30],
    dilution: [0.1, 0.25],
  },
  tiki: {
    abv: [11, 20],
    sugarPercent: [8, 16],
    acidPercent: [0.45, 1.2],
    sugarAcidRatio: [8, 18],
    dilution: [0.25, 0.5],
  },
};

export interface ResolvedIngredient {
  inputName: string;
  matchedName: string;
  amount: number;
  unit: VolumeUnit;
  amountMl: number;
  abv: number;
  sugarPercent: number;
  acidPercent: number;
  source: "lookup" | "override" | "mixed";
}

export interface CocktailBalanceInput {
  ingredients: CocktailIngredientInput[];
  method: CocktailMethod;
  style?: CocktailStyle | string;
  servings?: number;
}

const STYLE_ALIASES: Record<string, CocktailStyle> = {
  daiquiri: "sour",
  "whiskey sour": "sour",
  "whisky sour": "sour",
  sour: "sour",
  negroni: "spirit-forward",
  manhattan: "spirit-forward",
  "old fashioned": "spirit-forward",
  "old-fashioned": "spirit-forward",
  "spirit forward": "spirit-forward",
  "spirit-forward": "spirit-forward",
  margarita: "daisy",
  sidecar: "daisy",
  daisy: "daisy",
  "gin and tonic": "highball",
  "gin & tonic": "highball",
  "gin tonic": "highball",
  collins: "highball",
  "tom collins": "highball",
  highball: "highball",
  "mai tai": "tiki",
  maitai: "tiki",
  tiki: "tiki",
};

export function normalizeCocktailStyle(value: string): CocktailStyle | undefined {
  const key = value.trim().toLowerCase().replace(/[_]+/g, " ").replace(/\s+/g, " ");
  return STYLE_ALIASES[key] ?? STYLE_ALIASES[key.replace(/ /g, "-")];
}

export interface CocktailBalanceResult {
  method: CocktailMethod;
  style: CocktailStyle;
  servings: number;
  ingredients: ResolvedIngredient[];
  undilutedVolumeMl: number;
  dilutionRatio: number;
  dilutionWaterMl: number;
  finalVolumeMl: number;
  finalAbvPercent: number;
  finalSugarPercent: number;
  finalAcidPercent: number;
  sugarToAcidRatio: number | null;
  targets: StyleTarget;
  imbalances: string[];
  adjustments: string[];
  batch?: {
    servings: number;
    scaledIngredients: Array<{ name: string; amount: number; unit: VolumeUnit; amountMl: number }>;
    preDilutionWaterMl: number;
    preDilutionWaterOz: number;
    note: string;
  };
}

export class CocktailLookupError extends Error {
  readonly suggestions: string[];

  constructor(name: string, suggestions: string[]) {
    super(
      `Unknown ingredient "${name}". Pass abv, sugarPercent, and acidPercent overrides, or use a known bottle.`,
    );
    this.name = "CocktailLookupError";
    this.suggestions = suggestions;
  }
}

export function lookupIngredient(name: string): IngredientChemistry | undefined {
  return findBestMatch(name, INGREDIENTS)?.item;
}

export function resolveIngredient(input: CocktailIngredientInput): ResolvedIngredient {
  const hit = findBestMatch(input.name, INGREDIENTS);
  const hasOverride =
    input.abv !== undefined || input.sugarPercent !== undefined || input.acidPercent !== undefined;

  if (!hit && !hasOverride) {
    const suggestions = rankClosest(input.name, INGREDIENTS, 8).map((entry) => entry.item.name);
    throw new CocktailLookupError(input.name, suggestions);
  }

  if (!hit && (input.abv === undefined || input.sugarPercent === undefined || input.acidPercent === undefined)) {
    throw new CocktailLookupError(
      input.name,
      rankClosest(input.name, INGREDIENTS, 8).map((entry) => entry.item.name),
    );
  }

  const base = hit?.item;
  const amountMl = toMl(input.amount, input.unit);
  const source: ResolvedIngredient["source"] = !hit ? "override" : hasOverride ? "mixed" : "lookup";

  return {
    inputName: input.name,
    matchedName: base?.name ?? input.name,
    amount: input.amount,
    unit: input.unit,
    amountMl: round(amountMl, 2),
    abv: input.abv ?? base?.abv ?? 0,
    sugarPercent: input.sugarPercent ?? base?.sugarPercent ?? 0,
    acidPercent: input.acidPercent ?? base?.acidPercent ?? 0,
    source,
  };
}

export function inferStyle(
  ingredients: ResolvedIngredient[],
  method: CocktailMethod,
): CocktailStyle {
  const names = ingredients.map((item) => item.matchedName.toLowerCase()).join(" ");
  const hasCitrus = ingredients.some((item) => item.acidPercent >= 3);
  const hasSoda = /soda|tonic|ginger|cola|prosecco|champagne/.test(names);
  const hasTiki =
    /orgeat|falernum|pineapple|passion|coconut|allspice|overproof/.test(names) ||
    method === "blended";

  if (hasSoda && !hasCitrus) return "highball";
  if (hasTiki && hasCitrus) return "tiki";
  if (hasCitrus && /cointreau|triple sec|curacao|curaçao|grand marnier|maraschino/.test(names)) {
    return "daisy";
  }
  if (hasCitrus) return "sour";
  if (method === "stirred" || method === "built") return "spirit-forward";
  return "sour";
}

export function balanceCocktail(input: CocktailBalanceInput): CocktailBalanceResult {
  if (input.ingredients.length === 0) {
    throw new Error("At least one ingredient is required.");
  }

  const servings = input.servings ?? 1;
  if (servings <= 0) {
    throw new Error("servings must be greater than 0.");
  }

  const resolved = input.ingredients.map(resolveIngredient);
  const undilutedVolumeMl = resolved.reduce((sum, item) => sum + item.amountMl, 0);
  if (undilutedVolumeMl <= 0) {
    throw new Error("Total ingredient volume must be greater than 0.");
  }

  const dilutionRatio = METHOD_DILUTION[input.method];
  const dilutionWaterMl = undilutedVolumeMl * dilutionRatio;
  const finalVolumeMl = undilutedVolumeMl + dilutionWaterMl;

  const alcoholMl = resolved.reduce((sum, item) => sum + item.amountMl * (item.abv / 100), 0);
  const sugarG = resolved.reduce((sum, item) => sum + item.amountMl * (item.sugarPercent / 100), 0);
  const acidG = resolved.reduce((sum, item) => sum + item.amountMl * (item.acidPercent / 100), 0);

  const finalAbvPercent = (alcoholMl / finalVolumeMl) * 100;
  const finalSugarPercent = (sugarG / finalVolumeMl) * 100;
  const finalAcidPercent = (acidG / finalVolumeMl) * 100;
  const sugarToAcidRatio = finalAcidPercent > 0.05 ? finalSugarPercent / finalAcidPercent : null;

  const style = resolveStyle(input.style) ?? inferStyle(resolved, input.method);
  const targets = STYLE_TARGETS[style];
  const { imbalances, adjustments } = diagnose({
    style,
    targets,
    method: input.method,
    dilutionRatio,
    finalAbvPercent,
    finalSugarPercent,
    finalAcidPercent,
    sugarToAcidRatio,
    resolved,
  });

  const result: CocktailBalanceResult = {
    method: input.method,
    style,
    servings,
    ingredients: resolved,
    undilutedVolumeMl: round(undilutedVolumeMl, 2),
    dilutionRatio,
    dilutionWaterMl: round(dilutionWaterMl, 2),
    finalVolumeMl: round(finalVolumeMl, 2),
    finalAbvPercent: round(finalAbvPercent, 2),
    finalSugarPercent: round(finalSugarPercent, 2),
    finalAcidPercent: round(finalAcidPercent, 2),
    sugarToAcidRatio: sugarToAcidRatio === null ? null : round(sugarToAcidRatio, 2),
    targets,
    imbalances,
    adjustments,
  };

  if (servings > 1) {
    const scaledIngredients = resolved.map((item) => ({
      name: item.matchedName,
      amount: round(item.amount * servings, 3),
      unit: item.unit,
      amountMl: round(item.amountMl * servings, 2),
    }));
    const preDilutionWaterMl = dilutionWaterMl * servings;
    result.batch = {
      servings,
      scaledIngredients,
      preDilutionWaterMl: round(preDilutionWaterMl, 2),
      preDilutionWaterOz: round(fromMl(preDilutionWaterMl, "oz"), 2),
      note: "For batched shaken or stirred drinks, add the pre-dilution water, chill thoroughly, and serve without further ice melt if you want this dilution.",
    };
  }

  return result;
}

function diagnose(args: {
  style: CocktailStyle;
  targets: StyleTarget;
  method: CocktailMethod;
  dilutionRatio: number;
  finalAbvPercent: number;
  finalSugarPercent: number;
  finalAcidPercent: number;
  sugarToAcidRatio: number | null;
  resolved: ResolvedIngredient[];
}): { imbalances: string[]; adjustments: string[] } {
  const imbalances: string[] = [];
  const adjustments: string[] = [];
  const { targets } = args;

  if (outsideRange(args.finalAbvPercent, targets.abv, 1) === "above") {
    imbalances.push(`too strong: ${round(args.finalAbvPercent, 1)}% ABV is above the ${args.style} range`);
    adjustments.push("Lengthen with a non-alcoholic mixer, add dilution, or shorten the spirit pour by about 0.25 oz.");
  } else if (outsideRange(args.finalAbvPercent, targets.abv, 1) === "below") {
    imbalances.push(`too weak: ${round(args.finalAbvPercent, 1)}% ABV is below the ${args.style} range`);
    adjustments.push("Increase the base spirit by about 0.25 oz or reduce mixer/juice.");
  }

  if (outsideRange(args.finalSugarPercent, targets.sugarPercent, 1) === "above") {
    imbalances.push(`too sweet: ${round(args.finalSugarPercent, 1)}% sugar is above the ${args.style} range`);
    adjustments.push("Cut syrup by 0.125–0.25 oz, or add 0.125 oz citrus if the style allows.");
  } else if (outsideRange(args.finalSugarPercent, targets.sugarPercent, 1) === "below") {
    imbalances.push(`not sweet enough: ${round(args.finalSugarPercent, 1)}% sugar is below the ${args.style} range`);
    adjustments.push("Add 0.125–0.25 oz simple syrup (1:1) or a richer sweetener at a smaller dose.");
  }

  if (outsideRange(args.finalAcidPercent, targets.acidPercent, 2) === "above") {
    imbalances.push(`too tart: ${round(args.finalAcidPercent, 2)}% acid is above the ${args.style} range`);
    adjustments.push("Reduce citrus by 0.125 oz or add a barspoon of syrup to restore balance.");
  } else if (outsideRange(args.finalAcidPercent, targets.acidPercent, 2) === "below") {
    imbalances.push(`low acid: ${round(args.finalAcidPercent, 2)}% acid is below the ${args.style} range`);
    adjustments.push("Add 0.125–0.25 oz fresh lemon or lime juice.");
  }

  if (
    args.sugarToAcidRatio !== null &&
    (args.style === "sour" || args.style === "daisy" || args.style === "tiki")
  ) {
    if (outsideRange(args.sugarToAcidRatio, targets.sugarAcidRatio, 1) === "above") {
      imbalances.push(`sugar-to-acid ratio ${round(args.sugarToAcidRatio, 1)} is high; the drink will taste candy-sweet`);
      adjustments.push("Raise acid or lower sugar until the ratio sits nearer 8–12 for a sour.");
    } else if (outsideRange(args.sugarToAcidRatio, targets.sugarAcidRatio, 1) === "below") {
      imbalances.push(`sugar-to-acid ratio ${round(args.sugarToAcidRatio, 1)} is low; the drink will taste sharp`);
      adjustments.push("Add a barspoon or two of syrup, or slightly reduce citrus.");
    }
  }

  if (args.dilutionRatio < targets.dilution[0]) {
    imbalances.push("under-diluted for this style");
    adjustments.push(
      args.method === "stirred"
        ? "Stir longer with cold, dense ice, or add a barspoon of water."
        : "Shake longer, or add a measured splash of water if batching.",
    );
  } else if (args.dilutionRatio > targets.dilution[1]) {
    imbalances.push("over-diluted for this style");
    adjustments.push("Use colder, larger ice and a shorter mix, or slightly increase the spirit.");
  }

  if (imbalances.length === 0) {
    adjustments.push("No major imbalance detected; taste and adjust in 0.125 oz increments.");
  }

  return { imbalances, adjustments };
}

function resolveStyle(style: CocktailBalanceInput["style"]): CocktailStyle | undefined {
  if (!style) return undefined;
  if (style in STYLE_TARGETS) return style as CocktailStyle;
  const normalized = normalizeCocktailStyle(style);
  if (!normalized) {
    throw new Error(
      `Unknown cocktail style "${style}". Use sour, spirit-forward, highball, tiki, daisy, or a common alias such as daiquiri, negroni, margarita, collins, or mai tai.`,
    );
  }
  return normalized;
}

function outsideRange(
  value: number,
  range: [number, number],
  digits: number,
): "above" | "below" | null {
  const rounded = round(value, digits);
  if (rounded > round(range[1], digits)) return "above";
  if (rounded < round(range[0], digits)) return "below";
  return null;
}
