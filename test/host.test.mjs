import assert from 'node:assert/strict';
import test from 'node:test';
import { Readable } from 'node:stream';
import { apply } from '../index.js';
import { desiredPlugins, parseRemote } from '../lib/remote.js';
import {
  alphaBundle,
  baseBundles,
  betaBundle,
  makePluginManager,
  memoryCredentials,
  startFakeGitHub,
  waitFor,
} from './helpers.mjs';

const STATE_PATH = '/dsh-sync-courier/api/state';
const ACTION_PATH = '/dsh-sync-courier/api/action';
const OWNER = { principal: { kind: 'owner' } };

function makeHost({ pluginManager, credentials, apiBase, debounceMs = 5, startupDelayMs = 0, pollMs = 0 }) {
  const routes = new Map();
  const listeners = new Map();
  const disposers = [];
  const ctx = {
    logger: { warn() {}, info() {} },
    webServer: {
      register(route) {
        routes.set(route.path, route);
        return () => routes.delete(route.path);
      },
    },
    credentials,
    pluginManager,
    on(event, handler) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(handler);
      return () => listeners.get(event)?.delete(handler);
    },
    effect(fn) {
      const dispose = fn();
      if (typeof dispose === 'function') disposers.push(dispose);
      return dispose;
    },
    get(name) {
      if (name === 'pluginManager') return pluginManager;
      if (name === 'credentials') return credentials;
      return undefined;
    },
  };
  apply(ctx, { enabled: true, apiBase, debounceMs, startupDelayMs, pollMs });
  return {
    routes,
    emit(event, ...args) {
      for (const handler of listeners.get(event) ?? []) handler(...args);
    },
    dispose() {
      for (const dispose of disposers.reverse()) dispose();
    },
  };
}

async function call(routes, path, { method = 'GET', body, rawBody, peer = OWNER } = {}) {
  const route = routes.get(path);
  assert.ok(route, `route ${path} is registered`);
  const req = new Readable({ read() {} });
  req.method = method;
  req.headers = {};
  if (rawBody !== undefined) req.push(rawBody);
  else if (body !== undefined) req.push(JSON.stringify(body));
  req.push(null);
  const res = {
    status: 0,
    payload: '',
    writeHead(status) {
      this.status = status;
    },
    end(chunk) {
      this.payload = chunk === undefined ? '' : String(chunk);
    },
  };
  await route.handler(req, res, peer);
  return { status: res.status, json: res.payload === '' ? undefined : JSON.parse(res.payload) };
}

function action(routes, name, payload = {}) {
  return call(routes, ACTION_PATH, { method: 'POST', body: { action: name, ...payload } });
}

async function stateOf(routes) {
  const response = await call(routes, STATE_PATH);
  assert.equal(response.status, 200);
  assert.equal(response.json.ok, true);
  return response.json;
}

