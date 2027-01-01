// Round 6 of client feedback: cards without a time come first in their day,
// appointments can be ticked off into the archive, the time picker starts at
// 00:00. (Files on cards are in files.test.js.)
import { describe, eq, setToday } from './lib.js';
import { reset, snapshot, store } from './fixtures.js';
import * as Q from '../js/query.js';
import * as U from '../js/util.js';
import { startAtMidnight } from '../js/timefield.js';

setToday('2026-10-07');   // a Wednesday; the week is Mon 5 – Sun 11

const board = () => [...Q.boardColumns()].flatMap(([list, es]) => es.map(e => `${list} ${e.card.id}@${e.date}`)).sort();
const archive = () => Q.archiveGroups().map(g => [g.key, g.entries.map(e => `${e.card.id}@${e.date}`)]);
const appt = (extra = {}) => ({ title: 'Physio', type: 'date', time: '10:00', ...extra });

// ---------- 1. no time first ----------

describe('cards without a time come first in their day');
reset({
  late: { title: 'Spät', date: '2026-10-07', time: '18:00' },
  early: { title: 'Früh', date: '2026-10-07', time: '08:00' },
  any: { title: 'Irgendwann', date: '2026-10-07' },
  midnight: { title: 'Mitternacht', date: '2026-10-07', time: '00:00' },
  next: { title: 'Nächste Woche', date: '2026-10-14' },
  done: { title: 'Fertig', date: '2026-10-07', done: true },
});
const column = () => Q.boardColumns().get('wed').map(e => e.card.id);
eq(column(), ['any', 'midnight', 'early', 'late', 'next', 'done'],
  'board: untimed, then by time, then other weeks; ticked to-dos stay at the bottom');
store.setView({ sortDir: 'desc' });
eq(column(), ['next', 'any', 'midnight', 'early', 'late', 'done'], 'dates descending: still untimed first within a day');
store.setView({ sortDir: 'asc', calAllTypes: true });
eq(Q.entriesForDate('2026-10-07').map(e => e.card.id), ['done', 'any', 'midnight', 'early', 'late'], 'calendar: untimed first too');

// ---------- 2. ticking appointments ----------

describe('format: ticked appointments');
const file = '---\ntitle: Physio\ntype: date\ndate: 2026-08-03\ntime: "10:00"\nrepeat: weekly\nuntil: 2027-03-08\n'
  + 'except: [2026-08-10]\nclient: A\ndone_on: [2026-08-03, 2026-10-05]\n---\n';
const parsed = U.parseCardFile('data/cards/p.md', file);
eq([parsed.doneOn, parsed.except], [['2026-08-03', '2026-10-05'], ['2026-08-10']], 'done_on and except are read');
eq(U.serializeCard(parsed), file, '…and round-trip byte-identically');
const single = '---\ntitle: Physio\ntype: date\ndate: 2026-10-05\ndone: true\narchived: 2026-10-07T10:00:00Z\n---\n';
eq(U.serializeCard(U.parseCardFile('data/cards/p.md', single)), single, 'a one-off: done and archived');
eq(U.parseCardFile('data/cards/p.md', '---\ntitle: X\ntype: date\ndate: 2026-10-05\ndone: true\n---\n').done, false,
  'done without archived means nothing on an appointment (older apps never wrote it)');
eq(U.normalizeCard({ type: 'todo', date: '2026-10-05', except: ['2026-10-05'] }).except, [], 'except only exists on a series');

describe('dates taken out of a series');
const gap = { type: 'date', date: '2026-10-05', repeat: 'daily', until: '2026-10-08', except: ['2026-10-06', '2026-10-08'] };
eq(U.occurrences(gap, '2026-10-01', '2026-10-31'), ['2026-10-05', '2026-10-07'], 'they are no occurrences any more');
eq([U.nextOccurrence(gap, '2026-10-06'), U.lastOccurrence(gap, '2026-10-31')], ['2026-10-07', '2026-10-07'], 'next and last skip them');

