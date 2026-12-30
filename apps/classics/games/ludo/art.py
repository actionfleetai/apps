"""Draws the pictures of ludo: blender/run games/ludo/art.py [painted/* cover …] [--draft]

Three boards of the same 15 × 15 cells: painted wood let into walnut, a sewn
pachisi cloth with lacquered pieces, and sweets on icing. The four sides differ by
the head of their pieces before their colour: a ball, a cube, a cone and a
double cone, and the same signs are on their lanes."""
import math
from types import SimpleNamespace

import numpy as np
from cupboard import *

art = Art(__file__)

SEATS = ['red', 'green', 'yellow', 'blue']
SHAPES = ['a ball', 'a cube', 'a pointed cone', 'a diamond']
FRAME = 0.25
# The first quarter of the way round, as in board.ts: columns and rows, corner 0 at the bottom left.
QUARTER = [(6, 13), (6, 12), (6, 11), (6, 10), (6, 9), (5, 8), (4, 8), (3, 8), (2, 8), (1, 8), (0, 8), (0, 7), (0, 6)]
WAITING = [(0.8, 9.9), (4.2, 9.9), (0.8, 13.1), (4.2, 13.1)]
DONE = [(6.25, 8.2), (7, 8.2), (7.75, 8.2), (7, 7.6)]
STARS = [8, 21, 34, 47]


def turned(col, row, quarters):
    for _ in range(quarters % 4):
        col, row = 14 - row, col
    return col, row


def spot(col, row):
    """The middle of a cell on the board in Blender, whose middle is at 0, 0."""
    return col - 7, 7 - row


