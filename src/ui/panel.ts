import type { ProductInfo, RecallMatch } from '../matcher/matcher';
import { wrongMatchUrl } from './report';

const OWL = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" aria-hidden="true" focusable="false"><path d="M38,52 Q40,48 45,50 L92,80 Q128,70 164,80 L211,50 Q216,48 218,52 L208,146 Q202,214 128,218 Q54,214 48,146 Z" fill="currentColor"/><circle cx="94" cy="132" r="38" fill="var(--sa-eye)"/><circle cx="162" cy="132" r="38" fill="var(--sa-eye)"/><circle cx="94" cy="134" r="18" fill="currentColor"/><circle cx="162" cy="134" r="18" fill="currentColor"/><circle cx="109" cy="117" r="9" fill="#FF3B30"/><circle cx="177" cy="117" r="9" fill="#FF3B30"/></svg>`;

const CSS = `
:host { all: initial; }
.sa {
  --sa-ink: #14161c; --sa-paper: #f6f4ef; --sa-surface: #ffffff; --sa-text-2: #2a2d36; --sa-text-3: #5b5f6b;
  --sa-line: #d9d5cc; --sa-eye: #ffffff; --sa-red: #ff3b30; --sa-red-text: #b91c13; --sa-red-tint: #fff1ef;
  --sa-amber: #f5a623; --sa-amber-text: #8a5300; --sa-amber-tint: #fff6e6;
  position: fixed; z-index: 2147483646; right: 16px; bottom: 16px; width: min(380px, calc(100vw - 32px));
  max-height: calc(100vh - 32px); overflow: auto; box-sizing: border-box;
  font: 400 14px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: var(--sa-ink);
  background: var(--sa-surface); border: 1px solid var(--sa-line); border-radius: 14px;
  box-shadow: 0 1px 2px rgba(20,22,28,.06), 0 12px 32px rgba(20,22,28,.18);
  animation: sa-in 220ms cubic-bezier(0.22, 1, 0.36, 1);
}
@media (prefers-color-scheme: dark) {
  .sa { --sa-ink: #f6f4ef; --sa-surface: #1b1b1d; --sa-text-2: #d6d2c9; --sa-text-3: #a29e95; --sa-line: #34343a;
    --sa-eye: #1b1b1d; --sa-red-text: #ff7a70; --sa-red-tint: #3a1a18; --sa-amber-text: #ffc266; --sa-amber-tint: #382a12; }
}
@media (prefers-reduced-motion: reduce) { .sa { animation: none; } }
@keyframes sa-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
* { box-sizing: border-box; }
.head { display: flex; align-items: center; gap: 10px; padding: 12px 12px 12px 14px; border-radius: 13px 13px 0 0; }
.recalled .head { background: var(--sa-red-tint); color: var(--sa-red-text); }
.possible .head { background: var(--sa-amber-tint); color: var(--sa-amber-text); }
.owl { width: 26px; height: 26px; color: var(--sa-ink); flex: none; }
.label { font-weight: 750; font-size: 15px; letter-spacing: -0.01em; margin: 0; flex: 1; }
.dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 7px; vertical-align: 1px; }
.recalled .dot { background: var(--sa-red); } .possible .dot { background: var(--sa-amber); }
.x { all: unset; cursor: pointer; width: 32px; height: 32px; display: grid; place-items: center; border-radius: 8px; color: var(--sa-text-3); }
.x:hover { background: rgba(127,127,127,.12); color: var(--sa-ink); }
.x:focus-visible, a:focus-visible, .more:focus-visible { outline: 2px solid var(--sa-ink); outline-offset: 2px; }
.body { padding: 14px 16px 16px; }
.title { font-weight: 650; font-size: 14.5px; line-height: 1.35; margin: 0 0 4px; color: var(--sa-ink); }
.meta { margin: 0 0 12px; color: var(--sa-text-3); font-size: 12.5px; }
.hint { margin: 0 0 12px; padding: 8px 10px; border-radius: 8px; background: var(--sa-amber-tint); color: var(--sa-amber-text); font-size: 13px; }
dl { margin: 0 0 14px; display: grid; gap: 8px; }
dt { font-size: 11.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: var(--sa-text-3); }
dd { margin: 2px 0 0; color: var(--sa-text-2); font-size: 13.5px; }
.actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.cta { display: inline-flex; align-items: center; gap: 6px; padding: 9px 14px; border-radius: 9px; background: var(--sa-ink); color: var(--sa-surface);
  font-weight: 650; font-size: 13.5px; text-decoration: none; }
.cta:hover { opacity: .9; }
.wrong { color: var(--sa-text-3); font-size: 12.5px; text-decoration: underline; text-underline-offset: 2px; }
.wrong:hover { color: var(--sa-ink); }
.others { margin: 14px 0 0; padding: 12px 0 0; border-top: 1px solid var(--sa-line); }
.more { all: unset; cursor: pointer; display: block; font-size: 13px; color: var(--sa-text-2); padding: 4px 0; text-decoration: underline; text-underline-offset: 2px; }
.foot { margin: 12px 0 0; font-size: 11.5px; color: var(--sa-text-3); }
`;

