"""Draws the pictures of Tigers and Goats: blender/run games/tigers-and-goats/art.py [brass/* cover …] [--draft]

Two sets: beasts cast in brass and white metal on an ebony board with brass let
in, and painted clay toys on a painted clay board. The beasts are modelled from
round bars and balls that melt into each other; both look to the left, the
tiger's face turned to whoever plays."""
import math

import numpy as np
from cupboard import *
from mathutils import Matrix
from workshop.shapes import _attribute, _points

art = Art(__file__, quality=84)

STANDS = dict(size=(1.1, 1.2), px=213, camera='stand', foot=0.36, tilt=42, samples=72)


# ---------- modelling ----------


def bar(x, y, z, path, melted=0.0):
    """How far each point is from a round bar through (x, y, z, r), …"""
    best = None
    for a, b in zip(path, path[1:]):
        a, b = np.array(a, float), np.array(b, float)
        d = b[:3] - a[:3]
        t = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / max(d @ d, 1e-9), 0, 1)
        far = np.sqrt((x - a[0] - t * d[0]) ** 2 + (y - a[1] - t * d[1]) ** 2 + (z - a[2] - t * d[2]) ** 2) - (a[3] + t * (b[3] - a[3]))
        best = far if best is None else melt(best, far, melted) if melted else np.minimum(best, far)
    return best


def egg(x, y, z, at, size):
    """How far each point is from an egg, near enough."""
    k = np.sqrt(sum(((v - m) / s) ** 2 for v, m, s in zip((x, y, z), at, size)))
    return (k - 1) * min(size)


def all_of(soft, *parts):
    whole = parts[0]
    for part in parts[1:]:
        whole = melt(whole, part, soft)
    return whole


def turned(at, turn):
    """From sideways, forwards and up at a head to places in the room: `turn` is how far it looks round from the left to the front."""
    a = math.radians(turn)
    ahead, right = np.array((-math.cos(a), -math.sin(a), 0)), np.array((-math.sin(a), math.cos(a), 0))
    return lambda side, front, up: tuple(np.array(at) + ahead * front + right * side + (0, 0, up))


def daub(thing, dark, *paints):
    """Paints it: `dark(x, y, z)` is how dark, for stripes, and each of `paints` is
    where a colour goes, a function that is above 0 there, and its material."""
    mesh = thing.data
    co = _points(mesh)
    if dark is not None:
        _attribute(mesh, 'deep', 'FLOAT', np.clip(dark(*co.T), 0, 0.93))
    if paints:
        middle = np.empty(len(mesh.polygons) * 3, 'f')
        mesh.polygons.foreach_get('center', middle)
        middle = middle.reshape(-1, 3).astype(float)
        slots = np.zeros(len(middle), 'i')
        for where, material in paints:
            mesh.materials.append(material)
            slots[where(*middle.T) > 0] = len(mesh.materials) - 1
        mesh.polygons.foreach_set('material_index', slots)
    return thing


# ---------- the tiger ----------

HEAD = (-0.235, -0.085, 0.535)
# How far its face is turned from the left to the front, in degrees.
LOOKS = 62
face = turned(HEAD, LOOKS)


