/**
 * Sync engine: owns local settings, scheduled reconciliation, and calls into
 * GitHub and DSH's plugin manager. It is independent of Cordis so the whole
 * flow can be exercised by tests with an in-memory credential store and a
 * local fake GitHub API.
 */
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import {
  STATE_PATH,
  assertToken,
  createGitHubClient,
  normalizeRepo,
} from './github.js';
import {
  baselineOf,
  normalizeBaseline,
  readLocalInventory,
} from './inventory.js';
import {
  mergeLocalIntoRemote,
  parseRemote,
  planAgainstLocal,
  serializeRemote,
  desiredPlugins,
} from './remote.js';
import { compareNames, SELF_NAME } from './spec.js';

export const RECORD_KEY = 'dsh-sync-courier/settings';
export const VERSION = '0.1.3';
const HISTORY_LIMIT = 30;
const CONFLICT_ATTEMPTS = 4;
const BASELINE_VERSION = 1;

export class SyncError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = 'SyncError';
    this.code = code;
    this.status = status;
  }
}

function messageOf(error) {
  if (error instanceof Error) return error.message;
  try {
    return String(error);
  } catch {
    return '未知错误';
  }
}

function codeOf(error) {
  if (error && typeof error === 'object' && typeof error.code === 'string') return error.code;
  return 'sync-failed';
}

function cleanName(value, fallback, max = 50) {
  const cleaned = typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max) : '';
  return cleaned || fallback;
}

function defaultDeviceName() {
  try {
    return cleanName(os.hostname(), '我的电脑', 50);
  } catch {
    return '我的电脑';
  }
}

function defaultSettings() {
  return {
    v: 1,
    deviceId: randomUUID(),
    deviceName: defaultDeviceName(),
    repo: '',
    token: '',
    branch: '',
    account: '',
    autoSync: true,
    autoInstall: true,
    history: [],
    baseline: null,
    baselineVersion: BASELINE_VERSION,
    last: {},
  };
}

function sanitizeError(value) {
  if (!value || typeof value !== 'object') return undefined;
  if (typeof value.message !== 'string') return undefined;
  return {
    code: typeof value.code === 'string' ? value.code : 'sync-failed',
    message: value.message.slice(0, 600),
    at: typeof value.at === 'number' ? value.at : 0,
  };
}

function sanitizeLast(value) {
  if (!value || typeof value !== 'object') return {};
  const last = {};
  for (const key of ['checkAt', 'okAt', 'pushAt', 'pullAt', 'installed', 'failed', 'removed', 'removeFailed', 'remoteRevision']) {
    if (typeof value[key] === 'number' && Number.isFinite(value[key])) last[key] = value[key];
  }
  const error = sanitizeError(value.error);
  if (error) last.error = error;
  return last;
}

function sanitizeHistory(value) {
  if (!Array.isArray(value)) return [];
  const history = [];
  for (const entry of value.slice(-HISTORY_LIMIT)) {
    if (!entry || typeof entry !== 'object' || typeof entry.kind !== 'string') continue;
    const clean = {};
    for (const [key, item] of Object.entries(entry)) {
      if (typeof item === 'string') clean[key] = item.slice(0, 600);
      else if (typeof item === 'number' && Number.isFinite(item)) clean[key] = item;
      else if (typeof item === 'boolean') clean[key] = item;
    }
    if (typeof clean.at !== 'number') clean.at = 0;
    history.push(clean);
  }
  return history;
}

function isApplied(change) {
  const application = change?.application;
  return application !== 'failed' && application !== 'cancelled' && application !== 'overridden';
}

function changeFailure(change, fallback = '插件管理器未完成安装') {
  const error = change?.error;
  if (error) {
    if (typeof error === 'string') return error;
    const detail = error.diagnostic ? `：${error.diagnostic}` : '';
    return `${error.code ?? 'install-failed'}${detail}`;
  }
  if (change?.application === 'overridden') return '被更高优先级的配置覆盖';
  if (change?.application === 'cancelled') return '操作已取消';
  return fallback;
}

