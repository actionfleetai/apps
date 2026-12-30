"""Draws the pictures of Mini Crossword: blender/run games/mini-crossword/art.py [pencil/* cover …] [--draft]

A letter is a picture of its shape and its stuff, nearly white: the view gives it
its colour, which says who wrote it and what is known of it. `square` and `block`
are one square of the grid each and join without a seam; `board` lies under them,
its rim 0.04 of its width in the view."""
import tempfile

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from cupboard import *
from workshop import studio

art = Art(__file__, quality=84)
PX = 128
ALPHABET = 'abcdefghijklmnopqrstuvwxyz'


def noise(px, size, seed):
    """A field from 0 to 1 whose blots are about `size` points across."""
    small = chance('noise', seed).random((max(2, round(px[1] / size)) + 1, max(2, round(px[0] / size)) + 1)).astype('f')
    return np.clip(np.asarray(Image.fromarray(small).resize(px, Image.BICUBIC)), 0, 1)


def rgb(colour):
    return np.array([int(colour[k : k + 2], 16) / 255 for k in (1, 3, 5)])


def on_nothing(colour, alpha):
    """A colour, or a picture, with its alpha."""
    return np.concatenate([np.broadcast_to(colour, (*alpha.shape, 3)), np.clip(alpha, 0, 1)[..., None]], 2)


# ---------- pencil on newsprint ----------

# Capitals as a hand prints them, in a box one high, from its top left.
HAND = {
    'a': [[(0.36, 0), (0.2, 0.48), (0.02, 1)], [(0.36, 0), (0.54, 0.5), (0.7, 1)], [(0.12, 0.66), (0.6, 0.63)]],
    'b': [[(0.08, 0.02), (0.07, 0.98)], [(0.08, 0.03), (0.4, 0.02), (0.55, 0.22), (0.38, 0.45), (0.09, 0.47)], [(0.09, 0.47), (0.46, 0.5), (0.62, 0.74), (0.42, 0.97), (0.07, 0.98)]],
    'c': [[(0.64, 0.17), (0.44, 0.02), (0.18, 0.14), (0.04, 0.48), (0.14, 0.86), (0.4, 1), (0.66, 0.84)]],
    'd': [[(0.08, 0.02), (0.07, 0.98)], [(0.08, 0.03), (0.4, 0.06), (0.65, 0.36), (0.58, 0.76), (0.34, 0.97), (0.07, 0.98)]],
    'e': [[(0.09, 0.02), (0.07, 0.98)], [(0.09, 0.03), (0.58, 0.01)], [(0.08, 0.48), (0.5, 0.46)], [(0.07, 0.98), (0.6, 0.96)]],
    'f': [[(0.1, 0.02), (0.08, 1)], [(0.1, 0.03), (0.6, 0.01)], [(0.09, 0.48), (0.52, 0.46)]],
    'g': [[(0.64, 0.16), (0.44, 0.01), (0.18, 0.13), (0.04, 0.48), (0.14, 0.87), (0.4, 1), (0.63, 0.88), (0.66, 0.58)], [(0.66, 0.57), (0.38, 0.58)]],
    'h': [[(0.08, 0.01), (0.07, 1)], [(0.62, 0), (0.63, 0.99)], [(0.08, 0.5), (0.63, 0.47)]],
    'i': [[(0.32, 0.02), (0.31, 0.98)], [(0.13, 0.03), (0.51, 0.01)], [(0.12, 0.98), (0.52, 0.97)]],
    'j': [[(0.5, 0.01), (0.51, 0.62), (0.44, 0.92), (0.24, 1), (0.06, 0.82)], [(0.28, 0.02), (0.68, 0)]],
    'k': [[(0.09, 0.01), (0.07, 1)], [(0.6, 0.02), (0.1, 0.56)], [(0.24, 0.42), (0.64, 1)]],
    'l': [[(0.12, 0.01), (0.1, 0.97)], [(0.1, 0.97), (0.6, 0.95)]],
    'm': [[(0.08, 0.02), (0.02, 1)], [(0.08, 0.02), (0.4, 0.62)], [(0.4, 0.62), (0.72, 0.01)], [(0.72, 0.01), (0.79, 0.99)]],
    'n': [[(0.09, 0.02), (0.07, 1)], [(0.09, 0.02), (0.62, 0.98)], [(0.62, 0.98), (0.63, 0)]],
    'o': [[(0.36, 0.01), (0.12, 0.16), (0.02, 0.52), (0.13, 0.87), (0.36, 1), (0.6, 0.85), (0.69, 0.48), (0.59, 0.14), (0.36, 0.01)]],
    'p': [[(0.09, 0.02), (0.07, 1)], [(0.09, 0.03), (0.44, 0.02), (0.62, 0.26), (0.44, 0.53), (0.08, 0.56)]],
    'q': [[(0.36, 0.01), (0.12, 0.16), (0.02, 0.5), (0.13, 0.84), (0.36, 0.97), (0.6, 0.82), (0.69, 0.47), (0.59, 0.14), (0.36, 0.01)], [(0.42, 0.7), (0.74, 1.03)]],
    'r': [[(0.09, 0.02), (0.07, 1)], [(0.09, 0.03), (0.44, 0.02), (0.6, 0.24), (0.42, 0.49), (0.08, 0.52)], [(0.32, 0.52), (0.64, 1)]],
    's': [[(0.59, 0.15), (0.38, 0.01), (0.14, 0.12), (0.13, 0.35), (0.38, 0.49), (0.6, 0.65), (0.58, 0.89), (0.34, 1), (0.07, 0.86)]],
    't': [[(0.35, 0.02), (0.34, 1)], [(0.02, 0.03), (0.68, 0.01)]],
    'u': [[(0.07, 0.01), (0.06, 0.6), (0.16, 0.92), (0.36, 1), (0.56, 0.9), (0.64, 0.6), (0.64, 0)]],
    'v': [[(0.03, 0.01), (0.35, 1)], [(0.35, 1), (0.68, 0)]],
    'w': [[(0.01, 0.01), (0.21, 0.99)], [(0.21, 0.99), (0.42, 0.34)], [(0.42, 0.34), (0.62, 0.99)], [(0.62, 0.99), (0.84, 0)]],
    'x': [[(0.05, 0.01), (0.64, 1)], [(0.63, 0), (0.03, 1)]],
    'y': [[(0.04, 0.01), (0.35, 0.5)], [(0.67, 0), (0.35, 0.5), (0.33, 1)]],
    'z': [[(0.07, 0.04), (0.63, 0.02)], [(0.63, 0.02), (0.05, 0.97)], [(0.05, 0.97), (0.67, 0.95)]],
}


