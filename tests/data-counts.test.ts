import { describe, expect, it } from "vitest";
import { INGREDIENT_COUNT } from "../src/data/ingredients.js";
import { SUBSTITUTION_COUNT } from "../src/data/substitutions.js";
import { VARIETAL_COUNT } from "../src/data/varietals.js";
import { WINE_STYLES } from "../src/data/wine-styles.js";

describe("curated datasets", () => {
  it("meets the documented coverage targets", () => {
    expect(VARIETAL_COUNT).toBeGreaterThanOrEqual(75);
    expect(VARIETAL_COUNT).toBeLessThanOrEqual(85);
    expect(INGREDIENT_COUNT).toBeGreaterThanOrEqual(50);
    expect(SUBSTITUTION_COUNT).toBeGreaterThanOrEqual(25);
    expect(WINE_STYLES.length).toBeGreaterThanOrEqual(20);
  });
});
