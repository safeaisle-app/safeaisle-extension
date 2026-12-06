// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { productFromJsonLd } from './read';
import { adapterFor, amazon, ebay, target, walmart } from './sites';

const page = (name: string): Document =>
  new DOMParser().parseFromString(
    readFileSync(join(__dirname, 'fixtures', name), 'utf8'),
    'text/html',
  );

describe('adapterFor / isProductPage', () => {
  it.each([
    ['https://www.amazon.com/HOMEAL-Rails/dp/B0SAMPLE01?th=1', 'amazon', true],
    ['https://www.amazon.com/s?k=bed+rail', 'amazon', false],
    ['https://www.walmart.com/ip/Harppa-High-Chair/123456', 'walmart', true],
    ['https://www.walmart.com/search?q=chair', 'walmart', false],
    ['https://www.target.com/p/baby-trend-jogger/-/A-12345678', 'target', true],
    ['https://www.target.com/c/strollers/-/N-5xtk3', 'target', false],
    ['https://www.ebay.com/itm/123456789012', 'ebay', true],
    ['https://www.ebay.com/sch/i.html?_nkw=treadmill', 'ebay', false],
  ])('%s', (href, id, product) => {
    const url = new URL(href);
    const a = adapterFor(url);
    expect(a?.id).toBe(id);
    expect(a?.isProductPage(url)).toBe(product);
  });
  it('ignores other sites', () =>
    expect(adapterFor(new URL('https://example.com/dp/B0SAMPLE01'))).toBeUndefined());
});

const url = new URL('https://example.com/');

describe('extract', () => {
  it('Amazon tables: title, brand from "Visit the … Store", model', () =>
    expect(amazon.extract(page('amazon.html'), url)).toEqual({
      title: 'HOMEAL Bed Rails for Elderly Adults Safety, Bed Assist Rail',
      brand: 'HOMEAL',
      model: '317',
    }));
  it('Amazon detail bullets: brand from "Brand:", model and UPC', () =>
    expect(amazon.extract(page('amazon-bullets.html'), url)).toEqual({
      title: 'Hampton Bay Halwin 52 in. Indoor/Outdoor Matte Black Ceiling Fan',
      brand: 'Hampton Bay',
      model: 'AK396H-MBK',
      gtin: '840059614922',
    }));
  it('Walmart __NEXT_DATA__: brand, model, UPC', () =>
    expect(walmart.extract(page('walmart.html'), url)).toEqual({
      title: 'Harppa 4-in-1 Convertible High Chair, Green',
      brand: 'Harppa',
      model: 'BHC001',
      gtin: '840000000017',
    }));
  it('Walmart ignores stale __NEXT_DATA__ after in-app navigation', () =>
    expect(walmart.extract(page('walmart-stale.html'), url)).toEqual({
      title: 'Cosco Kids Simple Fold Baby High Chair, Black',
      brand: 'Cosco Kids',
    }));
  it('Target: brand, and the barcode of the selected variant', () =>
    expect(
      target.extract(
        page('target.html'),
        new URL('https://www.target.com/p/x/-/A-95243098?preselect=95018381'),
      ),
    ).toEqual({
      title: 'Baby Trend Cityscape Jogger Travel System',
      brand: 'Baby Trend',
      gtin: '090014018562',
    }));
  it('Target: no barcode when several variants and none selected', () =>
    expect(
      target.extract(page('target.html'), new URL('https://www.target.com/p/x/-/A-95243098')),
    ).toEqual({
      title: 'Baby Trend Cityscape Jogger Travel System',
      brand: 'Baby Trend',
    }));
  it('JSON-LD Product (eBay and others): brand object, mpn, GTIN-13', () =>
    expect(
      ebay.extract(
        new DOMParser().parseFromString(
          '<script type="application/ld+json">{"@type":"Product","@context":"https://schema.org","name":"Hampton Bay Melrose 52 in. Ceiling Fan","brand":{"@type":"Brand","name":"Hampton Bay"},"mpn":"1005819921","gtin13":"082392521011"}</script>',
          'text/html',
        ),
        url,
      ),
    ).toEqual({
      title: 'Hampton Bay Melrose 52 in. Ceiling Fan',
      brand: 'Hampton Bay',
      model: '1005819921',
      gtin: '082392521011',
    }));
  it('eBay item specifics, dropping "Does not apply"', () =>
    expect(ebay.extract(page('ebay.html'), url)).toEqual({
      title: 'Peloton Tread+ Treadmill - Used, Local Pickup',
      brand: 'Peloton',
    }));
  it('returns null while the page has no product yet', () =>
    expect(
      amazon.extract(new DOMParser().parseFromString('<html></html>', 'text/html'), url),
    ).toBeNull());
  it('survives malformed JSON-LD', () =>
    expect(
      productFromJsonLd(
        new DOMParser().parseFromString(
          '<script type="application/ld+json">{oops</script>',
          'text/html',
        ),
      ),
    ).toBeNull());
});
