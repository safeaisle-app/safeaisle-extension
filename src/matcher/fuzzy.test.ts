import { describe, expect, it } from 'vitest';
import type { IndexRecall } from '../recall-index/format';
import { canonical, editDistance, fuzzyBrandPoints, modelSimilarity } from './fuzzy';
import { Matcher, modelsInText, words, type MatchLevel, type ProductInfo } from './matcher';

const recall = (over: Partial<IndexRecall>): IndexRecall => ({
  id: 'X',
  date: '2024-05-01',
  title: 'Recall',
  url: 'https://cpsc.gov/x',
  brands: [],
  products: [],
  models: [],
  upcs: [],
  hazard: '',
  remedy: '',
  ...over,
});
const IP = recall({
  id: 'IP',
  title: 'Instant Brands Recalls Instant Pot Multi-Cookers Due to Burn Hazard',
  brands: ['instant pot'],
  products: ['Instant Pot Multi-Cooker Pressure Cooker'],
  models: ['IPDUO60'],
  upcs: ['00012345678905'],
});
const AF = recall({
  id: 'AF',
  title: 'Acme Air Recalls Air Fryers Due to Fire Hazard',
  brands: ['acme air'],
  products: ['Acme Air Fryer'],
  models: ['AF101'],
});
const OLD = recall({
  id: 'OLD',
  date: '2005-01-01',
  title: 'Zenith Recalls Space Heaters',
  brands: ['zenith'],
  products: ['Zenith Ceramic Space Heater'],
  models: ['ZH40015'],
});
const matcher = new Matcher([IP, AF, OLD], () => new Date('2026-12-06'));
const levelFor = (id: string, p: ProductInfo, listing = false): MatchLevel | null =>
  matcher.match(p, { listing }).find((m) => m.recall.id === id)?.level ?? null;

describe('helpers', () => {
  it('edit distance counts a swap as one edit', () => {
    expect(editDistance('instnat', 'instant')).toBe(1);
    expect(editDistance('AF101', 'AF161')).toBe(1);
    expect(editDistance('ABCDEF', 'UVWXYZ', 2)).toBe(3);
  });
  it.each([
    ['IPDU060', 'IPDUO60', 'lookalike'],
    ['AB1234S', 'AB12345', 'lookalike'],
    ['IPDUO60V2', 'IPDUO60', 'suffix'],
    ['AF161', 'AF101', 'edit'],
    ['IPDUO61', 'IPDUO60', 'edit'],
    ['AF1012', 'AF101', 'edit'], // a digit suffix is only one edit (30), not a variant (45)
  ])('%s ~ %s: %s', (a, b, kind) => expect(modelSimilarity(a, b)?.kind).toBe(kind));
  it.each([
    ['AF10', 'AF16'], // too short for a one-edit match
    ['IPDUO60', 'IPDUO60'], // exact is not fuzzy
    ['XY9000', 'AB1234'],
  ])('%s is not close to %s', (a, b) => expect(modelSimilarity(a, b)).toBeNull());
  it('joined, split and misspelt brands', () => {
    expect(fuzzyBrandPoints([['instant', 'pot']], words('InstantPot Duo'))).toBe(25);
    expect(fuzzyBrandPoints([['instantpot']], words('Instant Pot Duo'))).toBe(25);
    expect(fuzzyBrandPoints([['instant', 'pot']], words('Instnat Pot Duo'))).toBe(20);
    expect(fuzzyBrandPoints([['dreo']], words('Drea heater'))).toBe(0); // short brands need exact
  });
  it('synonyms', () =>
    expect(canonical('Electric Heater and Multi-Cooker')).toBe('space heater and pressure cooker'));
  it('"7-in-1" is not a model number', () => {
    expect(modelsInText('Instant Pot Duo 7-in-1 Electric Pressure Cooker, 3 in 1')).toEqual([]);
    expect(modelsInText('Instant Pot IP-DUO60 7-in-1')).toEqual(['IPDUO60']);
  });
});

describe('near-miss table', () => {
  const ip = (title: string, extra: Partial<ProductInfo> = {}) => ({ title, ...extra });
  it.each<[string, ProductInfo, MatchLevel | null, boolean?]>([
    [
      'exact model',
      ip('Instant Pot IP-DUO60 Pressure Cooker', { brand: 'Instant Pot' }),
      'recalled',
    ],
    ['dashes and case', ip('Instant Pot ip-duo-60 Pressure Cooker'), 'recalled'],
    ['0 for O', ip('Instant Pot IP-DU060 Pressure Cooker', { brand: 'Instant Pot' }), 'likely'],
    [
      'extra suffix (may be the fixed version)',
      ip('Instant Pot IP-DUO60V2 Pressure Cooker'),
      'possible',
    ],
    ['joined brand + synonym', ip('InstantPot IP-DU060 Multicooker'), 'likely'],
    ['brand typo', ip('Instnat Pot IP-DU060 Pressure Cooker'), 'likely'],
    ['one other edit', ip('Instant Pot IP-DUO61 Pressure Cooker'), 'possible'],
    ['no brand', ip('IP-DU060 Pressure Cooker 6 Quart'), 'possible'],
    ['no brand, search card', ip('IP-DU060 Pressure Cooker 6 Quart'), null, true],
    ['different UPC', ip('Instant Pot IP-DU060 Pressure Cooker', { gtin: '012345678999' }), null],
    [
      'model field names another model',
      ip('Instant Pot IP-DU060 Pressure Cooker', { model: 'XZ-9000' }),
      null,
    ],
    [
      'replacement part',
      ip('Replacement Sealing Ring for Instant Pot IP-DU060 Pressure Cooker'),
      'possible',
    ],
    ['unrelated', ip('Mainstays Kettle KT-20001'), null],
  ])('%s', (_, product, want, listing) => expect(levelFor('IP', product, listing)).toBe(want));

  it('a one-character model difference (AF101 vs AF161) is never "Recalled"', () =>
    expect(levelFor('AF', { title: 'Acme Air Fryer AF161', brand: 'Acme Air' })).toBe('possible'));
  it('two look-alike characters are not close', () =>
    expect(
      levelFor('OLD', { title: 'Zenith Ceramic Space Heater ZH-4OO15', brand: 'Zenith' }),
    ).toBeNull());
  it('old recall with one look-alike: possible, not likely', () =>
    expect(
      levelFor('OLD', { title: 'Zenith Ceramic Space Heater ZH-4O015', brand: 'Zenith' }),
    ).toBe('possible'));
  it('explains the near miss', () => {
    const [m] = matcher.match({ title: 'Instant Pot IP-DU060 Pressure Cooker' });
    expect(m).toMatchObject({ reason: 'fuzzy-model', model: 'IPDUO60', pageModel: 'IPDU060' });
    expect(m!.score).toBeGreaterThanOrEqual(90);
  });
});
