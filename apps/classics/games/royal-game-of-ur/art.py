"""Draws the pictures of the Royal Game of Ur: blender/run games/royal-game-of-ur/art.py [inlay/* cover …] [--draft]

The first board is after the one from the royal tombs of Ur, about 2600 BC: tiles
of shell, lapis lazuli and red limestone, set in bitumen. The second is carved out
of one plank. A picture of a board stands upright, three squares wide, with a clear
strip at each side: view.tsx lays the pieces that wait and those that are done
there, and its STRIP and FRAME are the ones below."""
from types import SimpleNamespace

from cupboard import *

art = Art(__file__)

STRIP, FRAME = 1.5, 0.1
RIM = 0.09
# What is on each square, from the near end to the far end: the rows at the sides, and the one in the middle.
SIDES = {0: 'rosette', 1: 'eyes', 2: 'dots', 3: 'eyes', 6: 'rosette', 7: 'dots'}
MIDDLE = ['gems', 'dots', 'eyes', 'rosette', 'gems', 'dots', 'eyes', 'gems']
SQUARES = [(col, near, MIDDLE[near] if col == 1 else SIDES[near]) for col in range(3) for near in range(8) if col == 1 or near in SIDES]


def together(symbols):
    whole = Strokes([])
    for one in symbols:
        whole += Strokes(one.loops)
    return whole


def leaf(long, wide):
    """An outline pointed at both ends, lying along x."""
    # Two arcs of a circle through the points.
    r = (long * long + wide * wide) / (4 * wide)
    half = math.asin(long / 2 / r)
    a = np.linspace(-half, half, 20)
    top = np.stack([r * np.sin(a), r * np.cos(a) - (r - wide / 2)], 1)
    return outline([*top, *(top[::-1] * (1, -1))[1:-1]])


def petals(count, r, long, wide, turn=0.0):
    return together(leaf(long, wide).move(r).turn(turn + 360 * k / count) for k in range(count))


FOUR = [(x, y) for x in (-1, 1) for y in (-1, 1)]


# ---------- squares let in: each is a list of what lies on the tile, from below ----------


def patterns(s):
    corners = [(x * 0.23, y * 0.23) for x, y in FOUR]
    lines = together([rect(0.022, 0.8), rect(0.8, 0.022)])
    return {
        'rosette': (s.rose, [(petals(8, 0.235, 0.33, 0.15, 22.5), s.leaf), (petals(8, 0.255, 0.27, 0.075), s.bright), (circle(0.075), s.bright), (circle(0.03), s.leaf)]),
        'eyes': (s.tile, [(lines, s.mark)] + [(together(leaf(0.34, 0.2).move(x, y) for x, y in corners), s.mark), (together(leaf(0.25, 0.125).move(x, y) for x, y in corners), s.tile), (together(circle(0.045).move(x, y) for x, y in corners), s.bright)]),
        'dots': (s.tile, [(ring(0.095, 0.045), s.mark), (circle(0.028), s.mark)] + [thing for x, y in FOUR for thing in ((ring(0.095, 0.045).move(x * 0.25, y * 0.25), s.mark), (circle(0.028).move(x * 0.25, y * 0.25), s.bright))]),
        'gems': (s.tile, [(together(rect(0.2, 0.2).turn(45).move(x * 0.29, y * 0.29) for x in (-1, 0, 1) for y in (-1, 0, 1) if (x + y) % 2 == 0), s.mark), (together(rect(0.1, 0.1).turn(45).move(x * 0.29, y * 0.29) for x in (-1, 0, 1) for y in (-1, 0, 1) if (x + y) % 2), s.bright)]),
    }


def let_in(s, pattern, seed):
    ground, layers = pattern
    thing = tile(0.93, 0.93, 0.12, ground, corner=0.02, edge=0.012, seed=seed)
    for n, (symbol, material) in enumerate(layers):
        thing = inlay(thing, symbol, material, z=0.12 + n * 0.0015, seed=f'{seed}{n}')
    return thing


# ---------- squares carved: the plank shows between them ----------


