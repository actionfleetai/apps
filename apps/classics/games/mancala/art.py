"""Draws the pictures of Mancala: blender/run games/mancala/art.py [carved/* cover …] [--draft]

A carved board with nickernuts, the grey and yellow seeds oware is played with, and a
glazed one with cowrie shells. The hollows are where layout.ts puts them: 1 is a pit
and the wood beside it. The board is drawn lying. To stand, the page turns it over
its corner, so nothing on it may look wrong in a mirror."""
import math

import numpy as np
from cupboard import *

art = Art(__file__)

END, WIDE = 1.35, 4.2
PIT, STORE = 0.8, 0.24
PIT_SIZE, STORE_SIZE = (0.41, 0.66), (0.47, 1.22)
SEED = 0.37
KINDS = 8


def hollow(half, deep, lip=0.045):
    """What is taken out for a long pit: round at both ends, its floor a soft bowl, its rim rolled."""
    a, b = half
    t = np.linspace(0, math.pi / 2, 16)
    side = [(a * math.sin(u) ** 0.8, -deep * math.cos(u) ** 0.9 - lip) for u in t[1:]]
    side += [(a + lip * (1 - math.cos(u)), -lip + lip * math.sin(u)) for u in np.linspace(0.15, math.pi / 2 * 0.94, 6)]
    side.append((side[-1][0] + 0.004, 0.08))
    n = 96
    around = np.linspace(0, 2 * math.pi, n, endpoint=False) + math.pi / n
    points, faces = [(0, 0, -deep - lip)], [[0, 1 + (k + 1) % n, 1 + k] for k in range(n)]
    for r, z in side:
        # The straight part is shorter towards the floor, as a gouge leaves it.
        core = (b - a) * min(1, r / a) ** 0.7
        points += [(r * math.cos(u), r * math.sin(u) + math.copysign(core, math.sin(u)), z) for u in around]
    for row in range(len(side) - 1):
        low, high = 1 + row * n, 1 + (row + 1) * n
        faces += [[low + k, low + (k + 1) % n, high + (k + 1) % n, high + k] for k in range(n)]
    faces.append([1 + (len(side) - 1) * n + k for k in range(n)])
    return solid(points, faces, smooth=60)


def board(n, s, seed='board'):
    """The whole board, its top at z = 0."""
    long = n + 2 * END
    whole = plank(long, WIDE, s.wood, 0.75, edge=0.09, corner=0.5, seed=f'{seed}{n}', spin=20)
    pit, store = hollow(PIT_SIZE, 0.38), hollow(STORE_SIZE, 0.42)
    cutters = [place(pit, k - (n - 1) / 2, side * PIT) for k in range(n) for side in (-1, 1)]
    # Lying, your store is at the right, and its number below it.
    cutters += [place(store, side * (long - END) / 2, side * STORE) for side in (-1, 1)]
    return s.finish(cut(whole, *cutters, inside=s.inside), n)


def carved(whole, n):
    """A row of small lozenges of pale wood between the pits."""
    lozenge = outline([(-0.1, 0), (0, -0.055), (0.1, 0), (0, 0.055)])
    for k in range(n * 2 + 1):
        whole = inlay(whole, lozenge, maple(), x=(k - n) / 2, z=0, seed=k)
    return whole


def glazed(whole, n):
    """Drops of coral enamel between the pits."""
    for k in range(n * 2 + 1):
        whole = inlay(whole, circle(0.05 if k % 2 else 0.032), enamel('#dc5a3c'), x=(k - n) / 2, z=0, seed=k)
    return whole


def seed(s, k):
    """The `k`th kind of seed, a cell wide."""
    return s.seed(k)


def nickernut(k):
    luck = chance('nut', k)
    colour = ['#8e9488', '#b9bbab', '#747d77', '#d09a45', '#c4bfa9', '#868c86', '#a3a898', '#dcb469'][k]
    nut = pebble_shape(0.86, 0.72 + 0.07 * luck.uniform(), 0.62, glaze(colour, speckle=0.25), seed=f'nut{k}', wobble=0.05)
    # The dark spot where it hung in its pod.
    scar = place(sphere(0.06, ink('#3c3a33')), 0.36, 0.0, 0.25)
    return place(join(nut, scar), turn=float(luck.uniform(0, 360)))


def cowrie(k):
    """A shell the shape of an egg: half of them lie on their backs, with the toothed slit up."""
    luck = chance('cowrie', k)
    wide = 0.66 + 0.05 * luck.uniform()
    colour = ['#fbf3e2', '#f4dcc0', '#fff8ec', '#e9bfa0', '#fdf0da', '#d9a985', '#f8ead6', '#efcdb0'][k]
    shell = pebble_shape(0.92, wide, 0.5, glaze(colour, speckle=0 if k % 2 == 0 else 0.7), seed=f'cowrie{k}', wobble=0.035)
    if k % 2 == 0:
        slit = [(x, 0.035 * math.sin(x * 4)) for x in np.linspace(-0.36, 0.36, 15)]
        shell = engrave(shell, line(slit, 0.075), 0.16, ink('#5d3322'))
        for x, y in slit[2:-2:2]:
            for side in (-1, 1):
                shell = engrave(shell, line([(x, y + side * 0.05), (x, y + side * 0.15)], 0.026), 0.03, ink('#c08d68'))
    return place(shell, turn=float(luck.uniform(0, 360)))


