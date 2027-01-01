// labels.js — the small badges every view shows for a card: its clients, its
// files and its comment count. Shared by the board, the calendar and the
// archive so the three never drift apart.

import { store } from './store.js';
import { t } from './i18n.js';
import { esc } from './util.js';

// One chip per client, each in the client's colour.
export const clientChipsHtml = clients => (clients || []).map(name =>
  `<span class="chip chip-client" style="--c:${esc(store.clientColor(name))}">${esc(name)}</span>`).join('');

// The coloured left edge of a card: one client's colour, or bands of colour
// for several, top to bottom in the card's order.
export function clientStripe(clients) {
  const colors = (clients || []).map(name => store.clientColor(name));
  if (!colors.length) return '';
  if (colors.length === 1) return colors[0];
  const step = 100 / colors.length;
  return `linear-gradient(to bottom, ${colors
    .map((c, i) => `${c} ${(i * step).toFixed(2)}% ${((i + 1) * step).toFixed(2)}%`).join(', ')})`;
}

// What countChipsHtml needs, collected once per render instead of per card.
export const cardStats = () => ({ comments: store.commentStats(), files: store.attachmentCounts() });

// "📎 2 💬 3"
export const countChipsHtml = (card, stats) => filesChipHtml(card, stats.files) + commentChipHtml(card, stats.comments);

function filesChipHtml(card, counts) {
  const n = counts.get(card.id);
  if (!n) return '';
  const title = esc(t('files.count', { n }));
  return `<span class="chip chip-files" title="${title}"
    aria-label="${title}"><span aria-hidden="true">📎</span> ${n}</span>`;
}

// red on an info card while one of its comments is unread
function commentChipHtml(card, stats) {
  const st = stats.get(card.id);
  if (!st || !st.total) return '';
  const unread = card.type === 'info' ? st.unread : 0;
  const title = unread
    ? t('comments.count_unread', { n: st.total, u: unread })
    : t('comments.count', { n: st.total });
  return `<span class="chip chip-comments${unread ? ' unread' : ''}" title="${esc(title)}"
    aria-label="${esc(title)}"><span aria-hidden="true">💬</span> ${st.total}</span>`;
}
