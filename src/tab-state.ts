import type { ProductInfo, RecallMatch } from './matcher/matcher';

/** What Safe Aisle found on a tab, kept for the toolbar popup. */
export type TabState =
  | { kind: 'product'; url: string; product: ProductInfo; matches: RecallMatch[] }
  | {
      kind: 'listing';
      url: string;
      recalled: number;
      likely: number;
      possible: number;
      matches: RecallMatch[];
    };

/** Minimal storage interface (browser.storage.session in the extension, a Map in tests). */
export interface SessionStore {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(key: string): Promise<void>;
}

const key = (tabId: number) => `tab:${tabId}`;

/**
 * Per-tab results, in memory plus session storage so they survive the background worker restarting.
 * Session storage is cleared when the browser closes; entries are removed when a tab closes or leaves a match.
 */
export class TabStates {
  private readonly mem = new Map<number, TabState>();
  constructor(private readonly store: SessionStore | undefined) {}

  async set(tabId: number, state: TabState | null): Promise<void> {
    if (!state || state.matches.length === 0) return this.clear(tabId);
    this.mem.set(tabId, state);
    await this.store?.set({ [key(tabId)]: state }).catch(() => undefined);
  }

  async get(tabId: number): Promise<TabState | null> {
    const hit = this.mem.get(tabId);
    if (hit) return hit;
    const stored: Record<string, unknown> =
      (await this.store?.get(key(tabId)).catch(() => ({}))) ?? {};
    const state = (stored[key(tabId)] as TabState | undefined) ?? null;
    if (state) this.mem.set(tabId, state);
    return state;
  }

  async clear(tabId: number): Promise<void> {
    this.mem.delete(tabId);
    await this.store?.remove(key(tabId)).catch(() => undefined);
  }
}

/** Toolbar badge text for a tab: "!" recalled, "?" possible, a count on search pages. */
export function badgeFor(state: TabState | null): { text: string; color?: string; title: string } {
  if (!state || state.matches.length === 0) return { text: '', title: 'Safe Aisle' };
  const red = '#FF3B30';
  const amber = '#F5A623';
  const orange = '#FF6A1A';
  if (state.kind === 'listing') {
    const n = state.recalled + state.likely + state.possible;
    return {
      text: n > 99 ? '99+' : String(n),
      color: state.recalled ? red : state.likely ? orange : amber,
      title: `Safe Aisle: ${state.recalled} recalled, ${state.likely} very likely, ${state.possible} possible on this page`,
    };
  }
  const level = state.matches[0]!.level;
  if (level === 'recalled')
    return { text: '!', color: red, title: 'Safe Aisle: this product was recalled' };
  if (level === 'likely')
    return {
      text: '!',
      color: orange,
      title: 'Safe Aisle: very likely recalled, confirm the model number',
    };
  return { text: '?', color: amber, title: 'Safe Aisle: possible recall, check the model number' };
}
