import test from 'node:test';
import assert from 'node:assert/strict';
import { starts, SIZE, RATE, level, assess, prepare, csv, mp3Seconds } from '../web/analysis.js';
import { matches, digest, removeOriginal } from '../web/files.js';

test('four disjoint windows; no short tracks or mixes', () => {
  assert.deepEqual(starts(50*RATE), [5,15,25,35].map(x => x*RATE));
  for (const n of [50*RATE-1,600*RATE]) assert.deepEqual(starts(n), []);
  const s = starts(218*RATE+9);
  assert.equal(s.at(-1)+SIZE, Math.floor(0.9*(218*RATE+9)));
});

test('mean of four, strict cutoffs, no invalid outputs', () => {
  assert.equal(level(1.744140625),'possible');
  assert.equal(level(0.151611328125),'below');
  assert.equal(assess([2,2,2,2]).level,'strong');
  assert.deepEqual(assess([2,-1,-1,-1]),{level:'below',hits:1});
  assert.throws(() => assess([2,3,4,NaN]));
  assert.throws(() => assess([1]));
});

test('silence is not a negative result', () => {
  const b = {sampleRate:RATE, length:RATE*50, numberOfChannels:1, getChannelData:()=>new Float32Array(RATE*50)};
  assert.match(prepare(b).reason,/Quiet/);
});

test('search and signal apply together; CSV protects formula-like names', () => {
  const row = {path:'=mix,"A".mp3',level:'possible'};
  assert(matches(row,'possible','MIX'));
  assert(!matches(row,'strong','MIX'));
  assert(!matches(row,'all','zzz'));
  assert(csv([row]).includes(`"'=mix,""A"".mp3"`));
});

test('only the unchanged file at the reviewed location can be removed', async () => {
  let removed = 0;
  let bytes = new Uint8Array([1,2]);
  const handle = {kind:'file', name:'temp.wav', isSameEntry:async e=>e===handle,
    getFile:async()=>({size:2,lastModified:7,arrayBuffer:async()=>bytes}),
    remove:async opts=>{assert.equal(opts.recursive,false);removed++}};
  const root = {resolve:async()=>['sub','temp.wav']};
  const item = {handle,parent:{getFileHandle:async()=>handle},path:'sub/temp.wav',
    size:2,modified:7,hash:await digest(bytes)};
  await assert.rejects(removeOriginal(root,{...item,path:'other.wav'}));
  await assert.rejects(removeOriginal(root,{...item,modified:8}));
  bytes = new Uint8Array([2,1]);
  await assert.rejects(removeOriginal(root,item));
  assert.equal(removed,0);
  bytes = new Uint8Array([1,2]);
  await removeOriginal(root,item);
  assert.equal(removed,1);
});

test('an MP3 is as long as all its frames, also behind damage and a switch to mono', () => {
  // 128 kbit/s at 44.1 kHz: 417 bytes and 1152 samples each. The last byte of the header says stereo or mono.
  const frames = (n, mode) => Array.from({length:n}, () => [0xff,0xfb,0x90,mode,...Array(413).fill(0)]).flat();
  const tag = [0x49,0x44,0x33,4,0,0,0,0,0,8,0xff,0xfb,0x90,0,0xff,0xfb,0x90,0];
  const bytes = new Uint8Array([...tag,...frames(100,0),...Array(50).fill(0xff),...frames(200,0xc0)]).buffer;
  assert(Math.abs(mp3Seconds(bytes) - 300*1152/44100) < 0.03);
  assert.equal(mp3Seconds(new Uint8Array(1000).buffer), 0);
});
