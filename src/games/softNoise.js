// The "White Noise" track's samples (2026-10-09, : "make this better too"). Pure, no Web Audio
// and no React, so it is tested directly (test/soft-noise.test.js).
//
// What changed from the original buildGraph branch, and why:
// - PINK, not white. White noise has equal power per Hz, so most of its energy sits in the top
//   octaves and it reads as hiss. Pink noise (−3 dB/octave, equal power per octave) is what "white
//   noise" sleep and focus apps actually ship. Brown noise was rejected: almost all of its energy is
//   below 200 Hz, which a phone speaker barely reproduces, so on the target device it is close to
//   silence.
// - STEREO, with two independent channels. Identical channels place the sound inside the head;
//   decorrelated ones spread it out in front of the listener.
// - 12 s instead of 2 s. A random buffer repeated every 2 s is "frozen noise", and the ear picks up
//   the repetition as a faint rhythmic texture.
// - A crossfaded seam. The pink filter is a set of leaky integrators, so the buffer's last sample
//   and its first do not join up, and a looped buffer would click once per loop.
// - Loudness matched to the recordings (−21 dBFS RMS, docs/AMBIENT_AUDIO_SOURCES.md). The old
//   track was about 8 dB louder than the others, which is a large part of why it sounded harsh.

const TARGET_RMS = 10 ** (-21 / 20);
// The slowest pole (0.99886) needs a few thousand samples to settle from a zero state. Without
// this warm-up the buffer would open with a low-frequency swell.
const WARMUP_SAMPLES = 8192;

// Paul Kellet's refined pink filter: within ±0.05 dB of −3 dB/octave above ~10 Hz.
function pinkSamples(length, random) {
  const out = new Float32Array(length);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = -WARMUP_SAMPLES; i < length; i++) {
    const white = random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
    b6 = white * 0.115926;
    if (i >= 0) out[i] = pink;
  }
  return out;
}

// One channel of `loopLength` samples that loops without a click. The extra `crossfadeLength`
// samples generated past the end fade out over the head with an equal-power curve, so sample
// [loopLength-1] runs straight into sample [0]: both come from the same continuous stretch.
// Equal-power is the right curve here because the two overlapping stretches are uncorrelated, so
// the power stays constant through the fade.
function softNoiseChannel({ loopLength, crossfadeLength, random = Math.random }) {
  if (!(loopLength > 0) || !(crossfadeLength > 0) || crossfadeLength > loopLength) {
    throw new RangeError(`softNoiseChannel: need 0 < crossfadeLength (${crossfadeLength}) <= loopLength (${loopLength})`);
  }
  const raw = pinkSamples(loopLength + crossfadeLength, random);
  const out = raw.slice(0, loopLength);
  for (let i = 0; i < crossfadeLength; i++) {
    const phase = (i / crossfadeLength) * (Math.PI / 2);
    out[i] = raw[i] * Math.sin(phase) + raw[loopLength + i] * Math.cos(phase);
  }
  let sumSquares = 0;
  for (let i = 0; i < loopLength; i++) sumSquares += out[i] * out[i];
  const gain = TARGET_RMS / Math.sqrt(sumSquares / loopLength);
  for (let i = 0; i < loopLength; i++) out[i] *= gain;
  return out;
}

export { softNoiseChannel, TARGET_RMS };
