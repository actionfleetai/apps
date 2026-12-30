"""Draws the pictures of Four in a Row: blender/run games/four-in-a-row/art.py

A real rack, seen from the front: a board with round holes between two posts,
on a foot. It lies on its back for its picture, and its own shadow in the holes
falls on the discs behind it. view.tsx puts it over them, and a shelf under it."""
import numpy as np
from PIL import Image
from cupboard import *
from workshop.studio import shoot

art = Art(__file__)

SIZES = [(6, 5), (7, 6), (8, 7), (9, 7)]
# How far the picture reaches past the cells: left and right, above, below. The view knows them too.
SIDE, OVER, UNDER = 0.5, 0.3, 0.75
HOLE = 0.4


def rack(cols, rows, s):
    """The rack, its middle in the middle of its cells, its face towards the camera."""
    w, h = cols / 2, rows / 2
    face = rect(cols + 0.3, rows + 0.18, 0.04)
    for row in range(rows):
        for col in range(cols):
            face = face + circle(HOLE, 72).move(*at(col, row, cols, rows))
    parts = [place(extrude(face, 0.2, s.wood, edge=0.045, seed='face', grain='x'), 0, -0.02, 0.05)]
    for side in (-1, 1):
        parts.append(place(rounded_box(0.34, rows + 0.55, 0.42, 0.09, s.post, seed=f'post{side}', grain='y'), side * (w + 0.22), -0.04, 0))
        for y in (h - 0.28, -h + 0.28):
            parts.append(screw(s, side * (w + 0.22), y, 0.42))
    # The foot is broad, and reaches a little past the posts.
    parts.append(place(rounded_box(cols + 0.86, 0.44, 0.62, 0.12, s.post, seed='foot', grain='x'), 0, -h - 0.36, 0))
    # The slot at the top has a metal lip.
    parts.append(place(rounded_box(cols + 0.1, 0.07, 0.3, 0.03, s.metal, grain='x'), 0, h + 0.1, 0.02))
    return parts


def screw(s, x, y, z):
    head = engrave(disc(0.075, 0.03, s.metal, edge=0.018), line([(-0.055, 0), (0.055, 0)], 0.018), 0.014, s.dark)
    return place(head, x, y, z, turn=33 + 50 * x + 20 * y)


def front(s, cols, rows):
    """Drawn with room round it, so that its shadow is as deep in the outer holes as in the others, then cut to size."""
    name = f'rack-{cols}x{rows}'
    wide, high = cols + 2 * SIDE, rows + OVER + UNDER
    px = 900 / max(wide, high)
    if s.wants(name):
        room = 1.4
        size = (cols + 2 * SIDE + 2 * room, rows + 2 * UNDER + 2 * room)
        whole = shoot(rack(cols, rows, s), size, tuple(round(one * px) for one in size), samples=28, shadow=0.85)
        left, top = round(room * px), round((room + UNDER - OVER) * px)
        cut_ = whole[top:top + round(high * px), left:left + round(wide * px)]
        # The shadow on the wall ends softly, before the picture does.
        h, w = cut_.shape[:2]
        y, x = np.meshgrid(np.arange(h) + 0.5, np.arange(w) + 0.5, indexing='ij')
        edge = np.minimum.reduce([x, w - x, y + 0.1 * px, h - y]) / (0.1 * px)
        cut_[..., 3] *= np.clip(edge, 0, 1)
        # Of its 100 and more KB, half would be the finest steps of the shadow. Nobody sees them.
        file = s.folder / f'{name}.webp'
        file.parent.mkdir(parents=True, exist_ok=True)
        Image.fromarray((np.clip(cut_, 0, 1) * 255 + 0.5).astype('uint8')).save(file, 'WEBP', quality=64, method=6, alpha_quality=60)
    s.file(name, f'The rack of {cols} × {rows} holes, from the front, over the discs: {SIDE} of a cell at each side, {OVER} above, {UNDER} below, holes {2 * HOLE} wide and open', (round(wide * px), round(high * px)))


def ringed(material, line_):
    """The light disc: turned, with rings."""
    thing = disc(0.465, 0.13, material, edge=0.045, seed='light')
    return engrave(engrave(thing, ring(0.33, 0.035), 0.022, line_), ring(0.15, 0.035), 0.022, line_)


def starred(material, inlaid):
    """The dark disc: a star let into it."""
    thing = engrave(disc(0.465, 0.13, material, edge=0.045, seed='dark'), ring(0.35, 0.025), 0.016, inlaid)
    return inlay(thing, star(8, 0.245, 0.55), inlaid, proud=0.006)


def ledge(material):
    """The front of the shelf: room for its shadow below."""
    return place(rounded_box(10.5, 0.42, 0.3, 0.05, material, seed='shelf', grain='x'), 0, 0.12, 0)


