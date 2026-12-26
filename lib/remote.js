/**
 * Shared inventory document and its pure merge/diff rules.
 *
 * Schema 1 is a single private-repository JSON file:
 *
 *   { schema: 1, revision, updatedAt, entries: [...], devices: {...} }
 *
 * Every device publishes only observed local changes. `seq` is allocated from
 * the remote revision, so clock skew between computers cannot reorder events.
 * Removed entries are tombstones. Other devices uninstall the matching local
 * plugin, and a stale inventory cannot resurrect it. A later explicit local
 * installation publishes a newer `present` event and brings it back.
 */
import {
  MAX_PLUGINS,
  SCHEMA_VERSION,
  compareNames,
  isSafeInstallSpec,
  isValidPackageName,
  isValidVersion,
} from './spec.js';

export class RemoteFormatError extends Error {
  constructor(detail) {
    super(`远端同步文件格式无效：${detail}`);
    this.name = 'RemoteFormatError';
    this.code = 'remote-invalid';
  }
}

export function createEmptyRemote(now = Date.now()) {
  return {
    schema: SCHEMA_VERSION,
    revision: 0,
    updatedAt: new Date(now).toISOString(),
    entries: [],
    devices: {},
  };
}

function validateEntry(entry, revision) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new RemoteFormatError('条目不是对象');
  if (!isValidPackageName(entry.name)) throw new RemoteFormatError('插件名称无效');
  if (!Number.isSafeInteger(entry.seq) || entry.seq < 1 || entry.seq > revision) {
    throw new RemoteFormatError(`插件 ${entry.name} 的序号无效`);
  }
  if (entry.state === 'removed') return { name: entry.name, state: 'removed', seq: entry.seq };
  if (entry.state !== 'present') throw new RemoteFormatError(`插件 ${entry.name} 的状态无效`);
  if (!isValidVersion(entry.version)) throw new RemoteFormatError(`插件 ${entry.name} 的版本无效`);
  if (!['registry', 'git', 'url'].includes(entry.kind)) throw new RemoteFormatError(`插件 ${entry.name} 的来源类型无效`);
  if (!isSafeInstallSpec(entry.spec, { name: entry.name, version: entry.version, kind: entry.kind })) {
    throw new RemoteFormatError(`插件 ${entry.name} 的安装来源不安全或格式无效`);
  }
  return {
    name: entry.name,
    state: 'present',
    version: entry.version,
    spec: entry.spec,
    kind: entry.kind,
    enabled: entry.enabled !== false,
    seq: entry.seq,
  };
}

/** Parse and validate the remote file before trusting any of its contents. */
export function parseRemote(text) {
  if (typeof text !== 'string' || text.length === 0) throw new RemoteFormatError('文件为空');
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new RemoteFormatError('不是有效的 JSON');
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new RemoteFormatError('根节点不是对象');
  if (raw.schema !== SCHEMA_VERSION) throw new RemoteFormatError(`不支持的 schema：${String(raw.schema)}`);
  if (!Number.isSafeInteger(raw.revision) || raw.revision < 0) throw new RemoteFormatError('revision 无效');
  if (!Array.isArray(raw.entries) || raw.entries.length > MAX_PLUGINS) throw new RemoteFormatError('entries 无效或过多');
  const seen = new Set();
  const entries = [];
  for (const item of raw.entries) {
    const entry = validateEntry(item, raw.revision);
    if (seen.has(entry.name)) throw new RemoteFormatError(`重复的插件 ${entry.name}`);
    seen.add(entry.name);
    entries.push(entry);
  }
  entries.sort((a, b) => compareNames(a.name, b.name));
  const rawDevices = raw.devices && typeof raw.devices === 'object' && !Array.isArray(raw.devices) ? raw.devices : {};
  const devices = {};
  for (const [id, value] of Object.entries(rawDevices).slice(0, 100)) {
    if (!/^[A-Za-z0-9-]{8,64}$/.test(id) || !value || typeof value !== 'object') continue;
    devices[id] = {
      name: typeof value.name === 'string' ? value.name.slice(0, 80) : 'DSH',
      platform: typeof value.platform === 'string' ? value.platform.slice(0, 40) : '',
      dsh: typeof value.dsh === 'string' ? value.dsh.slice(0, 40) : '',
      updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt.slice(0, 40) : '',
    };
  }
  return {
    schema: SCHEMA_VERSION,
    revision: raw.revision,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt.slice(0, 40) : new Date(0).toISOString(),
    entries,
    devices,
  };
}

export function serializeRemote(remote) {
  return `${JSON.stringify(remote, null, 2)}\n`;
}

function sameLocal(a, b) {
  return a.version === b.version && a.spec === b.spec && a.kind === b.kind;
}

function sameDevice(a, b) {
  return Boolean(a) && a.name === b.name && a.platform === b.platform && a.dsh === b.dsh;
}

/**
 * Merge observed local changes into the shared document.
 *
 * `baseline` is null on the first connection: local items are offered as
 * present, but absence from this device is NOT treated as a removal. Once a
 * baseline exists, only differences between it and `local` are published.
 *
 * @param {object|null} remoteInput
 * @param {Array<{name:string,version:string,spec:string,kind:string}>|null} baseline
 * @param {Array<{name:string,version:string,spec:string,kind:string,enabled?:boolean}>} local
 * @param {{deviceId:string,deviceName:string,platform?:string,dsh?:string,now?:number}} meta
 */
