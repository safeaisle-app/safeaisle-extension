import type { IndexRecall } from './format';

/** The subset of a CPSC Recalls API record that we read. */
export interface CpscRecall {
  RecallNumber: string;
  RecallDate: string;
  Title: string | null;
  URL: string | null;
  Description: string | null;
  Products?: { Name?: string | null; Model?: string | null }[] | null;
  ProductUPCs?: { UPC?: string | null }[] | null;
  Manufacturers?: { Name?: string | null }[] | null;
  Importers?: { Name?: string | null }[] | null;
  Distributors?: { Name?: string | null }[] | null;
  Hazards?: { Name?: string | null }[] | null;
  Remedies?: { Name?: string | null }[] | null;
  Images?: { URL?: string | null }[] | null;
}

const clean = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim();
const names = (list: { Name?: string | null }[] | null | undefined): string[] =>
  (list ?? []).map((x) => clean(x.Name)).filter(Boolean);
const truncate = (s: string, max: number): string =>
  s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
const unique = <T>(xs: T[]): T[] => [...new Set(xs)];

/** Normalises a model number for matching: upper-case, letters and digits only. */
export function normaliseModel(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** Normalises a UPC/EAN/GTIN to 14 digits, or returns null if it is not a plausible code. */
export function normaliseUpc(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 8 || digits.length > 14) return null;
  return digits.padStart(14, '0');
}

const FIRM_SUFFIX =
  /,?\s+\b(inc|llc|l\.l\.c|ltd|limited|co|corp|corporation|company|gmbh|s\.a|plc|lp|usa|us|america)\b\.?/gi;

/** Cleans a firm name: drops "of China", "dba", legal suffixes. "Shenzhen X Co., Ltd., dba HOMEAL US, of China" -> ["shenzhen x", "homeal"]. */
export function cleanFirm(raw: string): string[] {
  const parts = raw.split(/\b(?:dba|d\/b\/a|doing business as)\b/i);
  return parts
    .map((p) =>
      p
        .replace(/,?\s+of\s+[A-Z][\w .,'-]*$/i, '')
        .replace(FIRM_SUFFIX, '')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/[,.;:]+$/g, '')
        .trim()
        .toLowerCase(),
    )
    .filter((p) => p.length >= 2);
}

/** The brand in a CPSC title: "HOMEAL US Recalls Portable Bed Rails ..." -> "HOMEAL US". */
export function brandFromTitle(title: string): string | null {
  const m = /^(.+?)\s+(?:Re-?announces?|Expands?|Recalls?|Announces?)\b/i.exec(title);
  if (!m?.[1]) return null;
  const brand = m[1].replace(/^CPSC,?\s*/i, '').replace(/\s+and\s+CPSC$/i, '');
  return brand.length >= 2 && brand.split(' ').length <= 8 ? brand : null;
}

const MODEL_KEYWORD =
  /\b(?:models?|model\s+(?:numbers?|nos?\.?|names?)|item\s+(?:numbers?|nos?\.?)|style\s+(?:numbers?|nos?\.?)|styles?|sku(?:s|\s+numbers?)?|part\s+(?:numbers?|nos?\.?)|catalog\s+(?:numbers?|nos?\.?)|product\s+(?:numbers?|codes?))\b\s*(?:#|:)?/gi;
const TOKEN = /\b[A-Z0-9]+(?:[-/.][A-Z0-9]+)*\b/gi;

function isModelToken(t: string, after: string, first: boolean): boolean {
  const n = normaliseModel(t);
  if (n.length < 3 || n.length > 25) return false;
  if (!/\d/.test(n)) return false; // must contain a digit
  if (/^(19|20)\d\d$/.test(n)) return false; // a year
  if (/^\d+$/.test(n) && n.length < 4 && !first) return false; // a small number, unless it directly follows the keyword ("Model 317")
  if (
    /^\s*(?:-|\s)?(?:inch|in\.|inches|cm|mm|feet|ft|lbs?|pounds|oz|ounces|volts?|v\b|watts?|w\b|%|percent)/i.test(
      after,
    )
  )
    return false; // a measurement
  if (/^\d{1,2}[/.]\d{1,2}[/.]\d{2,4}$/.test(t)) return false; // a date
  if (/^(19|20)\d\d[-/](19|20)?\d\d$/.test(t)) return false; // a year range, e.g. 2021-2023
  if (/^(1)?8(00|33|44|55|66|77|88)\d{7}$/.test(n)) return false; // a toll-free phone number
  return true;
}

/** Finds model/style/item/part numbers in free text, looking in the clause after each keyword. */
export function extractModels(text: string): string[] {
  const found: string[] = [];
  for (const kw of text.matchAll(MODEL_KEYWORD)) {
    const start = (kw.index ?? 0) + kw[0].length;
    const rest = text.slice(start, start + 400);
    const end = rest.search(/\.\s+[A-Z]|\n/);
    const clause = end >= 0 ? rest.slice(0, end) : rest;
    let first = true;
    for (const tok of clause.matchAll(TOKEN)) {
      const isFirst = first && (tok.index ?? 0) <= 2;
      first = false;
      const after = clause.slice(
        (tok.index ?? 0) + tok[0].length,
        (tok.index ?? 0) + tok[0].length + 8,
      );
      if (isModelToken(tok[0], after, isFirst)) found.push(normaliseModel(tok[0]));
    }
  }
  return unique(found);
}

/** Converts one CPSC record into an index entry. Returns null for records without the basics. */
export function normaliseRecall(r: CpscRecall): IndexRecall | null {
  const title = clean(r.Title);
  const url = clean(r.URL);
  const id = clean(r.RecallNumber);
  if (!id || !title || !url.startsWith('https://')) return null;

  const description = clean(r.Description);
  const products = names(r.Products);
  const titleBrand = brandFromTitle(title);
  const brands = unique(
    [
      ...(titleBrand ? cleanFirm(titleBrand) : []),
      ...[...names(r.Manufacturers), ...names(r.Importers), ...names(r.Distributors)].flatMap(
        cleanFirm,
      ),
    ].filter(Boolean),
  );
  const listedModels = (r.Products ?? []).map((p) => clean(p.Model)).filter(Boolean);
  const models = unique([
    ...listedModels
      .flatMap((m) => m.split(/[,;]/).map(normaliseModel))
      .filter((m) => m.length >= 3),
    ...extractModels(`${description} ${products.join('. ')}`),
  ]);
  const upcs = unique(
    (r.ProductUPCs ?? [])
      .map((u) => normaliseUpc(u.UPC ?? ''))
      .filter((u): u is string => u !== null),
  );
  const image = (r.Images ?? []).map((i) => clean(i.URL)).find((u) => u.startsWith('https://'));

  return {
    id,
    date: clean(r.RecallDate).slice(0, 10),
    title,
    url,
    brands,
    products,
    models,
    upcs,
    hazard: truncate(names(r.Hazards).join(' '), 300),
    remedy: truncate(names(r.Remedies).join(' '), 300),
    ...(image ? { image } : {}),
  };
}