def carve(s, kind, seed):
    thing = tile(0.92, 0.92, 0.12, s.rose if kind == 'rosette' else s.tile, corner=0.03, edge=0.015, seed=seed, grain='y')
    if kind == 'rosette':
        thing = engrave(thing, petals(8, 0.25, 0.32, 0.17, 22.5), 0.035, s.leaf)
        thing = engrave(thing, ring(0.075, 0.025), 0.025, s.leaf)
    elif kind == 'eyes':
        thing = engrave(thing, together(leaf(0.3, 0.13).turn(45 * (1 if x == y else -1)).move(x * 0.2, y * 0.2) for x, y in FOUR), 0.025, s.mark)
    elif kind == 'dots':
        for x, y in [(0, 0), *((x * 0.25, y * 0.25) for x, y in FOUR)]:
            thing = engrave(thing, ring(0.075, 0.028).move(x, y), 0.022, s.mark)
    else:
        thing = engrave(thing, ring(0.3, 0.035), 0.022, s.mark)
        thing = engrave(thing, rect(0.2, 0.2).turn(45), 0.025, s.mark)
    return thing


# ---------- the board ----------


def board(s):
    outer = lambda grow: [(x * (w + grow), y) for x, w, y in (
        (1, 1.5, -4 - grow), (1, 1.5, 0 + grow), (1, 0.5, 0 + grow), (1, 0.5, 2 - grow), (1, 1.5, 2 - grow), (1, 1.5, 4 + grow),
        (-1, 1.5, 4 + grow), (-1, 1.5, 2 - grow), (-1, 0.5, 2 - grow), (-1, 0.5, 0 + grow), (-1, 1.5, 0 + grow), (-1, 1.5, -4 - grow))]
    # The tiles stand a little proud of what they are set in.
    base = slab(outline(outer(RIM)), 0.3, s.base, edge=0.025, seed='base', grain='y')
    base.data.transform(place(base, 0, 0, -0.35).matrix_basis)
    things = [base]
    for material, at_, wide in s.lines:
        things.append(extrude(line(outer(at_), wide, closed=True, round=False), 0.004, material, edge=0, z=-0.0495))
    kinds = {}
    for col, near, kind in SQUARES:
        # Every tile of a kind is cut from another piece.
        seed = f'{kind}{len(kinds) % 3}'
        kinds[col, near] = let_in(s, patterns(s)[kind], seed) if s.inlaid else carve(s, kind, seed)
        x, y = at(col, 7 - near, 3, 8)
        things.append(place(kinds[col, near], x, y, -0.12, turn=0 if s.inlaid else (col * 7 + near) % 2 * 180))
    return join(*things)


# ---------- the pieces and the dice ----------


def light_piece(s):
    thing = disc(0.44, 0.15, s.light, edge=0.045, seed='light')
    thing = inlay(thing, ring(0.375, 0.065), s.on_light, seed='ring')
    return inlay(thing, circle(0.1), s.on_light, z=0.15, seed='dot')


def dark_piece(s):
    thing = disc(0.44, 0.15, s.dark, edge=0.045, seed='dark')
    return inlay(thing, together(circle(0.072).move(x * 0.2, y * 0.2) for x, y in [(0, 0), *FOUR]), s.on_dark, seed='dots')


def tetra(s, marked, size=1.16):
    """One of four triangles with its corners cut off. Two of the corners are marked; the
    marks of those that lie on the table look away from whoever stands above it."""
    # The planes are as far from its middle as `size`, the length of an edge, makes them.
    near, tip = size / math.sqrt(24), size * math.sqrt(3 / 8)
    flat = tip - size * 0.2
    ways = [(0, 0, 1)] + [(math.cos(a) * math.sqrt(8) / 3, math.sin(a) * math.sqrt(8) / 3, -1 / 3) for a in (math.pi / 2, math.pi * 7 / 6, math.pi * 11 / 6)]

    def field(x, y, z):
        whole = None
        for wx, wy, wz in ways:
            along = x * wx + y * wy + (z - near) * wz
            for side in (-along - near, along - flat):
                whole = side if whole is None else -melt(-whole, -side, 0.035)
        return whole

    r = size * 0.56
    cut_at = near + flat - size * (0.1 if marked else 0)

    def part(low, high, material):
        return sculpt(field, ((-r, -r, low), (r, r, high)), 0.013, material, seed=f'die{marked}', smooth=50)

    body = part(-0.02, cut_at + 0.02, s.die)
    return join(body, part(cut_at, near + flat + 0.02, s.tip)) if marked else body


