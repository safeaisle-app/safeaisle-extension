import type { ProductInfo } from '../matcher/matcher';

/** Reads product details from one retailer's product pages. */
export interface SiteAdapter {
  id: string;
  /** Host names this adapter handles, e.g. "www.amazon.com". */
  hosts: string[];
  /** True if the URL is a single-product page (not search, cart, etc.). */
  isProductPage(url: URL): boolean;
  /** Reads the product, or null if the page does not show one (yet). */
  extract(doc: Document, url: URL): ProductInfo | null;
}
