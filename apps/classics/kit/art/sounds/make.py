# Makes every sound in this folder from nothing: no recordings. A sound is what
# is struck (a board, a coin, a marimba bar), how it is struck, and a small room.
#
#   blender/run kit/art/sounds/make.py              all of them
#   blender/run kit/art/sounds/make.py place tick   only these
#
# Needs numpy and ffmpeg. skin.json says what each sound is; the names here are
# the names there. Every number below is a real one where it can be (metres,
# seconds, hertz, pascals, kilograms), so that a change does what it would do.
import json
import subprocess
import sys
import zlib
from pathlib import Path

import numpy as np

HERE = Path(__file__).parent
SR = 44100
AIR = 343.0
TAU = 2 * np.pi


# ---- What things are made of: stiffness along and across the grain, density, loss ----

WALNUT = (11.5e9, 1.2e9, 640, 0.020)
KAYA = (9.5e9, 0.9e9, 530, 0.022)
OAK = (12e9, 1.4e9, 720, 0.030)
PLASTIC = (2.6e9, 2.6e9, 1050, 0.030)
CARD = (6e9, 3e9, 950, 0.060)


def plate(stuff, size, hit, hold=0.03, top=10000.0, ear=(0.06, -0.42, 0.48)):
    """The modes of a flat thing `size` metres long, wide and thick, struck at `hit`
    (0 to 1 along and across), as heard by somebody sitting at it."""
    along, across, heavy, loss = stuff
    a, b, h = size
    m, n = (g.ravel() for g in np.meshgrid(np.arange(1, 64), np.arange(1, 64)))
    kx, ky = np.pi * m / a, np.pi * n / b
    dx, dy = along * h**3 / 12, across * h**3 / 12
    w = np.sqrt((dx * kx**4 + 2 * np.sqrt(dx * dy) * kx**2 * ky**2 + dy * ky**4) / (heavy * h))
    # Thick things shear as well as bend, which lowers the high modes.
    w /= np.sqrt(1 + 1.2 * (kx**2 + ky**2) * h**2)
    keep = w < TAU * top
    m, n, w = m[keep], n[keep], w[keep]
    # What reaches the ear is the sum over the whole surface, near parts first.
    x, y = (g.ravel() for g in np.meshgrid((np.arange(96) + 0.5) / 96, (np.arange(96) + 0.5) / 96))
    far = np.sqrt((x * a - a / 2 - ear[0]) ** 2 + (y * b - b / 2 - ear[1]) ** 2 + ear[2] ** 2)
    late = far - far.min()
    heard = np.array([np.sum(np.sin(np.pi * mi * x) * np.sin(np.pi * ni * y) * np.exp(-1j * wi / AIR * late) / far) for mi, ni, wi in zip(m, n, w)])
    size_of = heard * w * np.sin(np.pi * m * hit[0]) * np.sin(np.pi * n * hit[1])
    # Lost inside, to the air, and to whatever it stands on.
    fade = 1 / (w / 2 * loss + AIR * 1.2 / (heavy * h) + 1 / hold)
    return w / TAU, fade, size_of


def tuned(note, partials, fades, sizes, split=0.0, twin=0.4):
    """A bar, tine or bell by its partials. `split` is how far each is from its twin,
    in parts of its pitch: nothing made by hand is perfectly even, so bells shimmer.
    `twin` is the twin's share of the sound. Keep it small for what rings longer than
    the two take to part and meet again, or it goes silent and swells back."""
    f, t, a = (np.array(v, float) for v in (partials, fades, sizes))
    f = f * note
    if split:
        f, t, a = np.r_[f * (1 - split / 2), f * (1 + split / 2)], np.r_[t, t * 0.9], np.r_[a * (1 - twin), a * twin]
    return f, t, a * np.exp(1j * -np.pi / 2)


def ring(modes, length):
    f, fade, a = modes
    t = np.arange(int(length * SR)) / SR
    ok = f < SR * 0.46
    return np.sum(np.abs(a[ok, None]) * np.exp(-t / fade[ok, None]) * np.cos(TAU * f[ok, None] * t + np.angle(a[ok, None])), axis=0)


# ---- How they are struck ----

def through(wave, by):
    n = len(wave) + len(by) - 1
    size = 1 << int(np.ceil(np.log2(n)))
    return np.fft.irfft(np.fft.rfft(wave, size) * np.fft.rfft(by, size), size)[:n]