describe('ticking a one-off appointment');
reset({ p: appt({ date: '2026-10-05', clients: ['A'] }) });
store.setDone('p', '2026-10-05', true);
eq([store.cards.p.done, !!store.cards.p.archived], [true, true], 'done and archived');
eq([board(), Q.entriesForDate('2026-10-05').length, archive()], [[], 0, [['2026-10', ['p@2026-10-05']]]],
  'gone from the board and the calendar, listed in the archive');
store.setDone('p', '2026-10-05', false);
eq([store.cards.p.done, store.cards.p.archived, board()], [false, null, ['mon p@2026-10-05']], 'undone: back where it was');
eq(store.changes().length, 0, '…and nothing left to save');
store.setDone('p', null, true);
store.unarchiveCard('p');
eq([store.cards.p.done, board()], [false, ['mon p@2026-10-05']], 'reactivating it in the archive does the same');

describe('ticking one iteration of an appointment series');
reset({ p: appt({ date: '2026-08-03', repeat: 'weekly' }) });
eq(board(), ['mon p@2026-10-05'], 'this week’s iteration is on the board');
store.setDone('p', '2026-10-05', true);
eq(store.cards.p.archived, null, 'the series itself is not archived');
eq([board(), archive()], [[], [['2026-10', ['p@2026-10-05']]]], 'only the ticked iteration moved to the archive');
eq([Q.entriesForDate('2026-10-05').length, Q.entriesForDate('2026-10-12').length, Q.entriesForDate('2026-09-28').length],
  [0, 1, 1], 'calendar: that date is gone, the ones before and after are not');
eq(Q.counts(), { total: 0, shown: 0 }, 'a card without anything on the board is not counted there');
setToday('2026-10-12');
eq(board(), ['mon p@2026-10-12'], 'next Monday the next iteration is there, open');
setToday('2026-10-07');
store.setDone('p', '2026-10-05', false);
eq([board(), archive(), store.changes().length], [['mon p@2026-10-05'], [], 0], 'reactivated: everything as before');

describe('ticking appointments that are not weekly');
reset({
  d: appt({ date: '2026-10-05', repeat: 'daily', until: '2026-10-09' }),
  m: appt({ date: '2026-09-15', repeat: 'monthly' }),
  e: appt({ date: '2026-08-04', repeat: 'weekly', until: '2026-09-30' }),
});
store.setDone('d', '2026-10-06', true);
store.setDone('m', '2026-10-15', true);
eq(board(), ['fri d@2026-10-09', 'mon d@2026-10-05', 'sun m@2026-11-15', 'thu d@2026-10-08', 'tue e@2026-09-29', 'wed d@2026-10-07'],
  'daily: the other days stay; monthly, ticked ahead of time: the one after; ended: its last one');
store.setDone('e', '2026-09-29', true);
eq(board().filter(x => x.includes(' e@')), [], 'an ended series leaves the board with its last iteration');
eq(U.effectiveDate(store.cards.m), '2026-11-15', 'opened without a date, a series opens at its next open iteration');

describe('to-dos are ticked as before');
reset({ t: { title: 'Aufgabe', date: '2026-08-03', repeat: 'weekly' }, o: { title: 'Einmal', date: '2026-10-06' } });
store.setDone('t', '2026-10-05', true);
store.setDone('o', null, true);
eq([board(), archive(), store.cards.o.archived], [['mon t@2026-10-05', 'tue o@2026-10-06'], [], null], 'they stay on the board');
store.setDone('missing', null, true);
store.cards.t.type = 'info';
store.setDone('t', null, true);
eq(store.cards.t.done, false, 'info cards and missing cards: nothing happens');

