import { readFileSync } from 'node:fs';
import { configs, owner } from '../project-card.mjs';

// Inline the two local files so the published page also works directly from disk.
const read = name => readFileSync(new URL(name, import.meta.url), 'utf8').replaceAll('\r\n', '\n').trimEnd();
const styles = read('./style.css');
const filter = read('./filter.js');
const compactName = name => name.toLowerCase().replace(/[\s._-]/g, '');
const labels = new Map(configs.map(({ repo, displayName }) => [repo.toLowerCase(), displayName.split(' / ')[0]]));

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

function card(profile, name, showAliases) {
  const label = showAliases ? labels.get(name.toLowerCase()) : null;
  const alias = label && compactName(label) !== compactName(name)
    ? `<small data-name>${escapeHtml(label)}</small>` : '';
  return `      <li><a href="${profile}/${encodeURIComponent(name)}"><span class="title"><span data-name>${escapeHtml(name)}</span>${alias}</span><span class="arrow" aria-hidden="true">↗</span></a></li>`;
}

// The owner and sorted names are checked by renderRepositoriesPage.
export function directoryPage(account, names) {
  const showAliases = account.toLowerCase() === owner.toLowerCase();
  const profile = `https://github.com/${encodeURIComponent(account)}`;
  const list = names.map(name => card(profile, name, showAliases)).join('\n');
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="theme-color" content="#f3f5f8">
  <title>公开仓库 · ${escapeHtml(account)}</title>
  <link rel="icon" href="/favicon.ico" type="image/x-icon" sizes="16x16 32x32 48x48">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml" sizes="any">
  <style>
${styles}
  </style>
</head>
<body>
  <div class="page">
    <nav aria-label="页面导航">
      <a href="index.html">← 返回首页</a>
      <a class="brand" href="${profile}" aria-label="${escapeHtml(account)} 的 GitHub 主页"><b aria-hidden="true">${escapeHtml(account[0])}</b>${escapeHtml(account)} ↗</a>
    </nav>
    <main>
      <header>
        <div>
          <h1>公开仓库</h1>
          <p id="result-count" role="status">${names.length ? `共 ${names.length} 个，按名称排序` : '暂无公开仓库。'}</p>
        </div>${names.length ? `
        <div id="directory-search" class="search" role="search" hidden>
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/></svg>
          <input type="search" aria-label="搜索公开仓库" aria-controls="repositories" autocomplete="off" spellcheck="false" placeholder="搜索仓库名或中文名">
          <button type="button" aria-label="清空搜索" hidden>清空</button>
        </div>` : ''}
      </header>${names.length ? `
      <ul id="repositories" class="repositories">
${list}
      </ul>
      <p id="no-results" hidden>没有找到匹配的仓库，请更换关键词。</p>` : ''}
    </main>
  </div>${names.length ? `
  <script>
${filter}
  </script>` : ''}
</body>
</html>
`;
}
