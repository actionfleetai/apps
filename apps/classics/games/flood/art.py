"""Draws the pictures of Flood: blender/run games/flood/art.py

A tile that is nobody's stands by itself; one that belongs to an area (`pool`)
fills its whole cell, so that an area is one smooth face."""
from cupboard import *

art = Art(__file__)

MOON = 'M62 6 A46 46 0 1 0 94 68 A37 37 0 1 1 62 6 Z'
#: The sign of each colour, in the order of SIGNS in rules.ts. All look about as heavy.
SIGNS = [
    ('circle', circle(0.215)),
    ('triangle', outline([(0, 0.27), (-0.29, -0.23), (0.29, -0.23)])),
    ('square', rect(0.39, 0.39, 0.02)),
    ('diamond', outline([(0, 0.32), (-0.2, 0), (0, -0.32), (0.2, 0)])),
    ('cross', outline([(-0.08, 0.27), (0.08, 0.27), (0.08, 0.08), (0.27, 0.08), (0.27, -0.08), (0.08, -0.08), (0.08, -0.27), (-0.08, -0.27), (-0.08, -0.08), (-0.27, -0.08), (-0.27, 0.08), (-0.08, 0.08)])),
    ('star', star(5, 0.32, 0.45)),
    ('moon', svg(MOON, 0.5)),
]
CREAM, INK = '#fbf3df', '#211a18'

#: Fired tiles: each colour, and the colour of its sign.
FIRED = [('#2759a8', CREAM), ('#eaa82a', INK), ('#b43527', CREAM), ('#45b5ad', INK), ('#efe5cf', INK), ('#673674', CREAM), ('#6f9a3c', INK)]
#: Pots of paint.
POTS = [('#3f8bd4', '#ffffff'), ('#f8cf37', '#4a3500'), ('#e9503f', '#ffffff'), ('#37a068', '#ffffff'), ('#3b3e49', '#ffffff'), ('#8c5cc6', '#ffffff'), ('#f6a8c0', '#5b1a33')]


def fired(n, seed=0):
    colour, sign = FIRED[n]
    return engrave(tile(0.9, 0.9, 0.2, glaze(colour, 0.25), 0.1, 0.05, seed=(n, seed)), SIGNS[n][1], 0.018, enamel(sign))


def pot(n):
    colour, sign = POTS[n]
    cup = lathe([(0.36, 0), (0.45, 0.1, 0.03), (0.455, 0.22, 0.03), (0.405, 0.22, 0.03), (0.39, 0.12, 0.01)], enamel('#f8f6f1'))
    # The paint has crept up its cup a little, as it does when it dries.
    paint_ = lathe([(0.398, 0.1), (0.398, 0.172, 0.01), (0.33, 0.155, 0.05)], glaze(colour), seed=n)
    return join(cup, inlay(paint_, SIGNS[n][1], enamel(sign)))


def pool(n, colours, material):
    """A piece from the middle of one smooth face. Its sign is there for those who cannot tell the colour, and no more."""
    colour, _ = colours[n]
    dark = sum(int(colour[k : k + 2], 16) * w for k, w in ((1, 0.3), (3, 0.6), (5, 0.1))) < 105
    return inlay(slab(rect(1.5, 1.5), 0.2, material(colour), seed=n), SIGNS[n][1].scale(0.86, 0.86), material(blend(colour, '#ffffff', 0.34) if dark else shade(colour, -0.3)))


for s in art.skins(
    glaze=dict(
        name='Glazed tiles', show=['tile-1', 'tile-2'], one=fired, colours=FIRED, wet=enamel, wood=walnut(), floor=slate('#23272a'), top=felt('#2a4146'),
        what='A fired tile with the sign let into it, seen from above',
        colors={'table': '#28393d', 'ink': '#f5efe2', 'mark': '#ffd76a', 'last': '#e9b44c', 'good': '#8fd18a', 'bad': '#ff9b86', 'edge': '#fff8e6', 'edge-under': '#15110f'},
    ),
    paint=dict(
        name='Paint pots', show=['tile-3', 'tile-1'], one=pot, colours=POTS, wet=enamel, wood=enamel('#fbfaf6'), floor=paper('#dcd5c6'), top=maple(),
        what='A round white pot of paint with the sign on it, seen from above',
        colors={'table': '#e8cb9a', 'ink': '#2c2a30', 'mark': '#c2380a', 'last': '#e9b44c', 'good': '#2f7f4a', 'bad': '#b3261a', 'edge': '#ffffff', 'edge-under': '#26242b'},
    ),
):
    s.words['colors'].update({f'paint{n + 1}': colour for n, (colour, _) in enumerate(s.colours)})
    for n, (sign, _) in enumerate(SIGNS):
        s.sprite(f'tile-{n + 1}', lambda: s.one(n), f'{s.what}: {sign}')
    for n, (sign, _) in enumerate(SIGNS):
        s.picture(f'pool-{n + 1}', lambda: pool(n, s.colours, s.wet), f'One cell of an area of this colour, edge to edge so that many make one smooth face; the sign ({sign}) is faint', size=(1, 1), px=144, samples=48)
    s.picture('board', lambda: tray(9.4, 9.4, s.wood, 0.16, 0.3, s.floor, corner=0.14), 'Under the tiles: a square tray whose rim is 3 parts in 100 of its width', size=(10, 10), px=1000)
    s.picture('table', lambda: plank(16, 16, s.top, 1, edge=0, corner=0), 'Behind everything, dark or light enough for the text on it', size=(9, 9), px=900)


def region(rows, sign, material, h=0.2):
    """All the cells with this letter as one piece, holes and all."""
    cells = {(i, -j) for j, row in enumerate(rows) for i, c in enumerate(row) if c == sign}
    # Every open side of a cell, walked so that the piece is on the left.
    ways = {}
    for x, y in cells:
        for a, b, beside in (((x, y), (x + 1, y), (x, y - 1)), ((x + 1, y), (x + 1, y + 1), (x + 1, y)), ((x + 1, y + 1), (x, y + 1), (x, y + 1)), ((x, y + 1), (x, y), (x - 1, y))):
            if beside not in cells:
                ways[a] = b
    loops = []
    while ways:
        first, to = ways.popitem()
        loop = [first]
        while to != first:
            loop.append(to)
            to = ways.pop(to)
        loops.append([(x - len(rows[0]) / 2, y + len(rows) / 2 - 1) for x, y in loop])
    return extrude(Symbol(loops), h, material, edge=0.05)


def scene():
    """A board half flooded: the turquoise has reached the yellow."""
    rows = [
        'ddddddeb',
        'dddadddc',
        'ddddddba',
        'dddcddfc',
        'dddddcea',
        'dbdfcabe',
        'ecabefcb',
        'afcebacf',
    ]
    loose = {c: fired(n, 'loose') for n, c in enumerate('abcdef')}
    out = [tray(8, 8, walnut(), 0.24, 0.34, slate('#23272a')), region(rows, 'd', glaze(FIRED[3][0]))]
    for j, row in enumerate(rows):
        for i, c in enumerate(row):
            if c != 'd':
                out.append(place(loose[c], *at(i, j, 8, 8), turn=2 * ((i * 5 + j * 3) % 5 - 2)))
    return out


art.cover(scene, look=(0.9, -0.7, 0), distance=13.5, height=40, turn=-24, fstop=9, light=38, table=oak(0.2))
art.icon(scene, look=(0.7, -0.95, 0), distance=8, height=52, turn=-20, fstop=11, light=38, table=oak(0.2))
