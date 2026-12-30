import { RATE, TYPES, LIMIT, LABEL, time, csv, prepare, assess, mp3Seconds } from './analysis.js';
import { collect, digest, removeOriginal, matches } from './files.js';
import { report, snapshot } from './report.js';

const $ = id => document.getElementById(id);

const share = $('share');
const shareLabel = share.querySelector('span');
let resetShare;
share.onclick = async () => {
  const url = 'https://kizlab.fi/genuinote';
  clearTimeout(resetShare);
  shareLabel.textContent = 'Share';
  try {
    await navigator.clipboard.writeText(url);
    shareLabel.textContent = 'Copied!';
    resetShare = setTimeout(() => { shareLabel.textContent = 'Share'; }, 2200);
  } catch {
    window.prompt('Copy this link to share the scanner:', url);
  }
};
share.disabled = false;

let rows = [];
let originals = new Map();
let root = null;
let stopped = false;
let partial = false;
let stamp = '';
let pending = [];
let deleting = false;
const status = s => $('status').textContent = s;
const clear = () => {
  originals.clear();
  rows = [];
  root = null;
  pending = [];
  $('rows').replaceChildren();
  $('report').hidden = true;
  $('intro').hidden = false;
  $('picker').hidden = false;
  status('');
};

function wave() {
  for (let i = 0; i < 80; i++) {
    const h = (6 + 56 * Math.sin(i / 10) ** 2 + 41 * Math.cos(i / 5) ** 4) * (1 + 0.3 * Math.sin(i * 19.8));
    const bar = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    for (const [k,v] of Object.entries({ x:i*6, y:70-h/2, width:3, height:h, rx:1.5 })) bar.setAttribute(k, v);
    $('wave').append(bar);
  }
}
wave();

function download(content, extension, type) {
  const url = URL.createObjectURL(new Blob([content], {type}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'genuinote-report-' + Date.now() + '.' + extension;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
$('save').onclick = () => download(snapshot(rows, LABEL, matches, time), 'html', 'text/html;charset=utf-8');
$('csv').onclick = () => download('\uFEFF' + csv(rows), 'csv', 'text/csv;charset=utf-8');
$('again').onclick = clear;
$('stop').onclick = () => {
  stopped = true;
  $('stop').disabled = true;
  $('step').textContent = 'Stopping after this file…';
};

function display(failed = new Set()) {
  const writable = !!root && originals.size > 0;
  $('report').hidden = false;
  $('heading').textContent = partial ? 'Partial report' : 'Scan report';
  const scored = rows.filter(r => r.level !== 'skipped').length;
  $('summary').textContent = stamp + ' · ' + scored + ' scored · ' + (rows.length - scored) + ' not scored';
  $('selection').hidden = !writable;
  $('access').textContent = writable
    ? 'Changing search or signal clears selections. Only files read successfully can be selected. Deletion affects originals.'
    : 'Read-only report. To manage files, use Choose folder in desktop Chrome or Edge with a supported local folder.';
  report(rows, LABEL, matches, time, {
    onDelete: writable ? review : null, canDelete: row => originals.has(row), failed
  });
}

function review(chosen) {
  if (deleting || !root) return;
  pending = chosen.slice();
  $('paths').replaceChildren(...chosen.map(row => {
    const li = document.createElement('li');
    li.textContent = root.name + '/' + row.path;
    return li;
  }));
  $('confirmTitle').textContent = 'Permanently delete ' + chosen.length + (chosen.length === 1 ? ' file?' : ' files?');
  $('commit').disabled = true;
  $('verify').value = '';
  $('confirm').showModal();
}
$('cancel').onclick = () => $('confirm').close();
$('confirm').onclose = () => { pending = []; $('paths').replaceChildren(); };
$('verify').oninput = () => { $('commit').disabled = $('verify').value !== 'DELETE'; };
$('commit').onclick = async () => {
  if (deleting || !$('confirm').open || $('verify').value !== 'DELETE' || !pending.length) return;
  const chosen = pending.slice();
  pending = [];
  deleting = true;
  $('confirm').close();
  $('report').inert = true;
  const removed = new Set(), failed = new Set();
  try {
    if (await root.requestPermission({mode:'readwrite'}) !== 'granted') throw Error('Permission denied');
    for (const row of chosen) {
      status('Checking and deleting ' + (1 + removed.size + failed.size) + ' of ' + chosen.length + '…');
      try {
        await removeOriginal(root, originals.get(row));
        removed.add(row);
      } catch {
        failed.add(row);
      }
      originals.delete(row);
    }
    rows = rows.filter(row => !removed.has(row));
    status(removed.size + ' removed. ' + (failed.size ? failed.size + ' not removed. Rescan to retry.' : ''));
  } catch {
    status('No write permission. Nothing deleted.');
  } finally {
    deleting = false;
    $('report').inert = false;
    display(failed);
    $('heading').scrollIntoView({block:'nearest'});
  }
};

function ask(worker, data) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(fail, 120000);
    function fail() { clearTimeout(timer); reject(Error('Detector unavailable')); }
    worker.onerror = worker.onmessageerror = fail;
    worker.onmessage = event => {
      clearTimeout(timer);
      if (event.data === 'error') fail();
      else resolve(event.data);
    };
    worker.postMessage(data, Array.isArray(data) ? data.map(a => a.buffer) : []);
  });
}

