import { describe, expect, it } from "vitest";
import { WINE_STYLES } from "../src/data/wine-styles.js";
import { pairDish, scoreStyle } from "../src/engines/pairing.js";
import type { DishInput } from "../src/types.js";

const spicyUmami: DishInput = {
  dishName: "Sichuan mapo tofu",
  proteinOrBase: "tofu and pork",
  sauceOrPrep: "chili bean sauce",
  fat: 3,
  acid: 2,
  heat: 5,
  sweetness: 1,
  umami: 5,
  weight: 3,
};

const steak: DishInput = {
  dishName: "ribeye with peppercorn sauce",
  proteinOrBase: "beef",
  sauceOrPrep: "seared, peppercorn cream",
  fat: 5,
  acid: 1,
  heat: 1,
  sweetness: 0,
  umami: 3,
  weight: 5,
};

const dessert: DishInput = {
  dishName: "mango sticky rice",
  proteinOrBase: "rice",
  sauceOrPrep: "coconut cream and mango",
  fat: 2,
  acid: 1,
  heat: 0,
  sweetness: 5,
  umami: 0,
  weight: 2,
};

describe("pair_dish", () => {
  it("warns when a high-tannin red meets a spicy, umami-heavy dish", () => {
    const cabernet = WINE_STYLES.find((style) => style.id === "cabernet");
    expect(cabernet).toBeDefined();
    const scored = scoreStyle(spicyUmami, cabernet!);
    expect(scored.clashWarnings.join(" ")).toMatch(/tannin/i);
    expect(scored.clashWarnings.join(" ")).toMatch(/chili heat|umami/i);
    expect(scored.fitScore).toBeLessThan(70);

    const result = pairDish(spicyUmami);
    expect(result.notableClashes.some((clash) => clash.styleId === "cabernet")).toBe(true);
    expect(result.matches[0]?.styleId).not.toBe("cabernet");
  });

  it("warns when a dry wine is paired with a sweet dish", () => {
    const cabernet = WINE_STYLES.find((style) => style.id === "cabernet");
    const scored = scoreStyle(dessert, cabernet!);
    expect(scored.clashWarnings.join(" ")).toMatch(/drier than the dish/i);

    const result = pairDish(dessert);
    expect(result.matches[0]?.styleName.toLowerCase()).toMatch(/sauternes|port|demi-sec|riesling/);
    expect(result.notableClashes.some((clash) => clash.clashWarnings.some((w) => /drier/.test(w)))).toBe(
      true,
    );
  });

  it("ranks a full-bodied tannic red highly for a fatty steak", () => {
    const result = pairDish(steak);
    const topIds = result.matches.map((match) => match.styleId);
    expect(topIds.some((id) => id === "cabernet" || id === "nebbiolo" || id === "syrah")).toBe(true);
    expect(result.matches[0]?.fitScore).toBeGreaterThan(70);
    expect(result.matches[0]?.servingTemp.fahrenheit).toMatch(/°F/);
    expect(result.matches[0]?.servingTemp.celsius).toMatch(/°C/);
    expect(result.matches[0]?.glassware.length).toBeGreaterThan(0);
  });

  it("honors color preference", () => {
    const result = pairDish({ ...steak, colorPreference: "white" });
    expect(result.matches.every((match) => match.color === "white")).toBe(true);
  });
});
