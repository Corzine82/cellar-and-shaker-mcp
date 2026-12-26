import { describe, expect, it } from "vitest";
import { SUBSTITUTION_COUNT } from "../src/data/substitutions.js";
import { swapBarIngredient } from "../src/engines/swap.js";

describe("swap_bar_ingredient", () => {
  it("covers about 25–30 commonly missing bottles", () => {
    expect(SUBSTITUTION_COUNT).toBeGreaterThanOrEqual(25);
  });

  it("looks up Green Chartreuse, Cointreau, and Campari with ranked swaps", () => {
    const chartreuse = swapBarIngredient({
      ingredient: "Green Chartreuse",
      cocktailContext: "Last Word",
    });
    expect(chartreuse.matchedIngredient).toBe("Green Chartreuse");
    expect(chartreuse.substitutions.length).toBeGreaterThan(0);
    expect(chartreuse.substitutions[0]?.rank).toBe(1);
    expect(chartreuse.substitutions[0]?.ratio.length).toBeGreaterThan(0);
    expect(chartreuse.notes.join(" ")).toMatch(/Last Word/i);

    const cointreau = swapBarIngredient({ ingredient: "triple sec" });
    expect(cointreau.matchedIngredient).toMatch(/Cointreau|Triple Sec/);

    const campari = swapBarIngredient({ ingredient: "Campari", cocktailContext: "Negroni" });
    expect(campari.matchedIngredient).toBe("Campari");
    expect(campari.substitutions[0]?.bartenderTip.length).toBeGreaterThan(0);
  });

  it("returns a fallback for unknown ingredients", () => {
    const result = swapBarIngredient({ ingredient: "unicorn tears shrub" });
    expect(result.matchedIngredient).toBeNull();
    expect(result.substitutions).toEqual([]);
    expect(result.suggestions.length).toBeGreaterThan(0);
    expect(result.notes.join(" ")).toMatch(/No curated substitution/i);
  });
});
