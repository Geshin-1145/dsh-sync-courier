import assert from 'node:assert/strict';
import test from 'node:test';
import { SyncEngine, RECORD_KEY, SyncError } from '../lib/engine.js';
import { STATE_PATH } from '../lib/github.js';
import { mergeLocalIntoRemote, desiredPlugins, parseRemote } from '../lib/remote.js';
import { normalizeBundles } from '../lib/inventory.js';
import {
  alphaBundle,
  baseBundles,
  betaBundle,
  gammaBundle,
  localBundle,
  makePluginManager,
  memoryCredentials,
  startFakeGitHub,
} from './helpers.mjs';

function makeEngine({ pm, credentials, github, token = 'test-token-alice', deviceId = 'office-pc-0001', name = 'Office PC', fetchImpl, pollMs = 0 }) {
  return new SyncEngine({
    pluginManager: pm,
    credentials,
    fetchImpl: fetchImpl ?? fetch,
    deviceId,
    hostname: () => name,
    platform: 'win32',
    config: { apiBase: github.apiBase, pollMs, startupDelayMs: 0, debounceMs: 5 },
    logger: { warn() {} },
  });
}

function names(pm) {
  return pm.bundles.map((bundle) => bundle.name).sort();
}

function syncableNames(pm) {
  return normalizeBundles(pm.bundles).plugins.map((plugin) => plugin.name);
}

function installCalls(pm) {
  return pm.calls.filter((call) => call.kind === 'install').map((call) => call.options.expected.name);
}

function removeCalls(pm) {
  return pm.calls.filter((call) => call.kind === 'remove').map((call) => call.name);
}

