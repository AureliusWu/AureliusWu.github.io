(() => {
  const search = document.querySelector('#directory-search');
  const list = document.querySelector('#repositories');
  if (!search || !list) return;

  const input = search.querySelector('input');
  const clear = search.querySelector('button');
  const status = document.querySelector('#result-count');
  const empty = document.querySelector('#no-results');
  const normalize = value => value.normalize('NFKC').toLowerCase().replace(/[\s._“”\-]+/g, '');
  const entries = Array.from(list.children, row => ({
    row,
    keys: Array.from(row.querySelectorAll('[data-name]'), node => normalize(node.textContent)),
  }));
  const initial = status.textContent;
  let previous;
  function filter() {
    clear.hidden = input.value.length === 0;
    const query = normalize(input.value);
    if (query === previous) return;
    previous = query;
    let matches = 0;
    for (const { row, keys } of entries) {
      const show = !query || keys.some(key => key.includes(query));
      if (row.hidden === show) row.hidden = !show;
      if (show) matches++;
    }
    empty.hidden = matches !== 0;
    status.textContent = query ? '找到 ' + matches + ' 个，共 ' + entries.length + ' 个' : initial;
  }

  function reset() {
    input.value = '';
    filter();
    input.focus();
  }

  input.addEventListener('input', event => { if (!event.isComposing) filter(); });
  input.addEventListener('compositionend', filter);
  input.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.isComposing && input.value) {
      event.preventDefault();
      reset();
    }
  });
  clear.addEventListener('click', reset);
  window.addEventListener('pageshow', filter);
  filter();
  search.hidden = false;
})();