def _tiger_stripes(x, y, z):
    """1 on a stripe, 0 between them: bands over the back, rings on the tail, lines on the brow."""
    soft = lambda v, w: np.clip(v / w + 0.5, 0, 1)
    lean = x + 0.22 * np.abs(z - 0.36) + 0.012 * np.sin(z * 31 + x * 9)
    wave = np.cos((lean + 0.012) * 2 * math.pi / 0.098)
    # Broad on the back, and thinner down the flanks until they end.
    body = soft(wave - np.interp(z, [0.2, 0.3, 0.42, 0.5], [1.0, 0.72, 0.25, -0.05]), 0.35) * (x > -0.13) * (x < 0.285)
    legs = soft(np.cos(z * 2 * math.pi / 0.075) - 0.45, 0.4) * (z > 0.13) * (z < 0.27) * (np.abs(x) > 0.1)
    tail = soft(np.cos(np.arctan2(z - 0.52, x - 0.27) * 5.5) + 0.05, 0.4) * (x > 0.27) * (z > 0.36)
    away = np.sqrt(sum((v - m) ** 2 for v, m in zip((x, y, z), HEAD)))
    a = math.radians(LOOKS)
    side = (x - HEAD[0]) * -math.sin(a) + (y - HEAD[1]) * math.cos(a)
    front = (x - HEAD[0]) * -math.cos(a) + (y - HEAD[1]) * -math.sin(a)
    up = z - HEAD[2]
    brow = soft(np.cos(up * 2 * math.pi / 0.05 + 0.6) - 0.35, 0.4) * (np.abs(side) < 0.055 - 0.2 * np.abs(up - 0.08)) * (up > 0.045)
    cheek = soft(np.cos((up - 0.35 * np.abs(side)) * 2 * math.pi / 0.062) - 0.3, 0.4) * (np.abs(side) > 0.1) * (up < 0.075) * (up > -0.08) * (front < 0.1)
    head = np.maximum(brow, cheek)
    return np.where(away < 0.205, head, np.maximum(body, np.maximum(legs, tail)))


def tiger(material, stout=0.0, cut_in=0.007, dark=0.88, step=0.0075, paints=(), eye=None, nose=None, seed=1):
    def field(x, y, z):
        near = lambda path, melted=0.02: bar(x, y, z, path, melted)
        ball = lambda at, r: bar(x, y, z, [(*at, r), (*at, r)])
        body = all_of(
            0.05,
            near([(-0.16, 0, 0.385, 0.128), (0.02, 0, 0.36, 0.118), (0.175, 0, 0.375, 0.122)], 0.05),
            egg(x, y, z, (-0.15, 0, 0.37), (0.12, 0.135, 0.145)),
            egg(x, y, z, (0.19, 0, 0.33), (0.125, 0.135, 0.145)),
        )
        legs = np.minimum.reduce([
            near([(-0.17, -0.085, 0.31, 0.062), (-0.235, -0.09, 0.19, 0.05), (-0.25, -0.09, 0.1, 0.047)]),
            near([(-0.13, 0.085, 0.31, 0.062), (-0.1, 0.09, 0.19, 0.05), (-0.09, 0.09, 0.1, 0.047)]),
            near([(0.2, -0.085, 0.3, 0.075), (0.255, -0.09, 0.2, 0.05), (0.225, -0.09, 0.1, 0.045)]),
            near([(0.17, 0.085, 0.3, 0.075), (0.15, 0.09, 0.2, 0.05), (0.1, 0.09, 0.1, 0.045)]),
        ])
        paws = np.minimum.reduce([egg(x, y, z, (px, py, 0.093), (0.068, 0.055, 0.04)) for px, py in ((-0.275, -0.09), (-0.115, 0.09), (0.2, -0.09), (0.075, 0.09))])
        tail = near([(0.27, 0, 0.4, 0.04), (0.35, 0.01, 0.4, 0.033), (0.405, 0.01, 0.47, 0.031), (0.395, 0.01, 0.57, 0.03), (0.33, 0.01, 0.63, 0.032), (0.27, 0.01, 0.62, 0.034)], 0.03)
        head = all_of(
            0.03,
            near([(-0.17, -0.02, 0.44, 0.105), (*face(0, -0.02, 0), 0.11)]),
            egg(x, y, z, face(0, 0, 0.01), (0.148, 0.135, 0.13)),
            ball(face(-0.045, 0.105, -0.045), 0.05), ball(face(0.045, 0.105, -0.045), 0.05),
            ball(face(0, 0.09, -0.075), 0.048),
            ball(face(-0.105, -0.0, -0.035), 0.055), ball(face(0.105, 0.0, -0.035), 0.055),
        )
        for side in (-1, 1):
            ear = less(egg(x, y, z, face(side * 0.105, -0.02, 0.118), (0.054, 0.05, 0.054)), ball(face(side * 0.112, 0.04, 0.13), 0.036), 0.008)
            head = melt(head, ear, 0.012)
            head = less(head, ball(face(side * 0.055, 0.147, 0.03), 0.022), 0.012)
        whole = all_of(0.035, body, legs, tail)
        whole = melt(whole, paws, 0.02)
        whole = melt(whole, head, 0.018) - stout
        return whole + cut_in * _tiger_stripes(x, y, z)

    beast = sculpt(field, ((-0.46, -0.33, 0.035), (0.48, 0.24, 0.77)), step, material, seed)
    daub(beast, lambda x, y, z: dark * _tiger_stripes(x, y, z), *paints)
    parts = [beast]
    if eye is not None:
        parts += [_ball(face(side * 0.056, 0.126 + stout, 0.033), 0.019, eye) for side in (-1, 1)]
        parts += [_ball(face(0, 0.15 + stout, -0.022), 0.022, nose or eye, flat=0.7)]
    return join(*parts)