test('two computers mirror new installations, deletions and reinstalls through a private repository', async (t) => {
  const github = await startFakeGitHub(t);
  github.addRepo('alice/courier-data', { writers: ['test-token-alice', 'test-token-bob'] });

  const pmA = makePluginManager([...baseBundles(), alphaBundle, gammaBundle, localBundle]);
  const pmB = makePluginManager(baseBundles());
  const credsA = memoryCredentials();
  const credsB = memoryCredentials();
  const engineA = makeEngine({ pm: pmA, credentials: credsA, github, token: 'test-token-alice', deviceId: 'office-pc-0001', name: 'Office PC' });
  const engineB = makeEngine({ pm: pmB, credentials: credsB, github, token: 'test-token-bob', deviceId: 'laptop-0002', name: 'Laptop' });
  t.after(async () => {
    await engineA.dispose();
    await engineB.dispose();
  });

  await engineA.connect({ repo: 'alice/courier-data', token: 'test-token-alice', deviceName: 'Office PC', acceptAutoRemove: true });
  await engineA.drain();
  let stateA = await engineA.publicState();
  assert.equal(stateA.connection.connected, true);
  assert.equal(stateA.connection.account, 'alice');
  assert.equal(stateA.last.error, undefined);
  let remote = parseRemote(github.readText('alice/courier-data'));
  assert.deepEqual(desiredPlugins(remote).map((entry) => entry.name), ['@acme/dsh-alpha', 'dsh-git-gamma', 'dshmarket']);
  assert.equal(github.readText('alice/courier-data').includes('C:\\Users\\Private'), false);
  assert.equal(github.readText('alice/courier-data').includes('test-token-alice'), false);
  assert.equal(stateA.pending.install.length, 0);
  assert.equal(stateA.pending.remove.length, 0);

  // Laptop opens DSH for the first time and gets the plugins without clicking.
  await engineB.connect({ repo: 'alice/courier-data', token: 'test-token-bob', deviceName: 'Laptop', acceptAutoRemove: true });
  await engineB.drain();
  assert.deepEqual(installCalls(pmB), ['@acme/dsh-alpha', 'dsh-git-gamma']);
  assert.equal(pmB.bundles.some((bundle) => bundle.name === '@local/skin'), false, 'local-only bundle is never transferred');
  let stateB = await engineB.publicState();
  assert.equal(stateB.last.error, undefined);
  assert.equal(stateB.pending.install.length, 0);
  assert.equal(stateB.pending.remove.length, 0);
  assert.equal(stateB.pending.updates.length, 0);
  assert.equal(stateB.history[0].kind, 'install');
  assert.match(stateB.history[0].detail, /@acme\/dsh-alpha@1\.2\.3/);
  assert.match(stateB.history[0].detail, /dsh-git-gamma@0\.4\.0/);
  assert.deepEqual(syncableNames(pmB), syncableNames(pmA));
  const alphaCall = pmB.calls.find((call) => call.options?.expected?.name === '@acme/dsh-alpha');
  assert.deepEqual(alphaCall, {
    kind: 'install',
    spec: '@acme/dsh-alpha@1.2.3',
    options: { enabled: true, expected: { name: '@acme/dsh-alpha', version: '1.2.3' } },
  });
  remote = parseRemote(github.readText('alice/courier-data'));
  assert.deepEqual(remote.devices && Object.values(remote.devices).map((device) => device.name).sort(), ['Laptop', 'Office PC']);
  assert.equal(stateB.remote.devices.length, 2);

  // A new install on Office PC is published, then picked up when Laptop "reopens".
  pmA.addBundle(betaBundle, { silent: true });
  engineA.notifyLocalChange();
  await engineA.drain();
  remote = parseRemote(github.readText('alice/courier-data'));
  assert.equal(remote.entries.find((entry) => entry.name === 'dsh-beta').state, 'present');

  const engineB2 = makeEngine({ pm: pmB, credentials: credsB, github, token: 'test-token-bob', deviceId: 'laptop-0002', name: 'Laptop' });
  await engineB2.start();
  await engineB2.drain();
  assert.equal(installCalls(pmB).at(-1), 'dsh-beta');
  assert.equal(pmB.bundles.some((bundle) => bundle.name === 'dsh-beta' && bundle.version === '2.0.0'), true);
  assert.equal((await engineB2.publicState()).last.error, undefined);
  await engineB2.dispose();

  // Delete alpha on Office PC. Laptop must remove it on its next opening.
  pmA.removeBundle('@acme/dsh-alpha', { silent: true });
  engineA.notifyLocalChange();
  await engineA.drain();
  remote = parseRemote(github.readText('alice/courier-data'));
  assert.equal(remote.entries.find((entry) => entry.name === '@acme/dsh-alpha').state, 'removed');
  assert.equal(remote.entries.find((entry) => entry.name === 'dsh-beta').state, 'present');

  const engineB3 = makeEngine({ pm: pmB, credentials: credsB, github, token: 'test-token-bob', deviceId: 'laptop-0002', name: 'Laptop' });
  await engineB3.start();
  await engineB3.drain();
  assert.deepEqual(removeCalls(pmB), ['@acme/dsh-alpha']);
  assert.equal(pmB.bundles.some((bundle) => bundle.name === '@acme/dsh-alpha'), false);
  assert.deepEqual(syncableNames(pmB), syncableNames(pmA));
  stateB = await engineB3.publicState();
  assert.equal(stateB.last.error, undefined);
  assert.equal(stateB.pending.remove.length, 0);
  assert.equal(stateB.history.find((entry) => entry.kind === 'remove').removed, 1);
  assert.match(stateB.history.find((entry) => entry.kind === 'remove').detail, /@acme\/dsh-alpha@1\.2\.3/);

  // Reverse direction: removing beta on Laptop removes it on Office PC.
  pmB.removeBundle('dsh-beta', { silent: true });
  engineB3.notifyLocalChange();
  await engineB3.drain();
  remote = parseRemote(github.readText('alice/courier-data'));
  assert.equal(remote.entries.find((entry) => entry.name === 'dsh-beta').state, 'removed');
  await engineB3.dispose();

  const engineA2 = makeEngine({ pm: pmA, credentials: credsA, github, token: 'test-token-alice', deviceId: 'office-pc-0001', name: 'Office PC' });
  await engineA2.start();
  await engineA2.drain();
  assert.deepEqual(removeCalls(pmA), ['dsh-beta']);
  assert.equal(pmA.bundles.some((bundle) => bundle.name === 'dsh-beta'), false);
  assert.deepEqual(syncableNames(pmA), syncableNames(pmB));
  assert.equal((await engineA2.publicState()).last.error, undefined);

  // Explicitly installing a deleted plugin again is a new event and flows both ways.
  pmA.addBundle(alphaBundle, { silent: true });
  engineA2.notifyLocalChange();
  await engineA2.drain();
  remote = parseRemote(github.readText('alice/courier-data'));
  assert.equal(remote.entries.find((entry) => entry.name === '@acme/dsh-alpha').state, 'present');
  const engineB4 = makeEngine({ pm: pmB, credentials: credsB, github, token: 'test-token-bob', deviceId: 'laptop-0002', name: 'Laptop' });
  await engineB4.start();
  await engineB4.drain();
  assert.equal(pmB.bundles.some((bundle) => bundle.name === '@acme/dsh-alpha'), true);
  assert.equal(installCalls(pmB).filter((name) => name === '@acme/dsh-alpha').length, 2);
  await engineB4.dispose();
  await engineA2.dispose();
});