def ring_at(place):
    return spot(*turned(*QUARTER[place % 13], place // 13))


def sign(seat, size):
    """The mark of a side, as wide as `size`."""
    r = size / 2
    return [circle(r), rect(size * 0.86, size * 0.86, 0.02), outline([(-r, -r * 0.78), (r, -r * 0.78), (0, r * 0.96)]), outline([(0, -r * 1.1), (r * 0.95, 0), (0, r * 1.1), (-r * 0.95, 0)])][seat]


# ---------- pieces ----------

def head(seat, z, material, r=0.235):
    """What a side is told by. `z` is where it begins; all are about as high as they are wide."""
    if seat == 0:
        return lathe([(r * math.cos(a), z + r * 0.92 + r * math.sin(a)) for a in np.linspace(-1.2, math.pi / 2, 28)], material)
    if seat == 1:
        return place(rounded_box(r * 1.72, r * 1.72, r * 1.72, 0.045, material), 0, 0, z - 0.01, turn=28)
    if seat == 2:
        return lathe([(r * 0.42, z - 0.03), (r * 0.42, z + 0.05), (r * 1.3, z + 0.06, 0.03), (r * 1.28, z + 0.1, 0.03), (0.03, z + r * 2.2, 0.028), (0, z + r * 2.21)], material)
    return lathe([(r * 0.22, z - 0.03), (r * 1.1, z + r * 1.3, 0.025), (0.022, z + r * 2.65, 0.02), (0, z + r * 2.66)], material)


def pawn(seat, paint, trim):
    """Turned wood dipped in paint, with a pale collar."""
    body = lathe([(0.35, 0), (0.37, 0.05, 0.04), (0.35, 0.14, 0.04), (0.29, 0.2, 0.05), (0.165, 0.45, 0.16), (0.125, 0.66, 0.05), (0.1, 0.72)], paint)
    collar = lathe([(0.1, 0.63), (0.205, 0.655, 0.03), (0.205, 0.7, 0.03), (0.1, 0.725)], trim)
    return join(body, collar, head(seat, 0.71, paint))


def beehive(seat, lacquer_, gilt):
    """The pieces of chaupar: a low turned dome with rings in gold."""
    body = lathe([(0.33, 0), (0.37, 0.06, 0.05), (0.36, 0.2, 0.06), (0.32, 0.24, 0.015), (0.32, 0.27, 0.015), (0.33, 0.31, 0.03), (0.27, 0.46, 0.08), (0.2, 0.52, 0.015), (0.2, 0.55, 0.015), (0.2, 0.6, 0.04), (0.12, 0.7)], lacquer_)
    rings = [lathe([(r - 0.05, z - 0.03), (r, z - 0.024, 0.02), (r, z + 0.024, 0.02), (r - 0.05, z + 0.03)], gilt) for r, z in ((0.342, 0.255), (0.225, 0.535))]
    return join(body, *rings, head(seat, 0.68, lacquer_, 0.24))


def sweet(seat, jelly, cream):
    """A gumdrop in a paper cup of icing, with a boiled sweet on top."""
    cup = lathe([(0.3, 0), (0.365, 0.03, 0.03), (0.385, 0.15, 0.03), (0.3, 0.17)], cream)
    drop = lathe([(0.32, 0.12), (0.335, 0.2, 0.05), (0.27, 0.5, 0.12), (0.16, 0.66, 0.08), (0.08, 0.7)], jelly)
    collar = lathe([(0.08, 0.62), (0.19, 0.64, 0.03), (0.19, 0.7, 0.03), (0.08, 0.72)], cream)
    return join(cup, drop, collar, head(seat, 0.69, jelly, 0.245))


# ---------- boards ----------

def chip(material, size=0.93, corner=0.07, high=0.05, edge=0.022):
    return tile(size, size, high, material, corner=corner, edge=edge)


def board(s):
    """Everything lies on the ground a little raised, as inlay that was not sanded quite flat."""
    things = [place(rounded_box(15 + 2 * FRAME, 15 + 2 * FRAME, 0.5, 0.12, s.ground, seed='ground'), 0, 0, -0.5)]
    cell = chip(s.cell, corner=s.corner)
    for place_ in range(52):
        x, y = ring_at(place_)
        if place_ % 13:
            things.append(place(cell, x, y))
    for seat in range(4):
        paint = s.paints[seat]
        lane = inlay(chip(paint, corner=s.corner), sign(seat, 0.4), s.pale)
        things.append(place(chip(paint, corner=s.corner), *ring_at(seat * 13)))
        for k in range(5):
            things.append(place(lane, *spot(*turned(7, 13 - k, seat))))
        # The triangle in the middle that the lane leads to.
        points = [(0, -0.09), (1.37, -1.46), (-1.37, -1.46)]
        a = math.radians(-90 * seat)
        things.append(slab([(x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a)) for x, y in points][:: -1], 0.05, paint, edge=0.022))
        things += yard(s, seat, *spot(*turned(2.5, 11.5, seat)))
    return things


def yard(s, seat, x, y):
    paint = s.paints[seat]
    nest = s.nest_of(s.nest, seat)
    whole = [place(tile(5.88, 5.88, 0.07, paint, corner=s.round, edge=0.03), x, y), place(s.trim(nest, seat, paint), x, y, 0, vary=0)]
    for col, row in WAITING:
        a, b = spot(*turned(col, row, seat))
        dish = lathe([(0.52, 0.09), (0.52, 0.125, 0.015), (0.43, 0.125, 0.015), (0.42, 0.103), (0, 0.103)], paint)
        whole.append(place(dish, a, b))
        if s.light_wells:
            whole.append(place(disc(0.425, 0.108, s.nest, edge=0), a, b))
    return whole


def pad(material, seat, corner=0.34):
    return tile(5.0, 5.0, 0.1, material, corner=corner, edge=0.025, seed=f'nest{seat}')


def medallion(material, seat):
    """A round patch, scalloped along its edge."""
    points = [((2.72 + 0.09 * abs(math.sin(8 * a))) * math.cos(a), (2.72 + 0.09 * abs(math.sin(8 * a))) * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 240, endpoint=False)]
    return slab(points, 0.1, material, edge=0.02, seed=f'nest{seat}')


def plain(nest, seat, paint):
    return inlay(nest, ring(1.12, 0.09) + sign(seat, 1.15), paint)


def added(symbols):
    whole = symbols[0]
    for one in symbols[1:]:
        whole = whole + one
    return whole


def round_about(symbol, n, r):
    """A symbol n times in a circle, each with its foot to the middle."""
    return added([symbol.turn(360 / n * k).move(-r * math.sin(2 * math.pi / n * k), r * math.cos(2 * math.pi / n * k)) for k in range(n)])


def flower(nest, seat, paint):
    """Sewn on: a flower round the sign, buds between the pieces, and stitches along the edge."""
    petal = svg('M 0 0 C .34 .3 .32 .7 0 1 C -.32 .7 -.34 .3 0 0 Z', 0.6)
    small = svg('M 0 0 C .34 .3 .32 .7 0 1 C -.32 .7 -.34 .3 0 0 Z', 0.34)
    sewn = inlay(nest, round_about(petal, 8, 0.86) + sign(seat, 0.76), paint)
    sewn = inlay(sewn, round_about(small, 16, 1.36) + round_about(petal, 4, 2.16) + round_about(rect(0.17, 0.05, 0.02), 64, 2.58), thread())
    return sewn


def thread():
    return felt('#a9702a')


def sprinkles(nest, seat, paint):
    """Strands of sugar lie about the sign, none of them under a piece."""
    chance = np.random.default_rng(seat + 5)
    middle = spot(*turned(2.5, 11.5, seat))
    wells = [np.subtract(spot(*turned(col, row, seat)), middle) for col, row in WAITING]
    strands = []
    while len(strands) < 34:
        x, y = chance.uniform(-2.2, 2.2, 2)
        clear = math.hypot(x, y) > 1.42 and all(math.hypot(x - a, y - b) > 0.72 for a, b in wells) and all(math.hypot(x - a, y - b) > 0.34 for a, b, _ in strands)
        if clear:
            strands.append((x, y, chance.uniform(0, 180)))
    return inlay(nest, ring(1.12, 0.2) + sign(seat, 1.05) + added([rect(0.22, 0.07, 0.034).turn(turn).move(x, y) for x, y, turn in strands]), paint)


# ---------- what is thrown ----------

def cowrie(open_, shell, inside, ring_):
    """A shell on its back shows its opening; else its back, with a ring of brown."""
    def field(x, y, z):
        wide = 0.3 - 0.05 * y
        d = np.sqrt((x / wide) ** 2 + (y / 0.42) ** 2 + ((z - 0.17) / 0.19) ** 2)
        body = (d - 1) * 0.19
        if not open_:
            return body
        middle = x - 0.035 * np.cos(y * 5)
        slot = np.sqrt((middle / 0.055) ** 2 + (y / 0.36) ** 2) - 1
        teeth = 0.02 * np.cos(y * 62) * np.clip(1 - np.abs(middle) / 0.17, 0, 1)
        body = body + np.where(np.abs(y) < 0.34, np.maximum(teeth, 0) * 0.9, 0)
        return np.maximum(body, -np.maximum(slot * 0.05, 0.2 - z))
    def hoop(x, y, z):
        """The ring on its back, a hair above the shell."""
        oval = np.sqrt((x / (0.2 - 0.04 * y)) ** 2 + ((y + 0.01) / 0.29) ** 2)
        return np.maximum(field(x, y, z) - 0.004, np.maximum(np.abs(oval - 1) * 0.2 - 0.028, 0.2 - z))

    box = ((-0.42, -0.5, -0.03), (0.42, 0.5, 0.4))
    thing = sculpt(field, box, step=0.011, material=shell)
    return join(thing, place(rounded_box(0.2, 0.7, 0.1, 0.04, inside), 0, 0, 0.12) if open_ else sculpt(hoop, box, step=0.008, material=ring_))


def thrown(s):
    # Only the sweets have dice of their own. The other skins take theirs from kit/art/dice/.
    if 'dice' in s.stuff:
        for n in range(1, 7):
            s.sprite(f'die-{n}', lambda: place(die(n, 2 if n in (1, 6) else 1, s.dice, pips=s.pips, size=0.76, round=0.14, pip=0.082, spread=0.205), 0, 0), f'The die showing {n}, from above', px=144, samples=48)
    for face, about in ((0, 'its back: it counts nothing'), (1, 'its opening: it counts')):
        s.sprite(f'cowrie-{face}', lambda: place(cowrie(face, s.shell if face else s.back, s.dark, s.hoop), 0, 0, turn=-14), f'A cowrie shell showing {about}', px=144, samples=48)


for s in art.skins(
    painted=dict(
        name='Painted Wood', from_=['dice/ivory'], show=['pawn-1', 'pawn-3'],
        colors={'table': '#33413a', 'ink': '#f6efe0', 'mark': '#ffd873', 'last': '#f0b53c', 'good': '#9bd48a', 'bad': '#f0644c', 'ring': '#ffec9c', 'star': '#7a5230', 'light': '#fbf1dc',
                'seat1': '#c13a2b', 'seat2': '#2f7d57', 'seat3': '#e0a32a', 'seat4': '#2f5f9e'},
        piece=pawn, paints=[painted('#c13a2b'), painted('#2f7d57'), painted('#e0a32a'), painted('#2f5f9e')], neck=painted('#fbf1dc'),
        ground=walnut(), cell=maple(), nest=maple(), pale=painted('#fbf1dc'), corner=0.07, trim=plain, nest_of=pad, round=0.42, light_wells=False,
        shell=ivory('#f0dfc0'), dark=ink('#4a2d1e'), back=ivory('#d3a266'), hoop=ivory('#7d4522'),
    ),
    cloth=dict(
        name='Pachisi Cloth', from_=['dice/ivory'], show=['pawn-4', 'pawn-2'],
        colors={'table': '#e6d3b1', 'ink': '#3b2119', 'mark': '#c9551f', 'last': '#d98a2b', 'good': '#3f7a52', 'bad': '#b3261e', 'ring': '#ffec9c', 'star': '#a8323a', 'light': '#f3dfae',
                'seat1': '#b52a34', 'seat2': '#1f6b52', 'seat3': '#d9902f', 'seat4': '#2b3f7e'},
        piece=beehive, paints=[felt('#b52a34'), felt('#1f6b52'), felt('#dc9632'), felt('#2b3f7e')], neck=gold(),
        coats=[lacquer('#c4242b'), lacquer('#1c8460'), lacquer('#f0a62a'), lacquer('#2f4ea6')],
        ground=felt('#4a1d2b'), cell=felt('#f3e4c3'), nest=felt('#f3e4c3'), pale=felt('#f2dfae'), corner=0.03, trim=flower, nest_of=medallion, round=0.2, light_wells=True,
        shell=ivory('#f3e2c2'), dark=ink('#4a2d1e'), back=ivory('#d3a266'), hoop=ivory('#7d4522'),
    ),
    candy=dict(
        name='Sweet Shop', show=['pawn-1', 'pawn-2'],
        colors={'table': '#f9dfd6', 'ink': '#4a2a35', 'mark': '#7a3f8f', 'last': '#f2a03d', 'good': '#2f8f5f', 'bad': '#cf2f4a', 'ring': '#cdb0ff', 'star': '#c2587f', 'light': '#fffaf2',
                'seat1': '#e2485c', 'seat2': '#4fae7c', 'seat3': '#f2b63a', 'seat4': '#4b8fd0'},
        piece=sweet, paints=[enamel('#e2485c'), enamel('#4fae7c'), enamel('#f2b63a'), enamel('#4b8fd0')], neck=glaze('#fffaf2'),
        coats=[glaze('#e2485c'), glaze('#4fae7c'), glaze('#f2b63a'), glaze('#4b8fd0')],
        ground=enamel('#f3b3c0'), cell=enamel('#fffdf8'), nest=enamel('#fffdf8'), pale=enamel('#fffdf8'), corner=0.3, trim=sprinkles, nest_of=lambda material, seat: pad(material, seat, 1.5), round=1.6, light_wells=False,
        dice=glaze('#fffaf2'), pips=glaze('#b0405a'), shell=glaze('#ffeeda'), dark=ink('#6a2f3a'), back=glaze('#f0a3b2'), hoop=glaze('#fffaf2'),
    ),
):
    coats = s.stuff.get('coats', s.paints)
    for n in range(4):
        s.sprite(f'pawn-{n + 1}', lambda: s.piece(n, coats[n], s.neck), f'A piece of {SEATS[n]}, told by its head: {SHAPES[n]}. Its foot is on the lower part of the picture', size=(1, 1.5), camera='stand', foot=0.3, samples=72)
    s.picture('board', lambda: board(s), f'The 15 × 15 board from above with a rim {FRAME} cells wide: red at the bottom left, then clockwise. Stars and the signs on the start squares are drawn by the page', size=(15 + 2 * FRAME, 15 + 2 * FRAME), px=1100)
    thrown(s)


# ---------- the pictures of the game ----------

def scene():
    """The painted board in the middle of a game. Red has just thrown a six."""
    paints = [painted('#c13a2b'), painted('#2f7d57'), painted('#e0a32a'), painted('#2f5f9e')]
    things = board(SimpleNamespace(ground=walnut(), cell=maple(), nest=maple(), pale=painted('#fbf1dc'), corner=0.07, trim=plain, nest_of=pad, round=0.42, light_wells=False, paints=paints))
    men = [pawn(seat, paints[seat], painted('#fbf1dc')) for seat in range(4)]
    out = [(0, 2), (0, 7), (3, 4), (2, 10), (1, 22), (3, 48), (2, 31)]
    things += [place(men[seat], *ring_at(place_), 0.05, turn=place_ * 31) for seat, place_ in out]
    for seat, waits in enumerate(((0, 2), (0, 1, 3), (1, 2), (0, 3))):
        things += [place(men[seat], *spot(*turned(*WAITING[k], seat)), 0.11, turn=k * 40) for k in waits]
    things.append(place(men[0], *spot(7, 10), 0.05))
    things.append(place(die(6, 2, ivory(), pips=ink('#2b211b'), size=0.92, round=0.16, pip=0.095, spread=0.2), -2.9, -4.75, 0.1, turn=24))
    return things


art.cover(scene, look=(-1.55, -3.0, 0.4), distance=13.8, height=28, turn=-20, lens=85, fstop=9, focus=(-1.4, -4.2, 0.6), table=felt('#33413a'))
art.icon(scene, look=(-1.75, -4.35, 0.5), distance=6.6, height=27, turn=-16, lens=85, fstop=8, focus=(-1, -4, 0.6), table=felt('#33413a'))
