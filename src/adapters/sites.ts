import type { ProductInfo } from '../matcher/matcher';
import { clean, productFromJsonLd, readSpecs, spec } from './read';
import type { ListingCard, SiteAdapter } from './types';

const txt = (doc: ParentNode, sel: string): string | undefined =>
  doc.querySelector(sel)?.textContent?.replace(/\s+/g, ' ').trim() || undefined;

/** First line of a text, with whitespace collapsed. */
const clip = (s: string | undefined) => s?.split('\n')[0]?.replace(/\s+/g, ' ').trim() || undefined;

/** Builds cards from a card selector, skipping cards nested inside other cards. */
function cards(
  doc: Document,
  cardSel: string,
  read: (el: Element) => Omit<ListingCard, 'el'> | null,
): ListingCard[] {
  const out: ListingCard[] = [];
  for (const el of doc.querySelectorAll(cardSel)) {
    if (el.parentElement?.closest(cardSel)) continue;
    const c = read(el);
    if (c && c.title.length >= 8) out.push({ el, ...c });
  }
  return out;
}

/** JSON-LD first, then fill gaps from the page's spec tables. */
function combine(
  doc: Document,
  base: Partial<ProductInfo>,
  specsRoot: ParentNode | null,
): ProductInfo | null {
  const ld = productFromJsonLd(doc);
  const specs = specsRoot ? readSpecs(specsRoot) : new Map<string, string>();
  const title = ld?.title ?? base.title;
  if (!title) return null;
  return clean({
    title,
    brand: ld?.brand ?? base.brand ?? spec(specs, 'brand', 'brand name', 'manufacturer'),
    model:
      ld?.model ??
      base.model ??
      spec(
        specs,
        'item model number',
        'model number',
        'model',
        'mpn',
        'manufacturer part number',
        'part number',
      ),
    gtin: ld?.gtin ?? base.gtin ?? spec(specs, 'upc', 'ean', 'gtin', 'ean/upc', 'isbn-13'),
  });
}

export const amazon: SiteAdapter = {
  id: 'amazon',
  hosts: ['www.amazon.com'],
  isProductPage: (url) => /\/(?:dp|gp\/product|gp\/aw\/d)\/[A-Z0-9]{10}/i.test(url.pathname),
  titleElement: (doc) => doc.querySelector('#title, #productTitle'),
  isListingPage: (url) =>
    url.pathname === '/s' || url.pathname.startsWith('/s/') || url.pathname.startsWith('/b/'),
  listingCards: (doc) =>
    cards(doc, '[data-component-type="s-search-result"]', (el) => {
      // Some categories show the brand as its own heading above the title.
      const heads = [...el.querySelectorAll('[data-cy="title-recipe"] h2, h2')];
      const titleEl = heads[heads.length - 1];
      const title = clip(titleEl?.textContent ?? '');
      if (!titleEl || !title) return null;
      const brand = heads.length > 1 ? clip(heads[0]?.textContent ?? '') : undefined;
      const href = el.querySelector<HTMLAnchorElement>('a[href*="/dp/"]')?.href;
      return { titleEl, title, brand, href };
    }),
  extract(doc) {
    const specsRoot = doc.createElement('div');
    for (const sel of [
      '#productDetails_techSpec_section_1',
      '#productDetails_detailBullets_sections1',
      '#detailBullets_feature_div',
      '#productOverview_feature_div',
      '#prodDetails',
    ]) {
      const el = doc.querySelector(sel);
      if (el) specsRoot.append(el.cloneNode(true));
    }
    return combine(
      doc,
      { title: txt(doc, '#productTitle'), brand: txt(doc, '#bylineInfo') },
      specsRoot,
    );
  },
};

/** Parsed __NEXT_DATA__ (Walmart and Target are Next.js apps and embed product data there). */
function nextData(doc: Document): unknown {
  try {
    return JSON.parse(doc.getElementById('__NEXT_DATA__')?.textContent ?? 'null');
  } catch {
    return null;
  }
}

type Obj = Record<string, unknown>;
const obj = (x: unknown): Obj | undefined =>
  typeof x === 'object' && x !== null ? (x as Obj) : undefined;
const str = (x: unknown): string | undefined =>
  typeof x === 'string' && x.trim() ? x.trim() : undefined;
const sameText = (a: string | undefined, b: string | undefined) =>
  !a || !b || a.replace(/\s+/g, ' ').toLowerCase() === b.replace(/\s+/g, ' ').toLowerCase();

export const walmart: SiteAdapter = {
  id: 'walmart',
  hosts: ['www.walmart.com'],
  isProductPage: (url) => url.pathname.startsWith('/ip/'),
  titleElement: (doc) => doc.querySelector('h1[itemprop="name"], h1#main-title, main h1'),
  isListingPage: (url) => /^\/(search|browse|cp|shop)(\/|$)/.test(url.pathname),
  listingCards: (doc) =>
    cards(doc, '[data-item-id]', (el) => {
      const titleEl = el.querySelector('[data-automation-id="product-title"]');
      const title = clip(titleEl?.textContent ?? '');
      if (!titleEl || !title) return null;
      return { titleEl, title, href: el.querySelector<HTMLAnchorElement>('a[href]')?.href };
    }),
  extract(doc) {
    const h1 = txt(doc, 'h1[itemprop="name"], h1#main-title, main h1');
    const data = obj(obj(obj(obj(obj(nextData(doc))?.props)?.pageProps)?.initialData)?.data);
    const p = obj(data?.product);
    // After in-app navigation __NEXT_DATA__ can still describe the first product: only trust it if the names agree.
    const fromNext = p && sameText(str(p.name), h1) ? p : undefined;
    return combine(
      doc,
      {
        title: str(fromNext?.name) ?? h1,
        brand: str(fromNext?.brand) ?? txt(doc, 'a[data-seo-id="brand-name"]'),
        model: str(fromNext?.model),
        gtin: str(fromNext?.upc),
      },
      doc.querySelector('[data-testid="specifications"], [data-testid="product-specifications"]'),
    );
  },
};

