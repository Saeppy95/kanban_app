// Round 5 of client feedback: comment counts and unread comments on info
// cards, several clients per card, duplicating a card.
import { describe, eq, setToday } from './lib.js';
import { reset, snapshot, store } from './fixtures.js';
import * as Q from '../js/query.js';
import * as U from '../js/util.js';

setToday('2026-10-22');

// ---------- file format ----------

describe('format: flow lists');
eq(U.parseFlowList('A'), ['A'], 'a bare name is a one-item list');
eq(U.parseFlowList('[A, B]'), ['A', 'B'], 'plain items');
eq(U.parseFlowList('["Müller, Hans", B]'), ['Müller, Hans', 'B'], 'a quoted item may contain a comma');
eq(U.parseFlowList("[O'Brien, 'x, y', 'it''s']"), ["O'Brien", 'x, y', "it's"], 'apostrophes inside plain names; single-quoted items');
eq(U.parseFlowList('[A, , B]'), ['A', 'B'], 'empty items are dropped');
eq(U.parseFlowList('"[A, B]"'), ['A', 'B'], 'a list an older app version wrote back as one quoted string');
eq(U.parseFlowList('"[A]"'), ['[A]'], '…but a quoted name in brackets stays a name');
eq([U.flowItem('Müller, Hans'), U.flowItem('B'), U.flowItem('[x]')], ['"Müller, Hans"', 'B', '"[x]"'], 'flowItem quotes when needed');

describe('format: several clients per card');
const one = '---\ntitle: Zahnarzt\ntype: date\ndate: 2026-08-20\ntime: "12:30"\nurgency: today\nclient: A\ncreated: 2026-08-03T12:06:28Z\nauthor: Fabian\n---\n';
eq(U.parseCardFile('data/cards/z.md', one).clients, ['A'], 'one client is read as a list of one');
eq(U.serializeCard(U.parseCardFile('data/cards/z.md', one)), one, 'a card with one client round-trips byte-identically');
const many = U.serializeCard({ title: 'T', type: 'todo', clients: ['A', 'Müller, Hans', "O'Brien"] });
eq(many.split('\n').find(l => l.startsWith('client:')), `client: [A, "Müller, Hans", O'Brien]`, 'several clients are one flow list');
eq(U.parseCardFile('a/b.md', many).clients, ['A', 'Müller, Hans', "O'Brien"], '…and read back unchanged');
eq(U.serializeCard({ title: 'T', type: 'todo', clients: [] }).includes('client'), false, 'no client, no key');
eq(U.normalizeCard({ type: 'todo', client: 'A' }).clients, ['A'], 'a draft card from ≤0.4 with `client` becomes `clients`');
eq('client' in U.normalizeCard({ type: 'todo', client: 'A' }), false, '…and loses the old property');
eq(U.normalizeCard({ type: 'todo', clients: ['A', 'A', ' ', 'B '] }).clients, ['A', 'B'], 'clients are trimmed and unique');

describe('format: comment read state');
const old = '---\nauthor: Bea\ncreated: 2026-08-02T09:40:00Z\n---\n\nHat angerufen.\n';
const oc = U.parseCommentFile('data/comments/k/c-1.md', old);
eq([oc.unread, oc.readBy], [false, ''], 'a comment from before 0.5 counts as read');
eq(U.serializeComment(oc), old, '…and round-trips byte-identically');
const fresh = U.serializeComment({ author: 'Bea', created: '2026-10-22T09:40:00Z', unread: true, text: 'Neu' });
eq(fresh, '---\nauthor: Bea\ncreated: 2026-10-22T09:40:00Z\nunread: true\n---\n\nNeu\n', 'an unread comment carries `unread: true`');
const read = U.serializeComment({ author: 'Bea', created: '2026-10-22T09:40:00Z', unread: false, readBy: 'Mara', readAt: '2026-10-22T10:05:00Z', text: 'Neu' });
eq(read, '---\nauthor: Bea\ncreated: 2026-10-22T09:40:00Z\nread_by: Mara\nread_at: 2026-10-22T10:05:00Z\n---\n\nNeu\n', 'a read one, who and when');
const rc = U.parseCommentFile('data/comments/k/c-2.md', read);
eq([rc.unread, rc.readBy, rc.readAt], [false, 'Mara', '2026-10-22T10:05:00Z'], '…parsed back');
eq(U.parseCommentFile('data/comments/k/c-3.md', '---\nunread: true\nread_by: Mara\n---\n').unread, false,
  'a recorded reader wins over a stale unread flag');

