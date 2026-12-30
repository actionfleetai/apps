"""Draws the pictures of Minesweeper: blender/run games/minesweeper/art.py [garden/* cover …] [--draft]

A covered square is a lid that lies on the ground: `lid-1` to `lid-3`, and
`hex-1` to `hex-3` for hexagons. The picture is 1.2 cells wide, for its shadow. Under
it is the `ground`, and `board` is the wooden edge around it all: its border, 45
of 1000 points wide, is stretched along the sides."""
from cupboard import *

art = Art(__file__, quality=82)

TALL = 2 / math.sqrt(3)
HEXAGON = [(math.sin(math.radians(60 * k)) * TALL / 2, math.cos(math.radians(60 * k)) * TALL / 2) for k in range(6)]
SQUARE = [(-0.5, -0.5), (0.5, -0.5), (0.5, 0.5), (-0.5, 0.5)]


def inside(points, corners, by):
    """Which points lie in a shape, and at least `by` from its edge."""
    far = from_outline(points[:, 0], points[:, 1], corners)
    return far < -by


# ---------- the garden ----------


def grass(corners, seed):
    """A sod: earth with short grass on it, of three greens."""
    luck = chance('grass', seed)
    shape = outline([(x * 0.93, y * 0.93) for x, y in corners])
    sod = join(slab(shape, 0.1, clay('#5b3e2a'), edge=0.02, seed=seed), place(slab(shape, 0.08, felt('#6a9440'), edge=0.035, seed=seed), 0, 0, 0.08))
    roots = luck.uniform(-0.6, 0.6, (5200, 2))
    roots = roots[inside(roots, corners, 0.055)]
    blades = []
    for k, green in enumerate(('#8bb955', '#a8d069', '#73a34a')):
        own = roots[k::3]
        n = len(own)
        way, lean, high, wide = luck.uniform(0, 2 * math.pi, n), luck.uniform(0.02, 0.085, n), luck.uniform(0.05, 0.12, n), luck.uniform(0.007, 0.012, n)
        foot = np.column_stack([own, np.full(n, 0.13)])
        out = np.column_stack([np.cos(way), np.sin(way), np.zeros(n)])
        side = np.column_stack([-np.sin(way), np.cos(way), np.zeros(n)]) * wide[:, None]
        up = np.array([0, 0, 1.0])
        half = foot + out * lean[:, None] * 0.35 + up * high[:, None] * 0.62
        tip = foot + out * lean[:, None] + up * high[:, None]
        points = np.stack([foot - side, foot + side, half + side * 0.8, half - side * 0.8, tip], 1).reshape(-1, 3)
        start = np.arange(n)[:, None] * 5
        faces = [list(face) for face in start + [0, 1, 2, 3]] + [list(face) for face in start + [3, 2, 4]]
        blades.append(solid(points, faces, felt(green), seed=f'{seed}{k}', smooth=80))
    return [sod, *blades]


def earth(w, d, seed=0):
    """Dug over and raked: crumbs of every size on a soft bed."""
    luck = chance('earth', seed)
    things = [plank(w + 1, d + 1, clay('#6a4a33'), 0.3, 0, 0, seed=seed)]
    crumbs = [stone(0.05, 0.05, clay(colour), k, 0.12) for k, colour in enumerate(('#5b3e2a', '#74533a', '#664630', '#805d42'))]
    for k in range(int(w * d * 26)):
        x, y = luck.uniform(-w / 2, w / 2), luck.uniform(-d / 2, d / 2)
        things.append(place(crumbs[k % 4], x, y, -0.025, turn=luck.uniform(0, 360), scale=luck.uniform(0.25, 1.0)))
    return things


def ball(x, y, z, rx, ry=None, rz=None):
    """A field for `sculpt`: about how far from a long ball."""
    rx, ry, rz = rx, ry or rx, rz or rx
    least = min(rx, ry, rz)
    return lambda X, Y, Z: (np.sqrt(((X - x) / rx) ** 2 + ((Y - y) / ry) ** 2 + ((Z - z) / rz) ** 2) - 1) * least


def mole():
    """Half out of his hill, and rather sleepy."""
    head, snout = ball(0, 0.02, 0.32, 0.255, 0.24, 0.31), ball(0, -0.2, 0.37, 0.115, 0.16, 0.095)
    body = sculpt(lambda x, y, z: melt(head(x, y, z), snout(x, y, z), 0.07), ((-0.4, -0.5, 0.0), (0.4, 0.4, 0.75)), 0.014, felt('#7c6a66'))
    things = [body, place(sphere(0.062, glaze('#ee8f92')), 0, -0.375, 0.345)]
    for side in (-1, 1):
        things.append(place(sphere(0.03, glaze('#17130f')), side * 0.105, -0.2, 0.44))
        things.append(place(pebble_shape(0.2, 0.17, 0.1, wax('#f0b39c'), 3), side * 0.225, -0.23, 0.11, tilt=24))
        for claw in (-1, 0, 1):
            things.append(place(sphere(0.026, ivory()), side * 0.225 + claw * 0.052, -0.325, 0.125))
    luck = chance('hill')
    clods = [stone(0.1, 0.13, clay(colour), k, 0.1) for k, colour in enumerate(('#5b3e2a', '#7d5a40', '#6a4a33'))]
    for k in range(64):
        a, r = math.radians(k * 137.5), luck.uniform(0.29, 0.43)
        things.append(place(clods[k % 3], math.cos(a) * r, math.sin(a) * r * 0.9 + 0.02, max(0, 0.42 - r) * 0.7 - 0.02, turn=k * 50, scale=luck.uniform(0.45, 1.05)))
    return things


