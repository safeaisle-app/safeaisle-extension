import { describe, expect, it } from 'vitest';
import samples from './fixtures/cpsc-sample.json';
import {
  brandFromTitle,
  cleanFirm,
  extractModels,
  normaliseModel,
  normaliseRecall,
  normaliseUpc,
  type CpscRecall,
} from './normalise';

const byId = (id: string) => {
  const raw = (samples as CpscRecall[]).find((r) => r.RecallNumber === id);
  if (!raw) throw new Error(`fixture ${id} missing`);
  const entry = normaliseRecall(raw);
  if (!entry) throw new Error(`fixture ${id} did not normalise`);
  return entry;
};

describe('normaliseModel / normaliseUpc', () => {
  it('keeps letters and digits only', () => expect(normaliseModel('ak396h-mbk')).toBe('AK396HMBK'));
  it('pads UPC-A to 14 digits', () => expect(normaliseUpc('840059614922')).toBe('00840059614922'));
  it('rejects codes that are too short or long', () => {
    expect(normaliseUpc('12345')).toBeNull();
    expect(normaliseUpc('123456789012345')).toBeNull();
  });
});

describe('brands', () => {
  it('reads the brand from the title', () => {
    expect(brandFromTitle('HOMEAL US Recalls Portable Bed Rails')).toBe('HOMEAL US');
    expect(brandFromTitle('Harppa Expands Recall of Convertible High Chairs')).toBe('Harppa');
    expect(brandFromTitle('CPSC, Target Announce Recall of Helmets')).toBe('Target');
  });
  it('splits "dba" names and drops legal suffixes and countries', () => {
    expect(cleanFirm('Shenzhen Yiying Industrial Co., Ltd., dba HOMEAL US, of China')).toEqual([
      'shenzhen yiying industrial',
      'homeal',
    ]);
    expect(cleanFirm('Polaris Industries Inc., of Medina, Minnesota')).toEqual([
      'polaris industries',
    ]);
  });
});

describe('extractModels', () => {
  it('finds model lists', () =>
    expect(extractModels('fans with model numbers AK396H-MBK and AK396H-BN. The fans')).toEqual([
      'AK396HMBK',
      'AK396HBN',
    ]));
  it('keeps a short number straight after "Model"', () =>
    expect(extractModels('“Model 317” is printed on labels')).toEqual(['317']));
  it('ignores years, year ranges, measurements and toll-free numbers', () => {
    expect(extractModels('model year 2021-2023 vehicles')).toEqual([]);
    expect(extractModels('Model TJ75B12A, 1-800-328-7363, on the frame')).toEqual(['TJ75B12A']);
    expect(extractModels('model 4500 measures 40 inches tall')).toEqual(['4500']);
    expect(extractModels('style 12 inch and 3000 lbs')).toEqual([]);
  });
});

describe('normaliseRecall on real CPSC records', () => {
  it('HOMEAL bed rails: brand from dba, model from description', () => {
    const r = byId('27104');
    expect(r.brands).toContain('homeal');
    expect(r.models).toContain('317');
    expect(r.date).toBe('2026-11-25');
    expect(r.url).toMatch(/^https:\/\/cpsc\.gov\//);
  });
  it('Hampton Bay fans: UPCs and models', () => {
    const r = byId('26702');
    expect(r.upcs).toEqual(['00840059614922', '00840059615370']);
    expect(r.models).toEqual(expect.arrayContaining(['AK396HMBK', 'AK396HBN']));
    // Title says "... Recalled Due to", so there is no "Brand Recalls" prefix; the brand stays in the
    // product name, which the matcher (M3) also searches.
    expect(r.brands).toEqual(['youngo']);
    expect(r.products.join(' ')).toMatch(/Hampton Bay/);
  });
  it('Polaris: no models invented from model years', () => {
    expect(byId('23760').models.filter((m) => /^20\d\d/.test(m))).toEqual([]);
  });
  it('Baby Trend: phone number is not a model', () => {
    const r = byId('22772');
    expect(r.models).toContain('TJ75B12A');
    expect(r.models).not.toContain('18003287363');
  });
  it('Harppa: model in parentheses', () => expect(byId('27112').models).toContain('BHC001'));
  it('limits hazard and remedy length', () => {
    for (const s of samples as CpscRecall[]) {
      const r = normaliseRecall(s)!;
      expect(r.hazard.length).toBeLessThanOrEqual(300);
      expect(r.remedy.length).toBeLessThanOrEqual(300);
    }
  });
  it('skips records without a title or https link', () =>
    expect(
      normaliseRecall({
        RecallNumber: '1',
        RecallDate: '',
        Title: '',
        URL: null,
        Description: null,
      }),
    ).toBeNull());
});
