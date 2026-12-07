/** Trimmed search-result markup from each site (structure as seen live, Dec 2026). */
export const LISTINGS = {
  amazon: `<div class="s-main-slot">
  <div data-component-type="s-search-result" data-asin="B0A1"><div data-cy="title-recipe">
    <h2><span>ACME</span></h2>
    <a href="/Acme-Kettle/dp/B0A1"><h2><span>Electric Glass Kettle EK-2000, 1.7L</span></h2></a></div></div>
  <div data-component-type="s-search-result" data-asin="B0A2"><div data-cy="title-recipe">
    <a href="/Other/dp/B0A2"><h2><span>Stainless Steel Mixing Bowls Set of 5</span></h2></a></div></div>
  <div data-component-type="s-search-result"><h2>Short</h2></div>
</div>`,
  walmart: `<div>
  <div data-item-id="111"><a href="/ip/acme-kettle/111"><span data-automation-id="product-title">Acme Electric Glass Kettle EK-2000</span></a></div>
  <div data-item-id="222"><a href="/ip/bowls/222"><span data-automation-id="product-title">Mainstays Mixing Bowls, 5 Piece</span></a></div>
</div>`,
  target: `<div>
  <div data-test="ListingPageProductListing"><a href="/p/acme-kettle/-/A-1"><h3>Acme Electric Glass Kettle EK-2000</h3></a></div>
  <div data-test="ListingPageProductListing"><a href="/p/bowls/-/A-2"><h3>Room Essentials Mixing Bowls</h3></a></div>
</div>`,
  ebay: `<ul>
  <li class="s-card"><div class="s-card__title">Shop on eBay</div><a href="https://www.ebay.com/itm/1">x</a></li>
  <li class="s-card"><div class="s-card__title">Acme Electric Glass Kettle EK-2000 New</div><a href="https://www.ebay.com/itm/2">x</a></li>
  <li class="s-card"><div class="s-card__title">Replacement Lid for Acme Kettle EK-2000</div><a href="https://www.ebay.com/itm/3">x</a></li>
</ul>`,
};
