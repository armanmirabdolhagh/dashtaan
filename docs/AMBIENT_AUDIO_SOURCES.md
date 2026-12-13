# Ambient audio sources

The Rest tab's ambient player ships three recordings in `src/games/assets/`. All three are
**public domain** on Wikimedia Commons, so the app owes no attribution and no licence notice. The
authors are credited here anyway. The noise track has no file. It is stereo pink noise generated on the device by `src/games/softNoise.js`, at the same loudness as the recordings.

| File | Source (Wikimedia Commons) | Author | Licence |
|---|---|---|---|
| `ambient-rain.mp3` | [File:Rain against the window.ogg](https://commons.wikimedia.org/wiki/File:Rain_against_the_window.ogg) | cori | Public domain |
| `ambient-waves.mp3` | [File:Waves.ogg](https://commons.wikimedia.org/wiki/File:Waves.ogg), shore of Lake Ontario | Dsw4 | Public domain |
| `ambient-piano.mp3` | [File:Erik Satie - gymnopedies - la 1 ere. lent et douloureux.ogg](https://commons.wikimedia.org/wiki/File:Erik_Satie_-_gymnopedies_-_la_1_ere._lent_et_douloureux.ogg), Satie, *Gymnopédie No. 1* (1888) | Robin Alciatore (performer) | Public domain |

Licences were read from each file's Commons metadata on 2026-10-09. Re-check the page before reusing
a file elsewhere: Commons licence tags are user-supplied.

## How the files were made

`scripts/build-ambient-audio.py` rebuilds every file from the Commons originals. It needs ffmpeg
(with libopus and libmp3lame), numpy and network access. Its constants are the record. In outline,
each source is decoded at 44.1 kHz and loudness-matched to about −21 dBFS RMS with a −1 dBFS peak
ceiling. `softNoise.js` targets the same level, so switching tracks doesn't jump in volume.

| Track | Shape | Shipped files (browsers try them in this order) |
|---|---|---|
| rain | mono, source 0.5 → 80.5 s, 77 s loop, 3 s crossfade | `ambient-rain.webm` Opus 40 kb/s (~335 KiB) · `ambient-rain.mp3` VBR q5 (~655 KiB) |
| waves | stereo, source 10 → 86 s (the steady section of a compilation that goes quiet near 110 s), 72 s loop, 4 s crossfade | `ambient-waves.webm` Opus 56 kb/s (~476 KiB) · `ambient-waves.mp3` 96 kb/s (~850 KiB) |
| piano | mono, the whole piece, trailing silence trimmed, 1.2 s fade-out + 1.5 s rest | `ambient-piano.mp3` VBR q5 (~1,016 KiB) |

A browser that decodes Opus (every Android WebView, current Chrome, Firefox and Safari) downloads
**~1.8 MiB in total**, against ~4.1 MiB for the first MP3-only version. Older Safari falls back to
the MP3s. Piano has no Opus file: at a transparent bitrate for solo piano, Opus came out the same
size as MP3 VBR, so a second copy would buy nothing. The Opus bitrates were picked by comparing
encodes against the master. Above 12 kHz, rain and waves lose nothing at these rates. Piano at
40 kb/s Opus band-limited it to 12 kHz, where the master's energy is about −61 dB, but MP3 won on
universality anyway.

The two seamless loops carry 0.25 s of their own tail before the loop and 0.25 s of their head after
it. `FILE_TRACKS` in `AmbientPlayer.jsx` sets `loopStart`/`loopEnd` inside that padding, which keeps
the seam clean whether or not the decoder strips the encoder delay (MP3 padding, Opus pre-skip). If
you change a loop's length, change `loopLen` in both the script and `FILE_TRACKS`. Checked in
Chromium on 2026-10-09: the step at the seam is smaller than the 99.9th-percentile sample step
elsewhere, for all four loop files.

## Runtime cost

Decoded audio is raw PCM at the device rate. At 48 kHz that is ~15 MB for rain, ~28 MB for waves
and ~35 MB for piano, so the player keeps **one** decoded track and drops it when she switches.
Switching back re-decodes from the service worker's copy instead of downloading again. The
AudioContext is created with `latencyHint: 'playback'`, suspended whenever nothing is playing, and
closed on unmount.