describe('the archive holds whole cards and single iterations');
reset({
  s: appt({ date: '2026-08-03', repeat: 'weekly', doneOn: ['2026-08-31', '2026-09-07', '2026-10-05'] }),
  a: appt({ title: 'Alt', date: '2026-09-21', archived: '2026-09-22T10:00:00Z' }),
  w: appt({ title: 'Ganze Serie', date: '2026-09-01', repeat: 'weekly', until: '2026-09-29', doneOn: ['2026-09-01', '2026-09-08'], archived: '2026-10-01T10:00:00Z' }),
  n: { title: 'Notiz', type: 'info', list: 'l-backlog', archived: '2026-10-01T10:00:00Z' },
  x: { title: 'Aktiv', date: '2026-10-08' },
});
eq(archive(), [['2026-10', ['s@2026-10-05']], ['2026-09', ['a@2026-09-21', 's@2026-09-07', 'w@2026-09-01']],
  ['2026-08', ['s@2026-08-31']], ['', ['n@null']]],
'by month, newest first, undated last; an archived series is one row');
store.setView({ search: 'alt' });
eq(archive(), [['2026-09', ['a@2026-09-21']]], 'the search works in the archive');
store.setView({ search: '' });
store.deleteIteration('s', '2026-09-07');
eq([store.cards.s.doneOn, store.cards.s.except], [['2026-08-31', '2026-10-05'], ['2026-09-07']], 'deleting one iteration');
eq(Q.entriesForDate('2026-09-07').length, 0, '…does not bring it back as an open appointment');
store.deleteIteration('s', '2026-09-14');
eq(store.cards.s.except, ['2026-09-07'], 'an iteration that is not in the archive cannot be deleted from it');
eq(store.emptyArchive(), 5, 'emptying the archive counts its rows');
eq([Object.keys(store.cards).sort(), archive()], [['s', 'x'], []], 'archived cards are gone, the running series stays');
eq([store.cards.s.doneOn, store.cards.s.except], [[], ['2026-08-31', '2026-09-07', '2026-10-05']], '…without its ticked dates');
eq([Q.entriesForDate('2026-10-05').length, Q.entriesForDate('2026-10-12').length], [0, 1], '…and with all the others');
eq(store.emptyArchive(), 0, 'emptying an empty archive does nothing');

describe('a series without any date left');
reset({ p: appt({ date: '2026-09-21', repeat: 'weekly', until: '2026-10-05', doneOn: ['2026-09-21', '2026-09-28', '2026-10-05'] }) });
store.addComment('p', 'x', 'Anna');
store.deleteIteration('p', '2026-09-28');
eq(!!store.cards.p, true, 'stays as long as the archive has one of its dates');
store.emptyArchive();
eq([Object.keys(store.cards), Object.keys(store.comments)], [[], []], 'goes with its last one instead of lingering invisibly');
reset({ p: appt({ date: '2026-09-21', repeat: 'weekly', until: '2026-10-05', doneOn: ['2026-09-21', '2026-10-05'] }) });
store.emptyArchive();
eq(Object.keys(store.cards), ['p'], 'a missed iteration keeps it');

describe('changing a series that has ticked iterations');
reset({ p: appt({ date: '2026-08-03', repeat: 'weekly', doneOn: ['2026-08-03', '2026-10-05'] }) });
store.updateCard('p', { date: '2026-08-04' });
eq([board(), archive().flatMap(g => g[1])], [['tue p@2026-10-06'], ['p@2026-10-05', 'p@2026-08-03']], 'moved to Tuesdays: what was done stays done');
store.deleteIteration('p', '2026-08-03');
eq([store.cards.p.doneOn, store.cards.p.except], [['2026-10-05'], []], 'deleting a date the series no longer has needs no exception');
store.updateCard('p', { repeat: null });
eq([board(), archive().flatMap(g => g[1])], [['tue p@2026-08-04'], ['p@2026-10-05']], 'no longer repeating: open, its past stays in the archive');
eq(store.changes()[0].text.includes('done_on: [2026-10-05]'), true, '…and in the file');
const copy = store.duplicateCard('p', 'Anna');
eq([copy.doneOn, copy.except, copy.done, copy.archived], [[], [], false, null], 'a copy starts without ticks and exceptions');

