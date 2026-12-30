"""Photographs the tables, the cover and the icon: blender/run games/yukon/art.py
The backs of the cards on them are drawn by art.mjs: run that first."""
from cupboard import *

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards/classic'
WOOD = stained('#8a5c3a', 0.1)

SIGNS = {f'home-{suit}': f'The empty foundation of {suit}, {{}}' for suit in ('clubs', 'diamonds', 'hearts', 'spades')}
for s in art.skins(
    cabin=dict(name='Cabin', show=['back', 'spades-ace', 'hearts-king'], from_=['cards/classic'],
               colors={'table': '#5d3b25', 'ink': '#fff6e6', 'mark': '#ffcf4d', 'last': '#e9b44c', 'good': '#b5e08c', 'bad': '#ffab97'},
               top=lambda: plank(12, 12, WOOD, strips=5, grain='x', seed=3), sign='burnt into the table'),
    winter=dict(name='Winter', show=['back', 'clubs-7', 'diamonds-queen'], from_=['cards/four-colour'],
                colors={'table': '#a9c6d4', 'ink': '#14252f', 'mark': '#e2560a', 'last': '#d98a2b', 'good': '#1d7a46', 'bad': '#b3261e'},
                top=lambda: plank(12, 12, felt('#a4c3d2'), edge=0, corner=0), sign='a felt patch sewn on'),
):
    s.picture('table', s.top, 'The table under everything: plain, so that the cards stay clear', size=(10, 10), px=1200, quality=62)
    s.file('back', 'The back of every card', (240, 336))
    for name, about in SIGNS.items():
        s.file(name, about.format(s.sign), (128, 128))
for s in art.skins(aurora=dict(name='Aurora', show=['back', 'spades-queen', 'hearts-king'], from_=['cards/night'],
                               colors={'table': '#102632', 'ink': '#eef6f4', 'mark': '#7dffc4', 'last': '#4fae8f', 'good': '#8fe9a8', 'bad': '#ff9c8c'})):
    s.file('table', 'Northern lights over the hills: plain, so that the cards stay clear', (1200, 1200))
    for name, about in SIGNS.items():
        s.file(name, about.format('drawn in light'), (128, 128))


def playing(name, n):
    face = art.home / 'cabin/back.webp' if name == 'back' else CARDS / f'{name}.webp'
    return sheet(1, 1.4, card(), corner=0.07, h=0.014, face=picture(str(face)), seed=n)


def column(x, y, names, step=0.4, turn=0.0, seed=0):
    """Cards on one another, the last nearest and on top, none of them quite straight."""
    luck = chance(f'column {seed}')
    out, down = [], 0
    for n, name in enumerate(names):
        a = turn + float(luck.uniform(-1.6, 1.6))
        out.append(place(playing(name, seed * 20 + n), x + down * math.sin(math.radians(turn)), y - down * math.cos(math.radians(turn)), 0.02 + n * 0.017, turn=a))
        down += step * (0.45 if name == 'back' else 1)
    return out


def mug(x, y, turn):
    """An enamel mug, its rim worn to the iron, with coffee in it."""
    blue = glaze('#2f6a94', 0.6)
    wall = lathe([(0.0, 0.0), (0.58, 0.0, 0.08), (0.62, 0.1), (0.63, 1.2), (0.57, 1.2), (0.55, 0.12, 0.05), (0.0, 0.1)], blue)
    rim = extrude(ring(0.655, 0.09), 0.07, steel(0.6), edge=0.03)
    handle = extrude(ring(0.36, 0.11), 0.14, blue, edge=0.06)
    a = math.radians(turn)
    return [place(wall, x, y), place(rim, x, y, 1.17), place(disc(0.56, 0.02, lacquer('#2a1509')), x, y, 1.02),
            place(handle, x + 0.66 * math.cos(a) + 0.07 * math.sin(a), y + 0.66 * math.sin(a) - 0.07 * math.cos(a), 0.64, turn=turn, tilt=-90)]


def nugget(x, y, size, seed):
    """Gold as a river leaves it: lumps grown together."""
    luck = chance(f'nugget {seed}')
    lumps = [(luck.normal(0, 0.45, 3) * (1.2, 0.8, 0.45), float(luck.uniform(0.35, 0.62))) for _ in range(9)]
    field = lambda x, y, z: 0.75 - sum(np.exp(-((x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2) / r**2) for c, r in lumps)
    return place(sculpt(field, ((-2, -1.7, -0.5), (2, 1.7, 1.3)), step=0.05, material=gold(0.35), seed=seed), x, y, 0.5 * size, turn=seed * 77, scale=size)


def scene():
    return [
        *column(-1.35, 1.95, ['back', 'back', 'spades-queen', 'hearts-3', 'clubs-10', 'hearts-6', 'spades-5'], seed=2),
        *column(-0.1, 2.0, ['hearts-king', 'spades-7', 'diamonds-2', 'clubs-jack', 'hearts-8'], seed=3),
        *column(1.15, 1.75, ['back', 'back', 'back', 'back', 'diamonds-10', 'spades-ace'], seed=4),
        *mug(2.5, 1.5, -38),
        *[nugget(1.75 + dx, -0.85 + dy, size, n) for n, (dx, dy, size) in enumerate([(0, 0, 0.21), (0.42, 0.2, 0.13), (-0.3, -0.34, 0.12), (0.3, -0.4, 0.16), (0.72, -0.2, 0.09)])],
    ]


art.cover(scene, table=WOOD, look=(0.45, 0.5, 0.1), distance=11, height=42, turn=-12, light=26, fstop=10)
art.icon(lambda: column(-0.12, 0.62, ['back', 'back', 'hearts-king', 'spades-queen'], step=0.44, turn=8, seed=9), table=WOOD, look=(0, 0, 0), distance=5.1, height=60, turn=0, fstop=16)
