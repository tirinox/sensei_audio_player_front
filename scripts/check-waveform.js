// node scripts/check-waveform.js: self-check of the cut helpers
import assert from 'node:assert/strict';
import {pickCut, splitText} from '../src/helpers/waveform.js';

const peaks = new Float32Array(300).fill(0.5);  // 3 s of speech
peaks.fill(0, 0, 20);  // leading padding: not a cut place
peaks.fill(0, 100, 110);  // short pause at 1.0-1.1 s
peaks.fill(0, 150, 200);  // long pause at 1.5-2.0 s
assert.deepEqual(pickCut(peaks, 0, 3000), {at: 1600, resume: 1900});
assert.deepEqual(pickCut(peaks, 0, 3000, 1150), {at: 1050, resume: 1050});  // snapped to the short pause
assert.deepEqual(pickCut(peaks, 0, 3000, 2500), {at: 2500, resume: 2500});
assert.deepEqual(pickCut(null, 0, 1000), {at: 500, resume: 500});

assert.deepEqual(splitText('[日本](にほん)です', 2), ['[日本](にほん)', 'です']);
assert.deepEqual(splitText('はい。そうです。'), ['はい。', 'そうです。']);
assert.deepEqual(splitText('abc', 0), ['', 'abc']);
console.log('ok');