function taskMerge(previous, next) {
  if (!previous) return { ...next };
  return {
    manual: previous.manual === true || next.manual === true,
    install: previous.install === true || next.install === true,
    reason: next.manual ? next.reason : previous.reason,
  };
}

export class SyncEngine {
  /**
   * @param {{
   *   pluginManager: any,
   *   credentials: any,
   *   fetchImpl?: typeof fetch,
   *   config?: {startupDelayMs?:number, debounceMs?:number, pollMs?:number, apiBase?:string},
   *   logger?: {warn?:Function, info?:Function, error?:Function},
   *   clock?: () => number,
   *   deviceId?: string,
   *   hostname?: () => string,
   *   platform?: string,
   * }} options
   */
  constructor(options) {
    this.pluginManager = options.pluginManager;
    this.credentials = options.credentials;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
    this.config = options.config ?? {};
    this.logger = options.logger ?? console;
    this.clock = options.clock ?? (() => Date.now());
    this.apiBase = this.config.apiBase;
    this.startupDelayMs = this.config.startupDelayMs ?? 1000;
    this.debounceMs = this.config.debounceMs ?? 1500;
    this.pollMs = this.config.pollMs ?? 60_000;
    this.deviceIdOverride = options.deviceId;
    this.hostname = options.hostname ?? os.hostname;
    this.platform = options.platform ?? process.platform;
    this.state = {
      settings: undefined,
      initPromise: undefined,
      writeQueue: Promise.resolve(),
      currentRun: undefined,
      queued: undefined,
      timer: undefined,
      timerTask: undefined,
      pollTimer: undefined,
      progress: null,
      remoteCache: null,
      installing: 0,
      disposed: false,
    };
  }

  async ensureSettings() {
    if (this.state.settings) return this.state.settings;
    if (!this.state.initPromise) {
      this.state.initPromise = (async () => {
        const defaults = defaultSettings();
        if (this.deviceIdOverride) defaults.deviceId = this.deviceIdOverride;
        defaults.deviceName = cleanName(this.hostname(), defaults.deviceName, 50);
        let payload;
        try {
          const record = await this.credentials.readRecord(RECORD_KEY);
          payload = record?.kind === 'grant' ? record.payload : record;
        } catch (error) {
          this.logWarn('读取本地同步设置失败', error);
        }
        if (!payload || typeof payload !== 'object') payload = {};
        const settings = defaults;
        if (typeof payload.deviceId === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(payload.deviceId)) settings.deviceId = payload.deviceId;
        if (typeof payload.deviceName === 'string') settings.deviceName = cleanName(payload.deviceName, settings.deviceName);
        if (typeof payload.token === 'string') settings.token = payload.token;
        if (typeof payload.repo === 'string' && payload.repo !== '') {
          try {
            settings.repo = normalizeRepo(payload.repo);
          } catch {
            settings.repo = '';
          }
        }
        if (typeof payload.branch === 'string') settings.branch = payload.branch.slice(0, 200);
        if (typeof payload.account === 'string') settings.account = payload.account.slice(0, 100);
        settings.autoSync = payload.autoSync !== false;
        settings.autoInstall = payload.autoInstall !== false;
        settings.history = sanitizeHistory(payload.history);
        settings.baseline = normalizeBaseline(payload.baseline);
        settings.last = sanitizeLast(payload.last);
        if (!settings.repo || !settings.token) {
          // A disconnected record is equivalent to a fresh install. Drop any
          // stale test/device metadata so the setup form starts clean.
          const hadStoredData = Object.keys(payload).length > 0;
          const fresh = defaultSettings();
          if (this.deviceIdOverride) fresh.deviceId = this.deviceIdOverride;
          fresh.deviceName = cleanName(this.hostname(), fresh.deviceName, 50);
          this.state.settings = fresh;
          if (hadStoredData && typeof this.credentials.deleteRecord === 'function') {
            try {
              await this.credentials.deleteRecord(RECORD_KEY);
            } catch (error) {
              this.logWarn('清理已断开的本地同步记录失败', error);
            }
          }
          return fresh;
        }
        this.state.settings = settings;
        return settings;
      })();
    }
    return await this.state.initPromise;
  }

