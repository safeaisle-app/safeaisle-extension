import { SITES, isOn, type Settings } from '@/src/settings';
import { listLine, type IndexStatus } from '@/src/ui/status';
import { versionLabel } from '@/src/version';
import type { TabState } from '@/src/tab-state';
import { buildRecallCard } from '@/src/ui/popup-recall';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

async function load(): Promise<Settings & { indexStatus?: IndexStatus }> {
  return (await browser.storage.local.get(['enabled', 'sites', 'indexStatus'])) as Settings & {
    indexStatus?: IndexStatus;
  };
}

function render(s: Settings & { indexStatus?: IndexStatus }): void {
  const on = isOn(s);
  $<HTMLInputElement>('enabled').checked = on;
  const ready = !!(s.indexStatus?.ok && s.indexStatus.count) || !!s.indexStatus?.kept;
  const strong = (text: string, cls?: string) => {
    const el = document.createElement('strong');
    el.textContent = text;
    if (cls) el.className = cls;
    return el;
  };
  $('summary').replaceChildren(
    ...(!on
      ? [strong('Paused.'), ' Turn on to check products for recalls.']
      : ready
        ? [
            strong('On.', 'ok'),
            ' Product pages on the sites below are checked against CPSC recalls on this device.',
          ]
        : [strong('On,'), ' waiting for the recall list.']),
  );

  const list = $('sites');
  list.setAttribute('aria-disabled', String(!on));
  list.replaceChildren(
    ...SITES.map((site) => {
      const id = `site-${site.id}`;
      const li = document.createElement('li');
      const name = Object.assign(document.createElement('label'), {
        htmlFor: id,
        textContent: site.name,
      });
      const sw = Object.assign(document.createElement('label'), { className: 'switch' });
      const input = Object.assign(document.createElement('input'), { id, type: 'checkbox' });
      input.setAttribute('role', 'switch');
      const track = document.createElement('span');
      track.setAttribute('aria-hidden', 'true');
      sw.append(input, track);
      li.append(name, sw);
      input.checked = s.sites?.[site.id] !== false;
      input.disabled = !on;
      input.addEventListener('change', async () => {
        const cur = await load();
        await browser.storage.local.set({ sites: { ...cur.sites, [site.id]: input.checked } });
      });
      return li;
    }),
  );
  $('list').textContent = listLine(s.indexStatus, new Date());
}

$('version').textContent = versionLabel(browser.runtime.getManifest().version).slice(1);
$<HTMLInputElement>('enabled').addEventListener('change', async (e) => {
  await browser.storage.local.set({ enabled: (e.target as HTMLInputElement).checked });
});
$('refresh').addEventListener('click', async () => {
  const b = $<HTMLButtonElement>('refresh');
  b.disabled = true;
  b.textContent = 'Checking…';
  await browser.runtime.sendMessage({ type: 'refresh' }).catch(() => undefined);
  b.disabled = false;
  b.textContent = 'Check for updates';
});
browser.storage.onChanged.addListener(() => void load().then(render));
void load().then(render);

/** The recall found on the active tab, if any. */
async function showTabRecall(): Promise<void> {
  // E2E test builds open the popup as a page, so the test passes the product tab's id.
  const forced =
    import.meta.env.MODE === 'e2e'
      ? Number(new URLSearchParams(location.search).get('tabId')) || undefined
      : undefined;
  const [tab] = forced
    ? [{ id: forced }]
    : await browser.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) return;
  const tabId = tab.id;
  const state = (await browser.runtime
    .sendMessage({ type: 'tab-matches', tabId })
    .catch(() => null)) as TabState | null;
  const card = buildRecallCard(state, () => {
    void browser.tabs.sendMessage(tabId, { type: 'show-panel' }).catch(() => undefined);
    window.close();
  });
  $('recall').replaceChildren(...(card ? [card] : []));
}
void showTabRecall();
