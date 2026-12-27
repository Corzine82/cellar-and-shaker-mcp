import { WINE_STYLES } from "../data/wine-styles.js";
import { normalizeTier, TIER_RANK, tierLabel, type BudgetTier } from "../lib/tiers.js";
import { clamp, formatTempRange, round } from "../lib/units.js";
import type {
  ColorPreference,
  DishInput,
  PairingMatch,
  PairingResult,
  WineStyle,
} from "../types.js";

interface StyleScore {
  style: WineStyle;
  fitScore: number;
  whyItWorks: string;
  clashWarnings: string[];
}

export function pairDish(dish: DishInput, limit = 5): PairingResult {
  const normalizedDish = normalizeDishBudget(dish);
  const scored = WINE_STYLES.map((style) => scoreStyle(normalizedDish, style)).sort(
    (a, b) => b.fitScore - a.fitScore || a.style.name.localeCompare(b.style.name),
  );

  const preferred = scored.filter((entry) => matchesColor(entry.style, normalizedDish.colorPreference));
  const pool = preferred.length > 0 ? preferred : scored;

  const matches = pool.slice(0, limit).map(toMatch);
  const notableClashes = scored
    .filter((entry) => entry.clashWarnings.length > 0 && entry.fitScore < 70)
    .slice(0, 6)
    .map((entry) => ({
      styleId: entry.style.id,
      styleName: entry.style.name,
      fitScore: entry.fitScore,
      clashWarnings: entry.clashWarnings,
    }));

  return { dish: normalizedDish, matches, notableClashes };
}

export function scoreStyle(dish: DishInput, style: WineStyle): StyleScore {
  const reasons: string[] = [];
  const clashWarnings: string[] = [];
  let score = 100;

  const bodyDelta = Math.abs(style.body - dish.weight);
  score -= bodyDelta * 8;
  if (bodyDelta <= 1) {
    reasons.push(`body ${style.body}/5 sits with the dish weight`);
  } else if (style.body + 1 < dish.weight) {
    reasons.push("the wine is lighter than the dish and may taste thin");
  } else if (style.body > dish.weight + 1) {
    reasons.push("the wine is heavier than the dish");
  }

  if (dish.fat >= 4) {
    if (style.acidity >= 4 || style.tannin >= 3) {
      reasons.push("acidity or tannin cuts the fat");
    } else {
      score -= (4 - style.acidity) * 6;
    }
  }

  if (dish.acid >= 4) {
    if (style.acidity >= dish.acid) {
      reasons.push("wine acidity matches the dish");
    } else {
      score -= (dish.acid - style.acidity) * 7;
    }
  } else if (Math.abs(style.acidity - dish.acid) >= 3) {
    score -= 8;
  } else if (style.acidity >= 4 && dish.fat >= 3) {
    reasons.push("bright acidity keeps a rich plate lively");
  }

  if (style.sweetness < dish.sweetness) {
    const gap = dish.sweetness - style.sweetness;
    score -= gap * 12;
    clashWarnings.push(
      "Wine is drier than the dish; residual sugar in the food will make the wine taste lean, sour, or bitter.",
    );
  } else if (dish.sweetness >= 3 && style.sweetness >= dish.sweetness) {
    reasons.push("wine sweetness meets or exceeds the dish");
  } else if (style.sweetness >= 4 && dish.sweetness <= 1) {
    score -= 16;
    clashWarnings.push("Wine is much sweeter than this savory dish.");
  }

  if (style.tannin >= 4 && dish.heat >= 3) {
    score -= 25;
    clashWarnings.push("High tannin with chili heat can taste bitter and metallic.");
  }
  if (style.tannin >= 4 && dish.umami >= 4) {
    score -= 18;
    clashWarnings.push("High tannin with intense umami can turn metallic.");
  }
  if (style.tannin >= 4 && dish.weight <= 2) {
    score -= 12;
    clashWarnings.push("Tannic wine will overpower a delicate dish.");
  }
  if (style.tannin >= 3 && dish.fat >= 4 && dish.heat <= 2 && dish.umami <= 3) {
    reasons.push("tannin binds with fat and protein");
    score += 4;
  }

  if (dish.weight <= 2 && style.oak >= 3) {
    score -= 10;
  } else if (dish.weight >= 4 && style.oak >= 3 && dish.heat <= 2) {
    reasons.push("oak echoes roasted or caramelized flavors");
  }

  if (dish.heat >= 3) {
    if (style.aromaticIntensity >= 4 && style.sweetness >= 1 && style.tannin <= 2) {
      reasons.push("aromatics and a hint of sweetness tame spice");
      score += 6;
    }
    if (style.alcohol >= 4) {
      score -= 10;
      clashWarnings.push("High alcohol amplifies chili heat.");
    }
    if (style.sweetness >= 2 && style.acidity >= 4) {
      score += 4;
    }
  }

  if (dish.umami >= 4 && style.acidity >= 4 && style.tannin <= 3) {
    reasons.push("high acidity refreshes an umami-heavy plate");
  }

  if (looksLikeTomato(dish) && style.acidity >= 4 && style.color === "red") {
    reasons.push("high-acid reds are classic with tomato");
    score += 5;
  }

  if (looksLikeSeafood(dish) && (style.color === "white" || style.color === "sparkling" || style.color === "rose")) {
    score += 4;
    reasons.push("coastal whites and sparkling wines flatter seafood");
  }

  if (dish.budgetTier) {
    const wineRank = TIER_RANK[style.typicalBudget];
    const dishRank = TIER_RANK[dish.budgetTier];
    if (wineRank > dishRank + 1) {
      score -= 8;
    }
  }

  const fitScore = round(clamp(score, 0, 100), 1);
  const whyItWorks =
    reasons.length > 0
      ? reasons.slice(0, 3).join("; ")
      : `${style.name} is a workable match on body, acidity, and sweetness.`;

  return { style, fitScore, whyItWorks, clashWarnings };
}