  logWarn(message, error) {
    try {
      const line = `[dsh-sync-courier] ${message}`;
      if (typeof this.logger?.warn === 'function') {
        this.logger.warn(error === undefined ? line : `${line}: ${messageOf(error)}`);
      }
    } catch {
      /* logging must never break sync */
    }
  }

  async persist() {
    const payload = JSON.parse(JSON.stringify(this.state.settings));
    const write = this.state.writeQueue.catch(() => {}).then(async () => {
      if (typeof this.credentials?.modifyRecord !== 'function') {
        throw new Error('当前 profile 没有可用的凭据存储，无法保存同步状态');
      }
      await this.credentials.modifyRecord(RECORD_KEY, async () => ({ kind: 'grant', payload }));
    });
    this.state.writeQueue = write;
    await write;
  }

  isConnected(settings = this.state.settings) {
    return Boolean(settings && settings.repo && settings.token);
  }

  addHistory(entry) {
    const settings = this.state.settings;
    if (!settings) return;
    const at = typeof entry.at === 'number' ? entry.at : this.clock();
    settings.history = [...(settings.history ?? []), { at, ...entry }].slice(-HISTORY_LIMIT);
  }

  recordError(error) {
    const settings = this.state.settings;
    if (!settings) return;
    const at = this.clock();
    const current = {
      code: codeOf(error),
      message: messageOf(error).slice(0, 600) || '同步失败',
      at,
    };
    const previous = settings.last?.error;
    settings.last = { ...(settings.last ?? {}), checkAt: at, error: current };
    const duplicate = previous && previous.message === current.message && at - previous.at < 5 * 60_000;
    if (!duplicate) {
      this.addHistory({ at, kind: 'error', ok: false, code: current.code, message: current.message });
    }
  }

  clientFor(token) {
    return createGitHubClient({
      token,
      fetchImpl: this.fetchImpl,
      ...(this.apiBase ? { apiBase: this.apiBase } : {}),
    });
  }

  async publicState() {
    const settings = await this.ensureSettings();
    let inventory = null;
    let localError;
    try {
      inventory = await readLocalInventory(this.pluginManager);
    } catch (error) {
      localError = messageOf(error);
    }
    const localPlugins = inventory?.plugins ?? [];
    const remote = this.state.remoteCache;
    const rawPlan = planAgainstLocal(remote, localPlugins, inventory?.allNames ?? []);
    // Only plugins that were already part of the synced baseline can be
    // candidates for remote-driven removal. A brand-new local installation is
    // waiting to be published, not waiting to be deleted.
    const syncedBefore = new Set((settings.baseline ?? []).map((entry) => entry.name));
    const pending = {
      ...rawPlan,
      remove: rawPlan.remove.filter((item) => syncedBefore.has(item.name)),
      removedElsewhere: rawPlan.removedElsewhere.filter((item) => syncedBefore.has(item.name)),
    };
    const skipped = { local: 0, official: 0, unsupported: 0 };
    for (const item of inventory?.skipped ?? []) {
      if (item.reason === 'local') skipped.local += 1;
      else if (item.reason === 'official' || item.reason === 'self' || item.reason === 'not-profile') skipped.official += 1;
      else skipped.unsupported += 1;
    }
    const devices = remote
      ? Object.entries(remote.devices ?? {})
          .map(([id, value]) => ({
            name: value.name,
            platform: value.platform,
            dsh: value.dsh,
            updatedAt: value.updatedAt,
            current: id === settings.deviceId,
          }))
          .sort((a, b) => Number(b.current) - Number(a.current) || String(b.updatedAt).localeCompare(String(a.updatedAt)))
      : [];
    const last = settings.last ?? {};
    return {
      ok: true,
      version: VERSION,
      self: SELF_NAME,
      connection: {
        connected: this.isConnected(settings),
        repo: settings.repo,
        branch: settings.branch,
        account: settings.account,
        autoSync: settings.autoSync === true,
        autoInstall: settings.autoInstall === true,
      },
      device: {
        name: settings.deviceName,
        platform: `${this.platform}-${process.arch}`,
        appVersion: process.versions.electron ? 'desktop' : 'node',
      },
      busy: Boolean(this.state.currentRun),
      progress: this.state.progress ? { ...this.state.progress } : null,
      last: { ...last, ...(last.error ? { error: { ...last.error } } : {}) },
      remote: {
        loaded: Boolean(remote),
        revision: remote?.revision ?? 0,
        updatedAt: remote?.updatedAt ?? '',
        pluginCount: desiredPlugins(remote).length,
        devices,
      },
      local: {
        plugins: localPlugins,
        skipped,
        skippedCount: (inventory?.skipped ?? []).length,
        error: localError,
      },
      pending,
      history: [...(settings.history ?? [])].reverse(),
    };
  }

