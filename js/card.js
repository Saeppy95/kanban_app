// card.js — the card editor: every property of a card, its files and comments,
// and the delete action. Opened from every view.
//
// A repeating card is opened *at one iteration* (the chip or calendar entry
// that was clicked). The editor names that iteration, and its "done" box ticks
// only that one; date and repetition fields describe the whole series.

import { store } from './store.js';
import { openModal, confirmDialog, toast } from './ui.js';
import { askWho } from './who.js';
import { renderMarkdown } from './markdown.js';
import { createRichEditor } from './richtext.js';
import { startAtMidnight } from './timefield.js';
import { filesSection } from './attachments.js';
import { t, fmtStamp, fmtDate, fmtDateLong } from './i18n.js';
import {
  TYPES, URGENCIES, REPEATS, esc, todayStr, isDateStr, isoNow, emptyCard,
  nextOpenOccurrence, isOccurrence, isDoneOn, isFiled, effectiveDate,
} from './util.js';

// Ticks or unticks one entry: the iteration of `date`, or a one-off card. A
// ticked appointment leaves the board, so the message says where it went and
// when the series goes on, and can take it back.
export function setTicked(id, date, done) {
  store.setDone(id, date, done);
  const card = store.cards[id];
  if (!card || !done || card.type !== 'date') return;
  const next = card.repeat ? nextOpenOccurrence(card) : null;
  const vars = { title: card.title || '—', date: fmtDate(date), next: fmtDate(next) };
  toast(t(next ? 'toast.appt_done_next' : 'toast.appt_done', vars), 'ok', 7000,
    { action: { label: t('common.undo'), run: () => store.setDone(id, date, false) } });
}

// The done box is there for to-dos and for appointments that exist and are not
// archived as a whole — those have "Reactivate" instead.
const tickable = (card, isNew) => card.type === 'todo' || (card.type === 'date' && !isNew && !card.archived);

const opt = (v, label, sel) => `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(label)}</option>`;

// (what depends on the repetition is filled in by syncNext)
function formHtml(card, isNew, occ) {
  const custom = store.customLists();
  const info = card.type === 'info';
  const noDate = info || !card.date;
  return `
  <form class="card-form" novalidate>
    <p class="occ-banner" hidden>↻ <span class="occ-text"></span></p>

    <label class="field">
      <span>${esc(t('card.title'))}</span>
      <input class="f-title" type="text" maxlength="200" autocomplete="off"
             placeholder="${esc(t('card.title_ph'))}" value="${esc(card.title || '')}">
    </label>

    <div class="field">
      <span>${esc(t('type.label'))}</span>
      <div class="segmented f-type">
        ${TYPES.map(x => `<button type="button" data-v="${x}" class="${card.type === x ? 'on' : ''}">${esc(t('type.' + x))}</button>`).join('')}
      </div>
    </div>

    <p class="hint info-hint"${info ? '' : ' hidden'}>${esc(t('card.info_hint'))}</p>

    <div class="field date-block"${info ? ' hidden' : ''}>
      <span class="f-date-label"></span>
      <div class="row">
        <input class="f-date" type="date" value="${esc(card.date || '')}"${noDate ? ' disabled' : ''}>
        <label class="time-wrap"><small>${esc(t('card.time_from'))}</small>
          <input class="f-time" type="time" value="${esc(card.time || '')}"${noDate ? ' disabled' : ''}
                 title="${esc(t('card.time'))}"></label>
        <label class="time-wrap"><small>${esc(t('card.time_to'))}</small>
          <input class="f-end" type="time" value="${esc(card.end || '')}"${noDate || !card.time ? ' disabled' : ''}
                 title="${esc(t('card.end'))}"></label>
        <label class="check inline">
          <input class="f-nodate" type="checkbox"${noDate ? ' checked' : ''}>
          <span>${esc(t('card.nodate'))}</span>
        </label>
      </div>
    </div>

    <label class="field f-list-wrap"${noDate ? '' : ' hidden'}>
      <span>${esc(t('card.list'))}</span>
      <select class="f-list"${custom.length ? '' : ' disabled'}>
        ${custom.map(l => opt(l.id, l.name, card.list === l.id)).join('')}
      </select>
      ${custom.length ? '' : `<small class="hint warn">${esc(t('card.no_lists'))}</small>`}
    </label>

    <div class="field f-repeat-wrap"${noDate ? ' hidden' : ''}>
      <span>${esc(t('repeat.label'))}</span>
      <div class="row">
        <select class="f-repeat">
          ${opt('', t('repeat.none'), !card.repeat)}
          ${REPEATS.map(r => opt(r, t('repeat.' + r), card.repeat === r)).join('')}
        </select>
        <label class="until-wrap${card.repeat ? '' : ' hidden'}">
          <small>${esc(t('repeat.until'))}</small>
          <input class="f-until" type="date" value="${esc(card.until || '')}">
        </label>
      </div>
      <small class="hint f-next"></small>
    </div>

    <label class="check f-pin-wrap"${info ? '' : ' hidden'}>
      <input class="f-pin" type="checkbox"${card.pinned ? ' checked' : ''}>
      <span>${esc(t('card.pin'))}</span>
    </label>
    <small class="hint f-pin-hint"${info ? '' : ' hidden'}>${esc(t('card.pin_hint'))}</small>

    <div class="two-col${info ? ' one-col' : ''}">
      <label class="field f-urgency-wrap"${info ? ' hidden' : ''}>
        <span>${esc(t('urgency.label'))}</span>
        <select class="f-urgency">
          ${opt('', t('urgency.none'), !card.urgency)}
          ${URGENCIES.map(u => opt(u, t('urgency.' + u), card.urgency === u)).join('')}
        </select>
      </label>
      <div class="field">
        <span id="f-clients-label">${esc(t('client.label'))}</span>
        <div class="client-picks" role="group" aria-labelledby="f-clients-label">${clientPicksHtml(card.clients || [])}</div>
      </div>
    </div>

    <div class="field">
      <span>${esc(t('card.body'))}</span>
      <div class="f-body"></div>
    </div>

    <div class="f-done-wrap${tickable(card, isNew) ? '' : ' hidden'}">
      <label class="check">
        <input class="f-done" type="checkbox"${isDoneOn(card, occ) ? ' checked' : ''}>
        <span class="f-done-label"></span>
      </label>
      <small class="hint f-done-hint"></small>
    </div>

    <p class="card-meta">
      ${card.author ? `${esc(t('card.author'))}: <b>${esc(card.author)}</b>` : ''}
      ${card.created ? ` · ${esc(t('card.created'))}: ${esc(fmtStamp(card.created))}` : ''}
      ${card.archived ? ` · ${esc(t('card.archived_on', { date: fmtStamp(card.archived) }))}` : ''}
    </p>
    <p class="form-error" hidden></p>
  </form>`;
}

