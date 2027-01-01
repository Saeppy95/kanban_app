// Files attached to cards: names and limits (js/files.js), the store's
// bookkeeping and merge, and whole saves against a simulated GitHub.
import { describe, eq, setToday } from './lib.js';
import { reset, snapshot, store } from './fixtures.js';
import { FakeGitHub } from './fakegithub.js';
import * as F from '../js/files.js';
import * as U from '../js/util.js';
import { errText } from '../js/i18n.js';

setToday('2026-10-07');

const MB = 1024 * 1024;
const blob = text => new Blob([text]);
const paths = () => Object.keys(store.attachments).sort();
const shas = () => Object.fromEntries(paths().map(p => [p, store.attachments[p].sha]));

// ---------- the rules ----------

describe('file names');
const names = {
  'Lagerplan.png': 'Lagerplan.png',
  'Rechnung März 2026.pdf': 'Rechnung März 2026.pdf',
  'a/b\\c:d*e?f"g<h>i|j.txt': 'a-b-c-d-e-f-g-h-i-j.txt',
  '../../data/config.yml': '-..-data-config.yml',
  '.gitattributes': 'gitattributes',
  '...': 'file',
  '': 'file',
  '  Brief \n vom  Arzt .pdf': 'Brief vom Arzt.pdf',
  'Rechnung\u202efdp.exe': 'Rechnungfdp.exe',
  'CON.txt': '_CON.txt',
  'com1': '_com1',
  'Konzept.pdf': 'Konzept.pdf',
  'Mu\u0308ll.jpg': 'M\u00fcll.jpg',
};
for (const [raw, clean] of Object.entries(names)) eq(F.cleanFileName(raw), clean, `cleanFileName(${JSON.stringify(raw)})`);
eq(F.cleanFileName(null), 'file', 'no name at all');
const long = F.cleanFileName('ä'.repeat(300) + '.pdf');
eq([new TextEncoder().encode(long).length <= 120, long.endsWith('ä.pdf')], [true, true], 'a long name is cut, its ending stays');
eq(F.cleanFileName(long), long, 'cleaning twice changes nothing');
eq(F.freeName('Foto.jpg', ['Foto.jpg', 'foto (2).JPG']), 'Foto (3).jpg', 'a taken name gets a number; case does not count');
eq(F.freeName('Foto.jpg', []), 'Foto.jpg', 'a free name stays');
eq(F.freeName('LIESMICH', ['liesmich']), 'LIESMICH (2)', 'without an ending');

describe('file paths');
eq(F.filePath('putzen-ab12', 'Plan A.png'), 'data/files/putzen-ab12/Plan A.png', 'one folder per card');
eq(F.parseFilePath('data/files/putzen-ab12/Plan A.png'), { cardId: 'putzen-ab12', name: 'Plan A.png' }, 'and back');
eq(['data/files/README.md', 'data/files/', 'data/files/a/', 'data/files/a/b/c.txt', 'data/files//x', 'data/cards/a.md']
  .map(F.parseFilePath), [null, null, null, null, null, null], 'anything else is not an attachment');

