import { describe, expect, it } from "vitest";
import { VARIETALS } from "../src/data/varietals.js";
import { findBestMatch, rankClosest, scoreNameMatch } from "../src/lib/fuzzy.js";

describe("fuzzy matching", () => {
  it("normalizes accents and punctuation", () => {
    expect(scoreNameMatch("Albariño", "Albarino")).toBe(100);
    expect(scoreNameMatch("Châteauneuf-du-Pape", "Chateauneuf du Pape")).toBe(100);
  });

  it("ranks Petit Verdot first for a near-miss query", () => {
    const ranked = rankClosest("Petite Verdot", VARIETALS, 5);
    expect(ranked[0]?.item.id).toBe("petit-verdot");
    expect(findBestMatch("Petite Verdot", VARIETALS)?.item.id).toBe("petit-verdot");
  });

  it("does not treat the first catalog entries as default suggestions", () => {
    const ranked = rankClosest("xyzzy-not-a-grape", VARIETALS, 8).map((hit) => hit.item.name);
    expect(ranked).not.toEqual(VARIETALS.slice(0, 8).map((entry) => entry.name));
  });
});
