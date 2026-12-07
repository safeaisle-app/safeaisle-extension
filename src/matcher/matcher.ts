import type { IndexRecall } from '../recall-index/format';
import { normaliseModel, normaliseUpc } from '../recall-index/normalise';
import {
  FUZZY_MIN_SCORE,
  LIKELY_MIN_SCORE,
  PENALTY,
  BRAND_POINTS,
  canonical,
  deletions,
  fuzzyBrandPoints,
  modelSimilarity,
  namePoints,
} from './fuzzy';

/** What a site adapter (M4) reads from a product page. Every field except title is optional. */
export interface ProductInfo {
  title: string;
  brand?: string;
  /** Model or manufacturer part number, as shown on the page. */
  model?: string;
  /** UPC / EAN / GTIN, any length the page provides. */
  gtin?: string;
}

/**
 * - `recalled`: exact UPC, or exact model number plus a matching brand. Shown as "Recalled".
 *   Only exact evidence: fuzzy matching never produces this level.
 * - `likely`: a near-miss model number (score 90+), e.g. IP-DU060 for recalled IP-DUO60.
 *   Shown as "Very likely recalled: confirm the model number".
 * - `possible`: matching brand and a strong product-name match, or a weaker near-miss model
 *   (score 60–89). Shown as "Possible recall: check the model number".
 */
export type MatchLevel = 'recalled' | 'likely' | 'possible';

export const LEVEL_RANK: Record<MatchLevel, number> = { recalled: 3, likely: 2, possible: 1 };

export interface RecallMatch {
  level: MatchLevel;
  recall: IndexRecall;
  /** Why it matched, for the panel and for "Wrong match?" reports. */
  reason: 'upc' | 'model' | 'model-in-title' | 'name' | 'accessory' | 'fuzzy-model';
  /** The recalled model number that matched, if any (normalised). */
  model?: string;
  /** For fuzzy matches: the model number on the page that is close to `model` (normalised). */
  pageModel?: string;
  /** For fuzzy matches: the 0–100 confidence score. */
  score?: number;
}

/** "Possible" (name-only) matches are limited to recalls from the last this-many years. */
export const POSSIBLE_MAX_AGE_YEARS = 15;

/** Name-only matches on search and category cards need more of the title to agree. */
export const LISTING_MIN_NAME_SCORE = 0.7;

const ACCESSORY = /\b(replacement|compatible|for use with|accessor(?:y|ies)|spare|parts?)\b/;

export interface MatchOptions {
  /** A result card on a search or category page (title and maybe brand only). */
  listing?: boolean;
}

const STOP = new Set(
  'the and for with from that this are was were sold only all new set kit pack piece pieces inch inches in by of to on or a an its it as at be is model models item items style styles recall recalls recalled reannounces announces expands due hazard risk brand branded product products million over more than additional'.split(
    ' ',
  ),
);

/** Crude singular form so "dressers" matches "dresser" and "loungers" matches "lounger". */
const stem = (w: string): string => {
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
};

/** Lower-case, singular words of 2+ letters/digits, without stop words. */
export function words(text: string): string[] {
  return (
    text
      .toLowerCase()
      .normalize('NFKD')
      .match(/[a-z0-9]+/g) ?? []
  )
    .filter((w) => w.length >= 2 && !STOP.has(w))
    .map(stem);
}

