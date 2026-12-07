// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { LISTINGS } from './fixtures/listings';
import { amazon, ebay, target, walmart } from './sites';

const doc = (html: string) => new DOMParser().parseFromString(html, 'text/html');

describe('isListingPage', () => {
  it.each([
    [amazon, 'https://www.amazon.com/s?k=kettle', true],
    [amazon, 'https://www.amazon.com/dp/B0A1B2C3D4', false],
    [walmart, 'https://www.walmart.com/search?q=kettle', true],
    [walmart, 'https://www.walmart.com/browse/home/kettles/1', true],
    [walmart, 'https://www.walmart.com/ip/x/1', false],
    [target, 'https://www.target.com/s?searchTerm=kettle', true],
    [target, 'https://www.target.com/c/kettles/-/N-1', true],
    [target, 'https://www.target.com/p/x/-/A-1', false],
    [ebay, 'https://www.ebay.com/sch/i.html?_nkw=kettle', true],
    [ebay, 'https://www.ebay.com/itm/1', false],
  ])('%#', (a, href, want) => expect(a.isListingPage(new URL(href))).toBe(want));
});

describe('listingCards', () => {
  it('Amazon: last heading is the title, first is the brand; skips short titles', () => {
    const cards = amazon.listingCards(doc(LISTINGS.amazon));
    expect(cards.map((c) => [c.title, c.brand])).toEqual([
      ['Electric Glass Kettle EK-2000, 1.7L', 'ACME'],
      ['Stainless Steel Mixing Bowls Set of 5', undefined],
    ]);
    expect(cards[0]!.href).toContain('/dp/B0A1');
  });
  it('Walmart', () =>
    expect(walmart.listingCards(doc(LISTINGS.walmart)).map((c) => c.title)).toEqual([
      'Acme Electric Glass Kettle EK-2000',
      'Mainstays Mixing Bowls, 5 Piece',
    ]));
  it('Target', () => {
    const cards = target.listingCards(doc(LISTINGS.target));
    expect(cards.map((c) => c.title)).toEqual([
      'Acme Electric Glass Kettle EK-2000',
      'Room Essentials Mixing Bowls',
    ]);
    expect(cards[0]!.href).toContain('/p/acme-kettle');
  });
  it('eBay: skips the "Shop on eBay" card', () =>
    expect(ebay.listingCards(doc(LISTINGS.ebay)).map((c) => c.title)).toEqual([
      'Acme Electric Glass Kettle EK-2000 New',
      'Replacement Lid for Acme Kettle EK-2000',
    ]));
});