def curve(points, n=20):
    """A smooth line through the points of one stroke. One that ends where it began goes round."""
    if len(points) == 2:
        return np.linspace(*np.array(points, float), n)
    ends = (points[-2], points[1]) if points[0] == points[-1] else (points[0], points[-1])
    p = np.array([ends[0], *points, ends[1]], float)
    t = np.linspace(0, 1, n, endpoint=False)[:, None]
    runs = [0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3) for a, b, c, d in zip(p, p[1:], p[2:], p[3:])]
    return np.concatenate([*runs, p[-1:]])


def written(which, px=PX, high=0.6, width=0.088, drop=0.055):
    """A letter in pencil: denser in the middle of a stroke, and broken by the tooth of the paper."""
    y, x = np.mgrid[0:px, 0:px] + 0.5
    cover = np.zeros((px, px))
    luck = chance('hand', which)
    every = np.concatenate([np.array(stroke) for stroke in HAND[which]])
    middle = (every.min(0) + every.max(0)) / 2
    for stroke in HAND[which]:
        way = (curve(stroke) - middle) * high * px
        way += px / 2 + np.array([0.02 * px, drop * px])
        s = np.linspace(0, 1, len(way))
        press = width * px / 2 * (0.84 + 0.24 * np.sin(np.pi * np.clip(s * 1.1, 0, 1)) + 0.05 * np.sin(8 * s + luck.uniform(0, 6)))
        far = np.full((px, px), -99.0)
        for a, b, w in zip(way, way[1:], press):
            d = b - a
            t = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1]) / max(d @ d, 1e-9), 0, 1)
            far = np.maximum(far, w - np.hypot(x - a[0] - t * d[0], y - a[1] - t * d[1]))
        cover = 1 - (1 - cover) * (1 - np.clip(far / 2.4 + 0.35, 0, 1) * 0.94)
    tooth = noise((px, px), 1.7, f'tooth{which}') * 0.6 + noise((px, px), 4, f'grain{which}') * 0.4
    return on_nothing(np.ones(3), cover * np.clip(1.5 - tooth * 0.95, 0.45, 1))


def printed(px=PX):
    """The lines round one square, half of their width inside it: printer's ink, not quite even."""
    y, x = np.mgrid[0:px, 0:px] + 0.5
    edge = np.minimum(np.minimum(x, px - x), np.minimum(y, px - y))
    return on_nothing(rgb('#2b2725'), np.clip(px * 0.0125 - edge + 0.5, 0, 1) * 0.86)