def push(contact):
    """The force while two things touch for `contact` seconds. Soft things touch for
    longer, and so make a duller sound. They meet faster than they part: an even
    bump would leave some partials out altogether."""
    n = max(8, int(round(contact * SR * 24)))
    since = (np.arange(n) + 0.5) / n * 15
    fine = since**1.4 * np.exp(-since)
    fine = np.pad(fine, (0, -n % 8)).reshape(-1, 8).sum(axis=1)
    return fine / fine.sum()


def unit(wave):
    return wave / np.max(np.abs(wave))


def hit(modes, contact, length=0.35):
    return unit(through(ring(modes, length), push(contact)))


def click(contact, small=0.01):
    """The two things themselves, too small to ring: only the jerk is heard.
    `small` is their radius; below its own pitch a small thing moves little air."""
    wave = np.diff(np.pad(push(contact), (1, 64)))
    return unit(band(np.pad(wave, (32, 400)), AIR / TAU / small * 0.5, 16000, 1, 2)[32:])


def band(wave, low, high, steep_low=2, steep_high=2):
    # The silence after it keeps the end from being smeared into the start.
    n = len(wave) + 4096
    f = np.fft.rfftfreq(n, 1 / SR)
    f[0] = 1e-3
    return np.fft.irfft(np.fft.rfft(wave, n) / np.sqrt((1 + (low / f) ** (2 * steep_low)) * (1 + (f / high) ** (2 * steep_high))), n)[: len(wave)]


def shape(length, *points):
    """An envelope through (seconds, height) points, rounded so that it does not click."""
    n = int(length * SR)
    t, v = zip(*points)
    line = np.interp(np.arange(n) / SR, t, v)
    soft = np.hanning(int(0.004 * SR))
    return np.convolve(line, soft / soft.sum(), 'same')


def rough(rng, speed, grain, coarse=1.0):
    """Two things rubbing: a great many tiny knocks, more and harder the faster they go.
    `grain` is how many each second at full speed."""
    n = len(speed)
    knocks = (rng.random(n) < speed * grain / SR) * rng.gamma(0.6 / coarse, coarse, n) * rng.choice([-1, 1], n)
    return knocks * speed


class Take:
    """What the microphone hears: add things to it at their times."""

    def __init__(self, length, name):
        self.wave = np.zeros(int(length * SR))
        self.rng = np.random.default_rng(zlib.crc32(name.encode()))

    def add(self, wave, at=0.0, gain=1.0):
        start = int(at * SR)
        wave = wave[: len(self.wave) - start]
        self.wave[start : start + len(wave)] += wave * gain
        return self


def room(wave, wet):
    """A small furnished room: a few early echoes, then a short dull tail."""
    rng = np.random.default_rng(7)
    n = int(0.30 * SR)
    t = np.arange(n) / SR
    tail = band(rng.normal(size=n), 220, 5200, 1, 1) * np.exp(-t / 0.042) * np.clip(t / 0.006, 0, 1)
    tail += 0.7 * band(rng.normal(size=n), 220, 1400, 1, 1) * np.exp(-t / 0.06)
    tail *= 1 / np.sqrt(np.sum(tail**2))
    for at, size in ((0.0031, 0.5), (0.0058, -0.33), (0.0092, 0.36), (0.0127, 0.25), (0.0171, -0.24), (0.0236, 0.17)):
        tail[int(at * SR)] += size
    return wave + wet * band(through(wave, tail)[: len(wave)], 150, 6500, 1, 1)


# ---- The things on the table ----

def game_board(at=(0.29, 0.29)):
    return plate(WALNUT, (0.40, 0.40, 0.021), at, hold=0.022)


def table_top(at=(0.42, 0.33)):
    return plate(OAK, (1.3, 0.8, 0.028), at, hold=0.03, top=1800)


def playing_card(at=(0.2, 0.3)):
    return plate(CARD, (0.088, 0.063, 0.0003), at, hold=0.004, top=12000, ear=(0.02, -0.3, 0.45))


def disc():
    return plate(PLASTIC, (0.036, 0.036, 0.006), (0.3, 0.35), hold=0.005, top=14000)


def marimba(note, hold=1.0):
    """A rosewood bar over its tube. Cut so that its second partial is two octaves up."""
    long = 0.20 * (440 / note) ** 0.75 * hold
    # On a small speaker the second partial is most of the note, so it never dies at once.
    return tuned(note, [1, 1.0015, 2.61, 3.96, 9.6], [long, long * 0.6, 0.018, max(long * 0.20, 0.032), 0.009], [1, 0.25, 0.10, 0.90, 0.80])