function toMatch(entry: StyleScore): PairingMatch {
  return {
    styleId: entry.style.id,
    styleName: entry.style.name,
    color: entry.style.color,
    fitScore: entry.fitScore,
    whyItWorks: entry.whyItWorks,
    clashWarnings: entry.clashWarnings,
    servingTemp: {
      fahrenheit: formatTempRange(entry.style.servingTemp.minF, entry.style.servingTemp.maxF, "F"),
      celsius: formatTempRange(entry.style.servingTemp.minC, entry.style.servingTemp.maxC, "C"),
    },
    glassware: entry.style.glassware,
    examples: entry.style.examples,
    typicalBudget: entry.style.typicalBudget,
    typicalBudgetLabel: tierLabel(entry.style.typicalBudget),
  };
}

function normalizeDishBudget(dish: DishInput): DishInput {
  if (!dish.budgetTier) return dish;
  const budgetTier = normalizeTier(String(dish.budgetTier));
  if (!budgetTier || budgetTier === dish.budgetTier) return dish;
  return { ...dish, budgetTier };
}

function matchesColor(style: WineStyle, preference: ColorPreference | undefined): boolean {
  if (!preference || preference === "any") return true;
  if (preference === "sparkling") return style.color === "sparkling";
  if (preference === "rose") return style.color === "rose";
  return style.color === preference;
}

function looksLikeTomato(dish: DishInput): boolean {
  const text = `${dish.dishName} ${dish.proteinOrBase} ${dish.sauceOrPrep}`.toLowerCase();
  return /tomato|marinara|ragu|ragù|pizza|puttanesca/.test(text);
}

function looksLikeSeafood(dish: DishInput): boolean {
  const text = `${dish.dishName} ${dish.proteinOrBase} ${dish.sauceOrPrep}`.toLowerCase();
  return /fish|seafood|oyster|shrimp|prawn|crab|lobster|scallop|mussel|clam|cod|halibut|salmon/.test(
    text,
  );
}

export function scoreBottleAgainstDish(
  dish: DishInput,
  styleId: string,
): StyleScore | undefined {
  const style = WINE_STYLES.find((entry) => entry.id === styleId);
  if (!style) return undefined;
  return scoreStyle(dish, style);
}
