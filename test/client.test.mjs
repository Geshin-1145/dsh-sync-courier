import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadClient() {
  const source = readFileSync(path.join(root, 'client.js'), 'utf8');
  let definition;
  const sandbox = {
    window: { __ModuleLoader__: { load(value) { definition = value; } } },
    console,
  };
  vm.runInNewContext(source, sandbox, { filename: 'client.js' });
  const reactStub = {
    createElement() { return null; },
    Fragment: 'Fragment',
    useCallback: (fn) => fn,
    useEffect() {},
    useMemo: (fn) => fn(),
    useRef: (value) => ({ current: value }),
    useState: (value) => [value, () => {}],
  };
  const plugin = definition.factory((name) => {
    if (name === 'react') return reactStub;
    throw new Error(`unexpected require ${name}`);
  });
  return { definition, plugin, source };
}

test('client bundle registers the sidebar/page and ships complete zh/en dictionaries', () => {
  const { definition, plugin, source } = loadClient();
  assert.equal(definition.id, 'dsh-sync-courier');
  const dictionaries = {};
  const slots = [];
  const ctx = {
    effect(fn) { return fn(); },
    locale: {
      register(namespace, locale, dict) {
        assert.equal(namespace, 'dsh-sync-courier');
        dictionaries[locale] = dict;
        return () => {};
      },
      bind(namespace) {
        return (key) => dictionaries.zh?.[key] ?? key;
      },
    },
    slots: {
      inject(name, fn) { fn(); },
      register(options, component) {
        slots.push({ name: options.name, id: options.id ?? options.key, component });
        return () => {};
      },
    },
  };
  plugin.apply(ctx);
  assert.deepEqual(slots.map((slot) => [slot.name, slot.id]), [
    ['sidebar.panellist', 'dsh-sync-courier'],
    ['main', 'dsh-sync-courier'],
  ]);
  assert.ok(dictionaries.zh && dictionaries.en);
  assert.equal(dictionaries.zh['nav.label'], '插件同步');
  assert.equal(dictionaries.en['nav.label'], 'Plugin sync');

  const used = new Set();
  for (const match of source.matchAll(/\bt\('([^']+)'/g)) used.add(match[1]);
  for (const key of ['kinds.registry', 'kinds.git', 'kinds.url', 'history.kind.connect', 'history.kind.disconnect', 'history.kind.push', 'history.kind.install', 'history.kind.remove', 'history.kind.error']) {
    used.add(key);
  }
  for (const key of ['progress.checking', 'progress.pushing', 'progress.pulling', 'progress.installing', 'progress.removing', 'status.loading', 'status.connected', 'status.paused', 'status.syncing', 'status.error', 'status.disconnected']) used.add(key);
  for (const code of ['invalid-repo', 'invalid-token', 'consent-required', 'github-unauthorized', 'github-not-found', 'github-forbidden', 'github-rate-limit', 'github-timeout', 'github-network', 'github-conflict', 'remote-invalid', 'remote-too-large', 'apply-failed', 'install-failed', 'not-connected', 'busy', 'no-plugin-manager', 'local-request', 'sync-failed']) used.add(`error.${code}`);
  const missingZh = [...used].filter((key) => !(key in dictionaries.zh));
  const missingEn = [...used].filter((key) => !(key in dictionaries.en));
  assert.deepEqual(missingZh, [], 'zh dictionary must define every used key');
  assert.deepEqual(missingEn, [], 'en dictionary must define every used key');
  for (const key of Object.keys(dictionaries.zh)) {
    assert.equal(key in dictionaries.en, true, `en dictionary must define ${key}`);
    assert.notEqual(dictionaries.zh[key].trim(), '');
    assert.notEqual(dictionaries.en[key].trim(), '');
  }
  for (const key of Object.keys(dictionaries.en)) assert.equal(key in dictionaries.zh, true, `zh dictionary must define ${key}`);
});

test('client source uses host theme tokens and does not import privileged DSH client packages', () => {
  const { source } = loadClient();
  assert.equal(/require\(['"]@deepseek-ai\//.test(source), false);
  const declarations = [...source.matchAll(/(--dsw-[a-z0-9-]+)\s*:/g)].map((match) => match[1]);
  assert.ok(declarations.every((name) => name.startsWith('--dsw-alias-')), `only theme tokens may be declared: ${declarations}`);
  for (const token of ['--dsw-alias-bg-base', '--dsw-alias-bg-layer-1', '--dsw-alias-border-l1', '--dsw-alias-label-primary', '--dsw-alias-brand-primary', '--dsw-alias-state-error-primary', '--dsw-alias-state-success-primary', '--dsw-alias-state-warn-primary']) {
    assert.equal(source.includes(`var(${token}`), true, `expected theme token ${token}`);
  }
  assert.equal(source.includes("role: 'switch'"), true);
  assert.equal(source.includes("'aria-checked'"), true);
  assert.equal(source.includes('prefers-reduced-motion'), true);
  assert.equal(source.includes("role: 'alertdialog'"), true);
  assert.equal(source.includes('acceptAutoRemove'), true);
  assert.equal(source.includes('cancelDisconnectRef.current?.focus()'), true);
  assert.equal(source.includes('dsc-pref-row'), true);
});

test('client page stays in the host main-panel flow and responds to its own available width', () => {
  const { source } = loadClient();
  const cssStart = source.indexOf('const CSS = `');
  const cssEnd = source.indexOf('`;', cssStart);
  assert.ok(cssStart > 0 && cssEnd > cssStart, 'client should ship its scoped CSS as a constant');
  const css = source.slice(cssStart, cssEnd);
  const pageRule = css.match(/\.dsc-page \{([^}]*)\}/);
  assert.ok(pageRule, 'expected a .dsc-page rule');
  // The main slot sits inside a non-positioned center column in the host frame.
  // An absolutely positioned page anchors to the whole frame and covers the sidebar.
  assert.match(pageRule[1], /position:\s*relative;/);
  assert.doesNotMatch(pageRule[1], /position:\s*(?:absolute|fixed);/);
  assert.match(pageRule[1], /flex:\s*1 1 0%;/);
  assert.match(pageRule[1], /min-width:\s*0;/);
  assert.match(pageRule[1], /overflow:\s*hidden;/);
  assert.match(pageRule[1], /container-type:\s*inline-size;/);
  assert.match(css, /\.dsc-scroll \{[^}]*overflow:\s*auto;/);
  assert.match(css, /@container dsc \(max-width: 900px\)/);
  assert.match(css, /@container dsc \(max-width: 760px\)/);
  assert.equal(/@media\s*\(max-width:/.test(css), false, 'layout breakpoints must follow the main panel, not the viewport');
  assert.equal(source.includes("{ className: 'dsc-scroll' }"), true);
});
