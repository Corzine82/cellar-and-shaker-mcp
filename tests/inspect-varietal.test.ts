import { describe, expect, it } from "vitest";
import { VARIETAL_COUNT, VARIETALS } from "../src/data/varietals.js";
import { WINE_STYLES } from "../src/data/wine-styles.js";
import { inspectVarietal, VarietalLookupError } from "../src/engines/varietal.js";

const FIRST_EIGHT_WHITES = [
  "Chardonnay",
  "Sauvignon Blanc",
  "Riesling",
  "Pinot Grigio",
  "Albariño",
  "Chenin Blanc",
  "Gewürztraminer",
  "Viognier",
];

describe("inspect_varietal", () => {
  it("ships a curated set of about 75–85 grapes and styles", () => {
    expect(VARIETAL_COUNT).toBeGreaterThanOrEqual(75);
    expect(VARIETAL_COUNT).toBeLessThanOrEqual(85);
  });

  it("covers sommelier staples that were missing from the first catalog", () => {
    const ids = new Set(VARIETALS.map((entry) => entry.id));
    for (const id of [
      "petit-verdot",
      "petite-sirah",
      "carmenere",
      "mourvedre",
      "carignan",
      "cinsault",
      "tannat",
      "pinotage",
      "cotes-du-rhone",
      "chateauneuf-du-pape",
      "barbera",
      "dolcetto",
      "montepulciano",
      "aglianico",
      "nero-davola",
      "amarone",
      "valpolicella",
      "mencia",
      "touriga-nacional",
      "blaufrankisch",
      "zweigelt",
      "xinomavro",
      "assyrtiko",
      "gruner-veltliner",
      "torrontes",
      "marsanne",
      "roussanne",
      "vermentino",
      "fiano",
      "gavi",
      "pinot-blanc",
      "semillon",
      "muscadet",
      "picpoul",
      "furmint",
      "tokaji",
      "sauternes",
      "port",
      "fino-sherry",
      "oloroso-sherry",
      "pedro-ximenez",
      "madeira",
      "lambrusco",
      "cava",
      "prosecco",
      "cremant",
    ]) {
      expect(ids.has(id)).toBe(true);
    }
  });

  it("maps every catalog entry to a pairing style", () => {
    const styleIds = new Set(WINE_STYLES.map((style) => style.id));
    for (const entry of VARIETALS) {
      expect(styleIds.has(entry.pairingStyleId)).toBe(true);
    }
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

  it("resolves Petit Verdot and common aliases", () => {
    expect(inspectVarietal({ query: "Petit Verdot" }).profile.id).toBe("petit-verdot");
    expect(inspectVarietal({ query: "PV" }).profile.id).toBe("petit-verdot");
    expect(inspectVarietal({ query: "PS" }).profile.id).toBe("petite-sirah");
    expect(inspectVarietal({ query: "Durif" }).profile.id).toBe("petite-sirah");
    expect(inspectVarietal({ query: "Monastrell" }).profile.id).toBe("mourvedre");
    expect(inspectVarietal({ query: "Cab Franc" }).profile.id).toBe("cabernet-franc");
    expect(inspectVarietal({ query: "Sav Blanc" }).profile.id).toBe("sauvignon-blanc");
    expect(inspectVarietal({ query: "GSM" }).profile.id).toBe("cotes-du-rhone");
    expect(inspectVarietal({ query: "Gruner" }).profile.id).toBe("gruner-veltliner");
    expect(inspectVarietal({ query: "CdP" }).profile.id).toBe("chateauneuf-du-pape");
  });

  it("resolves minor typos and records matchedFrom", () => {
    const petite = inspectVarietal({ query: "Petite Verdot" });
    expect(petite.profile.id).toBe("petit-verdot");
    expect(petite.matchedFrom).toMatch(/Petite Verdot/);
    expect(petite.matchedFrom).toMatch(/Petit Verdot/);

    const cab = inspectVarietal({ query: "Cabernet Sauvigon" });
    expect(cab.profile.id).toBe("cabernet-sauvignon");
    expect(cab.matchedFrom).toMatch(/Cabernet Sauvigon/);

    const syrah = inspectVarietal({ query: "Syra" });
    expect(syrah.profile.id).toBe("syrah");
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

  it("returns genuinely close suggestions for unknown queries", () => {
    try {
      inspectVarietal({ query: "xyzzy-not-a-grape" });
      throw new Error("expected lookup to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(VarietalLookupError);
      const suggestions = (error as VarietalLookupError).suggestions;
      expect(suggestions.length).toBeGreaterThan(0);
      expect(suggestions).not.toEqual(FIRST_EIGHT_WHITES);
    }

    try {
      const resolved = inspectVarietal({ query: "Verdotte" });
      expect(resolved.profile.id).toBe("petit-verdot");
    } catch (error) {
      expect(error).toBeInstanceOf(VarietalLookupError);
      const suggestions = (error as VarietalLookupError).suggestions;
      expect(suggestions[0]).toBe("Petit Verdot");
      expect(suggestions).not.toEqual(FIRST_EIGHT_WHITES);
    }
  });
});
