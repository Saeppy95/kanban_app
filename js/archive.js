// archive.js — the third page. Cards moved out of the way live here, grouped by
// the month they were due (newest first, undated last) so that nothing has to be
// re-created by hand: every card can be reactivated exactly as it was. Ticked
// appointments come here too; one iteration of a series is a row of its own.
//
// Archiving never deletes anything. Deleting from the archive does, and it asks
// first.

import { store } from './store.js';
import { archiveEntries, archiveGroups } from './query.js';
import { clientChipsHtml, cardStats, countChipsHtml } from './labels.js';
import { openCard } from './card.js';
import { confirmDialog, toast } from './ui.js';
import { t, fmtDate, fmtMonthYear, fmtStamp } from './i18n.js';
import { esc, isOccurrence, timeRange } from './util.js';

let root = null;

function rowHtml({ card, date: d, done, whole }, stats) {
  const meta = [];
  if (d) meta.push(`<span class="chip chip-date">${esc(fmtDate(d, true))}${card.time ? ' · ' + esc(timeRange(card)) : ''}${card.repeat ? ' ↻' : ''}</span>`);
  meta.push(`<span class="chip chip-type">${esc(t('type.' + card.type))}</span>`);
  if (card.urgency) meta.push(`<span class="chip chip-urg u-${card.urgency}">${esc(t('urgency.short.' + card.urgency))}</span>`);
  meta.push(clientChipsHtml(card.clients));
  if (card.author) meta.push(`<span class="chip">${esc(card.author)}</span>`);
  meta.push(countChipsHtml(card, stats));

  // a date the series no longer has cannot go back to it
  const restorable = whole || isOccurrence(card, d);
  return `<li class="arc-row${done ? ' done' : ''}" data-id="${esc(card.id)}" data-date="${whole ? '' : esc(d)}">
    <div class="arc-main">
      <div class="arc-title">${esc(card.title || '—')}</div>
      <div class="kcard-meta">${meta.join('')}</div>
      <div class="arc-when">${esc(whole ? t('card.archived_on', { date: fmtStamp(card.archived) }) : t('archive.iteration'))}</div>
    </div>
    <div class="arc-actions">
      ${restorable ? `<button class="btn small a-restore">${esc(t('archive.restore'))}</button>` : ''}
      <button class="btn small danger a-delete">${esc(t('archive.delete'))}</button>
    </div>
  </li>`;
}

function render() {
  if (!root) return;
  const groups = archiveGroups();
  const total = archiveEntries().length;
  const stats = cardStats();

  root.innerHTML = `
    <div class="archive">
      <header class="arc-head">
        <div>
          <h2>${esc(t('archive.title'))} ${total ? `<span class="count">${total}</span>` : ''}</h2>
          <p class="hint">${esc(t('archive.lead'))}</p>
        </div>
        ${total ? `<button class="btn danger a-clear">${esc(t('archive.clear'))}</button>` : ''}
      </header>
      ${groups.length ? groups.map(g => `
        <section class="arc-group">
          <h3>${esc(g.key ? fmtMonthYear(g.key + '-01') : t('archive.nodate'))}
            <span class="count">${g.entries.length}</span></h3>
          <ul>${g.entries.map(e => rowHtml(e, stats)).join('')}</ul>
        </section>`).join('')
        : `<p class="arc-empty">${esc(t('archive.empty'))}</p>`}
    </div>`;

  root.querySelectorAll('.arc-row').forEach(li => {
    const { id, date } = li.dataset;   // date: only for one iteration of a series
    const vars = { title: store.cards[id].title || '—', date: fmtDate(date, true) };
    li.querySelector('.arc-main').addEventListener('click', () => openCard(id, date));
    li.querySelector('.a-restore')?.addEventListener('click', () => {
      if (date) store.setDone(id, date, false);
      else store.unarchiveCard(id);
      toast(t(date ? 'toast.iteration_restored' : 'toast.card_restored', vars), 'ok');
    });
    li.querySelector('.a-delete').addEventListener('click', async () => {
      if (!await confirmDialog(t(date ? 'archive.delete_iteration_confirm' : 'archive.delete_confirm', vars))) return;
      if (date) store.deleteIteration(id, date);
      else store.deleteCard(id);
      toast(t(date ? 'toast.iteration_deleted' : 'toast.card_deleted', vars), 'ok');
    });
  });

  root.querySelector('.a-clear')?.addEventListener('click', async () => {
    if (!await confirmDialog(t('archive.clear_confirm', { n: total }), { okLabel: t('archive.clear') })) return;
    const n = store.emptyArchive();
    toast(t('toast.archive_cleared', { n }), 'ok');
  });
}

export const archive = {
  init(el) {
    root = el;
    store.on('change', () => { if (!root.hidden) render(); });
    window.addEventListener('kb:lang', () => { if (!root.hidden) render(); });
  },
  activate() { render(); },
};
