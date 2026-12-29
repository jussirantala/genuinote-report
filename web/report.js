// Self-contained so a saved report can reuse the same view without filesystem access.
export function report(rows, labels, matches, time, options = {}) {
  const el = id => document.getElementById(id);
  const create = (tag, text, cls = '') => {
    const node = document.createElement(tag);
    node.textContent = text;
    node.className = cls;
    return node;
  };
  const search = el('search');
  const selection = new Set();
  const writable = row => options.canDelete?.(row) === true;
  let filter = 'all';
  const visible = () => rows.filter(row => matches(row, filter, search.value));

  function updateSelection() {
    if (!options.onDelete) return;
    const eligible = visible().filter(writable);
    el('selected').textContent = selection.size + ' selected';
    el('selectAll').disabled = !eligible.length;
    el('selectAll').checked = !!eligible.length && selection.size === eligible.length;
    el('selectAll').indeterminate = !!selection.size && selection.size < eligible.length;
    el('remove').disabled = !selection.size;
  }
  const lines = rows.map(row => {
    const line = create('div', '', 'result');
    if (options.onDelete) {
      const box = create('input', '');
      box.type = 'checkbox';
      box.setAttribute('aria-label', 'Select ' + row.path);
      box.disabled = !writable(row);
      box.onchange = () => {
        if (box.checked && writable(row)) selection.add(row);
        else selection.delete(row);
        updateSelection();
      };
      line.append(box);
    }
    const detail = create('details', '');
    const title = create('summary', '');
    const name = create('span', '', 'name');
    const split = row.path.lastIndexOf('/');
    name.append(create('bdi', row.path.slice(split + 1)));
    if (split >= 0) name.append(create('small', row.path.slice(0, split)));
    title.append(name, create('span', row.seconds == null ? '—' : time(row.seconds), 'duration'),
      create('span', labels[row.level], 'badge ' + row.level));
    detail.append(title);
    if (row.reason) detail.append(create('p', row.reason));
    else detail.append(create('p', 'Strong excerpts: ' + row.hits + ' of 4 · Starts: ' + row.times.map(time).join(' / ')));
    if (options.failed?.has(row)) detail.prepend(create('p', 'Not removed. File changed, moved, or access failed.', 'warning'));
    detail.open = !!options.failed?.has(row);
    line.append(detail);
    return line;
  });
  el('rows').replaceChildren(...lines);
  const buttons = [];
  el('totals').replaceChildren();
  for (const [key, title] of Object.entries({ all: 'All files', ...labels })) {
    const btn = create('button', '', key);
    btn.append(create('b', ''), create('span', title));
    btn.onclick = () => { filter = key; apply(); };
    el('totals').append(btn);
    buttons.push([btn, key]);
  }

  function apply() {
    selection.clear();
    const counts = { all: 0, strong: 0, possible: 0, below: 0, skipped: 0 };
    let shown = 0;
    rows.forEach((row, i) => {
      const found = matches(row, 'all', search.value);
      if (found) { counts.all++; counts[row.level]++; }
      const show = found && (filter === 'all' || row.level === filter);
      if (show) shown++;
      lines[i].hidden = !show;
      if (options.onDelete) lines[i].firstChild.checked = false;
    });
    for (const [btn, key] of buttons) {
      btn.firstChild.textContent = counts[key];
      btn.setAttribute('aria-pressed', String(key === filter));
    }
    el('matches').textContent = shown ? shown + ' of ' + rows.length + ' files' : 'No matching files';
    updateSelection();
  }
  search.oninput = apply;
  if (options.onDelete) {
    el('selectAll').onchange = () => {
      selection.clear();
      rows.forEach((row, i) => {
        const take = el('selectAll').checked && writable(row) && matches(row, filter, search.value);
        if (take) selection.add(row);
        lines[i].firstChild.checked = take;
      });
      updateSelection();
    };
    el('remove').onclick = () => {
      const chosen = visible().filter(row => selection.has(row) && writable(row));
      if (chosen.length && chosen.length === selection.size) options.onDelete(chosen);
    };
  }
  search.value = '';
  apply();
}

export function snapshot(rows, labels, matches, time) {
  const doc = document.documentElement.cloneNode(true);
  doc.querySelectorAll('.online,script,link,header img,meta[http-equiv]').forEach(n => n.remove());
  for (const id of ['rows', 'totals', 'matches']) doc.querySelector('#' + id).replaceChildren();
  const head = doc.querySelector('head');
  const policy = document.createElement('meta');
  policy.httpEquiv = 'Content-Security-Policy';
  policy.content = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'";
  head.prepend(policy);
  const style = document.createElement('style');
  style.textContent = Array.from(document.styleSheets[0].cssRules, rule => rule.cssText).join('\n');
  head.append(style);
  // Only JSON data varies; no user-controlled HTML or script delimiters.
  const data = JSON.stringify([rows, labels]).replaceAll('<', '\\u003c');
  const script = document.createElement('script');
  script.textContent = '(' + report.toString() + ')(...' + data + ',' + matches.toString() + ',' + time.toString() + ');';
  doc.querySelector('body').append(script);
  return '<!doctype html>\n' + doc.outerHTML;
}
