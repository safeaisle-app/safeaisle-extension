import type { MatchLevel, RecallMatch } from '../matcher/matcher';

export const LEVEL_LABEL: Record<MatchLevel, string> = {
  recalled: 'Recalled',
  likely: 'Very likely recalled',
  possible: 'Possible recall',
};

/** Why a non-exact match was shown, for the panel's hint. */
export function matchHint(m: RecallMatch): string | null {
  if (m.level === 'recalled') return null;
  const close =
    m.pageModel && m.model
      ? `Model ${m.pageModel} on this page is close to recalled model ${m.model}. `
      : '';
  if (m.reason === 'accessory')
    return `${close}This looks like a part or accessory made for a recalled product. The recall covers the product itself, so check the notice to see whether this item is included.`;
  if (m.reason === 'fuzzy-model')
    return m.level === 'likely'
      ? `${close}Confirm the model number on the product is ${m.model} before you buy or use it.`
      : `${close}Check the model number on the product against the notice.`;
  return "This looks like a product in this recall, but the page doesn't show a model number or UPC to confirm it. Compare the model numbers in the notice with this listing.";
}