async function inspect(item, decoder, worker) {
  const row = { path:item.path, level:'skipped' };
  let prepared;
  try {
    const file = item.file || await item.handle.getFile();
    if (file.size > LIMIT) return { ...row, reason:'Over 100 MiB' };
    const bytes = await file.arrayBuffer();
    if (root && item.handle?.remove && root.resolve && root.requestPermission) {
      const hash = await digest(bytes);
      originals.set(row, { ...item, size:file.size, modified:file.lastModified, hash });
    }
    const whole = /\.mp3$/i.test(item.path) ? mp3Seconds(bytes) : 0;
    const audio = await decoder.decodeAudioData(bytes);
    if (whole > audio.duration + 2) {
      row.reason = 'Only part of the file could be read. It may switch between stereo and mono';
      return row;
    }
    row.seconds = audio.duration;
    prepared = prepare(audio);
  } catch {
    row.reason = 'Unreadable file or unsupported browser codec';
    return row;
  }
  if (prepared.reason) {
    row.reason = prepared.reason;
    return row;
  }
  const scores = await ask(worker, prepared.clips);
  Object.assign(row, assess(scores), {times:prepared.times});
  return row;
}

async function scan(list, directory = null) {
  clear();
  stopped = partial = false;
  root = directory;
  $('intro').hidden = $('picker').hidden = true;
  $('progress').hidden = false;
  $('bar').removeAttribute('value');
  $('step').textContent = 'Finding music…';
  $('current').textContent = '';
  $('stop').disabled = false;
  let worker;
  try {
    const {entries, issues} = root ? await collect(root) : {entries:list, issues:[]};
    if (!entries.length) {
      status(issues.length ? 'Cannot read this folder. Try Choose files instead.' : 'No supported audio files found. Try another folder.');
      return;
    }
    if (stopped) return;
    entries.sort((a,b) => a.path.localeCompare(b.path));
    $('step').textContent = 'Loading Genuinote…';
    $('current').textContent = entries.length + ' files found · Downloading the local detector, not uploading audio.';
    worker = new Worker(new URL('./inference.js', import.meta.url), { type: 'module' });
    await ask(worker, 'load');
    const decoder = new OfflineAudioContext(1, 1, RATE);
    $('bar').max = entries.length;
    $('bar').value = 0;
    stamp = new Date().toLocaleString();
    for (const item of entries) {
      if (stopped) break;
      $('step').textContent = 'Checking ' + (rows.length + 1) + ' of ' + entries.length;
      $('current').textContent = item.path;
      const row = await inspect(item, decoder, worker);
      rows.push(row);
      $('bar').value = rows.length;
    }
    partial = rows.length !== entries.length || issues.length > 0;
    status([stopped ? 'Scan stopped.' : '', issues.length ? issues.length + ' folders could not be fully read.' : ''].join(' ').trim());
  } catch {
    partial = true;
    status('The detector could not finish. Check your connection, then retry with a current desktop browser.');
  } finally {
    worker?.terminate();
    $('progress').hidden = true;
    $('current').textContent = '';
    if (rows.length) display();
    else {
      originals.clear();
      root = null;
      $('intro').hidden = $('picker').hidden = false;
    }
  }
}

for (const id of ['directory', 'individual']) {
  $(id).onchange = e => {
    const entries = Array.from(e.target.files).filter(f => TYPES.test(f.name) && !f.name.startsWith('._'))
      .map(file => ({file, path:file.webkitRelativePath.split('/').slice(1).join('/') || file.name}));
    e.target.value = '';
    if (entries.length) scan(entries);
    else status('No audio files found in this selection.');
  };
}
$('folder').onclick = async () => {
  if (!window.showDirectoryPicker) return $('directory').click();
  try {
    const directory = await window.showDirectoryPicker({mode:'read'});
    await scan(null, directory);
  } catch (e) {
    if (e.name !== 'AbortError') status('Could not access that folder. Try Choose files for a read-only scan.');
  }
};
$('individual').accept = '.mp3,.wav,.flac,.m4a,.aac,.ogg,.oga,.opus,.aiff,.aif,.webm,.mp4,.alac,.wma,.ape,.wv,.mka';
$('files').onclick = () => $('individual').click();
$('folder').disabled = !window.showDirectoryPicker && !('webkitdirectory' in $('directory'));
$('files').disabled = false;
