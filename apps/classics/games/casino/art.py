"""Draws the pictures of Casino: blender/run games/casino/art.py [boathouse/* cover …] [--draft]

Casino is a fishing game, so it is played where the boats are. The cards are
shared (kit/art/cards). Its own are three tables, the marker that lies on a
build, and the cover."""
import math

import numpy as np

from cupboard import *
from workshop import studio

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards'
TABLE = 1200


# ---------- the tables ----------


def lamp(picture, near, far, at=(-0.1, -0.16), reach=1.25):
    """One soft light over the middle, less of it at the edges."""
    x, y = np.meshgrid(np.linspace(-1, 1, TABLE), np.linspace(-1, 1, TABLE))
    d = np.clip(np.hypot(x - at[0], y - at[1]) / reach, 0, 1)[..., None]
    picture[..., :3] *= near + (far - near) * d * d * (3 - 2 * d)
    return picture


def look_at(things, samples=40):
    return studio.shoot(things, (12, 12), (TABLE, TABLE), shadow=0, samples=samples)


def boards(material, many, seed, wide=1.38, long=13, gap='#0d1214', deep=0.2):
    """Planks side by side, with a dark gap between each two."""
    out = [plank(many * wide, long, ink(gap), 0.1, edge=0, corner=0)]
    out[0].location.z = -deep
    for n in range(many):
        board = rounded_box(wide - 0.05, long, 0.2, 0.045, material, seed=f'{seed}{n}', grain='y')
        out.append(place(board, (n - (many - 1) / 2) * wide, 0, -0.2, vary=0))
    return out


def deck():
    return lamp(look_at(boards(stained('#2c545d', coat=0.15), 9, 'deck')), 1.08, 0.66)


def jetty():
    return lamp(look_at(boards(stained('#dccdb2', coat=0.0), 7, 'jetty', wide=1.8, gap='#a08d6c', deep=0.05)), 1.04, 0.92)


def water():
    """A still lake at night, painted with numbers: two drops have fallen, and their rings fade before they meet. Broad and soft, for cards lie on it."""
    x, y = np.meshgrid(np.linspace(-6, 6, TABLE), np.linspace(6, -6, TABLE))
    height = 0
    for left, up in ((-3.4, 3.3), (3.9, -3.6)):
        r = np.hypot(x - left, y - up)
        height = height + np.sin(r * 6.6 - 1.2 * np.sqrt(r)) * np.exp(-r * r / 13)
    down, right = np.gradient(height, 12 / TABLE)
    # The lamp is at the top left: the side of a ring that looks at it is the brighter.
    shine = np.tanh((right + down) * 0.2)[..., None]
    picture = np.ones((TABLE, TABLE, 4))
    picture[..., :3] = np.array([0.196, 0.330, 0.418]) * (1 + 0.2 * shine)
    # A little grain, or so smooth a picture shows steps.
    picture[..., :3] += np.random.default_rng(7).normal(0, 0.006, (TABLE, TABLE, 1))
    return lamp(picture, 1.1, 0.74)


# ---------- the marker of a build ----------


def float_top(face, rim, seed=0):
    """A fisherman's float seen from above: a round face to read a number on, in a coloured ring with a thin line of brass."""
    body = lathe([(0.3, 0.0), (0.46, 0.05, 0.08), (0.47, 0.17, 0.1), (0.36, 0.22, 0.05), (0.345, 0.17, 0.02)], rim, seed)
    line = lathe([(0.315, 0.17), (0.32, 0.196, 0.008), (0.352, 0.2, 0.008), (0.356, 0.17)], brass(0.15), seed)
    return join(disc(0.35, 0.175, face, edge=0.01, seed=seed), body, line)


