import { setTimeout as delay } from 'node:timers/promises';

const api = 'https://api.github.com';
const maxRateLimitWait = 90_000;
const anonymous = {
  Accept: 'application/vnd.github+json',
  'User-Agent': 'AureliusWu-portfolio-sync/2.0',
  'X-GitHub-Api-Version': '2022-11-28',
};

export class GitHubRateLimitError extends Error {}

function rateLimitWait(response, now) {
  const retryAfter = response.headers.get('retry-after');
  const primaryLimit = response.headers.get('x-ratelimit-remaining') === '0';
  if (response.status !== 429 && !(response.status === 403 && (retryAfter !== null || primaryLimit))) {
    return null;
  }
  const waits = [1_000];
  if (retryAfter !== null) {
    waits.push(/^\d+$/.test(retryAfter) ? Number(retryAfter) * 1_000 : Date.parse(retryAfter) - now);
  }
  if (primaryLimit) {
    const reset = response.headers.get('x-ratelimit-reset');
    waits.push(/^\d+$/.test(reset ?? '') ? Number(reset) * 1_000 - now + 1_000 : Infinity);
  }
  return waits.length === 1 ? 60_000 : Math.max(...waits);
}

export function createGitHubRequest(token, {
  fetchResponse = fetch, wait = delay, now = Date.now, allowAnonymousFallback = true,
} = {}) {
  return async function request(path, { allowMissing = false, anonymousOnly = false } = {}) {
    const url = api + path;
    const headers = [];
    if (token && !anonymousOnly) headers.push({ ...anonymous, Authorization: `Bearer ${token}` });
    if (!headers.length || allowAnonymousFallback) headers.push(anonymous);
    let waitedForRateLimit = false;
    for (const [index, auth] of headers.entries()) {
      for (let attempt = 0; attempt < 3; attempt++) {
        let response;
        try {
          response = await fetchResponse(url, { headers: auth, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15_000) });
          // Fetch resolves on headers. Keep body reads inside the same retry
          // budget, but do not turn a malformed payload into a network retry.
          if (response.ok) return await response.json();
        } catch (error) {
          if (error instanceof SyntaxError) throw error;
          if (attempt === 2) throw new Error(`GET ${path} failed: ${error.cause?.code ?? error.name}`);
          await wait((attempt + 1) * 500);
          continue;
        }
        const retryWait = rateLimitWait(response, now());
        await response.body?.cancel().catch(() => {});
        if (retryWait !== null) {
          if (attempt < 2 && !waitedForRateLimit && retryWait <= maxRateLimitWait) {
            waitedForRateLimit = true;
            await wait(retryWait);
            continue;
          }
          throw new GitHubRateLimitError(`GET ${path} failed: HTTP ${response.status}, GitHub API rate limit. Try a later sync run.`);
        }
        if ([401, 403, 404].includes(response.status) && index < headers.length - 1) break;
        if (response.status === 404 && allowMissing) return null;
        if (attempt < 2 && response.status >= 500) {
          await wait((attempt + 1) * 500);
          continue;
        }
        throw new Error(`GET ${path} failed: HTTP ${response.status}`);
      }
    }
    throw new Error(`GET ${path} failed`);
  };
}
