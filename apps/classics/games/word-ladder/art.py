"""Draws the pictures of Word Ladder: blender/run games/word-ladder/art.py [treetop/* cover …] [--draft]

Blank tiles, so that the page can write any letter on them, and a ladder in
parts: view.tsx makes it as high and as wide as the words need. A rung is
pulled wider at its middle, so what ties it to the rails stays in its ends."""
import math

import numpy as np

from cupboard import *
from workshop import studio

art = Art(__file__)
BLANK = dict(size=1.2, px=160, samples=72)
RAIL, RUNG = 0.34, 0.24
LONG = 9.0
WIDE = 5.6

# ---------- the ladder ----------


def pole(length, r, material, seed=0):
    """Lying along x, on z = 0."""
    return rounded_box(length, 2 * r, 2 * r, r * 0.92, material, seed=seed)


def rope(x, seed):
    """Three turns of cord round a rung and its rail, one way and the other."""
    dice = np.random.default_rng(seed)
    round_ = [(0.235 + 0.031 * math.cos(a), 0.031 * math.sin(a)) for a in np.linspace(0, math.tau, 13)]
    hoop = join(lay(lathe(round_, linen('#d3b57c'), sides=48)))
    turns = []
    for way in (-1, 1):
        for k in (-1, 0, 1):
            turns.append(place(hoop, x + k * 0.043 * way, k * 0.043, -0.09 + 0.02 * (way > 0) - 0.012 * abs(k), turn=45 * way + dice.uniform(-3, 3)))
    return turns


def bracket(x):
    return [place(disc(0.17, 0.05, brass(), 0.02), x, 0, 0.26), place(disc(0.055, 0.05, brass(), 0.025), x, 0, 0.3)]


def rung(s, length=WIDE):
    ends = [length / 2 - 0.4, 0.4 - length / 2]
    return [place(pole(length - 0.1, RUNG / 2, s.rung_wood, 5), z=0.04), *(part for n, x in enumerate(ends) for part in (rope(x, n) if s.tied else bracket(x)))]


def rail(s, length=LONG):
    if s.tied:
        return place(pole(length - 0.1, RAIL / 2, s.rail_wood, 9), turn=90)
    return place(rounded_box(length - 0.1, RAIL, 0.2, 0.05, s.rail_wood, seed=9), turn=90)


# ---------- leaves ----------


def leaf(colour, vein, long=1.0):
    ways = np.linspace(0, 1, 15)
    side = [0.3 * long * math.sin(math.pi * t ** 0.8) * (1 - 0.25 * t) for t in ways]
    edge = [(t * long, w) for t, w in zip(ways, side)] + [(t * long, -w) for t, w in list(zip(ways, side))[-2:0:-1]]
    ribs = line([(0.0, 0), (long * 0.93, 0)], 0.022)
    for t in (0.25, 0.42, 0.6):
        for way in (-1, 1):
            ribs = ribs + line([(t * long, 0), ((t + 0.17) * long, way * 0.15 * long)], 0.012)
    return inlay(slab(outline(edge), 0.03, wax(colour), 0.012), ribs, wax(vein))


GREENS = [('#7d9f4a', '#b5cb7f'), ('#5c8a46', '#9dbd74'), ('#94ad52', '#c6d68e'), ('#47763f', '#86aa67')]


def branch(length=6.6, leaves=46, seed=3):
    dice = np.random.default_rng(seed)
    kinds = [leaf(*pair) for pair in GREENS]
    out = [place(pole(length * 0.94, 0.055, walnut(), 2), z=0.1, turn=1)]
    for k in range(leaves):
        x = (k / (leaves - 1) - 0.5) * length * 0.9
        up = 1 if k % 2 else -1
        droop = 1 - 0.45 * abs(x / (length / 2)) ** 2
        out.append(place(kinds[dice.integers(4)], x, up * 0.05, 0.1 + dice.uniform(0, 0.35), turn=up * dice.uniform(28, 100) + (0 if up > 0 else 0), tilt=dice.uniform(-22, 22), roll=dice.uniform(-20, 20), scale=droop * dice.uniform(0.72, 1.05)))
    return out


