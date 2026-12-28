import { describe, expect, it } from "vitest";
import { INGREDIENT_COUNT } from "../src/data/ingredients.js";
import { balanceCocktail, METHOD_DILUTION } from "../src/engines/cocktail.js";
import { ML_PER_OZ, round } from "../src/lib/units.js";

describe("balance_cocktail", () => {
  it("includes a lookup table of 50+ bar ingredients", () => {
    expect(INGREDIENT_COUNT).toBe(105);
  });

  it("balances a classic Daiquiri as a sour", () => {
    const result = balanceCocktail({
      method: "shaken",
      style: "sour",
      ingredients: [
        { name: "white rum", amount: 2, unit: "oz" },
        { name: "lime juice", amount: 0.75, unit: "oz" },
        { name: "simple syrup (1:1)", amount: 0.75, unit: "oz" },
      ],
    });

    const undilutedOz = 3.5;
    const expectedFinalOz = undilutedOz * (1 + METHOD_DILUTION.shaken);
    expect(result.finalVolumeMl).toBeCloseTo(expectedFinalOz * ML_PER_OZ, 1);
    expect(result.finalAbvPercent).toBeGreaterThan(15);
    expect(result.finalAbvPercent).toBeLessThan(20);
    expect(result.finalAcidPercent).toBeGreaterThan(0.7);
    expect(result.sugarToAcidRatio).toBeGreaterThan(7);
    expect(result.sugarToAcidRatio).toBeLessThan(12);
    expect(result.imbalances).toEqual([]);
  });

  it("balances a Negroni as spirit-forward", () => {
    const result = balanceCocktail({
      method: "stirred",
      style: "spirit-forward",
      ingredients: [
        { name: "gin", amount: 1, unit: "oz" },
        { name: "campari", amount: 1, unit: "oz" },
        { name: "sweet vermouth", amount: 1, unit: "oz" },
      ],
    });

    expect(result.finalAbvPercent).toBeGreaterThan(20);
    expect(result.finalAbvPercent).toBeLessThan(26);
    expect(result.finalSugarPercent).toBeGreaterThan(8);
    expect(result.finalAcidPercent).toBeLessThan(0.4);
    expect(result.dilutionRatio).toBe(METHOD_DILUTION.stirred);
  });

  it("balances a Margarita as a daisy", () => {
    const result = balanceCocktail({
      method: "shaken",
      style: "daisy",
      ingredients: [
        { name: "tequila blanco", amount: 2, unit: "oz" },
        { name: "cointreau", amount: 1, unit: "oz" },
        { name: "lime juice", amount: 1, unit: "oz" },
      ],
    });

    expect(result.style).toBe("daisy");
    expect(result.finalAbvPercent).toBeGreaterThan(16);
    expect(result.finalAbvPercent).toBeLessThan(24);
    expect(result.finalAcidPercent).toBeGreaterThan(0.8);
    expect(result.ingredients[1]?.matchedName).toBe("Cointreau");
  });

  it("scales a batch and reports pre-dilution water", () => {
    const result = balanceCocktail({
      method: "shaken",
      style: "sour",
      servings: 8,
      ingredients: [
        { name: "gin", amount: 2, unit: "oz" },
        { name: "lemon juice", amount: 0.75, unit: "oz" },
        { name: "simple syrup", amount: 0.75, unit: "oz" },
      ],
    });

    expect(result.batch).toBeDefined();
    expect(result.batch?.scaledIngredients[0]?.amount).toBe(16);
    expect(result.batch?.preDilutionWaterMl).toBeCloseTo(result.dilutionWaterMl * 8, 1);
    expect(result.batch?.preDilutionWaterOz).toBeGreaterThan(0);
  });

  it("flags a too-sweet sour and suggests cutting syrup", () => {
    const result = balanceCocktail({
      method: "shaken",
      style: "sour",
      ingredients: [
        { name: "gin", amount: 2, unit: "oz" },
        { name: "lemon juice", amount: 0.5, unit: "oz" },
        { name: "simple syrup", amount: 1.5, unit: "oz" },
      ],
    });

    expect(result.imbalances.join(" ")).toMatch(/sweet/i);
    expect(result.adjustments.join(" ")).toMatch(/syrup|citrus/i);
  });

  it("accepts milliliters and chemistry overrides", () => {
    const result = balanceCocktail({
      method: "built",
      ingredients: [
        { name: "house bitter xyz", amount: 60, unit: "ml", abv: 28, sugarPercent: 20, acidPercent: 0.2 },
        { name: "soda water", amount: 90, unit: "ml" },
      ],
    });
    expect(result.ingredients[0]?.source).toBe("override");
    expect(result.finalAbvPercent).toBeGreaterThan(5);
    expect(round(result.undilutedVolumeMl, 0)).toBe(150);
  });

  it("accepts dash and barspoon units", () => {
    const result = balanceCocktail({
      method: "stirred",
      style: "spirit-forward",
      ingredients: [
        { name: "bourbon", amount: 2, unit: "oz" },
        { name: "simple syrup (1:1)", amount: 1, unit: "barspoon" },
        { name: "Angostura bitters", amount: 2, unit: "dash" },
      ],
    });
    expect(result.ingredients[1]?.amountMl).toBeCloseTo(5, 2);
    expect(result.ingredients[2]?.amountMl).toBeGreaterThan(1);
    expect(result.ingredients[2]?.amountMl).toBeLessThan(3);
  });

  it("maps cocktail style aliases onto the canonical targets", () => {
    const daiquiri = balanceCocktail({
      method: "shaken",
      style: "daiquiri",
      ingredients: [
        { name: "white rum", amount: 2, unit: "oz" },
        { name: "lime juice", amount: 0.75, unit: "oz" },
        { name: "simple syrup (1:1)", amount: 0.75, unit: "oz" },
      ],
    });
    expect(daiquiri.style).toBe("sour");

    const negroni = balanceCocktail({
      method: "stirred",
      style: "negroni",
      ingredients: [
        { name: "gin", amount: 1, unit: "oz" },
        { name: "campari", amount: 1, unit: "oz" },
        { name: "sweet vermouth", amount: 1, unit: "oz" },
      ],
    });
    expect(negroni.style).toBe("spirit-forward");
  });

  it("does not flag a displayed boundary value as outside the range", () => {
    const result = balanceCocktail({
      method: "shaken",
      style: "sour",
      ingredients: [
        { name: "gin", amount: 2, unit: "oz", abv: 40, sugarPercent: 0, acidPercent: 0 },
        { name: "acid bomb", amount: 1, unit: "oz", abv: 0, sugarPercent: 0, acidPercent: 4.485 },
      ],
    });
    expect(result.finalAcidPercent).toBe(1.15);
    expect(result.imbalances.join(" ")).not.toMatch(/too tart: 1.15% acid is above/i);
  });
});