describe('merge: appointments ticked by several people');
const P = appt({ date: '2026-08-03', repeat: 'weekly' });
reset({ p: P });
store.setDone('p', '2026-10-05', true);
let rep = store._mergeIntoDraft(snapshot('sha1', { p: { ...P, doneOn: ['2026-09-28'], urgency: 'today' } }));
eq([store.cards.p.doneOn, store.cards.p.urgency, rep.conflicts], [['2026-09-28', '2026-10-05'], 'today', []], 'different iterations: both stay ticked');
reset({ p: { ...P, doneOn: ['2026-09-28', '2026-10-05'] } });
store.deleteIteration('p', '2026-09-28');
store._mergeIntoDraft(snapshot('sha1', { p: { ...P, doneOn: ['2026-09-21', '2026-09-28'], except: ['2026-10-05'] } }));
eq([store.cards.p.doneOn, store.cards.p.except], [['2026-09-21'], ['2026-09-28', '2026-10-05']], 'deletions from both sides stay deleted');
const O = appt({ date: '2026-10-05' });
reset({ p: O });
store.setDone('p', null, true);
rep = store._mergeIntoDraft(snapshot('sha1', { p: { ...O, done: true, archived: '2026-10-06T08:00:00Z' } }));
eq([rep.conflicts, store.cards.p.archived, store.changes().length], [[], '2026-10-06T08:00:00Z', 0], 'both ticked the same one: no conflict, nothing to save');

// ---------- 3. the time picker ----------

describe('the time picker starts at 00:00');
function timeInput(value = '') {
  const on = {};
  const input = {
    value, disabled: false, validity: { badInput: false },
    closest: () => null,
    addEventListener: (type, fn) => { (on[type] ||= []).push(fn); },
    fire: (type, e = {}) => (on[type] || []).forEach(fn => fn(e)),
    dispatchEvent: e => input.fire(e.type, e),
  };
  globalThis.document = { activeElement: input };
  return { input, undo: startAtMidnight(input) };
}
let { input, undo } = timeInput();
input.fire('pointerdown');
eq(input.value, '00:00', 'pressing on an empty field presets 00:00 for the picker');
input.fire('blur');
eq(input.value, '', 'nothing chosen: the field is empty again');
input.fire('pointerdown');
input.value = '09:00'; input.fire('input');
input.fire('blur');
eq(input.value, '09:00', 'a chosen time stays');
input.fire('pointerdown');
eq(input.value, '09:00', 'a field with a time is left alone');
({ input, undo } = timeInput());
let reported = 0;
input.addEventListener('input', () => { reported++; });
input.fire('pointerdown');
input.fire('keydown', { key: '0' });
input.fire('keydown', { key: '0' });
input.fire('blur');
eq([input.value, reported], ['00:00', 1], 'typed zeros mean midnight, and the form hears about it');
({ input, undo } = timeInput());
input.fire('keydown', { key: 'F4' });
eq(input.value, '00:00', 'a key that opens the picker works like a press');
undo();
eq(input.value, '', 'saving with the preset still showing saves no time');
({ input, undo } = timeInput());
input.fire('keydown', { key: 'Tab' });
eq(input.value, '', 'moving through the form with the keyboard changes nothing');
input.disabled = true;
input.fire('pointerdown');
eq(input.value, '', 'neither does pressing on a disabled field');
({ input, undo } = timeInput());
input.validity.badInput = true;
input.fire('pointerdown');
eq(input.value, '', 'a half-typed time is not overwritten');
({ input, undo } = timeInput());
input.fire('pointerdown');
input.fire('pointercancel');
eq(input.value, '', 'a press that turns into scrolling leaves nothing behind');
input.fire('pointerdown');
document.activeElement = null;
await new Promise(done => setTimeout(done, 850));
eq(input.value, '', '…nor does one that ends outside the field');
delete globalThis.document;
