import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadBarIngredients } from "../src/data/catalog.js";
import { manageBar, readBar } from "../src/engines/bar.js";
import { balanceCocktail } from "../src/engines/cocktail.js";
import { findCocktails } from "../src/engines/find-cocktails.js";
import { pourFromServings } from "../src/engines/pour-ratio.js";

type PourView = {
  id: string;
  name: string;
  ingredientId?: string;
  defaultPourOz?: number;
  pairedSpiritOz?: number;
  servingsPerBottle?: number;
  effectiveDefaultPourOz?: number;
  effectivePairedSpiritOz?: number;
  pourRatioSource?: "bottle" | "catalog";
};
type Added = { item: PourView; matchedIngredient: { id: string } | null };
type Listed = { items: PourView[] };

async function tempBar(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "mixer-ratios-"));
  return join(dir, "bar.json");
}

describe("commercial cocktail mixers", () => {
  it("adds standard commercial mixers with catalog pour ratios", () => {
    const byId = new Map(loadBarIngredients().map((entry) => [entry.id, entry]));
    const expected: Array<[string, number, number]> = [
      ["old-fashioned-mixer", 0.5, 2],
      ["manhattan-mixer", 1, 2],
      ["espresso-martini-mixer", 1.5, 2],
      ["bloody-mary-mix", 4, 1.5],
      ["margarita-mix", 3, 1.5],
      ["sour-mix", 2, 2],
      ["pina-colada-mix", 4, 2],
    ];
    for (const [id, pour, spirit] of expected) {
      const entry = byId.get(id);
      expect(entry, id).toBeDefined();
      expect(entry?.category).toBe("mixer");
      expect(entry?.abv).toBe(0);
      expect(entry?.defaultPourOz).toBe(pour);
      expect(entry?.pairedSpiritOz).toBe(spirit);
    }
    expect(byId.get("old-fashioned-mixer")?.sugarPercent).toBe(50);
    expect(byId.get("old-fashioned-mixer")?.acidPercent).toBe(0.2);
  });

  it("resolves Classic Old Fashioned mixer to old-fashioned-mixer with the catalog 0.5 oz pour", async () => {
    const barPath = await tempBar();
    for (const name of ["Classic Old Fashioned mixer", "Classic Old Fashioned", "Old Fashioned mixer"]) {
      const added = (await manageBar(
        { action: "add", item: { name, brand: "Cocktail Crate", category: "mixer" } },
        barPath,
      )) as Added;
      expect(added.matchedIngredient?.id).toBe("old-fashioned-mixer");
      expect(added.item.ingredientId).toBe("old-fashioned-mixer");
      expect(added.item.defaultPourOz).toBeUndefined();
      expect(added.item.effectiveDefaultPourOz).toBe(0.5);
      expect(added.item.effectivePairedSpiritOz).toBe(2);
      expect(added.item.pourRatioSource).toBe("catalog");
    }

    const listed = (await manageBar({ action: "list" }, barPath)) as Listed;
    expect(listed.items).toHaveLength(3);
    expect(listed.items.every((item) => item.effectiveDefaultPourOz === 0.5)).toBe(true);
  });

  it("keeps Old-Fashioned syrup resolving to the syrup", async () => {
    const barPath = await tempBar();
    const added = (await manageBar(
      { action: "add", item: { name: "old fashioned syrup", category: "syrup" } },
      barPath,
    )) as Added;
    expect(added.item.ingredientId).toBe("old-fashioned-syrup");
    expect(added.item.effectiveDefaultPourOz).toBeUndefined();
  });

  it("stores an explicit bottle pour and surfaces it on list and low_stock", async () => {
    const barPath = await tempBar();
    const added = (await manageBar(
      {
        action: "add",
        item: {
          name: "Classic Old Fashioned mixer",
          brand: "Cocktail Crate",
          category: "mixer",
          bottleSizeMl: 375,
          servingsPerBottle: 25,
          defaultPourOz: 0.5,
          pairedSpiritOz: 2,
          sealedCount: 0,
          openFill: "Low",
        },
      },
      barPath,
    )) as Added;
    expect(added.item.ingredientId).toBe("old-fashioned-mixer");
    expect(added.item.defaultPourOz).toBe(0.5);
    expect(added.item.servingsPerBottle).toBe(25);
    expect(added.item.effectiveDefaultPourOz).toBe(0.5);
    expect(added.item.effectivePairedSpiritOz).toBe(2);
    expect(added.item.pourRatioSource).toBe("bottle");

    const raw = JSON.parse(await readFile(barPath, "utf8")) as { items: Array<Record<string, unknown>> };
    expect(raw.items[0]?.defaultPourOz).toBe(0.5);
    expect(raw.items[0]?.effectiveDefaultPourOz).toBeUndefined();

    const low = (await manageBar({ action: "low_stock" }, barPath)) as Listed & { itemCount: number };
    expect(low.itemCount).toBe(1);
    expect(low.items[0]?.effectiveDefaultPourOz).toBe(0.5);
    expect(low.items[0]?.pourRatioSource).toBe("bottle");
  });

  it("estimates defaultPourOz from bottle size and servings when no pour is given", async () => {
    expect(pourFromServings(375, 25)).toBe(0.51);
    const barPath = await tempBar();
    const added = (await manageBar(
      {
        action: "add",
        item: { name: "Classic Old Fashioned mixer", category: "mixer", bottleSizeMl: 375, servingsPerBottle: 25 },
      },
      barPath,
    )) as Added;
    expect(added.item.defaultPourOz).toBe(0.51);
    expect(added.item.effectiveDefaultPourOz).toBe(0.51);
    expect(added.item.effectivePairedSpiritOz).toBe(2);
    expect(added.item.pourRatioSource).toBe("bottle");

    // An explicit pour overrides the estimate and the catalog default.
    const explicit = (await manageBar(
      {
        action: "add",
        item: {
          name: "Sour mix",
          category: "mixer",
          bottleSizeMl: 375,
          servingsPerBottle: 25,
          defaultPourOz: 1.5,
        },
      },
      barPath,
    )) as Added;
    expect(explicit.item.ingredientId).toBe("sour-mix");
    expect(explicit.item.defaultPourOz).toBe(1.5);
    expect(explicit.item.effectiveDefaultPourOz).toBe(1.5);
    expect(explicit.item.pourRatioSource).toBe("bottle");

    // Updating servings without an explicit pour re-estimates from the label.
    const updated = (await manageBar(
      { action: "update", itemId: added.item.id, item: { servingsPerBottle: 20 } },
      barPath,
    )) as Added;
    expect(updated.item.defaultPourOz).toBe(pourFromServings(375, 20));
    expect(updated.item.effectiveDefaultPourOz).toBe(0.63);

    const stored = (await readBar(barPath)).items.find((item) => item.id === added.item.id);
    expect(stored?.servingsPerBottle).toBe(20);
  });

  it("balances 2 oz of 101-proof rye with 0.5 oz of Old Fashioned mixer", () => {
    const result = balanceCocktail({
      method: "stirred",
      style: "old fashioned",
      ingredients: [
        { name: "rye", amount: 2, unit: "oz", abv: 50.5 },
        { name: "Old Fashioned mixer", amount: 0.5, unit: "oz" },
      ],
    });
    expect(result.style).toBe("spirit-forward");
    expect(result.ingredients[1]?.matchedName).toBe("Old Fashioned mixer");
    expect(result.ingredients[1]?.sugarPercent).toBe(50);
    expect(result.ingredients[1]?.acidPercent).toBe(0.2);
    expect(result.ingredients[1]?.source).toBe("lookup");
    expect(result.finalSugarPercent).toBeGreaterThan(5);
    expect(result.finalSugarPercent).toBeLessThan(12);
  });

  it("reports commercial mixer pour ratios from find_cocktails", async () => {
    const barPath = await tempBar();
    await manageBar({ action: "add", item: { name: "rye", category: "spirit", proof: 101 } }, barPath);
    await manageBar(
      {
        action: "add",
        item: {
          name: "Classic Old Fashioned mixer",
          brand: "Cocktail Crate",
          category: "mixer",
          bottleSizeMl: 375,
          servingsPerBottle: 25,
          defaultPourOz: 0.5,
          pairedSpiritOz: 2,
        },
      },
      barPath,
    );
    await manageBar({ action: "add", item: { name: "Margarita mix", category: "mixer" } }, barPath);

    const found = await findCocktails({ query: "Old Fashioned" }, barPath);
    const oldFashioned = found.cocktails.find((drink) => drink.name === "Old Fashioned");
    expect(oldFashioned?.barMixers?.map((mixer) => mixer.ingredientId)).toEqual(["old-fashioned-mixer"]);
    expect(oldFashioned?.barMixers?.[0]?.defaultPourOz).toBe(0.5);
    expect(oldFashioned?.barMixers?.[0]?.pairedSpiritOz).toBe(2);
    expect(oldFashioned?.barMixers?.[0]?.pourRatioSource).toBe("bottle");
    expect(oldFashioned?.barMixers?.[0]?.brand).toBe("Cocktail Crate");

    const manhattan = (await findCocktails({ query: "Manhattan" }, barPath)).cocktails.find(
      (drink) => drink.name === "Manhattan",
    );
    expect(manhattan?.barMixers).toBeUndefined();

    const margarita = (await findCocktails({ query: "Margarita" }, barPath)).cocktails.find(
      (drink) => drink.name === "Classic Margarita",
    );
    expect(margarita?.barMixers?.[0]?.ingredientId).toBe("margarita-mix");
    expect(margarita?.barMixers?.[0]?.defaultPourOz).toBe(3);
    expect(margarita?.barMixers?.[0]?.pairedSpiritOz).toBe(1.5);
    expect(margarita?.barMixers?.[0]?.pourRatioSource).toBe("catalog");
  });
});