INLAY = dict(
    name='Shell and Lapis', show=['piece-1', 'piece-2'], inlaid=True,
    colors={'table': '#4a3426', 'ink': '#f6ecd9', 'mark': '#ffc24a', 'last': '#ffd98a', 'way': '#e9dcc0', 'good': '#a9d48c', 'bad': '#f0907c'},
    base=slate('#221d19'), lines=[(sandstone('#b5432f'), 0.045, 0.05)],
    tile=ivory('#e3d4b2'), rose=slate('#1d3a82'), mark=slate('#1e3f8a'), leaf=ivory('#f3e8cf'), bright=sandstone('#b9402c'),
    light=ivory('#fbf3e0'), on_light=sandstone('#b9402c'), dark=slate('#23262b'), on_dark=ivory('#f3e6c8'),
    die=ivory('#f1e4c6'), tip=ink('#b52f1f'), top=stained('#4b3426', 0.1),
)

for s in art.skins(
    inlay=INLAY,
    carved=dict(
        name='Carved Wood', from_=['tops/linen'], show=['piece-1', 'piece-2'], inlaid=False,
        colors={'table': '#d9cbb2', 'ink': '#2f2013', 'mark': '#0b8794', 'last': '#f2d38a', 'way': '#f3dfb8', 'good': '#2f6b2a', 'bad': '#a32c17'},
        base=walnut(), lines=[], tile=cherry(), rose=ebony(), mark=ink('#4a2513'), leaf=brass(0.2), bright=brass(0.2),
        light=maple(), on_light=walnut(), dark=ebony(), on_dark=brass(0.2),
        die=boxwood(), tip=ink('#7c1f12'),
    ),
):
    s.sprite('piece-1', lambda: light_piece(s), 'The first side: a light disc with a ring')
    s.sprite('piece-2', lambda: dark_piece(s), 'The second side: a dark disc with five dots')
    s.sprite('tetra-0', lambda: tetra(s, False), 'A die with four corners, from above: the corner that is up is plain, and counts nothing')
    s.sprite('tetra-1', lambda: tetra(s, True), 'A die with four corners, from above: the corner that is up is marked, and counts 1')
    s.sprite('board', lambda: board(s), f'The board, upright, with a clear strip of {STRIP} squares at each side for the pieces that are off it, and {FRAME} all round', size=(3 + 2 * STRIP + 2 * FRAME, 8 + 2 * FRAME), px=128, samples=28)
    if s.inlaid:
        s.picture('table', lambda: plank(20, 20, s.top, 0.2, edge=0, corner=0, strips=6, seed=3, grain='y'), 'What the board lies on: it fills the screen, cut at the sides to fit', size=(14, 14), px=1200, quality=80)


# ---------- the pictures of the game ----------


def scene():
    """The inlaid board in the middle of a game, with a throw beside its waist."""
    s = SimpleNamespace(**INLAY)
    light, dark = light_piece(s), dark_piece(s)
    on = [(light, 2, 6, 9), (light, 1, 3, -20), (light, 1, 6, 30), (light, 2, 2, 4), (dark, 1, 4, 12), (dark, 0, 3, -8), (dark, 1, 1, 25), (dark, 0, 0, 0)]
    things = [board(s)]
    for piece, col, near, turn in on:
        x, y = at(col, 7 - near, 3, 8)
        things.append(place(piece, x + turn * 0.001, y - turn * 0.001, 0, turn=turn))
    # Off the board they lie on the table, some on another.
    things += [place(piece, x, y, z - 0.35, turn=turn) for piece, x, y, z, turn in ((light, 2.35, -1.6, 0, 20), (light, 2.2, -2.5, 0, -30), (light, 2.42, -1.75, 0.152, 50), (dark, -2.3, -0.9, 0, 10), (dark, -2.5, -1.85, 0, 40))]
    plain, marked = tetra(s, False, 1.1), tetra(s, True, 1.1)
    things += [place(die, x, y, -0.35, turn=turn) for die, x, y, turn in ((marked, 1.35, 1.35, 20), (plain, 2.3, 1.05, -35), (marked, 1.55, 0.45, 65), (marked, 2.6, 0.2, 5))]
    return things


art.cover(scene, look=(0.35, 0.0, 0), distance=11.5, height=36, turn=-28, lens=70, fstop=7, focus=(0.9, 0.3, 0), table=walnut())
art.icon(scene, look=(0.05, -0.45, 0), distance=6.2, height=48, turn=-24, lens=85, fstop=9, table=walnut())
