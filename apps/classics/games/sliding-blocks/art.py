"""Draws the pictures of Sliding Blocks: blender/run games/sliding-blocks/art.py [harbour/* cover …] [--draft]

A piece fills its cells: `1x3-a` is one wide and three high. Of each size there
are two that look different and play the same. `out-1x2` and `out-2x2` are the
ones to bring out, and have a star. `board-long` holds 6 × 7 cells and is open
at the top, `board-big` 4 × 5 and at the bottom: EDGE is what lies round them."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

from cupboard import *
from workshop import studio

art = Art(__file__, quality=80)
SCRATCH = Path('/tmp/classics-work/games/sliding-blocks')
SCRATCH.mkdir(parents=True, exist_ok=True)

# Cells across and down, and the edge round them: top, right, bottom, left. view.tsx has the same.
LONG = dict(cols=6, rows=7, edge=(1.2, 0.5, 0.5, 0.5), gap=(2, 1), top=True)
BIG = dict(cols=4, rows=5, edge=(0.5, 0.5, 1.4, 0.5), gap=(1, 2), top=False)
# How thick the wall is where the way out goes through it.
WALL = 0.42
ARROW = outline([(-0.17, -0.02), (0, 0.17), (0.17, -0.02), (0.06, -0.02), (0.06, -0.17), (-0.06, -0.17), (-0.06, -0.02)]).scale(1.25)
SIZES = [(1, 1), (1, 2), (2, 1), (1, 3), (3, 1)]


# ---------- water ----------


def clouds(px, size, seed):
    """Soft blots from 0 to 1, about `size` points across, that meet at the edges."""
    n = max(2, round(px / size))
    small = np.tile(chance('water', seed).random((n, n)), (3, 3)).astype('f')
    whole = np.asarray(Image.fromarray(small).resize((px * 3, px * 3), Image.BICUBIC))
    return whole[px : 2 * px, px : 2 * px]


def water(low, high, px=1000, light=0.5, seed=1):
    """Still water in the sun, from above: a net of light on it, never the same twice."""
    colour = lambda c: np.array([int(c[k : k + 2], 16) / 255 for k in (1, 3, 5)])
    deep = clouds(px, px / 3, f'{seed}a') * 0.65 + clouds(px, px / 9, f'{seed}b') * 0.35
    net = np.zeros((px, px))
    for k, (size, much) in enumerate(((px / 11, 0.6), (px / 19, 0.4))):
        field = clouds(px, size, f'{seed}n{k}') * 0.7 + clouds(px, size * 0.5, f'{seed}m{k}') * 0.3
        net += much * np.exp(-((np.abs(field - 0.5) / 0.035) ** 1.2))
    net = np.clip(net * (0.25 + 0.95 * clouds(px, px / 5, f'{seed}c')), 0, 1)
    whole = colour(low) + (colour(high) - colour(low)) * deep[..., None]
    whole = whole + (1 - whole) * net[..., None] * light * np.array([0.55, 0.85, 0.85])
    return Image.fromarray((np.clip(whole, 0, 1) * 255).astype('uint8'))


def surface(name, *how, **more):
    """Water as a material for the face of a sheet."""
    file = SCRATCH / f'{name}.png'
    water(*how, **more).save(file)
    return picture(str(file), 0.35)


# ---------- boats ----------


def smooth(points, turns=3):
    """A round line about the corners of a figure. A corner given twice stays sharper."""
    p = np.array(points, float)
    for _ in range(turns):
        q = np.roll(p, -1, 0)
        p = np.stack([p * 0.75 + q * 0.25, p * 0.25 + q * 0.75], 1).reshape(-1, 2)
    return p


def hull(w, h, stern=0.82, bow=0.3, full=0.12):
    """The outline of a boat with its bow up. `bow` is how much of its length runs to the point."""
    x, y = w / 2, h / 2
    b = y - bow * h
    half = [(x * stern * 0.6, -y), (x * stern, -y + 0.04), (x, -y + 0.3 * h), (x, b), (x * (0.62 + full), b + (y - b) * 0.55), (0.03, y)]
    return outline(smooth([(-a, c) for a, c in half[::-1]] + half))


def inside(symbol, by):
    """The same outline, `by` further in all round."""
    l, b, r, t = symbol.box
    return symbol.scale((r - l - 2 * by) / (r - l), (t - b - 2 * by * 1.25) / (t - b))


def boat(shape, paint_, floor, rail=0.095, high=0.26, deck=0.16, line_=None):
    """A hull with a rail round it, and a deck of planks a little lower."""
    inner = inside(shape, rail)
    # The two are painted alike, and do not share a side.
    parts = [slab(inside(shape, 0.02), deck, paint_, 0.02), extrude(shape + inner, high, paint_, 0.022)]
    l, b, r, t = inner.box
    planks = extrude(inside(shape, rail * 0.6), 0.03, floor, 0, z=deck, grain='y')
    seams = Strokes([])
    n = max(3, round((r - l) / 0.105))
    for k in range(1, n):
        x = l + (r - l) * k / n
        reach = [y for px, y in inner.loops[0] if abs(px - x) < 0.05]
        if reach:
            seams += line([(x, min(reach) + 0.01), (x, max(reach) - 0.01)], 0.011, round=False)
    parts.append(inlay(planks, seams, ink('#5c4630')))
    if line_:
        middle = inside(shape, rail * 0.6) + inside(shape, rail * 0.82)
        parts.append(extrude(middle, 0.004, line_, 0, z=high - 0.001))
    return parts


def cabin(w, d, high, wall, roof, z=0.18, y=0.0, x=0.0, glass_='#24414e'):
    """A house on deck: walls with a dark band of windows, and a roof that stands over them."""
    return [
        place(tile(w, d, high, wall, 0.05, 0.02), x, y, z),
        place(tile(w + 0.012, d + 0.012, high * 0.4, enamel(glass_), 0.05, 0.005), x, y, z + high * 0.45),
        place(tile(w + 0.07, d + 0.07, 0.045, roof, 0.07, 0.02), x, y, z + high),
    ]


def bench(w, y, wood, z=0.21, d=0.1):
    return place(tile(w, d, 0.035, wood, 0.02, 0.01), 0, y, z)


def starred(r, x, y, z, colour):
    return place(extrude(star(5, r, 0.45), 0.03, colour, 0.01), x, y, z)


SAND, WHITE, RED = '#f2c230', '#f6f1e4', '#d1442f'


def dinghy(paint_, wood):
    shape = hull(0.62, 0.86, 0.8, 0.34)
    return [boat(shape, paint_, wood, 0.085, 0.2, 0.09, enamel(WHITE)), bench(0.5, 0.05, wood, 0.15), bench(0.44, -0.24, wood, 0.15)]


def tub(paint_, wood):
    """A round boat with a stool in it."""
    return [boat(circle(0.4), paint_, wood, 0.085, 0.2, 0.09, enamel(WHITE)), place(coil(0.17, 5), 0.02, -0.03, 0.12)]


def coil(r, turns, colour='#d9c08c'):
    """A rope laid down in rounds."""
    return join(*[extrude(ring(r * (k + 1) / turns, r / turns * 0.86), 0.05, linen(colour), 0.015) for k in range(turns)])


def fisher(paint_, wood):
    shape = hull(0.76, 1.84, 0.8, 0.27)
    return [
        boat(shape, paint_, wood, line_=enamel(WHITE)), cabin(0.4, 0.42, 0.22, enamel(WHITE), enamel('#c9d6d2'), y=0.14),
        place(coil(0.15, 4), 0.0, 0.56, 0.19), place(tile(0.42, 0.34, 0.1, wood, 0.03, 0.02), 0, -0.5, 0.19),
    ]


def rower(paint_, wood):
    shape = hull(0.7, 1.84, 0.5, 0.36, 0.05)
    oar = join(extrude(line([(0, -0.62), (0, 0.5)], 0.035), 0.03, maple(), 0.01), extrude(rect(0.1, 0.32, 0.05).move(0, 0.62), 0.03, maple(), 0.01))
    return [boat(shape, paint_, wood, 0.085, line_=enamel(WHITE)), *[bench(0.56, y, wood) for y in (0.36, -0.06, -0.48)], place(oar, 0.1, -0.05, 0.255, turn=3), place(oar, -0.1, -0.08, 0.255, turn=-2)]


def barge(paint_, wood):
    shape = hull(0.8, 2.86, 0.92, 0.13, 0.22)
    crates = [('#b98a52', 0.86), ('#c9593f', 0.42), ('#5b88a0', -0.02), ('#d8b04c', -0.46)]
    box = lambda colour: inlay(tile(0.5, 0.39, 0.15, stained(colour), 0.02, 0.015), rect(0.4, 0.29) + rect(0.35, 0.24), ink('#4a3524'))
    return [boat(shape, paint_, wood, 0.09, line_=enamel(WHITE)), *[place(box(c), 0, y, 0.19) for c, y in crates], cabin(0.42, 0.34, 0.2, enamel(WHITE), enamel('#c9d6d2'), y=-1.04)]


def yacht(paint_, wood):
    shape = hull(0.76, 2.88, 0.62, 0.42, 0.06)
    sail = lathe([(0, 0), (0.05, 0.02), (0.085, 0.3), (0.075, 0.9), (0.04, 1.22), (0, 1.24)], painted('#f3ecdb'))
    mast = lathe([(0, 0), (0.05, 0), (0.045, 0.3), (0, 0.32)], maple())
    bands = [place(extrude(rect(0.17, 0.03), 0.02, enamel(RED), 0.004), 0, -0.42 - 0.3 * k, 0.485) for k in range(3)]
    return [
        boat(shape, paint_, wood, 0.085, line_=enamel(WHITE)), place(tile(0.36, 0.7, 0.1, wood, 0.12, 0.03), 0, 0.34, 0.19), place(tile(0.18, 0.24, 0.02, enamel('#24414e'), 0.05, 0.01), 0, 0.46, 0.29),
        place(tile(0.4, 0.13, 0.07, cherry(), 0.03, 0.02), 0, -1.12, 0.185), place(tile(0.4, 0.13, 0.07, cherry(), 0.03, 0.02), 0, -0.66, 0.185), place(sail, 0, 0.08, 0.4, tilt=-90), place(mast, 0, 0.1, 0.19), bands,
    ]


def leader():
    """The boat to bring out: the yellow one, with a star on its roof."""
    shape = hull(0.8, 1.86, 0.84, 0.27)
    return [
        boat(shape, enamel(SAND), maple(), 0.1, 0.28, line_=enamel(WHITE)), cabin(0.5, 0.62, 0.24, enamel(WHITE), enamel(RED), y=-0.08),
        starred(0.19, 0, -0.08, 0.465, enamel(WHITE)), place(coil(0.13, 4), 0, 0.5, 0.19), place(tile(0.44, 0.16, 0.06, cherry(), 0.03, 0.02), 0, -0.68, 0.19),
    ]


def ferry():
    """The big one to bring out: it is alike at both ends."""
    x, y = 0.92, 0.93
    shape = outline(smooth([(-0.45, -y), (0.45, -y), (x, -0.62), (x, 0.62), (0.45, y), (-0.45, y), (-x, 0.62), (-x, -0.62)], 4))
    seats = [place(tile(0.2, 0.62, 0.06, cherry(), 0.03, 0.02), sx * 0.62, 0, 0.19) for sx in (-1, 1)]
    ends = [place(tile(0.62, 0.13, 0.06, cherry(), 0.03, 0.02), 0, sy * 0.68, 0.19) for sy in (-1, 1)]
    rings = [place(extrude(ring(0.1, 0.05), 0.05, enamel(RED), 0.02), sx * 0.58, sy * 0.52, 0.19) for sx in (-1, 1) for sy in (-1, 1)]
    return [boat(shape, enamel(SAND), maple(), 0.12, 0.28, line_=enamel(WHITE)), seats, ends, rings, cabin(0.84, 0.92, 0.24, enamel(WHITE), enamel(RED)), starred(0.32, 0, 0, 0.465, enamel(WHITE))]


BOATS = {
    '1x1-a': lambda: turned(dinghy(enamel('#3f8f7a'), pine()), 0),
    '1x1-b': lambda: tub(enamel('#c8653f'), oak()),
    '1x2-a': lambda: fisher(enamel('#2f7d6b'), oak()),
    '1x2-b': lambda: rower(enamel('#b5523a'), pine()),
    '2x1-a': lambda: turned(rower(enamel('#e58a5a'), oak()), -90),
    '2x1-b': lambda: turned(fisher(enamel('#3a6ea5'), pine()), 90),
    '1x3-a': lambda: yacht(enamel('#5a84b8'), oak()),
    '1x3-b': lambda: barge(enamel('#7a4a63'), oak()),
    '3x1-a': lambda: turned(barge(enamel('#3b5c7e'), oak()), 90),
    '3x1-b': lambda: turned(yacht(enamel('#2f7d6b'), pine()), -90),
    'out-1x2': leader,
    'out-2x2': ferry,
}


def turned(things, degrees):
    return [place(join(*studio._flat(things)), turn=degrees)]


# ---------- blocks ----------


def wooden(w, h, wood, cloth, seed, sign=None):
    """A block with a felt top, let into it."""
    long = 'x' if w > h else 'y'
    body = rounded_box(w - 0.05, h - 0.05, 0.42, 0.065, wood, seed=seed, grain=long)
    body = cut(body, place(tile(w - 0.25, h - 0.25, 0.1, corner=0.1, edge=0), z=0.385))
    parts = [body, place(tile(w - 0.262, h - 0.262, 0.05, cloth, 0.095, 0.016, seed=seed), z=0.365)]
    if sign:
        parts.append(place(extrude(star(5, sign, 0.45), 0.03, ebony(), 0.01), z=0.41))
    return parts


SAGE, SLATE, WINE = '#7f9a73', '#51708a', '#8a4a55'
BLOCKS = {
    '1x1-a': (maple, '#d9cfae'), '1x1-b': (cherry, SAGE), '1x2-a': (maple, SLATE), '1x2-b': (cherry, SAGE), '2x1-a': (cherry, SLATE), '2x1-b': (maple, SAGE),
    '1x3-a': (maple, WINE), '1x3-b': (cherry, '#d9cfae'), '3x1-a': (cherry, WINE), '3x1-b': (maple, SLATE),
}


# ---------- boards ----------


def walls(plan, wall, segment):
    """The four sides, broken where the way out is: `segment(x, y, w, h)` makes each."""
    cols, rows = plan['cols'], plan['rows']
    x, y, k = cols / 2, rows / 2, WALL
    first, wide = plan['gap']
    s = 1 if plan['top'] else -1
    g0, g1 = first - x - 0.02, first - x + wide + 0.02
    out = x + k
    return [
        segment(-x - k / 2, 0, k, rows, 'left'), segment(x + k / 2, 0, k, rows, 'right'), segment(0, -s * (y + k / 2), 2 * out, k, 'far'),
        segment((-out + g0) / 2, s * (y + k / 2), g0 + out, k, 'gate1'), segment((g1 + out) / 2, s * (y + k / 2), out - g1, k, 'gate2'),
    ], (g0, g1, s * (y + k / 2), s)


def quay(plan):
    """A quay of cut stone about shallow water, with a light on each side of the way out."""
    def segment(x, y, w, h, name):
        n = max(1, round(max(w, h)))
        rock = sandstone('#c9b99a')
        bits = []
        for k in range(n):
            off = (k - (n - 1) / 2) * max(w, h) / n
            bw, bh = (w / n, h) if w > h else (w, h / n)
            bits.append(place(rounded_box(bw - 0.015, bh - 0.015, 0.34, 0.035, rock, seed=f'{name}{k}'), x + (off if w > h else 0), y + (0 if w > h else off), -0.02))
        return bits

    sides, (g0, g1, gy, s) = walls(plan, WALL, segment)
    x, y = plan['cols'] / 2, plan['rows'] / 2
    iron = lambda: lathe([(0, 0), (0.09, 0), (0.06, 0.04), (0.055, 0.1), (0.095, 0.13), (0.08, 0.17), (0, 0.18)], painted('#39434a'))
    posts = [place(iron(), sx * (x + WALL / 2), py, 0.32) for sx in (-1, 1) for py in np.arange(-y + 0.5, y, 2)]
    lamp = lambda colour: join(lathe([(0, 0), (0.15, 0), (0.14, 0.05), (0.11, 0.08), (0.105, 0.2), (0, 0.2)], enamel(WHITE)), place(lathe([(0, 0), (0.105, 0), (0.105, 0.03), (0.08, 0.1), (0, 0.13)], enamel(colour)), z=0.2))
    lights = [place(lamp(c), px, gy, 0.32) for c, px in ((('#d1442f', g0 - 0.21), ('#3f9a5f', g1 + 0.21)))]
    # An arrow afloat in the channel, for whoever does not know yet which way is out.
    y_out = gy + s * 0.5
    sign = place(extrude(ARROW.turn(0 if s > 0 else 180), 0.03, enamel(WHITE), 0.01), (g0 + g1) / 2, y_out, 0)
    return [sides, posts, lights, sign]


def crate(plan, wood, cloth):
    """A tray of dark wood, lined with cloth, with a sill that leads out."""
    sides, (g0, g1, gy, s) = walls(plan, WALL, lambda x, y, w, h, name: place(rounded_box(w, h, 0.42, 0.05, wood, seed=name, grain='x' if w > h else 'y'), x, y, -0.08))
    floor = plank(plan['cols'] + 0.1, plan['rows'] + 0.1, cloth, 0.06, 0, 0)
    deep = (plan['edge'][0] if plan['top'] else plan['edge'][2]) - 0.12
    y = s * (plan['rows'] / 2 + deep / 2 - 0.02)
    sill = place(plank(g1 - g0 - 0.02, deep + 0.04, wood, 0.08, 0.03, 0.08, seed=9, grain='y'), (g0 + g1) / 2, y, -0.004)
    sign = place(extrude(ARROW.turn(0 if s > 0 else 180), 0.012, brass(), 0.004), (g0 + g1) / 2, y + s * WALL / 2, -0.006)
    return [sides, floor, sill, sign]


def frame_of(plan):
    """The size of the picture in cells, and the middle of it when the middle of the cells is at 0."""
    top, right, bottom, left = plan['edge']
    return (plan['cols'] + left + right, plan['rows'] + top + bottom), ((right - left) / 2, (top - bottom) / 2)


def board(s, name, plan, things, about, basin=None, px=1100):
    """A board with its shadow on the table. `basin` is the water in it: it fades out through the gap."""
    size, middle = frame_of(plan)
    px = tuple(round(side * px / max(size)) for side in size)
    s.parts[name] = {'file': f'{name}.webp', 'about': about, 'size': list(px)}
    s.cells[name] = size
    if not s.wants(name):
        return
    things = things()
    unit = px[0] / size[0]
    top, right, bottom, left = plan['edge']
    floor = []
    if basin:
        w, h = plan['cols'] + 0.4, plan['rows'] + 2 * WALL - 0.1
        floor = [place(sheet(w, h, face=basin, corner=0), 0, 0, -0.03)]
    shot = studio.shoot([*things, *floor], size, px, middle=middle, shadow=0, samples=28)
    if basin:
        # Past the wall the water is the sea's, which lies behind the picture. Further out only the arrow is there.
        y = (np.arange(px[1]) + 0.5) / unit
        edge = top if plan['top'] else top + plan['rows']
        far = (edge - y) if plan['top'] else (y - edge)
        first, wide = plan['gap']
        x = (np.arange(px[0]) + 0.5) / unit - left
        gate = np.outer(np.where(far > WALL, 1, np.clip(1 - far / WALL, 0, 1)), (x > first - 0.06) & (x < first + wide + 0.06)) + np.ones((px[1], 1)) * ~((x > first - 0.06) & (x < first + wide + 0.06))
        shot[..., 3] *= gate
    solid_ = Image.fromarray((np.clip(shot[..., 3], 0, 1) * 255).astype('uint8'))
    # The shadow on the table, down and to the right.
    soft = np.asarray(solid_.filter(ImageFilter.GaussianBlur(unit * 0.09))) / 255
    move = round(unit * 0.07)
    dark = np.zeros_like(soft)
    dark[move:, move:] = soft[:-move, :-move]
    dark *= 0.45
    a = shot[..., 3]
    whole = a + dark * (1 - a)
    shot[..., :3] *= (a / np.maximum(whole, 1e-6))[..., None]
    shot[..., 3] = whole
    save(shot, s.folder / f'{name}.webp', 74)


ABOUT = {
    'long': 'The yard for long pieces: 6 × 7 cells with 0.5 round them, and 1.2 at the top, where it is open above the third column',
    'big': 'The yard for the big block: 4 × 5 cells with 0.5 round them, and 1.4 at the foot, where it is open under the two middle columns',
}


def about(name):
    size = name.split('-')[0 if name[0] != 'o' else 1].replace('x', ' × ')
    return f'The piece to bring out, {size} cells, with a star' if name[0] == 'o' else f'A piece of {size} cells, across and down; -a and -b only look different'


def table(s, image, px=900):
    s.parts['table'] = {'file': 'table.webp', 'about': 'Behind everything', 'size': [px, px]}
    if s.wants('table'):
        save(image(px), s.folder / 'table.webp', 50)


def cloth_table(px):
    shot = studio.shoot(plank(12, 12, felt('#234238'), 0.1, 0, 0), (9, 9), (px, px), shadow=0, samples=16)
    return Image.fromarray((np.clip(shot[..., :3], 0, 1) * 255).astype('uint8'))


SEA = ('#0f4a5a', '#17606c')
BAY = ('#2b8a90', '#46a8a4')

for s in art.skins(
    harbour=dict(name='Harbour', show=['out-1x2', '1x2-a', '1x1-b'], colors={'table': '#14535f', 'ink': '#f7f4e8', 'mark': '#ffe27a', 'last': '#cfeee6', 'good': '#a8e6a0', 'bad': '#ffb3a0'}),
    blocks=dict(name='Wood and felt', show=['out-2x2', '1x2-a', '1x1-b'], colors={'table': '#234238', 'ink': '#f5efe2', 'mark': '#ffd873', 'last': '#c9d6bd', 'good': '#a6d68f', 'bad': '#f19a86'}),
):
    boats = s.id == 'harbour'
    for name in [f'{w}x{h}-{k}' for w, h in SIZES for k in 'ab'] + ['out-1x2', 'out-2x2']:
        w, h = (int(n) for n in name.replace('out-', '').split('-')[0].split('x'))
        if boats:
            things = BOATS[name]
        elif name[0] == 'o':
            things = lambda w=w, h=h: wooden(w, h, walnut(), felt('#d9a22c'), 3, 0.24 if w == 1 else 0.5)
        else:
            things = lambda w=w, h=h, name=name: wooden(w, h, BLOCKS[name][0](), felt(BLOCKS[name][1]), name)
        s.sprite(name, things, about(name), size=(w, h), px=132, samples=40)
    if boats:
        bay = surface('bay', *BAY, light=0.5, seed=4) if s.wants('board-long') or s.wants('board-big') else None
        board(s, 'board-long', LONG, lambda: quay(LONG), ABOUT['long'], bay)
        board(s, 'board-big', BIG, lambda: quay(BIG), ABOUT['big'], bay)
        table(s, lambda px: water(*SEA, px, light=0.3, seed=2))
    else:
        board(s, 'board-long', LONG, lambda: crate(LONG, walnut(), felt('#2c3330')), ABOUT['long'])
        board(s, 'board-big', BIG, lambda: crate(BIG, walnut(), felt('#2c3330')), ABOUT['big'])
        table(s, cloth_table)


def cell(name, col, row):
    """A boat with its top left corner in a cell of the long yard."""
    w, h = (int(n) for n in name.replace('out-', '').split('-')[0].split('x'))
    return place(join(*studio._flat(BOATS[name]())), *at(col + (w - 1) / 2, row + (h - 1) / 2, 6, 7), -0.02)


def scene():
    """The yellow boat has the way clear at last."""
    fleet = [
        cell('out-1x2', 2, 0), cell('3x1-b', 3, 0), cell('1x3-a', 0, 0), cell('1x2-a', 1, 1), cell('2x1-a', 2, 3), cell('1x3-b', 4, 1), cell('1x2-b', 5, 2),
        cell('2x1-b', 0, 4), cell('3x1-a', 3, 5), cell('1x2-b', 2, 4),
    ]
    floor = place(sheet(6.4, 7.7, face=surface('bay-near', *BAY, 1800, light=0.5, seed=4), corner=0), 0, 0, -0.03)
    return [quay(LONG), floor, fleet]


def sea():
    return place(sheet(36, 36, face=surface('sea-near', *SEA, 3000, light=0.3, seed=2), corner=0), 0, 8, -0.05)


if art.wants('cover'):
    art.cover(scene, table=sea(), look=(-0.35, 1.5, 0.2), distance=10.5, height=43, turn=-24, fstop=9, focus=(-0.5, 2.6, 0.4), dark=0.3)
if art.wants('icon'):
    art.icon(lambda: [cell('out-1x2', 2, 0), quay(LONG), cell('3x1-b', 3, 0), cell('2x1-a', 2, 2), cell('1x3-a', 0, 0), cell('1x2-a', 1, 1), place(sheet(6.4, 7.7, face=surface('bay-near', *BAY, 1800, light=0.5, seed=4), corner=0), 0, 0, -0.03)],
             table=sea(), look=(-0.5, 2.55, 0.2), distance=4.7, height=50, turn=-22, fstop=11)