/** Objects in Target's __NEXT_DATA__ that carry a barcode or brand, with the TCIN they belong to. */
function targetItems(data: unknown): { tcin?: string; barcode?: string; brand?: string }[] {
  const out: { tcin?: string; barcode?: string; brand?: string }[] = [];
  const walk = (x: unknown, tcin: string | undefined, depth: number): void => {
    if (depth > 40 || typeof x !== 'object' || x === null) return;
    if (Array.isArray(x)) return x.forEach((y) => walk(y, tcin, depth + 1));
    const o = x as Obj;
    const here = str(o.tcin) ?? tcin;
    const item = obj(o.item) ?? (o.primary_barcode || o.primary_brand ? o : undefined);
    if (item && (item.primary_barcode || item.primary_brand)) {
      out.push({
        tcin: here,
        barcode: str(item.primary_barcode),
        brand: str(obj(item.primary_brand)?.name),
      });
    }
    Object.values(o).forEach((v) => walk(v, here, depth + 1));
  };
  walk(data, undefined, 0);
  return out;
}

export const target: SiteAdapter = {
  id: 'target',
  hosts: ['www.target.com'],
  isProductPage: (url) => url.pathname.startsWith('/p/'),
  titleElement: (doc) => doc.querySelector('h1[data-test="product-title"], main h1'),
  isListingPage: (url) => /^\/(s|c|b)(\/|$)/.test(url.pathname),
  listingCards: (doc) =>
    cards(doc, '[data-test="ListingPageProductListing"]', (el) => {
      const titleEl = el.querySelector('a[href^="/p/"] h3, h3');
      const title = clip(titleEl?.textContent ?? '');
      if (!titleEl || !title) return null;
      return { titleEl, title, href: el.querySelector<HTMLAnchorElement>('a[href^="/p/"]')?.href };
    }),
  extract(doc, url) {
    const items = targetItems(nextData(doc));
    // The selected variant (?preselect=) or the page's own TCIN (/A-12345678).
    const wanted = url.searchParams.get('preselect') ?? /\/A-(\d+)/.exec(url.pathname)?.[1];
    const picked = items.find((i) => i.tcin === wanted && i.barcode);
    const barcodes = new Set(items.map((i) => i.barcode).filter(Boolean));
    return combine(
      doc,
      {
        title: txt(doc, 'h1[data-test="product-title"], main h1'),
        brand:
          items.find((i) => i.brand)?.brand ??
          txt(doc, 'a[data-test="shopAllBrandLink"]')?.replace(/^shop all\s+/i, ''),
        // Only use a barcode when it clearly belongs to this item: the selected variant, or the only one on the page.
        gtin: picked?.barcode ?? (barcodes.size === 1 ? [...barcodes][0] : undefined),
      },
      doc.querySelector(
        '[data-test="@web/site-top-of-funnel/ProductDetailCollapsible-Specifications"], [data-test="item-details-specifications"]',
      ),
    );
  },
};

export const ebay: SiteAdapter = {
  id: 'ebay',
  hosts: ['www.ebay.com'],
  isProductPage: (url) => url.pathname.startsWith('/itm/'),
  titleElement: (doc) => doc.querySelector('h1.x-item-title__mainTitle, h1#itemTitle, main h1'),
  isListingPage: (url) => url.pathname.startsWith('/sch/') || url.pathname.startsWith('/b/'),
  listingCards: (doc) =>
    cards(doc, 'li.s-card, li.s-item', (el) => {
      const titleEl = el.querySelector('.s-card__title, .s-item__title');
      // The title element also holds hidden "Opens in a new window" / "Sponsored" text; keep the first line.
      const title = clip((titleEl as HTMLElement | null)?.innerText ?? titleEl?.textContent ?? '');
      const href = el.querySelector<HTMLAnchorElement>('a[href*="/itm/"]')?.href;
      if (!titleEl || !title || !href || /^shop on ebay$/i.test(title)) return null;
      return { titleEl, title, href };
    }),
  extract(doc) {
    const specsRoot = doc.createElement('div');
    // eBay item specifics: label and value in sibling blocks.
    doc.querySelectorAll('.ux-labels-values, dl.ux-labels-values').forEach((row) => {
      const label = txt(row, '.ux-labels-values__labels');
      const value = txt(row, '.ux-labels-values__values');
      if (label && value) {
        const tr = doc.createElement('tr');
        tr.append(Object.assign(doc.createElement('th'), { textContent: label }));
        tr.append(Object.assign(doc.createElement('td'), { textContent: value }));
        specsRoot.append(tr);
      }
    });
    const table = doc.createElement('table');
    table.append(...specsRoot.childNodes);
    return combine(
      doc,
      { title: txt(doc, 'h1.x-item-title__mainTitle, h1#itemTitle, main h1') },
      table,
    );
  },
};

export const ADAPTERS: readonly SiteAdapter[] = [amazon, walmart, target, ebay];

export const adapterFor = (url: URL): SiteAdapter | undefined =>
  ADAPTERS.find((a) => a.hosts.includes(url.hostname));
