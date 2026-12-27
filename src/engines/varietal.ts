import { VARIETALS } from "../data/varietals.js";
import { assessDrinkingWindow, type DrinkingWindowAssessment } from "../lib/drinking-window.js";
import { findBestMatch, findBestMatches, normalizeQuery, rankClosest } from "../lib/fuzzy.js";
import { formatTempRange } from "../lib/units.js";
import { DEFAULT_TIER, normalizeTier, type QualityTier } from "../lib/tiers.js";
import type { VarietalProfile } from "../types.js";

export interface InspectVarietalInput {
  query: string;
  vintage?: number;
  qualityTier?: QualityTier | string;
  currentYear?: number;
}

export interface InspectVarietalResult {
  query: string;
  matchedOn: string;
  matchScore: number;
  matchedFrom?: string;
  profile: VarietalProfile & {
    servingTempLabel: { fahrenheit: string; celsius: string };
  };
  drinkingWindow?: DrinkingWindowAssessment;
  alternatives: Array<{ name: string; score: number }>;
}

export class VarietalLookupError extends Error {
  readonly suggestions: string[];

  constructor(query: string, suggestions: string[]) {
    super(`No varietal or classic style matched "${query}".`);
    this.name = "VarietalLookupError";
    this.suggestions = suggestions;
  }
}

export function inspectVarietal(input: InspectVarietalInput): InspectVarietalResult {
  const qualityTier = normalizeTier(input.qualityTier) ?? DEFAULT_TIER;
  const hit = findBestMatch(input.query, VARIETALS);
  if (!hit) {
    const suggestions = rankClosest(input.query, VARIETALS, 8).map((entry) => entry.item.name);
    throw new VarietalLookupError(input.query, suggestions);
  }

  const alternatives = findBestMatches(input.query, VARIETALS, 4)
    .filter((entry) => entry.item.id !== hit.item.id)
    .map((entry) => ({ name: entry.item.name, score: entry.score }));

  const result: InspectVarietalResult = {
    query: input.query,
    matchedOn: hit.matchedOn,
    matchScore: hit.score,
    profile: {
      ...hit.item,
      servingTempLabel: {
        fahrenheit: formatTempRange(hit.item.servingTemp.minF, hit.item.servingTemp.maxF, "F"),
        celsius: formatTempRange(hit.item.servingTemp.minC, hit.item.servingTemp.maxC, "C"),
      },
    },
    alternatives,
  };

  if (normalizeQuery(input.query) !== normalizeQuery(hit.item.name)) {
    result.matchedFrom = `Resolved "${input.query}" to ${hit.item.name} via "${hit.matchedOn}".`;
  }

  if (input.vintage !== undefined) {
    result.drinkingWindow = assessDrinkingWindow(
      input.vintage,
      hit.item.drinkingWindowYears[qualityTier],
      qualityTier,
      input.currentYear,
    );
  }

  return result;
}

export function lookupVarietal(query: string): VarietalProfile | undefined {
  return findBestMatch(query, VARIETALS)?.item;
}
