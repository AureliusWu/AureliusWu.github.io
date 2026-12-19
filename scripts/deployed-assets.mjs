import assert from 'node:assert/strict';

export function publishedFiles(catalog) {
  const files = ['index.html', 'repositories.html', 'favicon.svg', 'favicon.ico', 'VERSION',
    'data/projects.json', 'data/repositories.json', 'demos/catalog.json'];
  for (const { slug } of catalog) {
    assert.match(slug, /^[a-z0-9-]+$/, 'Invalid Demo identifier');
    files.push(`demos/${slug}.html`, `demos/media/${slug}.mp4`,
      `demos/media/${slug}-poster.svg`, `demos/media/${slug}.vtt`);
  }
  return files;
}

export async function verifyPublishedFiles(catalog, read, fetchFile) {
  const files = publishedFiles(catalog);
  const text = bytes => bytes.toString('utf8').replaceAll('\r\n', '\n');
  // Bound simultaneous media reads when more projects are added.
  const pending = files.values();
  async function worker() {
    for (const file of pending) {
      const actual = await fetchFile(file === 'index.html' ? '' : file);
      const expected = read(file);
      const matches = file === 'VERSION' || /\.(html|svg|json|vtt)$/.test(file)
        ? text(actual) === text(expected)
        : actual.equals(expected);
      assert.ok(matches, `${file} must match the verified commit`);
    }
  }
  await Promise.all(Array.from({ length: 5 }, worker));
  return files.length;
}
