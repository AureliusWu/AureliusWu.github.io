import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { renderRepositoriesPage } from '../public-repositories.mjs';

export async function checkDirectory(context, base, output, profile) {
  const page = await context.newPage();
  try {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const requests = [];
    page.on('request', request => requests.push(new URL(request.url()).pathname));
    await page.goto(base + '/repositories.html');
    const search = page.getByRole('searchbox', { name: '搜索公开仓库' });
    const links = page.locator('#repositories li:not([hidden]) a');
    const count = await links.count();
    if (count) {
      assert(await search.isVisible());
      await page.screenshot({ path: resolve(output, 'directory-' + profile + '.png'), fullPage: true });
      assert(await links.evaluateAll(nodes => nodes.every(link => link.getBoundingClientRect().height >= 44)));
      await search.fill('no repository has this name /');
      assert.equal(await links.count(), 0);
      assert(await page.locator('#no-results').isVisible());
      await page.getByRole('button', { name: '清空搜索' }).click();
      assert.equal(await links.count(), count);
      assert(await search.evaluate(node => document.activeElement === node));
    }
    assert(requests.every(path => ['/repositories.html', '/favicon.ico', '/favicon.svg'].includes(path)));

    // The public owner can add, rename or hide a repository between runs.
    // Use a fixed inventory for alias and long-name tests.
    await page.setContent(renderRepositoriesPage('AureliusWu', ['Agent', 'FundVal', 'fund-compass', 'a'.repeat(100)]));
    assert.equal(await links.count(), 4);
    for (const [term, expected] of [['  司忆  ', 'Agent'], ['ＦＵＮＤ compass', 'fund-compass'], ['fund_VAL', 'FundVal']]) {
      await search.fill(term);
      assert.equal(await links.count(), 1);
      assert.equal(await links.first().getAttribute('href'), 'https://github.com/AureliusWu/' + expected);
      assert.match(await page.getByRole('status').innerText(), /1 个，共 4 个/);
    }
    await search.fill('基金');
    assert.equal(await links.count(), 2);
    await search.press('Escape');
    assert.equal(await search.inputValue(), '');
    assert.equal(await links.count(), 4);
    await page.setViewportSize({ width: 320, height: 580 });
    await page.addStyleTag({ content: ':root { font-size: 200% !important }' });
    await search.fill('A');
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert(await links.evaluateAll(nodes => nodes.every(link => link.scrollWidth <= link.clientWidth + 1)));
    assert.deepEqual(errors, []);
    console.log(profile + ': directory search, aliases, reset, large type and long names passed');
  } finally {
    await page.close();
  }
}

export async function checkStaticDirectory(browser, base) {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 320, height: 640 } });
  try {
    const page = await context.newPage();
    await page.goto(base + '/repositories.html');
    const links = page.locator('#repositories a');
    assert.equal(await links.filter({ visible: true }).count(), await links.count());
    assert.equal(await page.locator('#directory-search').isVisible(), false);
    assert(await page.locator('a[href="index.html"]').isVisible());
  } finally {
    await context.close();
  }
}
