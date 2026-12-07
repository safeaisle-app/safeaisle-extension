import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  chromium,
  expect,
  test as base,
  type BrowserContext,
  type Page,
  type Worker,
} from '@playwright/test';
import { E2E_BUILD, ROOT } from './global-setup';

/** Saved pages, served at their real store addresses so the content scripts run as on the live sites. */
export const PAGES: Record<string, string> = {
  'https://www.amazon.com/Acme-Kettle/dp/B0E2E00001': 'amazon-product.html',
  'https://www.amazon.com/Instant-Pot-Duo/dp/B0E2E00002': 'amazon-product-near.html',
  'https://www.amazon.com/s': 'amazon-search.html',
  'https://www.walmart.com/ip/harppa-high-chair/1001': 'walmart-product.html',
  'https://www.target.com/p/zenith-heater/-/A-1002': 'target-product.html',
  'https://www.ebay.com/itm/1003': 'ebay-product.html',
};
const STORES = /^https:\/\/www\.(amazon|walmart|target|ebay)\.com\//;

type Fixtures = {
  context: BrowserContext;
  worker: Worker;
  extensionId: string;
  /** The Chrome tab id of a page (for the badge and the popup). */
  tabIdFor: (page: Page) => Promise<number>;
  badge: (tabId: number) => Promise<string>;
  openPopup: (tabId: number) => Promise<Page>;
};

export const test = base.extend<Fixtures>({
  // A fresh browser profile per test, with only the e2e build loaded.
  // eslint-disable-next-line no-empty-pattern
  context: async ({}, use, testInfo) => {
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium', // the new headless mode, which can run extensions
      args: [`--disable-extensions-except=${E2E_BUILD}`, `--load-extension=${E2E_BUILD}`],
    });
    // Never reach the real stores or anything else on the internet.
    await context.route(
      (url) => /^https?:/.test(url.href) && url.hostname !== '127.0.0.1',
      (route) => route.abort(),
    );
    await context.route(STORES, (route) => {
      const u = new URL(route.request().url());
      const file = PAGES[`${u.origin}${u.pathname}`];
      if (!file || route.request().resourceType() !== 'document')
        return route.fulfill({ status: 404, body: '' });
      return route.fulfill({
        contentType: 'text/html',
        body: readFileSync(join(ROOT, 'e2e', 'pages', file), 'utf8'),
      });
    });
    await context.tracing.start({ screenshots: true, snapshots: true });
    await use(context);
    const failed = testInfo.status !== testInfo.expectedStatus;
    if (failed) {
      for (const [i, p] of context.pages().entries()) {
        if (p.isClosed()) continue;
        await testInfo.attach(`page-${i}.png`, {
          body: await p.screenshot().catch(() => Buffer.from('')),
          contentType: 'image/png',
        });
      }
      const path = testInfo.outputPath('trace.zip');
      await context.tracing.stop({ path });
      await testInfo.attach('trace', { path, contentType: 'application/zip' });
    } else {
      await context.tracing.stop();
    }
    await context.close();
  },
  worker: async ({ context }, use) => {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    // Wait until the background has downloaded and checked the fake recall list.
    await expect
      .poll(
        () =>
          worker.evaluate(async () => {
            const { indexStatus } = await chrome.storage.local.get('indexStatus');
            return (indexStatus as { ok?: boolean; error?: string } | undefined) ?? null;
          }),
        { timeout: 15_000 },
      )
      .toMatchObject({ ok: true });
    await use(worker);
  },
  extensionId: async ({ worker }, use) => use(new URL(worker.url()).host),
  tabIdFor: async ({ worker }, use) =>
    use(async (page) => {
      // Without the "tabs" permission tabs can't be found by URL, so use the active tab.
      await page.bringToFront();
      const id = await worker.evaluate(
        async () => (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0]?.id,
      );
      if (id === undefined) throw new Error('no active tab');
      return id;
    }),
  badge: async ({ worker }, use) =>
    use((tabId) => worker.evaluate((id) => chrome.action.getBadgeText({ tabId: id }), tabId)),
  openPopup: async ({ context, extensionId }, use) =>
    use(async (tabId) => {
      const popup = await context.newPage();
      await popup.goto(`chrome-extension://${extensionId}/popup.html?tabId=${tabId}`);
      return popup;
    }),
});

export { expect };

/** The on-page UI, inside the extension's shadow roots (open in e2e builds only). */
export const ui = (page: Page) => ({
  chip: page.locator('safe-aisle-chip button.chip'),
  panel: page.locator('safe-aisle-warning section.sa'),
  label: page.locator('safe-aisle-warning section.sa .label'),
  hint: page.locator('safe-aisle-warning section.sa .hint'),
  close: page.locator('safe-aisle-warning button[aria-label="Close warning"]'),
  tab: page.locator('safe-aisle-warning button.tab'),
});