export function mergeLocalIntoRemote(remoteInput, baseline, local, meta) {
  const remote = remoteInput ? structuredClone(remoteInput) : createEmptyRemote(meta.now);
  const entries = new Map(remote.entries.map((entry) => [entry.name, entry]));
  const base = new Map((baseline ?? []).map((entry) => [entry.name, entry]));
  const current = new Map(local.map((entry) => [entry.name, entry]));
  const changes = { added: [], updated: [], removed: [] };
  const now = typeof meta.now === 'number' ? meta.now : Date.now();
  const at = new Date(now).toISOString();
  let dirty = false;
  let pluginChanged = false;

  function present(entry, changeKind) {
    const seq = ++remote.revision;
    entries.set(entry.name, {
      name: entry.name,
      state: 'present',
      version: entry.version,
      spec: entry.spec,
      kind: entry.kind,
      enabled: entry.enabled !== false,
      seq,
    });
    if (changeKind) changes[changeKind].push(entry.name);
    dirty = true;
    pluginChanged = true;
  }

  if (baseline === null || baseline === undefined) {
    for (const entry of local) {
      const existing = entries.get(entry.name);
      if (!existing) present(entry, 'added');
      // A tombstone is an explicit deletion by another computer. Even a
      // first-time device respects it and removes its stale local copy.
      // An already-present remote entry with a different version is also left
      // alone on first connection. The device's actual version is shown as a
      // version difference; neither computer is downgraded behind the user's
      // back. Later, an explicit local install/update is published normally.
    }
  } else {
    for (const entry of local) {
      const previous = base.get(entry.name);
      if (!previous) present(entry, 'added');
      else if (!sameLocal(previous, entry)) present(entry, 'updated');
      // An unchanged local plugin is not re-published, even if another device
      // removed it remotely. This is what keeps a tombstone from bouncing.
    }
    for (const entry of base.values()) {
      if (current.has(entry.name)) continue;
      const seq = ++remote.revision;
      entries.set(entry.name, { name: entry.name, state: 'removed', seq });
      changes.removed.push(entry.name);
      dirty = true;
      pluginChanged = true;
    }
  }

  const device = {
    name: meta.deviceName || 'DSH',
    platform: meta.platform || '',
    dsh: meta.dsh || '',
    updatedAt: at,
  };
  const previousDevice = remote.devices[meta.deviceId];
  if (!sameDevice(previousDevice, device)) {
    if (!pluginChanged) remote.revision += 1;
    remote.devices[meta.deviceId] = device;
    dirty = true;
  }
  if (dirty) remote.updatedAt = at;
  remote.entries = [...entries.values()].sort((a, b) => compareNames(a.name, b.name));
  return { remote, dirty, changes };
}

/** The set of plugins every participating device should have. */
export function desiredPlugins(remote) {
  if (!remote) return [];
  return remote.entries
    .filter((entry) => entry.state === 'present')
    .sort((a, b) => compareNames(a.name, b.name));
}

/**
 * Compare the shared desired set with what this device currently has.
 * Existing bundles are never overwritten; a different version is only noted.
 *
 * @param {object|null} remote
 * @param {Array<{name:string,version:string,spec?:string,kind?:string}>} local
 * @param {Iterable<string>} [installedNames] every profile bundle name, including skipped local ones
 */
export function planAgainstLocal(remote, local, installedNames = []) {
  const present = new Map(local.map((entry) => [entry.name, entry]));
  const installed = new Set([...installedNames, ...local.map((entry) => entry.name)]);
  const install = [];
  const updates = [];
  const removedElsewhere = [];
  const remove = [];
  const desiredNames = new Set();
  if (remote) {
    for (const entry of remote.entries) {
      if (entry.state === 'removed') {
        if (installed.has(entry.name)) {
          if (present.has(entry.name)) {
            removedElsewhere.push({ name: entry.name });
            const mine = present.get(entry.name);
            remove.push({ name: entry.name, version: mine.version, spec: mine.spec, kind: mine.kind });
          }
        }
        continue;
      }
      desiredNames.add(entry.name);
      const mine = present.get(entry.name);
      if (!installed.has(entry.name)) {
        install.push({
          name: entry.name,
          version: entry.version,
          spec: entry.spec,
          kind: entry.kind,
          enabled: entry.enabled !== false,
        });
      } else if (mine && mine.version !== entry.version) {
        updates.push({ name: entry.name, localVersion: mine.version, remoteVersion: entry.version });
      }
    }
    // With a shared document loaded, any other syncable local bundle is also
    // outside the desired set (for example if the remote document was reset).
    for (const entry of local) {
      if (!desiredNames.has(entry.name)) {
        if (!remove.some((item) => item.name === entry.name)) {
          remove.push({ name: entry.name, version: entry.version, spec: entry.spec, kind: entry.kind });
        }
      }
    }
  }
  return {
    install: install.sort((a, b) => compareNames(a.name, b.name)),
    updates: updates.sort((a, b) => compareNames(a.name, b.name)),
    removedElsewhere: removedElsewhere.sort((a, b) => compareNames(a.name, b.name)),
    remove: remove.sort((a, b) => compareNames(a.name, b.name)),
  };
}