def block(material, metal):
    """Nobody's: a square plug with a pin."""
    return [tile(0.86, 0.86, 0.13, material, corner=0.12, edge=0.03), place(disc(0.07, 0.03, metal, edge=0.02), 0, 0, 0.13)]


SKINS = dict(
    workshop=dict(
        name='Workshop', show=['light', 'dark'],
        colors={'table': '#26302d', 'ink': '#f3ebdc', 'hole': '#121a18', 'mark': '#ffd68a', 'last': '#ffffff', 'good': '#b9f27c', 'bad': '#ef8a7a'},
        wood=walnut(), post=walnut(), metal=brass(0.2), dark=ink('#241a10'),
        light=lambda: ringed(maple(), ink('#7c5a33')), other=lambda: starred(enamel('#2f9c98'), glaze('#f3d389')), plug=slate('#767c7e'), shelf=oak(0.15),
    ),
    seaside=dict(
        name='Seaside', show=['light', 'dark'],
        colors={'table': '#cfdedb', 'ink': '#1d3340', 'hole': '#a9bfbd', 'mark': '#0c6478', 'last': '#1d3340', 'good': '#0fa35f', 'bad': '#a83226'},
        wood=painted('#f6f1e6'), post=driftwood(), metal=copper(0.2), dark=ink('#4a2c1c'),
        light=lambda: ringed(glaze('#ee7f63'), glaze('#fff1e4')), other=lambda: starred(glaze('#254a78'), ivory()), plug=cork(), shelf=painted('#86a9ab'),
    ),
)

for s in art.skins(**SKINS):
    for cols, rows in SIZES:
        front(s, cols, rows)
    s.sprite('light', s.light, 'The disc of whoever begins: rings turned into it')
    s.sprite('dark', s.other, 'The disc of the other side: a star let into it')
    s.sprite('block', lambda: block(s.plug, s.metal), 'A block that belongs to nobody')
    s.sprite('shelf', lambda: ledge(s.shelf), 'The shelf the rack stands on, from the front: made as wide as the rack needs', size=(10.7, 0.7), px=(1070, 70), samples=48, quality=70)


def standing(s, cols, rows, discs):
    """The rack on its feet, with a back like its front, and discs between them."""
    h = rows / 2 + 0.9
    up = lambda thing, x, y, z=0.0, spin=0: place(thing, x, -z, y + h, tilt=-90, roll=spin)
    front_ = join(*rack(cols, rows, s))
    things = [up(front_, 0, 0), place(front_, 0, 0.14, h, tilt=-90, turn=180)]
    for side in (-1, 1):
        things.append(place(rounded_box(0.42, 2.7, 0.32, 0.12, s.post, seed=f'leg{side}', grain='y'), side * (cols / 2 + 0.22), 0.12, 0))
    light, dark = s.light(), s.other()
    for col, column in enumerate(discs):
        for k, one in enumerate(column):
            x, y = at(col, rows - 1 - k, cols, rows)
            things.append(up(light if one == 'x' else dark, x, y, -0.1, 37 * col + 71 * k))
    return things, light, dark


class Look:
    """A skin's materials, for the cover."""

    def __init__(self, what):
        self.__dict__.update(what)


def scene():
    s = Look(SKINS['workshop'])
    # The two lowest rows are full: through an empty hole there the table would show, and look like a blank disc.
    things, light, dark = standing(s, 7, 6, ['xo', 'ox', 'xoxox', 'oxxoo', 'xoxx', 'ox', 'oo'])
    # One on its way down, held for a moment above the slot, and some that wait on the table.
    things.append(place(light, 2, 0.1, 7.7, tilt=-90, roll=20))
    for x, y, z, turn, one in ((-3.0, -2.5, 0, 20, dark), (-2.86, -2.42, 0.13, 70, dark), (-3.05, -2.5, 0.26, 5, dark), (-1.7, -3.1, 0, 40, light), (2.4, -2.6, 0, 10, light), (2.5, -2.55, 0.13, 50, light), (3.5, -3.0, 0, 15, dark)):
        things.append(place(one, x, y, z, turn=turn))
    return things


def room():
    """A table against a wall."""
    return [plank(60, 24, oak(0.1), 1, strips=9), place(slab(rect(80, 40), 0.2, felt('#3f5a53'), edge=0), 0, 12, 12, tilt=-90)]


art.cover(scene, look=(0, -0.3, 4.05), distance=29, height=12, turn=-19, lens=80, fstop=7, light=100, power=1.15, table=room())
art.icon(scene, look=(-0.1, 0, 3.1), distance=9.5, height=8, turn=-19, lens=80, fstop=9, light=100, power=1.15, table=room())
