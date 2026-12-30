"""Draws the pictures of Nine Men's Morris: blender/run games/nine-mens-morris/art.py [oak/* cover …] [--draft]

A carved oak board with inlaid roads and men of bone and bog oak; the same in slate
and brass, with men of marble; and the game drawn in the sand, with shells against
pebbles. One bare board serves every size of the game. Its roads are pictures of their own, cut out of a board that
has them, so that they lie on the bare one to the pixel; view.tsx puts them there."""
import math

import numpy as np
from cupboard import *

art = Art(__file__, quality=70)

# A bare board is this many cells of the largest game wide, and so many points high.
ACROSS, PX = 7.7, 800
# How wide the edge about the points is, in cells of that game: view.tsx has the same.
BORDER = {7: 0.35, 5: 0.3, 3: 0.5}
MEN = {7: 'nine', 5: 'six', 3: 'three'}
# How wide a rack is, beside the board: view.tsx has the same, as a share of the board.
RACK = ACROSS * 0.115


def roads(wide, diagonals):
    """The roads and the points of a board, in cells of the bare board, from its middle."""
    unit, mid = ACROSS / (wide + 2 * BORDER[wide]), (wide - 1) / 2
    rings = [mid] if wide == 3 else [mid - r for r in range((wide - 1) // 2)]
    corners = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    sides = [(0, -1), (1, 0), (0, 1), (-1, 0)]
    lines = [[(a[0] * r, a[1] * r), (b[0] * r, b[1] * r)] for r in rings for a, b in zip(corners, corners[1:] + corners[:1])]
    inner = 0 if wide == 3 else rings[-1]
    lines += [[(x * mid, y * mid), (x * inner, y * inner)] for x, y in sides + (corners if diagonals else [])]
    points = [(x * r, y * r) for r in rings for x, y in corners + sides] + ([(0, 0)] if wide == 3 else [])
    scale = lambda p: (p[0] * unit, p[1] * unit)
    return [[scale(p) for p in one] for one in lines], [scale(p) for p in points], unit


def far(lines, points, x, y):
    """How far each place is from the nearest road, and from the nearest point."""
    from_line = np.full(np.broadcast(x, y).shape, np.inf)
    for (ax, ay), (bx, by) in lines:
        dx, dy = bx - ax, by - ay
        t = np.clip(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1)
        from_line = np.minimum(from_line, np.hypot(x - ax - t * dx, y - ay - t * dy))
    return from_line, np.minimum.reduce([np.hypot(x - a, y - b) for a, b in points])


def soft(d, inside, outside):
    """1 up to `inside`, 0 from `outside` on, and smooth between."""
    t = np.clip((outside - d) / (outside - inside), 0, 1)
    return t * t * (3 - 2 * t)


# ---------- carved and inlaid ----------


def petals(r, n=6, thin=1.0):
    """A daisy wheel, as carvers draw it with nothing but a pair of compasses."""
    bow = np.linspace(-1, 1, 25)
    side = [(thin * r * (math.sqrt(max(0, 1 - (b / 2) ** 2)) - math.sqrt(0.75)), r * (b + 1) / 2) for b in bow]
    leaf = outline(side + [(-x, y) for x, y in side[-2:0:-1]])
    whole = leaf
    for k in range(1, n):
        whole = whole + leaf.turn(360 / n * k)
    return whole


def carved(s, wide=None, diagonals=False):
    """A board in a frame: bare, or with its roads let in."""
    thing = plank(ACROSS - 0.5, ACROSS - 0.5, s.wood, 0.3, edge=0, corner=0, seed='c', grain=s.grain, spin=0)
    edge = frame(ACROSS - 0.62, ACROSS - 0.62, 0.31, s.rim, line=s.pale, line_at=s.fillet[0], line_width=s.fillet[1], seed='rim', round=0.05)
    parts = [thing, notched(edge, s.pale) if s.notched else edge]
    if wide:
        lines, points, unit = roads(wide, diagonals)
        thick, thin = Strokes([]), Strokes([])
        for a, b in lines:
            thick += line([a, b], 0.125)
            thin += line([a, b], 0.07)
        dots = [Strokes([circle(r, 48).move(x, y).loops[0] for x, y in points]) for r in (0.17, 0.125, 0.05)]
        for k, (what, material) in enumerate(((thick, s.joint), (thin, s.pale), (dots[0], s.joint), (dots[1], s.pale), (dots[2], s.joint))):
            parts.append(extrude(what, 0.003, material, edge=0, z=0.0008 * (k + 1), seed=k))
        if wide > 3:
            r = 0.52 * unit
            parts.append(extrude(ring(r * 1.12, 0.035), 0.002, s.joint, edge=0, z=0.001))
            parts[0] = engrave(thing, petals(r), 0.035, s.cut)
    for one in parts:
        one['vary'] = 0.0
    return parts


def notched(edge, material):
    """A frame with teeth all round, as a knife cuts them: two strokes each."""
    notch, mid, n = 0.125, (ACROSS - 0.31) / 2 + 0.03, 44
    step = (ACROSS - 0.62) / n
    teeth = None
    for k in range(n):
        x = (k + 0.5) * step - (ACROSS - 0.62) / 2
        tooth = outline([(x - step * 0.46, mid - notch / 2), (x + step * 0.46, mid - notch / 2), (x, mid + notch / 2)])
        for turn in (0, 90, 180, 270):
            teeth = teeth + tooth.turn(turn) if teeth else tooth.turn(turn)
    return inlay(edge, teeth, material, z=0)


def rack(s, side):
    """Where men lie who are not on the board: a long groove in the wood of the frame."""
    long, wide, wall = ACROSS - 0.06, RACK - 0.1, 0.07
    turned = lambda w, d, corner: rect(d, w, corner) if side else rect(w, d, corner)
    outside, inside = turned(long, wide, wide / 2), turned(long - 2 * wall, wide - 2 * wall, wide / 2 - wall)
    grain = 'y' if side else 'x'
    # The rim stands on the floor: a groove this long, cut into one bar, comes out torn.
    return [slab(turned(long - wall, wide - wall, (wide - wall) / 2), 0.05, s.floor, edge=0, seed='floor', grain=grain), extrude(outside + inside, 0.15, s.rim, edge=0.03, seed='rack', grain=grain)]


def round_man(material, inside, how):
    """A turned man: bone has a ring and a dot, bog oak a flower, so that no eye has to tell them by colour."""
    thing = disc(0.41, 0.2, material, edge=0.06, rim=0.07, dish=0.025, seed=how)
    if how == 'dot':
        return engrave(engrave(thing, ring(0.225, 0.035), 0.02, inside, z=0.175), circle(0.085), 0.03, inside, z=0.175)
    return engrave(thing, petals(0.26, thin=1.15), 0.02, inside, z=0.175)


# ---------- drawn in the sand ----------


def sand(s, wide=None, diagonals=False, size=ACROSS, seed=3, n=620, press=None):
    """Sand smoothed by a hand, and roads drawn in it with a finger. `press` says how deep it is pressed anywhere else."""
    a = np.linspace(-size / 2, size / 2, n)
    x, y = np.meshgrid(a, a, indexing='ij')
    luck = chance('sand', seed)
    z = np.zeros((n, n))
    for k in range(26):
        way, long = luck.uniform(0, math.pi), 2.2 * 0.86**k
        z += 0.0065 * long * np.sin((x * math.cos(way) + y * math.sin(way)) * 6.28 / long + luck.uniform(0, 6.3))
    grain = luck.normal(size=(n, n))
    z += 0.006 * grain
    if press:
        z += press(x, y)
    if wide:
        lines, points, unit = roads(wide, diagonals)
        # A finger does not go quite straight, nor press everywhere alike.
        shake = 0.03 * np.sin(x * 2.3 + 1) * np.cos(y * 1.9) + 0.012 * np.sin(x * 9 + y * 7)
        from_line, from_point = far(lines, points, x + shake, y - shake)
        force = 1 + 0.16 * np.sin(x * 3.1 + y * 2.2) + 0.05 * grain
        road = 0.03 * np.exp(-(((from_line - 0.14) / 0.05) ** 2)) - 0.075 * np.exp(-((from_line / 0.07) ** 2.4))
        # Where roads meet, a thumb was pressed in.
        hole = 0.035 * np.exp(-(((from_point - 0.26) / 0.045) ** 2)) * soft(-from_line, -0.13, -0.07) - 0.15 * np.exp(-((from_point / 0.165) ** 4))
        there = soft(from_point, 0.2, 0.33)
        z += (road * (1 - there) + hole * there) * force
        if wide > 3:
            # A spiral in the middle, where nothing is played.
            r, turn = np.hypot(x, y), np.arctan2(y, x)
            pitch = 0.17 * unit
            arm = np.abs((r / pitch - turn / (2 * math.pi)) % 1 - 0.5) * pitch
            here = soft(r, 0.42 * unit, 0.5 * unit)
            z -= (0.05 * np.exp(-((arm / 0.05) ** 2)) - 0.016) * here
    index = np.arange(n * n).reshape(n, n)
    faces = np.stack([index[:-1, :-1], index[1:, :-1], index[1:, 1:], index[:-1, 1:]], -1).reshape(-1, 4)
    thing = solid(np.stack([x, y, z], -1).reshape(-1, 3), faces, s.ground, seed='sand', smooth=180)
    thing['vary'] = 0.0
    return thing


def trough(s, side):
    """A rack on the beach: a long hollow in the sand, clear all round."""
    def edge(x, y):
        """How far each place is from the rim of the hollow, less than 0 inside."""
        along, over = (y, x) if side else (x, y)
        half = RACK / 2 - 0.12
        return np.hypot(np.maximum(np.abs(along) - (ACROSS / 2 - 0.12 - half), 0), over) - half

    def press(x, y):
        d = edge(x, y)
        return 0.03 * np.exp(-(((d - 0.03) / 0.035) ** 2)) - 0.13 * soft(d, -0.16, 0.0)

    picture = shoot(sand(s, seed=5, press=press), (ACROSS, ACROSS), (PX, PX), shadow=0, samples=s.samples)
    a = (np.arange(PX) + 0.5) / PX * ACROSS - ACROSS / 2
    clear = soft(edge(*np.meshgrid(a, -a)), 0.03, 0.11)
    high = round(PX * RACK / ACROSS)
    strip = slice((PX - high) // 2, (PX - high) // 2 + high)
    picture = np.concatenate([picture[..., :3], clear[..., None]], 2)
    return picture[:, strip] if side else picture[strip]


def shell(material, w=0.8, ribs=11, seed=0):
    """A cockle, its hinge towards you."""
    m, n = 260, 90
    u, v = np.meshgrid(np.linspace(-1, 1, m), np.linspace(0, 1, n) ** 0.8, indexing='ij')
    # Every rib runs from the hinge to a rim that is nearly round.
    a, wave = u * math.radians(148), 1 + 0.014 * np.cos(u * ribs * math.pi)
    x, y = 0.52 * np.sin(a) * v * wave, (0.5 + 0.47 * np.cos(a)) * v * wave
    dome = np.sqrt(np.clip(1 - v**2.4, 0, 1)) * np.clip(v / 0.16, 0, 1) ** 0.6 * np.clip(1 - np.abs(u) ** 5, 0, 1) ** 0.5
    z = 0.27 * dome + 0.014 * np.cos(u * ribs * math.pi) * np.clip(v * 1.6, 0, 1) * (1 - v**14) + 0.004 * np.sin(v * 44) * v
    x, y = x * w / np.ptp(x), (y - (y.max() + y.min()) / 2) * w / np.ptp(x)
    index = np.arange(m * n).reshape(m, n)
    faces = np.stack([index[:-1, :-1], index[:-1, 1:], index[1:, 1:], index[1:, :-1]], -1).reshape(-1, 4)
    fan = solid(np.stack([x, y, z + 0.02], -1).reshape(-1, 3), faces, material, seed=seed, smooth=180)
    ears = place(rounded_box(w * 0.36, w * 0.13, 0.07, 0.03, material, seed=seed), 0, y.min() + 0.04, 0)
    return join(fan, ears)


def strand(s, wide=None, diagonals=False):
    """The beach, with what the sea left at its corners."""
    things = [sand(s, wide, diagonals)]
    c = ACROSS / 2
    small = shell(s.light, w=0.36)
    left = [
        place(small, -c + 0.42, c - 0.38, 0, turn=28), place(pebble_shape(0.17, 0.13, 0.1, s.dark, seed=4), -c + 0.78, c - 0.24, 0),
        place(shell(s.blush, w=0.3), c - 0.34, -c + 0.42, 0, turn=205), place(pebble_shape(0.2, 0.15, 0.1, pebble('#a98f7c'), seed=8), c - 0.7, -c + 0.25, 0, turn=40),
        place(pebble_shape(0.13, 0.11, 0.08, s.light, seed=9), c - 0.26, -c + 0.76, 0),
    ]
    for one in left:
        one['vary'] = 0.0
    return things + left


# ---------- the skins ----------


def cut_out(s, board, name, wide, near, about):
    """A part of a finished board, clear all round: `near` says how much of it is there."""
    if s.wants(name):
        picture = shoot(board(s, wide, name.startswith('corners')), (ACROSS, ACROSS), (PX, PX), shadow=0, samples=s.samples)
        save(np.concatenate([picture[..., :3], near[..., None]], 2), s.folder / f'{name}.webp', s.quality)
    s.file(name, about, (PX, PX))


def draw_roads(s, board):
    a = (np.arange(PX) + 0.5) / PX * ACROSS - ACROSS / 2
    x, y = np.meshgrid(a, -a)
    for wide, men in MEN.items():
        lines, points, unit = roads(wide, False)
        from_line, from_point = far(lines, points, x, y)
        near = np.maximum(soft(from_line, *s.near_line), soft(from_point, *s.near_point))
        middle = soft(np.hypot(x, y), 0.6 * unit, 0.72 * unit) if wide > 3 else 0
        cut_out(s, board, f'roads-{men}', wide, np.maximum(near, middle), f'The roads for {men} men, to lie on the board: clear but for the lines')
        slant = roads(wide, True)[0][len(lines):]
        ends = [p for one in slant for p in one] + ([p for p in points if abs(abs(p[0]) - abs(p[1])) < 0.01])
        from_line, from_point = far(slant, ends, x, y)
        cut_out(s, board, f'corners-{men}', wide, np.maximum(soft(from_line, *s.near_line), soft(from_point, *s.near_point)), f'The lines across the corners for {men} men, to lie on the roads')


for s in art.skins(
    oak=dict(
        name='Oak and Bone', show=['light', 'dark'],
        colors={'table': '#231b17', 'ink': '#f3e9d8', 'mark': '#ffd36b', 'last': '#ffe2a0', 'good': '#a8dc8c', 'bad': '#f4502f', 'mill': '#ffd36b', 'tray': '#7d5a3b', 'shade': '#000000'},
        make=carved, wood=stained('#99683e'), rim=walnut(), pale=boxwood(), joint=ink('#20140d'), cut=ink('#4b2d18'), grain='y', fillet=(0.035, 0.022), notched=True, floor=stained('#6b4a30'),
        bone=ivory('#f1e4c6'), bog=ebony(), on_bone=ink('#5a3a22'), on_bog=boxwood(), cloth=stained('#4a3528'), samples=20, quality=70, near_line=(0.08, 0.11), near_point=(0.185, 0.215),
    ),
    # The board is the cupboard's clay: its slate, this large, is as blotched as a rough sea.
    slate=dict(
        name='Slate and Brass', show=['light', 'dark'],
        colors={'table': '#1f2f3b', 'ink': '#eef1ef', 'mark': '#ffd98a', 'last': '#fff0c8', 'good': '#9fdcb0', 'bad': '#f2553a', 'mill': '#ffe6ad', 'tray': '#6f7f89', 'shade': '#000000'},
        make=carved, wood=clay('#6d7c86'), rim=slate('#36424a'), pale=ink('#d6ae5e'), joint=ink('#232b31'), cut=ink('#39454d'), grain='z', fillet=(0.1, 0.06), notched=False, floor=clay('#56646e'),
        bone=marble_white(), bog=marble_black('#5f666c'), on_bone=brass(0), on_bog=brass(0), cloth=felt('#22343f'), samples=24, quality=62, near_line=(0.08, 0.11), near_point=(0.185, 0.215),
    ),
    beach=dict(
        name='Beach', show=['light', 'dark'],
        colors={'table': '#d5b483', 'ink': '#33261a', 'mark': '#c2410c', 'last': '#8a5a2c', 'good': '#1f6f5c', 'bad': '#c22d17', 'mill': '#fff4dc', 'tray': '#bf9a66', 'shade': '#d5b483'},
        make=strand, ground=sandstone('#dcbb88'), light=glaze('#ffe9d6'), blush=glaze('#e9a08a'), dark=pebble('#3f4a55'), samples=24, quality=45, near_line=(0.2, 0.34), near_point=(0.32, 0.46),
    ),
):
    if s.id == 'beach':
        s.sprite('light', lambda: shell(s.light), 'A light man: a white shell', samples=72)
        s.sprite('dark', lambda: pebble_shape(0.8, 0.7, 0.36, s.dark, seed=21), 'A dark man: a dark pebble', samples=72)
        if s.wants('board'):
            # The bare sand melts into the sand of the table.
            a = (np.arange(PX) + 0.5) / PX
            fade = 1 - soft(np.minimum(a, 1 - a), 0, 0.04)
            picture = shoot(strand(s), (ACROSS, ACROSS), (PX, PX), shadow=0, samples=s.samples)
            save(np.concatenate([picture[..., :3], np.outer(fade, fade)[..., None]], 2), s.folder / 'board.webp', s.quality)
        s.file('board', 'Bare sand, with shells at two corners, clear at the edge', (PX, PX))
        s.picture('table', lambda: sand(s, size=12, seed=8), 'Behind everything: sand', size=(12, 12), px=640)
    else:
        s.sprite('light', lambda: round_man(s.bone, s.on_bone, 'dot'), 'A light man, with a ring and a dot', samples=72)
        s.sprite('dark', lambda: round_man(s.bog, s.on_bog, 'flower'), 'A dark man, with a flower let in', samples=72)
        s.picture('board', lambda: carved(s), 'The bare board from above, with its frame', size=(ACROSS, ACROSS), px=PX, samples=s.samples)
        s.picture('table', lambda: plank(12, 12, s.cloth, 0.3, edge=0, corner=0, strips=5 if s.id == 'oak' else 1, seed='table', grain='y'), 'Behind everything', size=(12, 12), px=640)
    draw_roads(s, s.make)
    for name, side, about in (('rack', False, 'Where men lie who are not on the board, above and below it'), ('rack-side', True, 'The same, to the left and right of the board')):
        size = (RACK, ACROSS) if side else (ACROSS, RACK)
        px = tuple(round(PX * one / ACROSS) for one in size)
        if s.id != 'beach':
            s.sprite(name, lambda: rack(s, side), about, size, px, samples=s.samples)
        else:
            if s.wants(name):
                save(trough(s, side), s.folder / f'{name}.webp', s.quality)
            s.file(name, about, px)
    if s.id == 'oak':
        oak = s


# ---------- the pictures of the game ----------


def scene(light, dark, spare=()):
    """The oak board with men on these points, in cells from its middle, and some beside it."""
    bone, bog = round_man(oak.bone, oak.on_bone, 'dot'), round_man(oak.bog, oak.on_bog, 'flower')
    things = carved(oak, 7)
    for man, where in ((bone, light), (bog, dark)):
        things += [place(man, x, y, 0, turn=x * 37 + y * 61) for x, y in where]
    return things + [place(bone if side else bog, x, y, z, turn=x * 50) for side, x, y, z in spare]


art.cover(
    lambda: scene([(-1, 1), (-1, 0), (-1, -1), (2, 0), (0, -3), (3, 3)], [(0, 1), (1, 1), (-2, 2), (1, -1), (-3, 0), (0, 2)], [(0, 4.6, -1.2, -0.3), (0, 4.75, -1.1, -0.1), (0, 5.3, -2.2, -0.3), (1, -4.7, 0.6, -0.3)]),
    quality=82, look=(-0.2, -0.35, 0), distance=13.6, height=34, turn=-22, fstop=5.6, focus=(-1, -1, 0.2), table=stained('#3f2d22'),
)
art.icon(lambda: scene([(-1, 0), (-1, -1)], [(0, -1)]), look=(-0.5, -0.55, 0.1), distance=5.2, height=48, turn=-20, fstop=9, focus=(-1, -1, 0.2))
