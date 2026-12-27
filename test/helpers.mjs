import http from 'node:http';
import { createHash } from 'node:crypto';
import { STATE_PATH } from '../lib/github.js';

export function memoryCredentials(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    store,
    async readRecord(key) {
      return store.get(key);
    },
    async modifyRecord(key, mutate) {
      const next = await mutate(store.get(key));
      store.set(key, next);
      return next;
    },
    async deleteRecord(key) {
      store.delete(key);
    },
    dump() {
      return JSON.parse(JSON.stringify(Object.fromEntries(store.entries())));
    },
  };
}

function json(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
    'x-ratelimit-remaining': '4999',
    'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 3600),
  });
  res.end(payload);
}

async function requestBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? JSON.parse(text) : undefined;
}

/**
 * A tiny in-process GitHub REST fake: /user, /repos/:owner/:name and the
 * contents API with SHA-based optimistic concurrency.
 */
export async function startFakeGitHub(t, options = {}) {
  const users = new Map([
    ['test-token-alice', 'alice'],
    ['test-token-bob', 'bob'],
    ['test-token-readonly', 'alice'],
  ]);
  const repos = new Map();
  const requests = [];
  const puts = [];
  const hooks = { beforePut: undefined };
  let shaCounter = 0;

  function addRepo(fullName, { private: isPrivate = true, defaultBranch = 'main', writers = ['test-token-alice'], readers = [] } = {}) {
    repos.set(fullName, {
      fullName,
      name: fullName.split('/')[1],
      private: isPrivate,
      defaultBranch,
      writers: new Set(writers),
      readers: new Set(readers),
      files: new Map(),
    });
  }

  function canRead(repo, token) {
    return repo.writers.has(token) || repo.readers.has(token);
  }

  function seedFile(fullName, path, text, branch = undefined) {
    const repo = repos.get(fullName);
    if (!repo) throw new Error(`unknown fake repo ${fullName}`);
    repo.files.set(path, { text, sha: `seed${++shaCounter}`, branch: branch ?? repo.defaultBranch });
  }

  function readText(fullName, path = STATE_PATH) {
    return repos.get(fullName)?.files.get(path)?.text ?? null;
  }

  const server = http.createServer(async (req, res) => {
    try {
      const auth = req.headers.authorization ?? '';
      const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
      const user = users.get(token);
      const url = new URL(req.url, 'http://127.0.0.1');
      requests.push({ method: req.method, path: url.pathname, token });
      if (!user) return json(res, 401, { message: 'Bad credentials' });
      if (req.method === 'GET' && url.pathname === '/user') {
        return json(res, 200, { login: user, id: user.length });
      }
      const repoMatch = url.pathname.match(/^\/repos\/([^/]+)\/([^/]+)(\/contents\/(.+))?$/);
      if (!repoMatch) return json(res, 404, { message: 'Not Found' });
      const fullName = `${decodeURIComponent(repoMatch[1])}/${decodeURIComponent(repoMatch[2])}`;
      const repo = repos.get(fullName);
      if (!repo || !canRead(repo, token)) return json(res, 404, { message: 'Not Found' });
      if (!repoMatch[4]) {
        if (req.method !== 'GET') return json(res, 405, { message: 'Method Not Allowed' });
        return json(res, 200, {
          full_name: repo.fullName,
          name: repo.name,
          private: repo.private,
          default_branch: repo.defaultBranch,
          size: repo.files.size > 0 ? 64 : 0,
          permissions: { push: repo.writers.has(token), pull: true, admin: repo.writers.has(token) },
        });
      }
      const path = decodeURIComponent(repoMatch[4]);
      const file = repo.files.get(path);
      if (req.method === 'GET') {
        const ref = url.searchParams.get('ref');
        if (ref && ref !== repo.defaultBranch) return json(res, 404, { message: 'No commit found for the ref' });
        if (!file) return json(res, 404, { message: 'Not Found' });
        return json(res, 200, {
          type: 'file',
          encoding: 'base64',
          size: Buffer.byteLength(file.text),
          sha: file.sha,
          content: Buffer.from(file.text, 'utf8').toString('base64'),
        });
      }
      if (req.method === 'PUT') {
        if (!repo.writers.has(token)) return json(res, 403, { message: 'Resource not accessible by personal access token' });
        const body = await requestBody(req);
        if (hooks.beforePut) await hooks.beforePut({ repo, path, body });
        if (repo.files.has(path)) {
          if (!body.sha || body.sha !== repo.files.get(path).sha) {
            return json(res, 409, { message: 'sha does not match' });
          }
        } else if (body.sha) {
          return json(res, 409, { message: 'file not found for sha' });
        }
        if (body.branch && body.branch !== repo.defaultBranch) return json(res, 422, { message: 'Branch not found' });
        const text = Buffer.from(body.content ?? '', 'base64').toString('utf8');
        const sha = createHash('sha1').update(`${text}:${++shaCounter}`).digest('hex');
        repo.files.set(path, { text, sha, branch: repo.defaultBranch });
        const put = { method: 'PUT', token, path, body, sha };
        puts.push(put);
        return json(res, file ? 200 : 201, { content: { sha }, commit: { sha: `commit-${shaCounter}` } });
      }
      return json(res, 405, { message: 'Method Not Allowed' });
    } catch (error) {
      return json(res, 500, { message: error instanceof Error ? error.message : String(error) });
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port ?? 0, options.host ?? '127.0.0.1', resolve);
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const { port } = server.address();
  return {
    apiBase: `http://127.0.0.1:${port}`,
    addRepo,
    seedFile,
    readText,
    requests,
    puts,
    hooks,
    repos,
  };
}

export function makePluginManager(initial = []) {
  const state = {
    bundles: structuredClone(initial),
    calls: [],
    failNames: new Set(),
    onChange: undefined,
  };
  const manager = {
    get bundles() {
      return state.bundles;
    },
    get calls() {
      return state.calls;
    },
    get failNames() {
      return state.failNames;
    },
    set onChange(fn) {
      state.onChange = fn;
    },
    addBundle(bundle, { silent = false } = {}) {
      state.bundles.push(structuredClone(bundle));
      if (!silent) state.onChange?.('add', bundle);
    },
    updateBundle(name, patch, { silent = false } = {}) {
      const bundle = state.bundles.find((item) => item.name === name);
      if (!bundle) throw new Error(`missing fake bundle ${name}`);
      Object.assign(bundle, patch);
      if (!silent) state.onChange?.('update', name);
    },
    async listBundles() {
      return structuredClone(state.bundles);
    },
    async listPlugins() {
      return [];
    },
    async installBundle(spec, options = {}) {
      state.calls.push({ kind: 'install', spec, options: structuredClone(options ?? {}) });
      const expected = options.expected;
      if (!expected || typeof expected.name !== 'string') throw new Error('fake plugin manager requires expected package identity');
      if (state.failNames.has('*') || state.failNames.has(expected.name)) {
        throw new Error(`simulated install failure for ${expected.name}`);
      }
      if (state.bundles.some((bundle) => bundle.name === expected.name)) {
        return { application: 'failed', error: { code: 'already-installed', diagnostic: 'already installed' } };
      }
      state.bundles.push({
        name: expected.name,
        version: expected.version,
        availability: 'profile',
        enabled: options.enabled !== false,
        source: spec,
      });
      state.onChange?.('install', expected.name);
      return { application: 'applied' };
    },
    async removeBundle(name, { silent = false } = {}) {
      const index = state.bundles.findIndex((bundle) => bundle.name === name);
      if (silent) {
        // Test helper: emulate the user removing the bundle through the UI.
        // It is not a manager operation invoked by the sync engine.
        if (index !== -1) state.bundles.splice(index, 1);
        return { application: 'applied' };
      }
      state.calls.push({ kind: 'remove', name });
      if (state.failNames.has('*') || state.failNames.has(name)) {
        throw new Error(`simulated remove failure for ${name}`);
      }
      if (index === -1) {
        return { application: 'failed', error: { code: 'not-installed', diagnostic: 'not installed' } };
      }
      state.bundles.splice(index, 1);
      state.onChange?.('remove', name);
      return { application: 'applied' };
    },
  };
  return manager;
}

export const baseBundles = (version = '0.3.0-rc.4') => [
  { name: '@deepseek-ai/dsh-base', version, availability: 'profile', enabled: true, source: undefined },
  { name: '@deepseek-ai/dsh-web-app', version, availability: 'profile', enabled: true },
  { name: 'dsh-sync-courier', version: '0.1.3', availability: 'profile', enabled: true, source: 'link:D:\\Work\\dsh-sync-courier' },
  { name: 'dshmarket', version: '1.89.1', availability: 'profile', enabled: true, source: 'dshmarket@1.89.1' },
];

export const alphaBundle = {
  name: '@acme/dsh-alpha',
  version: '1.2.3',
  availability: 'profile',
  enabled: true,
  source: '@acme/dsh-alpha@^1.2.0',
};

export const betaBundle = {
  name: 'dsh-beta',
  version: '2.0.0',
  availability: 'profile',
  enabled: true,
  source: 'dsh-beta@~2.0.0',
};

export const gammaBundle = {
  name: 'dsh-git-gamma',
  version: '0.4.0',
  availability: 'profile',
  enabled: true,
  source: 'github:example/dsh-git-gamma#v0.4.0',
};

export const localBundle = {
  name: '@local/skin',
  version: '0.1.0',
  availability: 'profile',
  enabled: true,
  source: 'file:C:\\Users\\Private User\\skins\\main',
};

export async function waitFor(predicate, { timeoutMs = 4000, intervalMs = 15 } = {}) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (await predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error('waitFor timed out');
}