def _ball(at, r, material, flat=1.0):
    ball = sphere(r, material)
    # With its middle at 0, and pressed flat.
    ball.data.transform(Matrix.Diagonal((1, 1, flat, 1)) @ Matrix.Translation((0, 0, -r)))
    return place(ball, *at, vary=0)


# ---------- the goat ----------


def goat(material, stout=0.0, step=0.0075, paints=(), eye=None, bell=None, seed=1):
    look = turned((-0.225, -0.02, 0.625), 38)

    def field(x, y, z):
        near = lambda path, melted=0.02: bar(x, y, z, path, melted)
        body = all_of(
            0.05,
            near([(-0.1, 0, 0.375, 0.108), (0.05, 0, 0.36, 0.115), (0.16, 0, 0.375, 0.105)], 0.05),
            near([(-0.13, 0, 0.4, 0.09), (-0.2, -0.01, 0.56, 0.062)]),
        )
        legs = np.minimum.reduce([
            near([(-0.13, -0.065, 0.32, 0.05), (-0.145, -0.07, 0.2, 0.033), (-0.145, -0.07, 0.08, 0.034)]),
            near([(-0.09, 0.065, 0.32, 0.05), (-0.075, 0.07, 0.2, 0.033), (-0.075, 0.07, 0.08, 0.034)]),
            near([(0.17, -0.065, 0.32, 0.058), (0.215, -0.07, 0.21, 0.035), (0.195, -0.07, 0.08, 0.034)]),
            near([(0.14, 0.065, 0.32, 0.058), (0.15, 0.07, 0.21, 0.035), (0.12, 0.07, 0.08, 0.034)]),
        ])
        head = all_of(0.02, near([(*look(0, -0.01, 0.0), 0.072), (*look(0, 0.1, -0.055), 0.045)]), near([(*look(0, 0.085, -0.075), 0.03), (*look(0, 0.08, -0.17), 0.009)]))
        for side in (-1, 1):
            # A sweep up and back, thinner towards its tip.
            horn = near([(*look(side * (0.034 + 0.055 * t), 0.015 - 0.19 * t**1.5, 0.04 + 0.16 * math.sin(t * 2.0)), 0.031 - 0.021 * t) for t in np.linspace(0, 1, 9)], 0.006)
            ear = near([(*look(side * 0.05, -0.02, 0.015), 0.024), (*look(side * 0.125, -0.03, -0.02), 0.026), (*look(side * 0.16, -0.035, -0.05), 0.012)])
            head = melt(melt(head, ear, 0.015), horn, 0.01)
        tail = near([(0.24, 0, 0.42, 0.03), (0.305, 0, 0.5, 0.022), (0.3, 0, 0.55, 0.012)])
        return all_of(0.03, body, legs, tail, head) - stout

    beast = daub(sculpt(field, ((-0.42, -0.27, 0.035), (0.36, 0.24, 0.87)), step, material, seed), None, *paints)
    parts = [beast]
    if eye is not None:
        parts += [_ball(look(side * (0.052 + stout), 0.045, 0.012), 0.016, eye) for side in (-1, 1)]
    if bell is not None:
        parts += [_ball((-0.215, -0.085 - stout, 0.418), 0.032, bell)]
    return join(*parts)