def inked(px=PX):
    """A square printed black. Newsprint drinks the ink here and there."""
    pale = np.clip(noise((px, px), 1.6, 'fibre') * 0.6 + noise((px, px), 14, 'blot') * 0.6 - 0.62, 0, 1)
    dark = rgb('#2b2725') + (rgb('#8d857b') - rgb('#2b2725')) * (pale * 0.22)[..., None]
    return on_nothing(dark, np.ones((px, px)))


def newsprint(px, seed, colour, ghost=0.0):
    """Cheap paper: grey and brown fibres, and the print of the other side showing through."""
    wide, high = px
    specks = noise(px, 1.3, f'{seed}/a') * 0.4 + noise(px, 5, f'{seed}/b') * 0.3 + noise(px, 60, f'{seed}/c') * 0.3
    page = rgb(colour) * (1 + (specks - 0.5) * 0.11)[..., None]
    luck = chance('fibres', seed)
    hairs = Image.new('L', px, 0)
    pen = ImageDraw.Draw(hairs)
    for _ in range(wide * high // 2600):
        x, y, a, n = luck.uniform(0, wide), luck.uniform(0, high), luck.uniform(0, 6.3), luck.uniform(4, 13)
        pen.line([(x, y), (x + n * np.cos(a), y + n * np.sin(a))], fill=int(luck.uniform(30, 110)))
    page -= (np.asarray(hairs) / 255 * 0.32)[..., None] * np.array([0.9, 1, 1.15])
    if ghost:
        through = Image.fromarray((columns(px, seed)[..., 0] * 255).astype('uint8')).transpose(Image.FLIP_LEFT_RIGHT)
        page -= ((1 - blurred(through, 2.4)) * ghost)[..., None]
    return np.clip(page, 0, 1)


def blurred(image, much):
    return np.asarray(image.filter(ImageFilter.GaussianBlur(much))) / 255


def columns(px, seed, ink_='#2b2725', gap=0.05, big=1.0):
    """Columns of print too small to read: the rhythm of words, and strokes for letters. `big` is the size of the print."""
    wide, high = px
    page = Image.new('RGB', px, 'white')
    pen = ImageDraw.Draw(page)
    luck = chance('print', seed)
    each = wide / max(1, round(wide / 230 / big))
    step = round(11 * big)

    def word(x, y, long, size, fill):
        """Only t, n, u, h and y: print from a little way off, and no word that anyone would mind."""
        end = x + long
        while x + 2.4 * size < end:
            kind = luck.choice(list('ttnnuuhy'))
            right, foot = x + 2.4 * size, y + 5 * size
            w = max(1, round(1.1 * size))
            pen.line([(x, y - (2.2 * size if kind in 'th' else 0)), (x, foot)], fill=fill, width=w)
            if kind != 't':
                pen.line([(right, y), (right, foot + (2 * size if kind == 'y' else 0))], fill=fill, width=w)
            if kind in 'tnh':
                pen.line([(x, y + 0.5 * size), (right, y + 0.5 * size)], fill=fill, width=w)
            if kind in 'tuy':
                pen.line([(x, foot - 0.5 * size), (right, foot - 0.5 * size)], fill=fill, width=w)
            x += 4.6 * size

    for c in range(round(wide / each)):
        left, right = c * each + each * gap, (c + 1) * each - each * gap
        y = step * luck.integers(0, 3)
        while y < high:
            if luck.random() < 0.05:
                for k in range(2):
                    x, end = left, left + (right - left) * luck.uniform(0.7, 1)
                    while x < end:
                        n = min(luck.uniform(28, 70) * big, end - x)
                        word(x, y + (7 + k * 20) * big, n, 1.9 * big, ink_)
                        x += n + 7 * big
                y += round(52 * big)
            x = left + (12 * big if luck.random() < 0.14 else 0)
            end = right if luck.random() < 0.86 else left + (right - left) * luck.uniform(0.3, 0.8)
            while x < end:
                n = min(luck.uniform(8, 34) * big, right - x)
                word(x, y + 3 * big, n, 0.95 * big, '#5a534d')
                x += n + 5 * big
            y += step
    return np.asarray(page) / 255


def stain(px, middle, r, seed, width=0.09):
    """The ring a coffee cup leaves: dark at its outer rim, broken where the cup stood dry."""
    y, x = np.mgrid[0 : px[1], 0 : px[0]] + 0.5
    dx, dy = x - middle[0], y - middle[1]
    a = np.arctan2(dy, dx)
    away = np.hypot(dx, dy) * (1 + 0.012 * np.sin(3 * a + 1) + 0.008 * np.sin(5 * a)) / r
    blot = noise(px, 26, f'{seed}/blot')
    rim = np.exp(-(((away - 1) / 0.013) ** 2)) * 0.8 + np.exp(-(((away - 1 + width) / 0.02) ** 2)) * 0.3
    wash = ((away < 1) & (away > 1 - width)) * 0.32
    whole = 0.3 + 0.7 * np.clip(np.sin(a - 0.7) * 0.7 + 0.75, 0, 1)
    return np.clip((rim + wash) * whole * (0.35 + 0.9 * blot), 0, 1)


def coffee(page, *rings):
    px = page.shape[1::-1]
    for middle, r, much in rings:
        page = page * (1 - (stain(px, middle, r, f'ring{r}') * much)[..., None] * (1 - rgb('#9a6532')))
    return page


def clipping(px=960):
    """The piece of the page that the grid is printed on, with a printer's rule round it."""
    page = newsprint((px, px), 'clipping', '#f4eee0')
    y, x = np.mgrid[0:px, 0:px] + 0.5
    edge = np.minimum(np.minimum(x, px - x), np.minimum(y, px - y)) / px
    # Printed with the grid: a thick line, and a fine one outside it.
    rule = np.clip((0.0052 - abs(edge - 0.0335)) * px, 0, 1) * 0.86 + np.clip((0.0014 - abs(edge - 0.0215)) * px, 0, 1) * 0.7
    page = coffee(page, ((px * 0.87, px * 0.88), px * 0.25, 0.42))
    return page + (rgb('#2b2725') - page) * np.clip(rule, 0, 1)[..., None]


# ---------- cross stitch on linen ----------

HOLES = 9
STEP = 14
BLUE, RED, GOLD = '#28506e', '#b8412f', '#e2ac4a'
DOTS = {
    'a': '.###. #...# #...# ##### #...# #...# #...#', 'b': '####. #...# #...# ####. #...# #...# ####.', 'c': '.###. #...# #.... #.... #.... #...# .###.',
    'd': '####. #...# #...# #...# #...# #...# ####.', 'e': '##### #.... #.... ####. #.... #.... #####', 'f': '##### #.... #.... ####. #.... #.... #....',
    'g': '.###. #...# #.... #.### #...# #...# .###.', 'h': '#...# #...# #...# ##### #...# #...# #...#', 'i': '.###. ..#.. ..#.. ..#.. ..#.. ..#.. .###.',
    'j': '..### ...#. ...#. ...#. ...#. #..#. .##..', 'k': '#...# #..#. #.#.. ##... #.#.. #..#. #...#', 'l': '#.... #.... #.... #.... #.... #.... #####',
    'm': '#...# ##.## #.#.# #.#.# #...# #...# #...#', 'n': '#...# #...# ##..# #.#.# #..## #...# #...#', 'o': '.###. #...# #...# #...# #...# #...# .###.',
    'p': '####. #...# #...# ####. #.... #.... #....', 'q': '.###. #...# #...# #...# #.#.# #..#. .##.#', 'r': '####. #...# #...# ####. #.#.. #..#. #...#',
    's': '.#### #.... #.... .###. ....# ....# ####.', 't': '##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..', 'u': '#...# #...# #...# #...# #...# #...# .###.',
    'v': '#...# #...# #...# #...# #...# .#.#. ..#..', 'w': '#...# #...# #...# #.#.# #.#.# ##.## #...#', 'x': '#...# #...# .#.#. ..#.. .#.#. #...# #...#',
    'y': '#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..', 'z': '##### ....# ...#. ..#.. .#... #.... #####',
}
# A star of eight points, the oldest pattern on any sampler.
STAR = ['.........', '...*.*...', '..**.**..', '.***o***.', '...ooo...', '.***o***.', '..**.**..', '...*.*...', '.........']


def strand(px, a, b, wide):
    """A thread from a to b: how much of each point it covers, and how light it is there."""
    y, x = np.mgrid[0:px, 0:px] + 0.5
    d = np.array(b, float) - a
    n = np.hypot(*d)
    along = ((x - a[0]) * d[0] + (y - a[1]) * d[1]) / n
    off = ((x - a[0]) * -d[1] + (y - a[1]) * d[0]) / n
    t = np.clip(along / n, 0, 1)
    # It is thickest in the middle, and goes down into the cloth at both ends.
    half = wide / 2 * (0.72 + 0.28 * np.sin(np.pi * t))
    cover = np.clip(half - abs(off) + 0.5, 0, 1) * np.clip(np.minimum(along, n - along) + wide * 0.45, 0, 1)
    k = np.clip(off / half, -1, 1)
    side = np.array([-d[1], d[0]]) / n
    towards = np.sign(-side[0] - side[1]) or 1
    twist = 0.5 + 0.5 * np.sin((along * 0.95 + off * 1.1) * 2 * np.pi / (wide * 0.62))
    light = 0.8 + 0.2 * k * towards - 0.14 * abs(k) ** 3 + 0.09 * twist
    return cover, light * (0.86 + 0.14 * np.sin(np.pi * t))


FINE = 4


def cross(seed=0):
    """One stitch, STEP points wide: both strands, the upper one from the lower left."""
    px = (STEP + 6) * FINE
    pad = 3 * FINE
    luck = chance('stitch', seed)
    way = lambda: luck.uniform(-0.45, 0.45) * FINE
    low, high = pad + 1.5 * FINE, px - pad - 1.5 * FINE
    under, dark = strand(px, (low + way(), low + way()), (high + way(), high + way()), 5.6 * FINE)
    over, light = strand(px, (low + way(), high + way()), (high + way(), low + way()), 5.8 * FINE)
    # The lower strand lies in the shade of the upper.
    lum = dark * 0.84 * (1 - over) + light * over
    alpha = under + over - under * over
    small = lambda a: np.asarray(Image.fromarray(a.astype('f')).resize((STEP + 6, STEP + 6), Image.BOX))
    a = small(alpha)
    return a, small(lum * alpha) / np.maximum(a, 1e-4)


STITCHES = [cross(n) for n in range(7)]


def stitched(rows, colours, px=HOLES * STEP):
    """Stitches where a pattern has a sign, each sign in its colour, and their shadow."""
    whole = np.zeros((px + 6, px + 6, 4))
    shade_ = np.zeros((px + 6, px + 6))
    for j, row in enumerate(rows):
        for i, sign in enumerate(row):
            if sign not in colours:
                continue
            a, lum = STITCHES[(i * 3 + j * 5 + i * j) % 7]
            y, x = j * STEP, i * STEP
            spot = (slice(y, y + STEP + 6), slice(x, x + STEP + 6))
            shade_[spot] = np.maximum(shade_[spot], a)
            new = np.concatenate([rgb(colours[sign]) * lum[..., None], a[..., None]], 2)
            old = whole[spot]
            alpha = a[..., None] + old[..., 3:] * (1 - a[..., None])
            old[..., :3] = (new[..., :3] * a[..., None] + old[..., :3] * old[..., 3:] * (1 - a[..., None])) / np.maximum(alpha, 1e-4)
            old[..., 3:] = alpha
    return np.clip(whole[3:-3, 3:-3], 0, 1), shade_[3:-3, 3:-3]


def sewn(which):
    rows = ['.' * 9] + ['...' + row + '.' for row in DOTS[which].split()] + ['.' * 9]
    return stitched(rows, {'#': '#ffffff'})[0]


def cloth(px, colour, step=STEP, seed='aida'):
    """Even-weave cloth: threads four by four, and a hole at every corner."""
    wide, high = px
    y, x = np.mgrid[0:high, 0:wide] + 0.5
    u, v = (x / step) % 1, (y / step) % 1
    four = lambda t: 0.5 + 0.5 * np.cos((t * 4 % 1 - 0.5) * 2 * np.pi)
    # Which way the threads on top run changes from block to block.
    odd = (np.floor(x / step) + np.floor(y / step)) % 2
    ribs = np.where(odd > 0, four(v), four(u))
    hole = np.hypot(np.minimum(u, 1 - u), np.minimum(v, 1 - v)) * step
    valley = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v)) * step
    light = 0.94 + 0.055 * ribs - 0.09 * np.clip(1.3 - valley, 0, 1) - 0.32 * np.clip(2.1 - hole, 0, 1)
    light *= 0.985 + 0.03 * noise(px, 2.5, f'{seed}/slub')
    return rgb(colour) * light[..., None]


