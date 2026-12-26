import { describe, expect, it } from "vitest";
import { VARIETAL_COUNT } from "../src/data/varietals.js";
import { inspectVarietal, VarietalLookupError } from "../src/engines/varietal.js";

describe("inspect_varietal", () => {
  it("ships a curated set of about 35–40 grapes and styles", () => {
    expect(VARIETAL_COUNT).toBeGreaterThanOrEqual(35);
    expect(VARIETAL_COUNT).toBeLessThanOrEqual(40);
  });

  it("matches aliases such as Cab, Shiraz, and Albariño", () => {
    expect(inspectVarietal({ query: "Cab" }).profile.id).toBe("cabernet-sauvignon");
    expect(inspectVarietal({ query: "Shiraz" }).profile.id).toBe("syrah");
    expect(inspectVarietal({ query: "Albarino" }).profile.id).toBe("albarino");
    expect(inspectVarietal({ query: "Champagne" }).profile.name).toBe("Champagne");
    expect(inspectVarietal({ query: "Barolo" }).profile.id).toBe("barolo");
    expect(inspectVarietal({ query: "Chablis" }).profile.id).toBe("chablis");
    expect(inspectVarietal({ query: "Pinot Noir" }).profile.id).toBe("pinot-noir");
    expect(inspectVarietal({ query: "Riesling" }).profile.id).toBe("riesling");
    expect(inspectVarietal({ query: "Syrah" }).profile.id).toBe("syrah");
  });

  it("computes drinking-window status from vintage and quality tier", () => {
    const tooYoung = inspectVarietal({
      query: "Barolo",
      vintage: 2022,
      qualityTier: "reserve",
      currentYear: 2026,
    });
    expect(tooYoung.drinkingWindow?.status).toBe("too-young");

    const peak = inspectVarietal({
      query: "Barolo",
      vintage: 2012,
      qualityTier: "reserve",
      currentYear: 2026,
    });
    expect(peak.drinkingWindow?.ageYears).toBe(14);
    expect(peak.drinkingWindow?.status).toBe("peak");

    const past = inspectVarietal({
      query: "Prosecco",
      vintage: 2018,
      qualityTier: "everyday",
      currentYear: 2026,
    });
    expect(past.drinkingWindow?.status).toBe("past-peak");
  });

  it("throws a lookup error with suggestions for unknown queries", () => {
    expect(() => inspectVarietal({ query: "xyzzy-not-a-grape" })).toThrow(VarietalLookupError);
  });
});
