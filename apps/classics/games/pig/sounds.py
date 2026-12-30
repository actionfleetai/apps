"""Makes the sounds only Pig has, from nothing: blender/run games/pig/sounds.py

rise-1 to rise-6 are one struck bar of a marimba for each safe roll, higher as
there is more to lose. oink is the pig that rolled a one."""
import subprocess
from pathlib import Path

import numpy as np

OUT = Path(__file__).parent / 'art/meadow'
SR = 44100
chance = np.random.default_rng(7)


def save(name, wave):
    wave = wave / np.abs(wave).max() * 0.6
    # No click at either end.
    edge = int(0.004 * SR)
    wave[:edge] *= np.linspace(0, 1, edge)
    wave[-edge * 8:] *= np.linspace(1, 0, edge * 8)
    raw = (wave * 32767).astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', '80k', str(OUT / f'{name}.mp3')], input=raw, check=True)


def bar(note, length=0.7):
    """Rosewood over a tube: the ground note rings, the fourth and the tenth are gone soon."""
    t = np.arange(int(length * SR)) / SR
    tone = sum(size * np.sin(2 * np.pi * note * many * t) * np.exp(-t / fade) for many, size, fade in ((1, 1, 0.24), (3.93, 0.28, 0.07), (9.6, 0.1, 0.025)))
    knock = chance.normal(size=t.size) * np.exp(-t / 0.004) * 0.12
    return tone + knock


# D minor climbing, and the last step stays open.
for n, steps in enumerate((0, 3, 5, 7, 10, 13), 1):
    note = 293.66 * 2 ** (steps / 12)
    wave = bar(note)
    if n >= 4:
        # A second, softer stroke, like a heart that beats faster.
        late = int((0.2 - 0.02 * n) * SR)
        wave[late:] += 0.6 * bar(note)[:-late]
    save(f'rise-{n}', wave)


def grunt(length, high, low):
    """Rough pulses from the throat, through the hollows of a snout."""
    t = np.arange(int(length * SR)) / SR
    pitch = high + (low - high) * t / length + 9 * np.sin(2 * np.pi * 31 * t)
    phase = np.cumsum(pitch) / SR
    throat = (1 - phase % 1) ** 5 * (0.75 + 0.25 * chance.normal(size=t.size)) + 0.09 * chance.normal(size=t.size)
    spectrum, f = np.fft.rfft(throat - throat.mean(), SR), np.fft.rfftfreq(SR, 1 / SR)
    hollows = sum(size / (1 + ((f - at) / wide) ** 2) for at, wide, size in ((420, 90, 1), (1050, 160, 0.7), (2300, 300, 0.2)))
    wave = np.fft.irfft(spectrum * hollows, SR)[: t.size]
    return wave * np.sin(np.pi * np.minimum(t / length, 1) ** 0.6)


gap = np.zeros(int(0.05 * SR))
save('oink', np.concatenate([0.7 * grunt(0.13, 150, 175), gap, grunt(0.26, 190, 105)]))