def bar(note, soft=1.0, hold=1.0, wood=0.22, length=1.4):
    """One stroke with a yarn mallet: the bar, and the knock of the mallet itself.
    Low bars are played with softer mallets."""
    contact = 0.00058 * soft * (523 / note) ** 0.5
    wave = through(ring(marimba(note, hold), length), push(contact))
    knock = hit(plate(OAK, (0.30, 0.055, 0.02), (0.45, 0.4), hold=0.008, top=5000), contact, 0.08)
    wave = unit(wave)
    wave[: len(knock)] += knock * wood
    return wave


def tine(note, hold=1.0, length=1.2):
    """A thumb piano: a steel tine let go by the thumb, on a wooden box."""
    long = 0.26 * (523 / note) ** 0.6 * hold
    # The high partials are what says steel: without them it is a beep.
    wave = unit(through(ring(tuned(note, [1, 2.0, 5.42, 9.1], [long, long * 0.5, 0.090, 0.060], [1, 0.07, 1.10, 0.90], 0.0016), length), push(0.00022)))
    # A loose wire ring on the tine rattles once each swing, until the swing is too small to lift it.
    s = np.arange(len(wave)) / SR
    swing = np.sin(TAU * note * s) * np.exp(-s / long)
    wave += 0.20 * unit(band(np.maximum(0, swing - 0.30), 2600, 8000, 3, 2))
    box = hit(plate(WALNUT, (0.18, 0.13, 0.004), (0.5, 0.2), hold=0.012, top=5000), 0.0008, 0.1)
    wave[: len(box)] += box * 0.40
    return wave


# ---- The sounds ----

def place(t):
    # A piece never lands flat: one edge, then the other, then it is still.
    t.add(hit(game_board(), 0.00042))
    t.add(hit(game_board((0.33, 0.31)), 0.0007), 0.0125, 0.42)
    t.add(hit(game_board((0.31, 0.30)), 0.0009), 0.0270, 0.15)
    t.add(hit(table_top(), 0.0036), 0.001, 0.28)
    t.add(click(0.0003, 0.012), 0, 0.22)
    return room(t.wave, 0.20)


def stone(t):
    block = plate(KAYA, (0.45, 0.42, 0.058), (0.31, 0.36), hold=0.020, top=12000)
    t.add(hit(block, 0.00020))
    # Slate or shell is hard and small: its own ring is high and over at once.
    t.add(hit(tuned(6100, [1, 1.62, 2.1], [0.0032, 0.0022, 0.0015], [1, 0.6, 0.3], 0.02), 0.00008, 0.05), 0, 0.30)
    t.add(hit(block, 0.00035), 0.0085, 0.20)
    t.add(hit(table_top(), 0.0026), 0.001, 0.18)
    return room(t.wave, 0.22)


def slide(t):
    speed = shape(0.30, (0, 0), (0.03, 0.55), (0.11, 1), (0.19, 0.75), (0.255, 0), (0.30, 0))
    rub = unit(through(through(rough(t.rng, speed, 5200), ring(game_board((0.23, 0.29)), 0.12)), push(0.0004)))
    rub = unit(band(rub, 480, 4500, 2, 1))
    felt = unit(band(t.rng.normal(size=len(speed)), 500, 2600, 1, 1) * speed**1.5)
    t.add(rub, 0, 0.60).add(felt, 0, 0.20)
    t.add(hit(game_board((0.35, 0.29)), 0.0008), 0.258, 0.50)
    t.add(hit(table_top((0.55, 0.33)), 0.0035), 0.259, 0.20)
    return room(t.wave, 0.20)


def capture(t):
    # Wood against wood, then down where the other one stood.
    pieces = plate(WALNUT, (0.075, 0.030, 0.022), (0.3, 0.4), hold=0.007, top=14000)
    t.add(hit(pieces, 0.00022, 0.08), 0, 0.72).add(click(0.0002, 0.014), 0, 0.30)
    t.add(hit(game_board((0.29, 0.35)), 0.0005), 0.001, 0.30)
    t.add(hit(game_board((0.29, 0.31)), 0.00036), 0.062)
    t.add(hit(game_board((0.32, 0.34)), 0.0006), 0.0735, 0.40)
    t.add(hit(table_top(), 0.0032), 0.063, 0.38)
    t.add(click(0.00028, 0.012), 0.062, 0.25)
    return room(t.wave, 0.22)