  async start() {
    const settings = await this.ensureSettings();
    if (this.state.disposed) return;
    if (this.isConnected(settings) && settings.autoSync) {
      this.scheduleSync({
        manual: false,
        install: settings.autoInstall,
        reason: 'startup',
        delayMs: Math.max(0, this.startupDelayMs),
      });
    }
    if (this.pollMs > 0 && !this.state.pollTimer) {
      this.state.pollTimer = setInterval(() => {
        const current = this.state.settings;
        if (!current || this.state.disposed || this.state.currentRun) return;
        if (!this.isConnected(current) || !current.autoSync) return;
        this.scheduleSync({ manual: false, install: current.autoInstall, reason: 'poll', delayMs: 0 });
      }, this.pollMs);
      this.state.pollTimer.unref?.();
    }
  }

  clearScheduled() {
    if (this.state.timer !== undefined) {
      clearTimeout(this.state.timer);
      this.state.timer = undefined;
    }
    this.state.timerTask = undefined;
  }

  scheduleSync({ manual = false, install = false, reason = 'change', delayMs = 0 } = {}) {
    if (this.state.disposed) return;
    const settings = this.state.settings;
    if (!this.isConnected(settings)) return;
    const task = { manual: manual === true, install: install === true, reason };
    if (this.state.currentRun) {
      this.state.queued = taskMerge(this.state.queued, task);
      return;
    }
    if (delayMs > 0) {
      this.clearScheduled();
      this.state.timerTask = task;
      this.state.timer = setTimeout(() => {
        const pending = this.state.timerTask;
        this.state.timer = undefined;
        this.state.timerTask = undefined;
        if (pending && !this.state.disposed) this.startRun(pending);
      }, delayMs);
      this.state.timer.unref?.();
      return;
    }
    this.clearScheduled();
    this.startRun(task);
  }

  async drain() {
    // Test helper: flush scheduled and queued work now instead of waiting.
    for (let i = 0; i < 100; i += 1) {
      await this.state.writeQueue.catch(() => {});
      if (this.state.timer !== undefined && this.state.timerTask) {
        const task = this.state.timerTask;
        this.clearScheduled();
        this.startRun(task);
      }
      if (this.state.currentRun) {
        await this.state.currentRun.catch(() => {});
        continue;
      }
      if (this.state.queued) {
        const task = this.state.queued;
        this.state.queued = undefined;
        this.startRun(task);
        continue;
      }
      break;
    }
  }