def patch():
    """One square of the cloth. The line round it is sewn too: half of it lies in the next square."""
    px = HOLES * STEP
    page = cloth((px, px), '#efe6d2')
    a, b = np.mgrid[0:px, 0:px] + 0.5
    for along, off in ((a, b), (a, px - b), (b, a), (b, px - a)):
        t = (along / STEP) % 1
        near = np.clip(1.75 - off + 0.5, 0, 1) * np.clip((0.5 - abs(t - 0.5)) * STEP - 0.6, 0, 1)
        light = 0.9 + 0.14 * np.sin(np.pi * t)
        page += (rgb('#8fa3a4') * light[..., None] - page) * (near * 0.95)[..., None]
    return on_nothing(page, np.ones((px, px)))


def starred():
    """A black square, filled with stitches: a star on blue."""
    px = HOLES * STEP
    rows = [row.replace('.', '-') for row in STAR]
    made, _ = stitched(rows, {'-': BLUE, '*': '#86a3b0', 'o': GOLD})
    under = rgb('#1b3547') * np.ones((px, px, 3))
    page = under * (1 - made[..., 3:]) + made[..., :3] * made[..., 3:]
    return on_nothing(page, np.ones((px, px)))


def hemmed(px=960):
    """The cloth round the grid: a hem of small red stitches on a wooden frame's inside."""
    page = cloth((px, px), '#efe6d2', 12)
    y, x = np.mgrid[0:px, 0:px] + 0.5
    edge = np.minimum(np.minimum(x, px - x), np.minimum(y, px - y))
    along = np.where(np.minimum(x, px - x) < np.minimum(y, px - y), y, x)
    t = (along / 24) % 1
    dash = np.clip(3.6 - abs(edge - 15), 0, 1) * np.clip((0.33 - abs(t - 0.5)) * 24, 0, 1)
    page += (rgb(RED) * (0.86 + 0.2 * np.cos((edge - 14) / 4))[..., None] - page) * dash[..., None]
    page *= (0.8 + 0.2 * np.clip(edge / 6, 0, 1))[..., None]
    return page


