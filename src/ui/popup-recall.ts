import type { TabState } from '../tab-state';
import { h } from './panel';

const fmtDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

/**
 * The popup's card for the active tab: the top recall on a product page, or a count on a search
 * page. Returns null when nothing was found on the tab.
 */
export function buildRecallCard(state: TabState | null, onShow: () => void): HTMLElement | null {
  if (!state || state.matches.length === 0) return null;

  if (state.kind === 'listing') {
    const parts = [
      state.recalled ? `${state.recalled} recalled` : '',
      state.likely ? `${state.likely} very likely` : '',
      state.possible ? `${state.possible} possible` : '',
    ].filter(Boolean);
    return h(
      'section',
      {
        class: `recall ${state.recalled ? 'recalled' : state.likely ? 'likely' : 'possible'}`,
        'aria-label': 'On this page',
      },
      h(
        'p',
        { class: 'level' },
        h('span', { class: 'dot', 'aria-hidden': 'true' }),
        'On this page',
      ),
      h(
        'p',
        { class: 'title' },
        `${parts.join(', ')} ${state.matches.length === 1 ? 'result' : 'results'}`,
      ),
      h('p', { class: 'meta' }, 'Marked on the results. Open a product to see the recall.'),
    );
  }

  const m = state.matches[0]!;
  const r = m.recall;
  const show = h('button', { type: 'button', class: 'show' }, 'Show on page');
  show.addEventListener('click', onShow);
  return h(
    'section',
    { class: `recall ${m.level}`, 'aria-label': 'Recall on this page' },
    h(
      'p',
      { class: 'level' },
      h('span', { class: 'dot', 'aria-hidden': 'true' }),
      m.level === 'recalled'
        ? 'Recalled'
        : m.level === 'likely'
          ? `Very likely recalled: confirm the model number is ${m.model ?? 'in the notice'}`
          : 'Possible recall: check the model number',
    ),
    h('p', { class: 'title' }, r.title),
    h('p', { class: 'meta' }, `CPSC recall ${r.id} · ${fmtDate(r.date)}`),
    r.hazard ? h('p', { class: 'hazard' }, r.hazard) : null,
    h(
      'div',
      { class: 'actions' },
      show,
      h('a', { href: r.url, target: '_blank', rel: 'noopener noreferrer' }, 'Read the CPSC notice'),
    ),
  );
}
