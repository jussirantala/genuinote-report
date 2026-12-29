import { TYPES, LIMIT } from './analysis.js';

export async function collect(folder, prefix = '', entries = [], issues = []) {
  try {
    for await (const h of folder.values()) {
      if (h.name.startsWith('._')) continue; // macOS sidecars
      if (h.kind === 'directory') await collect(h, prefix + h.name + '/', entries, issues);
      else if (TYPES.test(h.name)) entries.push({ handle: h, parent: folder, path: prefix + h.name });
    }
  } catch {
    issues.push(prefix);
  }
  return { entries, issues };
}

export async function digest(bytes) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
}

// No path supplied by a report or search query is ever used as a deletion target.
export async function removeOriginal(root, item) {
  const { handle, parent, path, size, modified, hash } = item;
  if (!hash || size > LIMIT || handle?.kind !== 'file') throw Error('Read-only file');
  const current = await parent.getFileHandle(handle.name);
  const parts = await root.resolve(current);
  if (!parts || parts.join('/') !== path || !(await current.isSameEntry(handle))) throw Error('Moved file');
  const fresh = await current.getFile();
  if (fresh.size !== size || fresh.lastModified !== modified) throw Error('Changed file');
  const check = await digest(await fresh.arrayBuffer());
  if (check.length !== hash.length || !check.every((v, i) => v === hash[i])) throw Error('Changed contents');
  // Never recurse, even if a directory replaces this file.
  await current.remove({ recursive: false });
}

export function matches(row, filter, search) {
  return (filter === 'all' || row.level === filter) &&
    row.path.toLowerCase().includes(search.trim().toLowerCase());
}
