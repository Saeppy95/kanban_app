// tests/fixtures.js — build repository states for the store, the way
// store._fetchBase would after reading them from GitHub.
import './lib.js';
import * as U from '../js/util.js';
import { store, DEFAULT_VIEW, parseFiles } from '../js/store.js';

// `cards` is { id: partial card }; type defaults to todo. `attachments` is
// { path: sha }.
export function snapshot(sha, cards = {}, cfg = null, attachments = {}) {
  const files = {};
  for (const [id, c] of Object.entries(cards)) {
    files[`data/cards/${id}.md`] = { sha: `s-${id}-${JSON.stringify(c)}`, text: U.serializeCard({ type: 'todo', ...c }) };
  }
  if (cfg) {
    files['data/config.yml'] = { sha: `s-cfg-${JSON.stringify(cfg)}`, text: U.serializeConfig({ ...U.emptyConfig(), ...cfg }) };
  }
  return parseFiles(sha, files, Object.fromEntries(
    Object.entries(attachments).map(([path, blob]) => [path, { sha: blob, size: 1000 }])));
}

// A clean store whose repository holds `cards` (and `cfg`, `attachments`).
export function reset(cards = {}, cfg = null, attachments = {}) {
  localStorage.clear();
  store.demo = false;
  store.settings = { owner: 'o', repo: 'r', branch: 'main', token: 't' };
  store.base = snapshot('sha0', cards, cfg, attachments);
  store.resetToBase();
  store.view = { ...DEFAULT_VIEW };
}

export { store };
