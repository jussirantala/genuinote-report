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

const KBITS = [[8,16,24,32,40,48,56,64,80,96,112,128,144,160], [32,40,48,56,64,80,96,112,128,160,192,224,256,320]];

// How long an MP3 is by its frames. Browsers stop without an error where it switches between stereo and mono.
export function mp3Seconds(bytes) {
  const b = new Uint8Array(bytes);
  function frame(p) {
    if (b[p] !== 0xff || (b[p + 1] & 0xe6) !== 0xe2) return;
    const version = b[p + 1] >> 3 & 3, first = version === 3;
    const kbits = KBITS[+first][(b[p + 2] >> 4) - 1];
    const rate = [44100, 48000, 32000][b[p + 2] >> 2 & 3] / (first ? 1 : version === 2 ? 2 : 4);
    if (version === 1 || !kbits || !rate) return;
    return { size: Math.floor((first ? 144000 : 72000) * kbits / rate) + (b[p + 2] >> 1 & 1), seconds: (first ? 1152 : 576) / rate };
  }
  const tag = b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33;
  let p = tag ? 10 + (b[6] << 21 | b[7] << 14 | b[8] << 7 | b[9]) : 0, seconds = 0;
  while (p < b.length) {
    const f = frame(p);
    // A frame counts when another one follows it, or damaged bytes could look like one.
    if (f && (p + f.size >= b.length || frame(p + f.size))) {
      seconds += f.seconds;
      p += f.size;
    } else p++;
  }
  return seconds;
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