/** The part of a CPSC title that names the product: before "Due to", "After", "Because", ";" or "(". */
const titleProductPart = (title: string): string =>
  title.split(/\b(?:due to|after|because)\b|[;(]/i)[0] ?? title;

const containsPhrase = (haystack: string[], needle: string[]): boolean => {
  if (!needle.length || needle.length > haystack.length) return false;
  for (let i = 0; i + needle.length <= haystack.length; i++) {
    if (needle.every((w, j) => haystack[i + j] === w)) return true;
  }
  return false;
};

/** Tokens in a title that look like model numbers (letters and digits mixed, or 5+ digits). */
export function modelsInText(text: string): string[] {
  return (
    (text.match(/\b[A-Z0-9]+(?:[-/.][A-Z0-9]+)*\b/gi) ?? [])
      .map(normaliseModel)
      .filter((m) => m.length >= 4 && /\d/.test(m) && (/[A-Z]/.test(m) || m.length >= 5))
      .filter((m) => !/^(19|20)\d\d$/.test(m))
      // "7-in-1", "3 in 1" describe features, not models.
      .filter((m) => !/^\d+IN\d+$/.test(m))
      // Sizes and counts such as 52-inch, 12V, 500ML, 2PACK are not model numbers.
      .filter(
        (m) =>
          !/^\d+(INCH|INCHES|IN|CM|MM|FT|LB|LBS|OZ|ML|L|V|W|MAH|PK|PC|PCS|QT|GAL|PACK|PIECE|COUNT|CT|X\d+)$/.test(
            m,
          ),
      )
  );
}

/** A recall plus pre-computed word lists so matching stays fast. */
interface Prepared {
  recall: IndexRecall;
  brandWords: string[][];
  /** Distinctive words of the recalled product: product names plus the product part of the title. */
  keyWords: Set<string>;
  nameText: string[];
  models: Set<string>;
  /** Each product name (and the title's product part), as canonical words, for fuzzy name scores. */
  names: string[][];
}

export class Matcher {
  private readonly byUpc = new Map<string, Prepared[]>();
  private readonly byModel = new Map<string, Prepared[]>();
  /** Recalls keyed by every brand word, for brand-only lookups. */
  private readonly byBrandWord = new Map<string, Prepared[]>();

  /** `now` is injectable so tests do not depend on today's date. */
  constructor(
    recalls: readonly IndexRecall[],
    private readonly now: () => Date = () => new Date(),
  ) {
    for (const recall of recalls) {
      const nameText = words(`${recall.products.join(' ')} ${recall.title}`);
      const p: Prepared = {
        recall,
        brandWords: recall.brands.map(words).filter((b) => b.length > 0),
        keyWords: new Set(words(`${recall.products.join(' ')} ${titleProductPart(recall.title)}`)),
        nameText,
        models: new Set(recall.models),
        names: [...recall.products, titleProductPart(recall.title)].map((n) => words(canonical(n))),
      };
      const add = (map: Map<string, Prepared[]>, key: string) => {
        const list = map.get(key);
        if (list) list.push(p);
        else map.set(key, [p]);
      };
      recall.upcs.forEach((u) => add(this.byUpc, u));
      recall.models.forEach((m) => add(this.byModel, m));
      new Set([...p.brandWords.flat(), ...nameText.slice(0, 4)]).forEach((w) =>
        add(this.byBrandWord, w),
      );
    }
  }

  /** Lazily built: one-character deletions and short-suffix trims of every recalled model. */
  private nearIndex: Map<string, string[]> | null = null;

  private near(): Map<string, string[]> {
    if (this.nearIndex) return this.nearIndex;
    const idx = new Map<string, string[]>();
    const add = (k: string, m: string) => {
      const l = idx.get(k);
      if (!l) idx.set(k, [m]);
      else if (l[l.length - 1] !== m) l.push(m);
    };
    for (const m of this.byModel.keys()) {
      if (m.length < 4) continue;
      deletions(m).forEach((d) => add(d, m));
      for (let n = 1; n <= 3 && m.length - n >= 5; n++) add(`~${m.slice(0, -n)}`, m);
    }
    return (this.nearIndex = idx);
  }

  /** Recalled models close to a page model: look-alike characters, one edit, or a suffix. */
  private closeModels(pm: string): string[] {
    const idx = this.near();
    const out = new Set<string>();
    for (const d of deletions(pm)) {
      if (this.byModel.has(d)) out.add(d);
      idx.get(d)?.forEach((m) => out.add(m));
    }
    idx.get(pm)?.forEach((m) => out.add(m));
    idx.get(`~${pm}`)?.forEach((m) => out.add(m));
    for (let n = 1; n <= 3 && pm.length - n >= 5; n++) {
      const t = pm.slice(0, -n);
      if (this.byModel.has(t)) out.add(t);
    }
    out.delete(pm);
    return [...out];
  }

  /** Does the product's brand (or title) name the recall's brand? */
  private brandMatches(p: Prepared, product: ProductInfo, titleWords: string[]): boolean {
    const brand = product.brand ? words(product.brand) : [];
    // The recall's firm/brand names appear in the product brand or title...
    if (p.brandWords.some((b) => containsPhrase(brand, b) || containsPhrase(titleWords, b)))
      return true;
    // ...or the product's brand appears in the recall's product names or title ("Hampton Bay" fans).
    return brand.length > 0 && containsPhrase(p.nameText, brand);
  }

  /**
   * Share of the product title's descriptive words (brand and numbers removed) that describe the
   * recalled product. Needs at least two shared words.
   */
  private nameScore(p: Prepared, product: ProductInfo, titleWords: string[]): number {
    const brandWords = new Set([...words(product.brand ?? ''), ...p.brandWords.flat()]);
    const sig = [...new Set(titleWords)].filter((w) => !brandWords.has(w) && !/\d/.test(w));
    if (sig.length < 2) return 0;
    const hits = sig.filter((w) => p.keyWords.has(w)).length;
    return hits >= 2 ? hits / sig.length : 0;
  }

  /** Where in the title the recall's brand first appears, or -1. */
  private brandPos(p: Prepared, lowerTitle: string): number {
    const hits = p.brandWords
      .map((b) => lowerTitle.search(new RegExp(`\\b${b[0]!.replace(/[^a-z0-9]/g, '')}`)))
      .filter((i) => i >= 0);
    return hits.length ? Math.min(...hits) : -1;
  }

  /**
   * Parts and accessories made "for" a recalled product (a replacement remote "for Dreo … DR-HSH015")
   * name the recalled model but are not the recalled product.
   */
  private isAccessory(p: Prepared, product: ProductInfo): boolean {
    const lower = product.title.toLowerCase();
    if (ACCESSORY.test(lower)) return true;
    const forIdx = lower.search(/\b(for|fits)\b/);
    const brandIdx = this.brandPos(p, lower);
    return forIdx >= 0 && brandIdx > forIdx;
  }

  match(product: ProductInfo, opts: MatchOptions = {}): RecallMatch[] {
    const titleWords = words(product.title);
    const out = new Map<string, RecallMatch>();
    const put = (m: RecallMatch) => {
      const prev = out.get(m.recall.id);
      if (!prev || LEVEL_RANK[m.level] > LEVEL_RANK[prev.level]) out.set(m.recall.id, m);
    };

    // 1. Exact UPC: the strongest evidence there is.
    const gtin = product.gtin ? normaliseUpc(product.gtin) : null;
    if (gtin)
      this.byUpc
        .get(gtin)
        ?.forEach((p) => put({ level: 'recalled', recall: p.recall, reason: 'upc' }));

    // 2. Exact model number from the page's model field, plus brand.
    const pageModel = product.model ? normaliseModel(product.model) : '';
    if (pageModel.length >= 3) {
      for (const p of this.byModel.get(pageModel) ?? []) {
        if (this.brandMatches(p, product, titleWords)) {
          put({ level: 'recalled', recall: p.recall, reason: 'model', model: pageModel });
        }
      }
    }

    // 3. A model number written in the title, plus brand.
    const titleModels = modelsInText(product.title);
    for (const m of titleModels) {
      for (const p of this.byModel.get(m) ?? []) {
        if (!this.brandMatches(p, product, titleWords)) continue;
        put(
          this.isAccessory(p, product)
            ? { level: 'possible', recall: p.recall, reason: 'accessory', model: m }
            : { level: 'recalled', recall: p.recall, reason: 'model-in-title', model: m },
        );
      }
    }

    const pageModels = [...new Set([...(pageModel ? [pageModel] : []), ...titleModels])];
    const cutoff = new Date(this.now());
    cutoff.setFullYear(cutoff.getFullYear() - POSSIBLE_MAX_AGE_YEARS);
    const cutoffDate = cutoff.toISOString().slice(0, 10);

    // 4. Near-miss model numbers, scored 0–100. Never "Recalled": at most "Very likely".
    const pageWordsCanon = words(canonical(`${product.brand ?? ''} ${product.title}`));
    const brandWordsPage = words(product.brand ?? '');
    for (const pm of pageModels.filter((m) => m.length >= 4)) {
      for (const rm of this.closeModels(pm)) {
        const sim = modelSimilarity(pm, rm);
        if (!sim) continue;
        for (const p of this.byModel.get(rm) ?? []) {
          const prev = out.get(p.recall.id);
          if (prev && prev.reason !== 'fuzzy-model') continue;
          const brand = this.brandMatches(p, product, titleWords)
            ? BRAND_POINTS.exact
            : fuzzyBrandPoints(p.brandWords, [...brandWordsPage, ...titleWords]);
          if (opts.listing && brand === 0) continue;
          const ignore = new Set([...p.brandWords.flat(), ...brandWordsPage]);
          let score = sim.points + brand + namePoints(p.names, pageWordsCanon, ignore);
          if (gtin && p.recall.upcs.length > 0 && !p.recall.upcs.includes(gtin))
            score -= PENALTY.otherUpc;
          // The page's own model field names a model that is nowhere near this recall's models.
          if (
            pageModel &&
            pageModel !== pm &&
            ![...p.models].some((m) => m === pageModel || modelSimilarity(pageModel, m))
          )
            score -= PENALTY.otherModel;
          if (p.recall.date < cutoffDate) score -= PENALTY.old;
          score = Math.max(0, Math.min(100, score));
          if (score < FUZZY_MIN_SCORE || (prev?.score ?? -1) >= score) continue;
          const accessory = this.isAccessory(p, product);
          out.set(p.recall.id, {
            level: score >= LIKELY_MIN_SCORE && !accessory ? 'likely' : 'possible',
            recall: p.recall,
            reason: accessory ? 'accessory' : 'fuzzy-model',
            model: rm,
            pageModel: pm,
            score,
          });
        }
      }
    }

    // 5. Possible: brand plus a strong product-name match, when nothing on the page rules it out.
    const candidates = new Set<Prepared>();
    for (const w of [...words(product.brand ?? ''), ...titleWords.slice(0, 4)]) {
      this.byBrandWord.get(w)?.forEach((p) => candidates.add(p));
    }
    for (const p of candidates) {
      if (out.has(p.recall.id) || !this.brandMatches(p, product, titleWords)) continue;
      // Name-only matches to very old recalls are mostly noise; exact model/UPC matches have no age limit.
      if (p.recall.date < cutoffDate) continue;
      // The page shows model numbers, the recall lists models, and none of them match: not this product.
      if (pageModels.length && p.models.size > 0 && !pageModels.some((m) => p.models.has(m)))
        continue;
      // The page has a UPC, and the recall lists UPCs, but not this one: not this product.
      if (gtin && p.recall.upcs.length > 0 && !p.recall.upcs.includes(gtin)) continue;
      if (opts.listing) {
        // Search cards: a stricter bar. The brand must be stated (brand line, or the title starts with it).
        const lower = product.title.toLowerCase();
        const explicit =
          (product.brand && p.brandWords.some((b) => containsPhrase(words(product.brand!), b))) ||
          this.brandPos(p, lower) === 0;
        if (!explicit || this.nameScore(p, product, titleWords) < LISTING_MIN_NAME_SCORE) continue;
      } else if (this.nameScore(p, product, titleWords) < 0.5) continue;
      put({
        level: 'possible',
        recall: p.recall,
        reason: this.isAccessory(p, product) ? 'accessory' : 'name',
      });
    }

    return [...out.values()]
      .sort(
        (a, b) =>
          LEVEL_RANK[b.level] - LEVEL_RANK[a.level] ||
          (b.score ?? 0) - (a.score ?? 0) ||
          b.recall.date.localeCompare(a.recall.date),
      )
      .slice(0, 3);
  }
}
