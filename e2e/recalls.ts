import type { IndexRecall, RecallIndex } from '../src/recall-index/format';

/** Fake recalls for the e2e tests. None of them is real; each targets one saved page in e2e/pages. */
const fake = (over: Partial<IndexRecall> & Pick<IndexRecall, 'id' | 'title'>): IndexRecall => ({
  date: '2025-03-04',
  url: `https://www.cpsc.gov/Recalls/${over.id.toLowerCase()}`,
  brands: [],
  products: [],
  models: [],
  upcs: [],
  hazard: 'E2E test recall. The handle can detach, posing a burn hazard.',
  remedy: 'E2E test recall. Nothing to do.',
  ...over,
});

export const RECALLS = {
  /** amazon-product.html and the first card of amazon-search.html: exact model + brand. */
  kettle: fake({
    id: 'E2E-1',
    title: 'E2E TEST: Acme Recalls Electric Glass Kettles Due to Burn Hazard',
    brands: ['acme'],
    products: ['Acme Electric Glass Kettle'],
    models: ['EK2000'],
  }),
  /** amazon-product-near.html shows IP-DU060 (zero for O): a near miss. */
  cooker: fake({
    id: 'E2E-2',
    title: 'E2E TEST: Instant Pot Pressure Cookers Recalled Due to Burn Hazard',
    brands: ['instant pot'],
    products: ['Instant Pot Pressure Cooker'],
    models: ['IPDUO60'],
  }),
  /** walmart-product.html: exact UPC. */
  chair: fake({
    id: 'E2E-3',
    title: 'E2E TEST: Harppa Recalls High Chairs Due to Fall Hazard',
    brands: ['harppa'],
    products: ['Harppa High Chair'],
    upcs: ['00840000000017'],
  }),
  /** target-product.html: brand and name only. */
  heater: fake({
    id: 'E2E-4',
    title: 'E2E TEST: Zenith Recalls Ceramic Space Heaters Due to Fire Hazard',
    brands: ['zenith'],
    products: ['Zenith Ceramic Space Heater'],
    models: ['ZH40015'],
  }),
  /** ebay-product.html shows AF161, a different product: no warning. */
  oven: fake({
    id: 'E2E-5',
    title: 'E2E TEST: Ninja Recalls Toaster Ovens Due to Fire Hazard',
    brands: ['ninja'],
    products: ['Ninja Toaster Oven'],
    models: ['AF101'],
  }),
};

export function fakeIndex(): RecallIndex {
  const recalls = Object.values(RECALLS);
  return {
    format: 1,
    generatedAt: new Date().toISOString(),
    source: 'CPSC',
    count: recalls.length,
    recalls,
  };
}
