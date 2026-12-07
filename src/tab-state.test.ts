import { describe, expect, it } from 'vitest';
import { TabStates, badgeFor, type SessionStore, type TabState } from './tab-state';
import type { RecallMatch } from './matcher/matcher';

const match = (level: RecallMatch['level']): RecallMatch =>
  ({ level, reason: 'upc', recall: { id: 'R1' } }) as unknown as RecallMatch;
const memStore = (): SessionStore & { data: Map<string, unknown> } => {
  const data = new Map<string, unknown>();
  return {
    data,
    get: async (k) => (data.has(k) ? { [k]: data.get(k) } : {}),
    set: async (items) => void Object.entries(items).forEach(([k, v]) => data.set(k, v)),
    remove: async (k) => void data.delete(k),
  };
};
const product: TabState = {
  kind: 'product',
  url: 'u',
  product: { title: 't' },
  matches: [match('recalled')],
};

describe('TabStates', () => {
  it('keeps state per tab and survives a worker restart via session storage', async () => {
    const store = memStore();
    await new TabStates(store).set(4, product);
    expect(await new TabStates(store).get(4)).toEqual(product);
    expect(await new TabStates(store).get(5)).toBeNull();
  });
  it('clears on close or when nothing matched', async () => {
    const store = memStore();
    const t = new TabStates(store);
    await t.set(4, product);
    await t.set(4, { ...product, matches: [] });
    expect(await t.get(4)).toBeNull();
    await t.set(4, product);
    await t.clear(4);
    expect(store.data.size).toBe(0);
  });
});

describe('badgeFor', () => {
  it('product pages: ! or ?', () => {
    expect(badgeFor(product).text).toBe('!');
    expect(badgeFor({ ...product, matches: [match('possible')] }).text).toBe('?');
    expect(badgeFor(null).text).toBe('');
  });
  it('search pages: a count, red when any is recalled', () => {
    const b = badgeFor({
      kind: 'listing',
      url: 'u',
      recalled: 1,
      likely: 0,
      possible: 2,
      matches: [match('recalled'), match('possible'), match('possible')],
    });
    expect([b.text, b.color]).toEqual(['3', '#FF3B30']);
  });
});
