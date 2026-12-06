/** User settings in browser.storage.local. Missing values mean "on". */
export const SITES = [
  { id: 'amazon', name: 'Amazon' },
  { id: 'walmart', name: 'Walmart' },
  { id: 'target', name: 'Target' },
  { id: 'ebay', name: 'eBay' },
] as const;

export interface Settings {
  enabled?: boolean;
  /** Per-site switches, keyed by adapter id. */
  sites?: Partial<Record<string, boolean>>;
}

export const isOn = (s: Settings, siteId?: string): boolean =>
  s.enabled !== false && (!siteId || s.sites?.[siteId] !== false);
