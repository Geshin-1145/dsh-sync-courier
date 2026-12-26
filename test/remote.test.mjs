import assert from 'node:assert/strict';
import test from 'node:test';
import {
  RemoteFormatError,
  createEmptyRemote,
  desiredPlugins,
  mergeLocalIntoRemote,
  parseRemote,
  planAgainstLocal,
  serializeRemote,
} from '../lib/remote.js';
import { baselineOf } from '../lib/inventory.js';

const meta = { deviceId: 'device-aaaa-1111', deviceName: 'Office PC', platform: 'win32-x64', dsh: '0.3.0-rc.4', now: 1_800_000_000_000 };
const alpha = { name: '@acme/alpha', version: '1.2.3', spec: '@acme/alpha@1.2.3', kind: 'registry', enabled: true };
const beta = { name: 'dsh-beta', version: '2.0.0', spec: 'dsh-beta@2.0.0', kind: 'registry', enabled: true };
const gamma = { name: 'dsh-gamma', version: '0.4.0', spec: 'github:example/gamma#v0.4.0', kind: 'git', enabled: true };
const local = (entry) => ({ name: entry.name, version: entry.version, spec: entry.spec, kind: entry.kind });

test('first connection publishes local plugins and records the device', () => {
  const result = mergeLocalIntoRemote(null, null, [alpha, beta], meta);
  assert.equal(result.dirty, true);
  assert.deepEqual(result.changes.added, ['@acme/alpha', 'dsh-beta']);
  assert.equal(result.remote.revision, 2);
  assert.equal(result.remote.entries.length, 2);
  assert.equal(result.remote.devices[meta.deviceId].name, 'Office PC');
  assert.equal(result.remote.updatedAt, new Date(meta.now).toISOString());
  assert.deepEqual(desiredPlugins(result.remote).map((entry) => entry.name), ['@acme/alpha', 'dsh-beta']);
  assert.equal(JSON.stringify(result.remote).includes('file:'), false);
});

test('unchanged local state is a clean no-op', () => {
  const first = mergeLocalIntoRemote(null, null, [alpha, beta], meta).remote;
  const again = mergeLocalIntoRemote(first, baselineOf([alpha, beta]), [alpha, beta], { ...meta, now: meta.now + 1000 });
  assert.equal(again.dirty, false);
  assert.deepEqual(again.changes, { added: [], updated: [], removed: [] });
  assert.equal(again.remote.revision, first.revision);
  assert.equal(again.remote.updatedAt, first.updatedAt);
});

test('local additions, version changes and removals become sequenced events', () => {
  const first = mergeLocalIntoRemote(null, null, [alpha, beta], meta).remote;
  const baseline = baselineOf([alpha, beta]);
  const alphaNew = { ...alpha, version: '1.3.0', spec: '@acme/alpha@1.3.0' };
  const result = mergeLocalIntoRemote(first, baseline, [alphaNew, gamma], { ...meta, now: meta.now + 10_000 });
  assert.equal(result.dirty, true);
  assert.deepEqual(result.changes, { added: ['dsh-gamma'], updated: ['@acme/alpha'], removed: ['dsh-beta'] });
  const entry = Object.fromEntries(result.remote.entries.map((item) => [item.name, item]));
  assert.equal(entry['@acme/alpha'].version, '1.3.0');
  assert.equal(entry['dsh-gamma'].spec, 'github:example/gamma#v0.4.0');
  assert.deepEqual(entry['dsh-beta'], { name: 'dsh-beta', state: 'removed', seq: 5 });
  assert.equal(result.remote.revision, 5);
  assert.deepEqual(desiredPlugins(result.remote).map((item) => item.name), ['@acme/alpha', 'dsh-gamma']);
});

test('a tombstone is respected by a first-time device and is never re-published by an unchanged stale device', () => {
  const start = mergeLocalIntoRemote(null, null, [alpha, beta], meta).remote;
  const deleted = mergeLocalIntoRemote(start, baselineOf([alpha, beta]), [beta], { ...meta, now: meta.now + 2000 });
  const tombstone = deleted.remote.entries.find((entry) => entry.name === alpha.name);
  assert.equal(tombstone.state, 'removed');

  // A genuinely new device bringing a pre-existing alpha must not revive it.
  const fresh = mergeLocalIntoRemote(deleted.remote, null, [alpha, gamma], {
    ...meta,
    deviceId: 'device-bbbb-2222',
    deviceName: 'Laptop',
    now: meta.now + 3000,
  });
  const afterFresh = Object.fromEntries(fresh.remote.entries.map((entry) => [entry.name, entry]));
  assert.equal(afterFresh[alpha.name].state, 'removed');
  assert.equal(afterFresh['dsh-gamma'].state, 'present');
  const plan = planAgainstLocal(fresh.remote, [alpha, gamma]);
  assert.deepEqual(plan.install.map((entry) => entry.name), ['dsh-beta']);
  assert.deepEqual(plan.remove, [{ name: alpha.name, version: alpha.version, spec: alpha.spec, kind: alpha.kind }]);
  assert.deepEqual(plan.removedElsewhere, [{ name: alpha.name }]);

  // A device that still has alpha but observed no local change keeps the tombstone.
  const stale = mergeLocalIntoRemote(fresh.remote, baselineOf([alpha, gamma]), [alpha, gamma], {
    ...meta,
    deviceId: 'device-bbbb-2222',
    deviceName: 'Laptop',
    now: meta.now + 4000,
  });
  assert.equal(stale.dirty, false);
  assert.equal(stale.remote.entries.find((entry) => entry.name === alpha.name).state, 'removed');
  assert.deepEqual(planAgainstLocal(stale.remote, [alpha, gamma]).remove, [
    { name: alpha.name, version: alpha.version, spec: alpha.spec, kind: alpha.kind },
  ]);
});