  startRun(task) {
    if (this.state.disposed) return Promise.resolve({ ok: false, cancelled: true });
    if (this.state.currentRun) {
      this.state.queued = taskMerge(this.state.queued, task);
      return this.state.currentRun;
    }
    this.clearScheduled();
    this.state.progress = { phase: 'checking', name: '', current: 0, total: 0 };
    let run;
    run = (async () => {
      let result;
      try {
        result = await this.syncInner(task);
      } catch (error) {
        this.recordError(error);
        const known = error instanceof SyncError || (typeof error?.code === 'string' && error.code.startsWith('github-'));
        if (!known) this.logWarn('同步失败', error);
        result = { ok: false, error: { code: codeOf(error), message: messageOf(error) } };
      } finally {
        this.state.progress = null;
        try {
          await this.persist();
        } catch (error) {
          this.logWarn('保存同步状态失败', error);
        }
      }
      return result;
    })().finally(() => {
      if (this.state.currentRun === run) this.state.currentRun = undefined;
      if (!this.state.disposed && this.state.queued) {
        const next = this.state.queued;
        this.state.queued = undefined;
        this.startRun(next);
      }
    });
    this.state.currentRun = run;
    return run;
  }

  /** Run one reconciliation now and return its result (used by manual tests and tooling). */
  runSync({ manual = false, install = false, reason = 'manual' } = {}) {
    return this.startRun({ manual: manual === true, install: install === true, reason });
  }

  async reconnectAfterConflict(client, settings, branch, local, baseline, deviceMeta, latestFile) {
    const latestRemote = latestFile ? parseRemote(latestFile.text) : null;
    const merged = mergeLocalIntoRemote(latestRemote, latestFile ? baseline : null, local, {
      ...deviceMeta,
      now: this.clock(),
    });
    return { file: latestFile, remote: latestRemote, merged };
  }

