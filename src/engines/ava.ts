import {
  loadAvaVarietals,
  loadAvas,
  loadWineries,
  loadWineryWines,
  type NamedAva,
} from "../data/catalog.js";
import { findBestMatch, findBestMatches, normalizeQuery, rankClosest } from "../lib/fuzzy.js";
import { lookupVarietal } from "./varietal.js";
import type { AvaRecord, AvaVarietalLink, WineryRecord, WineryWineRecord } from "../types.js";

const STATE_ALIASES: Record<string, string> = {
  al: "AL", alabama: "AL",
  ak: "AK", alaska: "AK",
  az: "AZ", arizona: "AZ",
  ar: "AR", arkansas: "AR",
  ca: "CA", california: "CA",
  co: "CO", colorado: "CO",
  ct: "CT", connecticut: "CT",
  de: "DE", delaware: "DE",
  fl: "FL", florida: "FL",
  ga: "GA", georgia: "GA",
  hi: "HI", hawaii: "HI",
  id: "ID", idaho: "ID",
  il: "IL", illinois: "IL",
  in: "IN", indiana: "IN",
  ia: "IA", iowa: "IA",
  ks: "KS", kansas: "KS",
  ky: "KY", kentucky: "KY",
  la: "LA", louisiana: "LA",
  me: "ME", maine: "ME",
  md: "MD", maryland: "MD",
  ma: "MA", massachusetts: "MA",
  mi: "MI", michigan: "MI",
  mn: "MN", minnesota: "MN",
  ms: "MS", mississippi: "MS",
  mo: "MO", missouri: "MO",
  mt: "MT", montana: "MT",
  ne: "NE", nebraska: "NE",
  nv: "NV", nevada: "NV",
  nh: "NH", "new hampshire": "NH",
  nj: "NJ", "new jersey": "NJ",
  nm: "NM", "new mexico": "NM",
  ny: "NY", "new york": "NY",
  nc: "NC", "north carolina": "NC",
  nd: "ND", "north dakota": "ND",
  oh: "OH", ohio: "OH",
  ok: "OK", oklahoma: "OK",
  or: "OR", oregon: "OR",
  pa: "PA", pennsylvania: "PA",
  ri: "RI", "rhode island": "RI",
  sc: "SC", "south carolina": "SC",
  sd: "SD", "south dakota": "SD",
  tn: "TN", tennessee: "TN",
  tx: "TX", texas: "TX",
  ut: "UT", utah: "UT",
  vt: "VT", vermont: "VT",
  va: "VA", virginia: "VA",
  wa: "WA", washington: "WA",
  wv: "WV", "west virginia": "WV",
  wi: "WI", wisconsin: "WI",
  wy: "WY", wyoming: "WY",
};

export interface InspectAvaInput {
  query?: string;
  state?: string;
  county?: string;
  cfrSection?: string;
  macroRegion?: string;
  varietal?: string;
  keyword?: string;
  limit?: number;
  offset?: number;
}

export interface AvaDetailResult {
  mode: "detail";
  query: string;
  matchedOn: string;
  matchScore: number;
  matchedFrom?: string;
  ava: AvaRecord;
  varietals: AvaVarietalLink[];
  featuredWineries: Array<WineryRecord & { avaName: string | null }>;
  wineries: Array<WineryRecord & { avaName: string | null }>;
  wineryCount: number;
  notableWines: WineryWineRecord[];
  alternatives: Array<{ name: string; score: number }>;
}

export interface AvaSearchResult {
  mode: "search";
  total: number;
  limit: number;
  offset: number;
  avas: AvaRecord[];
}

export type InspectAvaResult = AvaDetailResult | AvaSearchResult;

export class AvaLookupError extends Error {
  readonly suggestions: string[];

  constructor(query: string, suggestions: string[]) {
    super(`No AVA matched "${query}".`);
    this.name = "AvaLookupError";
    this.suggestions = suggestions;
  }
}

export function normalizeState(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const key = normalizeQuery(value);
  return STATE_ALIASES[key] ?? value.trim().toUpperCase();
}

function toPublicAva(ava: NamedAva): AvaRecord {
  const { aliases: _aliases, ...record } = ava;
  return record;
}

function avaStates(ava: NamedAva): string[] {
  if (ava.states.length > 0) return ava.states;
  return ava.state ? [ava.state] : [];
}

function keywordHaystack(ava: NamedAva): string {
  return normalizeQuery(
    [
      ava.name,
      ava.id,
      ava.ttbId,
      ava.cfrSection,
      ava.parentAva ?? "",
      ava.macroRegion ?? "",
      ava.climate ?? "",
      ava.soils ?? "",
      ava.summary ?? "",
      ava.signatureStyles ?? "",
      ava.notes ?? "",
      ava.petitioner ?? "",
      ...ava.aka,
      ...ava.states,
      ...ava.counties,
      ...ava.within,
      ...ava.contains,
    ].join(" "),
  );
}

function matchesKeyword(ava: NamedAva, keyword: string): boolean {
  const needle = normalizeQuery(keyword);
  if (!needle) return true;
  return keywordHaystack(ava).includes(needle);
}

function matchesCounty(ava: NamedAva, county: string): boolean {
  const needle = normalizeQuery(county);
  return ava.counties.some((entry) => normalizeQuery(entry).includes(needle));
}

function matchesCfr(ava: NamedAva, cfr: string): boolean {
  const needle = normalizeQuery(cfr).replace(/\s+/g, "");
  const section = normalizeQuery(ava.cfrSection).replace(/\s+/g, "");
  const ttb = normalizeQuery(ava.ttbId).replace(/\s+/g, "");
  return section.includes(needle) || ttb === needle || needle.endsWith(ttb);
}

