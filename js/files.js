// files.js — what may be attached to a card and under which name it is stored.
// Pure rules; the user interface is in js/attachments.js.
//
// Attachments are ordinary files in the data repository, one folder per card:
// data/files/<card-id>/<name>. There is no index — the folder is the list — so
// a file someone adds by hand shows up too, and app versions that do not know
// attachments never touch them.
//
// Git keeps every version of every file for good, deleted ones included, so a
// repository only ever grows. The limits below keep it small. For comparison,
// GitHub's own numbers ("Repository limits" and "About large files" in its
// docs): objects ideally up to 1 MB and never over 100 MB, repositories ideally
// under 1 GB, at most 3,000 entries per folder, and the recursive listing this
// app loads ends at 100,000 entries or 7 MB.

export const FILE_DIR = 'data/files/';

const KB = 1024;
const MB = 1024 * KB;

export const LIMITS = {
  fileBytes: 10 * MB,       // one file, measured after a photo was scaled down
  perCard: 20,
  perBoard: 3000,
  repoBytes: 1024 * MB,     // the whole data repository, history included
  repoWarnBytes: 800 * MB,
};

// A phone photo has 3–12 MB. At this size it is well under 1 MB and a
// photographed letter is still legible (A4 at about 200 dpi).
export const PHOTO = { maxEdge: 2400, quality: 0.8, leaveBelow: 500 * KB };

export const filePath = (cardId, name) => `${FILE_DIR}${cardId}/${name}`;

// data/files/<card-id>/<name> -> { cardId, name }; null for any other path.
export function parseFilePath(path) {
  if (!path.startsWith(FILE_DIR)) return null;
  const rest = path.slice(FILE_DIR.length);
  const slash = rest.indexOf('/');
  const name = rest.slice(slash + 1);
  return slash > 0 && name && !name.includes('/') ? { cardId: rest.slice(0, slash), name } : null;
}

// ---------- names ----------

const splitExt = name => {
  const dot = name.lastIndexOf('.');
  return dot > 0 && name.length - dot <= 10 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
};

const byteLength = s => new TextEncoder().encode(s).length;

// Keeps a name readable but makes it safe as a git path and in a clone on
// Windows, macOS or Linux: no separators or reserved characters, no leading dot
// (a file called .gitattributes would change how git treats its neighbours), no
// invisible characters that can disguise the ending, not too long.
export function cleanFileName(raw) {
  let s = String(raw ?? '').normalize('NFC')
    .replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^[. ]+|[. ]+$/g, '');
  if (!s) s = 'file';
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s)) s = `_${s}`;
  const [stem, ext] = splitExt(s);
  const chars = [...stem];
  while (chars.length > 1 && byteLength(chars.join('') + ext) > 120) chars.pop();
  return chars.join('').replace(/[. ]+$/, '') + ext;
}

// "Foto.jpg" -> "Foto (2).jpg" if the card has one already. Case is ignored: a
// clone on Windows or macOS cannot hold both "a.jpg" and "A.jpg".
export function freeName(name, taken) {
  const used = new Set([...taken].map(n => n.toLowerCase()));
  const [stem, ext] = splitExt(name);
  let out = name;
  for (let n = 2; used.has(out.toLowerCase()); n++) out = `${stem} (${n})${ext}`;
  return out;
}

// ---------- kinds ----------

// Only these are shown in the browser; everything else is downloaded. An HTML or
// SVG file opened from here would run its scripts as part of this app, with
// access to the stored tokens. The type always comes from this table, never
// from the file.
const VIEWABLE = new Map(Object.entries({
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp',
  pdf: 'application/pdf',
}));

export const viewType = name => VIEWABLE.get(splitExt(name)[1].slice(1).toLowerCase()) || '';
export const isImage = name => viewType(name).startsWith('image/');

// ---------- limits ----------

// Why a file cannot be attached, as the last part of an i18n key; null = fine.
export function refusal({ size, onCard = 0, onBoard = 0, repoBytes = 0 }) {
  if (onCard >= LIMITS.perCard) return 'card_full';
  if (onBoard >= LIMITS.perBoard) return 'board_full';
  if (!size) return 'empty';
  if (size > LIMITS.fileBytes) return 'too_big';
  if (repoBytes + size > LIMITS.repoBytes) return 'repo_full';
  return null;
}
