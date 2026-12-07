import { describe, expect, it } from 'vitest';
import samples from '../recall-index/fixtures/cpsc-sample.json';
import type { IndexRecall } from '../recall-index/format';
import { normaliseRecall, type CpscRecall } from '../recall-index/normalise';
import { Matcher, modelsInText, words } from './matcher';

const real = (samples as CpscRecall[]).map((r) => normaliseRecall(r)!);
const recall = (over: Partial<IndexRecall>): IndexRecall => ({
  id: 'X1',
  date: '2025-01-01',
  title: 'Acme Recalls Kettles',
  url: 'https://cpsc.gov/x',
  brands: ['acme'],
  products: ['Acme Electric Glass Kettles'],
  models: [],
  upcs: [],
  hazard: '',
  remedy: '',
  ...over,
});
const extra = [
  recall({ id: 'K1', models: ['EK2000', 'EK2100'] }),
  recall({
    id: 'K2',
    title: 'Acme Recalls Toasters',
    products: ['Acme Four-Slice Toasters'],
    models: ['TS40'],
  }),
  recall({
    id: 'N1',
    brands: ['zenith'],
    title: 'Zenith Recalls Space Heaters',
    products: ['Zenith Ceramic Space Heaters'],
  }),
];
const matcher = new Matcher([...real, ...extra], () => new Date('2026-12-06'));
const ids = (r: ReturnType<Matcher['match']>) => r.map((m) => `${m.recall.id}:${m.level}`);

describe('helpers', () => {
  it('drops stop words', () =>
    expect(words('The Acme Kettle, for kitchens')).toEqual(['acme', 'kettle', 'kitchen']));
  it('finds model-like tokens in titles, not sizes or years', () =>
    expect(modelsInText('Acme EK-2000 Kettle 1.7L 2024 Edition 52-inch')).toEqual(['EK2000']));
});

describe('recalled (strong evidence only)', () => {
  it('exact UPC: Hampton Bay fan, any title', () =>
    expect(ids(matcher.match({ title: 'Ceiling fan', gtin: '840059614922' }))).toEqual([
      '26702:recalled',
    ]));
  it('UPC given as EAN-13 with a leading zero', () =>
    expect(ids(matcher.match({ title: 'Fan', gtin: '0840059614922' }))).toEqual([
      '26702:recalled',
    ]));
  it('model field plus brand: HOMEAL Model 317', () =>
    expect(
      ids(
        matcher.match({
          title: 'HOMEAL Bed Rails for Elderly Adults',
          brand: 'HOMEAL',
          model: '317',
        }),
      ),
    ).toEqual(['27104:recalled']));
  it('model in title plus brand from product names: Hampton Bay', () =>
    expect(
      ids(
        matcher.match({
          title: 'Hampton Bay Halwin 52 in. Indoor/Outdoor Fan AK396H-MBK',
          brand: 'Hampton Bay',
        }),
      ),
    ).toEqual(['26702:recalled']));
  it('model in parentheses with brand in title: Harppa BHC001', () =>
    expect(ids(matcher.match({ title: 'Harppa 4-in-1 Convertible High Chair BHC001' }))).toEqual([
      '27112:recalled',
    ]));
  it('Baby Trend stroller model', () =>
    expect(ids(matcher.match({ title: 'Baby Trend Cityscape Jogger', model: 'TJ75B12A' }))).toEqual(
      ['22772:recalled'],
    ));
});

describe('possible (brand + name, nothing to confirm)', () => {
  it('Acme kettle with no model shown', () =>
    expect(ids(matcher.match({ title: 'Acme Electric Glass Kettle 1.7L', brand: 'Acme' }))).toEqual(
      ['K1:possible'],
    ));
});

describe('no match (accuracy first)', () => {
  it('same model number, different brand', () =>
    expect(matcher.match({ title: 'Generic Bed Rail', brand: 'SafeRest', model: '317' })).toEqual(
      [],
    ));
  it('same brand, different model than the recall lists', () =>
    expect(
      matcher.match({ title: 'Acme Electric Glass Kettle', brand: 'Acme', model: 'EK9999' }),
    ).toEqual([]));
  it('same brand, different UPC than the recall lists', () =>
    expect(
      matcher.match({
        title: 'Hampton Bay Halwin Ceiling Fan',
        brand: 'Hampton Bay',
        gtin: '840059600000',
      }),
    ).toEqual([]));
  it('same brand, different product', () =>
    expect(matcher.match({ title: 'Acme Stainless Steel Water Bottle', brand: 'Acme' })).toEqual(
      [],
    ));
  it('similar product, other brand', () =>
    expect(matcher.match({ title: 'Glass Electric Kettle', brand: 'Brevo' })).toEqual([]));
  it('one shared word is not enough', () =>
    expect(matcher.match({ title: 'Zenith Watch', brand: 'Zenith' })).toEqual([]));
  it('UPC on an unrelated product', () =>
    expect(matcher.match({ title: 'Lamp', gtin: '012345678905' })).toEqual([]));
});

describe('extra guards', () => {
  const old = recall({
    id: 'OLD',
    date: '2003-05-01',
    title: 'Acme Recalls Glass Kettles',
    models: [],
  });
  const m = new Matcher(
    [old, recall({ id: 'K1', models: ['EK2000'] })],
    () => new Date('2026-12-06'),
  );
  it('ignores name-only matches older than 15 years', () =>
    expect(ids(m.match({ title: 'Acme Electric Glass Kettle', brand: 'Acme' }))).toEqual([
      'K1:possible',
    ]));
  it('a different model number in the title rules a recall out', () =>
    expect(m.match({ title: 'Acme Electric Glass Kettle EK3500', brand: 'Acme' })).toEqual([]));
  it('the singular and plural forms match', () =>
    expect(ids(m.match({ title: 'Acme Electric Glass Kettles', brand: 'Acme' }))).toEqual([
      'K1:possible',
    ]));
});

describe('ordering', () => {
  it('puts recalled before possible and caps at 3', () => {
    const r = matcher.match({
      title: 'Acme Electric Glass Kettles EK2000 and Acme Four-Slice Toasters TS40',
      brand: 'Acme',
    });
    expect(r.length).toBeLessThanOrEqual(3);
    expect(r[0]?.level).toBe('recalled');
  });
});

describe('accessories and listing cards', () => {
  it('a part "for" a recalled model is only possible, with the accessory reason', () => {
    const [m] = matcher.match({ title: 'Replacement Remote for Acme Kettle EK-2000' });
    expect([m?.recall.id, m?.level, m?.reason]).toEqual(['K1', 'possible', 'accessory']);
  });
  it('the product itself with its model in the title is recalled', () =>
    expect(ids(matcher.match({ title: 'Acme Electric Glass Kettle EK-2000' }))).toEqual([
      'K1:recalled',
    ]));
  it('listing cards: name-only needs the brand stated up front', () => {
    expect(ids(matcher.match({ title: 'Zenith Ceramic Space Heater' }, { listing: true }))).toEqual(
      ['N1:possible'],
    );
    expect(
      matcher.match({ title: 'Ceramic Space Heater, compatible Zenith' }, { listing: true }),
    ).toEqual([]);
  });
  it('listing cards: a weak name overlap is not enough', () =>
    expect(
      matcher.match(
        { title: 'Zenith Ceramic Space Heater with Remote, Thermostat, Timer, Tip-Over Switch' },
        { listing: true },
      ),
    ).toEqual([]));
});
