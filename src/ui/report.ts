import type { ProductInfo, RecallMatch } from '../matcher/matcher';

export const REPO_URL = 'https://github.com/safeaisle-app/safeaisle-extension';

/**
 * A pre-filled GitHub issue for a wrong match. Nothing is sent automatically: the link opens
 * GitHub, where the user reads the text and decides whether to submit it.
 * Only the page's address without its query string is included (no tracking or account parameters).
 */
export function wrongMatchUrl(match: RecallMatch, product: ProductInfo, pageUrl: string): string {
  const u = new URL(pageUrl);
  const page = `${u.origin}${u.pathname}`;
  const body = [
    '**What went wrong?**',
    '<!-- e.g. "this is a different model", "different brand" -->',
    '',
    '---',
    `- Page: ${page}`,
    `- Product: ${product.title}`,
    `- Brand: ${product.brand ?? '(not found)'}`,
    `- Model: ${product.model ?? '(not found)'}`,
    `- UPC: ${product.gtin ?? '(not found)'}`,
    `- Matched recall: ${match.recall.id} (${match.level}, by ${match.reason}${match.model ? ` ${match.model}` : ''})`,
    `- CPSC notice: ${match.recall.url}`,
  ].join('\n');
  const q = new URLSearchParams({
    title: `Wrong match: recall ${match.recall.id}`,
    body,
    labels: 'wrong-match',
  });
  return `${REPO_URL}/issues/new?${q.toString()}`;
}
