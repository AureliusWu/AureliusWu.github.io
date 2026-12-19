import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { chromium, webkit, devices } from 'playwright';
import { checkDirectory, checkStaticDirectory } from './directory/browser.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const output = resolve(root, 'browser-report');
const catalog = JSON.parse(readFileSync(resolve(root, 'demos/catalog.json'), 'utf8'));
const mime = { '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.vtt': 'text/vtt; charset=utf-8' };
const report = { layouts: [], interactions: [], htmlBytes: statSync(resolve(root, 'index.html')).size, gzipBytes: gzipSync(readFileSync(resolve(root, 'index.html'))).length };
mkdirSync(output, { recursive: true });

const server = createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  const file = resolve(root, name === '/' ? 'index.html' : `.${name}`);
  if (relative(root, file).startsWith('..') || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404); res.end(); return;
  }
  let data = readFileSync(file);
  const headers = { 'Content-Type': mime[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store', 'Accept-Ranges': 'bytes' };
  const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
  if (range) {
    const start = Number(range[1]);
    const end = range[2] ? Math.min(data.length - 1, Number(range[2])) : data.length - 1;
    if (start > end) { res.writeHead(416); res.end(); return; }
    headers['Content-Range'] = `bytes ${start}-${end}/${data.length}`;
    data = data.subarray(start, end + 1);
  } else if (extname(file) === '.html' && req.headers['accept-encoding']?.includes('gzip')) {
    data = gzipSync(data); headers['Content-Encoding'] = 'gzip';
  }
  headers['Content-Length'] = data.length;
  res.writeHead(range ? 206 : 200, headers); res.end(data);
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}`;
const faviconUrls = new Set([`${base}/favicon.ico`, `${base}/favicon.svg`]);
const browsers = [];

async function layout(page, name) {
  await page.goto(base);
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.locator('.project-card').count(), 5);
  assert.equal(await page.locator('#site-version').innerText(), `v${readFileSync(resolve(root, 'VERSION'), 'utf8').trim()}`);
  assert.deepEqual(await page.locator('.project-card').evaluateAll(cards => cards.slice(0, 2).map(card => card.dataset.project)), ['Agent', 'ImageLore']);
  assert.equal(await page.locator('a a').count(), 0);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${name}: horizontal overflow`);
  const applications = await page.getByRole('navigation', { name: '应用入口' }).evaluate(nav => {
    const bounds = nav.getBoundingClientRect();
    const touch = matchMedia('(max-width: 860px), (pointer: coarse)').matches;
    const links = [...nav.querySelectorAll('a')].map(link => link.getBoundingClientRect());
    return {
      count: links.length,
      confined: links.every(link => link.left >= bounds.left && link.right <= bounds.right),
      touchTargets: !touch || links.every(link => link.width >= 44 && link.height >= 44),
    };
  });
  assert.deepEqual(applications, { count: 9, confined: true, touchTargets: true }, `${name}: clipped or small application link`);
  for (const button of await page.locator('.demo-link').all()) {
    await button.scrollIntoViewIfNeeded();
    const state = await button.evaluate(link => {
      const b = link.getBoundingClientRect();
      const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      const content = link.parentElement.querySelector('.stack').getBoundingClientRect();
      return { width: b.width, height: b.height, hit: hit === link || link.contains(hit), clear: b.top >= content.bottom - 1 };
    });
    assert(state.width >= 44 && state.height >= 44 && state.hit && state.clear, `${name}: obscured or small Demo button: ${JSON.stringify(state)}`);
  }
  await page.evaluate(() => scrollTo(0, 0));
  const metrics = await page.evaluate(() => ({ width: innerWidth, height: innerHeight, pageHeight: document.documentElement.scrollHeight, resources: performance.getEntriesByType('resource').filter(r => !r.name.startsWith('data:')).map(r => r.name) }));
  if (metrics.width >= 1366 && metrics.height >= 768) {
    assert(metrics.pageHeight <= metrics.height, `${name}: desktop overview must fit one screen`);
  }
  assert(metrics.resources.every(url => faviconUrls.has(url)), `${name}: unexpected initial resources: ${metrics.resources.join(', ')}`);
  await page.screenshot({ path: resolve(output, `${name}.png`), fullPage: true });
  report.layouts.push({ name, ...metrics });
  console.log(`${name}: no overflow, five accessible 44px Demo buttons, no initial resources other than site icons`);
}

