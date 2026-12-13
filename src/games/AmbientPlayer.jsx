// Ambient sound: the engine (useAmbientSound) and the Listen page (ListenPlayer). They are split
// (2026-10-12 redesign) because the engine must outlive the page: GamesHub owns the hook, so sound
// keeps playing while she opens another activity, and only leaving the Rest tab stops it — the same
// lifetime the old always-visible pill had. Since 2026-10-09 rain, waves and piano are real recordings (user feedback:
// the synthesized tracks "are just samples"). The noise track stays synthesized, since a recording
// would sound no different, but it is now stereo pink noise (softNoise.js). Sources, licences and
// how the files are built: docs/AMBIENT_AUDIO_SOURCES.md and scripts/build-ambient-audio.py (all
// public domain). The files are NOT precached (vite.config.js's globPatterns has no mp3/webm), so
// they cost nothing at install; sw.js caches each one on first play, CacheFirst, like the yoga
// images. Until a file has been fetched once (first play while offline) the track falls back to its
// synthesized version below, so a tap is never silent.
//
// Resource budget (2026-10-09 optimisation pass): Opus first, about half the bytes of the MP3s;
// one decoded track held in memory at a time; the AudioContext is suspended while nothing plays
// and closed on unmount; 'playback' latency so the audio thread wakes less often.
import { useRef, useState, useCallback, useEffect } from 'react';
import { ambientTracks } from './gamesContent.jsx';
import { softNoiseChannel } from './softNoise.js';
import { IcoPlay, IcoPause, IcoSkipNext, IcoSkipPrev, IcoHeart } from '../icons.jsx';
import { t } from '../i18n.js';

// 2026-07-10 realism rework (user feedback: "the soundtracks are not real"). Each track is
// still ~stock Web Audio nodes, zero shipped files — but layered instead of a single filtered
// hiss: rain = hiss + low rumble + randomly scheduled pitch-dropping droplet plinks; waves
// (new) = low noise with a slow LFO swelling both loudness and filter cutoff; drone = two
// slightly detuned sines (slow acoustic beating) over a quiet noise floor. White noise stays
// plain white noise — that one is supposed to sound like that.
// buildGraph returns { gain, stop } — stop() tears down every source/LFO/droplet timer, so the
// caller doesn't need to know each track's internals.
function makeNoise(ctx) {
  const bufferSize = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  return src;
}

// Random droplet plinks for the rain track — each a short pitch-dropping sine, randomized in
// pitch/level/timing so no two seconds of rain sound alike. Returns a cancel function.
function scheduleDrops(ctx, out) {
  let stopped = false;
  let timer = null;
  const drop = () => {
    if (stopped) return;
    const t = ctx.currentTime;
    const f = 1100 + Math.random() * 2100;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 0.45, t + 0.045);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05 + Math.random() * 0.06, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
    o.connect(g); g.connect(out);
    o.start(t); o.stop(t + 0.07);
    timer = setTimeout(drop, 70 + Math.random() * 320);
  };
  drop();
  return () => { stopped = true; if (timer) clearTimeout(timer); };
}

const SOFT_NOISE_SECONDS = 12;
const SOFT_NOISE_CROSSFADE_SECONDS = 0.5;
// One buffer per AudioContext: generating 12 s of stereo takes a few ms, and replaying a track
// should not cost even that.
const softNoiseBuffers = new WeakMap();

function softNoiseBuffer(ctx) {
  if (softNoiseBuffers.has(ctx)) return softNoiseBuffers.get(ctx);
  const loopLength = Math.round(ctx.sampleRate * SOFT_NOISE_SECONDS);
  const crossfadeLength = Math.round(ctx.sampleRate * SOFT_NOISE_CROSSFADE_SECONDS);
  const buffer = ctx.createBuffer(2, loopLength, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) buffer.copyToChannel(softNoiseChannel({ loopLength, crossfadeLength }), ch);
  softNoiseBuffers.set(ctx, buffer);
  return buffer;
}

// The 'noise' track: stereo pink noise, see softNoise.js for every choice behind it.
function buildSoftNoise(ctx) {
  const gain = ctx.createGain();
  gain.connect(ctx.destination);
  const src = ctx.createBufferSource();
  src.buffer = softNoiseBuffer(ctx);
  src.loop = true;
  src.connect(gain);
  src.start();
  return { gain, stop() { try { src.stop(); } catch { /* already stopped */ } } };
}

