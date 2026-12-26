import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GitHubError,
  STATE_PATH,
  assertToken,
  createGitHubClient,
  normalizeRepo,
} from '../lib/github.js';
import { startFakeGitHub } from './helpers.mjs';

test('GitHub client authenticates, checks the repository and round-trips the state file', async (t) => {
  const github = await startFakeGitHub(t);
  github.addRepo('alice/data', { writers: ['test-token-alice'] });
  const client = createGitHubClient({ token: 'test-token-alice', fetchImpl: fetch, apiBase: github.apiBase });
  assert.equal((await client.getUser()).login, 'alice');
  const repo = await client.getRepo('https://github.com/alice/data.git');
  assert.equal(repo.fullName, 'alice/data');
  assert.equal(repo.private, true);
  assert.equal(repo.empty, true);
  assert.equal(repo.canPush, true);
  assert.equal(repo.defaultBranch, 'main');
  assert.equal(await client.readState('alice/data', STATE_PATH, 'main'), null);

  const first = await client.writeState('alice/data', STATE_PATH, '{"schema":1}\n', { branch: undefined });
  assert.equal(typeof first.sha, 'string');
  const read = await client.readState('alice/data', STATE_PATH, 'main');
  assert.equal(read.text, '{"schema":1}\n');
  assert.equal(read.sha, first.sha);

  const second = await client.writeState('alice/data', STATE_PATH, '{"schema":1,"revision":1}\n', {
    branch: 'main',
    sha: read.sha,
  });
  assert.notEqual(second.sha, first.sha);
  assert.match(github.readText('alice/data'), /revision/);
  assert.equal(github.requests.every((request) => request.token === 'test-token-alice'), true);
});

test('GitHub errors have stable actionable codes', async (t) => {
  const github = await startFakeGitHub(t);
  github.addRepo('alice/private-data', { writers: ['test-token-alice'] });
  github.addRepo('alice/someone-elses', { private: false, writers: ['test-token-bob'], readers: ['test-token-alice'] });
  const client = createGitHubClient({ token: 'test-token-alice', fetchImpl: fetch, apiBase: github.apiBase });
  await assert.rejects(
    createGitHubClient({ token: 'not-a-real-token', fetchImpl: fetch, apiBase: github.apiBase }).getUser(),
    (error) => error instanceof GitHubError && error.code === 'github-unauthorized' && error.status === 401,
  );
  await assert.rejects(client.getRepo('alice/missing'), (error) => error.code === 'github-not-found');
  assert.equal((await client.getRepo('alice/someone-elses')).private, false);
  assert.equal((await client.getRepo('alice/someone-elses')).canPush, false);
  assert.throws(() => assertToken('short'), /有效的 GitHub Token/);
  assert.throws(() => assertToken('bad token with spaces'), /有效的 GitHub Token/);
  assert.equal(assertToken('  test-token-alice  '), 'test-token-alice');
});

test('optimistic concurrency conflicts are reported separately from other write errors', async (t) => {
  const github = await startFakeGitHub(t);
  github.addRepo('alice/data', { writers: ['test-token-alice'] });
  github.seedFile('alice/data', STATE_PATH, '{"schema":1}\n');
  const client = createGitHubClient({ token: 'test-token-alice', fetchImpl: fetch, apiBase: github.apiBase });
  const file = await client.readState('alice/data', STATE_PATH, 'main');
  // Another writer advances the file before this client submits its stale SHA.
  github.seedFile('alice/data', STATE_PATH, '{"schema":1,"revision":1}\n');
  await assert.rejects(
    client.writeState('alice/data', STATE_PATH, '{"stale":true}\n', { sha: file.sha, branch: 'main' }),
    (error) => error instanceof GitHubError && error.code === 'github-conflict' && error.status === 409,
  );
  assert.equal(github.readText('alice/data'), '{"schema":1,"revision":1}\n');
});

test('invalid repository forms are rejected before any network call', () => {
  assert.equal(normalizeRepo('Alice_1/repo.name'), 'Alice_1/repo.name');
  assert.throws(() => normalizeRepo('onlyowner'), /owner\/repo/);
  assert.throws(() => normalizeRepo('owner/repo/extra'), /owner\/repo/);
  assert.throws(() => normalizeRepo(''), /owner\/repo/);
});
