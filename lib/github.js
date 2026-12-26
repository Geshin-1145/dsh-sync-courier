/**
 * Minimal GitHub REST client for one private-repository JSON document.
 * Uses the runtime's built-in fetch; no git binary or runtime dependency.
 */

export const DEFAULT_API_BASE = 'https://api.github.com';
export const STATE_PATH = 'dsh-sync-courier.json';
export const MAX_FILE_BYTES = 512 * 1024;
const MAX_RESPONSE_BYTES = 1024 * 1024;

export class GitHubError extends Error {
  constructor(code, message, { status = 0, detail } = {}) {
    super(message);
    this.name = 'GitHubError';
    this.code = code;
    this.status = status;
    if (detail !== undefined) this.detail = detail;
  }
}

/** Accept owner/name, a github.com URL, or an SSH remote. */
export function normalizeRepo(value) {
  let text = String(value ?? '').trim();
  if (text === '') throw new GitHubError('invalid-repo', '请填写 GitHub 仓库，格式为 owner/repo');
  let match = text.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/i);
  if (match) return checkedRepo(match[1], match[2]);
  match = text.match(/^git@github\.com:([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/i);
  if (match) return checkedRepo(match[1], match[2]);
  match = text.match(/^([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/);
  if (match) return checkedRepo(match[1], match[2]);
  throw new GitHubError('invalid-repo', '仓库地址格式不正确，请使用 owner/repo，例如 someone/dsh-sync-courier-data');
}

function checkedRepo(owner, name) {
  const valid = /^[A-Za-z0-9_.-]+$/;
  if (!valid.test(owner) || !valid.test(name) || owner === '.' || owner === '..' || name === '.' || name === '..') {
    throw new GitHubError('invalid-repo', '仓库地址格式不正确，请使用 owner/repo');
  }
  return `${owner}/${name}`;
}

export function assertToken(value) {
  const token = typeof value === 'string' ? value.trim() : '';
  if (token.length < 10 || token.length > 1024 || /[\u0000-\u0020\u007f]/.test(token)) {
    throw new GitHubError('invalid-token', '请填写有效的 GitHub Token（Fine-grained PAT 或经典 PAT）');
  }
  return token;
}

function splitRepo(repo) {
  const normalized = normalizeRepo(repo);
  const [owner, name] = normalized.split('/');
  return { owner, name, fullName: normalized };
}

function encodePath(path) {
  return String(path).split('/').map((part) => encodeURIComponent(part)).join('/');
}

async function readLimited(response, maxBytes) {
  const declared = Number(response.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) {
    try {
      await response.body?.cancel?.();
    } catch {
      /* ignore */
    }
    throw new GitHubError('response-too-large', 'GitHub 返回的内容超过大小限制');
  }
  if (!response.body) return Buffer.alloc(0);
  const chunks = [];
  let total = 0;
  try {
    for await (const chunk of response.body) {
      const buffer = Buffer.from(chunk);
      total += buffer.length;
      if (total > maxBytes) {
        try {
          await response.body.cancel?.();
        } catch {
          /* ignore */
        }
        throw new GitHubError('response-too-large', 'GitHub 返回的内容超过大小限制');
      }
      chunks.push(buffer);
    }
  } catch (error) {
    if (error instanceof GitHubError) throw error;
    throw new GitHubError('github-network', `读取 GitHub 响应失败：${networkDetail(error)}`);
  }
  return Buffer.concat(chunks);
}

function networkDetail(error) {
  const parts = [];
  if (error instanceof Error) {
    if (error.message) parts.push(error.message);
    const cause = error.cause;
    if (cause && typeof cause === 'object') {
      if (typeof cause.code === 'string') parts.push(cause.code);
      if (typeof cause.message === 'string' && cause.message !== error.message) parts.push(cause.message);
    }
  } else {
    parts.push(String(error));
  }
  return parts.join(' · ').slice(0, 240) || '网络错误';
}

function parseBody(buffer) {
  if (buffer.length === 0) return undefined;
  try {
    return JSON.parse(buffer.toString('utf8'));
  } catch {
    return undefined;
  }
}

function requestError(response, data) {
  const status = response.status;
  const raw = data && typeof data === 'object' && typeof data.message === 'string' ? data.message : '';
  const detail = raw.slice(0, 240);
  if (status === 401) {
    return new GitHubError('github-unauthorized', 'GitHub Token 无效或已过期，请重新连接。', { status, detail });
  }
  if (status === 403 || status === 429) {
    if (response.headers.get('x-ratelimit-remaining') === '0' || status === 429) {
      const reset = Number(response.headers.get('x-ratelimit-reset'));
      const when = Number.isFinite(reset) && reset > 0 ? new Date(reset * 1000).toLocaleTimeString() : '';
      return new GitHubError(
        'github-rate-limit',
        `GitHub API 请求次数已达上限${when ? `，约在 ${when} 重置` : '，请稍后再试'}。`,
        { status, detail },
      );
    }
    return new GitHubError(
      'github-forbidden',
      `GitHub 拒绝访问${detail ? `：${detail}` : ''}。请检查 Token 是否有该仓库的 Contents 读写权限。`,
      { status, detail },
    );
  }
  if (status === 404) {
    return new GitHubError(
      'github-not-found',
      '找不到仓库或没有访问权限。请确认仓库地址，并让 Token 对该仓库拥有 Contents 读写权限。',
      { status, detail },
    );
  }
  if (status === 409 || status === 422) {
    return new GitHubError('github-conflict', `写入 GitHub 时发生冲突：${detail || '文件已被其他设备更新'}`, { status, detail });
  }
  return new GitHubError('github-error', `GitHub 请求失败（HTTP ${status}）${detail ? `：${detail}` : ''}`, { status, detail });
}

/**
 * @param {{token:string, fetchImpl?:typeof fetch, apiBase?:string, timeoutMs?:number}} options
 */
export function createGitHubClient({ token, fetchImpl = globalThis.fetch, apiBase = DEFAULT_API_BASE, timeoutMs = 20_000 } = {}) {
  const authToken = assertToken(token);
  if (typeof fetchImpl !== 'function') throw new GitHubError('github-network', '当前运行环境不支持网络请求');
  const base = String(apiBase).replace(/\/+$/, '');

  async function call(method, path, { body, allowNotFound = false, maxBytes = MAX_RESPONSE_BYTES } = {}) {
    let response;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    timeout.unref?.();
    try {
      response = await fetchImpl(`${base}${path}`, {
        method,
        headers: {
          accept: 'application/vnd.github+json',
          authorization: `Bearer ${authToken}`,
          'x-github-api-version': '2022-11-28',
          'user-agent': 'dsh-sync-courier',
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (error) {
      const code = error?.name === 'AbortError' ? 'github-timeout' : 'github-network';
      const message = code === 'github-timeout'
        ? '连接 GitHub 超时，请检查网络或代理设置。'
        : `无法连接 GitHub：${networkDetail(error)}`;
      throw new GitHubError(code, message);
    } finally {
      clearTimeout(timeout);
    }

    let buffer;
    try {
      buffer = await readLimited(response, maxBytes);
    } catch (error) {
      if (response.ok) throw error;
      buffer = Buffer.alloc(0);
    }
    const data = parseBody(buffer);
    if (!response.ok) {
      if (allowNotFound && response.status === 404) return { notFound: true, data: undefined };
      throw requestError(response, data);
    }
    if (data === undefined) throw new GitHubError('github-response', 'GitHub 返回了无法解析的响应。', { status: response.status });
    return { notFound: false, data };
  }

  return {
    apiBase: base,

    async getUser() {
      const { data } = await call('GET', '/user');
      if (!data || typeof data.login !== 'string') throw new GitHubError('github-response', 'GitHub 未返回账号信息。');
      return { login: data.login, id: data.id };
    },

    async getRepo(repo) {
      const { owner, name, fullName } = splitRepo(repo);
      const { data } = await call('GET', `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`);
      if (!data || typeof data !== 'object') throw new GitHubError('github-response', 'GitHub 未返回仓库信息。');
      return {
        fullName: typeof data.full_name === 'string' ? data.full_name : fullName,
        name: typeof data.name === 'string' ? data.name : name,
        private: data.private === true,
        empty: Number(data.size) === 0,
        defaultBranch: typeof data.default_branch === 'string' && data.default_branch ? data.default_branch : 'main',
        canPush: data.permissions?.push !== false,
      };
    },

    async readState(repo, path, branch) {
      const { owner, name } = splitRepo(repo);
      const url = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/contents/${encodePath(path)}?ref=${encodeURIComponent(branch)}`;
      const { notFound, data } = await call('GET', url, { allowNotFound: true, maxBytes: MAX_RESPONSE_BYTES });
      if (notFound) return null;
      if (Array.isArray(data) || !data || data.type !== 'file') {
        throw new GitHubError('github-file-invalid', `仓库里的 ${path} 不是普通文件，无法作为同步文件。`);
      }
      if (Number(data.size) > MAX_FILE_BYTES) {
        throw new GitHubError('remote-too-large', `远端同步文件超过 ${Math.round(MAX_FILE_BYTES / 1024)} KiB 上限，已拒绝读取。`);
      }
      if (data.encoding !== 'base64' || typeof data.content !== 'string' || typeof data.sha !== 'string') {
        throw new GitHubError('github-file-invalid', 'GitHub 返回了无法识别的文件内容。');
      }
      const buffer = Buffer.from(data.content.replace(/\s+/g, ''), 'base64');
      if (buffer.length > MAX_FILE_BYTES) {
        throw new GitHubError('remote-too-large', `远端同步文件超过 ${Math.round(MAX_FILE_BYTES / 1024)} KiB 上限，已拒绝读取。`);
      }
      return { text: buffer.toString('utf8'), sha: data.sha };
    },

    async writeState(repo, path, text, { sha, branch, message = 'chore(sync): update plugin inventory' } = {}) {
      const { owner, name } = splitRepo(repo);
      const payload = {
        message,
        content: Buffer.from(text, 'utf8').toString('base64'),
        ...(branch ? { branch } : {}),
        ...(sha ? { sha } : {}),
      };
      const { data } = await call('PUT', `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/contents/${encodePath(path)}`, {
        body: payload,
      });
      const newSha = data?.content?.sha;
      return { sha: typeof newSha === 'string' ? newSha : undefined };
    },
  };
}