def pennant(cloth, pole, foot):
    """A flag on a stick, with something to stand in."""
    stick = lathe([(0.032, 0), (0.032, 0.84), (0, 0.86)], pole)
    knob = place(sphere(0.055, pole), 0, 0, 0.87)
    flag = slab(outline([(0, 0), (0.62, 0.24), (0, 0.48)]), 0.04, cloth, edge=0.014)
    # It leans back a little, to catch the light from above: upright, a bright cloth comes out dull.
    return place(join(stick, knob, lay(flag, 0.32, 0.0, 0.36, tilt=130), foot), -0.24)


# ---------- the lake ----------


def snow(corners, seed):
    """Snow as it lies on a sheet of ice: soft, with the wind in it."""
    luck = chance('snow', seed)
    waves = [(luck.uniform(3, 8), luck.uniform(3, 8), luck.uniform(0, 6)) for _ in range(6)]
    core = [(a * 0.6, b * 0.6) for a, b in corners]

    def field(x, y, z):
        drift = sum(np.sin(x * a + y * b + c) for a, b, c in waves)
        # As round at its corners as it is on top: snow keeps no edges.
        side = np.maximum(from_outline(x[..., 0], y[..., 0], core)[..., None] + drift * 0.004, 0)
        return np.hypot(side / 0.2, np.maximum(z - 0.03, 0) / (0.2 + drift * 0.006)) * 0.2 - 0.2

    return sculpt(field, ((-0.55, -0.62, 0.0), (0.55, 0.62, 0.32)), 0.013, painted('#f3f7fb'), seed=seed)


def ice(w, d, seed=0):
    return plank(w + 1, d + 1, jade('#86b6cc'), 0.3, 0, 0, seed=seed)


def seal():
    """A head in a hole in the ice, come up to see who is there."""
    grey, dark = glaze('#7f8a99'), glaze('#10151c')
    head, brow = ball(0, 0.04, 0.24, 0.235, 0.235, 0.27), ball(0, -0.05, 0.36, 0.17, 0.17, 0.15)
    nose = [ball(side * 0.062, -0.215, 0.285, 0.082, 0.075, 0.068) for side in (-1, 1)]
    body = sculpt(lambda x, y, z: melt(melt(melt(head(x, y, z), brow(x, y, z), 0.05), nose[0](x, y, z), 0.045), nose[1](x, y, z), 0.045), ((-0.4, -0.5, 0.0), (0.4, 0.4, 0.75)), 0.013, grey)
    things = [body, place(sphere(0.04, dark), 0, -0.275, 0.335), disc(0.42, 0.012, lacquer('#0f2f45'))]
    for side in (-1, 1):
        things.append(place(sphere(0.047, dark), side * 0.115, -0.165, 0.405))
        for k in range(3):
            things.append(lay(lathe([(0.0055, 0), (0.0035, 0.2)], ivory()), side * 0.1, -0.26, 0.275 - k * 0.02, turn=side * 90, tilt=78 + k * 14))
    luck = chance('floe')
    flakes = [stone(0.1, 0.13, painted('#f3f7fb'), k, 0.1) for k in range(3)]
    for k in range(40):
        a = math.radians(k * 9 + luck.uniform(-3, 3))
        things.append(place(flakes[k % 3], math.cos(a) * 0.425, math.sin(a) * 0.425, -0.02, turn=k * 50, scale=luck.uniform(0.4, 0.95)))
    return things


# ---------- the skins ----------

GARDEN = ['#f6e7c1', '#8fd6f0', '#ffcf4a', '#ff9a6b', '#c9f08a', '#f7a8cf', '#c9b3ff', '#ffffff']
LAKE = ['#1f5f7a', '#6a2c8f', '#a8400f', '#1c2f6b', '#8c1238', '#2c5a1e', '#5a3410', '#0f1418']