function buildGraph(ctx, trackId) {
  if (trackId === 'noise') return buildSoftNoise(ctx);
  const gain = ctx.createGain();          // master volume node (caller sets .gain)
  gain.connect(ctx.destination);
  const stops = [];
  const noise = makeNoise(ctx);
  const filter = ctx.createBiquadFilter();
  noise.connect(filter);
  filter.connect(gain);

  if (trackId === 'rain') {
    // hiss layer (the "sheet" of rain) + low rumble + droplets
    filter.type = 'bandpass'; filter.frequency.value = 4200; filter.Q.value = 0.4;
    const rumble = makeNoise(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 0.3;
    const rg = ctx.createGain(); rg.gain.value = 0.45;
    rumble.connect(lp); lp.connect(rg); rg.connect(gain);
    rumble.start();
    stops.push(() => rumble.stop());
    stops.push(scheduleDrops(ctx, gain));
  } else if (trackId === 'waves') {
    // slow swell: one LFO modulates both loudness and filter cutoff (~7s per wave)
    filter.type = 'lowpass'; filter.frequency.value = 750; filter.Q.value = 0.6;
    const amp = ctx.createGain(); amp.gain.value = 0.55;
    filter.disconnect(); filter.connect(amp); amp.connect(gain);
    const lfo = ctx.createOscillator();
    lfo.type = 'sine'; lfo.frequency.value = 0.09;
    const ampDepth = ctx.createGain(); ampDepth.gain.value = 0.4;
    lfo.connect(ampDepth); ampDepth.connect(amp.gain);
    const freqDepth = ctx.createGain(); freqDepth.gain.value = 380;
    lfo.connect(freqDepth); freqDepth.connect(filter.frequency);
    lfo.start();
    stops.push(() => lfo.stop());
  } else { // 'drone': no longer a track of its own, only piano's offline fallback
    filter.type = 'lowpass'; filter.frequency.value = 300; filter.Q.value = 0.4;
    const nf = ctx.createGain(); nf.gain.value = 0.4; // noise floor quieter than the tone
    filter.disconnect(); filter.connect(nf); nf.connect(gain);
    // two slightly detuned sines → slow natural beating instead of a sterile single tone
    const osc = ctx.createOscillator();
    osc.type = 'sine'; osc.frequency.value = 110;
    const osc2 = ctx.createOscillator();
    osc2.type = 'sine'; osc2.frequency.value = 110.6;
    const og = ctx.createGain(); og.gain.value = 0.1;
    osc.connect(og); osc2.connect(og); og.connect(gain);
    osc.start(); osc2.start();
    stops.push(() => { osc.stop(); osc2.stop(); });
  }

  noise.start();
  stops.push(() => noise.stop());
  return {
    gain,
    stop() { stops.forEach(s => { try { s(); } catch { /* already stopped */ } }); },
  };
}

// Recorded tracks. Each looping file is built as [last loopPad s of the loop][the loop, loopLen s]
// [first loopPad s of the loop], so loopStart/loopEnd sit inside real audio and the jump is
// sample-continuous whether or not the browser trims the encoder delay (MP3 padding, Opus
// pre-skip: either shifts both points equally). loopEnd is loopPad + loopLen, never derived from buffer.duration: an untrimmed
// delay changes the duration but not the loop length. loopPad 0 = loop the whole file (piano is a
// complete piece with its own rest at the end, not a seamless bed).
//
// URLs are `new URL(literal, import.meta.url)` inside a function, not `import x from '*.mp3'`: Vite
// emits and hashes the file either way, but a static import breaks every esbuild-bundled test that
// reaches this module (no '.mp3' loader in their configs), and evaluating import.meta.url eagerly
// throws in those IIFE bundles. Called lazily, a test that taps play just gets the synth fallback.
//
// `sources` is tried in order. WebM/Opus first: every Android WebView and current desktop and iOS
// browsers decode it, at roughly half the size. MP3 is the fallback for older Safari. Piano is MP3
// only, because at its bitrate MP3 VBR came out the same size as Opus and plays everywhere. Every
// browser that can decode Opus fetches only the Opus file.
const FILE_TRACKS = {
  rain: {
    sources: [() => new URL('./assets/ambient-rain.webm', import.meta.url).href,
              () => new URL('./assets/ambient-rain.mp3', import.meta.url).href],
    loopPad: 0.25, loopLen: 77,
  },
  waves: {
    sources: [() => new URL('./assets/ambient-waves.webm', import.meta.url).href,
              () => new URL('./assets/ambient-waves.mp3', import.meta.url).href],
    loopPad: 0.25, loopLen: 72,
  },
  piano: {
    sources: [() => new URL('./assets/ambient-piano.mp3', import.meta.url).href],
    loopPad: 0, loopLen: 0,
  },
};
const SYNTH_FALLBACK = { rain: 'rain', waves: 'waves', piano: 'drone' };

// The callback form works in every browser; the promise form does not exist in older Safari.
function decode(ctx, data) {
  return new Promise((resolve, reject) => ctx.decodeAudioData(data, resolve, reject));
}

// Returns the first source this browser can both fetch and decode; throws the last failure.
async function loadBuffer(ctx, sources) {
  let lastError = new Error('ambient track has no sources');
  for (const source of sources) {
    try {
      const res = await fetch(source());
      if (!res.ok) throw new Error(`ambient track fetch failed: HTTP ${res.status}`);
      return await decode(ctx, await res.arrayBuffer());
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}

function playBuffer(ctx, buffer, { loopPad, loopLen }) {
  const gain = ctx.createGain();
  gain.connect(ctx.destination);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  if (loopLen > 0) {
    src.loopStart = loopPad;
    src.loopEnd = loopPad + loopLen;
  }
  src.connect(gain);
  src.start(0, loopPad);
  return { gain, stop() { try { src.stop(); } catch { /* already stopped */ } } };
}

// Returns the same { gain, stop } shape as buildGraph. A failed fetch/decode is not cached, so the
// next tap retries the recording.
//
// `cache` holds ONE decoded track, { id, buffer }. Decoded audio is raw 32-bit PCM at the device
// rate: about 35 MB for piano, 28 MB for waves and 15 MB for rain at 48 kHz. Keeping every track
// she has tried would hold ~80 MB on a low-end phone. Switching back re-decodes from the service
// worker's copy rather than downloading again.
async function startTrack(ctx, id, cache) {
  const file = FILE_TRACKS[id];
  if (!file) return buildGraph(ctx, id);
  try {
    if (cache.id !== id) {
      cache.id = null;
      cache.buffer = null; // release the previous track before decoding the next one
      cache.buffer = await loadBuffer(ctx, file.sources);
      cache.id = id;
    }
    return playBuffer(ctx, cache.buffer, file);
  } catch (err) {
    console.warn(`[ambient] ${id}: recording unavailable, playing the synthesized version`, err);
    return buildGraph(ctx, SYNTH_FALLBACK[id]);
  }
}

// The sound engine. Owned by GamesHub, not by the Listen page, so closing the page does not stop the
// sound. `volume` is applied live; `onTrackChange` reports what started playing.
function useAmbientSound({ volume, onTrackChange }) {
  const ctxRef = useRef(null);
  const graphRef = useRef(null);
  const decodedRef = useRef({ id: null, buffer: null });
  // Bumped by every play/stop/unmount, so a load that finishes after the user moved on is dropped.
  const requestRef = useRef(0);
  const volumeRef = useRef(volume);
  const [playing, setPlaying] = useState(false);

  const stopGraph = useCallback(() => {
    requestRef.current += 1;
    const g = graphRef.current;
    if (g) g.stop();
    graphRef.current = null;
  }, []);

  const play = useCallback(async (id) => {
    stopGraph();
    const request = requestRef.current;
    if (!ctxRef.current) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      // 'playback' lets the browser use larger render buffers: fewer audio-thread wake-ups and less
      // battery. Nothing here needs low latency.
      ctxRef.current = new AudioCtx({ latencyHint: 'playback' });
    }
    const ctx = ctxRef.current;
    if (ctx.state === 'suspended') ctx.resume();
    setPlaying(true);
    onTrackChange(id);
    const g = await startTrack(ctx, id, decodedRef.current);
    if (request !== requestRef.current) { g.stop(); return; }
    g.gain.gain.value = volumeRef.current;
    graphRef.current = g;
  }, [onTrackChange, stopGraph]);

  // A running AudioContext keeps the audio thread rendering silence; a suspended one costs nothing.
  // play() resumes it. A failed suspend only means the context keeps idling, so it is not an error.
  const stop = useCallback(() => {
    stopGraph();
    setPlaying(false);
    ctxRef.current?.suspend?.()?.catch?.(() => {});
  }, [stopGraph]);

  useEffect(() => {
    volumeRef.current = volume;
    if (graphRef.current) graphRef.current.gain.gain.value = volume;
  }, [volume]);

  // Unmount: stop, and close the context. Browsers cap how many AudioContexts a page may hold, and
  // closing releases the soft-noise buffer and the decoded track along with it.
  useEffect(() => () => {
    stopGraph();
    const ctx = ctxRef.current;
    ctxRef.current = null;
    decodedRef.current = { id: null, buffer: null };
    ctx?.close?.()?.catch?.(() => {});
  }, [stopGraph]);

  return { playing, play, stop };
}

// Hearted tracks first, then the rest, each group in catalogue order — so skipping lands on her
// favourites before anything else.
function orderTracks(tracks, favorites) {
  const isFavorite = track => favorites.includes(track.id);
  return [...tracks.filter(isFavorite), ...tracks.filter(track => !isFavorite(track))];
}

const PLAYER_ICON_SIZE = 22;

// The Listen page (the design mockup): tagline over a large title, a heart, then previous / play-pause
// / next. A volume slider sits under the controls: the mockup has none, but `ambient.volume` is a
// saved setting and noise over a phone speaker needs to go quieter than the system minimum allows.
function ListenPlayer({ sound, track, favorites, volume, onSelect, onToggleFavorite, onVolumeChange }) {
  const tracks = orderTracks(ambientTracks(), favorites);
  const index = Math.max(0, tracks.findIndex(item => item.id === track));
  const current = tracks[index];
  const isFavorite = favorites.includes(current.id);

  const select = (step) => {
    const next = tracks[(index + step + tracks.length) % tracks.length];
    if (sound.playing) sound.play(next.id);
    else onSelect(next.id);
  };

  return (
    <div className="listen-wrap">
      <div className="listen-meta">
        <div className="listen-text">
          <div className="listen-tagline">{current.tagline}</div>
          <div className="listen-title">{current.label}</div>
        </div>
        <button
          type="button"
          className={'listen-heart' + (isFavorite ? ' on' : '')}
          aria-pressed={isFavorite}
          aria-label={isFavorite ? t('ambientPlayer.favorite.remove') : t('ambientPlayer.favorite.add')}
          onClick={() => onToggleFavorite(current.id)}
        >
          <IcoHeart size={PLAYER_ICON_SIZE} />
        </button>
      </div>

      <div className="listen-controls">
        <button type="button" className="listen-skip" aria-label={t('ambientPlayer.skip.previous')} onClick={() => select(-1)}>
          <IcoSkipPrev size={PLAYER_ICON_SIZE} />
        </button>
        <button
          type="button"
          className="listen-toggle"
          aria-label={sound.playing ? t('ambientPlayer.toggle.stop') : t('ambientPlayer.toggle.play')}
          onClick={() => (sound.playing ? sound.stop() : sound.play(current.id))}
        >
          {sound.playing ? <IcoPause size={PLAYER_ICON_SIZE} /> : <IcoPlay size={PLAYER_ICON_SIZE} />}
        </button>
        <button type="button" className="listen-skip" aria-label={t('ambientPlayer.skip.next')} onClick={() => select(1)}>
          <IcoSkipNext size={PLAYER_ICON_SIZE} />
        </button>
      </div>

      <input
        type="range" min="0" max="1" step="0.05" value={volume}
        aria-label={t('ambientPlayer.volume.ariaLabel')}
        onChange={event => onVolumeChange(parseFloat(event.target.value))}
        className="listen-volume"
      />
    </div>
  );
}

export { useAmbientSound, ListenPlayer };
