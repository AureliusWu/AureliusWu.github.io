import assert from 'node:assert/strict';
import test from 'node:test';
import { GitHubRateLimitError } from './github-api.mjs';
import { createPortfolioSource } from './portfolio-source.mjs';

const actions = {
  GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY: 'AureliusWu/AureliusWu.github.io', GH_TOKEN: 'test-token',
};
const repo = name => ({ name, private: false, visibility: 'public', owner: { login: 'AureliusWu' } });
const fullPage = Array.from({ length: 100 }, (_, i) => repo(`public-${i}`));

function scenario(env, ...responses) {
  const calls = [];
  const waits = [];
  const client = createPortfolioSource(env, {
    fetchResponse: async (url, { headers, redirect }) => {
      calls.push({ url, authorization: headers.Authorization, redirect });
      return responses.shift() ?? new Response(null, { status: 403 });
    },
    wait: async ms => { waits.push(ms); },
  });
  return { ...client, calls, waits };
}

test('the workflow authenticates from the first public page and still filters ownership and visibility', async () => {
  const { publicOwnedRepositories, calls } = scenario(actions, Response.json(fullPage), Response.json([
    repo('also-public'), { ...repo('hidden'), private: true }, { ...repo('internal'), visibility: 'internal' },
    { ...repo('foreign'), owner: { login: 'other' } }, { ...repo('unknown'), private: undefined },
  ]));
  const names = await publicOwnedRepositories();
  assert.deepEqual(names, ['also-public', ...fullPage.map(row => row.name).sort()]);
  assert.deepEqual(calls, [1, 2].map(page => ({
    url: `https://api.github.com/users/AureliusWu/repos?type=owner&sort=full_name&direction=asc&per_page=100&page=${page}`,
    authorization: 'Bearer test-token', redirect: 'error',
  })));
});

test('local credentials and actions in a different repository do not authenticate the directory', async () => {
  for (const env of [
    {}, { GH_TOKEN: 'local' }, { GITHUB_TOKEN: 'local' }, { ...actions, GITHUB_REPOSITORY: 'other/site' },
    { ...actions, GITHUB_ACTIONS: 'false' }, { ...actions, GH_TOKEN: '', GITHUB_TOKEN: 'local' },
  ]) {
    const { publicOwnedRepositories, calls } = scenario(env, Response.json([repo('public')]));
    assert.deepEqual(await publicOwnedRepositories(), ['public']);
    assert.deepEqual(calls.map(call => call.authorization), [undefined]);
  }
});

test('an optional missing release needs one request, and denial never switches identity in the workflow', async () => {
  for (const status of [404, 401, 403]) {
    const { request, calls } = scenario(actions, new Response(null, { status }));
    const lookup = request('/repos/AureliusWu/Example/releases/latest', { allowMissing: true });
    if (status === 404) assert.equal(await lookup, null);
    else await assert.rejects(lookup, new RegExp(`HTTP ${status}$`));
    assert.deepEqual(calls.map(call => call.authorization), ['Bearer test-token']);
  }
});

test('a short cooldown retries only the affected page with the same token', async () => {
  const { calls, waits, publicOwnedRepositories } = scenario(actions, Response.json(fullPage),
    new Response(null, { status: 429, headers: { 'retry-after': '2' } }), Response.json([]));
  assert.equal((await publicOwnedRepositories()).length, 100);
  assert.deepEqual(waits, [2_000]);
  assert.equal(calls.length, 3);
  assert.equal(calls[1].url, calls[2].url);
  assert.ok(calls.every(call => call.authorization === 'Bearer test-token'));
});

test('a broken or rate limited final page rejects the entire directory', async () => {
  for (const [last, expected] of [
    [Response.json({ incomplete: true }), /malformed/],
    [new Response(null, { status: 403, headers: { 'x-ratelimit-remaining': '0' } }), GitHubRateLimitError],
  ]) {
    const { calls, waits, publicOwnedRepositories } = scenario(actions, Response.json(fullPage), last);
    await assert.rejects(publicOwnedRepositories(), expected);
    assert.deepEqual(waits, []);
    assert.deepEqual(calls.map(call => call.authorization), ['Bearer test-token', 'Bearer test-token']);
  }
});
