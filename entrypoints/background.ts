import { Matcher, type ProductInfo } from '@/src/matcher/matcher';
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

async function refresh(): Promise<UpdateResult> {
  const result = await updateIndex({
    fetch: fetch.bind(globalThis),
    store: idbStore,
    publicKey: PUBLIC_KEY,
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

  // Content scripts (M4) send the product they found and get matches back.
  browser.runtime.onMessage.addListener((msg: unknown, _sender, sendResponse) => {
    const m = msg as { type?: string; product?: ProductInfo };
    if (m.type !== 'match' || !m.product) return undefined;
    void (matcher ? Promise.resolve(matcher) : loadMatcher()).then((mt) =>
      sendResponse({ matches: mt ? mt.match(m.product!) : [], ready: mt !== null }),
    );
    return true; // keep the channel open for the async reply
  });
});