def foot(r, material):
    """A turned foot. Its top has gone dark, as cast brass does where no thumb rubs it, so that the beast stands out."""
    plate = lathe([(r, 0), (r, 0.04, 0.014), (r - 0.022, 0.05, 0.006), (r - 0.034, 0.058, 0.008), (r - 0.05, 0.05, 0.006), (0, 0.05)], material)
    return daub(plate, lambda x, y, z: 0.72 * np.clip((r - 0.036 - np.hypot(x, y)) / 0.012, 0, 1))


def cast_tiger(step=0.0075, seed=1):
    return join(foot(0.375, brass(0.4)), tiger(brass(0.25), step=step, eye=ink('#1c120a'), seed=seed))


def cast_goat(step=0.0075, seed=1):
    return join(foot(0.32, steel(0.4)), goat(steel(0.2), step=step, eye=ink('#15171a'), seed=seed))


# The toys have no foot to stand on: down to the table, and a little nearer, so that they are seen to stand on the point.
GROUND = (0, -0.07, -0.042)
CREAM, RUST, INDIGO = '#fbf0dc', '#b4532e', '#27406b'


def clay_tiger(step=0.0055, seed=1):
    a = math.radians(LOOKS)
    ahead = lambda x, y: (x - HEAD[0]) * -math.cos(a) + (y - HEAD[1]) * -math.sin(a)
    muzzle = lambda x, y, z: (ahead(x, y) > 0.088) * (z < HEAD[2] - 0.004) * (x < -0.1) - 0.5
    paws = lambda x, y, z: 0.112 - z
    beast = tiger(glaze('#f0912a'), stout=0.012, cut_in=0.0, dark=0.93, step=step, eye=enamel('#15110f'), nose=enamel('#8e2f2a'), paints=[(muzzle, glaze(CREAM)), (paws, glaze(CREAM))], seed=seed)
    return place(beast, *GROUND, vary=0)


def clay_goat(step=0.0055, seed=1):
    saddle = lambda x, y, z: 1 - ((x - 0.075) / 0.1) ** 2 - ((z - 0.48) / 0.12) ** 2 
    hooves = lambda x, y, z: 0.095 - z
    horns = lambda x, y, z: (z > 0.69) * 1.0
    along = lambda x, y, z: (x + 0.165) * -0.4 + (z - 0.475) * 0.92
    collar = lambda x, y, z: (0.018 - np.abs(along(x, y, z))) * (x < -0.05) * (z < 0.56)
    toy = goat(glaze(CREAM), stout=0.012, step=step, eye=enamel('#15110f'), bell=glaze('#f2b631'), paints=[(saddle, glaze(RUST)), (hooves, glaze(INDIGO)), (horns, glaze(INDIGO)), (collar, glaze('#d0392c'))], seed=seed)
    return place(toy, *GROUND, vary=0)


# ---------- the boards, as in board.ts ----------

# From the outer points to the edge of the board, in cells.
EDGE = 0.66
HILL_EDGE = 0.6
HILL_ROWS = [(2.6, 0.79), (3.7, 1.13), (4.8, 1.46), (5.9, 1.8)]


def square_lines():
    """The points of the square board and its lines, with (0, 0) in the middle."""
    points = [(x - 2, y - 2) for y in range(5) for x in range(5)]
    lines = [[(k, -2), (k, 2)] for k in range(-2, 3)] + [[(-2, k), (2, k)] for k in range(-2, 3)]
    lines += [[(-2, -2), (2, 2)], [(-2, 2), (2, -2)], [(-2, 0), (0, 2)], [(0, 2), (2, 0)], [(2, 0), (0, -2)], [(0, -2), (-2, 0)]]
    return points, lines


