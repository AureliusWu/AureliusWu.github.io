import { directoryPage } from './directory/page.mjs';

const validOwner = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;
const validRepo = /^[A-Za-z0-9._-]{1,100}$/;

const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const isRepoName = name => typeof name === 'string' && validRepo.test(name) && name !== '.' && name !== '..';

function assertOwner(owner) {
  if (typeof owner !== 'string' || !validOwner.test(owner)) throw new Error('Invalid GitHub repository owner');
}

function canonicalNames(names) {
  if (!Array.isArray(names) || !names.every(isRepoName)) throw new Error('Invalid public repository names');
  const byLowercase = new Map();
  for (const name of names) {
    const key = name.toLowerCase();
    const previous = byLowercase.get(key);
    if (!previous || compare(name, previous) < 0) byLowercase.set(key, name);
  }
  return [...byLowercase].sort(([a], [b]) => compare(a, b)).map(([, name]) => name);
}

/** Only public repositories owned by this account; the output carries names, never API metadata. */
export function normalizePublicRepositories(owner, rows) {
  assertOwner(owner);
  if (!Array.isArray(rows)) throw new Error('Public repository listing must be an array');
  const ownerKey = owner.toLowerCase();
  return canonicalNames(rows.filter(row =>
    row?.private === false &&
    (row.visibility === undefined || row.visibility === 'public') &&
    typeof row.owner?.login === 'string' && row.owner.login.toLowerCase() === ownerKey &&
    isRepoName(row.name)).map(row => row.name));
}

/** Pass only a verified account and public names to the standalone template. */
export function renderRepositoriesPage(owner, repositories) {
  assertOwner(owner);
  return directoryPage(owner, canonicalNames(repositories));
}

function attributes(openingTag) {
  return [...openingTag.slice(2, -1).matchAll(/([^\s=/'"<>`]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)]
    .map(([, name, doubleQuoted, singleQuoted, bare]) => [name.toLowerCase(), doubleQuoted ?? singleQuoted ?? bare ?? '']);
}

/** Replace only the marked link's label and preserve all other homepage links. */
export function updateRepositoryLink(index, repositories) {
  const names = canonicalNames(repositories);
  const anchors = [...index.matchAll(/(<a\b(?:[^>"']|"[^"]*"|'[^']*')*>)[\s\S]*?(<\/a\s*>)/gi)];
  const markers = anchors.filter(([, open]) => attributes(open).some(([name]) => name === 'data-public-repositories'));
  if (markers.length !== 1) throw new Error(`Expected one data-public-repositories link, found ${markers.length}`);
  const { 0: anchor, 1: open, 2: close, index: offset } = markers[0];
  const attrs = attributes(open);
  const destinations = attrs.filter(([name]) => name === 'href').map(([, value]) => value);
  if (attrs.filter(([name]) => name === 'data-public-repositories').length !== 1 ||
      destinations.length !== 1 || !['repositories.html', './repositories.html'].includes(destinations[0])) {
    throw new Error('data-public-repositories link must uniquely target repositories.html');
  }
  return `${index.slice(0, offset)}${open}公开仓库（${names.length}）${close}${index.slice(offset + anchor.length)}`;
}
