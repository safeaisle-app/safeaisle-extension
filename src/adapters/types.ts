import type { ProductInfo } from '../matcher/matcher';

/** One result card on a search or category page. */
export interface ListingCard {
  /** The card element (marked once checked). */
  el: Element;
  /** Where the chip goes: right after this element. */
  titleEl: Element;
  title: string;
  brand?: string;
  /** Link to the product page. */
  href?: string;
}

/** Reads product details from one retailer's product pages. */
export interface SiteAdapter {
  id: string;
  /** Host names this adapter handles, e.g. "www.amazon.com". */
  hosts: string[];
  /** True if the URL is a single-product page (not search, cart, etc.). */
  isProductPage(url: URL): boolean;
  /** Reads the product, or null if the page does not show one (yet). */
  extract(doc: Document, url: URL): ProductInfo | null;
  /** The product title element on a product page, where the Safe Aisle chip is placed. */
  titleElement(doc: Document): Element | null;
  /** True for search results and category pages. */
  isListingPage(url: URL): boolean;
  /** Result cards currently on the page. */
  listingCards(doc: Document): ListingCard[];
}