LOOKS = dict(
    carved=dict(
        name='Carved', show=['seed-1', 'seed-5'],
        colors={'table': '#2b4252', 'ink': '#fbf0de', 'mark': '#ffd873', 'last': '#f3a54a', 'good': '#a8d98e', 'bad': '#ffb09c', 'count': '#f8e3bd', 'count-edge': '#2a150a'},
        wood=walnut(), inside=walnut(), cloth=felt('#2b4252'), finish=carved, seed=nickernut,
    ),
    lagoon=dict(
        name='Lagoon', show=['seed-1', 'seed-4'],
        colors={'table': '#e9d9bd', 'ink': '#2a3a40', 'mark': '#d8482c', 'last': '#e39a21', 'good': '#2f7d5b', 'bad': '#b5301d', 'count': '#21484f', 'count-edge': '#ffffff'},
        wood=enamel('#f7f1e4'), inside=glaze('#3f8f96'), cloth=felt('#e3d2b2'), finish=glazed, seed=cowrie,
    ),
)

for s in art.skins(**LOOKS):
    for k in range(KINDS):
        s.sprite(f'seed-{k + 1}', lambda: s.seed(k), f'A seed, one of {KINDS} that are mixed at random, seen from above', px=96)
    s.picture('table', lambda: plank(12, 12, s.cloth, edge=0, corner=0), 'Behind everything: a plain cloth', size=(10, 10), px=640)
    for n in (4, 6, 7, 9):
        s.picture(
            f'board-{n}', lambda: board(n, s),
            f'The board with {n} pits a side, lying: a store at each end, the right one a little up and the left one a little down. Its corners are clear. It is turned over its corner to stand on a tall screen',
            size=(n + 2 * END, WIDE), px=1100,
        )


# ---------- the pictures of the game ----------


def floor_at(half, deep, x, y):
    """How deep a hollow is at a point in it."""
    a, b = half
    r = math.hypot(x, max(0, abs(y) - (b - a) * 0.8))
    return -deep * math.cos(math.asin(min(1, r / a) ** 1.25)) ** 0.9


def heap(make, half, deep, x, y, count, word):
    """Seeds as they fall into a hollow: those that lie on others lie higher."""
    luck = chance('heap', word)
    lies, out = [], []
    size = SEED * 1.12
    for k in range(count):
        # Of a few places, the lowest: seeds roll down.
        tries = []
        for _ in range(14):
            dx, dy = luck.uniform(-1, 1) * (half[0] - size * 0.5), luck.uniform(-1, 1) * (half[1] - size * 0.5)
            z = floor_at(half, deep, dx, dy)
            for px, py, pz in lies:
                far = math.hypot(dx - px, dy - py) / (size * 0.82)
                if far < 1:
                    z = max(z, pz + size * 0.62 * math.sqrt(1 - far * far))
            tries.append((z, dx, dy))
        z, dx, dy = min(tries)
        lies.append((dx, dy, z))
        out.append(place(make(int(luck.integers(KINDS))), x + dx, y + dy, z, turn=float(luck.uniform(0, 360)), tilt=float(-dy * 40), roll=float(-dx * 60), scale=size))
    return out


def scene():
    """In the middle of a turn: the last seeds of a hand on their way down."""
    n = 6
    look = type('Look', (), dict(LOOKS['carved'], finish=staticmethod(carved)))
    kinds = [nickernut(k) for k in range(KINDS)]
    things = [board(n, look)]
    for k, (far, near) in enumerate(zip((5, 0, 7, 4, 1, 6), (3, 6, 0, 2, 5, 4))):
        for side, count in ((1, far), (-1, near)):
            things += heap(kinds.__getitem__, PIT_SIZE, 0.38, k - (n - 1) / 2, side * PIT, count, f'{k}/{side}')
    things += heap(kinds.__getitem__, STORE_SIZE, 0.42, (n + END) / 2, STORE, 13, 'mine')
    things += heap(kinds.__getitem__, STORE_SIZE, 0.42, -(n + END) / 2, -STORE, 9, 'theirs')
    things += [place(kinds[k], x, y, z, turn=70 * k, tilt=30 * k, scale=SEED * 1.12) for k, x, y, z in ((1, 1.52, -0.82, 0.3), (4, 1.47, -0.8, 0.92))]
    return things


art.cover(scene, look=(0.9, -0.1, 0), distance=10, height=36, turn=-26, lens=70, fstop=9, power=1.3, focus=(1.4, -0.8, 0), table=felt('#35536a'))
art.icon(scene, look=(1.5, -0.62, 0.05), distance=4.6, height=48, turn=-24, lens=70, fstop=11, power=1.45, focus=(1.5, -0.8, 0), table=felt('#35536a'))
