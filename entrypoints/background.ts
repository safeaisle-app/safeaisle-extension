import { adapterFor } from '@/src/adapters/sites';
import { isOn, type Settings } from '@/src/settings';
import { Matcher, type ProductInfo, type RecallMatch } from '@/src/matcher/matcher';
import { idbStore } from '@/src/recall-index/idb-store';
import { PUBLIC_KEY } from '@/src/recall-index/public-key';
import { updateIndex, type UpdateResult } from '@/src/recall-index/updater';

const ALARM = 'update-index';
let matcher: Matcher | null = null;

async function loadMatcher(): Promise<Matcher | null> {
  const index = await idbStore.load().catch(() => null);
  matcher = index ? new Matcher(index.recalls) : null;
  return matcher;
}

/** Toolbar badge for a tab: red "!" for a recall, amber "?" for a possible one, empty otherwise. */
async function setBadge(tabId: number, matches: RecallMatch[]): Promise<void> {
  const level = matches[0]?.level;
  await browser.action.setBadgeText({
    tabId,
    text: level === 'recalled' ? '!' : level === 'possible' ? '?' : '',
  });
  if (level) {
    await browser.action.setBadgeBackgroundColor({
      tabId,
      color: level === 'recalled' ? '#FF3B30' : '#F5A623',
    });
    await browser.action.setTitle({
      tabId,
      title:
        level === 'recalled'
          ? 'Safe Aisle: this product was recalled'
          : 'Safe Aisle: possible recall, check the model number',
    });
  } else {
    await browser.action.setTitle({ tabId, title: 'Safe Aisle' });
  }
}

async function refresh(): Promise<UpdateResult> {
  const result = await updateIndex({
    fetch: fetch.bind(globalThis),
    store: idbStore,
    publicKey: PUBLIC_KEY,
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

  // Content scripts send the product they found and get matches back.
  browser.runtime.onMessage.addListener((msg: unknown, sender, sendResponse) => {
    const m = msg as { type?: string; product?: ProductInfo };
    const tabId = sender.tab?.id;
    if (m.type === 'clear') {
      if (tabId !== undefined) void setBadge(tabId, []);
      return undefined;
    }
    if (m.type === 'refresh') {
      void refresh().then(sendResponse);
      return true;
    }
    if (m.type !== 'match' || !m.product) return undefined;
    void (async () => {
      const settings = (await browser.storage.local.get(['enabled', 'sites'])) as Settings;
      const site = sender.tab?.url ? adapterFor(new URL(sender.tab.url))?.id : undefined;
      const mt = isOn(settings, site) ? (matcher ?? (await loadMatcher())) : null;
      const matches = mt ? mt.match(m.product!) : [];
      if (tabId !== undefined) await setBadge(tabId, matches);
      sendResponse({ matches, ready: mt !== null });
    })();
    return true; // keep the channel open for the async reply
  });
});
