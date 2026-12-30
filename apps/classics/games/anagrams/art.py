"""Draws the pictures of Anagrams: blender/run games/anagrams/art.py [typewriter/* cover …] [--draft]

A letter's tile is blank: the page writes the letter over it. `sheet` is the paper
with the words, and `edge` is what is printed along its sides."""
import numpy as np

from cupboard import *
from workshop import studio

art = Art(__file__)
TILE = dict(size=1.16, px=176, samples=96)


# ---------- typewriter: round keys, and a page with the words typed on it ----------


def key(face, line=None):
    """Glass over a paper disc, held by a steel ring, as on an old typewriter."""
    rim = lathe([(0.39, 0.02), (0.47, 0.0), (0.5, 0.05, 0.02), (0.49, 0.14, 0.03), (0.45, 0.185, 0.03), (0.41, 0.15), (0.39, 0.12), (0.39, 0.02)], steel(0.12))
    return join(rim, inlay(disc(0.4, 0.12, lacquer(face), 0.004), ring(0.362, 0.012), ink(line)))


def key_hole():
    """Where a key goes: a dark hole with a thin brass edge."""
    return join(disc(0.41, 0.006, paper('#0f1c19'), 0.002), extrude(ring(0.44, 0.035), 0.02, brass(0.5), 0.006))


# ---------- stamps: a letter on each, and an airmail letter for the words ----------


def perforated(w, holes=8, bite=0.036):
    """A square with its edges bitten, as stamps come off the sheet."""
    step = w / holes
    side = []
    for k in range(holes):
        middle = -w / 2 + (k + 0.5) * step
        for a in np.linspace(180, 0, 9):
            side.append((middle + bite * np.cos(np.radians(a)), w / 2 - bite * np.sin(np.radians(a))))
    points = [(-w / 2, w / 2)] + side
    around = []
    for turn in range(4):
        c, s = [(1, 0), (0, -1), (-1, 0), (0, 1)][turn]
        around += [(x * c - y * s, x * s + y * c) for x, y in points]
    return outline(around[::-1])


def stamp(colour, line, rays):
    """White paper, printed in one colour: a frame, and fine lines that leave the middle calm."""
    base = slab(perforated(1), 0.02, paper('#fbf8f0'), 0.004)
    base = inlay(base, rect(0.8, 0.8, 0.02), paper(colour))
    frame_ = rect(0.735, 0.735, 0.01) + rect(0.71, 0.71, 0.006)
    base = inlay(base, frame_, ink(line), z=0.0215)
    if rays:
        corners = circle(0.028).move(-0.31, 0.31) + circle(0.028).move(0.31, 0.31) + circle(0.028).move(-0.31, -0.31) + circle(0.028).move(0.31, -0.31)
        base = inlay(base, corners, ink(line), z=0.0215)
    return base


def stamp_place():
    """The corner that is printed on a parcel: a broken line where the stamp goes."""
    dashes = []
    for side in range(4):
        for k in range(5):
            x = -0.36 + k * 0.18
            dashes.append(line([(x - 0.05, 0.43), (x + 0.05, 0.43)], 0.022).turn(90 * side))
    return extrude(sum(dashes[1:], dashes[0]), 0.003, paper('#8a6238'), 0.001)


# ---------- the page for the words ----------


def flat(material, ribs=None):
    """More than fills a picture of 7. Wrapping paper has fine ribs, so that it is not bare."""
    base = plank(8, 8, material, 1, edge=0, corner=0)
    if not ribs:
        return base
    lines = [rect(8, 0.012).move(0, -4 + k * 0.075) for k in range(1, 106)]
    return inlay(base, sum(lines[1:], lines[0]), paper(ribs), z=0)


STRIP = 42 / 512 * 3  # what the page takes for the corners and the edges, see style.css


def frame_lines():
    """Two fine lines, as round the letterhead of an old firm."""
    return extrude(rect(2.82, 2.82, 0.0) + rect(2.794, 2.794, 0.0) + rect(2.75, 2.75, 0.0) + rect(2.738, 2.738, 0.0), 0.002, ink('#b39c6b'), 0)


def airmail():
    """Red and blue stripes along the edge, slanted the same way all round."""
    reds, blues = [], []
    # The corners stay free: the page repeats what is between them, and it has to join.
    n, width = 12, 0.135
    start, step = -1.5 + STRIP, (3 - 2 * STRIP) / 12
    for side in range(4):
        for k in range(n):
            x = start + k * step
            bar = outline([(x + 0.005, 1.475 - width), (x + 0.12, 1.475 - width), (x + 0.2, 1.475), (x + 0.085, 1.475)])
            (reds if k % 2 else blues).append(bar.turn(90 * side))
    return join(extrude(sum(reds[1:], reds[0]), 0.002, paper('#c8402f'), 0), extrude(sum(blues[1:], blues[0]), 0.002, paper('#2e5c93'), 0))


