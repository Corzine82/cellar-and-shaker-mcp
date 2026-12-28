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

  it("ranks unknown-ingredient suggestions by similarity instead of catalog order", () => {
    const result = swapBarIngredient({ ingredient: "chartreuse verte" });
    if (result.matchedIngredient) {
      expect(result.matchedIngredient).toMatch(/Chartreuse/i);
      return;
    }
    expect(result.suggestions[0]).toMatch(/Chartreuse/i);
    expect(result.suggestions.slice(0, 3)).not.toEqual([
      "Green Chartreuse",
      "Yellow Chartreuse",
      "Cointreau / Triple Sec",
    ]);
  });

  it("suggests close bottles for a misspelled ingredient", () => {
    const result = swapBarIngredient({ ingredient: "campari bitter" });
    if (result.matchedIngredient) {
      expect(result.matchedIngredient).toBe("Campari");
      return;
    }
    expect(result.suggestions[0]).toBe("Campari");
  });

  it("covers Kahlúa and coffee liqueur with practical stand-ins", () => {
    const result = swapBarIngredient({
      ingredient: "Kahlúa",
      cocktailContext: "Espresso Martini",
    });
    expect(result.matchedIngredient).toMatch(/Kahlúa|coffee liqueur/i);
    const substitutes = result.substitutions.map((option) => option.substitute).join(" ");
    expect(substitutes).toMatch(/Mr Black/i);
    expect(substitutes).toMatch(/Tia Maria/i);
    expect(substitutes).toMatch(/espresso/i);
    expect(result.notes.join(" ")).toMatch(/Espresso Martini/i);
  });

  it("ranks unmatched fallback suggestions by category relevance", () => {
    const result = swapBarIngredient({ ingredient: "mystery amaro xyz" });
    expect(result.matchedIngredient).toBeNull();
    expect(result.suggestions.slice(0, 3).join(" ")).toMatch(/Amaro|Averna|Fernet|Cynar|Montenegro|Nonino/i);
  });
});

