"""Draws the pictures of TriPeaks: blender/run games/tripeaks/art.py

The table is a landscape of cut paper, or of felt: ridge behind ridge, each a
sheet laid on the last. The card backs are cut from the same mountains."""
from cupboard import *

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards'


def ridge(tops, foot, wide, seed, rough=0.09):
    """The outline of a ridge: straight slopes through `tops`, with small breaks as a knife leaves them."""
    some = chance('ridge', seed)
    points = []
    for (x, y), (u, v) in zip(tops, tops[1:]):
        steps = max(2, int(math.hypot(u - x, v - y) / 0.45))
        for k in range(steps):
            t = k / steps
            off = 0 if k == 0 else some.uniform(-rough, rough)
            points.append((x + (u - x) * t + off * 0.6, y + (v - y) * t + off))
    points.append(tops[-1])
    return np.array([(-wide, foot), (wide, foot)] + points[::-1])


# From far to near. The tops of the three peaks are in the part of the picture that a phone shows.
RIDGES = [
    [(-7, 0.4), (-4.3, 2.3), (-3.1, 1.3), (-1.55, 3.55), (-0.75, 2.45), (0.15, 4.25), (1.1, 2.3), (1.75, 3.2), (3.3, 1.2), (4.7, 2.6), (7, 0.6)],
    [(-7, 1.2), (-5, 0.2), (-3.4, 1.2), (-1.9, -0.1), (-0.8, 1.25), (0.6, 0.1), (2.3, 1.75), (3.6, 0.3), (5, 1.1), (7, 0)],
    [(-7, -1.3), (-4.4, -0.3), (-2.3, -1.6), (-0.9, -1.0), (0.9, -2.0), (2.6, -0.9), (4.2, -1.9), (7, -0.8)],
    [(-7, -2.4), (-4.8, -3.0), (-2.6, -2.5), (0.2, -3.6), (2.4, -2.9), (4.6, -3.5), (7, -2.6)],
]


def land(stuff, thick=0.13):
    """The sky, and the four ridges on it."""
    return [place(plank(15, 15, stuff[0], 0.1, edge=0, corner=0, strips=1), 0, 0, 0)] + [
        place(slab(ridge(tops, -7.5, 7, n), thick, one, edge=0.012, foot=0, seed=n), 0, 0, n * thick) for n, (tops, one) in enumerate(zip(RIDGES, stuff[1:]))]


def back(sky, far, near, line_, sun):
    """A card back with three peaks and what a lake shows of them: the same whichever way it is dealt."""
    base = sheet(1, 1.4, sky, corner=0.06)
    parts = [base, place(extrude(rect(0.88, 1.28, 0.04) + rect(0.848, 1.248, 0.028), 0.012, line_, edge=0.003), 0, 0, 0.012)]
    for turn in (0, 180):
        a = math.radians(turn)
        put = lambda thing, x, y, z: place(thing, x * math.cos(a), y * math.cos(a), z, turn=turn)
        parts.append(put(disc(0.085, 0.012, sun, edge=0.004), 0.0, 0.47, 0.012))
        parts.append(put(slab(outline([(-0.41, 0.012), (0.41, 0.012), (0.41, 0.1), (0.245, 0.3), (0.13, 0.15), (-0.13, 0.15), (-0.245, 0.3), (-0.41, 0.1)]), 0.014, far, edge=0.003, foot=0), 0, 0, 0.012))
        parts.append(put(slab(outline([(-0.41, 0.012), (0.41, 0.012), (0.41, 0.03), (0.2, 0.1), (0.0, 0.36), (-0.2, 0.1), (-0.41, 0.03)]), 0.014, near, edge=0.003, foot=0), 0, 0, 0.026))
    return parts


DAWN = [paper(c) for c in ('#eccfae', '#e3bc98', '#d8a987', '#cb9777', '#be8768')]
DUSK = [felt(c) for c in ('#6c5a84', '#62548a', '#554b7e', '#46406e', '#35325a')]