async function applicationShortcut(context) {
  const page = await context.newPage();
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(base);
  await page.locator('header a[href="#apps"]').press('Enter');
  await page.waitForURL(`${base}/#apps`);
  const links = page.getByRole('navigation', { name: '应用入口' });
  assert(await links.evaluate(nav => nav === document.activeElement && nav.getBoundingClientRect().top < innerHeight),
    'application shortcut must move focus to the application links');
  await page.keyboard.press('Tab');
  assert(await links.locator('a').first().evaluate(link => link === document.activeElement),
    'Tab after the shortcut must reach the first application');

  await page.addStyleTag({ content: 'html { font-size: 200% }' });
  for (const width of [320, 641, 1041]) {
    await page.setViewportSize({ width, height: 568 });
    const clear = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
      [...document.querySelectorAll('.project-item')].every(item => {
        const bounds = selector => item.querySelector(selector).getBoundingClientRect();
        const action = bounds('.card-action');
        const demo = bounds('.demo-link');
        return demo.top >= bounds('.stack').bottom - 1 &&
          (demo.left >= action.right || demo.top >= action.bottom) &&
          action.width >= 4 * parseFloat(getComputedStyle(item.querySelector('.card-action')).fontSize);
      }));
    assert(clear, `${width}px: 200% text must keep the case link readable and clear of Demo`);
  }
  report.applicationShortcut = { keyboard: true, enlargedText: true };
  await page.close();
}

async function repositoryDirectory(page) {
  await page.goto(base);
  const pagesOrigin = 'https://aureliuswu.github.io/';
  const appLinks = page.locator(`footer a[href^="${pagesOrigin}"]`);
  const expectedApps = ['FundVal', 'fund-compass', 'News', 'Rain', 'Healing', 'NetLove', 'Circuit', 'RESET'];
  const actualApps = await appLinks.evaluateAll(links => links.map(link => link.href));
  assert.deepEqual(actualApps.sort(), expectedApps.map(name => `${pagesOrigin}${name}/`).sort(),
    'homepage must retain its direct Pages application links');

  const entry = page.locator('footer a[data-public-repositories]');
  assert.equal(await entry.count(), 1, 'homepage must expose one public repository directory link');
  assert.equal(await entry.getAttribute('href'), 'repositories.html');
  const counts = (await entry.innerText()).match(/\d+/g) ?? [];
  assert.equal(counts.length, 1, 'directory link must display the number of public repositories');
  const count = Number(counts[0]);

  await Promise.all([page.waitForURL(`${base}/repositories.html`), entry.click()]);
  assert.equal(await page.getByRole('heading', { level: 1, name: '公开仓库', exact: true }).count(), 1);
  const repositories = page.locator('main a[href^="https://github.com/AureliusWu/" i]');
  const links = await repositories.evaluateAll(anchors => anchors.map(anchor => anchor.href));
  assert.equal(links.length, count, 'homepage count must equal the directory repository count');
  assert.equal(await repositories.filter({ visible: true }).count(), count, 'repository links must be visible');
  assert(links.every(url => /^https:\/\/github\.com\/AureliusWu\/[\w.-]+$/i.test(url)),
    'directory links must point to the owner’s repository roots');
  assert.equal(new Set(links.map(url => url.toLowerCase())).size, count, 'directory must not repeat a repository');

  const back = page.locator('a[href="index.html"]:visible').first();
  await Promise.all([page.waitForURL(`${base}/index.html`), back.click()]);
  assert.equal(await entry.count(), 1, 'return link must land on the homepage');
  report.repositoryDirectory = { repositoryCount: count, pagesLinks: actualApps.length, navigation: true, back: true };
  console.log(`repository directory: ${count} visible GitHub repositories, ${actualApps.length} direct Pages links, navigation and return passed`);
}

