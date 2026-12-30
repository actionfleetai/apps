"""Draws the pictures of Seven Letters: blender/run games/seven-letters/art.py [pebbles/* cover …] [--draft]

A plate, and what lies on it: one piece for the middle letter and six for the
others, all blank, for the page writes the letters. A piece is about 1 cell in a
picture of 1.3, the plate 4.3 in one of 4.6; view.tsx and style.css count on
both, and on the pieces lying 1.25 from the middle."""
import math

import numpy as np

from cupboard import *

art = Art(__file__)
PIECE = dict(size=1.3, px=192 / 1.3, samples=80)
FAR = 1.25


def dish(material, rim, turned=0.0):
    """A shallow plate, thrown on a wheel. `turned` is how deep the marks of the fingers are."""
    # From the rim down to the flat, and over it to the middle.
    flat = [(r, 0.1 + turned * math.cos(r * 17)) for r in np.linspace(1.8, 0, 60)]
    plate = lathe([(1.2, 0), (1.9, 0.12), (2.12, 0.3, 0.03), (2.05, 0.36, 0.03), (1.98, 0.3), *flat], material, sides=256)
    # What closes the rim, below and above, lies under the flat, where nobody sees it.
    return join(plate, lathe([(1.86, 0.06), (2.14, 0.31, 0.03), (2.1, 0.375, 0.03), (2.03, 0.37, 0.02), (1.95, 0.05)], rim, sides=256))


# ---------- pebbles: river stones on stoneware ----------

STONES = [('#cbb79a', 1.04, 0.96), ('#a9b0ae', 0.98, 1.0), ('#d8cfbf', 1.06, 0.95), ('#bfa48c', 0.98, 0.98), ('#c5c8c2', 1.05, 0.97), ('#b3b89f', 1.0, 0.97)]


def pebbles():
    ring_ = [pebble_shape(w, d, 0.42, pebble(colour), seed=k + 3, wobble=0.045) for k, (colour, w, d) in enumerate(STONES)]
    return pebble_shape(1.08, 1.05, 0.46, terracotta('#b4472c'), seed=11, wobble=0.03), ring_


def stoneware(inside):
    return dish(inside('#2f5a5e'), terracotta('#a8694a'), 0.0025)


# ---------- glass: what the sea has ground, on a white dish ----------

SEA = ['#a5e6cb', '#b4e6f2', '#d9efae', '#f4fbf7', '#94dfe6', '#c8f0d4']


def shard(colour, seed, corners):
    """A broken piece, worn smooth: a few corners, none of them sharp."""
    luck = np.random.default_rng(seed)
    faces = (np.arange(corners) + luck.uniform(-0.17, 0.17, corners)) / corners * 2 * math.pi + luck.uniform(0, 6)
    thing = pebble_shape(1, 1, 0.34, glass(colour), seed=seed, wobble=0.025)
    points = np.empty(len(thing.data.vertices) * 3, 'f')
    thing.data.vertices.foreach_get('co', points)
    points = points.reshape(-1, 3)
    turn = np.arctan2(points[:, 1], points[:, 0])
    # A circle pressed flat from as many sides as it has faces.
    points[:, :2] *= ((np.maximum(0, np.cos(turn[:, None] - faces)) ** 8).sum(1) ** (-1 / 8))[:, None]
    points[:, :2] *= 1.04 / np.ptp(points[:, :2], axis=0).max()
    thing.data.vertices.foreach_set('co', points.ravel())
    return thing


def sea_glass():
    return shard('#2f6fd0', 5, 7), [shard(colour, k + 20, [5, 7, 5, 7, 5, 7][k]) for k, colour in enumerate(SEA)]


def enamelware():
    return dish(enamel('#f3f1ea'), enamel('#2a4f8f'))


# ---------- drawing them ----------

for s in art.skins(
    pebbles=dict(
        name='Pebbles', show=['middle', 'stone-1', 'stone-2'], pieces=pebbles, plate=lambda: stoneware(glaze), from_=['tops/linen'],
        colors={'table': '#ded5c3', 'ink': '#2b2a26', 'mark': '#a83c22', 'mark-ink': '#fffaf0', 'last': '#c4b69b', 'good': '#1f6347', 'bad': '#a3301f', 'letter': '#2a2723', 'middle-ink': '#fff6e6', 'key': '#f6f0e3', 'key-ink': '#2b2a26'},
    ),
    glass=dict(
        name='Sea glass', show=['middle', 'stone-1', 'stone-2'], pieces=sea_glass, plate=enamelware, from_=['tops/slate'],
        colors={'table': '#434950', 'ink': '#eef3f1', 'mark': '#a3e4e6', 'mark-ink': '#10262e', 'last': '#6a7f8c', 'good': '#9fe0b4', 'bad': '#ffa693', 'letter': '#12333a', 'middle-ink': '#ffffff', 'key': '#53636f', 'key-ink': '#eef3f1'},
    ),
):
    middle, ring_ = s.pieces()
    s.sprite('middle', middle, 'What the middle letter lies on. The page writes the letter over it, so keep it plain', **PIECE)
    for k, piece in enumerate(ring_):
        s.sprite(f'stone-{k + 1}', piece, 'What one of the other letters lies on', **PIECE)
    s.sprite('plate', s.plate, 'The plate that they lie on, from above, with its shadow', size=4.6, px=900 / 4.6, quality=78, samples=40)


# ---------- the start screen ----------


def set_out(first, others):
    """The plate with its seven letters. From aside a glaze breaks the light of the window into splinters; enamel does not."""
    middle, ring_ = pebbles()
    things = [stoneware(enamel), place(inlay(middle, letter(first, 0.44, 'sans'), enamel('#fff6e6')), 0, 0, 0.1, turn=-6)]
    for k, (piece, one) in enumerate(zip(ring_, others)):
        a = math.radians(90 - 60 * k)
        things.append(place(inlay(piece, letter(one, 0.42, 'sans'), ink('#2a2723')), math.cos(a) * FAR, math.sin(a) * FAR, 0.1, turn=[4, -7, 6, -4, 8, -5][k]))
    return things


def cloth():
    """Linen with threads as fine as beside a plate."""
    return [place(plank(120, 120, linen('#ded5c3'), 1, edge=0, corner=0), scale=0.3)]


art.cover(lambda: set_out('A', 'PINTED'), table=cloth(), look=(0.05, -0.2, 0.1), distance=12.6, height=46, turn=-16, light=12, power=1.15, fstop=5.6, samples=96)
art.icon(lambda: set_out('A', 'PINTED'), table=cloth(), look=(0, -0.05, 0.1), distance=10.5, height=68, turn=-10, light=40)