def on_cloth(t, at, loud):
    # The flat slap of a card, and the air under it, on cloth.
    t.add(hit(playing_card((0.45, 0.4)), 0.0009, 0.06), at + 0.003, 0.75 * loud)
    slap = shape(0.12, (0, 0), (0.004, 1), (0.014, 0.45), (0.04, 0.12), (0.10, 0), (0.12, 0))
    t.add(unit(band(t.rng.normal(size=len(slap)), 260, 1900, 2, 1) * slap), at, 0.50 * loud)
    t.add(hit(table_top(), 0.0050), at + 0.005, 0.24 * loud)


def flip(t):
    # A corner let go by the thumb, over through the air, and down.
    air = shape(0.12, (0, 0), (0.05, 0.6), (0.085, 1), (0.105, 0), (0.12, 0))
    t.add(unit(band(t.rng.normal(size=len(air)), 700, 2600, 2, 1) * air**2), 0, 0.16)
    t.add(hit(playing_card((0.08, 0.1)), 0.0004, 0.06), 0.004, 0.55)
    on_cloth(t, 0.099, 0.9)
    return room(t.wave, 0.14)


def turn(t):
    # A disc tipped up on its edge, over, and flat on the board.
    t.add(hit(disc(), 0.00035, 0.05), 0, 0.30).add(hit(game_board((0.38, 0.33)), 0.0006), 0, 0.16)
    for when, spot, loud in ((0.080, (0.31, 0.29), 1.0), (0.0895, (0.33, 0.31), 0.35)):
        t.add(hit(game_board(spot), 0.0006), when, 0.70 * loud).add(hit(disc(), 0.0003, 0.05), when, 0.45 * loud)
    return room(t.wave, 0.18)


def card(t):
    # A little slide off the fingers, then down.
    speed = shape(0.09, (0, 0), (0.03, 0.8), (0.055, 1), (0.075, 0.2), (0.09, 0))
    t.add(unit(band(through(rough(t.rng, speed, 9000), ring(playing_card((0.1, 0.4)), 0.03)), 600, 3500, 1, 1)), 0, 0.26)
    on_cloth(t, 0.063, 1)
    return room(t.wave, 0.14)


def shuffle(t):
    # Two halves of a pack let go by the thumbs, a card at a time: slowly, then all at once.
    at = 0.0
    beats = []
    while at < 0.40:
        beats.append(at)
        at += (0.0155 - 0.0100 * min(1, at / 0.30)) * t.rng.uniform(0.72, 1.28)
    for when in beats:
        spot = (t.rng.uniform(0.05, 0.25), t.rng.uniform(0.2, 0.8))
        loud = np.interp(when, [0, 0.10, 0.30, 0.40], [0.35, 0.7, 1, 0.55]) * t.rng.uniform(0.6, 1)
        t.add(hit(playing_card(spot), t.rng.uniform(0.00025, 0.0006), 0.04), when, 0.42 * loud)
        t.add(hit(table_top(), 0.0024, 0.1), when, 0.04 * loud)
    # The pack pushed together, and squared on the table.
    speed = shape(0.15, (0, 0), (0.05, 1), (0.11, 0.8), (0.14, 0), (0.15, 0))
    t.add(unit(band(through(rough(t.rng, speed, 12000), ring(playing_card((0.3, 0.4)), 0.03)), 600, 4000, 1, 1)), 0.385, 0.24)
    t.add(hit(table_top(), 0.0024), 0.520, 0.60).add(hit(playing_card(), 0.0005, 0.05), 0.519, 0.40)
    return room(t.wave, 0.16)


def roll(t):
    # Dice against dice in a closed hand, which keeps the high part in.
    for when in (0.0, 0.027, 0.041, 0.079, 0.098, 0.113, 0.146, 0.163, 0.181):
        hollow = tuned(t.rng.uniform(1050, 1350), [1, 1.72, 2.6, 3.9], [0.0050, 0.0035, 0.0022, 0.0014], [1, 0.8, 0.6, 0.4])
        t.add(hit(hollow, 0.00030, 0.05), when + t.rng.uniform(0, 0.005), t.rng.uniform(0.16, 0.36))
    # Two dice on wood. Each bounce is sooner and softer than the last, and never on the same edge.
    for start, first, gap in ((0.232, 1.0, 0.098), (0.252, 0.8, 0.081)):
        when, loud = start, first
        while when < 0.56 and loud > 0.05:
            contact = 0.00016 * loud**-0.35 * t.rng.uniform(0.8, 1.3)
            spot = (t.rng.uniform(0.22, 0.42), t.rng.uniform(0.22, 0.38))
            t.add(hit(game_board(spot), contact * 1.8, 0.2), when, 0.75 * loud)
            t.add(click(contact, 0.008), when, 0.40 * loud * t.rng.uniform(0.7, 1.2))
            t.add(hit(table_top(), 0.0025, 0.2), when, 0.22 * loud)
            when += gap
            gap *= t.rng.uniform(0.58, 0.80)
            loud *= t.rng.uniform(0.55, 0.74)
    return room(t.wave, 0.20)