for s in art.skins(
    boathouse=dict(
        name='Boathouse', from_=['cards/classic'], show=['build', 'hearts-queen'],
        colors={'table': '#1f3f47', 'ink': '#f7f1e2', 'mark': '#ffd76a', 'on-mark': '#2a2310', 'last': '#8fd3e8', 'good': '#b9e89a', 'bad': '#f58a6e', 'on-build': '#2a1c14'},
        table=deck, quality=58, marker=lambda: float_top(painted('#f7efdc'), glaze('#cf3f2a')),
    ),
    shore=dict(
        name='Shore', from_=['cards/four-colour'], show=['build', 'hearts-queen'],
        colors={'table': '#e3d6bd', 'ink': '#2a2926', 'mark': '#1a5fb4', 'on-mark': '#ffffff', 'last': '#c2410c', 'good': '#1d7a45', 'bad': '#b8331f', 'on-build': '#2b1c0e'},
        table=jetty, quality=58, marker=lambda: float_top(cork('#e0b983'), painted('#1f6f9a')),
    ),
    nightwater=dict(
        name='Night Water', from_=['cards/night'], show=['build', 'hearts-queen'],
        colors={'table': '#2c4656', 'ink': '#fbf6e8', 'mark': '#ffd57d', 'on-mark': '#2b1c0c', 'last': '#a9dcf5', 'good': '#a9e0b5', 'bad': '#f5938a', 'on-build': '#ffe9b0'},
        table=water, quality=88, marker=lambda: float_top(lacquer('#152237'), brass(0.15)),
    ),
):
    s.sprite('build', s.marker, 'The marker that lies on a build. The page writes the number on its face, in the colour on-build: keep that plain', px=160, samples=96)
    if s.wants('table'):
        save(s.table(), s.folder / 'table.webp', s.quality)
    s.file('table', 'The table from above, behind everything. A phone shows its middle from top to bottom, a wide screen from side to side: keep the middle plain', (TABLE, TABLE))


# ---------- the pictures of the game ----------


def one(name, x, y, turn=0, z=0.0):
    """A card of the shared pack."""
    return place(sheet(1.26, 1.76, card(), corner=0.09, h=0.012, face=picture(CARDS / 'classic' / f'{name}.webp')), x, y, z, turn=turn, vary=0)


def numbered(number, x, y, z, turn=0, scale=1.0):
    marker = join(float_top(painted('#f7efdc'), glaze('#cf3f2a')), extrude(letter(number, 0.32, 'serif'), 0.012, ink('#2a1c14'), edge=0.002, z=0.176))
    return place(marker, x, y, z, turn=turn, scale=scale, vary=0)


def bobber(x, y, turn):
    """A whole float, lying on its side as it was put down."""
    r = 0.36
    arc = lambda a, b, n=14: [(r * math.sin(math.radians(t)), 0.62 - r * 1.25 * math.cos(math.radians(t))) for t in np.linspace(a, b, n)]
    low = lathe([(0.035, 0.0), (0.045, 0.16), *arc(8, 88)], painted('#f7efdc'))
    band = lathe([(r - 0.002, 0.6), (r + 0.012, 0.605), (r + 0.012, 0.665), (r - 0.002, 0.67)], brass(0.2))
    top = lathe([*arc(97, 172), (0.045, 1.1), (0.032, 1.42, 0.02)], glaze('#cf3f2a'))
    return lay(join(low, band, top), x, y, 0, turn=turn, tilt=97)


def ground():
    return boards(stained('#2c545d', coat=0.15), 21, 'deck', long=40)


def scene():
    """A ten comes down on a build of ten, with little casino and an ace still to be had."""
    pack_ = [one('back', -2.35 + (n * 7 % 5) * 0.008, 2.2 + (n * 3 % 4) * 0.008, 9 + (n * 5 % 3) * 0.7, n * 0.02) for n in range(22)]
    return [
        *pack_,
        one('clubs-6', -0.72, 0.62, 7), one('hearts-4', -0.2, 0.42, 1, 0.016),
        numbered('10', 0.42, -0.36, 0.03, turn=-6, scale=0.95),
        one('spades-2', 1.95, 1.5, -11), one('hearts-ace', 0.15, 2.75, 5), one('diamonds-queen', 3.2, 0.35, -4),
        one('diamonds-10', -1.5, -0.95, 15, 0.03),
        bobber(1.35, -0.7, 118), bobber(2.15, -1.75, 74),
    ]


art.cover(scene, look=(0.2, 0.42, 0.1), distance=13.7, height=48, turn=-9, lens=74, fstop=4.5, focus=(-0.6, -0.1, 0.05), table=ground())
art.icon(
    lambda: [one('clubs-6', -0.62, 0.36, 14), one('hearts-4', 0.22, 0.3, -7, 0.016), numbered('10', 0.2, -0.55, 0.03, turn=-4, scale=1.45)],
    look=(-0.05, 0.0, 0), distance=6.3, height=64, turn=-4, lens=85, fstop=8, table=ground(),
)