# ---------- the skins ----------


def calm(picture, keep):
    """The same stuff with less to see in it, so that what lies on it is read."""
    middle = picture[..., :3].mean((0, 1))
    return middle + (picture[..., :3] - middle) * keep


def pencil(paint='#c8913a', long=9.6):
    """Six sides, a turned point, a brass collar and a rubber. It lies along x, its point to the left."""
    side = lambda r, z0, z1, stuff, seed=0: extrude(outline([(r * math.cos(math.radians(60 * k)), r * math.sin(math.radians(60 * k))) for k in range(6)]), z1 - z0, stuff, edge=0.02, z=z0, seed=seed, grain='z')
    r = 0.3
    body = side(r, 1.35, long - 1.35, lacquer(paint))
    # Where the knife went through the paint, the wood runs up each flat side.
    point = lathe([(0.05, 0.42), (0.1, 0.42), (r * 0.94, 1.42), (r * 0.8, 1.44)], boxwood(0.02), grain='z')
    lead = lathe([(0.012, 0), (0.105, 0.44), (0.05, 0.5)], ink('#34343a'))
    collar = lathe([(r * 1.0, long - 1.4), *((r * (1.04 if k % 2 else 0.96), long - 1.36 + k * 0.07) for k in range(10)), (r, long - 0.7)], brass(0.2))
    end = lathe([(r * 0.92, long - 0.75), (r * 0.92, long - 0.16, 0.1), (0, long - 0.14)], rubber('#cf7a70'))
    return join(body, point, lead, collar, end)