def meadow(length=6.6, seed=8):
    """Grass and a few small flowers, laid as in a flower press."""
    dice = np.random.default_rng(seed)
    # A low bank in front, so that no blade shows where it was cut.
    ways = np.linspace(0, 1, 60)
    crest = [((t - 0.5) * length * 0.96, 0.17 * math.sin(math.pi * t) ** 0.5 + 0.02 * math.sin(23 * t) * math.sin(math.pi * t)) for t in ways]
    under = [((0.5 - t) * length * 0.96, -0.05 * math.sin(math.pi * t) ** 0.5) for t in ways[1:-1]]
    out = [place(slab(outline([*crest, *under]), 0.05, wax('#54803f'), 0.02), y=-0.74, z=0.32)]
    for k in range(120):
        x = (dice.uniform() - 0.5) * length * 0.88
        low = -0.7 + dice.uniform(-0.05, 0.05)
        high = dice.uniform(0.5, 1.15) * (1 - 0.35 * abs(x / (length / 2)))
        lean = dice.uniform(-0.3, 0.3)
        w = dice.uniform(0.035, 0.06)
        blade = outline([(-w, 0), (lean * 0.35 - w * 0.8, high * 0.5), (lean, high), (lean * 0.35 + w * 0.8, high * 0.5), (w, 0)])
        out.append(place(slab(blade, 0.03, wax(GREENS[dice.integers(4)][0]), 0.01), x, low, dice.uniform(0, 0.3), roll=dice.uniform(-15, 15)))
    for x, y in ((-2.5, 0.12), (-1.75, -0.1), (2.1, 0.08), (2.75, -0.14), (0.6, -0.05)):
        out.append(place(slab(line([(0, 0), (0.04, y + 0.72)], 0.03), 0.03, wax('#5c8a46'), 0.01), x - 0.04, -0.72, 0.3))
        out += [place(slab(circle(0.06).move(0.085 * math.cos(k * math.tau / 7), 0.085 * math.sin(k * math.tau / 7)), 0.03, clay('#fbf6e8'), 0.012), x, y, 0.34) for k in range(7)]
        out.append(place(disc(0.055, 0.05, clay('#e9b13b'), 0.02), x, y, 0.36))
    return out


# ---------- books ----------

SPINES = ['#7c2f2b', '#2f5a6b', '#b98d3e', '#3f5d3f', '#5b3a55', '#a8553a', '#d9cba8', '#2b3f5c']


def book(w, h, colour, seed):
    """Its spine, seen from in front."""
    spine = rounded_box(w, h, 0.3, min(w * 0.3, 0.07), leather(colour), seed=seed)
    gold_ = '#e2bf6a' if colour != '#d9cba8' else '#7c2f2b'
    bands = rect(w * 0.8, 0.022)
    lines = bands.move(0, h * 0.36) + bands.move(0, h * 0.31) + bands.move(0, -h * 0.36)
    if seed % 3 == 0:
        lines = lines + rect(w * 0.52, h * 0.16, 0.02).move(0, h * 0.1)
    elif seed % 3 == 1:
        lines = lines + bands.move(0, h * 0.12) + star(4, w * 0.2, 0.4).move(0, -h * 0.1)
    return inlay(spine, lines, enamel(gold_))


