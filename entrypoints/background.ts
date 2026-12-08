import { adapterFor } from '@/src/adapters/sites';
import { isOn, type Settings } from '@/src/settings';
import { Matcher, type ProductInfo } from '@/src/matcher/matcher';
import { TabStates, badgeFor, type TabState } from '@/src/tab-state';
import { idbStore } from '@/src/recall-index/idb-store';
import { PUBLIC_KEY } from '@/src/recall-index/public-key';
import { updateIndex, type UpdateResult } from '@/src/recall-index/updater';

const ALARM = 'update-index';

type Message =
  | { type: 'clear' }
  | { type: 'refresh' }
  | { type: 'tab-matches'; tabId: number }
  | { type: 'match'; product: ProductInfo }
  | { type: 'match-many'; items: { key: string; title: string; brand?: string }[] };
let matcher: Matcher | null = null;

async function loadMatcher(): Promise<Matcher | null> {
  const index = await idbStore.load().catch(() => null);
  matcher = index ? new Matcher(index.recalls) : null;
  return matcher;
}

const tabs = new TabStates(browser.storage.session);

async function show(tabId: number, state: TabState | null): Promise<void> {
  await tabs.set(tabId, state);
  const badge = badgeFor(state);
  await browser.action.setBadgeText({ tabId, text: badge.text });
  if (badge.color) await browser.action.setBadgeBackgroundColor({ tabId, color: badge.color });
  await browser.action.setTitle({ tabId, title: badge.title });
}

/** Matcher for this sender's site, or null when checks are off (globally or for the site). */
async function matcherFor(sender: { tab?: { url?: string } }): Promise<Matcher | null> {
  const settings = (await browser.storage.local.get(['enabled', 'sites'])) as Settings;
  const site = sender.tab?.url ? adapterFor(new URL(sender.tab.url))?.id : undefined;
  return isOn(settings, site) ? (matcher ?? (await loadMatcher())) : null;
}

async function refresh(): Promise<UpdateResult> {
  const result = await updateIndex({
    fetch: fetch.bind(globalThis),
    store: idbStore,
    // E2E test builds only (`wxt build --mode e2e`, made by `npm run e2e`): trust the throwaway key
    // that test run generated. Vite replaces import.meta.env.MODE at build time, so store builds
    // contain only PUBLIC_KEY (e2e/store-build.spec.ts checks the store bundle for this).
    publicKey:
      import.meta.env.MODE === 'e2e' ? (import.meta.env.WXT_E2E_PUBLIC_KEY as string) : PUBLIC_KEY,
    // Local test builds (npm run build:local) read the list from `npm run index:serve` instead of GitHub Pages.
    baseUrl: (import.meta.env.WXT_INDEX_BASE_URL as string | undefined) || undefined,
  });
  await browser.storage.local.set({
    indexStatus: { ...result, checkedAt: new Date().toISOString() },
  });
  if (result.ok && result.updated) await loadMatcher();
  return result;
}

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(({ reason }) => {
    if (reason === 'install') void browser.storage.local.set({ enabled: true });
    void refresh();
  });
  // Check once a day; the index itself is rebuilt daily.
  void browser.alarms.create(ALARM, { periodInMinutes: 24 * 60, delayInMinutes: 1 });
  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === ALARM) void refresh();
  });

  browser.tabs.onRemoved.addListener((tabId) => void tabs.clear(tabId));
  // A new page load in the tab: forget what the old page had (its content script reports again).
  browser.tabs.onUpdated.addListener((tabId, info) => {
    if (info.status === 'loading') void show(tabId, null);
  });

  browser.runtime.onMessage.addListener((msg: unknown, sender, sendResponse) => {
    const m = msg as Message;
    const tabId = sender.tab?.id;
    const url = sender.tab?.url ?? '';
    switch (m.type) {
      case 'clear':
        if (tabId !== undefined) void show(tabId, null);
        return undefined;
      case 'refresh':
        void refresh().then(sendResponse);
        return true;
      case 'tab-matches':
        // From the popup, for the active tab.
        void tabs.get(m.tabId).then(sendResponse);
        return true;
      case 'match':
        // A product page: full matching.
        void (async () => {
          const mt = await matcherFor(sender);
          const matches = mt ? mt.match(m.product) : [];
          if (tabId !== undefined) {
            await show(
              tabId,
              matches.length ? { kind: 'product', url, product: m.product, matches } : null,
            );
          }
          sendResponse({ matches, ready: mt !== null });
        })();
        return true;
      case 'match-many':
        // Search or category page: cards, with the stricter listing rules. `total` covers earlier batches.
        void (async () => {
          const mt = await matcherFor(sender);
          const results = m.items.map((it) => ({
            key: it.key,
            match: mt?.match({ title: it.title, brand: it.brand }, { listing: true })[0] ?? null,
          }));
          sendResponse({ results, ready: mt !== null });
          if (tabId === undefined) return;
          const prev = await tabs.get(tabId);
          const found = results.flatMap((r) => (r.match ? [r.match] : []));
          const base = prev?.kind === 'listing' && prev.url === url ? prev : null;
          const all = [...(base?.matches ?? []), ...found];
          await show(tabId, {
            kind: 'listing',
            url,
            recalled: all.filter((x) => x.level === 'recalled').length,
            likely: all.filter((x) => x.level === 'likely').length,
            possible: all.filter((x) => x.level === 'possible').length,
            matches: all,
          });
        })();
        return true;
      default:
        return undefined;
    }
  });
});