test('automatic apply can be paused and manual sync applies both additions and removals', async (t) => {
  const github = await startFakeGitHub(t);
  github.addRepo('alice/options', { writers: ['test-token-alice', 'test-token-bob'] });
  const pmA = makePluginManager([...baseBundles(), alphaBundle]);
  const credsA = memoryCredentials();
  const credsB = memoryCredentials();
  const pmB1 = makePluginManager(baseBundles());
  const engineA = makeEngine({ pm: pmA, credentials: credsA, github });
  const engineB1 = makeEngine({ pm: pmB1, credentials: credsB, github, token: 'test-token-bob', deviceId: 'laptop-options', name: 'Laptop' });
  t.after(async () => {
    await engineA.dispose();
    await engineB1.dispose();
  });
  await engineA.connect({ repo: 'alice/options', token: 'test-token-alice', deviceName: 'Office PC', acceptAutoRemove: true });
  await engineA.drain();
  await engineB1.connect({
    repo: 'alice/options',
    token: 'test-token-bob',
    deviceName: 'Laptop',
    autoSync: false,
    autoInstall: false,
    acceptAutoRemove: true,
  });
  await engineB1.drain();
  assert.deepEqual(installCalls(pmB1), []);
  let state = await engineB1.publicState();
  assert.equal(state.connection.autoSync, false);
  assert.equal(state.connection.autoInstall, false);
  assert.deepEqual(state.pending.install.map((item) => item.name), ['@acme/dsh-alpha']);
  await engineB1.updateSettings({ autoInstall: true });
  assert.deepEqual(installCalls(pmB1), [], 'autoSync is off, so enabling autoInstall alone should not run');
  await engineB1.syncNow();
  await engineB1.drain();
  assert.deepEqual(installCalls(pmB1), ['@acme/dsh-alpha']);

  // Turn automatic application off again. A removal on A must wait for a manual sync.
  // Keep automatic pull on, but do not apply changes automatically.
  await engineB1.updateSettings({ autoSync: true, autoInstall: false });
  await engineB1.drain();
  pmA.removeBundle('@acme/dsh-alpha', { silent: true });
  engineA.notifyLocalChange();
  await engineA.drain();
  const pmB2 = makePluginManager(pmB1.bundles);
  const engineB2 = makeEngine({ pm: pmB2, credentials: credsB, github, token: 'test-token-bob', deviceId: 'laptop-options', name: 'Laptop' });
  await engineB2.start();
  await engineB2.drain();
  state = await engineB2.publicState();
  assert.equal(pmB2.bundles.some((bundle) => bundle.name === '@acme/dsh-alpha'), true);
  assert.deepEqual(state.pending.remove.map((item) => item.name), ['@acme/dsh-alpha']);
  await engineB2.updateSettings({ autoInstall: true });
  await engineB2.drain();
  assert.equal(pmB2.bundles.some((bundle) => bundle.name === '@acme/dsh-alpha'), false);
  assert.equal((await engineB2.publicState()).last.error, undefined);
  await engineB2.dispose();
});

test('connections reject public repositories, read-only tokens and never leak the token into state', async (t) => {
  const github = await startFakeGitHub(t);
  github.addRepo('alice/public', { private: false, writers: ['test-token-alice'] });
  github.addRepo('alice/read-only', { writers: ['test-token-alice'], readers: ['test-token-readonly'] });
  github.addRepo('alice/private', { writers: ['test-token-alice'] });
  const creds = memoryCredentials();
  const engine = makeEngine({ pm: makePluginManager([...baseBundles(), alphaBundle]), credentials: creds, github });
  t.after(() => engine.dispose());
  await assert.rejects(
    engine.connect({ repo: 'alice/public', token: 'test-token-alice', acceptAutoRemove: true }),
    (error) => error instanceof SyncError && error.code === 'repo-not-private',
  );
  assert.equal(JSON.stringify(creds.dump()).includes('test-token-alice'), false);
  await assert.rejects(
    engine.connect({ repo: 'alice/read-only', token: 'test-token-readonly', acceptAutoRemove: true }),
    (error) => error instanceof SyncError && error.code === 'repo-no-write',
  );
  assert.equal((await engine.publicState()).connection.connected, false);

  await engine.connect({ repo: 'alice/private', token: 'test-token-alice', deviceName: 'My Desk', acceptAutoRemove: true });
  await engine.drain();
  const state = await engine.publicState();
  const serialized = JSON.stringify(state);
  assert.equal(serialized.includes('test-token-alice'), false, 'public state must never contain the token');
  assert.equal(serialized.includes('Private User'), false, 'local paths must not leak into public state');
  assert.equal(state.connection.hasToken, undefined);
  assert.equal(state.connection.account, 'alice');
  assert.equal(state.device.name, 'My Desk');
  assert.equal(github.readText('alice/private').includes('test-token-alice'), false);
  assert.equal(JSON.stringify(creds.dump()).includes('test-token-alice'), true, 'token is persisted only in the credential record');

  await engine.disconnect();
  assert.equal((await engine.publicState()).connection.connected, false);
  assert.equal(creds.store.has(RECORD_KEY), false, 'disconnect removes the local credential record');
  assert.equal((await engine.publicState()).device.name, 'Office PC', 'fresh state falls back to the host name');
  assert.equal(JSON.stringify(creds.dump()).includes('test-token-alice'), false);
  assert.equal(github.readText('alice/private').includes('"state": "present"'), true, 'disconnect keeps the remote inventory');
});

