/**
 * Near-miss matching for model numbers, brands and product names. Fuzzy evidence can never make a
 * match "Recalled": that needs an exact UPC, or an exact model number plus brand (see matcher.ts).
 */

/** Score at or above which a fuzzy match is "Very likely recalled". */
export const LIKELY_MIN_SCORE = 90;
/** Score at or above which a fuzzy match is "Possible recall". Below it nothing is shown. */
export const FUZZY_MIN_SCORE = 60;

/**
 * A suffix variant (IPDUO60 vs IPDUO60V2) is often the redesigned, fixed product, so it scores like
 * one edit: calibration on the real index put 2,140 of 4,604 "…V2" siblings at 90+ when it scored 45.
 */
export const MODEL_POINTS = { lookalike: 45, suffix: 30, edit: 30 } as const;
export const BRAND_POINTS = { exact: 25, joined: 25, typo: 20 } as const;
export const NAME_MAX_POINTS = 25;
export const PENALTY = { otherModel: 40, otherUpc: 40, old: 15 } as const;

/** Optimal string alignment (Damerau-Levenshtein) distance; returns max + 1 once it is clearly larger. */
export function editDistance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        v = Math.min(v, prev2[j - 2]! + 1);
      cur.push(v);
      rowMin = Math.min(rowMin, v);
    }
    if (rowMin > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[b.length]!;
}

/** Characters that are easy to mistype or misread for each other in model numbers. */
const LOOKALIKE = ['0O', '1IL', '5S', '8B'];
const group = (c: string) => LOOKALIKE.findIndex((g) => g.includes(c));

export type ModelSimilarity = { points: number; kind: 'lookalike' | 'suffix' | 'edit' };

/**
 * How close two normalised model numbers are (A-Z0-9 only). Null when they are equal (an exact
 * match, handled elsewhere) or not close.
 * - one look-alike character (0/O, 1/I/L, 5/S, 8/B): IPDU060 vs IPDUO60
 * - a missing or extra suffix that starts with a letter: IPDUO60 vs IPDUO60V2 (scored low)
 * - one other edit, for models of 5+ characters: AF101 vs AF161
 */
export function modelSimilarity(page: string, recall: string): ModelSimilarity | null {
  if (page === recall) return null;
  if (page.length === recall.length) {
    const diffs = [...page].flatMap((c, i) => (c === recall[i] ? [] : [i]));
    if (diffs.length === 1) {
      const g = group(page[diffs[0]!]!);
      if (g >= 0 && g === group(recall[diffs[0]!]!))
        return { points: MODEL_POINTS.lookalike, kind: 'lookalike' };
    }
  }
  const [short, long] = page.length < recall.length ? [page, recall] : [recall, page];
  const extra = long.slice(short.length);
  if (short.length >= 5 && extra.length <= 3 && long.startsWith(short) && /^[A-Z]/.test(extra))
    return { points: MODEL_POINTS.suffix, kind: 'suffix' };
  if (short.length >= 5 && editDistance(page, recall, 1) === 1)
    return { points: MODEL_POINTS.edit, kind: 'edit' };
  return null;
}

/** Possible spellings of a model within one edit or a short suffix, for index lookups. */
export function deletions(s: string): string[] {
  const out = new Set<string>();
  for (let i = 0; i < s.length; i++) out.add(s.slice(0, i) + s.slice(i + 1));
  return [...out];
}

/**
 * Brand points when the brand is not an exact phrase match: written joined or split
 * ("InstantPot" vs "Instant Pot"), or with one typo for brands of 5+ letters.
 */
export function fuzzyBrandPoints(recallBrands: string[][], pageWords: string[]): number {
  const cands = new Set<string>();
  for (let i = 0; i < pageWords.length; i++) {
    for (let n = 1; n <= 3 && i + n <= pageWords.length; n++)
      cands.add(pageWords.slice(i, i + n).join(''));
  }
  let best = 0;
  for (const b of recallBrands) {
    const joined = b.join('');
    if (cands.has(joined)) return BRAND_POINTS.joined;
    if (joined.length >= 5 && [...cands].some((c) => editDistance(c, joined, 1) <= 1))
      best = BRAND_POINTS.typo;
  }
  return best;
}

/** Small hand-made synonym list: each variant is rewritten to the group's first phrase. */
const SYNONYMS: string[][] = [
  ['pressure cooker', 'multi cooker', 'multicooker', 'multi-cooker', 'electric pressure cooker'],
  ['space heater', 'electric heater', 'portable heater', 'room heater', 'heater fan'],
  ['power bank', 'portable charger', 'battery pack', 'battery bank'],
  ['high chair', 'highchair', 'feeding chair'],
  ['dresser', 'chest of drawers', 'drawer chest'],
  ['stroller', 'pram', 'pushchair', 'buggy'],
  ['ebike', 'e-bike', 'electric bike', 'electric bicycle'],
  ['air fryer', 'airfryer'],
  ['bassinet', 'baby sleeper', 'sleeper bassinet'],
  ['ceiling fan', 'ceiling light fan'],
];
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ -]/g, '[ -]?');
const SYN_RE = SYNONYMS.map((g) => ({
  to: g[0]!,
  re: new RegExp(`\\b(?:${g.slice(1).map(esc).join('|')})\\b`, 'gi'),
}));
export const canonical = (text: string): string =>
  SYN_RE.reduce((t, { to, re }) => t.replace(re, to), text);

/**
 * Share of a recalled product's name words found on the page, as 0–25 points. Words of 5+ letters
 * may have one typo; shorter words must be exact. Each product name is tried; the best counts.
 */
export function namePoints(
  recallNames: string[][],
  pageWords: string[],
  ignore: ReadonlySet<string>,
): number {
  const page = new Set(pageWords);
  const long = pageWords.filter((w) => w.length >= 5);
  let best = 0;
  for (const name of recallNames) {
    const want = [...new Set(name)].filter((w) => !ignore.has(w) && !/\d/.test(w));
    if (want.length === 0) continue;
    const hits = want.filter(
      (w) => page.has(w) || (w.length >= 5 && long.some((p) => editDistance(p, w, 1) <= 1)),
    ).length;
    best = Math.max(best, hits / want.length);
  }
  return Math.round(best * NAME_MAX_POINTS);
}
