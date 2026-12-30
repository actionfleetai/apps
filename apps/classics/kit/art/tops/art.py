"""Draws the table tops: blender/run kit/art/tops/art.py [felt-green sea …]

A top is flat and seen from straight above, so nothing here needs Blender: each is
a colour and a relief made of noise, lit from the top left, with numpy and Pillow
alone. `blender/run` is only the Python that has both.

Every top writes <pack>/table.webp and <pack>/skin.json, and is checked: under
110 KB, and its colours stand out from its lightest and its darkest place."""
import io
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

HOME = Path(__file__).resolve().parent
N = 1600
MOST = 110_000
Y, X = np.mgrid[0:N, 0:N].astype(np.float32)


# ---------- colour ----------


def linear(colour):
    """'#c8452f' as the light it stands for."""
    c = np.array([int(colour[n : n + 2], 16) / 255 for n in (1, 3, 5)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(np.float32)


def screen(light):
    light = np.clip(light, 0, 1)
    return np.where(light <= 0.0031308, light * 12.92, 1.055 * light ** (1 / 2.4) - 0.055)


def ramp(t, *colours):
    """From the first colour to the last as t goes from 0 to 1."""
    stops = np.stack([linear(c) for c in colours])
    at = np.linspace(0, 1, len(stops))
    return np.stack([np.interp(t, at, stops[:, k]) for k in range(3)], -1).astype(np.float32)


def mix(a, b, t):
    return a + (b - a) * np.asarray(t)[..., None]


def smooth(x, low, high):
    t = np.clip((x - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


# ---------- noise: every field has the mean 0 and the spread 1 ----------


def chance(seed):
    return np.random.default_rng([7, seed])


def _shaped(seed, shape):
    """White noise with its waves weighed by shape(across, down, both), in waves to a pixel."""
    fx, fy = np.meshgrid(np.fft.rfftfreq(N), np.fft.fftfreq(N))
    waves = np.fft.rfft2(chance(seed).standard_normal((N, N))) * shape(fx, fy)
    waves[0, 0] = 0
    field = np.fft.irfft2(waves, (N, N)).astype(np.float32)
    return field / field.std()


def noise(seed, wide, fine=2.0, slope=2.0, stretch=1.0, turn=0.0):
    """Clouds: `wide` pixels is the largest, `fine` the smallest; long by `stretch` along `turn`."""
    c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))

    def shape(fx, fy):
        f = np.hypot((fx * c + fy * s) * stretch, -fx * s + fy * c)
        return (1 + (f * wide) ** 2) ** (-slope / 2) * np.exp(-((f * fine) ** 2))

    return _shaped(seed, shape)


def ripple(seed, wave, turn, width=0.2, spread=14):
    """Waves of about one length and one way, that fork and end as waves in sand do."""

    def shape(fx, fy):
        f = np.hypot(fx, fy) + 1e-9
        way = np.degrees(np.arctan2(fy, fx)) - turn
        way = (way + 90) % 180 - 90
        return np.exp(-((np.log(f * wave) / width) ** 2) / 2 - (way / spread) ** 2 / 2)

    return _shaped(seed, shape)


def strands(seed, way, long, thick=1.2):
    """Fibres `long` pixels long that follow `way`, an angle for each pixel."""
    grain = noise(seed, thick * 2, thick, 0)
    c, s = np.cos(way), np.sin(way)
    total = np.zeros_like(grain)
    for sign in (1, -1):
        x, y = X.copy(), Y.copy()
        for k in range(long // 2):
            i, j = np.rint(y).astype(np.int32) % N, np.rint(x).astype(np.int32) % N
            total += grain[i, j] * (1 - 2 * k / long)
            x += sign * c[i, j]
            y += sign * s[i, j]
    total -= total.mean()
    return total / total.std()


def at(field, x, y):
    """The field at places between its pixels; it goes round at its edges, as all noise here does."""
    left, top = np.floor(x), np.floor(y)
    a, b = (x - left).astype(np.float32), (y - top).astype(np.float32)
    j, i = left.astype(np.int32) % N, top.astype(np.int32) % N
    k, l = (j + 1) % N, (i + 1) % N
    return (field[i, j] * (1 - a) + field[i, k] * a) * (1 - b) + (field[l, j] * (1 - a) + field[l, k] * a) * b


def beyond(field, line):
    """1 where the field is over the line and 0 where it is under, with an edge one pixel wide."""
    down, across = np.gradient(field)
    return np.clip((field - line) / (np.hypot(down, across) + 1e-6) + 0.5, 0, 1)


def relief(height, much):
    """How a surface of that height takes light from the top left: about 1."""
    slope = np.roll(height, -1, 0) - np.roll(height, 1, 0) + np.roll(height, -1, 1) - np.roll(height, 1, 1)
    return 1 + much * np.tanh(slope / (2 * slope.std())) * 1.6


def lamp(edge=0.6, wide=0.85, at=(0.34, 0.2)):
    """The pool of light: 1 at the top left, down to `edge` far from it."""
    d = np.hypot(X / N - at[0], (Y / N - at[1]) * 0.9) / wide
    return edge + (1 - edge) * np.exp(-1.5 * d * d)


def lit(colour, *lights):
    for light in lights:
        colour = colour * np.asarray(light)[..., None]
    return colour


# ---------- the tops ----------


def felt(colour, seed):
    """Baize: matted short fibres, brushed a little unevenly."""
    ways = [noise(seed + k, 90, 12, 1.5) * 1.3 + k * 1.05 for k in range(3)]
    fibre = sum(strands(seed + 10 + k, way, 26) for k, way in enumerate(ways)) / 1.7
    nap = noise(seed + 20, 420, 60, 2.2)
    tuft = noise(seed + 21, 26, 5, 1.4)
    tone = 1 + fibre * 0.06 + tuft * 0.022 + nap * 0.025
    # Loose hairs lie on top and catch the light.
    hairs = np.clip(strands(seed + 30, noise(seed + 31, 60, 14, 1.5) * 2.5, 44, 1.0) - 2.3, 0, 1.5)
    return lit(linear(colour) * np.ones((N, N, 3), np.float32), tone + hairs * 0.10, relief(fibre + tuft, 0.03), lamp(0.5))


def wood(colours, seed, planks, year, late, fibre, pores, porous=0.5, open_at=2.0, ray=0.0, apart=0.09, seam=0.4, edge=0.6):
    """A top glued from boards sawn flat from a log: the rings show as lines and long arches.
    `porous` is how much the pores keep to the spring wood, `open_at` how rare they are, `ray` how pale the ray flecks."""
    rng = chance(seed)
    hair = noise(seed + 1, 7, 1.2, 1.0, stretch=60)
    streak = noise(seed + 2, 60, 6, 1.6, stretch=22)
    # Pores are open lines along the fibre, some short and some long.
    fleck = noise(seed + 4, 1.6, 1.0, 0.3, stretch=22) + noise(seed + 7, 1.8, 1.05, 0.3, stretch=46) * 0.9
    # Two that touch would show as a blot: each keeps the rows beside it clear.
    fleck -= sum(np.roll(fleck, k, 0) for k in (-2, -1, 1, 2)) * 0.3
    fleck /= fleck.std()
    # How far along the board the end of each fibre lies from the line of its ring, in pixels.
    fray = noise(seed + 8, 30, 2.6, 1.5, stretch=6) * 2.2 + noise(seed + 9, 90, 14, 2.0, stretch=2) * 6
    # The fibres are not straight, and rings, hairs and pores all bend with them.
    bend = noise(seed + 3, 420, 90, 2.6, stretch=3.2) * 9 + noise(seed + 6, 120, 30, 2.4, stretch=3) * 1.6
    glow = noise(seed + 5, 190, 24, 1.8, stretch=0.35)
    # Rays lie across the rings: where the saw meets one along its side, it shows as a pale ribbon.
    ribbon = noise(seed + 10, 16, 2.4, 1.4, stretch=9, turn=5)
    t, line, shine = (np.zeros((N, N), np.float32) for _ in range(3))
    edges = np.linspace(0, N, planks + 1) + np.r_[0, rng.uniform(-0.12, 0.12, planks - 1), 0] * N / planks
    edges = edges.round().astype(int)
    # Light and dark boards take turns, more or less, so that each is seen to be one.
    tones = np.where(np.arange(planks) % 2, 1, -1) * rng.uniform(0.45, 1.0, planks) * apart
    for k, (top, end) in enumerate(zip(edges, edges[1:])):
        s = np.s_[top:end]
        high = end - top
        # Every board is from another place in the log.
        x, y = X[s] + rng.uniform(0, N), Y[s] + bend[s] + rng.uniform(0, N)
        own_hair, own_streak = at(hair, x, y), at(streak, x, y)
        # How far the saw passed from the heart of the log; it wanders along the board.
        side = 1 if k % 2 else -1
        far = (X[s] + at(fray, x, y)) / N
        heart = high * (0.5 + side * rng.uniform(0.05, 0.5)) + high * 0.1 * np.sin(far * rng.uniform(2, 4) + rng.uniform(0, 6))
        deep = high * (rng.uniform(0.2, 0.4) + rng.uniform(0.45, 0.8) * (far if rng.random() < 0.5 else 1 - far))
        # Between a circle and a corner: the arches come to a round point.
        around = (np.abs(Y[s] - top + bend[s] - heart) ** 1.6 + deep**1.6) ** (1 / 1.6)
        # Good years and bad ones, a few alike in a row.
        luck = rng.normal(0, 0.5, 400) + np.repeat(rng.normal(0, 0.4, 100), 4)
        widths = year * np.exp(np.clip(luck, -1.0, 1.0))
        ring = np.interp(around + 40, np.r_[0, np.cumsum(widths)], np.arange(401))
        number = np.clip(np.floor(ring).astype(int), 0, 398)
        along = ring - number
        width = widths[number]
        # A year darkens towards its end, some over a hair's breadth and some over half
        # their width; then the pale spring wood begins, within three or four pixels.
        down, across = np.gradient(around)
        soft = 3.6 * np.abs(down) + 7 * np.abs(across) + 0.4
        strong, reach = rng.uniform(0.2, 1.0, 400), np.minimum(rng.uniform(0.12, 0.45, 400), rng.uniform(4, 9, 400) / widths)

        def year_end(before, n):
            """How dark the wood is `before` the end of year n; past the end it is less than 0."""
            body = np.exp(-np.maximum(before, 0) / (reach[n] * widths[n]))
            return body * strong[n] * smooth(before, -soft * 0.55, soft * 0.55)

        dark = np.maximum(year_end((1 - along) * width, number), year_end(-along * width, np.maximum(number - 1, 0)))
        spring = np.exp(-((along * width / (0.36 * year + 0.12 * width)) ** 2))
        gate = open_at - (spring * 1.5 - 0.75) * porous
        t[s] = 0.32 + tones[k] + dark * late + smooth(at(fleck, x, y), gate, gate + 0.7) * pores
        t[s] += own_hair * fibre * 0.6 + own_streak * fibre
        shine[s] = smooth(at(ribbon, x, y), 1.8, 2.9) * ray * rng.uniform(0.3, 1)
        away = np.minimum(Y[s] - top, end - 1 - Y[s])
        line[s] = np.exp(-((away / 1.2) ** 2))
    colour = ramp(np.clip(t - shine, 0, 1), *colours)
    return lit(colour, 1 + glow * fibre * 0.15, 1 - line * seam, lamp(edge))


def walnut():
    return wood(('#85603f', '#65442b', '#412919', '#20120b'), 100, 5, 17, 0.36, 0.055, 0.2, porous=0.7, open_at=1.75, edge=0.58)


def oak():
    """Its spring wood is full of long open pores, and here and there a ray shows."""
    return wood(('#ece4d8', '#dcd0be', '#bba88e', '#806c53'), 200, 5, 15, 0.26, 0.04, 0.36, porous=1.4, open_at=1.4, ray=0.2, seam=0.3, edge=0.82)


def slate():
    """Split, not sawn: thin sheets broke away and left low ledges, each a few sheets deep."""
    lie = noise(300, 640, 130, 3.0, stretch=1.7, turn=24)
    apart = 0.05 + 0.05 * np.clip(noise(306, 160, 40, 2.2) + 0.6, 0, 3)
    levels = np.array([-1.5, -0.75, -0.1, 0.8, 1.45])
    tones = np.array([0.09, -0.11, 0.13, -0.10, 0.11])
    height, tone = np.zeros((N, N), np.float32), np.ones((N, N), np.float32)
    for sheet, deep in enumerate((3.2, 1.5, 1.0)):
        # Bending the places, not the height, makes an edge ragged without leaving crumbs beside it.
        torn = [noise(310 + 2 * sheet + k, 110, 5.5, 2.05) * 9.5 for k in (0, 1)]
        own = at(lie, X + torn[0], Y + torn[1]) - apart * sheet
        for level, change in zip(levels, tones):
            left = beyond(own, level)
            height += left * deep
            tone += left * change * (0.7, 0.2, 0.1)[sheet]
    rise = height - np.roll(height, (1, 1), (0, 1))
    lip = np.clip(rise, 0, 2.5) / 2.5
    # An edge that faces away keeps the light off a few pixels of the ledge below it.
    shade = np.zeros_like(height)
    for k in range(1, 8):
        shade = np.maximum(shade, np.clip(np.roll(height, (k, k), (0, 1)) - height - k * 0.7, 0, 1) * (1 - k * 0.07))
    # The grain in which it splits.
    grain = noise(302, 9, 1.1, 1.0, stretch=9, turn=24)
    scale = noise(301, 70, 5, 1.7, stretch=3, turn=24)
    rough = 0.6 + 0.5 * smooth(noise(307, 260, 40, 2), -1, 1.5)
    cloud = noise(303, 420, 40, 2.0, stretch=2.4, turn=24) * 0.03
    colour = mix(linear('#434b53'), linear('#4b4e55'), smooth(noise(304, 420, 90, 2.4), -1.4, 1.4))
    return lit(colour, tone + cloud + grain * rough * 0.045, relief(scale, 0.045), 1 + lip * 0.5, 1 - shade * 0.5, lamp(0.6))


def linen():
    """A plain weave, square to the table, each thread as thick as it was spun."""
    pitch = 8.0
    x = X / pitch + noise(400, 240, 40, 2.2) * 0.35
    y = Y / pitch + noise(401, 240, 40, 2.2) * 0.35
    i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    u, v = (x - i) * 2 - 1, (y - j) * 2 - 1
    over = (i + j) % 2 == 0
    # Down and across: thick places run along a thread.
    down = noise(402, 90, 3, 1.0, stretch=0.06)
    across = noise(403, 90, 3, 1.0, stretch=16)
    spun = chance(404).normal(0, 1, (2, 400))
    thread_down = 1 - 0.45 * np.abs(u) ** 2.4 - 0.12 * v * v
    thread_across = 1 - 0.45 * np.abs(v) ** 2.4 - 0.12 * u * u
    weave = np.where(over, thread_down, thread_across)
    tint = np.where(over, down * 0.6 + spun[0][i % 400] * 0.7, across * 0.6 + spun[1][j % 400] * 0.7)
    fold = noise(405, 700, 160, 2.6, stretch=2.2, turn=-38)
    colour = lit(linear('#e6dac3') * np.ones((N, N, 3), np.float32), 1 + (weave - weave.mean()) * 0.17 + tint * 0.02)
    return lit(colour, relief(fold, 0.022), lamp(0.78))


def night():
    """Deep blue suede by lamplight: a softer blue under the lamp, near black far from it, brushed by hand."""
    rng = chance(500)
    # Hairs too short to have a way of their own, in little tufts.
    nap = strands(505, noise(506, 24, 5, 1.2) * 1.5 + 0.6, 8, 1.0) * 0.8 + noise(503, 12, 2.2, 1.0) * 0.8
    fuzz, wander = noise(501, 22, 2.0, 1.2), noise(504, 260, 60, 2.2)
    # A hand has passed over it, over and over: each pass lays the nap one way, so it
    # is lighter or darker, hides part of the pass before, and fades where the hand lifts.
    lie = np.zeros((N, N), np.float32)
    for _ in range(110):
        cx, cy = rng.uniform(-100, N + 100, 2)
        turn, long, wide = math.radians(rng.normal(-34, 13)), rng.uniform(220, 480), rng.uniform(38, 80)
        x, y = X - cx, Y - cy
        u, v = x * math.cos(turn) + y * math.sin(turn), y * math.cos(turn) - x * math.sin(turn)
        v = v + u * u * rng.uniform(-0.0003, 0.0003) + wander * 7 + fuzz * 3.5
        here = smooth(wide - np.abs(v), -5, 13) * smooth(long - np.abs(u) + fuzz * 14, 0, long * 0.8)
        lie = lie + (rng.uniform(-1, 1) + v / wide * 0.35 - lie) * here * 0.85
    colour = ramp(lamp(0, 0.62, (0.24, 0.1)), '#090d1b', '#111930', '#1a233d', '#262d48', '#343650')
    return lit(colour, 1 + lie * 0.2 + nap * 0.095, relief(nap, 0.06))


def terrazzo():
    """Chips of marble in pale cement, ground flat and polished."""
    rng = chance(600)
    colours = ['#dfd9ce', '#d9d1c4', '#f1ece2', '#e6d8cb', '#d9dad3', '#e0cec1', '#d2d3cd', '#efe9de', '#d5ccc0', '#cfd3d1']
    odds = np.array([5, 4, 3.5, 3, 3, 1.6, 2, 3, 2, 1.2])
    times = 3
    cement = linear('#eae4d9')
    # The number of the chip at each place, 0 in the cement, and how much of the pixel it fills.
    number = Image.new('I', (N * times, N * times), 0)
    draw = ImageDraw.Draw(number)
    taken = np.zeros((N // 4, N // 4), bool)
    kinds = [0]
    for size, count in ((22, 260), (15, 900), (9, 2600), (5, 5200), (2.6, 7000)):
        for _ in range(count):
            r = size * rng.uniform(0.75, 1.35)
            cx, cy = rng.uniform(0, N, 2)
            top, left, reach = max(0, int((cy - r) / 4)), max(0, int((cx - r) / 4)), int(r / 2 + 1)
            place = taken[top : top + reach, left : left + reach]
            if place.any():
                continue
            place[:] = True
            # A broken stone: few corners, none of them even, and sides that are not quite straight.
            corners = rng.integers(5, 9)
            turns = (np.arange(corners) + rng.uniform(-0.32, 0.32, corners)) / corners * math.tau + rng.uniform(0, 6)
            far = r * rng.uniform(0.66, 1.0, corners)
            flat, lean = rng.uniform(0.6, 1), rng.uniform(0, 3.2)
            px, py = far * np.cos(turns), far * np.sin(turns) * flat
            steps = np.arange(corners * 4) / 4
            px, py = (np.interp(steps, np.arange(corners + 1), np.r_[p, p[0]]) + rng.normal(0, r * 0.022, corners * 4) for p in (px, py))
            points = np.stack([px * math.cos(lean) - py * math.sin(lean) + cx, px * math.sin(lean) + py * math.cos(lean) + cy], 1) * times
            draw.polygon([tuple(p) for p in points], fill=len(kinds))
            kinds.append(rng.choice(len(colours), p=odds / odds.sum()))
    number = np.asarray(number)
    stone = np.stack([linear(c) for c in colours])[kinds] * rng.uniform(0.96, 1.04, len(kinds))[:, None].astype(np.float32)
    stone[0] = cement
    # Each chip is cut from another place of the marble, turned its own way.
    cut = number[1::times, 1::times]
    turn = rng.uniform(0, math.tau, len(kinds))[cut]
    x = X * np.cos(turn) - Y * np.sin(turn) + rng.uniform(0, N, len(kinds))[cut]
    y = X * np.sin(turn) + Y * np.cos(turn) + rng.uniform(0, N, len(kinds))[cut]
    vein = np.exp(-((at(noise(602, 46, 3.5, 1.9, stretch=2.2), x, y) / 0.16) ** 2))
    cloud = at(noise(603, 26, 4, 1.8, stretch=1.8), x, y)
    colour = stone[number].reshape(N, times, N, times, 3).mean((1, 3))
    grit = noise(604, 4, 1.4, 0.5) * (cut == 0)
    return lit(colour, 1 + (cloud * 0.03 - vein * 0.15) * (cut > 0) + grit * 0.013, 1 + noise(601, 60, 6, 1.8) * 0.01, lamp(0.82))


def chalkboard():
    """Wiped with a dry cloth: long arcs of old chalk."""
    dust = 0
    for k, (cx, cy, much) in enumerate(((-300, 2300, 1.0), (2100, 2700, 0.8), (500, -1500, 0.6))):
        way = np.arctan2(Y - cy, X - cx) + math.pi / 2 + noise(700 + k, 500, 120, 2) * 0.1
        wiped = strands(710 + k, way, 150, 2.2)
        where = smooth(noise(720 + k, 420, 90, 2.2, stretch=2, turn=30 * k - 30), -1.6, 2.2)
        dust = dust + (1.0 + 0.4 * wiped) * where * much
    dust = dust + noise(730, 500, 60, 2) * 0.12 + 0.5
    colour = mix(linear('#26352f'), linear('#8fa096'), np.clip(dust, 0, 3) * 0.05)
    return lit(colour, 1 + noise(731, 5, 1.8, 0.6) * 0.022, lamp(0.58))


def sand():
    """What a light wind leaves: ripples that come and go, and every grain to be seen."""
    # A wave and the same wave a quarter later give the place within each ripple.
    fx, fy = np.meshgrid(np.fft.fftfreq(N), np.fft.fftfreq(N))
    f, way = np.hypot(fx, fy) + 1e-9, (np.degrees(np.arctan2(fy, fx)) - 66 + 180) % 360 - 180
    shape = np.exp(-((np.log(f * 62) / 0.17) ** 2) / 2 - (way / 10) ** 2 / 2)
    wave = np.fft.ifft2(np.fft.fft2(chance(800).standard_normal((N, N))) * shape)
    strong = np.abs(wave) / np.abs(wave).std()
    place = (np.angle(wave) / math.tau + noise(805, 60, 12, 1.8) * 0.022) % 1
    # The wind climbs slowly to a sharp crest, and the sand falls down the short lee side.
    lee = 0.24
    high = np.where(place < 1 - lee, (place / (1 - lee)) ** 1.25, 0.5 + 0.5 * np.cos(math.pi * np.clip((place - 1 + lee) / lee, 0, 1)))
    where = (smooth(noise(801, 620, 200, 2.4), -1.7, 1.4) * 0.7 + 0.3) * smooth(strong, 0.35, 1.6)
    down = np.where(place < 1 - lee, 0, np.sin(math.pi * np.clip((place - 1 + lee) / lee, 0, 1)) ** 0.8)
    colour = mix(linear('#d9c097'), linear('#e6d1ab'), 0.5 + (high - 0.5) * where)
    dune = noise(802, 800, 200, 2.6)
    fine, coarse = noise(803, 2, 1.0, 0.2), noise(806, 5, 2.1, 0.3)
    dark, pale = smooth(noise(804, 3, 1.4, 0.2), 2.5, 3.3), smooth(noise(807, 3, 1.4, 0.2), 2.6, 3.3)
    return lit(colour, 1 - down * where * 0.2, relief(dune, 0.02), 1 + fine * 0.05 + coarse * 0.028 - dark * 0.26 + pale * 0.16, lamp(0.82))


def sea():
    """Calm water from high above: a long swell, small waves on it, and the sun on those that face it."""
    height, broad = np.zeros((N, N), np.float32), 0
    # Each layer of waves is shorter, lower and less of one mind than the one before.
    for k, (wave, high, turn, spread) in enumerate(((360, 5.0, 60, 12), (130, 2.3, 74, 14), (62, 1.15, 86, 17), (30, 0.5, 70, 22), (14, 0.25, 82, 32))):
        gusts = 1 + 0.45 * np.clip(noise(910 + k, 420, 110, 2.2, stretch=1.8, turn=-15), -1.6, 1.6)
        height += ripple(900 + k, wave, turn, 0.26, spread) * high * (np.maximum(gusts, 0.7) if k else 1)
        if k == 2:
            broad = height.copy()
    # Water gathers at the crests, which makes them narrow and the hollows wide.
    down, across = np.gradient(broad)
    height = at(height, X + across * 9, Y + down * 9)
    down, across = np.gradient(height)
    towards = down + across
    t = 0.42 + np.tanh(towards / towards.std() * 0.6) * 0.15 + broad / broad.std() * 0.07 + noise(904, 800, 200, 2.4) * 0.05
    colour = ramp(np.clip(t, 0, 1), '#08212d', '#10394a', '#1b5364', '#2f7080')
    # A wave throws the sun at the eye only if it leans by just so much, and by more the farther off the sun is.
    off = np.hypot(X / N - 0.34, Y / N - 0.18)
    miss = np.hypot(across / across.std() - 0.5, down / down.std() - 1.35 - off * 1.7) / (0.22 + 0.26 * lamp(0, 0.5))
    glint = smooth(-miss, -1, -0.45)
    colour = mix(colour, linear('#9fd0cf'), glint * (0.12 + 0.35 * lamp(0, 0.6)))
    return lit(colour, lamp(0.6))


def paper():
    """Heavy drawing paper with a tooth, and the odd fibre."""
    tooth = ripple(1000, 11, 0, 0.42, 400)
    fibre = np.clip(strands(1001, noise(1002, 70, 20, 1.6) * 2.6, 40, 1.2) - 2.4, 0, 1.5)
    colour = linear('#f1e7d4') * np.ones((N, N, 3), np.float32) * (1 + noise(1003, 320, 60, 2) * 0.007)[..., None]
    colour = mix(colour, linear('#b99f78'), fibre * 0.16)
    return lit(colour, relief(tooth + noise(1004, 40, 8, 1.5) * 0.3, 0.023), lamp(0.82))


def candy():
    """Many coats of pink over peach with pearl dust between them, polished: a soft light slides over it."""
    down = (X * 0.45 + Y) / (N * 1.45) + noise(1100, 900, 300, 2.6) * 0.03
    colour = ramp(np.clip(down, 0, 1), '#fbcdb4', '#f8bdab', '#f4aea9', '#efa3a7')
    # Sprayed lacquer dries with a skin like an orange's: what it mirrors wavers with it.
    peel = ripple(1101, 26, 0, 0.45, 400)
    slow = noise(1102, 420, 120, 2.4)
    lean = np.roll(peel, -2, 1) - np.roll(peel, 2, 1) + np.roll(peel, -2, 0) - np.roll(peel, 2, 0)
    lean /= lean.std()
    across = (X * 0.80 + Y * 0.60) + slow * 26 + lean * 22
    # A long lamp and two fainter ones beside it, out of focus.
    gloss = sum(much * np.exp(-(((across - place) / wide) ** 2)) for place, wide, much in ((330, 200, 0.34), (800, 70, 0.08), (1500, 170, 0.14)))
    colour = mix(colour, linear('#fff1de'), gloss)
    # The dust lies at every depth: some grains catch the light, some are only a shade.
    dust, deep = noise(1103, 3, 1.5, 0.2), noise(1104, 3.4, 1.7, 0.2)
    colour = mix(colour, linear('#fffaf0'), smooth(dust, 2.1, 3.0) * 0.6)
    colour = mix(colour, linear('#d9788a'), smooth(deep, 2.0, 3.0) * 0.34)
    return lit(colour, 1 + np.tanh(lean * 0.6) * 0.022, lamp(0.86))


LIGHT_INK = {'ink': '#f8f2e4', 'mark': '#ffd76a', 'last': '#e9b44c', 'good': '#a6e09a', 'bad': '#ffa08f'}
DARK_INK = {'ink': '#2a221b', 'mark': '#0b5680', 'last': '#b8480c', 'good': '#1b5f37', 'bad': '#a61c1a'}

TOPS = {
    'felt-green': ('Green baize', lambda: felt('#2a6a4c', 1), 'Green card table baize', LIGHT_INK),
    'felt-blue': ('Blue baize', lambda: felt('#2b5683', 2), 'Blue card table baize', LIGHT_INK),
    'felt-wine': ('Wine baize', lambda: felt('#7a2c3b', 3), 'Wine red card table baize', LIGHT_INK),
    'walnut': ('Walnut', walnut, 'Dark walnut boards, oiled', LIGHT_INK),
    'oak-pale': ('Pale oak', oak, 'Pale oak boards, soaped', DARK_INK),
    'slate': ('Slate', slate, 'Split slate, blue-grey', LIGHT_INK),
    'linen': ('Linen', linen, 'A warm light linen cloth', DARK_INK),
    'night': ('Night', night, 'Blue-black suede by lamplight', LIGHT_INK),
    'terrazzo-light': ('Terrazzo', terrazzo, 'Pale terrazzo with chips of marble', DARK_INK),
    'chalkboard': ('Chalkboard', chalkboard, 'A green-black chalkboard, wiped', LIGHT_INK),
    'sand': ('Sand', sand, 'Dry sand with wind ripples', DARK_INK),
    'sea': ('Sea', sea, 'Calm dark water from high above', LIGHT_INK),
    'paper': ('Paper', paper, 'Warm heavy drawing paper', DARK_INK),
    'candy': ('Candy', candy, 'Pink and peach lacquer with pearl dust', {**DARK_INK, 'mark': '#7a2a7c'}),
}


# ---------- out ----------


GREY = np.array([0.299, 0.587, 0.114])

# These are of one hue. WebP keeps hue in whole steps, and so few of them lie
# between their shades that each step would show as a patch.
ONE_HUE = ('slate', 'linen', 'chalkboard', 'paper')

# These go smoothly from hue to hue, with little on them to hide a step. So each
# colour has a grain of its own, and the file is good enough to keep it.
HUES = ('candy', 'night')


def grained(light, seed, one_hue=False, hues=False):
    """On a screen, with a grain of about one step in 255, without which a slow change of light shows as bands."""
    points = screen(light) * 255
    if one_hue:
        grey = points @ GREY
        r, g, b = points.reshape(-1, 3).mean(0)
        middle = GREY @ (r, g, b)
        # Blue and red less grey, in the middle of a step of WebP's.
        blue, red = round((b - middle) * 0.496) / 0.496, round((r - middle) * 0.627) / 0.627
        points = np.stack([grey + red, grey - (GREY[0] * red + GREY[2] * blue) / GREY[1], grey + blue], -1)
    grain = noise(seed, 3, 1.3, 0)[..., None] * 1.3
    if hues:
        grain = grain * 0.35 + np.stack([noise(seed + 100 * k, 9, 2.6, 0.5) for k in (1, 2, 3)], -1) * 1.3
    return Image.fromarray(np.clip(points + grain + 0.5, 0, 255).astype(np.uint8))


def packed(image, best=88):
    """As WebP, as good as fits."""
    for quality in range(best, 20, -1):
        file = io.BytesIO()
        image.save(file, 'WEBP', quality=quality, method=6)
        if file.tell() < MOST:
            break
    return file.getvalue(), quality


def bright(colour):
    return float(np.dot(colour, (0.2126, 0.7152, 0.0722)))


def contrast(a, b):
    return (max(a, b) + 0.05) / (min(a, b) + 0.05)


def tinted(end, colour):
    """The light of a place under the kit's square for the last move: `.mark.last` in kit.css is 42% of its colour."""
    grey = screen(np.float32([end] * 3))
    return bright(linear('#%02x%02x%02x' % tuple(round(255 * (0.58 * a + 0.42 * int(colour[n : n + 2], 16) / 255)) for a, n in zip(grey, (1, 3, 5)))))


def ends(image):
    """The darkest and the lightest place of 16 × 16 pixels, about a letter."""
    small = np.asarray(image.convert('RGB').resize((N // 16, N // 16), Image.BOX), np.float32) / 255
    light = np.where(small <= 0.04045, small / 12.92, ((small + 0.055) / 1.055) ** 2.4) @ np.array([0.2126, 0.7152, 0.0722])
    return float(light.min()), float(light.max())


def draw(pack, seed):
    name, make, about, colours = TOPS[pack]
    data, quality = packed(grained(make(), seed, pack in ONE_HUE, pack in HUES), 98 if pack in HUES else 88)
    folder = HOME / pack
    folder.mkdir(exist_ok=True)
    (folder / 'table.webp').write_bytes(data)
    image = Image.open(io.BytesIO(data)).convert('RGB')
    # Behind the picture while it loads, and under names and clocks: its own middle colour.
    middle = image.resize((1, 1), Image.BOX).getpixel((0, 0))
    colours = {'table': '#%02x%02x%02x' % middle, **colours}
    part = json.dumps({'file': 'table.webp', 'about': f'{about}: fills the screen behind the game, lit from the top left', 'size': [N, N]}, ensure_ascii=False)
    (folder / 'skin.json').write_text(
        f'{{\n  "name": {json.dumps(name)},\n  "by": "Actionfleet",\n  "license": "CC0-1.0",\n  "show": ["table"],\n'
        f'  "parts": {{\n    "table": {part}\n  }},\n  "colors": {json.dumps(colours)}\n}}\n'.replace('"colors": {', '"colors": { ').replace('"}\n}', '" }\n}')
    )
    against = {key: min(contrast(bright(linear(value)), end) for end in ends(image)) for key, value in colours.items() if key != 'table'}
    # The last move is a whole square, not a line or a letter: it needs less, but it needs it as the tint it is.
    against['last'] = min(contrast(tinted(end, colours['last']), end) for end in ends(image))
    least = {'ink': 5, 'mark': 3, 'last': 1.45, 'good': 3, 'bad': 3}
    low = [key for key, need in least.items() if against[key] < need]
    print(f'{pack}: {len(data) / 1000:.0f} KB at {quality}, ' + ', '.join(f'{k} {v:.1f}' for k, v in against.items()) + (f'  TOO LOW: {", ".join(low)}' if low else ''), flush=True)
    return not low and len(data) < MOST


if __name__ == '__main__':
    asked = sys.argv[1:] or list(TOPS)
    fine = [draw(pack, 40 + list(TOPS).index(pack)) for pack in asked]
    sys.exit(0 if all(fine) else 1)
