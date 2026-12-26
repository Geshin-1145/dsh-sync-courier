/**
 * dsh-sync-courier — Host half.
 *
 * Keeps third-party DSH plugins in step across computers. The shared state is
 * one JSON document in a private GitHub repository; a device publishes changes
 * to its local plugin set and installs plugins that other devices added.
 *
 * Routes (loopback owner only):
 *   GET  /dsh-sync-courier/api/state
 *   POST /dsh-sync-courier/api/action
 */
import { SyncEngine, SyncError, VERSION } from './lib/engine.js';

export { VERSION };
export const inject = ['webServer', 'credentials', 'pluginManager'];

const API_PREFIX = '/dsh-sync-courier/api';
const STATE_ROUTE = `${API_PREFIX}/state`;
const ACTION_ROUTE = `${API_PREFIX}/action`;
const MAX_BODY_BYTES = 64 * 1024;

function messageOf(error) {
  if (error instanceof Error) return error.message;
  try {
    return String(error);
  } catch {
    return '未知错误';
  }
}

function failure(error) {
  const code = typeof error?.code === 'string' ? error.code : 'action-failed';
  return { ok: false, error: { code, message: messageOf(error) } };
}

function statusOf(error) {
  if (Number.isInteger(error?.status) && error.status >= 400 && error.status <= 599) return error.status;
  if (typeof error?.code === 'string' && error.code.startsWith('github-')) {
    if (['github-unauthorized', 'github-not-found', 'github-forbidden', 'invalid-repo', 'invalid-token'].includes(error.code)) return 400;
    return 502;
  }
  return error instanceof SyncError ? error.status : 500;
}

function sendJson(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      if (error) reject(error);
      else resolve(value);
    };
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        finish(new SyncError('body-too-large', '请求内容过大', 413));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      if (text.trim() === '') {
        finish(undefined, {});
        return;
      }
      try {
        const value = JSON.parse(text);
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
          finish(new SyncError('bad-json', '请求内容必须是 JSON 对象', 400));
        } else finish(undefined, value);
      } catch {
        finish(new SyncError('bad-json', '请求内容不是有效的 JSON', 400));
      }
    });
    req.on('error', (error) => finish(error));
  });
}

export function apply(ctx, config = {}) {
  if (config?.enabled === false) return;
  const engineConfig = {};
  for (const key of ['startupDelayMs', 'debounceMs', 'pollMs']) {
    if (typeof config?.[key] === 'number' && Number.isFinite(config[key])) engineConfig[key] = config[key];
  }
  // Undocumented escape hatch for local test servers; the shipped default is GitHub.
  if (typeof config?.apiBase === 'string' && config.apiBase !== '') engineConfig.apiBase = config.apiBase;

  const engine = new SyncEngine({
    pluginManager: ctx.pluginManager ?? ctx.get?.('pluginManager'),
    credentials: ctx.credentials ?? ctx.get?.('credentials'),
    config: engineConfig,
    logger: ctx.logger ?? console,
  });

  function logWarn(message, error) {
    try {
      if (typeof ctx.logger?.warn === 'function') {
        ctx.logger.warn(`[dsh-sync-courier] ${message}${error === undefined ? '' : `: ${messageOf(error)}`}`);
      }
    } catch {
      /* ignore */
    }
  }

  function ownerOnly(peer, res) {
    if (peer?.principal?.kind === 'owner') return true;
    sendJson(res, peer == null ? 401 : 403, { ok: false, error: { code: 'forbidden', message: '仅限本机所有者访问' } });
    return false;
  }

  async function handleState(req, res, peer) {
    if (!ownerOnly(peer, res)) return;
    if (req.method !== 'GET') {
      sendJson(res, 405, { ok: false, error: { code: 'method-not-allowed', message: '仅支持 GET' } });
      return;
    }
    try {
      sendJson(res, 200, await engine.publicState());
    } catch (error) {
      logWarn('读取同步状态失败', error);
      sendJson(res, statusOf(error), failure(error));
    }
  }

  async function runAction(action, payload) {
    switch (action) {
      case 'connect':
        return { state: await engine.connect(payload) };
      case 'disconnect':
        return { state: await engine.disconnect() };
      case 'settings':
        return { state: await engine.updateSettings(payload) };
      case 'sync-now':
        return { state: await engine.syncNow() };
      case 'clear-history':
        return { state: await engine.clearHistory() };
      case 'refresh':
        return { state: await engine.publicState() };
      default:
        throw new SyncError('unknown-action', `未知操作：${String(action)}`, 400);
    }
  }

  async function handleAction(req, res, peer) {
    if (!ownerOnly(peer, res)) return;
    if (req.method !== 'POST') {
      sendJson(res, 405, { ok: false, error: { code: 'method-not-allowed', message: '仅支持 POST' } });
      return;
    }
    let body;
    try {
      body = await readJsonBody(req);
    } catch (error) {
      sendJson(res, statusOf(error) === 500 ? 400 : statusOf(error), failure(error));
      return;
    }
    const action = typeof body.action === 'string' ? body.action : '';
    try {
      const result = await runAction(action, body);
      sendJson(res, 200, { ok: true, action, ...result });
    } catch (error) {
      if (!(error instanceof SyncError)) logWarn(`操作 ${action} 失败`, error);
      sendJson(res, statusOf(error), failure(error));
    }
  }

  ctx.effect(() => {
    const offState = ctx.webServer.register({ kind: 'exact', path: STATE_ROUTE, auth: 'required', handler: handleState });
    const offAction = ctx.webServer.register({ kind: 'exact', path: ACTION_ROUTE, auth: 'required', handler: handleAction });
    let offChanged;
    if (typeof ctx.on === 'function') {
      offChanged = ctx.on('plugin-manager/changed', () => {
        try {
          engine.notifyLocalChange();
        } catch (error) {
          logWarn('处理插件变更通知失败', error);
        }
      });
    }
    void engine.start().catch((error) => logWarn('启动自动同步失败', error));
    return () => {
      if (typeof offState === 'function') offState();
      if (typeof offAction === 'function') offAction();
      if (typeof offChanged === 'function') offChanged();
      else offChanged?.dispose?.();
      void engine.dispose();
    };
  });
}