// ---------- store ----------

describe('store: comments on info cards start unread');
reset({ n: { title: 'Notiz', type: 'info', list: 'l-backlog' }, t: { title: 'Aufgabe', date: '2026-10-22' } });
const c1 = store.addComment('n', 'erste', 'Bea');
const c2 = store.addComment('n', 'zweite', 'Chris');
const c3 = store.addComment('t', 'zur Aufgabe', 'Bea');
eq([c1.unread, c2.unread, c3.unread], [true, true, false], 'unread on an info card only');
eq(store.commentStats().get('n'), { total: 2, unread: 2 }, 'commentStats counts total and unread');
eq(store.markCommentsRead('n', 'Mara', [c1.id]), 1, 'marking one');
eq([store.comments[`n/${c1.id}`].readBy, store.comments[`n/${c2.id}`].unread], ['Mara', true], '…touches only that one');
eq(store.markCommentsRead('n', 'Anna'), 1, '"all" marks the remaining unread one');
eq(store.commentStats().get('n'), { total: 2, unread: 0 }, 'nothing unread any more');
store.markCommentUnread('n', c2.id);
eq([store.comments[`n/${c2.id}`].unread, store.comments[`n/${c2.id}`].readBy], [true, ''], 'mark as unread again');
eq(store.changes().filter(c => c.path.startsWith('data/comments/')).length, 3, 'every comment is a file to save');

describe('store: duplicating a card');
reset({
  w: { title: 'Wochenplan', date: '2026-08-03', repeat: 'weekly', urgency: 'today', clients: ['A', 'B'],
    doneOn: ['2026-10-19'], body: 'Notiz *mit* Text', created: '2026-08-03T12:04:06Z', author: 'Sabine' },
  a: { title: 'Alt', type: 'info', list: 'l-backlog', pinned: true, archived: '2026-09-01T10:00:00Z' },
});
store.addComment('w', 'bleibt beim Original', 'Bea');
const copy = store.duplicateCard('w', 'Mara');
eq(copy.title, 'Wochenplan (Copy)', 'title gets " (Copy)"');
eq([copy.type, copy.date, copy.repeat, copy.urgency, copy.clients, copy.body],
  ['todo', '2026-08-03', 'weekly', 'today', ['A', 'B'], 'Notiz *mit* Text'], 'everything else is the same');
eq([copy.doneOn, copy.done], [[], false], 'ticks start open');
eq(copy.author, 'Mara', 'created by whoever duplicated it');
eq(copy.created.slice(0, 10), '2026-10-22', '…and created now, not on the original’s date');
eq(copy.id !== 'w' && !!store.cards[copy.id], true, 'a new card with its own id');
eq(store.commentsOf(copy.id).length, 0, 'comments stay with the original');
eq(store.cards.w.doneOn, ['2026-10-19'], 'the original is unchanged');
const acopy = store.duplicateCard('a', 'Anna');
eq([acopy.archived, acopy.pinned, acopy.list], [null, true, 'l-backlog'], 'a copy of an archived card is active, pin and list kept');
eq(store.duplicateCard('missing', 'X'), null, 'nothing to copy, nothing happens');

describe('store: renaming and removing clients');
reset({ x: { title: 'X', clients: ['A', 'B'] }, y: { title: 'Y', clients: ['B'] } },
  { clients: [{ name: 'A', color: '#111111' }, { name: 'B', color: '#222222' }] });