def tap(t):
    # A fingertip on the edge of the board.
    t.add(hit(plate(WALNUT, (0.24, 0.17, 0.010), (0.23, 0.29), hold=0.006, top=6000), 0.0010, 0.08))
    return room(t.wave, 0.10)


def begin(t):
    # The lid put back on the box of the game: one edge, then all of it, and the air pushed out.
    lid = lambda x, y: plate(WALNUT, (0.34, 0.25, 0.008), (x, y), hold=0.020, top=4000)
    t.add(hit(lid(0.12, 0.30), 0.0008), 0, 0.50)
    t.add(hit(lid(0.36, 0.40), 0.0010), 0.105, 0.90).add(hit(lid(0.80, 0.70), 0.0009), 0.112, 0.45)
    puff = shape(0.10, (0, 0), (0.012, 1), (0.04, 0.3), (0.09, 0), (0.10, 0))
    t.add(unit(band(t.rng.normal(size=len(puff)), 350, 1100, 2, 1) * puff), 0.095, 0.24)
    return room(t.wave, 0.18)


def good(t):
    t.add(bar(523.25), 0, 0.75).add(bar(659.26), 0.105, 1.0)
    return room(t.wave, 0.12)


def bad(t):
    # Dead strokes: the mallet stays on the bar and stops it. Neither note is in the key of the rest.
    t.add(bar(622.25, 1.0, 0.19, 0.80), 0, 0.85).add(bar(493.88, 1.0, 0.19, 0.80), 0.135, 1.0)
    return room(t.wave, 0.12)


def alert(t):
    # One note, twice, an octave above the first of `good`: the two can sound at the same
    # moment. They are in tune only if the page plays both at the same speed (kit/web/sound.ts).
    t.add(tine(1046.5, 0.6), 0, 0.85).add(tine(1046.5, 0.9), 0.210, 1.0)
    return room(t.wave, 0.12)


def win(t):
    for when, note, loud in ((0, 261.63, 0.62), (0.095, 329.63, 0.60), (0.190, 392.0, 0.66), (0.285, 523.25, 0.76)):
        t.add(bar(note, hold=1.1), when, loud)
    # The last chord, rolled as two hands would.
    for when, note, loud in ((0.470, 261.63, 0.55), (0.482, 392.0, 0.45), (0.493, 523.25, 0.55), (0.503, 659.26, 0.62), (0.512, 783.99, 0.70)):
        t.add(bar(note, hold=1.5), when, loud)
    t.add(tine(1046.5, 1.4), 0.520, 0.34)
    return room(t.wave, 0.15)


def lose(t):
    # The chord of `win` in the minor, coming down.
    for when, note, loud in ((0, 783.99, 0.62), (0.21, 622.25, 0.70), (0.45, 523.25, 0.80), (0.464, 392.0, 0.50)):
        t.add(bar(note, 1.3, 1.5), when, loud)
    return room(t.wave, 0.15)


def even(t):
    # An open fifth, twice: neither up nor down.
    for when, loud in ((0, 0.8), (0.30, 0.62)):
        t.add(bar(523.25, 1.2, 1.2), when, loud).add(bar(783.99, 1.2, 1.2), when + 0.009, loud * 0.7)
    return room(t.wave, 0.13)


def tick(t):
    # An escapement: the pallet drops on the wheel, then locks. Steel and brass, in a wooden case.
    case = plate(WALNUT, (0.19, 0.14, 0.007), (0.3, 0.4), hold=0.008, top=9000)
    wheel = tuned(3350, [1, 1.47, 2.18, 2.9], [0.006, 0.005, 0.0035, 0.002], [1, 0.7, 0.45, 0.25], 0.013)
    for when, loud in ((0, 0.42), (0.0068, 1.0), (0.0154, 0.22)):
        t.add(hit(wheel, 0.00012, 0.05), when, 0.70 * loud)
        t.add(hit(case, 0.00035, 0.1), when, 0.60 * loud)
    return room(t.wave, 0.16)


