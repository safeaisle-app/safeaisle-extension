// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RecallMatch } from '../matcher/matcher';
import type { TabState } from '../tab-state';
import { buildRecallCard } from './popup-recall';
import { buildChip, mountProductUi } from './product-ui';

const recall = {
  id: '25-123',
  date: '2025-03-04',
  title: 'Acme Recalls Kettles Due to Burn Hazard',
  url: 'https://www.cpsc.gov/Recalls/2025/acme',
  brands: ['acme'],
  products: ['Acme Kettle'],
  models: ['EK2000'],
  upcs: [],
  hazard: 'The handle can detach, posing a burn hazard.',
  remedy: 'Refund',
};
const m: RecallMatch = { level: 'recalled', reason: 'model', model: 'EK2000', recall };

afterEach(() => document.body.replaceChildren());

describe('buildChip', () => {
  it('labels the level and stops the click reaching the retailer link', () => {
    const onClick = vi.fn();
    const link = document.createElement('a');
    link.href = '#x';
    const outer = vi.fn();
    link.addEventListener('click', outer);
    const chip = buildChip('recalled', onClick);
    link.append(chip);
    chip.click();
    expect(onClick).toHaveBeenCalledOnce();
    expect(outer).not.toHaveBeenCalled();
    expect(chip.textContent).toContain('Recalled');
    expect(chip.getAttribute('aria-label')).toContain('Safe Aisle');
  });
});

describe('mountProductUi', () => {
  it('puts a chip after the title and removes everything on destroy', () => {
    const h1 = document.createElement('h1');
    document.body.append(h1);
    const ui = mountProductUi({
      matches: [m],
      product: { title: 'Acme Kettle' },
      pageUrl: 'https://www.target.com/p/x',
      titleEl: h1,
    });
    expect(h1.nextElementSibling?.tagName.toLowerCase()).toBe('safe-aisle-chip');
    expect(document.querySelector('safe-aisle-warning')).not.toBeNull();
    ui.open(); // reopening is safe
    ui.destroy();
    expect(document.querySelector('safe-aisle-chip, safe-aisle-warning')).toBeNull();
  });
  it('without a title element, only the floating panel/tab is used', () => {
    const ui = mountProductUi({
      matches: [m],
      product: { title: 'x' },
      pageUrl: 'https://www.target.com/p/x',
      titleEl: null,
    });
    expect(document.querySelector('safe-aisle-chip')).toBeNull();
    ui.destroy();
  });
});

describe('popup recall card', () => {
  it('product page: level, title, CPSC number, date, hazard, link and Show on page', () => {
    const onShow = vi.fn();
    const state: TabState = { kind: 'product', url: 'u', product: { title: 'x' }, matches: [m] };
    const card = buildRecallCard(state, onShow)!;
    expect(card.textContent).toContain('Recalled');
    expect(card.textContent).toContain('CPSC recall 25-123 · Mar 4, 2025');
    expect(card.textContent).toContain('burn hazard');
    expect(card.querySelector('a')?.getAttribute('href')).toBe(recall.url);
    card.querySelector('button')!.click();
    expect(onShow).toHaveBeenCalledOnce();
  });
  it('search page: a count', () => {
    const card = buildRecallCard(
      {
        kind: 'listing',
        url: 'u',
        recalled: 1,
        likely: 0,
        possible: 1,
        matches: [m, { ...m, level: 'possible' }],
      },
      () => undefined,
    )!;
    expect(card.textContent).toContain('1 recalled, 1 possible results');
  });
  it('nothing found: no card', () => expect(buildRecallCard(null, () => undefined)).toBeNull());
});

describe('very likely level', () => {
  it('hint, popup and chip name the level and both model numbers', async () => {
    const { matchHint } = await import('./levels');
    const likely: RecallMatch = {
      ...m,
      level: 'likely',
      reason: 'fuzzy-model',
      model: 'IPDUO60',
      pageModel: 'IPDU060',
      score: 95,
    };
    expect(matchHint(likely)).toContain(
      'Model IPDU060 on this page is close to recalled model IPDUO60',
    );
    const card = buildRecallCard(
      { kind: 'product', url: 'u', product: { title: 'x' }, matches: [likely] },
      () => undefined,
    )!;
    expect(card.textContent).toContain('Very likely recalled: confirm the model number is IPDUO60');
    expect(buildChip('likely', () => undefined).textContent).toContain('Very likely recalled');
  });
});

describe('close and reopen', () => {
  it('closing collapses to the edge tab; the tab or chip reopens the panel', () => {
    const roots: ShadowRoot[] = [];
    const orig = Element.prototype.attachShadow;
    const spy = vi.spyOn(Element.prototype, 'attachShadow').mockImplementation(function (
      this: Element,
      init: ShadowRootInit,
    ) {
      const r = orig.call(this, init);
      roots.push(r);
      return r;
    });
    const h1 = document.createElement('h1');
    document.body.append(h1);
    const ui = mountProductUi({
      matches: [m],
      product: { title: 'Acme Kettle' },
      pageUrl: 'https://www.target.com/p/x',
      titleEl: h1,
    });
    const [float, chip] = roots as [ShadowRoot, ShadowRoot];
    const closeBtn = float.querySelector<HTMLButtonElement>('button[aria-label*="lose"]')!;
    closeBtn.click();
    const tab = float.querySelector<HTMLButtonElement>('button.tab')!;
    expect(tab.textContent).toContain('Safe Aisle: Recalled');
    tab.click();
    expect(float.querySelector('button.tab')).toBeNull();
    float.querySelector<HTMLButtonElement>('button[aria-label*="lose"]')!.click();
    chip.querySelector<HTMLButtonElement>('button.chip')!.click();
    expect(float.querySelector('button.tab')).toBeNull();
    ui.destroy();
    spy.mockRestore();
  });
});

describe('chip styles', () => {
  it('do not restyle the panel owl (it must stay visible on the dark panel)', async () => {
    const { CHIP_CSS } = await import('./product-ui');
    expect(CHIP_CSS).not.toMatch(/^\.owl\b/m);
  });
});