def cup(stuff=None, seed=0):
    """A coffee cup on its saucer, 1.9 wide, its handle to the right."""
    stuff = stuff or glaze('#f3efe6')
    wall = lathe([(0.95, 0.16), (1.02, 0.2), (1.5, 0.75, 0.3), (1.72, 1.9, 0.04), (1.6, 1.92, 0.04), (1.4, 0.8, 0.3), (0.9, 0.34), (0, 0.32)], stuff, seed=seed)
    # The paler edge is what is left of the foam.
    foam = place(disc(1.53, 0.05, glaze('#b07a45')), 0, 0, 1.5)
    drink = place(disc(1.44, 0.06, glaze('#5b3118')), 0, 0, 1.5)
    handle = place(extrude(ring(0.62, 0.2).scale(0.86, 1), 0.24, stuff, edge=0.1), 2.0, 0.12, 1.12, tilt=-90)
    saucer = lathe([(1.1, 0), (1.3, 0.05), (2.7, 0.36, 0.1), (2.66, 0.44, 0.05), (1.5, 0.17, 0.2), (0, 0.15)], stuff, seed=seed + 1)
    return join(saucer, wall, drink, foam, handle)


def needle():
    """A needle and the end of its thread, for the sampler."""
    steel_ = place(lathe([(0.004, 0), (0.05, 0.9), (0.075, 4), (0.075, 6.7), (0.05, 7.1), (0.02, 7.2)], steel(0.05)), 0, 0, 0)
    return lay(steel_, -0.6, 0, 0.02, turn=90)