def hill_lines():
    """The same for the hill: a top, four slopes, and three paths across from side to side."""
    rows = [(2.95 - y, [k * gap / 2 for k in (-3, -1, 1, 3)]) for y, gap in HILL_ROWS]
    top = (0, 2.95)
    lines = [[top, (rows[-1][1][k], rows[-1][0])] for k in range(4)]
    lines += [[(-3, y), (3, y)] for y, _ in rows[:3]] + [[(rows[3][1][0], rows[3][0]), (rows[3][1][3], rows[3][0])]]
    lines += [[(side, rows[0][0]), (side, rows[2][0])] for side in (-3, 3)]
    points = [top] + [(x, y) for y, row in rows for x in row] + [(side, y) for side in (-3, 3) for y, _ in rows[:3]]
    return points, lines


def strokes(lines, width):
    whole = Strokes([])
    for one in lines:
        whole += line(one, width)
    return whole


def dots(points, r):
    return Strokes([loop for x, y in points for loop in circle(r, 40).move(x, y).loops])


def petals(n, inner, outer, wide):
    """A flower of `n` petals round the middle, each a pointed leaf."""
    leaf = trace(f'M0 {inner} C{wide} {inner + (outer - inner) * 0.35} {wide * 0.7} {inner + (outer - inner) * 0.75} 0 {outer} C{-wide * 0.7} {inner + (outer - inner) * 0.75} {-wide} {inner + (outer - inner) * 0.35} 0 {inner} Z')
    whole = Strokes([])
    for k in range(n):
        whole += Strokes(Symbol(leaf).turn(360 * k / n).loops)
    return whole


def sun(x, y, r):
    whole = Strokes(circle(r * 0.5, 48).loops) + petals(12, r * 0.62, r, r * 0.1)
    return Strokes([loop + (x, y) for loop in whole.loops])


def moon(x, y, r):
    outer = [(r * 0.72 * math.cos(a), r * 0.72 * math.sin(a)) for a in np.linspace(math.radians(50), math.radians(310), 48)]
    inner = [(r * 0.27 + r * 0.56 * math.cos(a), r * 0.56 * math.sin(a)) for a in np.linspace(math.radians(294), math.radians(66), 40)]
    return Strokes([np.array(outer + inner) + (x, y)])


def shape_of(which):
    points, lines = square_lines() if which == 'square' else hill_lines()
    w, d = (4 + 2 * EDGE, 4 + 2 * EDGE) if which == 'square' else (6 + 2 * HILL_EDGE, 5.9 + 2 * HILL_EDGE)
    return points, lines, w, d


def cast_board(which):
    """Ebony, with the lines and points let in, in brass."""
    points, lines, w, d = shape_of(which)
    board = plank(w, d, ebony(), 0.3, edge=0.05, corner=0.09, seed=f'{which}board')
    metal = brass(0.55)
    rim = lambda off, wide: strokes([[(x * (w / 2 - off), y * (d / 2 - off)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))]], wide)
    board = inlay(board, rim(0.075, 0.03), metal)
    board = inlay(board, strokes(lines, 0.034), metal)
    board = inlay(board, petals(8, 0.13, 0.36, 0.075) if which == 'square' else sun(-2.45, 2.35, 0.55) + moon(2.45, 2.35, 0.55), metal)
    return inlay(board, dots(points, 0.088), metal)