const fmtDate = (iso: string) => {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
};

type Child = Node | string | null | undefined | false;
/** Tiny element builder: text is always set as text, never parsed as HTML. */
function h(tag: string, attrs: Record<string, string> = {}, ...children: Child[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  for (const c of children) if (c) el.append(c);
  return el;
}
const svg = (markup: string): Node =>
  document.importNode(
    new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement,
    true,
  );
const CLOSE = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;

export interface PanelOptions {
  matches: RecallMatch[];
  product: ProductInfo;
  pageUrl: string;
  onDismiss: () => void;
}

/** Builds the panel for one match. `onPick` switches to another match; `onClose` closes it. */
export function buildPanel(
  { matches, product, pageUrl }: Omit<PanelOptions, 'onDismiss'>,
  index: number,
  onPick: (i: number) => void = () => undefined,
  onClose: () => void = () => undefined,
): HTMLElement {
  const m = matches[index]!;
  const r = m.recall;
  const recalled = m.level === 'recalled';
  const close = h(
    'button',
    { class: 'x', type: 'button', 'aria-label': 'Close warning' },
    svg(CLOSE),
  );
  close.addEventListener('click', onClose);
  const others = matches
    .map((o, i) => ({ o, i }))
    .filter(({ i }) => i !== index)
    .map(({ o, i }) => {
      const b = h(
        'button',
        { class: 'more', type: 'button', 'data-index': String(i) },
        `${o.level === 'recalled' ? 'Recalled' : 'Possible'}: ${o.recall.title}`,
      );
      b.addEventListener('click', () => onPick(i));
      return b;
    });
  const link = (cls: string, href: string, ...kids: Child[]) =>
    h('a', { class: cls, href, target: '_blank', rel: 'noopener noreferrer' }, ...kids);

  return h(
    'section',
    { class: `sa ${m.level}`, role: 'region', 'aria-label': 'Safe Aisle recall warning' },
    h(
      'div',
      { class: 'head' },
      h('span', { class: 'owl' }, svg(OWL)),
      h(
        'p',
        { class: 'label' },
        h('span', { class: 'dot' }),
        recalled ? 'Recalled' : 'Possible recall',
      ),
      close,
    ),
    h(
      'div',
      { class: 'body' },
      h('p', { class: 'title' }, r.title),
      h('p', { class: 'meta' }, `CPSC recall ${r.id} · ${fmtDate(r.date)}`),
      !recalled &&
        h(
          'p',
          { class: 'hint' },
          "This looks like a product in this recall, but the page doesn't show a model number or UPC to confirm it. Compare the model numbers in the notice with this listing.",
        ),
      h(
        'dl',
        {},
        r.hazard && h('div', {}, h('dt', {}, 'Hazard'), h('dd', {}, r.hazard)),
        r.remedy && h('div', {}, h('dt', {}, 'What to do'), h('dd', {}, r.remedy)),
      ),
      h(
        'div',
        { class: 'actions' },
        link('cta', r.url, 'Read the CPSC notice', h('span', { 'aria-hidden': 'true' }, '↗')),
        link('wrong', wrongMatchUrl(m, product, pageUrl), 'Wrong match?'),
      ),
      others.length > 0 && h('div', { class: 'others' }, ...others),
      h(
        'p',
        { class: 'foot' },
        'Checked on your device by Safe Aisle. Nothing about this page was sent anywhere.',
      ),
    ),
  );
}

/** Shows the panel in a closed shadow root so the retailer's CSS can't touch it (and ours can't touch theirs). */
export function mountPanel(opts: PanelOptions): () => void {
  const host = document.createElement('safe-aisle-warning');
  const root = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = CSS;
  const remove = () => host.remove();
  const render = (index: number) => {
    root.replaceChildren(
      style,
      buildPanel(opts, index, render, () => {
        remove();
        opts.onDismiss();
      }),
    );
  };
  render(0);
  document.documentElement.append(host);
  return remove;
}