test('explicitly reinstalling a removed plugin resurrects it with a newer sequence', () => {
  const start = mergeLocalIntoRemote(null, null, [alpha], meta).remote;
  const deleted = mergeLocalIntoRemote(start, baselineOf([alpha]), [], { ...meta, now: meta.now + 1000 }).remote;
  const removedSeq = deleted.entries.find((entry) => entry.name === alpha.name).seq;
  const reinstalled = mergeLocalIntoRemote(deleted, [], [alpha], { ...meta, now: meta.now + 2000 });
  const entry = reinstalled.remote.entries.find((item) => item.name === alpha.name);
  assert.equal(entry.state, 'present');
  assert.ok(entry.seq > removedSeq);
  assert.deepEqual(reinstalled.changes.added, [alpha.name]);
});

test('first connection keeps the remote version when the local device already has a different one', () => {
  const remote = mergeLocalIntoRemote(null, null, [alpha, beta], meta).remote;
  const older = { ...alpha, version: '1.0.0', spec: '@acme/alpha@1.0.0' };
  const joined = mergeLocalIntoRemote(remote, null, [older, beta], {
    ...meta,
    deviceId: 'device-bbbb-2222',
    deviceName: 'Laptop',
  });
  const entry = joined.remote.entries.find((item) => item.name === alpha.name);
  assert.equal(entry.version, '1.2.3');
  const plan = planAgainstLocal(joined.remote, [older, beta]);
  assert.deepEqual(plan.install, []);
  assert.deepEqual(plan.remove, []);
  assert.deepEqual(plan.updates, [{ name: '@acme/alpha', localVersion: '1.0.0', remoteVersion: '1.2.3' }]);
});

test('local bundles with the same name as a skipped local-only bundle are not treated as missing', () => {
  const remote = mergeLocalIntoRemote(null, null, [alpha], meta).remote;
  const plan = planAgainstLocal(remote, [], ['@acme/alpha']);
  assert.deepEqual(plan.install, []);
  assert.deepEqual(plan.remove, []);
});

test('remote documents round-trip and unsafe or malformed documents are rejected', () => {
  const remote = mergeLocalIntoRemote(null, null, [alpha, beta, gamma], meta).remote;
  assert.deepEqual(parseRemote(serializeRemote(remote)), remote);
  assert.throws(() => parseRemote('not json'), RemoteFormatError);
  assert.throws(() => parseRemote(JSON.stringify({ ...remote, schema: 2 })), /schema/);
  assert.throws(
    () => parseRemote(JSON.stringify({ ...remote, entries: [...remote.entries, remote.entries[0]] })),
    /重复/,
  );
  assert.throws(
    () =>
      parseRemote(
        JSON.stringify({
          schema: 1,
          revision: 1,
          entries: [{ name: 'evil', state: 'present', version: '1.0.0', spec: 'file:C:\\evil', kind: 'registry', seq: 1 }],
        }),
      ),
    /不安全/,
  );
  assert.throws(
    () =>
      parseRemote(
        JSON.stringify({
          schema: 1,
          revision: 2,
          entries: [{ name: 'evil', state: 'present', version: '1.0.0', spec: 'evil@1.0.0', kind: 'registry', seq: 3 }],
        }),
      ),
    /序号/,
  );
  assert.throws(
    () =>
      parseRemote(
        JSON.stringify({
          schema: 1,
          revision: 1,
          entries: [{ name: 'evil', state: 'present', version: '1.0.0', spec: 'http://example.com/evil.tgz', kind: 'url', seq: 1 }],
        }),
      ),
    /不安全/,
  );
});

test('empty remote helpers produce a valid baseline document', () => {
  const empty = createEmptyRemote(meta.now);
  assert.equal(empty.schema, 1);
  assert.equal(empty.revision, 0);
  assert.deepEqual(parseRemote(serializeRemote(empty)), empty);
  assert.deepEqual(planAgainstLocal(null, [alpha]), { install: [], updates: [], removedElsewhere: [], remove: [] });
});
