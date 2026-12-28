import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { manageBar, readBar } from "../src/engines/bar.js";
import { findCocktails } from "../src/engines/find-cocktails.js";

describe("find_cocktails", () => {
  it("treats pantry items as non-blocking and uses saved bar stock", async () => {
    const dir = await mkdtemp(join(tmpdir(), "find-cocktails-"));
    const barPath = join(dir, "bar.json");
    await manageBar({ action: "add", item: { name: "gin" } }, barPath);
    await manageBar({ action: "add", item: { name: "Campari" } }, barPath);
    await manageBar({ action: "add", item: { name: "sweet vermouth" } }, barPath);

    const result = await findCocktails({ maxMissing: 0, includeRecipe: true }, barPath);
    const negroni = result.cocktails.find((drink) => drink.name === "Negroni");
    expect(negroni?.ready).toBe(true);
    expect(negroni?.missingShelfCount).toBe(0);
    expect(negroni?.ingredients?.some((item) => item.ingredientId === "gin")).toBe(true);

    const paperPlane = (await findCocktails({ query: "Paper Plane" }, barPath)).cocktails[0];
    expect(paperPlane?.ready).toBe(false);
    expect(paperPlane?.missingShelfBottles.map((item) => item.ingredientId).sort()).toEqual([
      "amaro-nonino",
      "aperol",
      "bourbon",
    ]);
    expect(paperPlane?.missingPantryItems.some((item) => item.ingredientId === "lemon-juice")).toBe(true);
    expect(paperPlane?.pantryItems.every((item) => item.shelf === false)).toBe(true);
  });

  it("accepts a barItems override without writing bar.json", async () => {
    const dir = await mkdtemp(join(tmpdir(), "find-cocktails-override-"));
    const barPath = join(dir, "bar.json");
    await manageBar({ action: "add", item: { name: "gin" } }, barPath);

    const result = await findCocktails(
      {
        maxMissing: 0,
        barItems: [{ name: "gin" }, { name: "Campari" }, { name: "sweet vermouth" }],
      },
      barPath,
    );
    expect(result.source).toBe("barItems");
    expect(result.cocktails.some((drink) => drink.name === "Negroni" && drink.ready)).toBe(true);
    expect((await readBar(barPath)).items).toHaveLength(1);
  });

  it("matches orange liqueur and whiskey families, filters maxMissing, and ranks a shopping list", async () => {
    const result = await findCocktails({
      barItems: [
        { name: "blanco tequila" },
        { name: "Cointreau" },
        { name: "bourbon" },
        { name: "sweet vermouth" },
        { name: "Campari" },
      ],
      shoppingList: true,
    });

    const margarita = result.cocktails.find((drink) => drink.name === "Classic Margarita");
    expect(margarita?.ready).toBe(true);

    const maison = result.cocktails.find((drink) => drink.name === "Boulevardier");
    expect(maison?.ready).toBe(true);

    const ready = await findCocktails({
      barItems: [{ name: "blanco tequila" }, { name: "triple sec" }],
      maxMissing: 0,
      query: "Margarita",
    });
    expect(ready.cocktails.every((drink) => drink.missingShelfCount === 0)).toBe(true);
    expect(ready.cocktails.some((drink) => drink.name === "Classic Margarita")).toBe(true);

    expect(result.shoppingList?.length).toBeGreaterThan(0);
    expect(result.shoppingList?.[0]?.unlocksCount).toBeGreaterThan(0);
    const ranked = result.shoppingList ?? [];
    for (let i = 1; i < ranked.length; i += 1) {
      expect(ranked[i - 1]!.unlocksCount).toBeGreaterThanOrEqual(ranked[i]!.unlocksCount);
    }
  });

  it("sorts ready drinks first, then fewest missing shelf bottles, then classics, then A–Z", async () => {
    const result = await findCocktails({
      barItems: [{ name: "gin" }, { name: "Campari" }, { name: "sweet vermouth" }],
    });
    const names = result.cocktails.map((drink) => drink.name);
    const negroniIndex = names.indexOf("Negroni");
    const boulevardierIndex = names.indexOf("Boulevardier");
    expect(negroniIndex).toBeGreaterThanOrEqual(0);
    expect(boulevardierIndex).toBeGreaterThan(negroniIndex);

    for (let i = 1; i < result.cocktails.length; i += 1) {
      const prev = result.cocktails[i - 1]!;
      const next = result.cocktails[i]!;
      if (prev.ready !== next.ready) {
        expect(prev.ready).toBe(true);
        continue;
      }
      if (prev.missingShelfCount !== next.missingShelfCount) {
        expect(prev.missingShelfCount).toBeLessThan(next.missingShelfCount);
        continue;
      }
      if (prev.isClassic !== next.isClassic) {
        expect(prev.isClassic).toBe(true);
        continue;
      }
      expect(prev.name.localeCompare(next.name)).toBeLessThanOrEqual(0);
    }
  });
});
