// tests/fakegithub.js — the part of GitHub's API the app talks to, in memory:
// one repository with one branch. It refuses what GitHub refuses (writing to an
// empty repository, unknown blobs, deleting what is not there, a push that is
// no fast-forward), so a save that works here has the right requests in the
// right order. Runs in Node and, for trying the app without a repository, in a
// browser: `window.fetch = new FakeGitHub().fetch`.

const subtle = globalThis.crypto?.subtle ?? (await import('node:crypto')).webcrypto.subtle;
const utf8 = s => new TextEncoder().encode(s);
const text = bytes => new TextDecoder().decode(bytes);
const fromBase64 = b64 => Uint8Array.from(atob(b64.replace(/\s/g, '')), c => c.charCodeAt(0));
const toBase64 = bytes => btoa(Array.from(bytes, b => String.fromCharCode(b)).join(''));

async function hash(kind, bytes) {
  const head = utf8(`${kind} ${bytes.length}\0`);
  const all = new Uint8Array(head.length + bytes.length);
  all.set(head);
  all.set(bytes, head.length);
  return Array.from(new Uint8Array(await subtle.digest('SHA-1', all)), b => b.toString(16).padStart(2, '0')).join('');
}

export class FakeGitHub {
  blobs = new Map();      // sha -> bytes
  trees = new Map();      // sha -> { path: blob sha }
  commits = new Map();    // sha -> { tree, parent, message }
  head = null;
  sizeKB = 100;           // what the repository reports as its size
  truncated = false;
  log = [];               // "METHOD path" of every request
  before = null;          // async (method, path) => {} — runs before a request is answered

  fetch = async (url, { method = 'GET', headers = {}, body } = {}) => {
    const path = decodeURIComponent(String(url).replace('https://api.github.com/', ''));
    this.log.push(`${method} ${path}`);
    await this.before?.(method, path);
    const { status, json, bytes } = await this.answer(method, path.replace(/^repos\/[^/]+\/[^/]+\/?/, ''),
      body && JSON.parse(body), headers.Accept || '');
    const payload = method === 'HEAD' ? null : bytes ?? JSON.stringify(json ?? {});
    return new Response(payload, { status });
  };

  async answer(method, path, body, accept) {
    const is = (m, re) => (m === method || (m === 'GET' && method === 'HEAD') ? path.match(re) : null);
    const no = (status, message) => ({ status, json: { message } });
    const empty = no(409, 'Git Repository is empty.');
    let m;
    if (is('GET', /^$/)) return { status: 200, json: { size: this.sizeKB } };
    if (is('GET', /^branches\/main$/)) {
      if (!this.head) return no(404, 'Branch not found');
      return { status: 200, json: { commit: { sha: this.head, commit: { tree: { sha: this.commits.get(this.head).tree } } } } };
    }
    if ((m = is('GET', /^git\/trees\/(\w+)\?recursive=1$/))) {
      const tree = Object.entries(this.trees.get(m[1])).map(([p, sha]) =>
        ({ path: p, type: 'blob', sha, size: this.blobs.get(sha).length }));
      return { status: 200, json: { tree, truncated: this.truncated } };
    }
    if ((m = is('GET', /^git\/blobs\/(\w+)$/))) {
      const bytes = this.blobs.get(m[1]);
      if (!bytes) return no(404, 'Not Found');
      return /raw/.test(accept) ? { status: 200, bytes } : { status: 200, json: { content: toBase64(bytes) } };
    }
    if (is('PUT', /^contents\//)) {
      await this.commit({ [path.slice(9)]: text(fromBase64(body.content)) }, body.message);
      return { status: 201 };
    }
    if (!this.head) return empty;
    if (is('POST', /^git\/blobs$/)) {
      const bytes = body.encoding === 'base64' ? fromBase64(body.content) : utf8(body.content);
      return { status: 201, json: { sha: await this.addBlob(bytes) } };
    }
    if (is('POST', /^git\/trees$/)) {
      const files = { ...this.trees.get(body.base_tree) };
      for (const e of body.tree) {
        if (e.content != null) files[e.path] = await this.addBlob(utf8(e.content));
        else if (e.sha === null && files[e.path]) delete files[e.path];
        else if (e.sha && this.blobs.has(e.sha)) files[e.path] = e.sha;
        else return no(422, `tree.sha ${e.sha} is not a valid blob`);
      }
      return { status: 201, json: { sha: await this.addTree(files) } };
    }
    if (is('POST', /^git\/commits$/)) {
      return { status: 201, json: { sha: await this.addCommit(body.tree, body.parents[0], body.message) } };
    }
    if (is('PATCH', /^git\/refs\/heads\/main$/)) {
      if (this.commits.get(body.sha).parent !== this.head) return no(422, 'Update is not a fast forward');
      this.head = body.sha;
      return { status: 200 };
    }
    return no(404, `FakeGitHub does not know ${method} ${path}`);
  }

  async addBlob(bytes) {
    const sha = await hash('blob', bytes);
    this.blobs.set(sha, bytes);
    return sha;
  }

  async addTree(files) {
    const sha = await hash('tree', utf8(JSON.stringify(Object.entries(files).sort())));
    this.trees.set(sha, files);
    return sha;
  }

  async addCommit(tree, parent, message) {
    const sha = await hash('commit', utf8(`${tree} ${parent} ${message} ${this.commits.size}`));
    this.commits.set(sha, { tree, parent, message });
    return sha;
  }

  // ----- for tests: someone else working on the repository -----

  // Commits { path: text | bytes | null }; null deletes the file.
  async commit(changes, message = 'by someone else') {
    const files = this.files();
    for (const [path, content] of Object.entries(changes)) {
      if (content === null) delete files[path];
      else files[path] = await this.addBlob(typeof content === 'string' ? utf8(content) : content);
    }
    this.head = await this.addCommit(await this.addTree(files), this.head, message);
  }

  // path -> blob sha at the head
  files() { return this.head ? { ...this.trees.get(this.commits.get(this.head).tree) } : {}; }
  read(path) { const sha = this.files()[path]; return sha ? text(this.blobs.get(sha)) : null; }
  // drops what no commit uses, as GitHub does after a while
  collectGarbage() {
    const used = new Set([...this.commits.values()].flatMap(c => Object.values(this.trees.get(c.tree))));
    for (const sha of this.blobs.keys()) if (!used.has(sha)) this.blobs.delete(sha);
  }
}
