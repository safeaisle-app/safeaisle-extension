import { adapterFor } from '@/src/adapters/sites';
import type { ListingCard } from '@/src/adapters/types';
import type { ProductInfo, RecallMatch } from '@/src/matcher/matcher';
import { mountCardChip, mountProductUi, type ProductUi } from '@/src/ui/product-ui';

/** At most this many chips on one search page, so a bad match can't cover the page. */
const MAX_CARD_CHIPS = 12;
const BATCH = 40;

/**
 * Runs on supported retailer pages. On product pages it reads the product and asks the background
 * for recall matches; on search and category pages it checks each result card. Matching happens
 * locally in the extension: page content never leaves the browser.
 */
export default defineContentScript({
  matches: [
    'https://www.amazon.com/*',
    'https://www.walmart.com/*',
    'https://www.target.com/*',
    'https://www.ebay.com/*',
  ],
  runAt: 'document_idle',
  main(ctx) {
    let lastKey = '';
    let ui: ProductUi | undefined;
    let mode: 'product' | 'listing' | 'none' = 'none';
    let listingUrl = '';
    let checked = new WeakSet<Element>();
    let chips: HTMLElement[] = [];
    let observer: MutationObserver | undefined;
    let debounce: ReturnType<typeof setTimeout> | undefined;
    let tries = 0;

    const resetListing = () => {
      observer?.disconnect();
      observer = undefined;
      chips.forEach((c) => c.remove());
      chips = [];
      checked = new WeakSet();
      listingUrl = '';
    };
    const resetProduct = () => {
      ui?.destroy();
      ui = undefined;
      lastKey = '';
    };

    const checkCards = async () => {
      const adapter = adapterFor(new URL(location.href));
      if (!adapter || chips.length >= MAX_CARD_CHIPS) return;
      const fresh: ListingCard[] = adapter.listingCards(document).filter((c) => !checked.has(c.el));
      fresh.forEach((c) => checked.add(c.el));
      for (let i = 0; i < fresh.length; i += BATCH) {
        const batch = fresh.slice(i, i + BATCH);
        const res = (await browser.runtime.sendMessage({
          type: 'match-many',
          items: batch.map((c, k) => ({ key: String(k), title: c.title, brand: c.brand })),
        })) as { results: { key: string; match: RecallMatch | null }[] } | undefined;
        for (const r of res?.results ?? []) {
          const card = batch[Number(r.key)];
          if (!r.match || !card?.titleEl.isConnected || chips.length >= MAX_CARD_CHIPS) continue;
          chips.push(mountCardChip(card.titleEl, r.match, card.href));
        }
      }
    };

    const check = async () => {
      const url = new URL(location.href);
      const adapter = adapterFor(url);
      if (adapter?.isProductPage(url)) {
        if (mode === 'listing') resetListing();
        mode = 'product';
        const product: ProductInfo | null = adapter.extract(document, url);
        if (!product) return; // still rendering; the next tick retries
        const key = `${url.pathname}|${product.title}|${product.model ?? ''}|${product.gtin ?? ''}`;
        if (key === lastKey) return;
        resetProduct();
        lastKey = key;
        const res = (await browser.runtime.sendMessage({ type: 'match', product })) as
          { matches: RecallMatch[]; ready: boolean } | undefined;
        if (import.meta.env.DEV) console.debug('[Safe Aisle]', adapter.id, product, res);
        if (res?.matches.length && key === lastKey) {
          ui = mountProductUi({
            matches: res.matches,
            product,
            pageUrl: location.href,
            titleEl: adapter.titleElement(document),
          });
        }
        return;
      }
      if (adapter?.isListingPage(url)) {
        if (mode === 'product') resetProduct();
        mode = 'listing';
        if (listingUrl !== location.href) {
          resetListing();
          listingUrl = location.href;
          // Infinite scroll and filters add cards: check new ones after the page settles.
          observer = new MutationObserver(() => {
            clearTimeout(debounce);
            debounce = setTimeout(() => void checkCards(), 400);
          });
          observer.observe(document.body, { childList: true, subtree: true });
        }
        await checkCards();
        return;
      }
      if (mode !== 'none') void browser.runtime.sendMessage({ type: 'clear' });
      resetProduct();
      resetListing();
      mode = 'none';
    };

    // "Show on page" from the toolbar popup.
    browser.runtime.onMessage.addListener((msg: unknown) => {
      if ((msg as { type?: string }).type === 'show-panel') ui?.open();
      return undefined;
    });

    // Retailer pages are single-page apps: re-check when the URL or content changes.
    const interval = ctx.setInterval(() => {
      tries++;
      if (mode !== 'listing') void check();
      if (tries > 600) clearInterval(interval); // stop after ~10 minutes on one page
    }, 1000);
    ctx.addEventListener(window, 'wxt:locationchange', () => {
      tries = 0;
      void check();
    });
    ctx.onInvalidated(() => {
      resetProduct();
      resetListing();
    });
    void check();
  },
});