for s in art.skins(
    dawn=dict(name='Paper dawn', show=['back', 'hearts-queen', 'spades-ace'], from_=['cards/classic'], land=DAWN,
              colors={'table': '#cf9f7e', 'ink': '#2b1710', 'mark': '#a8321f', 'on-mark': '#fff6ea', 'last': '#8a4a2a', 'streak': '#97260f', 'edge': '#6b3a2030', 'good': '#1f6a4a', 'on-good': '#fff6ea', 'bad': '#a3261c'},
              back=lambda: back(card('#a94a2c'), card('#d8835a'), card('#f4dcb8'), card('#f0d2a6'), card('#f0bb5a'))),
    midnight=dict(name='Felt dusk', show=['back', 'hearts-king', 'spades-queen'], from_=['cards/night'], land=DUSK,
                  colors={'table': '#554b7e', 'ink': '#f6efe2', 'mark': '#ffcf70', 'on-mark': '#2a2036', 'last': '#b79ad8', 'streak': '#ffcf70', 'edge': '#d9d2f080', 'good': '#9fe0b4', 'on-good': '#16302a', 'bad': '#ff9d8c'},
                  back=lambda: back(card('#1b2446'), card('#5d6aa8'), card('#93a0d6'), brass(0.05), brass(0.05))),
):
    s.sprite('back', s.back, 'The back of every card: three peaks and what a lake shows of them. Fills it to the edge, with the corners of a card',
             size=(1, 1.4), px=(240, 336), shadow=0, samples=96)
    s.picture('table', lambda: land(s.land), 'The table: ridges behind one another, calm, as cards lie on it. A phone shows the middle half of its width, a wide screen the middle of its height',
              size=(10, 10), px=1200, quality=72)


def laid(names, x, y, z, deck='classic'):
    """A card, or one face down for None, laid by hand and so never quite straight."""
    some = chance('cover', x, y)
    face = picture(CARDS / deck / f'{names}.webp' if names else art.home / 'dawn/back.webp')
    return place(sheet(1, 1.4, card(), corner=0.06, h=0.014, face=face), x + some.uniform(-0.02, 0.02), y + some.uniform(-0.02, 0.02), z, turn=some.uniform(-2.2, 2.2))


ROWS = [
    [None, None, None],
    [None, None, 'diamonds-9', None, None, None],
    ['spades-6', 'hearts-queen', None, None, 'hearts-3', 'spades-king', 'diamonds-7'],
]


def scene():
    """Three low peaks of cards, and behind them the mountains they are named for, cut from paper and stood up."""
    places = [[2, 6, 10], [1, 3, 5, 7, 9, 11], [0, 2, 4, 6, 8, 10, 12]]
    things = [laid(name, (at - 6) / 2 * 1.07, 1.1 - y * 0.78, 0.01 + y * 0.03 + k * 0.001) for y, (row, xs) in enumerate(zip(ROWS, places)) for k, (name, at) in enumerate(zip(row, xs)) if (y, at) not in ((2, 4), (2, 6))]
    things += [laid(None, -0.75, -2.35, 0.01 + n * 0.015) for n in range(9)] + [laid('spades-9', 0.75, -2.35, 0.01), laid('hearts-8', 0.86, -2.3, 0.026)]
    return things


def mountains():
    """Three ridges stood up one behind the other, and the sun on the sky behind them."""
    things = [plank(60, 60, paper('#e2b892'), 0.1, edge=0, corner=0, strips=1)]
    for n, (tops, up, tint) in enumerate(zip(RIDGES, (0.5, 0.65, 1.1), ('#f2c08c', '#de9666', '#b8623c'))):
        shape = ridge([(x * 1.15, up + y * 0.36) for x, y in tops], -0.2, 8, n, rough=0.05)
        things.append(place(slab(shape, 0.12, paper(tint), edge=0.012, foot=0, seed=n), 0, 5.2 - 0.95 * n, 0, tilt=-90))
    things.append(place(disc(0.52, 0.08, paper('#ffc85a'), edge=0.01), 2.75, 5.8, 1.62, tilt=-90))
    things.append(place(slab(rect(40, 24), 0.1, paper('#ffdcb4'), edge=0), 0, 6.2, 0, tilt=-90))
    return things


if art.wants('cover'):
    art.cover(scene, table=mountains(), look=(0, 0.3, 0.4), distance=14.7, height=25, turn=0, lens=62, fstop=6, light=95, focus=(0, -0.6, 0))
if art.wants('icon'):
    art.icon(lambda: [laid(None, 0, 0.5, 0.01), laid('spades-king', -0.53, -0.3, 0.04), laid('hearts-ace', 0.53, -0.3, 0.05)], table=paper('#e3bc98'), look=(0, 0, 0), distance=8.4, height=62, turn=-10, lens=110, fstop=16)
