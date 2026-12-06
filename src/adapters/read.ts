import type { ProductInfo } from '../matcher/matcher';

const text = (s: unknown): string | undefined => {
  if (typeof s === 'number') return String(s);
  if (typeof s !== 'string') return undefined;
  const t = s.replace(/\s+/g, ' ').trim();
  return t || undefined;
};

type Json = Record<string, unknown>;
const isObj = (x: unknown): x is Json => typeof x === 'object' && x !== null && !Array.isArray(x);
const hasType = (o: Json, t: string): boolean =>
  ([] as unknown[])
    .concat(o['@type'])
    .some((x) => typeof x === 'string' && x.toLowerCase() === t.toLowerCase());

/** All JSON-LD objects on the page, flattened (arrays, @graph, nested values). */
function jsonLdObjects(doc: Document): Json[] {
  const out: Json[] = [];
  const walk = (x: unknown, depth: number): void => {
    if (depth > 6) return;
    if (Array.isArray(x)) return x.forEach((y) => walk(y, depth + 1));
    if (!isObj(x)) return;
    out.push(x);
    Object.values(x).forEach((v) => walk(v, depth + 1));
  };
  for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      walk(JSON.parse(s.textContent ?? ''), 0);
    } catch {
      // Malformed JSON-LD is common; skip it.
    }
  }
  return out;
}

/** Reads a schema.org Product from JSON-LD (also the first variant of a ProductGroup). */
export function productFromJsonLd(doc: Document): ProductInfo | null {
  const objs = jsonLdObjects(doc);
  const product =
    objs.find((o) => hasType(o, 'Product')) ?? objs.find((o) => hasType(o, 'ProductGroup'));
  if (!product) return null;
  const title = text(product.name);
  if (!title) return null;
  const brandRaw = product.brand ?? product.manufacturer;
  const brand = text(
    isObj(brandRaw) ? brandRaw.name : Array.isArray(brandRaw) ? brandRaw[0] : brandRaw,
  );
  const gtin = ['gtin12', 'gtin13', 'gtin14', 'gtin8', 'gtin', 'upc']
    .map((k) => text(product[k]))
    .find(Boolean);
  const model =
    text(isObj(product.model) ? product.model.name : product.model) ?? text(product.mpn);
  return clean({ title, brand, model, gtin });
}

/** Removes empty fields and "Visit the X Store" / "Brand: X" wrappers. */
export function clean(p: ProductInfo): ProductInfo {
  const out: ProductInfo = { title: p.title };
  const brand = p.brand
    ?.replace(/^visit the\s+/i, '')
    .replace(/\s+store$/i, '')
    .replace(/^brand:\s*/i, '')
    .trim();
  if (brand && !/^(generic|unbranded|does not apply|n\/?a)$/i.test(brand)) out.brand = brand;
  const model = p.model?.trim();
  if (model && !/^(does not apply|n\/?a|none)$/i.test(model)) out.model = model;
  const gtin = p.gtin?.replace(/\D/g, '');
  if (gtin && gtin.length >= 8 && gtin.length <= 14) out.gtin = gtin;
  return out;
}

/**
 * Reads label/value pairs from spec tables and lists: <tr><th>Label</th><td>Value</td></tr>,
 * <dt>/<dd>, and "Label: Value" lines. Labels are lower-cased, without trailing colons.
 */
export function readSpecs(root: ParentNode): Map<string, string> {
  const specs = new Map<string, string>();
  const put = (k: string | null | undefined, v: string | null | undefined) => {
    const key = text(k)
      ?.replace(/[\s:\u200e\u200f]+$/u, '')
      .replace(/^[\s\u200e\u200f]+/u, '')
      .toLowerCase();
    const val = text(v)?.replace(/^[\s:\u200e\u200f]+/u, '');
    if (key && val && !specs.has(key)) specs.set(key, val);
  };
  root.querySelectorAll('tr').forEach((tr) => {
    const cells = tr.querySelectorAll('th, td');
    if (cells.length === 2) put(cells[0]?.textContent, cells[1]?.textContent);
  });
  root
    .querySelectorAll('dt')
    .forEach((dt) => put(dt.textContent, dt.nextElementSibling?.textContent));
  root.querySelectorAll('li, div').forEach((el) => {
    if (el.children.length > 4) return;
    const m = /^\s*([^:\n]{2,40}?)\s*:\s*(.{1,80})$/s.exec(el.textContent ?? '');
    if (m) put(m[1], m[2]);
  });
  return specs;
}

/** First spec value for any of the labels. */
export const spec = (specs: Map<string, string>, ...labels: string[]): string | undefined =>
  labels.map((l) => specs.get(l)).find(Boolean);
