export function normalizeQuery(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function compactQuery(value: string): string {
  return normalizeQuery(value).replace(/\s+/g, "");
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  const curr = new Array<number>(b.length + 1);

  for (let i = 0; i < a.length; i += 1) {
    curr[0] = i + 1;
    for (let j = 0; j < b.length; j += 1) {
      const cost = a[i] === b[j] ? 0 : 1;
      const deletion = (prev[j + 1] ?? 0) + 1;
      const insertion = (curr[j] ?? 0) + 1;
      const substitution = (prev[j] ?? 0) + cost;
      curr[j + 1] = Math.min(deletion, insertion, substitution);
    }
    for (let j = 0; j <= b.length; j += 1) {
      prev[j] = curr[j] ?? 0;
    }
  }

  return prev[b.length] ?? b.length;
}

export interface NamedRecord {
  id: string;
  name: string;
  aliases: string[];
}

export interface FuzzyHit<T extends NamedRecord> {
  item: T;
  score: number;
  matchedOn: string;
}

const STOPWORDS = new Set(["a", "de", "the", "of", "and", "di", "du", "del", "la", "le", "da"]);

/** Minimum score required to treat a query as a resolved match. */
export const MATCH_THRESHOLD = 74;

function contentTokens(value: string): string[] {
  return value.split(" ").filter((token) => token.length > 1 && !STOPWORDS.has(token));
}

function similarityRatio(a: string, b: string): number {
  if (!a && !b) return 1;
  if (!a || !b) return 0;
  const maxLen = Math.max(a.length, b.length);
  return 1 - levenshtein(a, b) / maxLen;
}

function tokenFuzzyScore(queryTokens: string[], candidateTokens: string[]): number {
  if (queryTokens.length === 0 || candidateTokens.length === 0) return 0;

  const used = new Set<number>();
  let total = 0;

  for (const queryToken of queryTokens) {
    let best = 0;
    let bestIndex = -1;
    for (let i = 0; i < candidateTokens.length; i += 1) {
      if (used.has(i)) continue;
      const candidateToken = candidateTokens[i] ?? "";
      const ratio = similarityRatio(queryToken, candidateToken);
      if (ratio > best) {
        best = ratio;
        bestIndex = i;
      }
    }
    if (bestIndex >= 0) used.add(bestIndex);
    total += best;
  }

  const average = total / queryTokens.length;
  if (average < 0.78) return 0;
  return Math.round(68 + average * 22);
}

export function scoreNameMatch(query: string, candidate: string): number {
  const q = normalizeQuery(query);
  const c = normalizeQuery(candidate);
  if (!q || !c) return 0;
  if (q === c) return 100;

  const qCompact = compactQuery(query);
  const cCompact = compactQuery(candidate);
  if (qCompact === cCompact) return 98;

  let score = 0;

  if (q.length >= 3 && (c.startsWith(q) || q.startsWith(c))) {
    score = Math.max(score, 88);
  }
  if (qCompact.length >= 3 && (cCompact.startsWith(qCompact) || qCompact.startsWith(cCompact))) {
    score = Math.max(score, 86);
  }
  if (q.length >= 3 && (c.includes(q) || q.includes(c))) {
    score = Math.max(score, 78);
  }

  const qTokens = contentTokens(q);
  const cTokens = contentTokens(c);
  if (qTokens.length > 0 && cTokens.length > 0) {
    const cSet = new Set(cTokens);
    const overlap = qTokens.filter((token) => cSet.has(token)).length;
    if (overlap === qTokens.length) score = Math.max(score, 86);
    else if (overlap > 0 && overlap / qTokens.length >= 0.67) score = Math.max(score, 70);
    score = Math.max(score, tokenFuzzyScore(qTokens, cTokens));
  }

  const fullRatio = Math.max(similarityRatio(q, c), similarityRatio(qCompact, cCompact));
  if (fullRatio >= 0.72) {
    score = Math.max(score, Math.round(fullRatio * 92));
  } else {
    // Keep a weak ranking signal so fallback suggestions are still ordered by closeness.
    score = Math.max(score, Math.round(fullRatio * 60));
  }

  return Math.min(100, score);
}

function bestLabelScore<T extends NamedRecord>(query: string, item: T): FuzzyHit<T> {
  const labels = [item.name, item.id, ...item.aliases];
  let bestScore = 0;
  let matchedOn = item.name;
  for (const label of labels) {
    const score = scoreNameMatch(query, label);
    if (score > bestScore) {
      bestScore = score;
      matchedOn = label;
    }
  }
  return { item, score: bestScore, matchedOn };
}

export function rankClosest<T extends NamedRecord>(
  query: string,
  items: readonly T[],
  limit = 8,
): FuzzyHit<T>[] {
  return items
    .map((item) => bestLabelScore(query, item))
    .sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name))
    .slice(0, limit);
}

export function findBestMatches<T extends NamedRecord>(
  query: string,
  items: readonly T[],
  limit = 5,
): FuzzyHit<T>[] {
  return rankClosest(query, items, items.length)
    .filter((hit) => hit.score >= MATCH_THRESHOLD)
    .slice(0, limit);
}

export function findBestMatch<T extends NamedRecord>(
  query: string,
  items: readonly T[],
): FuzzyHit<T> | undefined {
  return findBestMatches(query, items, 1)[0];
}
