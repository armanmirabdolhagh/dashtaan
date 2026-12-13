#!/usr/bin/env python3
"""Rebuild the Rest tab's ambient recordings in src/games/assets/ from their public-domain sources.

Usage:  python3 scripts/build-ambient-audio.py [--work DIR]
Needs:  ffmpeg (with libopus + libmp3lame), numpy, network access to upload.wikimedia.org.

Sources, licences and the reasoning behind every number: docs/AMBIENT_AUDIO_SOURCES.md.
AmbientPlayer.jsx's FILE_TRACKS must keep the same loopPad/loopLen as LOOP_PAD_S/loopLen here.
"""
import argparse
import pathlib
import subprocess
import urllib.request

import numpy as np

COMMONS = 'https://upload.wikimedia.org/wikipedia/commons/'
USER_AGENT = 'DashtanDev/1.0 (build-ambient-audio)'
SAMPLE_RATE = 44100
LOOP_PAD_S = 0.25          # each seamless loop carries this much of its own tail before / head after
TARGET_RMS_DBFS = -21.0    # every track, and softNoise.js, sit at the same loudness
PEAK_CEILING_DBFS = -1.0
ASSETS = pathlib.Path(__file__).resolve().parent.parent / 'src' / 'games' / 'assets'

# kind 'loop': seamless bed. kind 'piece': a whole piece with a rest before it repeats.
# encodes: (extension, ffmpeg codec args). The first is what browsers try first.
TRACKS = {
    'rain': dict(source='4/41/Rain_against_the_window.ogg', kind='loop', channels=1,
                 start=0.5, loop_len=77, crossfade=3,
                 encodes=[('webm', ['-c:a', 'libopus', '-b:a', '40k']),
                          ('mp3', ['-c:a', 'libmp3lame', '-q:a', '5'])]),
    'waves': dict(source='1/1f/Waves.ogg', kind='loop', channels=2,
                  start=10, loop_len=72, crossfade=4,
                  encodes=[('webm', ['-c:a', 'libopus', '-b:a', '56k']),
                           ('mp3', ['-c:a', 'libmp3lame', '-b:a', '96k'])]),
    'piano': dict(source='9/90/Erik_Satie_-_gymnopedies_-_la_1_ere._lent_et_douloureux.ogg',
                  kind='piece', channels=1,
                  encodes=[('mp3', ['-c:a', 'libmp3lame', '-q:a', '5'])]),
}
OPUS_ARGS = ['-vbr', 'on', '-compression_level', '10', '-application', 'audio', '-f', 'webm']


def download(source, work):
    path = work / pathlib.Path(source).name
    if not path.exists():
        request = urllib.request.Request(COMMONS + source, headers={'User-Agent': USER_AGENT})
        path.write_bytes(urllib.request.urlopen(request, timeout=120).read())
    return path


def decode(path, channels):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', str(channels),
                          '-ar', str(SAMPLE_RATE), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, channels).astype(np.float64)


def seamless_loop(audio, start_s, loop_s, crossfade_s):
    """[tail pad][loop][head pad]; the loop's own end crossfades (equal power) into its start."""
    n, k = int(loop_s * SAMPLE_RATE), int(crossfade_s * SAMPLE_RATE)
    segment = audio[int(start_s * SAMPLE_RATE):][:n + k]
    if len(segment) != n + k:
        raise ValueError('source too short for the requested loop')
    loop = segment[:n].copy()
    phase = np.linspace(0, np.pi / 2, k)[:, None]
    loop[:k] = segment[:k] * np.sin(phase) + segment[n:n + k] * np.cos(phase)
    pad = int(LOOP_PAD_S * SAMPLE_RATE)
    return np.vstack([loop[-pad:], loop, loop[:pad]])


def whole_piece(audio):
    """Trailing silence trimmed, short fade-in, 1.2 s fade-out, then 1.5 s of rest."""
    loudest = np.abs(audio).max(axis=1)
    end = np.nonzero(loudest > 10 ** (-50 / 20))[0][-1] + int(0.3 * SAMPLE_RATE)
    piece = audio[:end].copy()
    fade_in, fade_out = int(0.02 * SAMPLE_RATE), int(1.2 * SAMPLE_RATE)
    piece[:fade_in] *= np.linspace(0, 1, fade_in)[:, None]
    piece[-fade_out:] *= (np.linspace(1, 0, fade_out) ** 2)[:, None]
    return np.vstack([piece, np.zeros((int(1.5 * SAMPLE_RATE), audio.shape[1]))])


def match_loudness(audio):
    gain = 10 ** (TARGET_RMS_DBFS / 20) / np.sqrt(np.mean(audio ** 2))
    gain = min(gain, 10 ** (PEAK_CEILING_DBFS / 20) / np.abs(audio).max())
    return audio * gain


def write_master(audio, path):
    pcm = (np.clip(audio, -1, 1) * 32767).astype('<i2')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SAMPLE_RATE),
                    '-ac', str(audio.shape[1]), '-i', '-', str(path)],
                   input=pcm.tobytes(), check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--work', default='/tmp/dashtan-ambient', help='download/master cache dir')
    work = pathlib.Path(parser.parse_args().work)
    work.mkdir(parents=True, exist_ok=True)
    for track_id, spec in TRACKS.items():
        audio = decode(download(spec['source'], work), spec['channels'])
        if spec['kind'] == 'loop':
            audio = seamless_loop(audio, spec['start'], spec['loop_len'], spec['crossfade'])
        else:
            audio = whole_piece(audio)
        master = work / f'{track_id}.wav'
        write_master(match_loudness(audio), master)
        for extension, codec in spec['encodes']:
            out = ASSETS / f'ambient-{track_id}.{extension}'
            extra = OPUS_ARGS if extension == 'webm' else []
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(master), *codec, *extra, str(out)],
                           check=True)
            print(f'{out.name}: {out.stat().st_size // 1024} KiB')


if __name__ == '__main__':
    main()
