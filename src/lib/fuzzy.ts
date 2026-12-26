export function normalizeQuery(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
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

function contentTokens(value: string): string[] {
  return value.split(" ").filter((token) => token.length > 1 && !STOPWORDS.has(token));
}

export function scoreNameMatch(query: string, candidate: string): number {
  const q = normalizeQuery(query);
  const c = normalizeQuery(candidate);
  if (!q || !c) return 0;
  if (q === c) return 100;
  if (q.length >= 3 && (c.startsWith(q) || q.startsWith(c))) return 88;
  if (q.length >= 3 && (c.includes(q) || q.includes(c))) return 78;

  const qTokens = contentTokens(q);
  const cTokens = contentTokens(c);
  if (qTokens.length > 0 && cTokens.length > 0) {
    const cSet = new Set(cTokens);
    const overlap = qTokens.filter((token) => cSet.has(token)).length;
    if (overlap === qTokens.length) return 86;
    if (overlap > 0 && overlap / qTokens.length >= 0.67) {
      return 70;
    }
  }

  const distance = levenshtein(q, c);
  const maxLen = Math.max(q.length, c.length);
  const similarity = 1 - distance / maxLen;
  if (similarity >= 0.78) {
    return Math.round(similarity * 70);
  }
  return 0;
}

export function findBestMatches<T extends NamedRecord>(
  query: string,
  items: readonly T[],
  limit = 5,
): FuzzyHit<T>[] {
  const hits: FuzzyHit<T>[] = [];

  for (const item of items) {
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
    if (bestScore >= 50) {
      hits.push({ item, score: bestScore, matchedOn });
    }
  }

  hits.sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name));
  return hits.slice(0, limit);
}

export function findBestMatch<T extends NamedRecord>(
  query: string,
  items: readonly T[],
): FuzzyHit<T> | undefined {
  return findBestMatches(query, items, 1)[0];
}
