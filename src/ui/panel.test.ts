// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import type { RecallMatch } from '../matcher/matcher';
import { buildPanel } from './panel';
import { wrongMatchUrl } from './report';
import { listLine, timeAgo } from './status';

const recall = {
  id: '26702',
  date: '2025-07-31',
  title: 'Fans <b>Recalled</b>',
  url: 'https://cpsc.gov/x',
  brands: [],
  products: [],
  models: [],
  upcs: [],
  hazard: 'Blades can detach.',
  remedy: 'Stop using.',
};
const product = { title: 'Fan AK396H', brand: 'Hampton Bay', model: 'AK396H-MBK' };
const recalled: RecallMatch = { level: 'recalled', recall, reason: 'model', model: 'AK396HMBK' };
const possible: RecallMatch = { level: 'possible', recall: { ...recall, id: '2' }, reason: 'name' };

describe('panel', () => {
  const opts = (matches: RecallMatch[]) => ({
    matches,
    product,
    pageUrl: 'https://www.walmart.com/ip/1',
  });
  it('shows recall text as text, never as HTML', () => {
    const el = buildPanel(opts([recalled]), 0);
    expect(el.querySelector('.title')?.textContent).toBe('Fans <b>Recalled</b>');
    expect(el.querySelector('b')).toBeNull();
  });
  it('labels recalled vs possible, and explains possible', () => {
    const r = buildPanel(opts([recalled]), 0);
    expect(r.querySelector('.label')?.textContent).toBe('Recalled');
    expect(r.querySelector('.hint')).toBeNull();
    const p = buildPanel(opts([possible]), 0);
    expect(p.querySelector('.label')?.textContent).toBe('Possible recall');
    expect(p.querySelector('.hint')?.textContent).toContain("doesn't show a model number");
  });
  it('lists other matches and switches to them', () => {
    let picked = -1;
    const el = buildPanel(opts([recalled, possible]), 0, (i) => (picked = i));
    el.querySelector<HTMLButtonElement>('.more')!.click();
    expect(picked).toBe(1);
  });
  it('closes', () => {
    let closed = false;
    const el = buildPanel(opts([recalled]), 0, undefined, () => (closed = true));
    el.querySelector<HTMLButtonElement>('.x')!.click();
    expect(closed).toBe(true);
  });
  it('opens links in a new tab without a referrer', () => {
    const el = buildPanel(opts([recalled]), 0);
    el.querySelectorAll('a').forEach((a) =>
      expect(a.getAttribute('rel')).toBe('noopener noreferrer'),
    );
  });
});

describe('wrong-match link', () => {
  it('pre-fills an issue without the page query string', () => {
    const u = new URL(
      wrongMatchUrl(recalled, product, 'https://www.walmart.com/ip/x/1?affiliate=me&session=abc'),
    );
    expect(u.pathname).toBe('/safeaisle-app/safeaisle-extension/issues/new');
    const body = u.searchParams.get('body')!;
    expect(body).toContain('https://www.walmart.com/ip/x/1');
    expect(body).not.toContain('session=abc');
    expect(body).toContain('recall: 26702 (recalled, by model AK396HMBK)');
  });
});

describe('popup status', () => {
  const now = new Date('2026-12-06T12:00:00Z');
  it('formats ages', () => {
    expect(timeAgo('2026-12-06T11:59:30Z', now)).toBe('just now');
    expect(timeAgo('2026-12-06T07:00:00Z', now)).toBe('5 h ago');
    expect(timeAgo('2026-12-01T12:00:00Z', now)).toBe('5 days ago');
  });
  it('describes each state', () => {
    expect(listLine(undefined, now)).toBe('Not downloaded yet.');
    expect(listLine({ ok: true, count: 10109, generatedAt: '2026-12-06T07:00:00Z' }, now)).toBe(
      '10,109 recalls, built 5 h ago.',
    );
    expect(listLine({ ok: false, error: 'x', kept: 0 }, now)).toMatch(/Couldn't download/);
    expect(
      listLine({ ok: false, error: 'x', kept: 9000, checkedAt: '2026-12-06T11:00:00Z' }, now),
    ).toBe('9,000 recalls (last update failed, 1 h ago).');
  });
});