def pop(t):
    # A cork out of a small bottle: the air inside rings, higher as the neck opens.
    s = np.arange(int(0.12 * SR)) / SR
    pitch = 420 + 520 * (1 - np.exp(-s / 0.012))
    air = np.sin(TAU * np.cumsum(pitch) / SR) * np.exp(-s / 0.017) * np.clip(s / 0.0008, 0, 1)
    second = np.sin(TAU * np.cumsum(pitch * 2.35) / SR) * np.exp(-s / 0.006)
    puff = unit(band(t.rng.normal(size=len(s)), 500, 3600, 1, 1) * np.exp(-s / 0.007))
    t.add(air).add(second, 0, 0.22).add(puff, 0, 0.30).add(click(0.0003, 0.012), 0, 0.25)
    return room(t.wave, 0.20)


def chime(t):
    # Two small brass bars, a fourth apart, touched together with a wooden beater.
    for when, note, loud in ((0, 1567.98, 0.8), (0.011, 2093.0, 0.62)):
        metal = tuned(note, [1, 2.756, 5.404], [0.24, 0.10, 0.035], [1, 0.42, 0.24], 0.0030, 0.06)
        t.add(hit(metal, 0.00024, 0.8), when, loud)
        t.add(hit(plate(OAK, (0.2, 0.03, 0.012), (0.4, 0.4), hold=0.006, top=6000), 0.0006, 0.06), when, 0.12)
    return room(t.wave, 0.14)


def drop(t):
    # In at the top, against one wall and the other on the way, and down on the one below.
    wall = lambda x, y: plate(PLASTIC, (0.34, 0.26, 0.003), (x, y), hold=0.010, top=9000)
    for when, height, loud in ((0, 0.93, 0.34), (0.061, 0.78, 0.12), (0.108, 0.62, 0.15), (0.146, 0.46, 0.13), (0.181, 0.30, 0.17), (0.2300, 0.07, 1.0), (0.2790, 0.07, 0.36), (0.3050, 0.07, 0.14)):
        t.add(hit(wall(0.43 + t.rng.uniform(-0.02, 0.02), height), 0.00042 * loud**-0.2, 0.2), when, loud)
        t.add(hit(disc(), 0.00025, 0.05), when, loud * 0.55)
        t.add(click(0.00022, 0.015), when, loud * 0.16)
    t.add(hit(table_top(), 0.0030), 0.231, 0.35)
    return room(t.wave, 0.20)


def splash(t):
    # The slap on the water, the hole closing, then drops and bubbles.
    n = len(t.wave)
    s = np.arange(n) / SR
    slap = shape(0.60, (0, 0), (0.004, 1), (0.03, 0.42), (0.10, 0.16), (0.30, 0.03), (0.50, 0), (0.60, 0))[:n]
    spray = through(rough(t.rng, slap**0.5, 16000), push(0.0002))[:n]
    t.add(unit(band(spray * slap, 700, 5200, 1, 1)), 0, 0.62)
    t.add(unit(band(t.rng.normal(size=n), 250, 1500, 2, 1) * slap**1.6), 0, 0.50)

    def bubble(pitch, rise):
        # A bubble rings by its size, and higher as it nears the top.
        fade = 1 / (np.pi * pitch * (0.022 + 0.0011 * np.sqrt(pitch)))
        b = np.arange(int(min(0.25, fade * 7) * SR)) / SR
        return np.sin(TAU * np.cumsum(pitch * (1 + rise * b / fade)) / SR) * np.exp(-b / fade) * np.clip(b / 0.0015, 0, 1)

    t.add(bubble(310, 0.10), 0.055, 0.44).add(bubble(420, 0.12), 0.098, 0.28)
    for _ in range(46):
        pitch = 520 * (1 + t.rng.pareto(1.5))
        if pitch < 5200:
            when = 0.045 + t.rng.gamma(2.2, 0.060)
            if when < 0.48:
                t.add(bubble(pitch, t.rng.uniform(0.02, 0.16)), when, 0.34 * (600 / pitch) ** 0.5 * t.rng.uniform(0.3, 1) * np.exp(-when / 0.35))
    return room(t.wave, 0.20)