def thread(points, colour, width=0.1):
    """A thread lying along a smooth line."""
    return extrude(line(curve(points, 26), width), 0.09, felt(colour), edge=0.04)


def beside_pencil():
    return [lay(pencil(), 0, 0.02, 0, turn=88, roll=12)]


def beside_needle():
    return [needle(), thread([(2.9, 0.0), (3.6, 0.5), (4.4, 0.25), (4.1, -0.45), (3.3, -0.35), (3.0, 0.35), (1.6, 0.75), (-0.6, 0.55), (-3.2, 0.7), (-4.9, 0.35)], RED)]


LETTER = 'The letter {}, nearly white: it takes its colour from skin.json'
for s in art.skins(
    pencil=dict(
        name='Newsprint and pencil', show=['board', 'beside'], letters=written, square=printed, block=inked, board=clipping, side=beside_pencil,
        table=lambda: newsprint((900, 900), 'page', '#ddd5c5', 0.055),
        colors={'table': '#ddd5c5', 'ink': '#2b2725', 'mark': '#9a3b22', 'last': '#c7b99e', 'good': '#3f7a4e', 'bad': '#b3261a', 'square': '#f4eee0', 'number': '#4c443d', 'pencil': '#4a4a55', 'sure': '#17171c', 'lit': '#d98a3a3d', 'chosen': '#e0913f73', 'ring': '#a5401f', 'slip': '#fbf7ed', 'slip-ink': '#2b2725', 'key': '#fbf7ed', 'key-ink': '#2b2725', 'hand-0': '#2b4a94', 'hand-1': '#a83a2c', 'hand-2': '#2f6f45', 'hand-3': '#7a3f8c'},
    ),
    sampler=dict(
        name='Cross stitch', show=['letter-a', 'letter-b', 'block'], letters=sewn, square=patch, block=starred, board=hemmed, side=beside_needle,
        table=lambda: calm(studio.shoot(plank(21, 21, linen('#2f4c50'), 1, edge=0, corner=0), (20, 20), (900, 900), shadow=0, samples=32), 0.35),
        colors={'table': '#2f4a4e', 'ink': '#f5eedd', 'mark': '#f0b95c', 'last': '#6f8f90', 'good': '#8fcf9a', 'bad': '#c22a1c', 'square': '#efe6d2', 'number': '#4d4a40', 'pencil': '#5b6b86', 'sure': '#1f3f63', 'lit': '#e2ac4a47', 'chosen': '#e2ac4a8c', 'ring': '#b8412f', 'slip': '#f3ead6', 'slip-ink': '#29363a', 'key': '#46676a', 'key-ink': '#f8f2e4', 'hand-0': '#2f5fa8', 'hand-1': '#b23a2c', 'hand-2': '#2f7a4c', 'hand-3': '#84479a'},
    ),
):
    if s.wants('table'):
        save(s.table(), s.folder / 'table.webp', 60)
    s.file('table', 'What lies behind everything, from above. It is cut to the shape of the screen, so keep it even', (900, 900))
    if s.wants('board'):
        save(s.board(), s.folder / 'board.webp', 72)
    s.file('board', 'What lies under the squares, with a rim round them: 0.04 of its width', (960, 960))
    for name, about in (('square', 'One white square with the lines round it. They join, so half of each line is in the next square'), ('block', 'One black square')):
        if s.wants(name):
            made = s[name]()
            save(made, s.folder / f'{name}.webp', 86)
            size = made.shape[1::-1]
        s.file(name, about, (PX, PX) if s.id == 'pencil' else (HOLES * STEP,) * 2)
    for letter_ in ALPHABET:
        if s.wants(f'letter-{letter_}'):
            save(s.letters(letter_), s.folder / f'letter-{letter_}.webp', 80)
        s.file(f'letter-{letter_}', LETTER.format(letter_.upper()), (PX, PX) if s.id == 'pencil' else (HOLES * STEP,) * 2)
    s.sprite('beside', s.side, 'Lies beside the grid where there is room: only to look at', size=(11, 2.2), px=70, quality=80, shadow=0)


# ---------- the start screen ----------