test('host routes connect, push on plugin change, pull on opening and apply removal', async (t) => {
  const github = await startFakeGitHub(t);
  github.addRepo('alice/host-data', { writers: ['test-token-alice', 'test-token-bob'] });

  const pmA = makePluginManager([...baseBundles(), alphaBundle]);
  const pmB = makePluginManager(baseBundles());
  const credsA = memoryCredentials();
  const credsB = memoryCredentials();
  const hostA = makeHost({ pluginManager: pmA, credentials: credsA, apiBase: github.apiBase });
  const hostB = makeHost({ pluginManager: pmB, credentials: credsB, apiBase: github.apiBase });
  let hostB2;
  t.after(() => {
    hostA.dispose();
    hostB2?.dispose();
    hostB.dispose();
  });
  pmA.onChange = () => hostA.emit('plugin-manager/changed');
  pmB.onChange = () => hostB.emit('plugin-manager/changed');

  // Only the local owner can call either route.
  const denied = await call(hostA.routes, STATE_PATH, { peer: { principal: { kind: 'remote' } } });
  assert.equal(denied.status, 403);
  assert.equal(denied.json.error.code, 'forbidden');
  assert.equal((await call(hostA.routes, STATE_PATH, { peer: null })).status, 401);
  assert.equal((await call(hostA.routes, ACTION_PATH, { method: 'POST', body: { action: 'sync-now' }, peer: { principal: { kind: 'remote' } } })).status, 403);
  assert.equal(hostA.routes.get(STATE_PATH).auth, 'required');
  assert.equal(hostA.routes.get(ACTION_PATH).auth, 'required');

  let state = await stateOf(hostA.routes);
  assert.equal(state.connection.connected, false);
  const firstConnect = await action(hostA.routes, 'connect', { repo: 'alice/host-data', token: 'test-token-alice', deviceName: 'Office PC', acceptAutoRemove: true });
  assert.equal(firstConnect.status, 200);
  assert.equal(firstConnect.json.state.busy, true);
  assert.equal((await action(hostA.routes, 'connect', { repo: 'alice/host-data', token: 'test-token-alice', acceptAutoRemove: true })).status, 409, 'connect is refused while the first sync is running');
  await waitFor(async () => {
    const current = await stateOf(hostA.routes);
    return current.busy === false && current.last.checkAt > 0 && current.local.plugins.length > 0 && github.readText('alice/host-data') !== null;
  });
  assert.equal(JSON.stringify(await stateOf(hostA.routes)).includes('test-token-alice'), false);
  assert.deepEqual(desiredPlugins(parseRemote(github.readText('alice/host-data'))).map((entry) => entry.name), ['@acme/dsh-alpha', 'dshmarket']);

  // Laptop opens and syncs on connect.
  assert.equal((await action(hostB.routes, 'connect', { repo: 'alice/host-data', token: 'test-token-bob', deviceName: 'Laptop', acceptAutoRemove: true })).status, 200);
  await waitFor(async () => {
    const current = await stateOf(hostB.routes);
    return current.busy === false && current.pending.install.length === 0 && current.local.plugins.some((item) => item.name === '@acme/dsh-alpha');
  });
  state = await stateOf(hostB.routes);
  assert.equal(state.last.error, undefined);
  assert.equal(state.pending.remove.length, 0);
  assert.equal(pmB.bundles.some((bundle) => bundle.name === '@acme/dsh-alpha'), true);

  // Installing beta on Office PC emits plugin-manager/changed; the debounced handler publishes it.
  pmA.addBundle(betaBundle);
  await waitFor(() => desiredPlugins(parseRemote(github.readText('alice/host-data'))).some((entry) => entry.name === 'dsh-beta'));
  await waitFor(async () => (await stateOf(hostA.routes)).busy === false);

  // Reopening DSH on Laptop starts a new host and installs beta automatically with zero clicks.
  hostB.dispose();
  pmB.onChange = () => {};
  hostB2 = makeHost({ pluginManager: pmB, credentials: credsB, apiBase: github.apiBase });
  pmB.onChange = () => hostB2.emit('plugin-manager/changed');
  await waitFor(() => pmB.bundles.some((bundle) => bundle.name === 'dsh-beta'));
  await waitFor(async () => (await stateOf(hostB2.routes)).busy === false);
  assert.equal((await stateOf(hostB2.routes)).last.error, undefined);

  // Removing alpha on Laptop and syncing publishes the deletion; Office PC removes it via sync-now.
  await pmB.removeBundle('@acme/dsh-alpha');
  await waitFor(() => parseRemote(github.readText('alice/host-data')).entries.find((entry) => entry.name === '@acme/dsh-alpha').state === 'removed');
  await waitFor(async () => (await stateOf(hostB2.routes)).busy === false);
  assert.equal((await action(hostA.routes, 'sync-now')).status, 200);
  await waitFor(() => pmA.bundles.some((bundle) => bundle.name === '@acme/dsh-alpha') === false);
  await waitFor(async () => (await stateOf(hostA.routes)).busy === false);
  assert.equal((await stateOf(hostA.routes)).last.error, undefined);
  assert.equal((await stateOf(hostA.routes)).pending.remove.length, 0);
});

test('host action validation, history clearing, settings and disconnect are safe', async (t) => {
  const github = await startFakeGitHub(t);
  github.addRepo('alice/host-controls', { private: false, writers: ['test-token-alice'] });
  const pm = makePluginManager([...baseBundles(), alphaBundle]);
  const creds = memoryCredentials();
  const host = makeHost({ pluginManager: pm, credentials: creds, apiBase: github.apiBase });
  t.after(() => host.dispose());

  assert.equal((await call(host.routes, ACTION_PATH, { method: 'POST', rawBody: '{oops' })).status, 400);
  assert.equal((await action(host.routes, 'unknown-action')).status, 400);
  assert.equal((await action(host.routes, 'sync-now')).status, 400);
  const publicRepo = await action(host.routes, 'connect', { repo: 'alice/host-controls', token: 'test-token-alice', acceptAutoRemove: true });
  assert.equal(publicRepo.status, 400);
  assert.equal(publicRepo.json.error.code, 'repo-not-private');
  assert.equal(JSON.stringify(creds.dump()).includes('test-token-alice'), false);
  const noConsent = await action(host.routes, 'connect', { repo: 'alice/host-controls', token: 'bad-token-value', acceptAutoRemove: false });
  assert.equal(noConsent.status, 400);
  assert.equal(noConsent.json.error.code, 'consent-required');
  assert.equal((await action(host.routes, 'settings', { autoSync: 'yes' })).status, 400);
  assert.equal((await call(host.routes, STATE_PATH, { method: 'POST', body: {} })).status, 405);
  assert.equal((await call(host.routes, ACTION_PATH, { method: 'GET' })).status, 405);
  assert.equal((await action(host.routes, 'clear-history')).status, 200);
  assert.equal((await action(host.routes, 'disconnect')).status, 200);
  assert.deepEqual((await stateOf(host.routes)).history, []);
});
