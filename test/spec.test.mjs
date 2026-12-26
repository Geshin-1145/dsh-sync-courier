import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifySource,
  isSafeInstallSpec,
  isValidPackageName,
  isValidVersion,
} from '../lib/spec.js';
import { normalizeBundles, normalizeBundle, baselineOf, normalizeBaseline } from '../lib/inventory.js';
import { normalizeRepo } from '../lib/github.js';
import { alphaBundle, baseBundles, gammaBundle, localBundle } from './helpers.mjs';

test('repository addresses normalize to owner/name', () => {
  assert.equal(normalizeRepo('alice/dsh-sync-courier-data'), 'alice/dsh-sync-courier-data');
  assert.equal(normalizeRepo('https://github.com/alice/dsh-sync-courier-data.git'), 'alice/dsh-sync-courier-data');
  assert.equal(normalizeRepo('git@github.com:alice/dsh-sync-courier-data.git'), 'alice/dsh-sync-courier-data');
  assert.throws(() => normalizeRepo('https://example.com/alice/data'), /仓库地址/);
  assert.throws(() => normalizeRepo('alice/../bob'), /仓库地址/);
});

test('source classification separates registry, Git, HTTPS and local paths', () => {
  assert.equal(classifySource('@dickpy/dsh-imagegen@^1.27.1').kind, 'registry');
  assert.equal(classifySource('alias@npm:real-package@^1.0.0').kind, 'registry');
  assert.equal(classifySource('github:example/repo#main').kind, 'git');
  assert.equal(classifySource('git+https://github.com/example/repo.git#abc').kind, 'git');
  assert.equal(classifySource('https://example.com/release/plugin.tgz').kind, 'url');
  assert.equal(classifySource('link:D:\\plugins\\mine').kind, 'local');
  assert.equal(classifySource('file:C:\\plugins\\mine').kind, 'local');
  assert.equal(classifySource('C:\\plugins\\mine').kind, 'local');
  assert.equal(classifySource('../relative/plugin').kind, 'local');
  assert.equal(classifySource('http://example.com/plugin.tgz').kind, 'unsafe');
  assert.equal(classifySource('git+http://example.com/plugin.git').kind, 'unsafe');
  assert.equal(classifySource('https://example.com/a b.tgz'), null);
});

test('package identity and install spec validation reject malformed values', () => {
  assert.equal(isValidPackageName('@acme/dsh-alpha'), true);
  assert.equal(isValidPackageName('dsh-beta'), true);
  assert.equal(isValidPackageName('../escape'), false);
  assert.equal(isValidPackageName('pkg with space'), false);
  assert.equal(isValidVersion('1.2.3-rc.1+build.7'), true);
  assert.equal(isValidVersion('1.0.0; calc'), false);
  assert.equal(isValidVersion(''), false);
  assert.equal(isSafeInstallSpec('@acme/dsh-alpha@1.2.3', { name: '@acme/dsh-alpha', version: '1.2.3', kind: 'registry' }), true);
  assert.equal(isSafeInstallSpec('@acme/dsh-alpha@^1.2.0', { name: '@acme/dsh-alpha', version: '1.2.3', kind: 'registry' }), false);
  assert.equal(isSafeInstallSpec('file:/tmp/evil', { name: 'evil', version: '1.0.0', kind: 'git' }), false);
  assert.equal(isSafeInstallSpec('http://example.com/evil.tgz', { name: 'evil', version: '1.0.0', kind: 'url' }), false);
});

test('local inventory excludes official, self and local bundles and pins registry versions', () => {
  const inventory = normalizeBundles([
    ...baseBundles(),
    alphaBundle,
    gammaBundle,
    localBundle,
    { name: '@deepseek-ai/dsh-experimental-terminal-bundle', version: '0.3.0-rc.4', availability: 'installation', enabled: true, official: true, optional: true },
    { name: 'git-no-version', version: undefined, availability: 'profile', enabled: true, source: 'github:example/no-version' },
    { name: 'bad-http', version: '1.0.0', availability: 'profile', enabled: true, source: 'http://example.com/bad.tgz' },
  ]);
  assert.equal(inventory.dsh, '0.3.0-rc.4');
  assert.deepEqual(
    inventory.plugins.map((item) => [item.name, item.version, item.spec, item.kind]),
    [
      ['@acme/dsh-alpha', '1.2.3', '@acme/dsh-alpha@1.2.3', 'registry'],
      ['dsh-git-gamma', '0.4.0', 'github:example/dsh-git-gamma#v0.4.0', 'git'],
      ['dshmarket', '1.89.1', 'dshmarket@1.89.1', 'registry'],
    ],
  );
  const reasons = Object.fromEntries(inventory.skipped.map((item) => [item.name, item.reason]));
  assert.equal(reasons['dsh-sync-courier'], 'self');
  assert.equal(reasons['@local/skin'], 'local');
  assert.equal(reasons['git-no-version'], 'no-version');
  assert.equal(reasons['bad-http'], 'unsafe-source');
  assert.equal(inventory.skipped.some((item) => item.name === '@deepseek-ai/dsh-base'), true);
  assert.equal(inventory.allNames.includes('@local/skin'), true);
});

test('baseline records only portable identity and round-trips', () => {
  const plugin = normalizeBundle(alphaBundle).plugin;
  const baseline = baselineOf([plugin]);
  assert.deepEqual(Object.keys(baseline[0]).sort(), ['kind', 'name', 'spec', 'version']);
  assert.deepEqual(normalizeBaseline(baseline), baseline);
  assert.equal(normalizeBaseline([{ name: 'evil', version: '1.0.0', kind: 'git', spec: 'file:C:\\evil' }])?.length, 0);
  assert.equal(normalizeBaseline('oops'), null);
});