# A crossword some way on. A capital is written, a small letter still to be found.
SCENE = ['#BAY#', 'ArROW', 'Rogue', 'MoUNT', '#kEG#']
UNIT = 110


def over(page, thing, x, y):
    """A picture with alpha laid on a page, its top left at (x, y)."""
    h, w = thing.shape[:2]
    spot = page[y : y + h, x : x + w]
    spot[:] = spot * (1 - thing[..., 3:]) + thing[..., :3] * thing[..., 3:]


def sheet_of_news(rows, wide, high, x0, y0, seed='sheet'):
    """A page of a paper, `wide` × `high` squares, with a crossword at (x0, y0) in it."""
    n = len(rows)
    px = (wide * UNIT, high * UNIT)
    page = newsprint(px, seed, '#eee6d5')
    text = columns(px, seed, big=2.3)
    rim = 0.5
    left, top, side = round((x0 - rim) * UNIT), round((y0 - rim) * UNIT), round((n + 2 * rim) * UNIT)
    text[max(0, top) : top + side, max(0, left) : left + side] = 1
    page *= 1 - (1 - blurred(Image.fromarray((text * 255).astype('uint8')), 0.8)) * 0.92
    panel = Image.fromarray((clipping() * 255).astype('uint8')).resize((round((n + 0.44) * UNIT),) * 2, Image.LANCZOS)
    at_ = round((y0 - 0.22) * UNIT), round((x0 - 0.22) * UNIT)
    page[at_[0] : at_[0] + panel.height, at_[1] : at_[1] + panel.width] = np.asarray(panel) / 255
    number = 0
    for j, row in enumerate(rows):
        for i, sign in enumerate(row):
            x, y = round((x0 + i) * UNIT), round((y0 + j) * UNIT)
            if sign == '#':
                over(page, inked(UNIT), x, y)
                continue
            over(page, printed(UNIT), x, y)
            if i == 0 or j == 0 or row[i - 1] == '#' or rows[j - 1][i] == '#':
                number += 1
                over(page, on_nothing(rgb('#3a332d'), figure_of(number)), x + 9, y + 9)
            if sign.isupper():
                mark = written(sign.lower(), UNIT)
                over(page, on_nothing(rgb('#3d3d48'), mark[..., 3]), x, y)
    return page


def figure_of(number, px=22, fine=4):
    """A small printed number: how much of each point it covers."""
    whole = np.zeros((px * fine, px * fine), bool)
    for loop in letter(number, 0.95, 'sans').loops:
        one = Image.new('L', (px * fine,) * 2, 0)
        ImageDraw.Draw(one).polygon([((0.4 + x) * px * fine, (0.5 - y) * px * fine) for x, y in loop], fill=255)
        whole ^= np.asarray(one) > 0
    return np.asarray(Image.fromarray(whole.astype('uint8') * 255).resize((px, px), Image.BOX)) / 255


def paper_on_table(rows, wide, high, x0, y0):
    """The page as a thing: the middle of its crossword at (0, 0), with a second sheet under it."""
    file = Path(tempfile.mkdtemp()) / 'page.png'
    Image.fromarray((np.clip(sheet_of_news(rows, wide, high, x0, y0), 0, 1) * 255).astype('uint8')).save(file)
    middle = x0 + len(rows) / 2, y0 + len(rows) / 2
    where = wide / 2 - middle[0], middle[1] - high / 2
    top = sheet(wide, high, paper('#e9e1cf'), corner=0.02, h=0.02, face=picture(file, coat=0))
    under = sheet(wide, high, paper('#e4dbc8'), corner=0.02, h=0.02)
    return [place(top, *where, 0.03), place(under, where[0] + 0.1, where[1] - 0.09, 0, turn=0.5)]


def scene():
    return [
        *paper_on_table(SCENE, 20, 15, 7, 5),
        lay(pencil(), 6.3, -4.1, 0.05, turn=240, roll=12),
        place(cup(), 5.6, 5.1, 0.05, turn=-24, scale=1.5),
    ]


art.cover(scene, table=oak(0.1), look=(1.7, 0.75, 0), distance=24.5, height=50, turn=9, fstop=5, focus=(0, -0.6, 0), samples=72)


def badge():
    return [*paper_on_table(['Cu#', 'UP.', '#Pt'], 11, 11, 4, 4), lay(pencil(), 4.6, -3.3, 0.05, turn=230, roll=12)]


art.icon(badge, table=oak(0.1), look=(0.15, -0.1, 0), distance=10.5, height=66, turn=0, fstop=8)
