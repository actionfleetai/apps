"""Draws the pictures of Sixteen Soldiers: blender/run games/sixteen-soldiers/art.py [glass/* cover …] [--draft]

Two sets: painted clay beads on a fired slab with the lines drawn in chalk, and
beads of wound glass on pale marble with the lines let in, in brass. The two
sides differ in light and in pattern as well as in colour."""
import math

import numpy as np
from cupboard import *

art = Art(__file__, quality=84)

# From the outer points to the edge of the board: view.tsx has 0.5 of it in the cells and the rest as frame.
EDGE = 0.66
SIZES = {'soldiers': (4, 8), 'alquerque': (4, 4), 'hourglass': (6, 6)}


def lines_of(which):
    """The lines, from end to end, with the middle of the board at 0, 0."""
    square = [((-2, y), (2, y)) for y in range(-2, 3)] + [((x, -2), (x, 2)) for x in (-2, -1, 1, 2)] + [((-2, -2), (2, 2)), ((-2, 2), (2, -2))]
    if which == 'alquerque':
        return square + [((0, -2), (0, 2))] + [((0, 2 * a), (2 * b, 0)) for a in (-1, 1) for b in (-1, 1)]
    if which == 'soldiers':
        bars = [((-w, side * y), (w, side * y)) for side in (-1, 1) for w, y in ((2, 4), (1, 3))]
        return square + bars + [((0, -4), (0, 4))] + [((2 * a, 4 * b), (-2 * a, 0)) for a in (-1, 1) for b in (-1, 1)]
    bars = [((-y, side * y), (y, side * y)) for side in (-1, 1) for y in (1, 2, 3)]
    return bars + [((0, -3), (0, 3)), ((-3, -3), (3, 3)), ((-3, 3), (3, -3))]


def corners_of(which):
    """Where nobody ever stands: the middle and the size of an ornament there."""
    return {'soldiers': [(1.98 * a, 3 * b, 0.42) for a in (-1, 1) for b in (-1, 1)], 'hourglass': [(2.5 * a, 0, 0.8) for a in (-1, 1)]}.get(which, [])


def points_of(which):
    """Every point where a soldier stands: whole numbers on the lines."""
    found = set()
    for (x, y), (x2, y2) in lines_of(which):
        steps = max(abs(x2 - x), abs(y2 - y))
        found |= {(round(x + (x2 - x) * k / steps), round(y + (y2 - y) * k / steps)) for k in range(steps + 1)}
    inside = {'soldiers': lambda x, y: abs(y) <= 2 or abs(x) in (0, abs(y) - 2), 'alquerque': lambda x, y: True, 'hourglass': lambda x, y: abs(x) in (0, abs(y))}[which]
    return sorted(p for p in found if inside(*p))


def strokes(*parts):
    whole = Strokes([])
    for part in parts:
        whole += Strokes(part.loops)
    return whole


def dots(points, r):
    return strokes(*(circle(r, 32).move(x, y) for x, y in points))


def petals(n, inner, outer, wide, turn=0):
    """A flower of `n` pointed leaves."""
    long = outer - inner
    leaf = Symbol(trace(f'M0 {inner} C{wide} {inner + long * 0.3} {wide * 0.8} {inner + long * 0.7} 0 {outer} C{-wide * 0.8} {inner + long * 0.7} {-wide} {inner + long * 0.3} 0 {inner} Z'))
    return strokes(*(leaf.turn(turn + 360 * k / n) for k in range(n)))


def chalk(ends, width, luck):
    """A line drawn by hand: its edges are never quite straight."""
    (x, y), (x2, y2) = ends
    long = math.hypot(x2 - x, y2 - y)
    on, side = np.array([x2 - x, y2 - y]) / long, np.array([y - y2, x2 - x]) / long
    along = np.linspace(0, long, round(long / 0.07) + 1)
    drift = np.interp(along, along[::8], luck.normal(0, width * 0.13, len(along[::8])))
    edges = [[(x, y) + on * t + side * (d + way * width * luck.uniform(0.34, 0.56)) for t, d in zip(along, drift)] for way in (-1, 1)]
    return Strokes([np.array(edges[0] + edges[1][::-1])])


def drawn(board, lines, material, stroke):
    """The lines on a board, those of each direction a hair above the last: two faces at one height would fight."""
    ways = {}
    for one in lines:
        (x, y), (x2, y2) = one
        ways.setdefault(round(math.degrees(math.atan2(y2 - y, x2 - x))) % 180, []).append(stroke(one))
    for n, parts in enumerate(ways.values()):
        board = inlay(board, strokes(*parts), material, z=n * 0.0005)
    return board