// Toggle chips, one per client of the board in the settings' order; a client
// that is on the card but no longer in the settings stays visible, marked (?).
function clientPicksHtml(selected) {
  const known = store.config.clients.map(c => c.name);
  const names = [...known, ...selected.filter(n => !known.includes(n))];
  if (!names.length) return `<small class="hint">${esc(t('client.none_defined'))}</small>`;
  return names.map(name => {
    const on = selected.includes(name);
    return `<button type="button" class="client-pick${on ? ' on' : ''}" data-name="${esc(name)}"
        aria-pressed="${on}" style="--c:${esc(store.clientColor(name))}"><span class="dot"></span>${
        esc(name)}${known.includes(name) ? '' : ' (?)'}</button>`;
  }).join('');
}

function commentHtml(c) {
  let state = '';
  if (c.unread) {
    state = `<footer class="comment-state">
      <span class="badge-new">${esc(t('comments.new'))}</span>
      <button type="button" class="btn small c-read">${esc(t('comments.mark_read'))}</button>
    </footer>`;
  } else if (c.readBy) {
    state = `<footer class="comment-state read">
      <span>✓ ${esc(t('comments.read_by', { name: c.readBy, date: fmtStamp(c.readAt) }))}</span>
      <button type="button" class="linklike c-unread">${esc(t('comments.mark_unread'))}</button>
    </footer>`;
  }
  return `
    <article class="comment${c.unread ? ' unread' : ''}" data-id="${esc(c.id)}">
      <header><b>${esc(c.author || '—')}</b><time>${esc(fmtStamp(c.created))}</time>
        <button class="icon-btn c-del" title="${esc(t('card.delete'))}">✕</button>
      </header>
      <div class="comment-body md">${renderMarkdown(c.text)}</div>
      ${state}
    </article>`;
}

