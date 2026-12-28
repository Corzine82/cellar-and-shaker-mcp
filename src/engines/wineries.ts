import { loadAvas, loadWineries, loadWineryWines } from "../data/catalog.js";
import { normalizeQuery } from "../lib/fuzzy.js";
import { lookupAva, normalizeState } from "./ava.js";
import type { WineryRecord, WineryWineRecord } from "../types.js";

export interface SearchWineriesInput {
  query?: string;
  city?: string;
  state?: string;
  ava?: string;
  featuredOnly?: boolean;
  limit?: number;
  offset?: number;
}

export interface WinerySearchHit extends WineryRecord {
  avaName: string | null;
  wines: WineryWineRecord[];
}

export interface SearchWineriesResult {
  total: number;
  limit: number;
  offset: number;
  wineries: WinerySearchHit[];
}

export class WineryLookupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WineryLookupError";
  }
}

function normalizePermit(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function matchesQuery(winery: WineryRecord, query: string): boolean {
  const needle = normalizeQuery(query);
  const permitNeedle = normalizePermit(query);
  if (normalizeQuery(winery.name).includes(needle)) return true;
  if (winery.legalName && normalizeQuery(winery.legalName).includes(needle)) return true;
  if (winery.permitNumber && normalizePermit(winery.permitNumber).includes(permitNeedle)) return true;
  return false;
}

function winesByWinery(): Map<string, WineryWineRecord[]> {
  const grouped = new Map<string, WineryWineRecord[]>();
  for (const wine of loadWineryWines()) {
    const list = grouped.get(wine.wineryId) ?? [];
    list.push(wine);
    grouped.set(wine.wineryId, list);
  }
  return grouped;
}

export function searchWineries(input: SearchWineriesInput): SearchWineriesResult {
  const limit = Math.min(Math.max(input.limit ?? 20, 1), 50);
  const offset = Math.max(input.offset ?? 0, 0);
  const state = normalizeState(input.state);
  const city = input.city ? normalizeQuery(input.city) : undefined;
  const ava = input.ava ? lookupAva(input.ava) : undefined;

  if (input.ava && !ava) {
    throw new WineryLookupError(`No AVA matched "${input.ava}".`);
  }

  const avaNames = new Map(loadAvas().map((entry) => [entry.id, entry.name]));
  const wines = winesByWinery();

  const matches = loadWineries()
    .filter((winery) => {
      if (input.query && !matchesQuery(winery, input.query)) return false;
      if (city && normalizeQuery(winery.city ?? "") !== city && !normalizeQuery(winery.city ?? "").includes(city)) {
        return false;
      }
      if (state && winery.state !== state) return false;
      if (ava && winery.avaId !== ava.id) return false;
      if (input.featuredOnly && !winery.isFeatured) return false;
      return true;
    })
    .sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) || a.name.localeCompare(b.name));

  return {
    total: matches.length,
    limit,
    offset,
    wineries: matches.slice(offset, offset + limit).map((winery) => ({
      ...winery,
      avaName: winery.avaId ? (avaNames.get(winery.avaId) ?? null) : null,
      wines: (wines.get(winery.id) ?? []).sort((a, b) => a.name.localeCompare(b.name)),
    })),
  };
}