def ornament(which, flower):
    return strokes(*(flower(r).move(x, y) for x, y, r in corners_of(which)))


def rim(w, d, off):
    x, y = w / 2 - off, d / 2 - off
    return [((-x, -y), (x, -y)), ((x, -y), (x, y)), ((x, y), (-x, y)), ((-x, y), (-x, -y))]


def slab_board(which):
    """Fired clay, everything on it in chalk, as on the floor of a courtyard."""
    luck = np.random.default_rng(16)
    w, d = (side + 2 * EDGE for side in SIZES[which])
    white = ink('#f6ecd9')
    board = plank(w, d, terracotta('#b4583a'), 0.3, edge=0.07, corner=0.16, seed=f'{which}slab')
    board = drawn(board, rim(w, d, 0.11), white, lambda one: chalk(one, 0.03, luck))
    board = drawn(board, lines_of(which), white, lambda one: chalk(one, 0.066, luck))
    board = inlay(board, dots(points_of(which), 0.1), white, z=0.002)
    if corners_of(which):
        lotus = lambda r: strokes(petals(8, r * 0.3, r * 0.92, r * 0.17), dots([(r * 0.82 * math.sin(a), r * 0.82 * math.cos(a)) for a in np.arange(8) * math.pi / 4 + math.pi / 8], r * 0.07), circle(r * 0.16))
        board = inlay(board, ornament(which, lotus), white, z=0.0004)
    return board


def marble_board(which):
    """Pale marble; the lines, the points and a star or two are brass, let in."""
    w, d = (side + 2 * EDGE for side in SIZES[which])
    metal = brass(0.35)
    board = plank(w, d, marble_white(vein='#c3c6c4'), 0.3, edge=0.05, corner=0.1, seed=f'{which}marble')
    board = drawn(board, rim(w, d, 0.1), metal, lambda one: line(one, 0.022))
    board = drawn(board, lines_of(which), metal, lambda one: line(one, 0.044))
    board = inlay(board, dots(points_of(which), 0.092), metal, z=0.002)
    if corners_of(which):
        board = inlay(board, ornament(which, lambda r: strokes(petals(4, r * 0.08, r * 0.95, r * 0.2), petals(4, r * 0.08, r * 0.62, r * 0.15, turn=45))), metal, z=0.0004)
    return board


# ---------- the beads ----------

R, HIGH = 0.4, 0.34


def dome(at):
    """How high the back of a bead is, so far from its middle."""
    return HIGH * (0.36 + 0.64 * math.sqrt(max(0.0, 1 - (at / R) ** 2)))


def bead(material, seed):
    a = np.linspace(0, math.pi / 2, 40)
    return lathe([(R * 0.8, 0), (R * 0.95, HIGH * 0.13, 0.03), (R, HIGH * 0.36, 0.02)] + [(R * math.cos(t), dome(R * math.cos(t))) for t in a[1:]], material, seed, 'x')


def band(inner, outer, material, proud=0.004):
    """A painted ring round the back of a bead."""
    steps = [inner + (outer - inner) * t for t in np.linspace(1, 0, 12)]
    return lathe([(outer, dome(outer) - 0.01)] + [(r, dome(r) + proud) for r in steps] + [(inner, dome(inner) - 0.01), (inner * 0.5, 0.05), (inner * 0.4, 0.04)], material, sides=128)


def spots(n, far, r, material, turn=0):
    """Drops of paint in a ring. They stand hardly proud of the bead."""
    return [place(sphere(r, material), far * math.cos(a), far * math.sin(a), dome(far) - r * 1.75, vary=0) for a in np.arange(n) * 2 * math.pi / n + math.radians(turn)]


