"""Draws the pictures of Block Fit: blender/run games/block-fit/art.py [workshop/* cover …] [--draft]

A shape has no picture of its own: draw.tsx saws it out of a plank, `block-1` to
`block-5`, so that it can be cut again when a line takes a part of it. Those are
planks seen from above, 5.4 cells wide, without an edge. The boards have a rim of
0.35 of a cell."""
from cupboard import *

art = Art(__file__, quality=82)
RIM = 0.35
# How far the tiles stand out of the bottom of the tray, and its rim out of them.
TOP, HIGH = 0.05, 0.15


def floor(size, light, dark, squares=False):
    """The bottom of the tray: a tile for each cell, in two tones."""
    tiles = {}
    for col in range(size):
        for row in range(size):
            other = (col // 3 + row // 3) % 2 if squares else (col + row) % 2
            tiles[col, row] = dark if other else light
    return [place(tile(0.955, 0.955, 0.1, material, corner=0.09, edge=0.025, seed=f'{col}{row}'), *at(col, row, size, size), TOP - 0.1) for (col, row), material in tiles.items()]


def board(size, s, squares=False):
    # The two tones are told apart more where they mean something.
    dark = s.squares if squares else s.dark
    return [tray(size, size, s.rim, TOP + HIGH, RIM, s.gap, seed='tray')] + floor(size, s.floor, dark, squares)


WORKSHOP = dict(
    rim=walnut(), gap=stained('#262b2b'), floor=stained('#48534f'), dark=stained('#434e4a'), squares=stained('#606d66'),
    blocks=[maple(), cherry(), stained('#6d97ad'), stained('#dba23c'), stained('#a3b58c')],
)
KILN = dict(
    rim=glaze('#e9dfcc', speckle=0.5), gap=clay('#8d7a66'), floor=clay('#d3c4ac'), dark=clay('#cbbba1'), squares=clay('#b5a184'),
    blocks=[enamel('#2f5f7d'), enamel('#b4543a'), enamel('#6e9b88'), enamel('#5b4256'), enamel('#d8a23f')],
)

for s in art.skins(
    workshop=dict(
        name='Workshop', show=['block-1', 'block-3'],
        colors={
            'table': '#e6ddcc', 'ink': '#2d2721', 'mark': '#e8752a', 'on-mark': '#1f150d', 'last': '#e8752a', 'good': '#3f7d4f', 'bad': '#b23b2b',
            'well': '#d6cab4', 'well-on': '#efe8da', 'light': 'rgb(255 250 235 / 0.3)', 'dark': 'rgb(40 20 5 / 0.2)', 'gloss': 'rgb(255 250 235 / 0.14)', 'says': '#fff8ea', 'says-edge': '#33261a',
            'side-1': '#a98a5f', 'side-2': '#74391f', 'side-3': '#3b5a6b', 'side-4': '#8c611b', 'side-5': '#66754f',
        },
        **WORKSHOP,
    ),
    kiln=dict(
        name='Kiln', show=['block-2', 'block-3'],
        colors={
            'table': '#25393d', 'ink': '#f1eadc', 'mark': '#f0b43c', 'on-mark': '#23190a', 'last': '#f0b43c', 'good': '#8fcf9c', 'bad': '#f08a72',
            'well': '#33494d', 'well-on': '#43595c', 'light': 'rgb(255 255 255 / 0.42)', 'dark': 'rgb(20 10 20 / 0.22)', 'gloss': 'rgb(255 255 255 / 0.36)', 'says': '#fffaf0', 'says-edge': '#1c2a2d',
            'side-1': '#17394e', 'side-2': '#6f2d1c', 'side-3': '#3e6253', 'side-4': '#2f1f2c', 'side-5': '#8a6119',
        },
        **KILN,
    ),
):
    for n, material in enumerate(s.blocks):
        s.picture(f'block-{n + 1}', lambda: plank(7, 7, material, seed=f'{n}'), f'What one shape in five is cut from, seen from above{", with the grain across" if s.id == "workshop" else ""}. {("Pale", "Red", "Blue", "Yellow", "Green")[n] if s.id == "workshop" else ("Blue", "Rust", "Green", "Plum", "Ochre")[n]}',
                  size=(5.4, 5.4), px=512, quality=74)
    for size in (8, 9, 10):
        s.picture(f'board-{size}', lambda: board(size, s), f'The {size} × {size} board with its rim, 0.35 of a cell wide', size=(size + 2 * RIM, size + 2 * RIM), px=1000, quality=70)
    s.picture('board-squares', lambda: board(9, s, True), 'The 9 × 9 board whose nine 3 × 3 squares are seen, for when they clear too', size=(9 + 2 * RIM, 9 + 2 * RIM), px=1000, quality=70)


def sawn(cells, material, seed, high=0.42):
    """A solid shape: the outline round some (col, row), with round corners."""
    inset, bow = 0.035, 0.15
    follow = {}
    for x, y in cells:
        for ax, ay, start, way in ((0, -1, (x, y), (1, 0)), (1, 0, (x + 1, y), (0, 1)), (0, 1, (x + 1, y + 1), (-1, 0)), (-1, 0, (x, y + 1), (0, -1))):
            if (x + ax, y + ay) not in cells:
                follow[start] = way
    first = here = next(iter(follow))
    loop = []
    while True:
        loop.append((here, follow[here]))
        here = (here[0] + follow[here][0], here[1] + follow[here][1])
        if here == first:
            break
    points = []
    for n, ((x, y), way) in enumerate(loop):
        before = loop[n - 1][1]
        if way == before:
            continue
        out = before[0] * way[1] - before[1] * way[0] > 0
        r = bow if out else bow / 2
        cx, cy = x + inset * (-before[1] - way[1]), y + inset * (before[0] + way[0])
        for k in range(9):
            t = k / 8
            a, b, c = (1 - t) ** 2, 2 * t * (1 - t), t * t
            points.append((a * (cx - before[0] * r) + b * cx + c * (cx + way[0] * r), -(a * (cy - before[1] * r) + b * cy + c * (cy + way[1] * r))))
    wide, tall = (max(c[k] for c in cells) - min(c[k] for c in cells) for k in (0, 1))
    return slab(outline(points), high, material, edge=0.05, foot=0.02, seed=seed, grain='x' if wide >= tall else 'y')


def laid(rows, blocks, tones):
    """A game in the middle: a letter for each square of a shape."""
    size = len(rows)
    things = []
    for letter in sorted(set(''.join(rows)) - {'.'}):
        cells = {(x, y) for y, row in enumerate(rows) for x, one in enumerate(row) if one == letter}
        things.append(place(sawn(cells, blocks[tones[letter]], letter), -size / 2, size / 2, TOP))
    return things


def scene():
    rows = [
        '........',
        '.aa..f..',
        '.a..ff..',
        '..bbb.g.',
        'c.db.ggg',
        'ccddee..',
        'cdd..eeh',
        'kkkkk.hh',
    ]
    blocks = WORKSHOP['blocks']
    things = [tray(8, 8, WORKSHOP['rim'], TOP + HIGH, RIM, WORKSHOP['gap'], seed='tray')] + floor(8, WORKSHOP['floor'], WORKSHOP['dark'])
    things += laid(rows, blocks, dict(a=1, b=0, c=2, d=3, e=1, f=4, g=2, h=4, k=0))
    # The one that fits next, over its place.
    things.append(place(sawn({(0, 0), (1, 0), (2, 0), (2, 1)}, blocks[3], 'hero'), 0.6, 3.3, 0.62, turn=-9, tilt=5, roll=-6))
    return things


art.cover(scene, table=linen('#d9cdb6'), look=(0.35, 0.35, 0.1), distance=22.5, height=46, turn=-24, fstop=9, focus=(1.8, 2.6, 0.7))
art.icon(scene, table=linen('#d9cdb6'), look=(1.2, 1.4, 0.3), distance=9, height=46, turn=-24, fstop=11, focus=(1.8, 2.6, 0.7))
