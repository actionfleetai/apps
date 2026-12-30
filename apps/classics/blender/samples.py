"""Draws what is on the shelves, to choose from: blender/run blender/samples.py [materials things boards cover]
The pictures go to blender/samples/ and are shown in README.md."""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from cupboard import *

HERE = Path(__file__).resolve().parent
ASK = sys.argv[1:] or ['materials', 'things', 'boards', 'cover']
GROUND = '#b9b2a4'

# The colour shown for a material that comes in any colour.
COLOURS = {'glaze': '#c8452f', 'enamel': '#2f6f9f', 'plastic': '#f2b134', 'stained': '#2f7f6f', 'painted': '#d8d2c0'}


def on(ground, picture):
    """A picture with alpha, laid on a colour."""
    colour = np.array([int(ground[n : n + 2], 16) for n in (1, 3, 5)]) / 255
    return Image.fromarray(((picture[..., :3] * picture[..., 3:] + colour * (1 - picture[..., 3:])) * 255 + 0.5).astype('uint8'))


def shelf():
    """Every material, on a pawn and on a ball, with its name."""
    names, cell, cols = list(materials()), 150, 7
    rows = math.ceil(len(names) / cols)
    sheet_ = Image.new('RGB', (cols * cell, rows * 2 * cell + rows * 24), GROUND)
    draw, type_ = ImageDraw.Draw(sheet_), ImageFont.truetype(str(HERE / 'fonts/sans.woff2'), 15)
    for k, name in enumerate(names):
        make = materials()[name]
        material = make(COLOURS[name]) if name in COLOURS else make()
        x, y = k % cols * cell, k // cols * (2 * cell + 24)
        man = shoot(chessman('pawn', material, seed=name), (1, 1.15), (int(cell / 1.15), cell), 'stand', samples=48, foot=0.3)
        ball = shoot(sphere(0.4, material, seed=name), (1, 1), (cell, cell), 'top', samples=48)
        sheet_.paste(on(GROUND, man), (x + (cell - int(cell / 1.15)) // 2, y))
        sheet_.paste(on(GROUND, ball), (x, y + cell - 4))
        draw.text((x + cell / 2, y + 2 * cell + 6), name + ('(colour)' if name in COLOURS else ''), '#2b2723', type_, 'mm')
    save(sheet_, HERE / 'samples/materials.webp', 88)


def pawns():
    """The two pawns of README.md, as they are written there."""
    code = (HERE / 'README.md').read_text().split('A pawn of your own')[1].split('```')[1].removeprefix('python')
    made = dict(globals())
    exec(code, made)
    return [made['pawn_'], made['peg']]


def things():
    """One of each shape, as the page would show it."""
    red = ink('#a3241a')
    small = [
        stone(0.47, 0.36, slate('#2b2e33'), 1),
        stone(0.47, 0.36, ivory('#f6f3ea'), 2),
        engrave(disc(0.42, 0.16, cherry(), rim=0.06, dish=0.03), star(6, 0.24, 0.5), 0.02, ink('#f1dfb8')),
        emboss(coin(0.42, 0.07, brass(), reeded=90), star(5, 0.24, 0.42), 0.025),
        inlay(engrave(tile(0.92, 0.92, 0.2, maple()), letter('A', 0.46), 0.03, ink()), letter('1', 0.15, 'sans'), x=0.3, y=-0.3),
        engrave(engrave(disc(0.46, 0.2, boxwood(), edge=0.05), ring(0.4, 0.025), 0.02, red), letter('帥', 0.46, 'cjk').bolder(0.008), 0.03, red),
        die(5, 1, ivory()),
        sphere(0.36, glass('#3f8fc0')),
        pebble_shape(0.8, 0.66, 0.3, pebble(), 4),
        extrude(line([(-0.3, -0.3), (0.3, 0.3)], 0.14) + line([(-0.3, 0.3), (0.3, -0.3)], 0.14), 0.1, painted('#2f6f9f'), edge=0.03),
        extrude(ring(0.36, 0.13), 0.1, painted('#c8452f'), edge=0.03),
        disc(0.42, 0.14, jade(), rim=0.06, dish=0.03),
    ]
    tall = [*pawns(), chessman('king', boxwood()), chessman('queen', marble_white()), chessman('knight', ebony()), chessman('bishop', brass()), die(3, 1, enamel('#9f2b26'), ink('#f4ecd8'))]
    boards = [
        (chequered(3, 3, maple(), walnut(), walnut(), 0.4, line=maple()), (3.8, 3.8)),
        (ruled(4, 4, oak(), 0.6, stars=[(1, 1)]), (4.2, 4.2)),
        (holes(plank(3, 2.6, cherry(), 0.5, corner=0.4, edge=0.1), [(x, y) for x in (-0.95, 0, 0.95) for y in (-0.6, 0.6)], 0.4, 0.22), (3, 2.6)),
        (tray(2.4, 2.4, walnut(), 0.25, 0.3, felt('#2f6b4c')), (3, 3)),
    ]
    every = [(one, (1, 1), 180, 'top', 1) for one in small] + [(one, (0.82, 1.62), 160, 'stand', 1) for one in tall]
    every += [(lay(sheet(0.7, 0.98, card()), tilt=0), (0.82, 1.62), 160, 'top', 1)]
    every += [(one, size, 250 / size[1], 'top', 0) for one, size in boards]
    sheet_, x, y, high = Image.new('RGB', (1150, 1200), '#c9a673'), 10, 10, 0
    for thing, size, scale, camera, shadow in every:
        px = tuple(round(side * scale) for side in size)
        if x + px[0] > 1145:
            x, y, high = 10, y + high + 8, 0
        sheet_.paste(on('#c9a673', shoot(thing, size, px, camera, shadow, samples=48)), (x, y))
        x, high = x + px[0] + 10, max(high, px[1])
    save(sheet_.crop((0, 0, 1150, y + high + 10)), HERE / 'samples/things.webp', 88)


def boards():
    """What a pawn and a ball do not show: a material as wide as a board, with something on it.
    The first two are lines and holes, cut in either order."""
    cross = [(x, y) for x in range(-3, 4) for y in range(-3, 4) if abs(x) < 2 or abs(y) < 2]
    lines = lambda thing, colour: inlay(thing, grid(6, 6), ink(colour))
    plain = lambda material: plank(7.6, 7.6, material, 0.4, corner=0.3, edge=0.08)
    man = lambda material, face: engrave(disc(0.4, 0.17, material, edge=0.05, rim=0.06, dish=0.03), star(6, 0.21, 0.5), 0.02, face)
    size, scale, gap = 7.6, 72, 14
    every = [
        (holes(lines(plain(walnut()), '#d8b878'), cross, 0.2, 0.12), sphere(0.3, glass('#3f8f6f')), sphere(0.3, glass('#c8452f'))),
        (lines(holes(plain(slate('#46525c')), cross, 0.2, 0.12), '#c9c2b0'), sphere(0.3, brass()), sphere(0.3, ivory())),
        (lines(plain(marble_white()), '#5b5e63'), stone(0.42, 0.3, slate('#2b2e33')), stone(0.42, 0.3, jade())),
        (lines(plain(marble_black()), '#b9a878'), coin(0.4, 0.09, gold(), reeded=80), stone(0.42, 0.3, ivory())),
        (lines(plain(felt()), '#173a2b'), disc(0.4, 0.15, ivory(), rim=0.07, dish=0.03), disc(0.4, 0.15, glaze('#c8452f'), rim=0.07, dish=0.03)),
        (lines(plain(driftwood()), '#2f3a40'), man(enamel('#1f5f96'), ink('#f1ead8')), man(marble_white(), ink('#3b4a55'))),
        (lines(plain(oak()), '#4a3220'), coin(0.4, 0.09, copper(), reeded=80), coin(0.4, 0.09, steel(), reeded=80)),
        (lines(plain(leather()), '#d3a75c'), die(5, 1, ivory()), die(3, 1, enamel('#1f4d3a'), ink('#f4ecd8'))),
    ]
    side = round(size * scale)
    sheet_ = Image.new('RGB', (2 * side + 3 * gap, 4 * side + 5 * gap), GROUND)
    for k, (board, one, two) in enumerate(every):
        x, y = gap + k % 2 * (side + gap), gap + k // 2 * (side + gap)
        # On the points of the cross, or in the cells beside the lines.
        spots = [(-1, 1), (0, 1), (1, 0), (-2, 0), (0, -1), (2, -1)] if k < 2 else [(-1.5, 1.5), (-0.5, 1.5), (0.5, 0.5), (-1.5, -0.5), (0.5, -0.5), (1.5, -1.5)]
        men = [place(one if n % 2 else two, *spot, -0.1 if k < 2 else 0) for n, spot in enumerate(spots)]
        sheet_.paste(on(GROUND, shoot([board, *men], (size, size), (side, side), 'top', 0, samples=32)), (x, y))
    save(sheet_, HERE / 'samples/boards.webp', 84)


def position(*rows):
    """A walnut board with chessmen on it: capitals are white."""
    names = dict(p='pawn', r='rook', n='knight', b='bishop', q='queen', k='king')
    wood = lambda c: boxwood() if c.isupper() else ebony()
    men = {c: chessman(names[c.lower()], wood(c), seed=c) for c in set(''.join(rows)) - {'.'}}
    out = [chequered(8, 8, maple(), walnut(), walnut(), line=maple())]
    for j, row in enumerate(rows):
        for i, c in enumerate(row):
            if c != '.':
                # Nobody puts them down quite straight. The cut of a bishop is turned from the window.
                turn = 140 if c in 'Bb' else 0 if c.isupper() else 180
                out.append(place(men[c], *at(i, j, 8, 8), turn=turn + 6 * ((i * 7 + j) % 3 - 1)))
    return out


if __name__ == '__main__':
    if 'materials' in ASK:
        shelf()
    if 'things' in ASK:
        things()
    if 'boards' in ASK:
        boards()
    if 'cover' in ASK:
        # The knight in the middle of the board is the hero: all but its near ones melt.
        men = position('r.bqk..r', 'ppp..ppp', '..n..n..', '..bNp...', '..B.P...', '...P.N..', 'PPP..PPP', 'R.BQK..R')
        save(photograph(men, look=(-0.4, 0.85, 0.68), distance=10.6, height=25, turn=-20, lens=80, fstop=6, focus=(-0.5, 0.5, 0.6)), HERE / 'samples/cover.webp')
