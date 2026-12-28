import { describe, expect, it } from "vitest";
import { searchWineries, WineryLookupError } from "../src/engines/wineries.js";

describe("search_wineries", () => {
  it("finds a winery by name and returns linked notable wines", () => {
    const result = searchWineries({ query: "Adelaida Cellars" });
    expect(result.total).toBeGreaterThan(0);
    const hit = result.wineries.find((winery) => winery.id === "adelaida-cellars-inc-ca");
    expect(hit).toBeDefined();
    expect(hit?.avaId).toBe("adelaida-district");
    expect(hit?.avaName).toBe("Adelaida District");
    expect(hit?.wines.some((wine) => wine.name === "HMR Estate Pinot Noir")).toBe(true);
    expect(hit?.wines[0]?.qualityTier).toMatch(/value|reserve|flagship/);
  });

  it("finds a winery by TTB permit number and legal or trade name", () => {
    const byPermit = searchWineries({ query: "CA-W-2198" });
    expect(byPermit.wineries.some((winery) => winery.id === "adelaida-cellars-inc-ca")).toBe(true);

    const byName = searchWineries({ query: "Beringer Vineyards" });
    expect(byName.wineries.some((winery) => winery.name === "Beringer Vineyards")).toBe(true);
  });

  it("filters by city, state, AVA, and featured_only", () => {
    const city = searchWineries({ city: "Paso Robles", limit: 50 });
    expect(city.total).toBeGreaterThan(0);
    expect(city.wineries.every((winery) => (winery.city ?? "").toLowerCase().includes("paso robles"))).toBe(true);

    const oregon = searchWineries({ state: "Oregon", featuredOnly: true, limit: 50 });
    expect(oregon.total).toBeGreaterThan(0);
    expect(oregon.wineries.every((winery) => winery.state === "OR" && winery.isFeatured)).toBe(true);

    const napa = searchWineries({ ava: "Napa Valley", featuredOnly: true, limit: 50 });
    expect(napa.total).toBeGreaterThan(0);
    expect(napa.wineries.every((winery) => winery.avaId === "napa-valley" && winery.isFeatured)).toBe(true);
    expect(napa.wineries.some((winery) => winery.name === "Beringer Vineyards")).toBe(true);

    const veeder = searchWineries({ ava: "Mount Veeder", limit: 50 });
    expect(veeder.total).toBeGreaterThan(0);
    expect(veeder.wineries.every((winery) => winery.avaId === "mount-veeder")).toBe(true);
    expect(veeder.wineries.every((winery) => winery.avaName === "Mt. Veeder")).toBe(true);
  });

  it("paginates with limit, offset, and total", () => {
    const first = searchWineries({ state: "CA", featuredOnly: true, limit: 5, offset: 0 });
    const second = searchWineries({ state: "CA", featuredOnly: true, limit: 5, offset: 5 });
    expect(first.total).toBeGreaterThan(5);
    expect(first.wineries).toHaveLength(5);
    expect(second.wineries).toHaveLength(5);
    expect(first.wineries.map((winery) => winery.id)).not.toEqual(second.wineries.map((winery) => winery.id));
    expect(first.limit).toBe(5);
    expect(second.offset).toBe(5);
  });

  it("rejects an unknown AVA filter", () => {
    expect(() => searchWineries({ ava: "not-a-real-ava-xyz" })).toThrow(WineryLookupError);
  });
});
