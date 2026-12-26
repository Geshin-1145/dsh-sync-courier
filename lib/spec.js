/**
 * Small, dependency-free validators for package identities and install specs.
 *
 * The remote inventory is data, not a command. Only registry pins and remote
 * Git/tarball specs that DSH itself records for profile dependencies survive
 * these checks; local paths and plain HTTP are never installable via sync.
 */

export const SELF_NAME = 'dsh-sync-courier';
export const SCHEMA_VERSION = 1;
export const MAX_PLUGINS = 1000;
export const MAX_SPEC_LENGTH = 2048;

const PACKAGE_NAME = /^(?:@[A-Za-z0-9][A-Za-z0-9._-]*\/)?[A-Za-z0-9][A-Za-z0-9._-]*$/;
const PACKAGE_VERSION = /^[0-9A-Za-z][0-9A-Za-z.+-]*$/;

export function isValidPackageName(value) {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= 214 &&
    PACKAGE_NAME.test(value) &&
    !value.includes('..')
  );
}

export function isValidVersion(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 128 && PACKAGE_VERSION.test(value);
}

export function isSelfPackage(name) {
  return name === SELF_NAME;
}

export function isLocalSpec(value) {
  if (typeof value !== 'string') return false;
  const spec = value.trim();
  if (spec === '') return false;
  const lower = spec.toLowerCase();
  if (
    lower.startsWith('link:') ||
    lower.startsWith('file:') ||
    lower.startsWith('workspace:') ||
    lower.startsWith('portal:') ||
    lower.startsWith('patch:')
  ) {
    return true;
  }
  if (
    spec.startsWith('/') ||
    spec.startsWith('\\') ||
    spec.startsWith('./') ||
    spec.startsWith('../') ||
    spec.startsWith('.\\') ||
    spec.startsWith('..\\') ||
    spec.startsWith('~') ||
    /^[A-Za-z]:[\\/]/.test(spec)
  ) {
    return true;
  }
  return false;
}

/**
 * Classify a `bundle.source` value reported by DSH's plugin manager.
 * Returns null when the source cannot safely be used as an install spec.
 */
export function classifySource(value) {
  if (typeof value !== 'string') return null;
  const source = value.trim();
  if (source === '' || source.length > MAX_SPEC_LENGTH || /[\u0000-\u001f\u007f]/.test(source)) return null;
  if (isLocalSpec(source)) return { kind: 'local' };
  if (/\s/.test(source)) return null;

  const lower = source.toLowerCase();
  if (lower.startsWith('http://') || lower.startsWith('git+http://')) return { kind: 'unsafe' };

  const isGit =
    /^(?:github|gitlab|bitbucket):[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+/i.test(source) ||
    /^git\+https:\/\//i.test(source) ||
    /^git\+ssh:\/\//i.test(source) ||
    /^ssh:\/\//i.test(source) ||
    /^git@[A-Za-z0-9.-]+:[^\s]+/.test(source);
  if (isGit) return { kind: 'git' };

  const isHttps = /^https:\/\//i.test(source);
  if (isHttps) {
    // DSH records plain HTTPS dependencies for tarballs and Git URLs alike.
    return { kind: /\.(?:tgz|tar\.gz)(?:[?#].*)?$/i.test(source) ? 'url' : 'git' };
  }

  // Registry specs, including aliases, are never replayed verbatim: the caller
  // pins them to the installed package name and exact version instead.
  return { kind: 'registry' };
}

export function registryPin(name, version) {
  return `${name}@${version}`;
}

/** Validate a spec that is about to be sent to pluginManager.installBundle. */
export function isSafeInstallSpec(spec, { name, version, kind }) {
  if (typeof spec !== 'string' || spec.length === 0 || spec.length > MAX_SPEC_LENGTH) return false;
  if (/[\u0000-\u001f\u007f]/.test(spec)) return false;
  if (!isValidPackageName(name) || !isValidVersion(version)) return false;
  if (kind === 'registry') return spec === registryPin(name, version);
  if (kind !== 'git' && kind !== 'url') return false;
  const classified = classifySource(spec);
  return classified !== null && classified.kind === kind;
}

export function compareNames(a, b) {
  return String(a).localeCompare(String(b), 'en');
}
