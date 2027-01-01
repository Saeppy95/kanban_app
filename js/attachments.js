// attachments.js — the "Files" section of the card editor: attach, open,
// download and remove. The rules (limits, names, what may be shown) are in
// js/files.js, storing is in js/store.js.
//
// A file goes to GitHub the moment it is picked and is on the card as soon as it
// has arrived — like a comment, it does not wait for "Save card". A card that is
// still being created has no folder yet; its files are handed over when it is.
// Uploads run one after the other and carry on if the editor is closed.

import { store } from './store.js';
import { GHError } from './github.js';
import { openModal, confirmDialog, toast } from './ui.js';
import { t, errText, fmtSize } from './i18n.js';
import { esc } from './util.js';
import { LIMITS, PHOTO, cleanFileName, freeName, viewType, isImage, refusal } from './files.js';

// Files on their way: { file, target }. A target is one editor's destination,
// { cardId, files } — `files` collects them while there is no card yet.
const jobs = [];
let queue = Promise.resolve();

export const uploadsRunning = () => jobs.length;

const filesOf = target => (target.cardId ? store.attachmentsOf(target.cardId) : target.files);

// ---------- attaching ----------

// Phone photos are far larger than any screen needs. Returns a smaller JPEG, or
// the file as it is if it is small already, no photo, or in a format this
// browser cannot read (HEIC outside Safari).
async function shrinkPhoto(file) {
  if (!/\.(jpe?g|png|webp|bmp|hei[cf])$/i.test(file.name)) return file;
  if (isImage(file.name) && file.size <= PHOTO.leaveBelow) return file;
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise((ok, fail) => { img.onload = ok; img.onerror = fail; img.src = url; });
    const scale = Math.min(1, PHOTO.maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const g = canvas.getContext('2d');
    g.fillStyle = '#fff';   // JPEG has no transparency
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, canvas.width, canvas.height);
    const jpeg = await new Promise(done => canvas.toBlob(done, 'image/jpeg', PHOTO.quality));
    if (!jpeg || (isImage(file.name) && jpeg.size >= file.size)) return file;
    return new File([jpeg], file.name.replace(/\.[^.]*$/, '.jpg'));
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// How full the data repository is, at the least.
const repoBytes = async () => Math.max(store.attachmentUse().bytes, await store.repoSize());

// Uploads one file and puts it on its card. Returns why not, or null.
async function attach({ file: original, target }) {
  try {
    const file = await shrinkPhoto(original);
    const why = refusal({
      size: file.size,
      onCard: filesOf(target).length,
      onBoard: store.attachmentUse().files,
      repoBytes: await repoBytes(),
    });
    if (why) {
      return t('files.refused.' + why, {
        max: fmtSize(why === 'repo_full' ? LIMITS.repoBytes : LIMITS.fileBytes),
        n: why === 'card_full' ? LIMITS.perCard : LIMITS.perBoard,
      });
    }
    const stored = { ...await store.uploadFile(file), name: cleanFileName(file.name) };
    if (target.cardId) store.attachFile(target.cardId, stored);
    else target.files.push({ ...stored, name: freeName(stored.name, target.files.map(f => f.name)) });
    return null;
  } catch (e) {
    return e instanceof GHError ? errText(e) : t('files.unreadable');
  }
}

function add(files, target) {
  const batch = [...files].map(file => ({ file, target }));
  if (!batch.length) return;
  const changed = () => store.emit('change', { source: 'upload' });
  jobs.push(...batch);
  changed();
  queue = queue.then(async () => {
    const failed = new Map();   // reason -> file names
    for (const job of batch) {
      const why = target.cancelled ? null : await attach(job);
      if (why) failed.set(why, [...(failed.get(why) || []), job.file.name]);
      jobs.splice(jobs.indexOf(job), 1);
      changed();
    }
    for (const [why, names] of failed) toast(t('files.failed', { names: names.join(', '), why }), 'err', 10000);
    const size = await repoBytes();
    if (!failed.size && size > LIMITS.repoWarnBytes) {
      toast(t('files.nearly_full', { size: fmtSize(size), max: fmtSize(LIMITS.repoBytes) }), 'info', 9000);
    }
  });
}

// ---------- opening ----------

function saveAs(blob, name) {
  const a = document.createElement('a');
  // the neutral type makes every browser download it instead of showing it
  a.href = URL.createObjectURL(new Blob([blob], { type: 'application/octet-stream' }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

const download = async file => saveAs(await store.downloadFile(file), file.name);

async function showImage(file) {
  let url = '';
  const m = openModal({
    title: file.name,
    size: 'wide image-view',
    body: `<p class="muted">${esc(t('files.loading'))}</p>`,
    footer: `<button class="btn fi-save">${esc(t('files.download'))}</button>
      <span class="spacer"></span>
      <button class="btn fi-close">${esc(t('settings.close'))}</button>`,
    onClose: () => URL.revokeObjectURL(url),
  });
  m.foot.querySelector('.fi-close').addEventListener('click', () => m.close());
  try {
    const blob = await store.downloadFile(file);
    url = URL.createObjectURL(new Blob([blob], { type: viewType(file.name) }));
    m.foot.querySelector('.fi-save').addEventListener('click', () => saveAs(blob, file.name));
    m.body.innerHTML = `<img src="${url}" alt="${esc(file.name)}">`;
  } catch (e) {
    m.close();
    throw e;
  }
}

// The tab has to be opened within the click, before the download starts, or the
// browser blocks it as a pop-up. Its address stays valid while the app is open.
async function showPdf(file) {
  const tab = window.open('', '_blank');
  if (!tab) return download(file);
  tab.document.body.textContent = t('files.loading');
  try {
    const blob = await store.downloadFile(file);
    tab.location.replace(URL.createObjectURL(new Blob([blob], { type: 'application/pdf' })));
  } catch (e) {
    tab.close();
    throw e;
  }
}

const open = file => (isImage(file.name) ? showImage : viewType(file.name) ? showPdf : download)(file);

// ---------- the section ----------

const icon = name => (isImage(name) ? '🖼️' : viewType(name) ? '📄' : '📎');

function rowHtml(f) {
  return `<li data-name="${esc(f.name)}">
    <button type="button" class="fi-open"><span aria-hidden="true">${icon(f.name)}</span>
      <span class="fi-name">${esc(f.name)}</span></button>
    <small>${esc(fmtSize(f.size))}</small>
    ${viewType(f.name) ? `<button type="button" class="icon-btn fi-save" title="${esc(t('files.download'))}">⬇</button>` : ''}
    <button type="button" class="icon-btn fi-del" title="${esc(t('files.remove'))}">✕</button>
  </li>`;
}

// `modal` is the editor's modal: files can be dropped anywhere on it. `cardId`
// is null for a card that is still being created.
export function filesSection(host, modal, cardId) {
  const target = { cardId, files: [], cancelled: false };
  // only the list is ever drawn again: a file input that is replaced while its
  // dialog is open would lose what was picked
  host.innerHTML = `
    <section class="files">
      <div class="files-head">
        <h3>${esc(t('files.title'))} <span class="count"></span></h3>
        <button type="button" class="btn small fi-add">${esc(t('files.add'))}</button>
        <input type="file" multiple hidden>
      </div>
      <ul class="file-list"></ul>
      <p class="hint">${esc(t('files.hint', { max: fmtSize(LIMITS.fileBytes) }))}</p>
    </section>`;
  const $ = s => host.querySelector(s);

  const render = () => {
    const files = filesOf(target);
    const waiting = jobs.filter(j => (target.cardId ? j.target.cardId === target.cardId : j.target === target));
    $('.count').textContent = files.length || '';
    $('.file-list').innerHTML = files.map(rowHtml).join('') + waiting.map(j => `
      <li class="busy"><span class="fi-name">${esc(j.file.name)}</span>
        <small>${esc(t('files.uploading'))}</small></li>`).join('');
  };
  const unsubscribe = store.on('change', render);
  render();

  const input = $('input');
  $('.fi-add').addEventListener('click', () => input.click());
  input.addEventListener('change', () => {
    add(input.files, target);
    input.value = '';   // so the same file can be picked again
  });
  // without this, a file dropped next to the section would replace the app
  modal.scrim.addEventListener('dragover', e => {
    if (e.dataTransfer.types.includes('Files')) e.preventDefault();
  });
  modal.scrim.addEventListener('drop', e => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    add(e.dataTransfer.files, target);
  });

  $('.file-list').addEventListener('click', async e => {
    const button = e.target.closest('button');
    const name = button?.closest('li').dataset.name;
    const file = filesOf(target).find(f => f.name === name);
    if (!file) return;
    if (button.classList.contains('fi-del')) {
      if (!await confirmDialog(t('files.remove_confirm', { name }), { okLabel: t('settings.remove') })) return;
      if (target.cardId) store.detachFile(file.path);
      else { target.files.splice(target.files.indexOf(file), 1); render(); }
      return;
    }
    button.disabled = true;
    try {
      await (button.classList.contains('fi-save') ? download : open)(file);
    } catch (err) {
      toast(err.code === 'not-found' ? t('files.gone') : errText(err), 'err', 6000);
    } finally {
      button.disabled = false;
    }
  });

  return {
    // the card exists now: hand over its files; running uploads follow by themselves
    attachTo(id) {
      target.cardId = id;
      for (const f of target.files.splice(0)) store.attachFile(id, f);
    },
    close() {
      unsubscribe();
      target.cancelled = !target.cardId;
    },
  };
}
