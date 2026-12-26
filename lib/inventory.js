/**
 * The local side of the inventory: what can be installed elsewhere, and what
 * has to stay on this computer.
 */
import {
  SELF_NAME,
  classifySource,
  compareNames,
  isSelfPackage,
  isSafeInstallSpec,
  isValidPackageName,
  isValidVersion,
  registryPin,
} from './spec.js';

function skipReason(bundle, name) {
  if (isSelfPackage(name)) return 'self';
  if (bundle.official === true) return 'official';
  if (name.startsWith('@deepseek-ai/dsh-')) return 'official';
  if (bundle.availability !== 'profile') return 'not-profile';
  if (typeof bundle.source !== 'string' || bundle.source.trim() === '') return 'no-source';
  return null;
}

/**
 * Normalize one DSH bundle entry.
 * @returns {{ok: true, plugin: {name:string,version:string,spec:string,kind:string,enabled:boolean}} | {ok:false, name?:string, reason:string}}
 */
export function normalizeBundle(bundle) {
  if (!bundle || typeof bundle !== 'object' || !isValidPackageName(bundle.name)) {
    return { ok: false, reason: 'invalid' };
  }
  const name = bundle.name;
  const reason = skipReason(bundle, name);
  if (reason !== null) return { ok: false, name, reason };

  const classified = classifySource(bundle.source);
  if (classified === null) return { ok: false, name, reason: 'unsupported-source' };
  if (classified.kind === 'local') return { ok: false, name, reason: 'local' };
  if (classified.kind === 'unsafe') return { ok: false, name, reason: 'unsafe-source' };
  if (!isValidVersion(bundle.version)) return { ok: false, name, reason: 'no-version' };

  const kind = classified.kind;
  const version = bundle.version;
  const spec = kind === 'registry' ? registryPin(name, version) : bundle.source.trim();
  if (!isSafeInstallSpec(spec, { name, version, kind })) {
    return { ok: false, name, reason: 'unsafe-source' };
  }
  return {
    ok: true,
    plugin: {
      name,
      version,
      spec,
      kind,
      enabled: bundle.enabled !== false,
    },
  };
}

/** Normalize the result of pluginManager.listBundles(). */
export function normalizeBundles(bundles) {
  const plugins = [];
  const skipped = [];
  const allNames = new Set();
  for (const bundle of Array.isArray(bundles) ? bundles : []) {
    if (!bundle || typeof bundle !== 'object') continue;
    if (isValidPackageName(bundle.name)) allNames.add(bundle.name);
    const result = normalizeBundle(bundle);
    if (result.ok) plugins.push(result.plugin);
    else if (result.name) skipped.push({ name: result.name, reason: result.reason });
  }
  plugins.sort((a, b) => compareNames(a.name, b.name));
  const dsh = (Array.isArray(bundles) ? bundles : []).find(
    (bundle) => bundle && bundle.name === '@deepseek-ai/dsh-base' && typeof bundle.version === 'string',
  )?.version;
  return {
    plugins,
    skipped,
    allNames: [...allNames].sort(compareNames),
    dsh: dsh ?? undefined,
  };
}

export async function readLocalInventory(pluginManager) {
  if (!pluginManager || typeof pluginManager.listBundles !== 'function') {
    throw new Error('插件管理器不可用，无法读取本机插件');
  }
  const bundles = await pluginManager.listBundles();
  return normalizeBundles(bundles);
}

/** Persistable record of what this device last observed locally. */
export function baselineOf(plugins) {
  return plugins.map(({ name, version, spec, kind }) => ({ name, version, spec, kind }));
}

export function normalizeBaseline(value) {
  if (!Array.isArray(value)) return null;
  const result = [];
  const seen = new Set();
  for (const entry of value.slice(0, 5000)) {
    if (!entry || typeof entry !== 'object') continue;
    const { name, version, kind } = entry;
    if (!isValidPackageName(name) || !isValidVersion(version)) continue;
    if (!['registry', 'git', 'url'].includes(kind)) continue;
    if (!isSafeInstallSpec(entry.spec, { name, version, kind })) continue;
    if (seen.has(name)) continue;
    seen.add(name);
    result.push({ name, version, spec: entry.spec, kind });
  }
  return result.sort((a, b) => compareNames(a.name, b.name));
}

export { SELF_NAME };