async function interactions(context, name, playback = false) {
  const page = await context.newPage();
  // Verify the three outgoing URLs without depending on the applications' availability in CI.
  await page.route('https://aureliuswu.github.io/**', route => route.fulfill({ contentType: 'text/html', body: '<title>Project destination</title>' }));
  for (const demo of catalog) {
    for (const child of ['h2', '.preview-image']) {
      await page.goto(base);
      await page.locator(`[data-project="${demo.project}"] ${child}`).click();
      const destination = `${base}/demos/${demo.slug}.html`;
      assert.equal(page.url(), destination, `${name}: ${demo.title} ${child} destination`);
      assert.equal(await page.getByRole('heading', { name: '解决的问题', exact: true }).count(), 1);
      assert.equal(await page.getByRole('heading', { name: '我做的工作', exact: true }).count(), 1);
      assert.equal(await page.getByRole('heading', { name: '交付内容与使用条件', exact: true }).count(), 1);
    }
    await page.goto(base);
    const mediaRequests = [];
    const onRequest = req => { if (/\.mp4(?:\?|$)/.test(req.url())) mediaRequests.push(req.url()); };
    page.on('request', onRequest);
    await page.locator(`.demo-link[href="demos/${demo.slug}.html#demo"]`).click();
    await page.waitForLoadState('load');
    assert.equal(page.url(), `${base}/demos/${demo.slug}.html#demo`);
    await page.waitForFunction(() => {
      const box = document.querySelector('#demo').getBoundingClientRect();
      return box.top >= -1 && box.top < 80;
    });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    const video = page.locator('video');
    const beforePlay = await video.evaluate(v => ({ paused: v.paused, currentTime: v.currentTime, autoplay: v.autoplay }));
    assert.deepEqual(beforePlay, { paused: true, currentTime: 0, autoplay: false }, `${name}: video must wait for user playback`);
    // The HTML standard defines preload as a hint. WebKit may fetch video data to
    // initialise captions even with preload=none; still enforce no automatic playback.
    const beforePlayRequests = mediaRequests.length;
    if (context.browser().browserType().name() !== 'webkit') {
      assert.equal(beforePlayRequests, 0, `${name}: video loaded before play`);
    }
    assert.equal(await video.getAttribute('preload'), 'none');
    assert.equal(await video.getAttribute('playsinline'), '');
    assert.equal(await video.locator('track[kind="captions"][default]').count(), 1);
    if (playback) {
      await video.focus();
      await video.press('Space');
      await page.waitForFunction(() => document.querySelector('video').currentTime > .2, null, { timeout: 15000 });
      const state = await video.evaluate(v => ({ duration: v.duration, width: v.videoWidth, height: v.videoHeight, error: v.error?.code }));
      assert.deepEqual(state, { duration: 15, width: 1280, height: 720, error: undefined });
      await video.evaluate(v => { v.pause(); v.currentTime = 6; });
      await page.waitForFunction(() => !document.querySelector('video').seeking && document.querySelector('video').readyState >= 2);
    }
    await page.screenshot({ path: resolve(output, `${name}-${demo.slug}.png`), fullPage: true });
    page.off('request', onRequest);
    assert.equal(await page.getByRole('link', { name: '查看源码 ↗', exact: true }).getAttribute('href'), `https://github.com/AureliusWu/${demo.project}`);
    assert.equal(await page.locator('.project-status').isVisible(), true, `${name}: project version must be visible`);
    if (!['Agent', 'ImageLore'].includes(demo.project)) {
      await page.getByRole('link', { name: '打开应用 ↗', exact: true }).click();
      assert.equal(page.url(), demo.href, `${name}: application destination`);
      await page.goto(`${base}/demos/${demo.slug}.html`);
    }
    await page.getByRole('link', { name: '← 返回主页', exact: true }).click();
    assert.equal(page.url(), `${base}/index.html`);
    report.interactions.push({ profile: name, project: demo.project, title: true, preview: true, demo: true, back: true, beforePlayRequests, autoplay: false, playback });
    console.log(`${name}: ${demo.title} title, preview, Demo and back${playback ? ', playback and seek' : ''} passed`);
  }
  await page.close();
}

try {
  // Hosted Linux has Chrome for H.264 playback; WebKit adds Mobile Safari layout coverage.
  const chrome = await chromium.launch({ channel: 'chrome' }); browsers.push(chrome);
  const desktop = await chrome.newContext();
  const page = await desktop.newPage();
  for (const [width, height] of [[1440,900],[1366,768],[1024,600],[768,1024],[390,844],[360,640],[320,568],[844,390],[683,384]]) {
    await page.setViewportSize({ width, height });
    await layout(page, `chrome-${width}x${height}`);
  }
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(base);
  const focused = [];
  const homeLinkCount = await page.locator('a').count();
  for (let i = 0; i < homeLinkCount; i++) {
    await page.keyboard.press('Tab');
    const focus = await page.evaluate(() => ({ tag: document.activeElement.tagName, outline: getComputedStyle(document.activeElement).outlineStyle, demo: document.activeElement.classList.contains('demo-link') }));
    assert.equal(focus.tag, 'A'); assert.equal(focus.outline, 'solid'); focused.push(focus);
  }
  assert.equal(focused.filter(f => f.demo).length, 5);
  report.keyboardLinks = homeLinkCount;
  const skipPage = await desktop.newPage();
  await skipPage.goto(base);
  await skipPage.keyboard.press('Tab');
  await skipPage.waitForFunction(() => document.activeElement.matches('a.skip-link[href="#projects"]'));
  await Promise.all([
    skipPage.waitForURL(url => url.hash === '#projects'),
    skipPage.keyboard.press('Enter'),
  ]);
  await skipPage.close();
  await applicationShortcut(desktop);
  await repositoryDirectory(page);
  await checkDirectory(desktop, base, output, 'desktop');
  await checkStaticDirectory(chrome, base);
  await interactions(desktop, 'desktop', true);
  const android = await chrome.newContext({ ...devices['Pixel 5'] });
  const phonePage = await android.newPage();
  await layout(phonePage, 'android-pixel5');
  await checkDirectory(android, base, output, 'android');
  await interactions(android, 'android', true);
  await android.close(); await desktop.close();

  const safari = await webkit.launch(); browsers.push(safari);
  const ios = await safari.newContext({ ...devices['iPhone 13'] });
  const iosPage = await ios.newPage();
  await layout(iosPage, 'webkit-iphone13');
  await checkDirectory(ios, base, output, 'ios');
  await interactions(ios, 'ios', false);
  await ios.close();
  report.passed = true;
} catch (error) {
  report.passed = false; report.error = error.stack;
  console.error(error); process.exitCode = 1;
} finally {
  writeFileSync(resolve(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  await Promise.all(browsers.map(browser => browser.close()));
  await new Promise(done => server.close(done));
}
