import type { ProductInfo, RecallMatch } from '../matcher/matcher';
import { LEVEL_LABEL } from './levels';
import { OWL, PANEL_CSS, buildPanel, h, svg } from './panel';

const LABEL = LEVEL_LABEL;

/** Chip under the product title and the small edge tab. Fixed light/dark values so retailer CSS can't change them. */
export const CHIP_CSS = `
:host { all: initial; }
.chip {
  all: unset; box-sizing: border-box; cursor: pointer; display: inline-flex; align-items: center; gap: 7px;
  margin: 6px 0 8px; padding: 4px 10px 4px 6px; border-radius: 999px; border: 1px solid; white-space: nowrap; max-width: 100%;
  font: 600 12.5px/1.3 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; letter-spacing: .005em;
  --sa-eye: #ffffff;
}
.chip.recalled { background: #fff1ef; border-color: #ffc9c4; color: #b91c13; }
.chip.possible { background: #fff6e6; border-color: #f7d9a3; color: #8a5300; }
.chip.likely { background: #fff0e6; border-color: #ffc8a6; color: #a93a06; }
.chip.compact .brand, .chip.compact .sep { display: none; }
.chip:hover { filter: brightness(.97); }
.chip:focus-visible, .tab:focus-visible { outline: 2px solid #14161c; outline-offset: 2px; }
.chip .owl, .tab .owl { flex: none; width: 18px; height: 18px; color: #14161c; display: inline-flex; }
.chip .owl svg, .tab .owl svg { width: 100%; height: 100%; }
.brand { color: #14161c; font-weight: 700; }
.sep { opacity: .45; }
.tab {
  all: unset; box-sizing: border-box; cursor: pointer; position: fixed; z-index: 2147483646; right: 16px; bottom: 16px;
  display: inline-flex; align-items: center; gap: 8px; padding: 8px 14px 8px 10px; border-radius: 999px;
  background: #14161c; color: #f6f4ef; --sa-eye: #14161c;
  font: 650 13px/1.2 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  box-shadow: 0 1px 2px rgba(20,22,28,.2), 0 8px 24px rgba(20,22,28,.25);
  animation: sa-in 200ms cubic-bezier(0.22, 1, 0.36, 1);
}
.tab .owl { color: #f6f4ef; }
.dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }
.recalled .dot, .tab.recalled .dot { background: #ff3b30; }
.possible .dot, .tab.possible .dot { background: #f5a623; }
.likely .dot, .tab.likely .dot { background: #ff6a1a; }
@keyframes sa-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .tab { animation: none; } }
`;

function shadowHost(
  tag: string,
  css: string,
): { host: HTMLElement; root: ShadowRoot; style: HTMLStyleElement } {
  const host = document.createElement(tag);
  // Closed so pages can't reach in; open only in e2e test builds so Playwright can check the UI.
  const root = host.attachShadow({ mode: import.meta.env.MODE === 'e2e' ? 'open' : 'closed' });
  const style = document.createElement('style');
  style.textContent = css;
  root.append(style);
  return { host, root, style };
}

/** "Safe Aisle · Recalled" pill. */
export function buildChip(
  level: RecallMatch['level'],
  onClick: () => void,
  text = LABEL[level],
): HTMLElement {
  const b = h(
    'button',
    { class: `chip ${level}`, type: 'button', 'aria-label': `Safe Aisle: ${text}. Show details` },
    h('span', { class: 'owl' }, svg(OWL)),
    h('span', { class: 'brand' }, 'Safe Aisle'),
    h('span', { class: 'sep', 'aria-hidden': 'true' }, '·'),
    h('span', { class: 'dot', 'aria-hidden': 'true' }),
    text,
  );
  b.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    onClick();
  });
  return b;
}

export interface ProductUi {
  /** Opens the panel (from the chip, the edge tab or the popup's "Show on page"). */
  open(): void;
  destroy(): void;
}

export interface ProductUiOptions {
  matches: RecallMatch[];
  product: ProductInfo;
  pageUrl: string;
  /** Product title element; the chip goes right after it. Without it only the edge tab is used. */
  titleEl: Element | null;
}

/**
 * Product page UI: the panel opens on load; closing it collapses to an edge tab, and the chip under
 * the title stays. Either reopens the panel. Closing lasts only for this page view.
 */
export function mountProductUi({
  matches,
  product,
  pageUrl,
  titleEl,
}: ProductUiOptions): ProductUi {
  const level = matches[0]!.level;
  const float = shadowHost('safe-aisle-warning', PANEL_CSS + CHIP_CSS);
  document.documentElement.append(float.host);

  const showTab = () => {
    const tab = h(
      'button',
      {
        class: `tab ${level}`,
        type: 'button',
        'aria-label': `Safe Aisle: ${LABEL[level]}. Show details`,
      },
      h('span', { class: 'owl' }, svg(OWL)),
      h('span', { class: 'dot', 'aria-hidden': 'true' }),
      `Safe Aisle: ${LABEL[level]}`,
    );
    tab.addEventListener('click', () => open());
    float.root.replaceChildren(float.style, tab);
  };
  const open = (index = 0) => {
    float.root.replaceChildren(
      float.style,
      buildPanel({ matches, product, pageUrl }, index, open, showTab),
    );
  };

  let chipHost: HTMLElement | undefined;
  if (titleEl?.isConnected) {
    const chip = shadowHost('safe-aisle-chip', CHIP_CSS);
    chip.host.style.display = 'block';
    chip.root.append(buildChip(level, () => open()));
    titleEl.insertAdjacentElement('afterend', chip.host);
    chipHost = chip.host;
  }

  open();
  return {
    open: () => open(),
    destroy: () => {
      float.host.remove();
      chipHost?.remove();
    },
  };
}

/** Chip on a search/category result card. Clicking it opens the product page. */
export function mountCardChip(
  titleEl: Element,
  match: RecallMatch,
  href: string | undefined,
): HTMLElement {
  const chip = shadowHost('safe-aisle-chip', CHIP_CSS);
  chip.host.style.display = 'block';
  const text = LABEL[match.level];
  const b = buildChip(
    match.level,
    () => {
      if (href) location.assign(href);
    },
    text,
  );
  // The longest label drops the "Safe Aisle ·" text on narrow cards; the owl and tooltip still show it.
  if (match.level === 'likely') b.classList.add('compact');
  b.setAttribute('title', `Safe Aisle: ${match.recall.title}`);
  b.setAttribute(
    'aria-label',
    `Safe Aisle: ${text}: ${match.recall.title}. Open the product to see details`,
  );
  chip.root.append(b);
  titleEl.insertAdjacentElement('afterend', chip.host);
  return chip.host;
}
