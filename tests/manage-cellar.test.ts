import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { manageCellar, readCellar } from "../src/engines/cellar.js";
import type { DishInput } from "../src/types.js";

const curry: DishInput = {
  dishName: "Thai green curry",
  proteinOrBase: "chicken",
  sauceOrPrep: "coconut chili sauce",
  fat: 3,
  acid: 2,
  heat: 4,
  sweetness: 2,
  umami: 3,
  weight: 3,
};

describe("manage_cellar", () => {
  it("handles a missing file, then adds, lists, recommends, and removes bottles", async () => {
    const dir = await mkdtemp(join(tmpdir(), "cellar-"));
    const cellarPath = join(dir, "nested", "cellar.json");

    const empty = (await manageCellar({ action: "list" }, cellarPath)) as {
      bottleCount: number;
    };
    expect(empty.bottleCount).toBe(0);
    expect(await readCellar(cellarPath)).toEqual({ version: 1, bottles: [] });

    const addedCab = (await manageCellar(
      {
        action: "add",
        currentYear: 2026,
        bottle: {
          producer: "Ridge",
          wine: "Cabernet Sauvignon",
          region: "Santa Cruz Mountains",
          vintage: 2018,
          quantity: 2,
          qualityTier: "reserve",
        },
      },
      cellarPath,
    )) as { bottle: { id: string; drinkingStatus?: string } };

    const addedRiesling = (await manageCellar(
      {
        action: "add",
        currentYear: 2026,
        bottle: {
          producer: "Dr. Loosen",
          wine: "Riesling",
          region: "Mosel",
          vintage: 2022,
          quantity: 3,
          qualityTier: "village",
        },
      },
      cellarPath,
    )) as { bottle: { id: string } };

    const listed = (await manageCellar({ action: "list", currentYear: 2026 }, cellarPath)) as {
      bottleCount: number;
      bottles: Array<{ wine: string; drinkingStatus?: string }>;
    };
    expect(listed.bottleCount).toBe(2);
    expect(listed.bottles.some((bottle) => bottle.drinkingStatus)).toBe(true);

    const drinking = (await manageCellar(
      { action: "drinking_now", currentYear: 2026 },
      cellarPath,
    )) as { bottles: Array<{ wine: string }> };
    expect(drinking.bottles.length).toBeGreaterThan(0);

    const recs = (await manageCellar(
      { action: "recommend_for_dish", dish: curry, currentYear: 2026 },
      cellarPath,
    )) as {
      cellarMatches: Array<{ bottle: { wine: string }; fitScore: number; clashWarnings: string[] }>;
    };
    expect(recs.cellarMatches[0]?.bottle.wine).toBe("Riesling");
    expect(recs.cellarMatches[0]?.fitScore).toBeGreaterThan(
      recs.cellarMatches[1]?.fitScore ?? 0,
    );

    const consumed = (await manageCellar(
      { action: "remove", bottleId: addedRiesling.bottle.id, quantity: 1 },
      cellarPath,
    )) as { remaining: number };
    expect(consumed.remaining).toBe(2);

    await manageCellar({ action: "remove", bottleId: addedCab.bottle.id }, cellarPath);
    const after = (await manageCellar({ action: "list" }, cellarPath)) as { bottleCount: number };
    expect(after.bottleCount).toBe(1);

    const raw = JSON.parse(await readFile(cellarPath, "utf8")) as { bottles: unknown[] };
    expect(raw.bottles).toHaveLength(1);
  });
});