  async syncInner(task) {
    const settings = this.state.settings;
    if (!this.isConnected(settings)) throw new SyncError('not-connected', '尚未连接同步仓库', 400);
    if (!this.pluginManager) throw new SyncError('no-plugin-manager', '插件管理器不可用', 503);
    const token = settings.token;
    const repoInput = settings.repo;
    const client = this.clientFor(token);
    const progress = (phase, name = '', current = 0, total = 0) => {
      this.state.progress = { phase, name, current, total };
    };
    progress('checking');
    const repo = await client.getRepo(repoInput);
    if (!repo.private) {
      throw new SyncError('repo-not-private', '同步仓库必须是私有仓库。请把仓库设为 Private，或换一个私有仓库。', 400);
    }
    if (!repo.canPush) {
      throw new SyncError('repo-no-write', '当前 Token 没有该仓库的写入权限。请给它 Contents 的 Read and write 权限。', 400);
    }
    const branch = repo.defaultBranch || settings.branch || 'main';
    if (settings.branch !== branch) settings.branch = branch;

    let file = await client.readState(repo.fullName, STATE_PATH, branch);
    let remote = file ? parseRemote(file.text) : null;
    if (remote) this.state.remoteCache = remote;

    let inventory = await readLocalInventory(this.pluginManager);
    let local = inventory.plugins;
    const deviceMeta = {
      deviceId: settings.deviceId,
      deviceName: settings.deviceName,
      platform: `${this.platform}-${process.arch}`,
      dsh: inventory.dsh ?? '',
    };
    let merged = mergeLocalIntoRemote(remote, file ? settings.baseline : null, local, {
      ...deviceMeta,
      now: this.clock(),
    });

    let pushed = false;
    for (let attempt = 1; attempt <= CONFLICT_ATTEMPTS; attempt += 1) {
      if (!merged.dirty) break;
      progress('pushing', '', attempt, CONFLICT_ATTEMPTS);
      try {
        const writeBranch = repo.empty && file === null ? undefined : branch;
        await client.writeState(repo.fullName, STATE_PATH, serializeRemote(merged.remote), {
          sha: file?.sha,
          branch: writeBranch,
          message: `chore(sync): update plugin inventory (${settings.deviceName})`,
        });
        pushed = true;
        break;
      } catch (error) {
        if (error?.code !== 'github-conflict' || attempt === CONFLICT_ATTEMPTS) throw error;
        // Someone else wrote between our read and write. Re-read, merge again,
        // and retry with the new file SHA.
        try {
          file = await client.readState(repo.fullName, STATE_PATH, branch);
          const rebased = await this.reconnectAfterConflict(client, settings, branch, local, settings.baseline, deviceMeta, file);
          merged = rebased.merged;
        } catch (readError) {
          throw readError;
        }
      }
    }
    if (merged.dirty && !pushed) throw new SyncError('conflict', '同步文件被其他设备连续修改，本次发布未成功，稍后会重试。', 409);

    this.state.remoteCache = merged.remote;
    const now = this.clock();
    settings.baseline = baselineOf(local);
    if (pushed) {
      settings.last = { ...(settings.last ?? {}), pushAt: now };
      const added = merged.changes.added.length;
      const updated = merged.changes.updated.length;
      const removed = merged.changes.removed.length;
      if (added + updated + removed > 0) {
        this.addHistory({ at: now, kind: 'push', ok: true, added, updated, removed });
      }
    }
    settings.last = {
      ...(settings.last ?? {}),
      pullAt: now,
      remoteRevision: merged.remote.revision,
    };
    // Names that were already synced before this run. Used below so a plugin
    // installed locally *during* a sync is never mistaken for a remote deletion.
    const previouslySynced = new Set((settings.baseline ?? []).map((entry) => entry.name));
    let plan = planAgainstLocal(merged.remote, local, inventory.allNames);
    const shouldInstall = task.manual === true || task.install === true || settings.autoInstall === true;
    let installed = 0;
    let failed = 0;
    let removed = 0;
    let removeFailed = 0;
    const failures = [];
    const removeFailures = [];
    const installedItems = [];
    const removedItems = [];

    if (shouldInstall && plan.install.length > 0) {
      for (let index = 0; index < plan.install.length; index += 1) {
        if (this.state.disposed) break;
        const item = plan.install[index];
        progress('installing', item.name, index + 1, plan.install.length);
        this.state.installing += 1;
        try {
          const change = await this.pluginManager.installBundle(item.spec, {
            enabled: item.enabled !== false,
            expected: { name: item.name, version: item.version },
          });
          if (isApplied(change)) {
            installed += 1;
            installedItems.push(`${item.name}@${item.version}`);
          }
          else {
            failed += 1;
            failures.push({ name: item.name, message: changeFailure(change) });
          }
        } catch (error) {
          failed += 1;
          failures.push({ name: item.name, message: messageOf(error) });
        } finally {
          this.state.installing -= 1;
        }
      }

      try {
        inventory = await readLocalInventory(this.pluginManager);
        local = inventory.plugins;
      } catch (error) {
        this.logWarn('安装后刷新本机清单失败', error);
      }
      settings.baseline = baselineOf(local);
    }
    if (shouldInstall) {
      // Re-read the local inventory right before deletion so a plugin installed
      // by the user during this run is not swept away as a remote deletion.
      try {
        inventory = await readLocalInventory(this.pluginManager);
        local = inventory.plugins;
      } catch (error) {
        this.logWarn('卸载前刷新本机清单失败', error);
      }
      const currentPlan = planAgainstLocal(merged.remote, local, inventory.allNames);
      const removable = currentPlan.remove.filter((item) => previouslySynced.has(item.name));
      for (let index = 0; index < removable.length; index += 1) {
        if (this.state.disposed) break;
        const item = removable[index];
        progress('removing', item.name, index + 1, removable.length);
        this.state.installing += 1;
        try {
          if (typeof this.pluginManager.removeBundle !== 'function') {
            throw new Error('当前插件管理器不支持卸载插件');
          }
          const change = await this.pluginManager.removeBundle(item.name);
          if (isApplied(change)) {
            removed += 1;
            removedItems.push(item.version ? `${item.name}@${item.version}` : item.name);
          }
          else {
            removeFailed += 1;
            removeFailures.push({ name: item.name, message: changeFailure(change, '卸载失败') });
          }
        } catch (error) {
          removeFailed += 1;
          removeFailures.push({ name: item.name, message: messageOf(error) });
        } finally {
          this.state.installing -= 1;
        }
      }
      if (removable.length > 0) {
        try {
          inventory = await readLocalInventory(this.pluginManager);
          local = inventory.plugins;
        } catch (error) {
          this.logWarn('卸载后刷新本机清单失败', error);
        }
        settings.baseline = baselineOf(local);
      }
    }

    const at = this.clock();
    if (installed + failed > 0) {
      const installDetail = [
        ...(installedItems.length > 0 ? [installedItems.join('、')] : []),
        ...failures.slice(0, 3).map((item) => `${item.name}: ${item.message}`),
      ].join('；').slice(0, 500);
      this.addHistory({
        at,
        kind: 'install',
        ok: failed === 0,
        installed,
        failed,
        ...(installDetail ? { detail: installDetail } : {}),
      });
    }
    if (removed + removeFailed > 0) {
      const removeDetail = [
        ...(removedItems.length > 0 ? [removedItems.join('、')] : []),
        ...removeFailures.slice(0, 3).map((item) => `${item.name}: ${item.message}`),
      ].join('；').slice(0, 500);
      this.addHistory({
        at,
        kind: 'remove',
        ok: removeFailed === 0,
        removed,
        failed: removeFailed,
        ...(removeDetail ? { detail: removeDetail } : {}),
      });
    }
    settings.last = {
      ...(settings.last ?? {}),
      checkAt: at,
      installed,
      failed,
      removed,
      removeFailed,
    };
    const applyFailed = failed + removeFailed;
    if (applyFailed > 0) {
      const first = failures[0] ?? removeFailures[0];
      const message = `有 ${applyFailed} 项同步变更没有成功${first ? `：${first.name}（${first.message}）` : ''}`;
      settings.last.error = { code: 'apply-failed', message, at };
    } else {
      delete settings.last.error;
      settings.last.okAt = at;
    }
    plan = planAgainstLocal(merged.remote, local, inventory.allNames);
    this.state.remoteCache = merged.remote;
    return {
      ok: applyFailed === 0,
      installed,
      failed,
      removed,
      removeFailed,
      failures: [...failures, ...removeFailures],
      pushed,
      plan,
    };
  }

