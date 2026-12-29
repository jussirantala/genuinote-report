export const RATE = 32000;
export const SIZE = RATE * 10;
export const LIMIT = 100 * 1024 * 1024;
export const TYPES = /\.(mp3|wav|flac|m4a|aac|ogg|oga|opus|aiff?|webm|mp4|alac|wma|ape|wv|mka)$/i;
export const LABEL = { strong: 'Strong signal', possible: 'Possible signal', below: 'Below threshold', skipped: 'Not scored' };

export function starts(length) {
  // Unlike the reference's short-file fallback, require four distinct excerpts.
  if (length < 50 * RATE || length >= 600 * RATE) return [];
  const first = Math.floor(length / 10);
  const last = Math.floor(9 * length / 10) - SIZE;
  return Array.from({ length: 4 }, (_, i) => first + Math.floor((last - first) * i / 3));
}

export function prepare(buffer) {
  if (buffer.sampleRate !== RATE || buffer.numberOfChannels < 1) return { reason: 'Unsupported audio layout' };
  const positions = starts(buffer.length);
  if (!positions.length) return { reason: buffer.length < 50 * RATE ? 'Shorter than 50 seconds' : '10 minutes or longer' };
  const channels = Array.from({length: buffer.numberOfChannels}, (_, n) => buffer.getChannelData(n));
  const clips = [];
  for (const pos of positions) {
    const samples = new Float32Array(SIZE);
    let sum = 0;
    for (let i = 0; i < SIZE; i++) {
      let x = 0;
      for (const ch of channels) x += ch[pos + i];
      samples[i] = Math.max(-1, Math.min(1, x / channels.length));
      sum += samples[i] ** 2;
    }
    if (!Number.isFinite(sum) || sum / SIZE < 10 ** -6.5) return { reason: 'Quiet or invalid excerpt' };
    clips.push(samples);
  }
  return { clips, times: positions.map(n => n / RATE) };
}

export function level(x) {
  if (x > 1.744140625) return 'strong';
  if (x > 0.151611328125) return 'possible';
  return 'below';
}

export function assess(values) {
  if (values.length !== 4 || !values.every(Number.isFinite)) throw new Error('Invalid model result');
  const mean = values.reduce((a, b) => a + b, 0) / 4;
  return { level: level(mean), hits: values.filter(x => level(x) === 'strong').length };
}

export function time(seconds) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
}

export function csv(rows) {
  // Spreadsheet-safe text, including filenames that resemble formulas.
  function cell(value) {
    let s = String(value ?? '');
    if (/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/u.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  }
  return [['Relative path', 'Duration (s)', 'Genuinote signal (not proof)', 'Strong excerpts', 'Start times (s)', 'Not scored reason'],
    ...rows.map(r => [r.path, r.seconds?.toFixed(2), LABEL[r.level], r.hits, r.times?.join('; '), r.reason])]
    .map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
}