store.renameClient('B', 'Bea');
eq([store.cards.x.clients, store.cards.y.clients], [['A', 'Bea'], ['Bea']], 'rename follows into every card');
store.renameClient('A', 'Bea');
eq(store.cards.x.clients, ['A', 'Bea'], 'renaming onto an existing name is refused');
store.removeClient('Bea');
eq([store.cards.x.clients, store.cards.y.clients], [['A'], []], 'remove takes it off every card');

describe('store: drafts written by 0.4');
reset({ x: { title: 'X', clients: ['A'] } });
store._adopt({
  baseSha: 'sha0', comments: {}, config: store.config,
  cards: { x: { id: 'x', title: 'X', type: 'todo', date: null, time: null, end: null, list: 'l-backlog',
    urgency: null, client: 'B', repeat: null, until: null, done: false, doneOn: [], pinned: false,
    archived: null, created: null, author: '', body: '' } },
});
eq([store.cards.x.clients, 'client' in store.cards.x], [['B'], false], 'an unsaved 0.4 edit of the client survives the update');

// ---------- merge ----------

describe('merge: clients of a card are a set');
const C = { title: 'C', clients: ['A'] };
reset({ c: C });
store.updateCard('c', { clients: ['A', 'B'] });
store._mergeIntoDraft(snapshot('sha1', { c: { ...C, clients: ['A', 'D'] } }));
eq(store.cards.c.clients, ['A', 'B', 'D'], 'both sides add a client: both kept');
reset({ c: { ...C, clients: ['A', 'B'] } });
store.updateCard('c', { clients: ['B'] });
store._mergeIntoDraft(snapshot('sha1', { c: { ...C, clients: ['A', 'B'], urgency: 'today' } }));
eq([store.cards.c.clients, store.cards.c.urgency], [['B'], 'today'], 'a local removal survives an unrelated remote edit');
reset({ c: C });
store.updateCard('c', { title: 'C2' });
store._mergeIntoDraft(snapshot('sha1', { c: { ...C, clients: [] } }));
eq([store.cards.c.clients, store.cards.c.title], [[], 'C2'], 'a remote removal is adopted');

describe('merge: read marks');
reset({ n: { title: 'N', type: 'info', list: 'l-backlog' } });
const cm = store.addComment('n', 'Hallo', 'Bea');
const key = `n/${cm.id}`;
const saved = snapshot('sha1', { n: { title: 'N', type: 'info', list: 'l-backlog' } });
saved.comments[key] = { ...cm };
store._setBase(saved); store.resetToBase();            // the unread comment is saved
const remote = snapshot('sha2', { n: { title: 'N', type: 'info', list: 'l-backlog' } });
remote.comments[key] = { ...cm, unread: false, readBy: 'Mara', readAt: '2026-10-22T11:00:00Z' };
store.updateCard('n', { title: 'N2' });                // an unrelated local edit
store._mergeIntoDraft(remote);
eq([store.comments[key].unread, store.comments[key].readBy], [false, 'Mara'], 'someone else marking it read is adopted');

// ---------- query ----------

describe('query: filter and sort with several clients');
reset({
  ab: { title: 'ab', clients: ['A', 'B'], list: 'l-backlog' },
  b: { title: 'b', clients: ['B'], list: 'l-backlog' },
  none: { title: 'none', list: 'l-backlog' },
});
const titles = () => (Q.boardColumns().get('l-backlog') || []).map(e => e.card.title);
store.setView({ clients: ['A'] });
eq(titles(), ['ab'], 'filter A: the card with A among its clients');
store.setView({ clients: ['B'] });
eq(titles().sort(), ['ab', 'b'], 'filter B: both cards that concern B');
store.setView({ clients: [''] });
eq(titles(), ['none'], '"no client" finds cards without any');
store.setView({ clients: ['A', ''] });
eq(titles().sort(), ['ab', 'none'], 'several filter values: any of them');
store.setView({ clients: [], sort: 'client', sortDir: 'asc' });
eq(titles(), ['ab', 'b', 'none'], 'sorted by the first client, cards without one last');
