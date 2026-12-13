// The noise track's generator (src/games/softNoise.js). Each vector pins one of the reasons the
// track was rebuilt on 2026-10-09: it loops without a click, it is pink rather than white, its two
// channels are independent, and it is as loud as the recordings.
const test = require('node:test');
const assert = require('node:assert/strict');

let M;
const load = async () => (M ??= await import('../src/games/softNoise.js'));

// Seeded PRNG (mulberry32) keeps the statistics below deterministic.
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
const LOOP = 8192;
const XFADE = 1024;
const channel = (S, seed) => S.softNoiseChannel({ loopLength: LOOP, crossfadeLength: XFADE, random: seeded(seed) });
const rms = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);

test('the loop seam is no bigger a step than any other pair of neighbouring samples', async () => {
  const S = await load();
  // Without the crossfade the seam joins two unrelated points of a low-pass process and its mean
  // step is about twice the interior one. With it, sample [LOOP-1] -> [0] is one contiguous step
  // of the raw stream, so the two means agree within sampling noise over 300 seeds.
  let seam = 0, interior = 0;
  const SEEDS = 300;
  for (let s = 1; s <= SEEDS; s++) {
    const x = channel(S, s);
    seam += Math.abs(x[LOOP - 1] - x[0]);
    interior += Math.abs(x[LOOP / 2] - x[LOOP / 2 + 1]);
  }
  assert.ok(seam / interior < 1.3, `seam step is ${(seam / interior).toFixed(2)}x the interior step: the loop clicks`);
});

test('it is pink, not white: much less of its energy is in sample-to-sample change', async () => {
  const S = await load();
  // For white noise var(diff)/var(x) = 2. For pink noise it is far lower, because the energy sits in
  // the low octaves, where neighbouring samples are close. 0.8 separates the two with a wide margin.
  const x = channel(S, 7);
  const d = x.slice(1).map((v, i) => v - x[i]);
  const ratio = (rms(d) / rms(x)) ** 2;
  assert.ok(ratio < 0.8, `var(diff)/var(x) = ${ratio.toFixed(2)}; white noise is 2`);
});

test('loudness matches the recordings (-21 dBFS RMS) and nothing clips', async () => {
  const S = await load();
  const x = channel(S, 3);
  assert.ok(Math.abs(20 * Math.log10(rms(x)) - -21) < 0.01);
  assert.ok(x.every((v) => Math.abs(v) < 1));
});

test('two channels from independent draws are decorrelated (the stereo spread)', async () => {
  const S = await load();
  const l = channel(S, 11), r = channel(S, 12);
  const corr = l.reduce((s, v, i) => s + v * r[i], 0) / (LOOP * rms(l) * rms(r));
  assert.ok(Math.abs(corr) < 0.2, `L/R correlation ${corr.toFixed(2)}`);
});

test('bad lengths fail fast rather than returning a silent or broken buffer', async () => {
  const S = await load();
  assert.throws(() => S.softNoiseChannel({ loopLength: 100, crossfadeLength: 200 }), RangeError);
  assert.throws(() => S.softNoiseChannel({ loopLength: 0, crossfadeLength: 0 }), RangeError);
});
