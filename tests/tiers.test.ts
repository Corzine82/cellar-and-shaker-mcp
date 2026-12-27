import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { VARIETALS } from "../src/data/varietals.js";
import { WINE_STYLES } from "../src/data/wine-styles.js";
import { manageCellar, readCellar } from "../src/engines/cellar.js";
import { inspectVarietal } from "../src/engines/varietal.js";
import { pairDish } from "../src/engines/pairing.js";
import { normalizeTier, TIER_SPECS, tierLabel } from "../src/lib/tiers.js";
import { inspectVarietalSchema, pairDishSchema } from "../src/schemas.js";
import type { DishInput } from "../src/types.js";

const LEGACY_CASES: Array<[string, "value" | "reserve" | "flagship"]> = [
  ["everyday", "value"],
  [" Everyday ", "value"],
  ["EVERYDAY", "value"],
  ["village", "reserve"],
  [" Village ", "reserve"],
  ["mid", "reserve"],
  ["MID", "reserve"],
  ["grand-cru", "flagship"],
  ["grandCru", "flagship"],
  [" GrandCru ", "flagship"],
  ["premium", "flagship"],
  ["PREMIUM", "flagship"],
];

const steak: DishInput = {
  dishName: "ribeye",
  proteinOrBase: "beef",
  sauceOrPrep: "seared",
  fat: 5,
  acid: 1,
  heat: 1,
  sweetness: 0,
  umami: 3,
  weight: 5,
};

describe("quality and budget tiers", () => {
  it("exposes the canonical American labels", () => {
    expect(tierLabel("value")).toBe("Value (Under $25)");
    expect(tierLabel("reserve")).toBe("Reserve ($25–$60)");
    expect(tierLabel("flagship")).toBe("Flagship ($60+)");
    expect(TIER_SPECS.value.legacyAliases).toEqual(["everyday"]);
    expect(TIER_SPECS.reserve.legacyAliases).toEqual(["village", "mid"]);
    expect(TIER_SPECS.flagship.legacyAliases).toEqual(["grand-cru", "grandCru", "premium"]);
  });

  it("normalizes every legacy alias case-insensitively", () => {
    expect(normalizeTier("value")).toBe("value");
    expect(normalizeTier("reserve")).toBe("reserve");
    expect(normalizeTier("flagship")).toBe("flagship");
    for (const [input, expected] of LEGACY_CASES) {
      expect(normalizeTier(input)).toBe(expected);
    }
  });

  it("accepts canonical tiers and legacy aliases in tool schemas", () => {
    expect(inspectVarietalSchema.parse({ query: "Barolo", qualityTier: "flagship" }).qualityTier).toBe(
      "flagship",
    );
    expect(inspectVarietalSchema.parse({ query: "Barolo", qualityTier: "grandCru" }).qualityTier).toBe(
      "flagship",
    );
    expect(
      pairDishSchema.parse({
        ...steak,
        budgetTier: " premium ",
      }).budgetTier,
    ).toBe("flagship");
    expect(
      pairDishSchema.parse({
        ...steak,
        budgetTier: "everyday",
      }).budgetTier,
    ).toBe("value");
  });

  it("uses canonical drinking-window keys and legacy aliases", () => {
    const barolo = VARIETALS.find((entry) => entry.id === "barolo");
    expect(barolo?.drinkingWindowYears.value).toBeDefined();
    expect(barolo?.drinkingWindowYears.reserve).toBeDefined();
    expect(barolo?.drinkingWindowYears.flagship).toBeDefined();
    expect(Object.keys(barolo?.drinkingWindowYears ?? {}).sort()).toEqual([
      "flagship",
      "reserve",
      "value",
    ]);

    const flagship = inspectVarietal({
      query: "Barolo",
      vintage: 2012,
      qualityTier: "grand-cru",
      currentYear: 2026,
    });
    expect(flagship.drinkingWindow?.qualityTier).toBe("flagship");
    expect(flagship.drinkingWindow?.qualityTierLabel).toBe("Flagship ($60+)");

    const value = inspectVarietal({
      query: "Prosecco",
      vintage: 2018,
      qualityTier: "everyday",
      currentYear: 2026,
    });
    expect(value.drinkingWindow?.qualityTier).toBe("value");
    expect(value.drinkingWindow?.qualityTierLabel).toBe("Value (Under $25)");
  });

  it("normalizes budget aliases during pairing and labels matches", () => {
    const result = pairDish({ ...steak, budgetTier: "mid" as DishInput["budgetTier"] });
    expect(result.dish.budgetTier).toBe("reserve");
    expect(result.matches[0]?.typicalBudgetLabel).toMatch(/Value|Reserve|Flagship/);
    expect(WINE_STYLES.every((style) => ["value", "reserve", "flagship"].includes(style.typicalBudget))).toBe(
      true,
    );
  });

  it("reads legacy cellar tiers and stores canonical keys", async () => {
    const dir = await mkdtemp(join(tmpdir(), "cellar-tiers-"));
    const cellarPath = join(dir, "cellar.json");
    await writeFile(
      cellarPath,
      JSON.stringify({
        version: 1,
        bottles: [
          {
            id: "legacy-1",
            producer: "Ridge",
            wine: "Cabernet Sauvignon",
            vintage: 2016,
            quantity: 1,
            qualityTier: "grand-cru",
            addedAt: "2024-01-01T00:00:00.000Z",
          },
        ],
      }),
    );

    const loaded = await readCellar(cellarPath);
    expect(loaded.bottles[0]?.qualityTier).toBe("flagship");

    const listed = (await manageCellar({ action: "list", currentYear: 2026 }, cellarPath)) as {
      bottles: Array<{ qualityTier?: string; qualityTierLabel?: string }>;
    };
    expect(listed.bottles[0]?.qualityTier).toBe("flagship");
    expect(listed.bottles[0]?.qualityTierLabel).toBe("Flagship ($60+)");

    const added = (await manageCellar(
      {
        action: "add",
        bottle: {
          producer: "Dr. Loosen",
          wine: "Riesling",
          vintage: 2022,
          qualityTier: "village",
        },
      },
      cellarPath,
    )) as { bottle: { qualityTier?: string; qualityTierLabel?: string } };
    expect(added.bottle.qualityTier).toBe("reserve");
    expect(added.bottle.qualityTierLabel).toBe("Reserve ($25–$60)");
  });
});
