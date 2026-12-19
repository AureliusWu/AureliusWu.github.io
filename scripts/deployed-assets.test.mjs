import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { publishedFiles, verifyPublishedFiles } from './deployed-assets.mjs';

const root = new URL('../', import.meta.url);
const catalog = JSON.parse(readFileSync(new URL('demos/catalog.json', root), 'utf8'));
const fixture = [{ slug: 'sample' }];

test('deployment covers every published data, case, poster, caption and video file', () => {
  const files = publishedFiles(catalog);
  assert.equal(new Set(files).size, files.length);
  for (const directory of ['data', 'demos', 'demos/media']) {
    for (const item of readdirSync(new URL(directory + '/', root), { withFileTypes: true })) {
      if (item.isFile() && !item.name.startsWith('.')) assert.ok(files.includes(directory + '/' + item.name), item.name);
    }
  }
  assert.throws(() => publishedFiles([{ slug: '../other' }]), /Invalid Demo/);
});

test('each resource is read once, respecting Windows line endings and the concurrency limit', async () => {
  let active = 0;
  let peak = 0;
  const seen = [];
  const read = file => Buffer.from(/\.(mp4|ico)$/.test(file) ? file : file + '\r\n');
  const count = await verifyPublishedFiles(fixture, read, async path => {
    const file = path || 'index.html';
    seen.push(file);
    peak = Math.max(peak, ++active);
    await new Promise(resolve => setImmediate(resolve));
    active--;
    return Buffer.from(/\.(mp4|ico)$/.test(file) ? file : file + '\n');
  });
  assert.deepEqual(seen.sort(), publishedFiles(fixture).sort());
  assert.equal(count, seen.length);
  assert.ok(peak > 1 && peak <= 5);
});

test('a stale file fails verification even when the build marker is correct', async () => {
  for (const stale of ['VERSION', 'demos/catalog.json', 'demos/media/sample-poster.svg',
    'demos/media/sample.vtt', 'demos/media/sample.mp4']) {
    const read = () => Buffer.from('expected');
    await assert.rejects(verifyPublishedFiles(fixture, read, async path =>
      path === stale ? Buffer.from('old') : read()), error => error.message.includes(stale));
  }
});