def shelf(length=6.6, seed=4):
    dice = np.random.default_rng(seed)
    out = [place(rounded_box(length - 0.1, 0.16, 0.5, 0.03, walnut(), seed=3), 0, -0.68)]
    x, k = -length / 2 + 0.3, 0
    while x < length / 2 - 0.5:
        w, h = dice.uniform(0.2, 0.38), dice.uniform(0.95, 1.22)
        if k % 9 == 6:
            # One leans on its neighbour.
            out.append(place(book(0.24, 1.0, SPINES[k % 8], k), x + 0.24, -0.6 + 0.52, 0.02, turn=12))
            x += 0.46
        else:
            out.append(place(book(w, h, SPINES[(k * 3 + k // 8) % 8], k), x + w / 2, -0.6 + h / 2, dice.uniform(0, 0.08)))
            x += w + 0.012
        k += 1
    return out


def pile(length=6.6, seed=6):
    """Books lying at both rails, on the floor."""
    dice = np.random.default_rng(seed)
    out = [place(rounded_box(length - 0.1, 0.12, 0.6, 0.03, walnut(), seed=12), 0, -0.72)]
    for side, many in ((-1, 4), (1, 3)):
        y = -0.66
        for k in range(many):
            thick, long = dice.uniform(0.2, 0.32), dice.uniform(1.25, 1.75)
            out.append(place(book(thick, long, SPINES[(k * 3 + (side > 0) * 4 + 1) % 8], k + 2 * (side > 0)), side * (length / 2 - 1.15) + dice.uniform(-0.12, 0.12), y + thick / 2, dice.uniform(0, 0.05), turn=90))
            y += thick + 0.008
    return out


# ---------- what lies behind ----------


def dappled(colour):
    """Painted boards in the light that falls through a tree: the shadows of twigs that are not in the picture."""
    dice = np.random.default_rng(12)
    one = slab(outline([(0, 0), (0.35, 0.3), (0.9, 0.34), (1.6, 0), (0.9, -0.34), (0.35, -0.3)]), 0.02, paper('#ffffff'), 0.005)
    stem = slab(line([(0, 0), (3.6, 0)], 0.06), 0.02, paper('#ffffff'), 0.005)
    shades = []
    for k in range(20):
        # One twig in each part of the picture, so that no part of it is bare.
        x, y = (k % 5) * 3 - 7.5 + dice.uniform(-0.8, 0.8), (k // 5) * 3.4 - 5.5 + dice.uniform(-0.8, 0.8)
        turn, size, z = dice.uniform(0, 360), dice.uniform(0.6, 0.85), dice.uniform(0.25, 0.5)
        cos, sin = math.cos(math.radians(turn)), math.sin(math.radians(turn))
        shades.append(place(stem, x, y, z, turn=turn, scale=size))
        for n in range(8):
            t = (0.5 + n * 0.45) * size
            way = 0 if n == 7 else 1 if n % 2 else -1
            shades.append(place(one, x + t * cos, y + t * sin, z, turn=turn + way * dice.uniform(38, 58), scale=size * dice.uniform(0.62, 0.85)))
    for thing in shades:
        thing.visible_camera = False
    boards = plank(14, 14, painted(colour), 0.3, edge=0.02, corner=0, strips=9, seed=2)
    lit, shaded = (studio.shoot(things, (12, 12), (1000, 1000), shadow=0, samples=64)[..., :3] for things in ([boards], [boards, *shades]))
    # Faint enough to write on.
    return lit * 0.74 + shaded * 0.26


def wallpaper(colour, line_):
    stripes = Symbol([loop for k in range(-9, 10) for x in (-0.07, 0.07) for loop in rect(0.03, 13.5).move(k * 0.72 + x, 0).loops])
    return studio.shoot(inlay(plank(14, 14, paper(colour), 0.3, edge=0, corner=0), stripes, paper(line_)), (12, 12), (1000, 1000), shadow=0, samples=64)[..., :3]


# ---------- the skins ----------


def blank(material, seed, line_=None):
    base = tile(1, 1, 0.24, material, 0.14, 0.05, seed=seed)
    return inlay(base, rect(0.84, 0.84, 0.1) + rect(0.795, 0.795, 0.085), line_) if line_ else base


def skins():
    return dict(
        treetop=dict(
            name='Treetop', show=['tile', 'tile-end', 'tile-new'], tied=True, rail_wood=pine(), rung_wood=pine(), wall=lambda: dappled('#cbdac6'), quality=84,
            plain=(maple(), None), end=(stained('#3f7350'), enamel('#dfe9cf')), new=(stained('#e08a2c'), None), crown=branch, foot=meadow,
            colors={'table': '#c5d5c0', 'ink': '#20342a', 'mark': '#b3420f', 'mark-ink': '#ffffff', 'last': '#e08a2c', 'good': '#1f5c3a', 'bad': '#9c2b1c', 'tile-ink': '#33210f', 'end-ink': '#fbfaf0', 'new-ink': '#2b1704', 'key': '#f7faf3', 'key-ink': '#20342a'},
        ),
        library=dict(
            name='Library', show=['tile', 'tile-end', 'tile-new'], tied=False, rail_wood=cherry(), rung_wood=cherry(), wall=lambda: wallpaper('#1f3d45', '#2b4d55'), quality=80,
            plain=(ivory(), None), end=(enamel('#e4b95c'), ink('#8a5f1c')), new=(enamel('#a63a2e'), None), crown=shelf, foot=pile,
            colors={'table': '#1c343a', 'ink': '#f3ead6', 'mark': '#f0c869', 'mark-ink': '#2a1d08', 'last': '#a63a2e', 'good': '#9fd6a4', 'bad': '#f39b86', 'tile-ink': '#2a211a', 'end-ink': '#2c1d06', 'new-ink': '#fff6e8', 'key': '#3a5960', 'key-ink': '#f8f0de'},
        ),
    )


def tiles(s):
    return {kind: blank(material, n, edge) for n, (kind, (material, edge)) in enumerate((('tile', s.plain), ('tile-end', s.end), ('tile-new', s.new)))}


for s in art.skins(**skins()):
    about = {'tile': 'A letter of a word on the ladder', 'tile-end': 'A letter of the first word and of the last', 'tile-new': 'The letter that a step changed'}
    for name, thing in tiles(s).items():
        s.sprite(name, thing, f'{about[name]}. A blank tile, 1 in a picture of 1.2: the page writes on it', **BLANK)
    s.sprite('rung', lambda: rung(s), 'A rung, tied to its rails at both ends. The page pulls it wider between them', size=(WIDE, 0.8), px=(672, 96), samples=64)
    s.sprite('rail', lambda: rail(s), 'One side of the ladder, as high as the ladder', size=(0.7, LONG), px=(63, 810), samples=48, shadow=0)
    s.sprite('crown', lambda: s.crown(), 'What the ladder leads up to, behind its top', size=(7, 2.4), px=(840, 288), samples=64)
    s.sprite('foot', lambda: s.foot(), 'What the ladder stands on, before its foot', size=(7, 1.9), px=(840, 228), samples=64)
    if s.wants('table'):
        save(s.wall(), s.folder / 'table.webp', s.quality)
    s.file('table', 'What lies behind everything. It is cut to the shape of the screen, so keep it even', (1000, 1000))


# ---------- the start screen ----------


def ladder(s, words, pitch, new, size=0.46):
    """A ladder lying on the table, the first word nearest."""
    kinds = tiles(s)
    faces = {'tile': ink(s.words['colors']['tile-ink']), 'tile-end': enamel(s.words['colors']['end-ink']), 'tile-new': ink(s.words['colors']['new-ink'])}
    shake = np.random.default_rng(5)
    wide = len(words[0]) * 1.08
    long = len(words) * pitch + 0.9
    edge = join(rail(s, long))
    out = [place(edge, side * (wide / 2 + 0.37), vary=0) for side in (-1, 1)]
    step = join(*rung(s, wide + 1.54))
    for n, word in enumerate(words):
        y = (n - (len(words) - 1) / 2) * pitch
        out.append(place(step, y=y))
        for k, one in enumerate(word):
            kind = 'tile-end' if n in (0, len(words) - 1) else 'tile-new' if k == new[n] else 'tile'
            out.append(place(inlay(kinds[kind], letter(one, size), faces[kind]), (k - (len(word) - 1) / 2) * 1.08, y + shake.uniform(-0.03, 0.03), 0.3, turn=shake.uniform(-2.5, 2.5)))
    return out


class Look:
    """A skin's stuff, for a scene."""

    def __init__(self, what):
        self.__dict__.update({key: value for key, value in what.items() if key != 'colors'}, words=what)


def scene():
    s = Look(skins()['treetop'])
    return [*ladder(s, ['COLD', 'CORD', 'CARD', 'WARD', 'WARM'], 1.3, [None, 2, 1, 0, None]), place(join(*branch(8.4, 56)), 0.2, 4.45, 0.3, turn=4, scale=1.15)]


def badge():
    s = Look(skins()['treetop'])
    return ladder(s, ['L', 'A', 'W'], 1.25, [None, 0, None], 0.56)


art.cover(scene, table=painted('#cbdac6'), look=(0, 0.25, 0.2), distance=21, height=56, turn=-14, light=30, fstop=6, dark=0.25)
art.icon(badge, table=painted('#cbdac6'), look=(0.05, 0.1, 0.2), distance=8.4, height=70, turn=-10, light=30, fstop=11)