SKINS = dict(
    garden=dict(
        name='Garden', show=['lid-1', 'mine'], from_=['tops/linen'], lid=grass, ground=earth, mine=mole, digits=GARDEN, wood=pine(), cloth=clay('#ffd21f'), pole=maple(), clod='#6a4a33',
        colors={'table': '#ded2bd', 'ink': '#2f2a1c', 'mark': '#ff8a1f', 'last': '#e05a9c', 'good': '#4b8a33', 'bad': '#d8402a', 'ground': '#6a4a33', 'open': '#3a241555', 'line': '#2a180e66', 'key': '#c8b88f', 'key-ink': '#39401f', 'key-on': '#f8f2e0', 'life': '#c8402c'},
    ),
    lake=dict(
        name='Frozen lake', show=['lid-1', 'mine'], from_=['tops/night'], lid=snow, ground=ice, mine=seal, digits=LAKE, wood=driftwood(), cloth=clay('#f2452a'), pole=cherry(), clod='#f3f7fb',
        colors={'table': '#171e35', 'ink': '#eef4fa', 'mark': '#ffb02e', 'last': '#d455b8', 'good': '#7fd0a0', 'bad': '#e8482f', 'ground': '#86b6cc', 'open': '#d6eaf59c', 'line': '#3f7a9666', 'key': '#33476b', 'key-ink': '#eef4fa', 'key-on': '#1d3350', 'life': '#ff8573'},
    ),
)


def number(n, colour):
    return extrude(letter(n, 0.62, 'sans').bolder(0.012), 0.07, painted(colour), edge=0.018, seed=n)


def flag_of(s):
    return pennant(s['cloth'], s['pole'], stone(0.13, 0.11, clay(s['clod']), 2, 0.06))


for s in art.skins(**SKINS):
    for k in (1, 2, 3):
        s.sprite(f'lid-{k}', lambda: s.lid(SQUARE, k), 'A covered square, 1 of 1.2 wide. There are three, so that no two side by side look the same', (1.2, 1.2), 150)
        s.sprite(f'hex-{k}', lambda: s.lid(HEXAGON, k + 3), 'A covered hexagon, standing on its point, 1 of 1.2 wide', (1.2, 1.2 * TALL), 150)
    for n, colour in enumerate(s.digits, 1):
        s.sprite(f'number-{n}', lambda: number(n, colour), f'The number {n}, on the open ground', (1, 1), 112)
    s.sprite('flag', lambda: flag_of(s), 'A flag, on a covered square, on the switch and beside the count', (1, 1), 160, camera='stand', foot=0.2)
    s.sprite('mine', lambda: s.mine(), 'What hides under a square', (1, 1), 170, camera='stand', foot=0.34)
    s.picture('ground', lambda: s.ground(9, 9), 'The ground under everything. It is cut to the shape of the field, so keep it even', (9, 9), 1000)
    s.picture('board', lambda: frame(7.28, 7.28, 0.36, s.wood, high=0.1, round=0.08), 'The edge around the field: its outer 45 points are used, and stretched along the sides', (8, 8), 1000, quality=70)


# ---------- the start screen ----------

# A field some way on: column and row from the top left. One mole has come up already.
MINES = {(1, 1), (5, 0), (6, 2), (3, 3), (5, 3), (4, 5), (0, 6), (6, 6), (7, 1), (2, 7), (7, 4)}
COVERED = {(0, 0), (1, 0), (0, 1), (1, 1), (5, 0), (6, 0), (7, 0), (7, 1), (7, 2), (6, 2), (7, 3), (3, 3), (5, 3), (7, 4), (7, 5), (7, 6), (7, 7), (6, 7), (6, 6), (5, 7), (0, 6), (0, 7), (1, 7), (2, 7), (3, 7), (0, 5)}
FLAGS = {(1, 1), (6, 2), (3, 3), (6, 6)}
SEEN = (4, 5)


def field():
    s = SKINS['garden']
    # Each made once and set down many times: whole things, so that a place moves all of one.
    lids, flag, digits = [join(*grass(SQUARE, k)) for k in (1, 2, 3)], flag_of(s), {}
    things = [*earth(8, 8), frame(8.3, 8.3, 0.4, s['wood'], high=0.24, round=0.09)]
    for y in range(8):
        for x in range(8):
            spot = at(x, y, 8, 8)
            around = sum((x + a, y + b) in MINES for a in (-1, 0, 1) for b in (-1, 0, 1))
            if (x, y) == SEEN:
                things.append(place(join(*mole()), *spot, 0, turn=-14))
            elif (x, y) in COVERED:
                things.append(place(lids[(x * 7 + y * 5) % 3], *spot, 0, turn=90 * ((x + 2 * y) % 4)))
                if (x, y) in FLAGS:
                    things.append(place(flag, *spot, 0.15, turn=-14))
            elif around:
                digits.setdefault(around, number(around, s['digits'][around - 1]))
                things.append(place(digits[around], *spot, 0.012))
    return things


art.cover(field, table=linen('#ddd3bb'), look=(0.5, -0.95, 0.15), distance=13, height=36, turn=-14, fstop=7, focus=(0.5, -1.7, 0.4))
art.icon(field, table=linen('#ddd3bb'), look=(0.45, -1.05, 0.25), distance=5.6, height=36, turn=-14, fstop=11)
