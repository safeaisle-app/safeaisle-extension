import { adapterFor } from '@/src/adapters/sites';
import type { ProductInfo, RecallMatch } from '@/src/matcher/matcher';
import { mountPanel } from '@/src/ui/panel';

/**
 * Runs on supported retailer pages. Reads the product on product pages and asks the background
 * for recall matches. Page content never leaves the browser: matching happens locally.
 * Matches show as a warning panel on the page and on the toolbar badge.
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
    let removePanel: (() => void) | undefined;
    const dismissed = new Set<string>(); // panels closed on this tab, by page + recall
    let tries = 0;

    const check = async () => {
      const url = new URL(location.href);
      const adapter = adapterFor(url);
      if (!adapter || !adapter.isProductPage(url)) {
        if (lastKey) void browser.runtime.sendMessage({ type: 'clear' });
        lastKey = '';
        removePanel?.();
        removePanel = undefined;
        return;
      }
      const product: ProductInfo | null = adapter.extract(document, url);
      if (!product) return; // the page may still be rendering; the next tick retries
      const key = `${url.pathname}|${product.title}|${product.model ?? ''}|${product.gtin ?? ''}`;
      if (key === lastKey) return;
      lastKey = key;
      const res = (await browser.runtime.sendMessage({ type: 'match', product })) as
        { matches: RecallMatch[]; ready: boolean } | undefined;
      if (import.meta.env.DEV) console.debug('[Safe Aisle]', adapter.id, product, res);
      removePanel?.();
      removePanel = undefined;
      const shown = (res?.matches ?? []).filter(
        (m) => !dismissed.has(`${url.pathname}|${m.recall.id}`),
      );
      if (shown.length) {
        removePanel = mountPanel({
          matches: shown,
          product,
          pageUrl: location.href,
          onDismiss: () => {
            shown.forEach((m) => dismissed.add(`${url.pathname}|${m.recall.id}`));
            removePanel = undefined;
          },
        });
      }
    };

    // Retailer pages are single-page apps: re-check when the URL or content changes, a few times a second at most.
    const interval = ctx.setInterval(() => {
      tries++;
      void check();
      if (tries > 600) clearInterval(interval); // stop after ~10 minutes on one page
    }, 1000);
    ctx.addEventListener(window, 'wxt:locationchange', () => {
      tries = 0;
      void check();
    });
    void check();
  },
});
