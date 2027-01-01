// github.js — minimal GitHub REST client.
// Reads via the branches/trees/blobs endpoints (raw.githubusercontent.com when
// no token is set), writes one atomic commit per save via the git data API.
//
// Errors carry a `code`; the UI translates known codes and falls back to the
// English `message` for anything unexpected.

import { b64DecodeUtf8, b64EncodeUtf8 } from './util.js';

export class GHError extends Error {
  constructor(message, code, status) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

const encPath = p => p.split('/').map(encodeURIComponent).join('/');

export class GitHubClient {
  constructor({ owner, repo, branch, token }) {
    this.owner = owner;
    this.repo = repo;
    this.branch = branch || 'main';
    this.token = token || '';
  }

  async req(path, opts) {
    const res = await this.send(path, opts);
    return res.status === 204 ? null : res.json();
  }

  // The bare response of a successful request; anything else throws a GHError.
  // `timeout` (ms) gives up on a stalled transfer, reported as a network error.
  async send(path, { method = 'GET', body, accept = 'application/vnd.github+json', timeout = 0 } = {}) {
    const headers = {
      Accept: accept,
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (this.token) headers.Authorization = 'Bearer ' + this.token;
    const abort = timeout ? new AbortController() : null;
    const timer = abort && setTimeout(() => abort.abort(), timeout);
    let res;
    try {
      res = await fetch(`https://api.github.com/${path}`, {
        method, headers,
        body: body ? JSON.stringify(body) : undefined,
        signal: abort?.signal,
      });
    } catch {
      throw new GHError('Network error — GitHub is unreachable (offline?).', 'network', 0);
    } finally {
      clearTimeout(timer);
    }
    if (res.ok) return res;

    let detail = '';
    try { detail = (await res.json()).message || ''; } catch { }
    if (res.status === 401) throw new GHError('GitHub rejected the token (401).', 'auth', 401);
    if (res.status === 404) throw new GHError(`Not found: ${path.split('?')[0]}`, 'not-found', 404);
    if (res.status === 403 || res.status === 429) {
      // the second kind limits bursts, e.g. of uploads, and has no reset time
      const used = res.headers.get('x-ratelimit-remaining') === '0';
      if (used || /secondary rate limit/i.test(detail)) {
        const reset = used && res.headers.get('x-ratelimit-reset');
        const at = reset ? new Date(reset * 1000).toLocaleTimeString() : '';
        const e = new GHError('GitHub API rate limit reached.', 'rate-limit', res.status);
        e.resetAt = at;
        throw e;
      }
      if (/not accessible by (personal access token|integration)/i.test(detail)) {
        throw new GHError(`The token cannot access ${this.owner}/${this.repo}.`, 'forbidden', res.status);
      }
      throw new GHError(detail || 'GitHub denied the request (403).', 'forbidden', res.status);
    }
    if (/repository is empty/i.test(detail)) throw new GHError('The repository has no commits yet.', 'empty-repo', res.status);
    if (res.status === 409 || res.status === 422) throw new GHError(detail || 'GitHub reported a conflict.', 'conflict', res.status);
    throw new GHError(detail || `GitHub API error (${res.status}).`, 'api', res.status);
  }

  base() { return `repos/${this.owner}/${this.repo}`; }

  async getRepo() { return this.req(this.base()); }

  // Head of the configured branch, or null if the repo exists but is empty /
  // the branch doesn't exist yet.
  async getHead() {
    try {
      const b = await this.req(`${this.base()}/branches/${encodeURIComponent(this.branch)}`);
      return { sha: b.commit.sha, treeSha: b.commit.commit.tree.sha };
    } catch (e) {
      if (e.code === 'not-found' || e.code === 'conflict' || e.code === 'empty-repo') {
        await this.getRepo();
        return null;
      }
      throw e;
    }
  }

  // GitHub cuts the listing of a huge repository short. To the app every file
  // missing from it would look deleted, so an incomplete one is refused.
  async getTree(treeSha) {
    const r = await this.req(`${this.base()}/git/trees/${treeSha}?recursive=1`);
    if (r.truncated) throw new GHError('GitHub returned an incomplete file list (too many files).', 'truncated');
    return r.tree || [];
  }

  async getBlobText(sha) {
    const r = await this.req(`${this.base()}/git/blobs/${sha}`);
    return b64DecodeUtf8(r.content || '');
  }

  // ----- file contents (attachments) -----

  // Stores the bytes and returns their sha. Nothing refers to the blob until a
  // commit does; GitHub discards unreferenced ones at some point.
  async createBlob(base64) {
    const blob = await this.req(`${this.base()}/git/blobs`, {
      method: 'POST', body: { content: base64, encoding: 'base64' }, timeout: 180000,
    });
    return blob.sha;
  }

  async getBlob(sha) {
    const res = await this.send(`${this.base()}/git/blobs/${sha}`, { accept: 'application/vnd.github.raw+json' });
    return res.blob();
  }

  async hasBlob(sha) {
    try {
      await this.send(`${this.base()}/git/blobs/${sha}`, { method: 'HEAD' });
      return true;
    } catch (e) {
      if (e.code === 'not-found') return false;
      throw e;
    }
  }

  // ----- public repositories without a token -----

  async getRaw(ref, path) {
    let res;
    try {
      res = await fetch(`https://raw.githubusercontent.com/${this.owner}/${this.repo}/${ref}/${encPath(path)}`);
    } catch {
      throw new GHError('Network error — GitHub is unreachable (offline?).', 'network', 0);
    }
    if (!res.ok) throw new GHError(`Could not fetch ${path} (${res.status}).`, 'raw', res.status);
    return res;
  }

  async getRawText(ref, path) { return (await this.getRaw(ref, path)).text(); }
  async getRawBlob(ref, path) { return (await this.getRaw(ref, path)).blob(); }

  // Real permission probes. `GET /repos/…` is useless as a test — it succeeds
  // for any public repo and reports the *user's* rights, not the token's.
  // Writing an unreferenced blob is invisible and garbage-collected, so it is a
  // safe write probe.
  async probe() {
    const out = { read: false, write: false };
    try {
      await this.getHead();
      out.read = true;
    } catch (e) {
      throw e;
    }
    if (!this.token) return out;
    try {
      await this.req(`${this.base()}/git/blobs`, {
        method: 'POST', body: { content: 'kanban probe', encoding: 'utf-8' },
      });
      out.write = true;
    } catch (e) {
      if (e.code === 'forbidden' || e.code === 'auth') return out;
      if (e.code === 'conflict' || e.code === 'empty-repo') { out.write = true; return out; }
      throw e;
    }
    return out;
  }

  // changes: [{path, text} | {path, blob: sha} | {path, delete: true}]
  // parent: {sha, treeSha} or null for an empty repo (bootstraps the branch).
  async commitFiles({ message, parent, changes }) {
    if (!parent) {
      // A completely empty repository rejects every git-data call with
      // 409 "Git Repository is empty". The contents API is the one endpoint
      // that can create the first commit, so the first file goes through it
      // (creating the branch), and the rest follow as a normal commit.
      // An empty repository also accepts no blobs, so there is only text here.
      const creates = changes.filter(ch => ch.text != null);
      if (!creates.length) return null;
      const first = creates[0];
      await this.req(`${this.base()}/contents/${encPath(first.path)}`, {
        method: 'PUT',
        body: {
          message,
          content: b64EncodeUtf8(first.text),
          branch: this.branch,
        },
      });
      const head = await this.getHead();
      if (!head) throw new GHError('The repository was initialized but its branch could not be found.', 'not-found', 404);
      const rest = creates.slice(1);
      if (!rest.length) return head;
      return this.commitFiles({ message, parent: head, changes: rest });
    }

    const tree = [];
    for (const ch of changes) {
      if (ch.delete) {
        tree.push({ path: ch.path, mode: '100644', type: 'blob', sha: null });
      } else if (ch.blob) {
        tree.push({ path: ch.path, mode: '100644', type: 'blob', sha: ch.blob });
      } else {
        tree.push({ path: ch.path, mode: '100644', type: 'blob', content: ch.text });
      }
    }
    if (!tree.length) return null;
    const newTree = await this.req(`${this.base()}/git/trees`, {
      method: 'POST',
      body: { base_tree: parent.treeSha, tree },
    });
    const commit = await this.req(`${this.base()}/git/commits`, {
      method: 'POST',
      body: { message, tree: newTree.sha, parents: [parent.sha] },
    });
    await this.req(`${this.base()}/git/refs/heads/${encodeURIComponent(this.branch)}`, {
      method: 'PATCH', body: { sha: commit.sha },
    });
    return { sha: commit.sha, treeSha: newTree.sha };
  }
}
