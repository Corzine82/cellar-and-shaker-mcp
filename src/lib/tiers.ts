export const QUALITY_TIERS = ["value", "reserve", "flagship"] as const;

export type QualityTier = (typeof QUALITY_TIERS)[number];

/** Budget filtering uses the same three American price bands. */
export type BudgetTier = QualityTier;

export interface TierSpec {
  key: QualityTier;
  displayName: string;
  priceBand: string;
  fullLabel: string;
  legacyAliases: string[];
}

export const TIER_SPECS: Record<QualityTier, TierSpec> = {
  value: {
    key: "value",
    displayName: "Value",
    priceBand: "Under $25",
    fullLabel: "Value (Under $25)",
    legacyAliases: ["everyday"],
  },
  reserve: {
    key: "reserve",
    displayName: "Reserve",
    priceBand: "$25–$60",
    fullLabel: "Reserve ($25–$60)",
    legacyAliases: ["village", "mid"],
  },
  flagship: {
    key: "flagship",
    displayName: "Flagship",
    priceBand: "$60+",
    fullLabel: "Flagship ($60+)",
    legacyAliases: ["grand-cru", "grandCru", "premium"],
  },
};

const ALIAS_TO_TIER = new Map<string, QualityTier>();

for (const spec of Object.values(TIER_SPECS)) {
  ALIAS_TO_TIER.set(normalizeTierToken(spec.key), spec.key);
  ALIAS_TO_TIER.set(normalizeTierToken(spec.displayName), spec.key);
  for (const alias of spec.legacyAliases) {
    ALIAS_TO_TIER.set(normalizeTierToken(alias), aliasTarget(alias));
  }
}

function aliasTarget(alias: string): QualityTier {
  const token = normalizeTierToken(alias);
  if (token === "everyday") return "value";
  if (token === "village" || token === "mid") return "reserve";
  return "flagship";
}

export function normalizeTierToken(value: string): string {
  return value.trim().toLowerCase().replace(/[_\s]+/g, "-");
}

export function normalizeTier(value: string | undefined | null): QualityTier | undefined {
  if (value === undefined || value === null) return undefined;
  const token = normalizeTierToken(value);
  if (!token) return undefined;
  // grandCru becomes grandcru after lowercasing; also accept grand-cru.
  if (token === "grandcru") return "flagship";
  return ALIAS_TO_TIER.get(token);
}

export function requireTier(value: string, fallback: QualityTier = "reserve"): QualityTier {
  return normalizeTier(value) ?? fallback;
}

export function tierLabel(tier: QualityTier): string {
  return TIER_SPECS[tier].fullLabel;
}

export function tierDisplayName(tier: QualityTier): string {
  return TIER_SPECS[tier].displayName;
}

export const DEFAULT_TIER: QualityTier = "reserve";

export const TIER_RANK: Record<QualityTier, number> = {
  value: 1,
  reserve: 2,
  flagship: 3,
};