test('a malformed or unsafe remote document is refused without overwriting it or installing anything', async (t) => {
  const github = await startFakeGitHub(t);
  github.addRepo('alice/corrupt', { writers: ['test-token-alice', 'test-token-bob'] });
  const evil = JSON.stringify({
    schema: 1,
    revision: 1,
    entries: [{ name: 'evil-plugin', state: 'present', version: '1.0.0', spec: 'file:C:\\Windows\\evil', kind: 'registry', seq: 1 }],
  });
  github.seedFile('alice/corrupt', STATE_PATH, evil);
  const pm = makePluginManager(baseBundles());
  const engine = makeEngine({ pm, credentials: memoryCredentials(), github, token: 'test-token-bob', deviceId: 'laptop-corrupt', name: 'Laptop' });
  t.after(() => engine.dispose());
  await engine.connect({ repo: 'alice/corrupt', token: 'test-token-bob', deviceName: 'Laptop', acceptAutoRemove: true });
  await engine.drain();
  assert.deepEqual(pm.calls, []);
  const state = await engine.publicState();
  assert.equal(state.last.error.code, 'remote-invalid');
  assert.equal(github.readText('alice/corrupt'), evil);
  assert.equal(github.puts.length, 0);
});

test('failed installs and removals are reported, isolated and retried without corrupting the baseline', async (t) => {
  const github = await startFakeGitHub(t);
  github.addRepo('alice/retry', { writers: ['test-token-alice', 'test-token-bob'] });
  const credsA = memoryCredentials();
  const credsB = memoryCredentials();
  const pmA = makePluginManager([...baseBundles(), alphaBundle, betaBundle]);
  const pmB = makePluginManager(baseBundles());
  pmB.failNames.add('dsh-beta');
  const engineA = makeEngine({ pm: pmA, credentials: credsA, github });
  let engineB = makeEngine({ pm: pmB, credentials: credsB, github, token: 'test-token-bob', deviceId: 'laptop-retry', name: 'Laptop' });
  t.after(async () => {
    await engineA.dispose();
    await engineB.dispose();
  });
  await engineA.connect({ repo: 'alice/retry', token: 'test-token-alice', acceptAutoRemove: true });
  await engineA.drain();
  await engineB.connect({ repo: 'alice/retry', token: 'test-token-bob', deviceName: 'Laptop', acceptAutoRemove: true });
  await engineB.drain();
  assert.deepEqual(installCalls(pmB), ['@acme/dsh-alpha', 'dsh-beta']);
  assert.equal(pmB.bundles.some((bundle) => bundle.name === '@acme/dsh-alpha'), true);
  assert.equal(pmB.bundles.some((bundle) => bundle.name === 'dsh-beta'), false);
  let state = await engineB.publicState();
  assert.equal(state.last.error.code, 'apply-failed');
  assert.deepEqual(state.pending.install.map((item) => item.name), ['dsh-beta']);
  assert.equal(state.history[0].kind, 'install');
  assert.equal(state.history[0].ok, false);
  assert.match(state.history[0].detail, /simulated install failure/);
  assert.deepEqual(removeCalls(pmB), []);

  pmB.failNames.clear();
  await engineB.runSync({ manual: false, install: true, reason: 'poll' });
  state = await engineB.publicState();
  assert.equal(state.last.error, undefined);
  assert.equal(pmB.bundles.some((bundle) => bundle.name === 'dsh-beta'), true);
  assert.equal(state.pending.install.length, 0);
  await engineB.dispose();

  // Removing both on A with one remove failure on B: alpha stays with an error, beta is removed.
  pmA.removeBundle('@acme/dsh-alpha', { silent: true });
  pmA.removeBundle('dsh-beta', { silent: true });
  engineA.notifyLocalChange();
  await engineA.drain();
  pmB.failNames.add('dsh-beta');
  engineB = makeEngine({ pm: pmB, credentials: credsB, github, token: 'test-token-bob', deviceId: 'laptop-retry', name: 'Laptop' });
  await engineB.start();
  await engineB.drain();
  assert.equal(pmB.bundles.some((bundle) => bundle.name === 'dsh-beta'), true, 'failed removal remains installed');
  assert.equal(pmB.bundles.some((bundle) => bundle.name === '@acme/dsh-alpha'), false, 'other removal still succeeds');
  state = await engineB.publicState();
  assert.equal(state.last.error.code, 'apply-failed');
  assert.deepEqual(state.pending.remove.map((item) => item.name), ['dsh-beta']);
  assert.equal(state.history[0].kind, 'remove');
  assert.equal(state.history[0].failed, 1);
  assert.equal(state.history[0].removed, 1);

  pmB.failNames.clear();
  await engineB.runSync({ manual: false, install: true, reason: 'poll' });
  state = await engineB.publicState();
  assert.equal(state.last.error, undefined);
  assert.equal(pmB.bundles.some((bundle) => bundle.name === 'dsh-beta'), false);
  assert.equal(state.pending.remove.length, 0);
});