  async connect(input = {}) {
    await this.ensureSettings();
    if (this.state.disposed) throw new SyncError('disposed', '插件同步已停止', 503);
    if (this.state.currentRun) throw new SyncError('busy', '正在同步，请稍候再修改连接', 409);
    const repo = normalizeRepo(input.repo);
    const token = assertToken(input.token);
    const autoInstall = input.autoInstall !== false;
    if (autoInstall && input.acceptAutoRemove !== true) {
      throw new SyncError(
        'consent-required',
        '开启自动应用后，其它电脑的删除操作会卸载本机插件。请先确认只连接你自己的私有仓库。',
        400,
      );
    }
    if (input.deviceName !== undefined && (typeof input.deviceName !== 'string' || input.deviceName.trim() === '')) {
      throw new SyncError('invalid-device-name', '设备名称不能为空', 400);
    }
    const client = this.clientFor(token);
    const user = await client.getUser();
    const info = await client.getRepo(repo);
    if (!info.private) {
      throw new SyncError('repo-not-private', '同步仓库必须是私有仓库。请把仓库设为 Private，或换一个私有仓库。', 400);
    }
    if (!info.canPush) {
      throw new SyncError('repo-no-write', '当前 Token 没有该仓库的写入权限。请给它 Contents 的 Read and write 权限。', 400);
    }
    const settings = this.state.settings;
    settings.repo = repo;
    settings.token = token;
    settings.branch = info.defaultBranch;
    settings.account = user.login;
    settings.autoSync = input.autoSync !== false;
    settings.autoInstall = autoInstall;
    if (typeof input.deviceName === 'string') settings.deviceName = cleanName(input.deviceName, settings.deviceName, 50);
    settings.baseline = null;
    settings.last = {};
    this.state.remoteCache = null;
    this.state.queued = undefined;
    this.clearScheduled();
    this.addHistory({ kind: 'connect', ok: true, repo, account: user.login });
    await this.persist();
    this.scheduleSync({ manual: false, install: settings.autoInstall, reason: 'connect', delayMs: 0 });
    return await this.publicState();
  }

