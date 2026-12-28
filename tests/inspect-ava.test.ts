import { describe, expect, it } from "vitest";
import { catalogCounts, loadAvaVarietals, loadAvas, resolveDataDir } from "../src/data/catalog.js";
import { VARIETALS } from "../src/data/varietals.js";
import { AvaLookupError, inspectAva } from "../src/engines/ava.js";

describe("inspect_ava", () => {
  it("loads all 281 official TTB AVAs from the local data directory", () => {
    expect(resolveDataDir()).toMatch(/data$/);
    const counts = catalogCounts();
    expect(counts.avas).toBe(281);
    expect(counts.avaVarietals).toBe(195);
    expect(counts.wineryWines).toBe(320);
    expect(counts.wineries).toBe(17925);
    expect(loadAvas().filter((ava) => ava.curated)).toHaveLength(48);
    expect(loadAvas().filter((ava) => !ava.curated)).toHaveLength(233);
  });

  it("returns full Napa Valley details with TTB metadata, varietals, wineries, and wines", () => {
    const result = inspectAva({ query: "Napa Valley" });
    expect(result.mode).toBe("detail");
    if (result.mode !== "detail") return;

    expect(result.ava.id).toBe("napa-valley");
    expect(result.ava.curated).toBe(true);
    expect(result.ava.cfrSection).toBe("27 CFR 9.23");
    expect(result.ava.climate).toMatch(/Mediterranean/i);
    expect(result.ava.establishedYear).toBe(1981);
    expect(result.ava.parentAva).toBe("North Coast");
    expect(result.ava.states).toEqual(["CA"]);
    expect(result.varietals.some((link) => link.varietalId === "cabernet-sauvignon")).toBe(true);
    expect(result.varietals.find((link) => link.varietalId === "cabernet-sauvignon")?.inspectVarietalId).toBe(
      "cabernet-sauvignon",
    );
    expect(result.featuredWineries.length).toBeGreaterThan(0);
    expect(result.featuredWineries.every((winery) => winery.isFeatured && winery.avaId === "napa-valley")).toBe(true);
    expect(result.wineryCount).toBeGreaterThan(result.featuredWineries.length);
    expect(result.wineries.length).toBeGreaterThan(0);
    expect(result.notableWines.length).toBeGreaterThan(0);
    expect(result.notableWines.every((wine) => wine.avaId === "napa-valley")).toBe(true);
  });

  it("resolves aliases, aka names, and CFR sections", () => {
    const russian = inspectAva({ query: "Russian River" });
    const rita = inspectAva({ query: "Santa Rita Hills" });
    const willamette = inspectAva({ query: "Willamette" });
    const mendocino = inspectAva({ query: "Mendocino Ridge" });
    const veeder = inspectAva({ query: "Mount Veeder" });
    const cfr = inspectAva({ query: "27 CFR 9.23" });
    expect(russian.mode).toBe("detail");
    expect(rita.mode).toBe("detail");
    expect(willamette.mode).toBe("detail");
    expect(mendocino.mode).toBe("detail");
    expect(veeder.mode).toBe("detail");
    expect(cfr.mode).toBe("detail");
    if (russian.mode === "detail") expect(russian.ava.id).toBe("russian-river-valley");
    if (rita.mode === "detail") expect(rita.ava.id).toBe("sta-rita-hills");
    if (willamette.mode === "detail") expect(willamette.ava.id).toBe("willamette-valley");
    if (mendocino.mode === "detail") {
      expect(mendocino.ava.id).toBe("mendocino-ridge");
      expect(mendocino.ava.name).toBe("Mendocino Coast Ridge");
      expect(mendocino.ava.aka).toContain("Mendocino Ridge");
    }
    if (veeder.mode === "detail") {
      expect(veeder.ava.id).toBe("mount-veeder");
      expect(veeder.ava.name).toBe("Mt. Veeder");
      expect(veeder.ava.aka).toContain("Mount Veeder");
    }
    if (cfr.mode === "detail") expect(cfr.ava.id).toBe("napa-valley");
  });

  it("returns official TTB metadata for non-curated AVAs", () => {
    const conneaut = inspectAva({ query: "Conneaut Creek" });
    const alexandria = inspectAva({ query: "Alexandria Lakes" });
    expect(conneaut.mode).toBe("detail");
    expect(alexandria.mode).toBe("detail");
    if (conneaut.mode === "detail") {
      expect(conneaut.ava.id).toBe("conneaut-creek");
      expect(conneaut.ava.curated).toBe(false);
      expect(conneaut.ava.cfrSection).toBe("27 CFR 9.302");
      expect(conneaut.ava.states).toEqual(["OH"]);
      expect(conneaut.ava.counties).toContain("Ashtabula");
      expect(conneaut.ava.climate).toBeNull();
      expect(conneaut.varietals).toEqual([]);
    }
    if (alexandria.mode === "detail") {
      expect(alexandria.ava.id).toBe("alexandria-lakes");
      expect(alexandria.ava.curated).toBe(false);
      expect(alexandria.ava.states).toEqual(["MN"]);
    }
  });

  it("searches AVAs by state, county, CFR, macro region, varietal, and keyword", () => {
    const oregon = inspectAva({ state: "Oregon", limit: 281 });
    expect(oregon.mode).toBe("search");
    if (oregon.mode === "search") {
      expect(oregon.total).toBeGreaterThan(0);
      expect(oregon.avas.every((ava) => ava.states.includes("OR"))).toBe(true);
      expect(oregon.avas.some((ava) => ava.id === "willamette-valley")).toBe(true);
      expect(oregon.avas.some((ava) => ava.id === "columbia-gorge")).toBe(true);
    }

    const ohio = inspectAva({ state: "OH", county: "Ashtabula", limit: 281 });
    expect(ohio.mode).toBe("search");
    if (ohio.mode === "search") {
      expect(ohio.avas.some((ava) => ava.id === "conneaut-creek")).toBe(true);
    }

    const cfr = inspectAva({ cfrSection: "9.302" });
    expect(cfr.mode).toBe("search");
    if (cfr.mode === "search") {
      expect(cfr.avas.some((ava) => ava.id === "conneaut-creek")).toBe(true);
    }

    const pinot = inspectAva({ varietal: "Pinot Noir", macroRegion: "Pacific Northwest", limit: 281 });
    expect(pinot.mode).toBe("search");
    if (pinot.mode === "search") {
      expect(pinot.avas.some((ava) => ava.id === "dundee-hills")).toBe(true);
      expect(pinot.avas.every((ava) => ava.macroRegion === "Pacific Northwest")).toBe(true);
    }

    const limestone = inspectAva({ keyword: "limestone", limit: 281 });
    expect(limestone.mode).toBe("search");
    if (limestone.mode === "search") {
      expect(limestone.avas.some((ava) => ava.id === "adelaida-district")).toBe(true);
    }
  });

  it("includes multi-state AVAs when filtering by either state", () => {
    const gorge = inspectAva({ query: "Columbia Gorge" });
    expect(gorge.mode).toBe("detail");
    if (gorge.mode === "detail") {
      expect(gorge.ava.multiState).toBe(true);
      expect(gorge.ava.states).toEqual(expect.arrayContaining(["OR", "WA"]));
      expect(gorge.wineryCount).toBeGreaterThan(0);
    }

    const washington = inspectAva({ state: "WA", keyword: "Columbia Gorge" });
    expect(washington.mode).toBe("search");
    if (washington.mode === "search") {
      expect(washington.avas.some((ava) => ava.id === "columbia-gorge")).toBe(true);
    }
  });

  it("returns closest-match suggestions for unknown AVA queries", () => {
    try {
      inspectAva({ query: "xyzzy-not-an-ava" });
      throw new Error("expected lookup to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(AvaLookupError);
      expect((error as AvaLookupError).suggestions.length).toBeGreaterThan(0);
    }
  });

  it("ties catalog varietal ids to inspect_varietal when the grape exists", () => {
    const catalogIds = new Set(VARIETALS.map((entry) => entry.id));
    for (const link of loadAvaVarietals()) {
      if (catalogIds.has(link.varietalId)) {
        expect(link.inspectVarietalId).toBe(link.varietalId);
      } else {
        expect(link.inspectVarietalId).toBeNull();
      }
    }
  });
});