function commentsHtml(cardId) {
  const list = store.commentsOf(cardId);
  const unread = list.filter(c => c.unread).length;
  const info = store.cards[cardId]?.type === 'info';
  return `
    <section class="comments">
      <div class="comments-head">
        <h3>${esc(t('comments.title'))} ${list.length ? `<span class="count">${list.length}</span>` : ''}</h3>
        ${unread > 1 ? `<button type="button" class="btn small c-read-all">${esc(t('comments.mark_all_read'))}</button>` : ''}
      </div>
      ${info ? `<p class="hint comments-hint">${esc(t('comments.unread_hint'))}</p>` : ''}
      <div class="comment-list">
        ${list.length ? list.map(commentHtml).join('')
          : `<p class="muted">${esc(t('comments.none'))}</p>`}
      </div>
      <div class="comment-new">
        <textarea class="c-text" rows="2" placeholder="${esc(t('comments.placeholder'))}"></textarea>
        <button class="btn c-add">${esc(t('comments.add'))}</button>
      </div>
    </section>`;
}

// ---------- the editor ----------

function openEditor(card, { isNew = false, occ: openedAt = null } = {}) {
  const draft = { ...card };
  let occ = openedAt;   // the iteration this editor is about (repeating cards)
  let files = null;
  const m = openModal({
    title: isNew ? t('card.new') : t('card.edit'),
    size: 'wide',
    body: `${formHtml(draft, isNew, occ)}<div class="f-files"></div>${isNew ? '' : commentsHtml(draft.id)}`,
    footer: `
      ${isNew ? '' : `<button class="btn danger f-delete">${esc(t(card.repeat ? 'card.delete_series' : 'card.delete'))}</button>`}
      ${isNew ? '' : (draft.archived
        ? `<button class="btn f-unarchive">${esc(t('archive.restore'))}</button>`
        : `<button class="btn f-archive">${esc(t(card.repeat ? 'card.archive_series' : 'card.archive'))}</button>`)}
      ${isNew ? '' : `<button class="btn f-duplicate">${esc(t('card.duplicate'))}</button>`}
      <span class="spacer"></span>
      <button class="btn f-cancel">${esc(t('card.cancel'))}</button>
      <button class="btn primary f-save">${esc(isNew ? t('card.add') : t('card.save'))}</button>`,
    closeOnScrim: false,
    onClose: () => files?.close(),
  });

  const $ = s => m.body.querySelector(s);
  files = filesSection($('.f-files'), m, isNew ? null : draft.id);
  const notes = createRichEditor($('.f-body'), draft.body || '', { placeholder: t('card.body_ph') });
  const err = $('.form-error');
  const showErr = msg => {
    err.textContent = msg;
    err.hidden = !msg;
  };

  // --- type segmented control ---
  // Info cards are notes: no date, no repetition, no urgency — but they can be
  // pinned to the top of their list instead.
  const syncType = () => {
    const info = draft.type === 'info';
    $('.info-hint').hidden = !info;
    $('.date-block').hidden = info;
    $('.f-pin-wrap').hidden = !info;
    $('.f-pin-hint').hidden = !info;
    $('.f-urgency-wrap').hidden = info;
    $('.two-col').classList.toggle('one-col', info);
    $('.f-done-wrap').classList.toggle('hidden', !tickable(draft, isNew));
    // ticks mean something else in another category; the card's own keeps its state
    $('.f-done').checked = draft.type === card.type && isDoneOn(card, occ);
    if (!info) $('.f-pin').checked = false;
    if (info) { $('.f-nodate').checked = true; $('.f-urgency').value = ''; }
    syncDate();
  };
  m.body.querySelectorAll('.f-type button').forEach(b => {
    b.addEventListener('click', () => {
      if (draft.type === b.dataset.v) return;
      draft.type = b.dataset.v;
      m.body.querySelectorAll('.f-type button').forEach(x => x.classList.toggle('on', x === b));
      syncType();
    });
  });

  // --- date / no-date ---
  const syncTime = () => {
    const noStart = $('.f-time').disabled || !$('.f-time').value;
    $('.f-end').disabled = noStart;
    if (noStart) $('.f-end').value = '';
  };
  const syncDate = () => {
    const noDate = $('.f-nodate').checked;
    $('.f-date').disabled = noDate;
    $('.f-time').disabled = noDate;
    $('.f-list-wrap').hidden = !noDate;
    $('.f-repeat-wrap').hidden = noDate;
    if (noDate) { $('.f-date').value = ''; $('.f-time').value = ''; }
    else if (!$('.f-date').value) $('.f-date').value = todayStr();
    syncTime();
    syncRule();
  };
  // The series as the form describes it right now, or null for a one-off card.
  const series = () => {
    const date = $('.f-date').value, repeat = $('.f-repeat').value;
    return !$('.f-nodate').checked && repeat && isDateStr(date)
      ? { ...draft, date, repeat, until: $('.f-until').value || null } : null;
  };
  // Everything that depends on the repetition: the "next on" hint, the labels
  // and what the done box refers to.
  const syncNext = () => {
    const rule = series();
    const next = rule && nextOpenOccurrence(rule);
    m.body.querySelector('.until-wrap').classList.toggle('hidden', !$('.f-repeat').value);
    $('.f-next').textContent = !rule ? '' : next ? t('card.occurs_next', { date: fmtDateLong(next) }) : '—';
    $('.f-date-label').textContent = t(rule ? 'card.series_start' : 'card.date');
    $('.f-done-label').textContent = rule && occ ? t('card.done_on', { date: fmtDate(occ, true) }) : t('card.done');
    $('.f-done-hint').textContent = draft.type === 'date' ? t(rule ? 'card.done_hint_series' : 'card.done_hint') : '';
    $('.occ-banner').hidden = !(rule && occ && !isNew);
    if (occ) $('.occ-text').textContent = t('card.occurrence', { date: fmtDateLong(occ) });
  };
  // If an edit of the rule means the opened iteration no longer exists, the
  // done box moves on to the next one.
  const syncRule = () => {
    const rule = series();
    if (rule && !(occ && isOccurrence(rule, occ))) {
      occ = nextOpenOccurrence(rule) || rule.date;
      $('.f-done').checked = isDoneOn(rule, occ);
    }
    syncNext();
  };
  $('.f-nodate').addEventListener('change', syncDate);
  $('.f-repeat').addEventListener('change', syncRule);
  $('.f-date').addEventListener('change', syncRule);
  $('.f-until').addEventListener('change', syncRule);
  $('.f-time').addEventListener('input', syncTime);
  const undoPresets = ['.f-time', '.f-end'].map(s => startAtMidnight($(s)));
  syncNext();

  // --- clients ---
  // The card's own order is kept and new picks are appended, so saving a card
  // whose clients were never touched does not rewrite its file.
  const pickedClients = () => {
    const picked = [...m.body.querySelectorAll('.client-pick.on')].map(b => b.dataset.name);
    const kept = (draft.clients || []).filter(n => picked.includes(n));
    return [...kept, ...picked.filter(n => !kept.includes(n))];
  };
  m.body.querySelector('.client-picks').addEventListener('click', e => {
    const b = e.target.closest('.client-pick');
    if (!b) return;
    const on = !b.classList.contains('on');
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  });

  // --- comments ---
  // keeps a comment that is being typed, unless it has just been posted
  const refreshComments = (keepTyped = true) => {
    const typed = keepTyped ? m.body.querySelector('.c-text')?.value || '' : '';
    m.body.querySelector('.comments').outerHTML = commentsHtml(draft.id);
    if (typed) m.body.querySelector('.c-text').value = typed;
    wireComments();
  };
  const wireComments = () => {
    m.body.querySelector('.c-read-all')?.addEventListener('click', async () => {
      const who = await askWho('read');
      if (!who) return;
      store.markCommentsRead(draft.id, who);
      refreshComments();
    });
    m.body.querySelectorAll('.comment .c-read').forEach(b => {
      b.addEventListener('click', async () => {
        const who = await askWho('read');
        if (!who) return;
        store.markCommentsRead(draft.id, who, [b.closest('.comment').dataset.id]);
        refreshComments();
      });
    });
    m.body.querySelectorAll('.comment .c-unread').forEach(b => {
      b.addEventListener('click', () => {
        store.markCommentUnread(draft.id, b.closest('.comment').dataset.id);
        refreshComments();
      });
    });
    m.body.querySelector('.c-add')?.addEventListener('click', async () => {
      const box = m.body.querySelector('.c-text');
      const text = box.value.trim();
      if (!text) return;
      const who = await askWho('comment');
      if (!who) return;
      store.addComment(draft.id, text, who);
      refreshComments(false);
    });
    m.body.querySelectorAll('.comment .c-del').forEach(b => {
      b.addEventListener('click', async () => {
        const id = b.closest('.comment').dataset.id;
        if (!await confirmDialog(t('comments.delete_confirm'))) return;
        store.deleteComment(draft.id, id);
        refreshComments();
      });
    });
  };
  if (!isNew) wireComments();

  // --- collect + validate ---
  const collect = () => {
    undoPresets.forEach(undo => undo());
    const info = draft.type === 'info';
    const noDate = info || $('.f-nodate').checked;
    const out = {
      title: $('.f-title').value.trim(),
      type: draft.type,
      pinned: info && $('.f-pin').checked,
      date: noDate ? null : ($('.f-date').value || null),
      time: noDate ? null : ($('.f-time').value || null),
      end: noDate ? null : ($('.f-end').value || null),
      list: noDate ? ($('.f-list').value || null) : null,
      repeat: noDate ? null : ($('.f-repeat').value || null),
      until: noDate ? null : ($('.f-until').value || null),
      urgency: info ? null : ($('.f-urgency').value || null),
      clients: pickedClients(),
      body: notes.getMarkdown(),
    };
    if (!out.repeat) out.until = null;
    if (!out.time) out.end = null;
    if (!out.title) return { error: t('card.title_required') };
    if (!noDate && !isDateStr(out.date)) return { error: t('card.date_required') };
    if (noDate && !out.list) return { error: t('card.list_required') };
    if (out.end && out.end <= out.time) return { error: t('card.end_before_start') };
    return { value: out };
  };
  // The done box is applied after the fields, by the store: it stands for the
  // whole card or for one iteration, and files an appointment in the archive.
  const write = (id, value) => {
    store.updateCard(id, value);
    const now = store.cards[id];
    const ticked = $('.f-done').checked;
    if (now && tickable(now, isNew) && ticked !== isDoneOn(now, occ)) setTicked(id, occ, ticked);
  };

  m.foot.querySelector('.f-cancel').addEventListener('click', () => m.close());
  m.foot.querySelector('.f-save').addEventListener('click', () => {
    const r = collect();
    if (r.error) { showErr(r.error); return; }
    if (isNew) {
      const { id } = store.newCard({ ...r.value, created: draft.created, author: draft.author });
      write(id, {});
      files.attachTo(id);
      toast(t('toast.card_added'), 'ok', 2000);
    } else {
      write(draft.id, r.value);
    }
    m.close();
  });
  m.foot.querySelector('.f-archive')?.addEventListener('click', () => {
    const r = collect();
    if (!r.error) write(draft.id, r.value);   // keep edits made in this session
    if (!store.cards[draft.id]?.archived) {   // ticking may have done it already
      store.archiveCard(draft.id);
      toast(t('toast.card_archived', { title: draft.title || '—' }), 'ok');
    }
    m.close();
  });
  // The copy gets what is on screen: edits made here are saved to this card
  // first (as Archive does), then the card is copied and the copy opened.
  m.foot.querySelector('.f-duplicate')?.addEventListener('click', async () => {
    const r = collect();
    if (r.error) { showErr(r.error); return; }
    const who = await askWho('card');
    if (!who) return;
    write(draft.id, r.value);
    const copy = store.duplicateCard(draft.id, who);
    m.close();
    toast(t('toast.card_duplicated', { title: copy.title }), 'ok', 2500);
    openCard(copy.id);
  });
  m.foot.querySelector('.f-unarchive')?.addEventListener('click', () => {
    store.unarchiveCard(draft.id);
    toast(t('toast.card_restored', { title: draft.title || '—' }), 'ok');
    m.close();
  });
  m.foot.querySelector('.f-delete')?.addEventListener('click', async () => {
    const question = card.repeat ? 'card.delete_series_confirm' : 'card.delete_confirm';
    if (!await confirmDialog(t(question, { title: draft.title || '—' }))) return;
    store.deleteCard(draft.id);
    toast(t('toast.card_deleted'), 'ok', 2000);
    m.close();
  });

  m.body.querySelector('.card-form').addEventListener('submit', e => e.preventDefault());
  m.body.querySelector('.f-title').addEventListener('input', () => showErr(''));
  return m;
}

// `date` is the iteration that was clicked. Without one a repeating card opens
// at its next iteration.
export function openCard(id, date = null) {
  const card = store.cards[id];
  if (!card) return;
  let occ = card.date || null;
  // (a ticked appointment keeps its date even if the series has moved since)
  if (card.repeat) occ = date && (isOccurrence(card, date) || isFiled(card, date)) ? date : effectiveDate(card);
  openEditor(card, { occ });
}

// New card: the "who are you?" popup comes first, then the editor with the
// author already filled in.
export async function createCard(prefill = {}) {
  const who = await askWho('card');
  if (!who) return;
  openEditor({ ...emptyCard(), created: isoNow(), author: who, ...prefill }, { isNew: true });
}

