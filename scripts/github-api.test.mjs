import test from 'node:test';
import assert from 'node:assert/strict';
import { createGitHubRequest, GitHubRateLimitError } from './github-api.mjs';

function fixture(...responses) {
  const calls = [];
  const waits = [];
  const request = createGitHubRequest('test-token', {
    now: () => 1_800_000_000_000,
    fetchResponse: async (url, options) => {
      calls.push({ url, authorization: options.headers.Authorization });
      assert.ok(responses.length, 'unexpected GitHub API request');
      return responses.shift();
    },
    wait: async milliseconds => { waits.push(milliseconds); },
  });
  return { request, calls, waits };
}

test('a rate-limited anonymous public listing retries after Retry-After without using a token', async () => {
  const { request, calls, waits } = fixture(
    new Response(null, { status: 403, headers: { 'retry-after': '3' } }),
    Response.json([]),
  );
  assert.deepEqual(await request('/users/owner/repos', { anonymousOnly: true }), []);
  assert.deepEqual(waits, [3_000]);
  assert.deepEqual(calls.map(call => call.authorization), [undefined, undefined]);
});

test('a primary limit beyond the wait budget aborts without fallback or a request on another identity', async () => {
  const { request, calls, waits } = fixture(new Response(null, {
    status: 403,
    headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1800000300' },
  }));
  await assert.rejects(request('/repos/owner/repo/releases'), GitHubRateLimitError);
  assert.deepEqual(waits, []);
  assert.deepEqual(calls.map(call => call.authorization), ['Bearer test-token']);
});

test('when both limits are reported the request waits for the later deadline', async () => {
  const { request, waits } = fixture(new Response(null, {
    status: 429,
    headers: { 'retry-after': '2', 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1800000015' },
  }), Response.json([]));
  assert.deepEqual(await request('/users/owner/repos', { anonymousOnly: true }), []);
  assert.deepEqual(waits, [16_000]);
});

test('an unspecified 429 cooldown waits a minute and retries only once', async () => {
  const { request, calls, waits } = fixture(new Response(null, { status: 429 }), new Response(null, { status: 429 }));
  await assert.rejects(request('/repos/owner/repo/releases'), GitHubRateLimitError);
  assert.deepEqual(waits, [60_000]);
  assert.equal(calls.length, 2);
});

test('an anonymous 403 with no rate limit evidence remains a failure', async () => {
  const { request, calls, waits } = fixture(new Response(null, { status: 403 }));
  await assert.rejects(request('/users/owner/repos', { anonymousOnly: true }), { message: /HTTP 403$/ });
  assert.deepEqual(waits, []);
  assert.equal(calls.length, 1);
});

test('an authenticated 404 still allows an anonymous lookup and optional missing result', async () => {
  const { request, calls, waits } = fixture(new Response(null, { status: 404 }), new Response(null, { status: 404 }));
  assert.equal(await request('/repos/owner/repo/releases/latest', { allowMissing: true }), null);
  assert.deepEqual(waits, []);
  assert.deepEqual(calls.map(call => call.authorization), ['Bearer test-token', undefined]);
});