test('a conflicting write is re-read, merged and retried up to success', async (t) => {
  const github = await startFakeGitHub(t);
  github.addRepo('alice/conflict', { writers: ['test-token-alice', 'test-token-bob'] });
  let conflicts = 2;
  const flakyFetch = async (url, init) => {
    if (init?.method === 'PUT' && conflicts > 0) {
      conflicts -= 1;
      return new Response(JSON.stringify({ message: 'sha does not match' }), {
        status: 409,
        headers: { 'content-type': 'application/json' },
      });
    }
    return fetch(url, init);
  };
  const pm = makePluginManager([...baseBundles(), alphaBundle]);
  const engine = makeEngine({ pm, credentials: memoryCredentials(), github, fetchImpl: flakyFetch });
  t.after(() => engine.dispose());
  await engine.connect({ repo: 'alice/conflict', token: 'test-token-alice', acceptAutoRemove: true });
  await engine.drain();
  const state = await engine.publicState();
  assert.equal(conflicts, 0);
  assert.equal(github.puts.length, 1, 'only the successful write reaches the server');
  assert.equal(state.last.error, undefined);
  assert.deepEqual(desiredPlugins(parseRemote(github.readText('alice/conflict'))).map((entry) => entry.name), ['@acme/dsh-alpha', 'dshmarket']);
});

test('a remote tombstone is applied on first connection when the local plugin is a third-party bundle', async (t) => {
  const github = await startFakeGitHub(t);
  github.addRepo('alice/first-delete', { writers: ['test-token-alice', 'test-token-bob'] });
  const remote = mergeLocalIntoRemote(null, null, [alphaBundle], {
    deviceId: 'other-device-01', deviceName: 'Other PC', platform: 'linux', dsh: '0.3.0-rc.4', now: 1_800_000_000_000,
  }).remote;
  const deleted = mergeLocalIntoRemote(remote, [{ name: alphaBundle.name, version: alphaBundle.version, spec: '@acme/dsh-alpha@1.2.3', kind: 'registry' }], [], {
    deviceId: 'other-device-01', deviceName: 'Other PC', platform: 'linux', dsh: '0.3.0-rc.4', now: 1_800_000_001_000,
  }).remote;
  github.seedFile('alice/first-delete', STATE_PATH, JSON.stringify(deleted));
  const pm = makePluginManager([...baseBundles(), alphaBundle]);
  const engine = makeEngine({ pm, credentials: memoryCredentials(), github, token: 'test-token-bob', deviceId: 'stale-device-02', name: 'Stale PC' });
  t.after(() => engine.dispose());
  await engine.connect({ repo: 'alice/first-delete', token: 'test-token-bob', deviceName: 'Stale PC', acceptAutoRemove: true });
  await engine.drain();
  assert.deepEqual(removeCalls(pm), ['@acme/dsh-alpha']);
  assert.equal(pm.bundles.some((bundle) => bundle.name === '@acme/dsh-alpha'), false);
  assert.equal(parseRemote(github.readText('alice/first-delete')).entries.find((entry) => entry.name === '@acme/dsh-alpha').state, 'removed');
  assert.equal((await engine.publicState()).last.error, undefined);
});