def thud(t):
    # Something heavy and soft. Its body is at 250 to 600 Hz: a phone has nothing lower.
    s = np.arange(int(0.30 * SR)) / SR
    t.add(unit(band(t.rng.normal(size=len(s)), 240, 620, 3, 2) * np.exp(-s / 0.045) * np.clip(s / 0.003, 0, 1)), 0, 0.80)
    t.add(np.sin(TAU * np.cumsum(72 + 34 * np.exp(-s / 0.02)) / SR) * np.exp(-s / 0.045) * np.clip(s / 0.008, 0, 1), 0, 0.18)
    t.add(hit(plate(OAK, (1.0, 0.7, 0.034), (0.42, 0.40), hold=0.045, top=1200), 0.0022, 0.4), 0, 0.35)
    t.add(hit(plate(OAK, (0.60, 0.40, 0.030), (0.42, 0.40), hold=0.050, top=1500), 0.0015), 0.006, 0.50)
    return room(t.wave, 0.18)


def coin(t):
    # A disc with a free edge has these partials, whatever its size.
    def silver(wide, thick):
        note = thick * np.sqrt(83e9 / (12 * 10300 * 0.87)) / (TAU * (wide / 2) ** 2)
        return tuned(note, [5.25, 9.08, 12.24, 20.5, 21.5], [0.070, 0.045, 0.040, 0.020, 0.016], [1, 0.42, 0.5, 0.2, 0.15], 0.006)

    big, small = silver(0.038, 0.0019), silver(0.032, 0.0018)
    # Each touch quiets what still rings, and starts it again.
    for when, stop, loud in ((0, 0.071, 1.0), (0.071, 0.112, 0.66), (0.112, 0.137, 0.42), (0.137, 0.152, 0.28), (0.152, 0.5, 0.20)):
        held = shape(0.4, (0, 1), (stop - when, 1), (stop - when + 0.005, 0.25), (0.4, 0.25))
        t.add(hit(big, 0.00012, 0.4)[: len(held)] * held, when, 0.50 * loud).add(hit(small, 0.00012, 0.4)[: len(held)] * held, when + 0.0006, 0.42 * loud)
        t.add(hit(game_board((0.29, 0.23)), 0.0005, 0.2), when, 0.42 * loud)
    return room(t.wave, 0.18)


# name: (what makes it, seconds, how loud). Loudness is the loudest 0.4 s in LUFS
# as a phone plays it, so that nothing is lost there. What happens often is
# quieter than what happens once.
SOUNDS = {
    'begin': (begin, 0.32, -29.5), 'place': (place, 0.20, -28), 'stone': (stone, 0.18, -28.5), 'slide': (slide, 0.40, -29),
    'capture': (capture, 0.28, -26.5), 'flip': (flip, 0.24, -29), 'turn': (turn, 0.20, -29.5), 'card': (card, 0.22, -29),
    'shuffle': (shuffle, 0.60, -26.5), 'roll': (roll, 0.60, -26.5), 'tap': (tap, 0.08, -35.5), 'good': (good, 0.58, -24.5),
    'bad': (bad, 0.42, -25.5), 'alert': (alert, 0.60, -24.5), 'win': (win, 1.70, -22.5), 'lose': (lose, 1.45, -24),
    'even': (even, 1.10, -24.5), 'tick': (tick, 0.10, -31.5), 'pop': (pop, 0.16, -27), 'chime': (chime, 0.70, -26),
    'drop': (drop, 0.44, -28), 'splash': (splash, 0.60, -26.5), 'thud': (thud, 0.34, -26.5), 'coin': (coin, 0.42, -27.5),
}
# One move can make two or three sounds at once, and the page adds them up as they are:
# the sums below are printed at the end, and must stay under -1 dB.
PEAK = 10 ** (-7 / 20)
TOGETHER = [
    ('place', 'capture'), ('stone', 'capture'), ('place', 'good'), ('place', 'capture', 'good'), ('place', 'good', 'alert'),
    ('capture', 'good', 'alert'), ('stone', 'turn'), ('place', 'turn'), ('card', 'flip'), ('card', 'good'), ('begin', 'shuffle'),
    ('roll', 'place'), ('drop', 'good'), ('capture', 'thud'), ('coin', 'good'),
]