  async updateSettings(input = {}) {
    const settings = await this.ensureSettings();
    if (input.autoSync !== undefined) {
      if (typeof input.autoSync !== 'boolean') throw new SyncError('invalid-setting', 'autoSync 必须是布尔值', 400);
      settings.autoSync = input.autoSync;
    }
    if (input.autoInstall !== undefined) {
      if (typeof input.autoInstall !== 'boolean') throw new SyncError('invalid-setting', 'autoInstall 必须是布尔值', 400);
      settings.autoInstall = input.autoInstall;
    }
    if (input.deviceName !== undefined) {
      if (typeof input.deviceName !== 'string' || input.deviceName.trim() === '') {
        throw new SyncError('invalid-device-name', '设备名称不能为空', 400);
      }
      settings.deviceName = cleanName(input.deviceName, settings.deviceName, 50);
    }
    if (!settings.autoSync) {
      this.clearScheduled();
      this.state.queued = undefined;
    }
    await this.persist();
    if (this.isConnected(settings) && settings.autoSync) {
      this.scheduleSync({ manual: false, install: settings.autoInstall, reason: 'settings', delayMs: 0 });
    }
    return await this.publicState();
  }

  async syncNow() {
    const settings = await this.ensureSettings();
    if (!this.isConnected(settings)) throw new SyncError('not-connected', '请先连接同步仓库', 400);
    this.scheduleSync({ manual: true, install: true, reason: 'manual', delayMs: 0 });
    return await this.publicState();
  }

  async disconnect() {
    const settings = await this.ensureSettings();
    if (this.state.currentRun) throw new SyncError('busy', '正在同步，请稍候再断开连接', 409);
    this.clearScheduled();
    this.state.queued = undefined;
    this.state.remoteCache = null;
    let deleted = false;
    if (typeof this.credentials.deleteRecord === 'function') {
      try {
        await this.credentials.deleteRecord(RECORD_KEY);
        deleted = true;
      } catch (error) {
        this.logWarn('删除本地同步记录失败，改为写入空配置', error);
      }
    }
    if (!deleted) {
      settings.repo = '';
      settings.token = '';
      settings.branch = '';
      settings.account = '';
      settings.baseline = null;
      settings.history = [];
      settings.last = {};
      await this.persist();
    }
    this.state.settings = undefined;
    this.state.initPromise = undefined;
    return await this.publicState();
  }

  async clearHistory() {
    const settings = await this.ensureSettings();
    settings.history = [];
    await this.persist();
    return await this.publicState();
  }

  notifyLocalChange() {
    const settings = this.state.settings;
    if (!settings || this.state.disposed || !this.isConnected(settings) || !settings.autoSync) return;
    if (this.state.installing > 0) return;
    this.scheduleSync({ manual: false, install: settings.autoInstall, reason: 'change', delayMs: Math.max(0, this.debounceMs) });
  }

  async dispose() {
    this.state.disposed = true;
    this.clearScheduled();
    this.state.queued = undefined;
    if (this.state.pollTimer !== undefined) {
      clearInterval(this.state.pollTimer);
      this.state.pollTimer = undefined;
    }
    await this.state.writeQueue.catch(() => {});
  }
}

export { compareNames };
