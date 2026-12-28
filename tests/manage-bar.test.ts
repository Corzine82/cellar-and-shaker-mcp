import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { catalogCounts } from "../src/data/catalog.js";
import { BarLookupError, manageBar, readBar } from "../src/engines/bar.js";
import { findCocktails } from "../src/engines/find-cocktails.js";

describe("manage_bar", () => {
  it("ships the curated cocktail catalog", () => {
    expect(catalogCounts().cocktails).toBe(63);
    expect(catalogCounts().barIngredients).toBe(105);
  });

  it("handles a missing file, then adds, lists, matches, and removes bar items", async () => {
    const dir = await mkdtemp(join(tmpdir(), "bar-"));
    const barPath = join(dir, "nested", "bar.json");

    const empty = (await manageBar({ action: "list" }, barPath)) as { itemCount: number };
    expect(empty.itemCount).toBe(0);
    expect(await readBar(barPath)).toEqual({ version: 1, items: [] });

    const gin = (await manageBar(
      { action: "add", item: { name: "London dry gin", category: "spirit", brand: "Beefeater", quantity: 1 } },
      barPath,
    )) as { item: { id: string; ingredientId?: string } };
    expect(gin.item.ingredientId).toBe("gin");
    await manageBar(
      { action: "add", item: { name: "Campari", category: "liqueur", quantity: 1 } },
      barPath,
    );
    await manageBar(
      { action: "add", item: { name: "sweet vermouth", category: "vermouth", brand: "Carpano Antica", quantity: 1 } },
      barPath,
    );
    await manageBar(
      { action: "add", item: { name: "lime", category: "citrus", quantity: 4 } },
      barPath,
    );

    const listed = (await manageBar({ action: "list" }, barPath)) as { itemCount: number };
    expect(listed.itemCount).toBe(4);

    const spirits = (await manageBar({ action: "list", category: "spirit" }, barPath)) as {
      itemCount: number;
      items: Array<{ name: string }>;
    };
    expect(spirits.itemCount).toBe(1);
    expect(spirits.items[0]?.name).toBe("London dry gin");

    const makeable = (await manageBar({ action: "what_can_i_make" }, barPath)) as {
      catalogCount: number;
      readyToMake: Array<{ name: string; method: string; ingredients: unknown[] }>;
      oneBottleAway: Array<{ name: string; missingIngredient: string; substitutions: unknown[] }>;
      shoppingSuggestions: Array<{ ingredient: string; unlocksCount: number }>;
    };
    expect(makeable.catalogCount).toBe(63);
    expect(makeable.readyToMake.some((drink) => drink.name === "Negroni")).toBe(true);
    expect(makeable.readyToMake[0]?.ingredients.length).toBeGreaterThan(0);
    expect(makeable.oneBottleAway.some((drink) => drink.name === "Boulevardier")).toBe(true);
    const boulevardier = makeable.oneBottleAway.find((drink) => drink.name === "Boulevardier");
    expect(boulevardier?.missingIngredient).toMatch(/bourbon/i);
    expect(makeable.shoppingSuggestions.length).toBeGreaterThan(0);
    expect(makeable.shoppingSuggestions[0]?.unlocksCount).toBeGreaterThan(0);

    await manageBar({ action: "remove", itemId: gin.item.id }, barPath);
    const after = (await manageBar({ action: "list" }, barPath)) as { itemCount: number };
    expect(after.itemCount).toBe(3);

    const raw = JSON.parse(await readFile(barPath, "utf8")) as { items: unknown[] };
    expect(raw.items).toHaveLength(3);
  });

  it("updates fill level and flags low stock", async () => {
    const dir = await mkdtemp(join(tmpdir(), "bar-"));
    const barPath = join(dir, "bar.json");

    const added = (await manageBar(
      {
        action: "add",
        item: {
          name: "Campari",
          brand: "Campari",
          sealedCount: 0,
          openFill: "Full",
          bottleSizeMl: 750,
          proof: 48,
        },
      },
      barPath,
    )) as { item: { id: string; openFill?: string; abv?: number; category: string } };

    expect(added.item.category).toBe("liqueur");
    expect(added.item.openFill).toBe("Full");
    expect(added.item.abv).toBe(24);

    const updated = (await manageBar(
      { action: "update", itemId: added.item.id, item: { openFill: "1/4", sealedCount: 0 } },
      barPath,
    )) as { item: { openFill?: string; sealedCount?: number } };
    expect(updated.item.openFill).toBe("1/4");
    expect(updated.item.sealedCount).toBe(0);

    const low = (await manageBar({ action: "low_stock" }, barPath)) as {
      itemCount: number;
      items: Array<{ name: string; openFill?: string }>;
    };
    expect(low.itemCount).toBe(1);
    expect(low.items[0]?.name).toBe("Campari");

    await manageBar(
      { action: "update", itemId: added.item.id, item: { sealedCount: 1, openFill: "Low" } },
      barPath,
    );
    const restocked = (await manageBar({ action: "low_stock" }, barPath)) as { itemCount: number };
    expect(restocked.itemCount).toBe(0);
  });

  it("returns suggestions when a bar name does not match the ingredient catalog", async () => {
    const dir = await mkdtemp(join(tmpdir(), "bar-"));
    const barPath = join(dir, "bar.json");
    await expect(
      manageBar({ action: "add", item: { name: "unicorn tears shrub" } }, barPath),
    ).rejects.toBeInstanceOf(BarLookupError);
  });

  it("does not match cherry garnishes to maraschino liqueur", async () => {
    const dir = await mkdtemp(join(tmpdir(), "bar-"));
    const barPath = join(dir, "bar.json");
    type Added = {
      item: { name: string; category: string; ingredientId?: string; brand?: string };
      matchedIngredient: { id: string } | null;
    };

    const luxardo = (await manageBar(
      { action: "add", item: { name: "Luxardo cherries", brand: "Luxardo", category: "other" } },
      barPath,
    )) as Added;
    expect(luxardo.item.ingredientId).toBeUndefined();
    expect(luxardo.item.category).toBe("other");
    expect(luxardo.matchedIngredient).toBeNull();

    const cocktail = (await manageBar(
      { action: "add", item: { name: "cocktail cherries", brand: "Luxardo", category: "other" } },
      barPath,
    )) as Added;
    expect(cocktail.item.ingredientId).toBeUndefined();
    expect(cocktail.matchedIngredient).toBeNull();

    // Cherry garnish names stay garnishes even when no category is given.
    for (const name of ["Luxardo cherries", "cocktail cherries", "maraschino cherries"]) {
      const added = (await manageBar(
        { action: "add", item: { name, brand: "Luxardo" } },
        barPath,
      )) as Added;
      expect(added.item.ingredientId).not.toBe("maraschino");
      expect(added.item.ingredientId).toBeUndefined();
      expect(added.item.category).toBe("garnish");
    }

    const garnish = (await manageBar(
      { action: "add", item: { name: "Luxardo cherries", brand: "Luxardo", category: "garnish" } },
      barPath,
    )) as Added;
    expect(garnish.item.ingredientId).toBeUndefined();

    // Cherries must not make maraschino-liqueur cocktails look makeable.
    const found = await findCocktails({ query: "Last Word", maxMissing: 1 }, barPath);
    const lastWord = found.cocktails.find((entry) => entry.name === "Last Word");
    if (lastWord) {
      expect(lastWord.missingShelfBottles.some((bottle) => bottle.ingredientId === "maraschino")).toBe(true);
    }
    const raw = JSON.parse(await readFile(barPath, "utf8")) as {
      items: Array<{ ingredientId?: string }>;
    };
    expect(raw.items.every((entry) => entry.ingredientId !== "maraschino")).toBe(true);
  });

  it("still matches Luxardo maraschino liqueur", async () => {
    const dir = await mkdtemp(join(tmpdir(), "bar-"));
    const barPath = join(dir, "bar.json");
    type Added = { item: { category: string; ingredientId?: string } };

    const named = (await manageBar(
      { action: "add", item: { name: "Luxardo Maraschino" } },
      barPath,
    )) as Added;
    expect(named.item.ingredientId).toBe("maraschino");
    expect(named.item.category).toBe("liqueur");

    const branded = (await manageBar(
      { action: "add", item: { name: "Luxardo", category: "liqueur" } },
      barPath,
    )) as Added;
    expect(branded.item.ingredientId).toBe("maraschino");

    const plain = (await manageBar({ action: "add", item: { name: "maraschino liqueur" } }, barPath)) as Added;
    expect(plain.item.ingredientId).toBe("maraschino");

    const found = await findCocktails({ query: "Last Word" }, barPath);
    const lastWord = found.cocktails.find((entry) => entry.name === "Last Word");
    expect(lastWord?.missingShelfBottles.some((bottle) => bottle.ingredientId === "maraschino")).toBe(false);
  });

  it("does not match an explicit non-shelf category to a shelf bottle through the brand", async () => {
    const dir = await mkdtemp(join(tmpdir(), "bar-"));
    const barPath = join(dir, "bar.json");
    const added = (await manageBar(
      { action: "add", item: { name: "house garnish jar", brand: "Luxardo", category: "other" } },
      barPath,
    )) as { item: { ingredientId?: string; category: string }; matchedIngredient: unknown };
    expect(added.item.ingredientId).toBeUndefined();
    expect(added.item.category).toBe("other");
    expect(added.matchedIngredient).toBeNull();
  });
});