for s in art.skins(
    typewriter=dict(
        name='Typewriter', show=['tile', 'tile-given'], quality=62,
        tile=lambda: key('#16191b', '#b9b09a'), given=lambda: key('#f1e6cc', '#8d3324'), well=key_hole, sheet=paper('#f4ecd9'), edge=frame_lines, top=leather('#24443f'), ribs=None,
        tiles='A letter: a round key, black under glass, in a steel ring', gives='A letter that was given away: the same key in ivory', wells='Where a letter goes: a hole with a brass edge',
        colors={'table': '#213d38', 'ink': '#f4ecd9', 'mark': '#e9b65a', 'mark-ink': '#1d2422', 'last': '#e8d3a0', 'good': '#9fd6a4', 'bad': '#f0917c', 'tile-ink': '#fbf4e2', 'given-ink': '#7a2416',
                'paper-ink': '#272421', 'paper-soft': '#6b6153', 'paper-line': '#ab9a72', 'paper-good': '#2b6350', 'paper-bad': '#a5331f', 'key': '#38605a', 'key-ink': '#f4ecd9'},
    ),
    stamps=dict(
        name='Stamps', show=['tile', 'tile-given'], quality=62,
        tile=lambda: stamp('#cf4229', '#f6d9c4', True), given=lambda: stamp('#25577f', '#cfdfe8', True), well=stamp_place, sheet=paper('#f3f6f4'), edge=airmail, top=paper('#d8b98a'), ribs='#cba975',
        tiles='A letter: a red stamp', gives='A letter that was given away: a blue stamp', wells='Where a letter goes: a broken line, as on a parcel',
        colors={'table': '#d3b487', 'ink': '#33230f', 'mark': '#1f5480', 'mark-ink': '#ffffff', 'last': '#f1dcab', 'good': '#1f5c37', 'bad': '#8f2413', 'tile-ink': '#fffaf0', 'given-ink': '#f5fafc',
                'paper-ink': '#1f2c3a', 'paper-soft': '#56636f', 'paper-line': '#93a6b2', 'paper-good': '#1f5480', 'paper-bad': '#b03420', 'key': '#f3e6cf', 'key-ink': '#33230f'},
    ),
):
    s.sprite('tile', s.tile, s.tiles, **TILE)
    s.sprite('tile-given', s.given, s.gives, **TILE)
    s.sprite('well', s.well, s.wells, **TILE)
    s.sprite('edge', s.edge, 'What is printed along the edge of the paper: the page keeps its corners and repeats what is between them', size=3, px=512 / 3, samples=48, shadow=0)
    for name, thing, about in (('sheet', lambda: flat(s.sheet), 'The paper with the words, plain: it is cut to the shape it needs'), ('table', lambda: flat(s.top, s.ribs), 'What lies behind everything, from above. It is cut to the shape of the screen, so keep it even')):
        if art.wants(f'{s.id}/{name}'):
            save(studio.shoot(thing(), (7, 7), (900, 900), shadow=0, samples=48), s.folder / f'{name}.webp', 88 if s.ribs else s.quality)
        s.file(name, about, (900, 900))


# ---------- the start screen ----------


def lettered(blank, one, face, size=0.42):
    return join(blank, place(extrude(letter(one, size, 'serif', middle='box').bolder(0.008), 0.003, face, 0), z=0.12))


def scene():
    black, ivory_ = key('#16191b', '#b9b09a'), key('#f1e6cc', '#8d3324')
    typed = [place(sheet(6.4, 6, paper('#f4ecd9'), 0.05), 0.1, 2.6, turn=-5)]
    words = ['STEAL', 'SLATE', 'LEAST', 'TALES']
    lines = [place(extrude(letter(word, 0.36, 'serif', 1.25), 0.002, ink('#2a2624'), 0), -1.25 + (k % 2) * 2.7 - 0.08 * (k // 2), 2.0 - (k // 2) * 0.85 - (k % 2) * 0.24, 0.014, turn=-5) for k, word in enumerate(words)]
    keys = [place(lettered(ivory_ if one == 'A' else black, one, ink('#7a2416') if one == 'A' else ink('#fbf4e2')), x * 0.98, y, turn=turn) for one, x, y, turn in
            [('S', -2.3, -0.42, -6), ('T', -1.15, -0.6, 5), ('A', 0.0, -0.74, -3), ('L', 1.15, -0.66, 7), ('E', 2.3, -0.5, -8)]]
    return typed + lines + keys


art.cover(scene, table=leather('#24443f'), look=(0.12, 0.5, 0), distance=13.4, height=44, turn=-10, fstop=6, focus=(0, -0.74, 0.1), samples=80)


def badge():
    return [place(lettered(key('#16191b', '#b9b09a'), 'A', ink('#fbf4e2'), 0.46), -0.1, -0.08, turn=-8), place(lettered(key('#f1e6cc', '#8d3324'), 'Z', ink('#7a2416'), 0.46), 0.72, 0.72, turn=10)]


art.icon(badge, table=leather('#24443f'), look=(0.12, 0.1, 0.1), distance=3.5, height=66, light=30)