function resolveVarietalId(query: string): string | undefined {
  const profile = lookupVarietal(query);
  if (profile) return profile.id;
  const normalized = normalizeQuery(query).replace(/\s+/g, "-");
  return normalized || undefined;
}

function avaHasVarietal(avaId: string, varietalQuery: string): boolean {
  const varietalId = resolveVarietalId(varietalQuery);
  const needle = normalizeQuery(varietalQuery);
  return loadAvaVarietals().some((link) => {
    if (link.avaId !== avaId) return false;
    if (varietalId && (link.varietalId === varietalId || link.inspectVarietalId === varietalId)) return true;
    return normalizeQuery(link.varietalName).includes(needle) || normalizeQuery(link.varietalId).includes(needle);
  });
}

function filterAvas(input: InspectAvaInput): NamedAva[] {
  const state = normalizeState(input.state);
  const macro = input.macroRegion ? normalizeQuery(input.macroRegion) : undefined;
  const keyword = input.keyword ?? undefined;

  return loadAvas().filter((ava) => {
    if (state && !avaStates(ava).includes(state)) return false;
    if (input.county && !matchesCounty(ava, input.county)) return false;
    if (input.cfrSection && !matchesCfr(ava, input.cfrSection)) return false;
    if (macro) {
      const hay = normalizeQuery(ava.macroRegion ?? "");
      if (hay !== macro && !hay.includes(macro)) return false;
    }
    if (input.varietal && !avaHasVarietal(ava.id, input.varietal)) return false;
    if (keyword && !matchesKeyword(ava, keyword)) return false;
    return true;
  });
}

function wineriesForAva(ava: NamedAva): Array<WineryRecord & { avaName: string | null }> {
  return loadWineries()
    .filter((winery) => winery.avaId === ava.id)
    .sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) || a.name.localeCompare(b.name))
    .map((winery) => ({ ...winery, avaName: ava.name }));
}

function notableWinesForAva(avaId: string): WineryWineRecord[] {
  return loadWineryWines()
    .filter((wine) => wine.avaId === avaId)
    .sort((a, b) => a.name.localeCompare(b.name));
}

function detailFor(ava: NamedAva, query: string, matchedOn: string, matchScore: number): AvaDetailResult {
  const wineries = wineriesForAva(ava);
  const result: AvaDetailResult = {
    mode: "detail",
    query,
    matchedOn,
    matchScore,
    ava: toPublicAva(ava),
    varietals: loadAvaVarietals()
      .filter((link) => link.avaId === ava.id)
      .sort((a, b) => prominenceRank(a.prominence) - prominenceRank(b.prominence) || a.varietalName.localeCompare(b.varietalName)),
    featuredWineries: wineries.filter((winery) => winery.isFeatured),
    wineries: wineries.slice(0, 25),
    wineryCount: wineries.length,
    notableWines: notableWinesForAva(ava.id),
    alternatives: findBestMatches(query, loadAvas(), 4)
      .filter((entry) => entry.item.id !== ava.id)
      .map((entry) => ({ name: entry.item.name, score: entry.score })),
  };

  if (normalizeQuery(query) !== normalizeQuery(ava.name)) {
    result.matchedFrom = `Resolved "${query}" to ${ava.name} via "${matchedOn}".`;
  }

  return result;
}

function prominenceRank(value: AvaVarietalLink["prominence"]): number {
  if (value === "flagship") return 0;
  if (value === "primary") return 1;
  return 2;
}

function directLookup(query: string): NamedAva | undefined {
  const needle = normalizeQuery(query);
  const compact = needle.replace(/\s+/g, "");
  return loadAvas().find((ava) => {
    if (normalizeQuery(ava.id) === needle || normalizeQuery(ava.name) === needle) return true;
    if (ava.aka.some((alias) => normalizeQuery(alias) === needle)) return true;
    if (ava.aliases.some((alias) => normalizeQuery(alias) === needle)) return true;
    const cfr = normalizeQuery(ava.cfrSection).replace(/\s+/g, "");
    const ttb = normalizeQuery(ava.ttbId).replace(/\s+/g, "");
    return compact === cfr || compact === ttb || compact === `cfr${ttb}` || compact === `27cfr${ttb}`;
  });
}

export function inspectAva(input: InspectAvaInput): InspectAvaResult {
  const limit = Math.min(Math.max(input.limit ?? 20, 1), 281);
  const offset = Math.max(input.offset ?? 0, 0);
  const hasFilters = Boolean(
    input.state || input.county || input.cfrSection || input.macroRegion || input.varietal || input.keyword,
  );
  const query = input.query?.trim();

  if (query && !hasFilters) {
    const direct = directLookup(query);
    if (direct) return detailFor(direct, query, query, 100);
    const hit = findBestMatch(query, loadAvas());
    if (!hit) {
      throw new AvaLookupError(
        query,
        rankClosest(query, loadAvas(), 8).map((entry) => entry.item.name),
      );
    }
    return detailFor(hit.item, query, hit.matchedOn, hit.score);
  }

  if (query && hasFilters) {
    const direct = directLookup(query) ?? findBestMatch(query, loadAvas())?.item;
    if (direct) {
      const filtered = filterAvas(input);
      if (filtered.some((ava) => ava.id === direct.id)) {
        return detailFor(direct, query, query, 100);
      }
    }
  }

  const keyword = input.keyword ?? query;
  const matches = filterAvas({ ...input, keyword }).sort((a, b) => a.name.localeCompare(b.name));
  return {
    mode: "search",
    total: matches.length,
    limit,
    offset,
    avas: matches.slice(offset, offset + limit).map(toPublicAva),
  };
}

export function lookupAva(query: string): NamedAva | undefined {
  return directLookup(query) ?? findBestMatch(query, loadAvas())?.item;
}