def loudness(wave):
    """The loudest 0.4 s, in LUFS, weighed as the ear does (ITU-R BS.1770)."""
    wave = np.pad(wave, int(0.4 * SR))
    z = np.exp(-1j * TAU * np.fft.rfftfreq(len(wave), 1 / SR) / SR)

    def biquad(kind, f0, q, gain=0.0):
        k = np.tan(np.pi * f0 / SR)
        a0 = 1 + k / q + k * k
        a = 1 + 2 * (k * k - 1) / a0 * z + (1 - k / q + k * k) / a0 * z**2
        if kind == 'high':
            return (1 - 2 * z + z**2) / a
        v = 10 ** (gain / 20)
        b = v**0.4996667741545416
        return ((v + b * k / q + k * k) + 2 * (k * k - v) * z + (v - b * k / q + k * k) * z**2) / a0 / a

    ear = biquad('shelf', 1681.974450955533, 0.7071752369554196, 3.999843853973347) * biquad('high', 38.13547087602444, 0.5003270373238773)
    power = np.cumsum(np.fft.irfft(np.fft.rfft(wave) * ear, len(wave)) ** 2)
    n = int(0.4 * SR)
    return -0.691 + 10 * np.log10(np.max(power[n:] - power[:-n]) / n)


def on_phone(wave):
    """What a phone's speaker leaves of it."""
    return band(wave, 300, 20000, 3, 1)


def spread(wave):
    """The low part of a knock a millisecond or two after the high part: the ear cannot
    tell, and the peak is up to 4 dB lower."""
    n = len(wave) + 4096
    at = np.fft.rfftfreq(n, 1 / SR) / 700
    late = (1 - at**2 - 1j * at / 0.6) / (1 - at**2 + 1j * at / 0.6)
    return np.fft.irfft(np.fft.rfft(wave, n) * late**2, n)[: len(wave)]


def finish(wave, loud):
    """No rumble, an end that fades, and the loudness asked for, with room above the peak."""
    wave = spread(band(wave, 55, 15000, 2, 4))
    end = min(len(wave) // 3, int(0.25 * SR))
    wave[-end:] *= np.cos(np.linspace(0, np.pi / 2, end)) ** 2
    whole, gain = wave, 1.0
    for _ in range(6):
        wave = whole * gain
        # Only the very tip of a knock is rounded: it is over before the ear can tell.
        over = np.abs(wave) > PEAK * 0.7
        wave[over] = np.sign(wave[over]) * PEAK * (0.7 + 0.3 * np.tanh((np.abs(wave[over]) / PEAK - 0.7) / 0.3))
        gain *= 10 ** ((loud - loudness(on_phone(wave))) / 20)
    return wave


def save(name, wave):
    file = HERE / f'{name}.mp3'
    # A few silent samples first, so that the codec has nothing to smear forward.
    data = (np.pad(wave, (32, 0)) * 32767).round().astype('<i2').tobytes()
    subprocess.run(
        ['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '96k',
         '-id3v2_version', '0', '-write_id3v1', '0', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', str(file)],
        input=data, check=True)
    return file.stat().st_size


def heard(name):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(HERE / f'{name}.mp3'), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, '<f4').astype(float)


def decibels(wave):
    return 20 * np.log10(np.max(np.abs(wave)))


def loudest(names):
    """The highest peak of these sounds started together. The page plays each up to 4% faster or slower."""
    speeds = (0.96, 0.98, 1.0, 1.02, 1.04)
    waves = [[np.interp(np.arange(0, len(one), speed), np.arange(len(one)), one) for speed in speeds] for one in map(heard, names)]
    sums = [np.zeros(int(2 * SR))]
    for some in waves:
        sums = [total + np.pad(one, (0, len(total) - len(one))) for total in sums for one in some]
    return max(map(decibels, sums))


if __name__ == '__main__':
    said = json.loads((HERE / 'skin.json').read_text())['sounds']
    assert {f'{name}.mp3' for name in SOUNDS} == {one['file'] for one in said.values()}, 'skin.json and SOUNDS name different sounds'
    for name in sys.argv[1:] or SOUNDS:
        make, length, loud = SOUNDS[name]
        wave = finish(make(Take(length, name)), loud)
        size = save(name, wave)
        print(f'{name:8} {length:.2f} s  {size / 1024:4.1f} KB  {loudness(wave):6.1f} LUFS  {loudness(on_phone(wave)):6.1f} on a phone  peak {decibels(wave):5.1f} dB')
    for names in TOGETHER:
        print(f"{' + '.join(names):24} peak {loudest(names):5.1f} dB")
