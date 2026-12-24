import { createGitHubRequest } from './github-api.mjs';
import { owner } from './project-card.mjs';
import { normalizePublicRepositories } from './public-repositories.mjs';

export function createPortfolioSource(env = process.env, options = {}) {
  // Only the portfolio workflow supplies its own short-lived GH_TOKEN. A
  // developer's local credentials must not change the public directory.
  const workflow = env.GITHUB_ACTIONS === 'true' &&
    env.GITHUB_REPOSITORY === `${owner}/${owner}.github.io` && Boolean(env.GH_TOKEN);
  const request = createGitHubRequest(env.GH_TOKEN || env.GITHUB_TOKEN, {
    ...options, allowAnonymousFallback: !workflow,
  });

  async function publicOwnedRepositories() {
    const rows = [];
    for (let page = 1; ; page++) {
      // /users/{username}/repos is the public list even when authenticated.
      const batch = await request(`/users/${owner}/repos?type=owner&sort=full_name&direction=asc&per_page=100&page=${page}`,
        { anonymousOnly: !workflow });
      if (!Array.isArray(batch)) throw new Error('Public repository listing is malformed');
      rows.push(...batch);
      if (batch.length < 100) return normalizePublicRepositories(owner, rows);
    }
  }

  return { request, publicOwnedRepositories };
}