def clay_board(which):
    """A slab of clay under a blue slip, with everything painted on by brush."""
    points, lines, w, d = shape_of(which)
    board = plank(w, d, clay('#2f7c86'), 0.3, edge=0.09, corner=0.16, seed=f'{which}slab')
    cream, gold, blue = ink('#f6e8cc'), ink('#f0b13c'), ink('#1f5560')
    def rim(first):
        # Every second dot, all the way round.
        n, m = round((w - 0.18) / 0.19), round((d - 0.18) / 0.19)
        way = [(k / n - 0.5, 0.5) for k in range(n)] + [(0.5, 0.5 - k / m) for k in range(m)] + [(0.5 - k / n, -0.5) for k in range(n)] + [(-0.5, k / m - 0.5) for k in range(m)]
        return dots([(x * (w - 0.18), y * (d - 0.18)) for x, y in way[first::2]], 0.03)

    board = inlay(inlay(board, rim(0), cream), rim(1), gold)
    board = inlay(board, strokes(lines, 0.055), cream)
    board = inlay(board, petals(8, 0.14, 0.4, 0.09) if which == 'square' else sun(-2.35, 2.2, 0.62) + moon(2.35, 2.2, 0.62), gold)
    # Not red: red is the mark of where you can go.
    return inlay(inlay(board, dots(points, 0.105), cream), dots(points, 0.05), blue)


for s in art.skins(
    brass=dict(
        name='Cast Brass', show=['tiger', 'goat'],
        colors={'table': '#4b1f22', 'ink': '#f8ecd8', 'mark': '#ffd76a', 'rim': '#2c1a08', 'last': '#e8b560', 'good': '#9bd48a', 'bad': '#ff9079', 'names': '#c9a565', 'chain': '#ccd3d9'},
        tiger=cast_tiger, goat=cast_goat, board=cast_board, cloth=felt('#5a2427'), reach=18,
    ),
    clay=dict(
        name='Painted Clay', show=['tiger', 'goat'],
        colors={'table': '#efd9b4', 'ink': '#33261c', 'mark': '#dd4327', 'rim': '#fff3d8', 'last': '#ffc64a', 'good': '#2f7a43', 'bad': '#8f1d2c', 'names': '#f4e6c8', 'chain': '#3b2a24'},
        tiger=clay_tiger, goat=clay_goat, board=clay_board, cloth=clay('#ecd3a6'), reach=9,
    ),
):
    s.sprite('tiger', s.tiger, 'A tiger, looking left, its face turned to you. It stands on its point seven tenths of the way down the picture', **STANDS)
    s.sprite('goat', s.goat, 'A goat, looking left. It stands like the tiger, and is lighter in colour', **STANDS)
    for which in ('square', 'hill'):
        _, _, w, d = shape_of(which)
        about = f'25 points in 5 rows, a cell apart, {EDGE} cells from the edge' if which == 'square' else f'a hill of 23 points, {HILL_EDGE} cells from the edge at the top, the foot and the sides'
        s.picture(f'{which}-board', lambda: s.board(which), f'The board from above: {about}', size=(w, d), px=1040, quality=74)
    # Seen from far enough that the cloth is calm behind text.
    s.picture('table', lambda: plank(20, 20, s.cloth, edge=0, corner=0), 'Behind everything: a cloth, or bare clay', size=(s.reach, s.reach), px=1100, quality=80)


# ---------- the pictures of the game ----------


def scene():
    """Late in the hunt: a tiger in the open, with goats closing in and one that stands alone."""
    beast, kid = cast_tiger(0.005), cast_goat(0.005)
    things = [cast_board('square')]
    for x, y, turn in ((0, 0, 4), (2, 1, -20), (-2, 2, 24)):
        things.append(place(beast, x, y, 0, turn=turn))
    for x, y, turn in ((-1, -1, -14), (1, -1, 28), (1, 1, -8), (0, 1, 12), (-1, 1, -26), (2, 0, 10), (-1, 2, 5), (1, 2, -12), (2, -1, 170)):
        things.append(place(kid, x, y, 0, turn=turn))
    return things


art.cover(scene, look=(0.02, -0.05, 0.36), distance=7.7, height=23, turn=-15, lens=85, fstop=9, power=1.12, focus=(-0.2, -0.1, 0.45), table=felt('#5a2427'))
art.icon(scene, look=(0.02, 0, 0.37), distance=2.75, height=22, turn=-12, lens=85, fstop=9, power=1.4, dark=0.2, focus=(-0.2, -0.1, 0.45), table=felt('#5a2427'))