describe('what is shown and what is downloaded');
eq(['a.JPG', 'a.jpeg', 'a.png', 'a.gif', 'a.webp', 'a.pdf'].map(F.viewType),
  ['image/jpeg', 'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'application/pdf'], 'images and PDFs open in the browser');
eq(['a.html', 'a.svg', 'a.xml', 'a.htm', 'a.js', 'pdf', 'a.pdf.html', 'a.constructor', 'a.__proto__'].map(F.viewType),
  ['', '', '', '', '', '', '', '', ''], 'nothing that could run scripts does');

describe('limits');
eq(F.refusal({ size: 5 * MB }), null, 'a normal file is fine');
eq(F.refusal({ size: 10 * MB }), null, 'exactly the limit is fine');
eq(F.refusal({ size: 10 * MB + 1 }), 'too_big', 'one byte more is not');
eq(F.refusal({ size: 0 }), 'empty', 'an empty file');
eq(F.refusal({ size: 1, onCard: 20 }), 'card_full', 'a full card');
eq(F.refusal({ size: 1, onBoard: 3000 }), 'board_full', 'a full board');
eq(F.refusal({ size: 2 * MB, repoBytes: 1023 * MB }), 'repo_full', 'a full repository');
eq(F.refusal({ size: MB, repoBytes: 1023 * MB }), null, 'the last bit still fits');

// ---------- the store ----------

describe('files on cards');
reset({ a: { title: 'A', date: '2026-10-07' }, b: { title: 'B', date: '2026-10-08' } }, null,
  { 'data/files/a/x.pdf': 's1', 'data/files/ab/other.pdf': 's9' });
eq(store.attachmentsOf('a'), [{ path: 'data/files/a/x.pdf', name: 'x.pdf', sha: 's1', size: 1000 }], 'listed from the repository tree');
eq(store.attachFile('a', { name: 'x.pdf', sha: 's2', size: 5 }), 'data/files/a/x (2).pdf', 'a second file of that name is numbered');
eq(store.attachFile('gone', { name: 'x.pdf', sha: 's2', size: 5 }), null, 'a card deleted during the upload');
eq(store.changes(), [{ path: 'data/files/a/x (2).pdf', blob: 's2', size: 5 }], 'only the new file is a change');
eq([store.attachmentCounts().get('a'), store.attachmentCounts().get('b')], [2, undefined], 'counted per card');
store.attachFile('b', { name: 'y.pdf', sha: 's2', size: 5 });
eq(store.attachmentUse(), { files: 4, bytes: 2005 }, 'equal contents take space once');
store.detachFile('data/files/a/x (2).pdf');
store.detachFile('data/files/b/y.pdf');
eq(store.changes(), [], 'removed again: nothing to save');
store.detachFile('data/files/a/x.pdf');
eq(store.changes(), [{ path: 'data/files/a/x.pdf', delete: true }], 'removing a stored file');

describe('files follow their card');
reset({ a: { title: 'A', date: '2026-10-07' } }, null, { 'data/files/a/x.pdf': 's1' });
const copy = store.duplicateCard('a', 'Anna');
eq(store.attachmentsOf(copy.id).map(f => [f.name, f.sha]), [['x.pdf', 's1']], 'a duplicate has the same files');
store.deleteCard(copy.id);
eq([paths(), store.changes()], [['data/files/a/x.pdf'], []], 'deleting the copy leaves the original alone');
store.deleteCard('a');
eq(store.changes().map(c => c.path).sort(), ['data/cards/a.md', 'data/files/a/x.pdf'], 'deleting a card deletes its files');
reset({ a: { title: 'A', date: '2026-10-07', archived: '2026-10-07T08:00:00Z' } }, null, { 'data/files/a/x.pdf': 's1' });
store.emptyArchive();
eq([Object.keys(store.cards), paths()], [[], []], 'so does emptying the archive');

// ---------- merging ----------

const A = { title: 'A', date: '2026-10-07' };
// `ours` edits the working copy, `theirs` is what the repository then holds.
function merged(before, ours, theirs, theirCards = { a: A }) {
  reset({ a: A }, null, before);
  ours();
  const report = store._mergeIntoDraft(snapshot('sha1', theirCards, null, theirs));
  return [shas(), report.conflicts.length];
}
const X = 'data/files/a/x.pdf', X2 = 'data/files/a/x (2).pdf', Y = 'data/files/a/y.pdf';
const attach = (name, sha) => () => store.attachFile('a', { name, sha, size: 5 });

describe('merge: files');
eq(merged({}, attach('x.pdf', 'mine'), { [Y]: 'theirs' }), [{ [X]: 'mine', [Y]: 'theirs' }, 0], 'different files: both');
eq(merged({}, attach('x.pdf', 'mine'), { [X]: 'theirs' }), [{ [X2]: 'mine', [X]: 'theirs' }, 0], 'the same name: both, ours renamed');
eq(merged({}, attach('x.pdf', 'same'), { [X]: 'same' }), [{ [X]: 'same' }, 0], 'the very same file: once');
eq(store.changes(), [], '…and nothing left to save');
eq(merged({ [X]: 's1' }, () => store.detachFile(X), { [X]: 's1', [Y]: 's2' }), [{ [Y]: 's2' }, 0], 'removed here stays removed');
eq(merged({ [X]: 's1' }, attach('y.pdf', 'mine'), {}), [{ [Y]: 'mine' }, 0], 'removed there is removed here');
eq(merged({ [X]: 's1' }, () => store.detachFile(X), { [X]: 's2' }), [{ [X]: 's2' }, 0], 'replaced there, removed here: kept');

describe('merge: files of deleted cards');
eq(merged({ [X]: 's1' }, () => store.deleteCard('a'), { [X]: 's1', [Y]: 's2' }), [{}, 0], 'deleted here: files attached there meanwhile go too');
eq(store.changes().map(c => [c.path, c.delete]).sort(), [['data/cards/a.md', true], [X, true], [Y, true]], '…also in the repository');
eq(merged({ [X]: 's1' }, () => {}, {}, {}), [{}, 0], 'deleted there');
eq(merged({ [X]: 's1' }, attach('y.pdf', 'mine'), {}, {}), [{}, 0], 'deleted there while a file was attached here');
eq(merged({ [X]: 's1' }, () => store.deleteCard('a'), { [X]: 's1' }, { a: { ...A, title: 'Neu' } }), [{ [X]: 's1' }, 1],
  'deleted here, edited there: the card comes back with its files');
reset({ a: A });
store.addComment('a', 'Hallo', 'Anna');
const [key] = Object.keys(store.comments);
const withComment = snapshot('sha1', { a: A });
withComment.comments[key] = { ...store.comments[key] };
store._mergeIntoDraft(withComment);
store.deleteCard('a');
const edited = snapshot('sha2', { a: { ...A, title: 'Neu' } });
edited.comments[key] = withComment.comments[key];
store._mergeIntoDraft(edited);
eq(Object.keys(store.comments), [key], '…and with its comments');
eq(merged({}, attach('y.pdf', 'mine'), { 'data/files/by-hand/z.pdf': 's3' })[0]['data/files/by-hand/z.pdf'], 's3',
  'files put there by hand, without a card, are left alone');

// ---------- whole saves ----------

const events = [];
for (const e of ['error', 'lost-files', 'merged']) store.on(e, data => events.push([e, data]));

// A board as a browser holds it after loading it from `gh`.
async function open(files = { 'data/cards/a.md': U.serializeCard({ type: 'todo', ...A }) }) {
  const gh = new FakeGitHub();
  globalThis.fetch = gh.fetch;
  if (files) await gh.commit(files);
  reset();
  store.base = snapshot(null);
  store.resetToBase();
  store._repoSize = null;
  await store.refresh();
  gh.log.length = events.length = 0;
  return gh;
}
const attachBlob = async (name, text) => store.attachFile('a', { ...await store.uploadFile(blob(text)), name });
const saveError = () => store.save().then(() => null, e => e.code);

describe('attach and save');
let gh = await open();
await attachBlob('Plan.pdf', 'PDF-Inhalt \u00e4\u00f6\u00fc');
eq(gh.log, ['POST repos/o/r/git/blobs'], 'the file goes up at once, in one request');
eq(Object.keys(gh.files()), ['data/cards/a.md'], '…but is not part of the board until it is saved');
eq((await store.save()).count, 1, 'saving commits it');
eq(gh.read('data/files/a/Plan.pdf'), 'PDF-Inhalt \u00e4\u00f6\u00fc', 'with exactly these bytes');
eq(gh.commits.get(gh.head).message, 'kanban: add 1', 'as an addition');
eq([store.isDirty(), store._hasDraft], [false, false], 'nothing left to save');
eq(await (await store.downloadFile(store.attachmentsOf('a')[0])).text(), 'PDF-Inhalt \u00e4\u00f6\u00fc', 'and it can be opened again');
gh.log.length = 0;
await store.refresh();
eq(gh.log, ['GET repos/o/r/branches/main'], 'a refresh without news loads nothing');
await gh.commit({ 'data/files/a/Foto.jpg': 'x'.repeat(5000), 'data/cards/b.md': U.serializeCard({ type: 'todo', title: 'B', date: '2026-10-08' }) });
gh.log.length = 0;
await store.refresh();
eq(gh.log.filter(l => l.includes('/blobs/')).length, 1, 'files are listed but not downloaded while loading (the one request is the new card)');
eq(store.attachmentsOf('a').map(f => [f.name, f.size]), [['Foto.jpg', 5000], ['Plan.pdf', 17]], 'with their sizes');
store.duplicateCard('a', 'Anna');
gh.log.length = 0;
await store.save();
eq(gh.log.filter(l => l.startsWith('POST') && l.endsWith('/blobs')).length, 0, 'duplicating a card uploads nothing');
store.deleteCard('a');
await store.save();
eq(Object.keys(gh.files()).filter(p => p.startsWith('data/files/a/') || p === 'data/cards/a.md'), [], 'deleting a card removes its files from the repository');

describe('several people save');
gh = await open();
await attachBlob('Plan.pdf', 'meiner');
await gh.commit({ 'data/files/a/Plan.pdf': 'ihrer' });
await store.save();
eq([gh.read('data/files/a/Plan.pdf'), gh.read('data/files/a/Plan (2).pdf')], ['ihrer', 'meiner'], 'the same name twice: both files survive');
await attachBlob('Neu.pdf', 'neu');
let raced = false;
gh.before = async (method, path) => {
  if (method === 'PATCH' && !raced) { raced = true; await gh.commit({ 'data/files/a/Dazwischen.pdf': 'z' }); }
};
await store.save();
gh.before = null;
eq(store.attachmentsOf('a').map(f => f.name), ['Dazwischen.pdf', 'Neu.pdf', 'Plan (2).pdf', 'Plan.pdf'], 'a commit in the last moment: merged and saved again');
eq(Object.keys(gh.files()).length, 5, '…in the repository as well');

describe('editing while a save is running');
gh = await open();
store.updateCard('a', { title: 'Erster Stand' });
gh.before = async method => {
  if (method !== 'PATCH') return;
  store.updateCard('a', { title: 'Zweiter Stand' });
  store.addComment('a', 'noch schnell', 'Anna');
};
await store.save();
gh.before = null;
eq(gh.read('data/cards/a.md').includes('Erster Stand'), true, 'the commit holds what was there when Save was pressed');
eq([store.cards.a.title, store.changes().length, store._hasDraft], ['Zweiter Stand', 2, true], 'the rest stays as unsaved changes');
store._adopt(JSON.parse(localStorage.getItem(store.key('draft'))));
eq(store.cards.a.title, 'Zweiter Stand', '…and survives a reload');
await store.save();
eq([gh.read('data/cards/a.md').includes('Zweiter Stand'), store.isDirty()], [true, false], 'the next save writes it');

describe('uploads that waited too long');
gh = await open();
await attachBlob('Alt.pdf', 'alt');
store.updateCard('a', { title: 'Neuer Titel' });
gh.collectGarbage();
await attachBlob('Frisch.pdf', 'frisch');
await store.save();
eq(events, [['lost-files', ['Alt.pdf']]], 'the lost file is named');
eq(Object.keys(gh.files()).sort(), ['data/cards/a.md', 'data/files/a/Frisch.pdf'], 'everything else is saved');
eq([gh.read('data/cards/a.md').includes('Neuer Titel'), store.isDirty()], [true, false], '…completely');

describe('a file list GitHub cut short');
gh = await open();
gh.truncated = true;
await gh.commit({ 'data/cards/b.md': U.serializeCard({ type: 'todo', title: 'B', date: '2026-10-08' }) });
await store.refresh();
eq([events.map(([e, x]) => [e, x.code]), Object.keys(store.cards)], [[['error', 'truncated']], ['a']], 'is refused: nothing looks deleted');
store.updateCard('a', { title: 'Neu' });
eq([await saveError(), store.cards.a.title, store.isDirty()], ['truncated', 'Neu', true], 'saving stops too and keeps the changes');

describe('a cache written by a version without files');
gh = await open({ 'data/cards/a.md': U.serializeCard({ type: 'todo', ...A }), 'data/files/a/x.pdf': 'x' });
const old = JSON.parse(localStorage.getItem(store.key('cache')));
delete old.attachments;
const reload = async draft => {
  localStorage.setItem(store.key('cache'), JSON.stringify(old));
  store.base = snapshot(null);
  store._loadCache();
  store.resetToBase();
  if (draft) { store.updateCard('a', { title: 'Entwurf' }); }
};
await reload();
eq(store.attachmentsOf('a'), [], 'it knows no files…');
await store.refresh();
eq(store.attachmentsOf('a').map(f => f.name), ['x.pdf'], '…so they are fetched although the commit is the same');
await reload(true);
await store.save();
eq([Object.keys(gh.files()).sort(), store.attachmentsOf('a').length], [['data/cards/a.md', 'data/files/a/x.pdf'], 1],
  'a save from that state does not delete them');

describe('an answer that arrives after a save');
gh = await open();
await gh.commit({ 'data/cards/b.md': U.serializeCard({ type: 'todo', title: 'B', date: '2026-10-08' }) });
let release;
const held = new Promise(done => { release = done; });
let first = true;
gh.before = async (method, path) => { if (first && path.includes('/git/trees/')) { first = false; await held; } };
const refreshing = store.refresh();
await new Promise(done => setTimeout(done, 20));
store.updateCard('a', { title: 'Gespeichert' });
await store.save();
release();
await refreshing;
gh.before = null;
eq([store.cards.a.title, Object.keys(store.cards).sort(), store.isDirty()], ['Gespeichert', ['a', 'b'], false], 'does not bring the older state back');

describe('an empty repository');
gh = await open(null);
store.newCard({ title: 'Erste', date: '2026-10-07' });
eq(await store.uploadFile(blob('x')).then(() => null, e => e.code), 'empty-repo', 'takes no files yet, and says so');
await store.save();
const [firstId] = Object.keys(store.cards);
store.attachFile(firstId, { ...await store.uploadFile(blob('x')), name: 'x.txt' });
await store.save();
eq(gh.read(`data/files/${firstId}/x.txt`), 'x', 'after the first save they work');

describe('how full the repository is');
gh = await open();
gh.sizeKB = 900 * 1024;
eq(await store.repoSize(), 900 * MB, 'GitHub counts in KB');
gh.log.length = 0;
await store.uploadFile(blob('12345'));
eq([await store.repoSize(), gh.log.length], [900 * MB + 5, 1], 'asked only once in a while; own uploads count in between');
store._repoSize = null;
gh.answer = async () => ({ status: 500, json: { message: 'boom' } });
eq(await store.repoSize(), 0, 'unknown if GitHub does not say');

describe('too many uploads in a short time');
gh = await open();
gh.answer = async () => ({ status: 403, json: { message: 'You have exceeded a secondary rate limit. Please wait a few minutes before you try again.' } });
eq(await store.uploadFile(blob('x')).then(() => null, e => e.code), 'rate-limit', 'is not mistaken for a token without access');

describe('no token');
gh = await open();
store.settings.token = '';
eq(await store.uploadFile(blob('x')).then(() => null, e => e.code), 'no-token', 'nothing is sent');
eq(gh.log, [], '…at all');
eq(errText({ code: 'truncated' }).startsWith('GitHub returned only part'), true, 'known errors are translated');
eq([errText(new Error('Eigenartig')), errText({ code: 'api', message: 'Bad' })].join(), 'Eigenartig,Bad', 'others keep their message');
delete globalThis.fetch;