def trail(material, turns=2.1, start=0.045, end=0.3, r=0.03, sides=10):
    """A thread of molten glass, laid round and round the back of a bead. It thins out at both ends."""
    points, faces, steps = [], [], 150
    for i in range(steps):
        t = i / (steps - 1)
        far, way = start + (end - start) * t, 2 * math.pi * turns * t
        out = np.array([math.cos(way), math.sin(way), 0])
        up = np.array([0, 0, 1]) - out * (dome(far + 0.01) - dome(far - 0.01)) / 0.02
        up /= np.linalg.norm(up)
        side = np.array([out[0] * up[2], out[1] * up[2], -up @ out])
        thick = r * min(1, 8 * (1 - t) + 0.35, 8 * t + 0.35)
        points += [tuple(out * far + (0, 0, dome(far)) + thick * (1.1 * math.cos(a) * side + 0.55 * math.sin(a) * up)) for a in np.arange(sides) * 2 * math.pi / sides]
        if i:
            faces += [((i - 1) * sides + k, (i - 1) * sides + (k + 1) % sides, i * sides + (k + 1) % sides, i * sides + k) for k in range(sides)]
    faces += [tuple(range(sides))[::-1], tuple(range(len(points) - sides, len(points)))]
    return solid(points, faces, material)


def clay_light(seed):
    red = ink('#b3402c')
    return join(bead(glaze('#f4e7cb'), seed), band(0.25, 0.292, red), band(0.105, 0.147, red))


def clay_dark(seed):
    white = ink('#f7efdf')
    return join(bead(lacquer('#1e2b45'), seed), *spots(8, 0.255, 0.043, white, 22), *spots(1, 0, 0.062, white))


def glass_light(seed):
    """Amber glass with a white thread wound on it."""
    return join(bead(enamel('#dd8412'), seed), trail(ink('#fff6e4')))


def glass_dark(seed):
    """Deep blue glass with eyes of white glass melted on."""
    return join(bead(lacquer('#123a7c'), seed), *spots(5, 0.235, 0.075, ink('#f4fafa'), 18))


for s in art.skins(
    courtyard=dict(
        name='Courtyard', show=['light', 'dark'],
        colors={'table': '#26364d', 'ink': '#f6eddc', 'mark': '#ffd76a', 'last': '#9fe0e0', 'good': '#9bd48a', 'bad': '#ff9a80', 'prey': '#ffffff', 'stop': '#20170c'},
        light=clay_light, dark=clay_dark, board=slab_board, cloth=linen('#2a3b54'),
    ),
    glass=dict(
        name='Swirled Glass', show=['light', 'dark'],
        colors={'table': '#cfdcd6', 'ink': '#1f2f33', 'mark': '#a3206e', 'last': '#2a8f83', 'good': '#2f7a43', 'bad': '#b3301f', 'prey': '#c22a1a', 'stop': '#ffffff'},
        light=glass_light, dark=glass_dark, board=marble_board, cloth=felt('#c6d6cf'),
    ),
):
    for side, look in (('light', 'the lighter in colour, with rings or a coil'), ('dark', 'the darker in colour, with white spots')):
        s.sprite(side, lambda: s[side](side), f'A soldier of the {side} side, {look}, from above. It is 0.8 of a cell wide', samples=96)
    for which, (w, d) in SIZES.items():
        size = (w + 2 * EDGE, d + 2 * EDGE)
        s.picture(f'{which}-board', lambda: s.board(which), f'The board from above, edge to edge: the points are a cell apart, and the outer ones {EDGE} cells from the edge', size=size, px=1200 if which == 'soldiers' else 900, quality=74)
    s.picture('table', lambda: plank(16, 16, s.cloth, edge=0, corner=0), 'Behind everything: a cloth', size=(12, 12), px=1100, quality=52)


# ---------- the pictures of the game ----------


def scene(rows):
    """The courtyard board in the middle of a game: 'o' is light, 'x' is dark."""
    things = [slab_board('soldiers')]
    men = {'o': clay_light('cover'), 'x': clay_dark('cover')}
    for j, row in enumerate(rows):
        for i, one in enumerate(row):
            if one in men:
                things.append(place(men[one], i - 2 + 0.02 * ((i * 7 + j * 3) % 5 - 2), 4 - j + 0.02 * ((i * 3 + j * 5) % 5 - 2), 0, turn=(i * 37 + j * 71) % 90))
    return things


GAME = ['x x x', ' xxx ', 'xxx.x', 'x.x.x', '..o..', 'o.xoo', 'ooo.o', ' ooo ', 'o o o']
art.cover(lambda: scene(GAME), look=(0.1, -0.3, 0), distance=10.5, height=33, turn=-24, lens=70, fstop=6.3, focus=(0, 0, 0.3), table=linen('#2a3b54'))
art.icon(lambda: scene(['', '', '', '', '  x', '   o']), look=(0.5, -0.5, 0.1), distance=5.2, height=46, turn=-14, lens=85, fstop=11, table=linen('#2a3b54'))
