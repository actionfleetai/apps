"""Draws the chess pictures: blender/run games/chess/art.py [walnut/* cover …] [--draft]

Turned wood, veined marble, and painted blocks from a toy box. A piece stands
taller than its square: its picture is 1 cell wide and 1.3 high, and view.tsx
sets the foot of it in the square."""
import math

import numpy as np
from cupboard import *

art = Art(__file__, quality=82)

KINDS = ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn']
# How wide the foot is and how high it stands: a little stout, to be told apart at 45 pixels.
SIZES = {'king': (0.37, 1.24), 'queen': (0.36, 1.13), 'bishop': (0.335, 1.0), 'knight': (0.345, 0.97), 'rook': (0.335, 0.82), 'pawn': (0.3, 0.72)}
STANDS = dict(size=(1, 1.3), camera='stand', foot=0.32, tilt=40, samples=72)
FRAME = 0.32
LOOKS = {
    'king': 'a cross on top', 'queen': 'a crown of points', 'rook': 'a tower', 'bishop': 'a mitre with a cut',
    'knight': "a horse's head, looking left", 'pawn': 'a ball on a small foot',
}


def turned(kind, material, seed):
    r, h = SIZES[kind]
    return chessman(kind, material, seed=seed, r=r, h=h)


# ---------- the toy box: pegs with a hat, a face and a painted foot ----------

HORSE_TOY = (
    'M .21 .06 C .27 .3 .27 .58 .15 .76 L .1 .93 L -.01 .81 C -.12 .81 -.2 .73 -.24 .65 L -.36 .5 C -.41 .42 -.35 .34 -.27 .35 '
    'C -.2 .36 -.16 .42 -.1 .4 C -.05 .37 -.09 .3 -.14 .24 C -.18 .19 -.19 .12 -.19 .06 Z'
)
MANE = 'M .19 .1 C .25 .32 .25 .56 .13 .74 L .15 .85 C .24 .84 .27 .78 .25 .73 C .33 .7 .35 .63 .31 .58 C .37 .53 .38 .45 .32 .41 C .37 .35 .36 .27 .3 .24 C .32 .18 .3 .11 .26 .1 Z'


def upright(symbol, thick, material, edge=0.05):
    """A flat shape on its edge, seen from the front."""
    return place(extrude(symbol, thick, material, edge=edge), 0, thick / 2, 0, tilt=-90, vary=0)


def toy(kind, paint, seed):
    body, bright, dot = paint
    r = SIZES[kind][0]

    def peg(high, waist, *head):
        return lathe([(r * 0.86, 0.08), (r * 0.86, 0.14, 0.04), (waist, high - 0.03, 0.08), (waist * 0.86, high, 0.02), *head], body, seed)

    def ball(size, z, start=-0.95):
        return [(size * math.cos(a), z + size * math.sin(a)) for a in np.linspace(start, math.pi / 2, 24)]

    def eyes(size, z):
        return [place(sphere(0.021, dot), side * size * 0.4, -size * 0.83, z + size * 0.32) for side in (-1, 1)]

    parts = [disc(r, 0.12, bright, edge=0.045, seed=seed)]
    if kind == 'pawn':
        parts += [peg(0.33, 0.15, *ball(0.19, 0.5)), *eyes(0.19, 0.5)]
    elif kind == 'rook':
        tower = figure(
            [(r * 0.86, 0.08), (r * 0.86, 0.14, 0.04), (0.215, 0.5, 0.1), (0.275, 0.56, 0.02), (0.275, 0.78, 0.025), (0.175, 0.78, 0.02), (0.175, 0.68, 0.02), (0, 0.68)],
            body, cut_out=[place(rounded_box(0.13, 0.7, 0.2, 0.02), 0, 0, 0.695, turn=turn) for turn in (0, 60, 120)], seed=seed,
        )
        door = upright(outline([(-0.075, 0), (0.075, 0), (0.075, 0.13), *[(0.075 * math.cos(a), 0.13 + 0.075 * math.sin(a)) for a in np.linspace(0, math.pi, 16)]]), 0.1, bright, 0.02)
        parts += [tower, place(door, 0, -0.215, 0.17, tilt=0)]
    elif kind == 'bishop':
        parts += [peg(0.44, 0.13, *ball(0.165, 0.58, -0.95)[:16], (0.17, 0.66, 0.02), (0.15, 0.76, 0.12), (0.03, 0.93, 0.02)), place(sphere(0.052, bright), 0, 0, 0.91), *eyes(0.165, 0.55)]
        parts.append(lathe([(0.15, 0.655), (0.184, 0.655, 0.015), (0.184, 0.705, 0.015), (0.15, 0.705)], bright, seed))
    elif kind == 'queen':
        points = [place(sphere(0.046, bright), 0.175 * math.cos(a), 0.175 * math.sin(a), 0.86) for a in np.arange(8) * math.pi / 4 + math.pi / 8]
        parts += [peg(0.52, 0.14, *ball(0.18, 0.67)), *eyes(0.18, 0.66), lathe([(0.12, 0.77), (0.155, 0.77, 0.01), (0.19, 0.9, 0.015), (0.13, 0.88)], bright, seed), *points, place(sphere(0.07, body), 0, 0, 0.86)]
    elif kind == 'king':
        crown = figure([(0.12, 0.84), (0.165, 0.84, 0.01), (0.215, 1.02, 0.012), (0.16, 1.02, 0.01), (0.12, 0.93)], bright, cut_out=[place(rounded_box(0.1, 0.6, 0.2, 0.02), 0, 0, 0.955, turn=turn) for turn in (18, 78, 138)], seed=seed)
        parts += [peg(0.57, 0.16, *ball(0.195, 0.73)), *eyes(0.195, 0.72), crown, place(upright(svg(CROSS, 1, 0.24), 0.08, bright, 0.018), 0, 0, 1.08)]
    else:
        parts += [upright(Symbol(trace(HORSE_TOY)), 0.27, body, 0.07), upright(Symbol(trace(MANE)), 0.13, bright, 0.04), place(sphere(0.03, dot), -0.1, -0.128, 0.62)]
    return join(*parts)


def draw(s, piece):
    for side, material in (('white', s.white), ('black', s.black)):
        for kind in KINDS:
            s.sprite(f'{side}-{kind}', lambda: piece(kind, material, f'{side}{kind}'), f'The {side} {kind}: {LOOKS[kind]}. Its foot is on the lower part of the picture; nothing else is in it', **STANDS)
    for n in (8, 6, 5):
        s.picture(
            'board' if n == 8 else f'board-{n}',
            # The lower left square is dark on every board: an odd one starts dark.
            lambda: chequered(n, n, s.light, s.dark, first=n % 2, frame=s.frame, border=FRAME, line=s.line, line_at=0.03, line_width=0.03, seed=f'board{n}'),
            f'The {n} × {n} board from above, with a frame {FRAME} squares wide', size=(n + 2 * FRAME, n + 2 * FRAME), px=1100 if n == 8 else 780,
        )
    s.picture(
        'table', lambda: plank(s.across + 1, s.across + 1, s.top, 0.2, edge=0.03, corner=0, strips=s.planks, seed=3, grain='y'),
        'The table under everything, from above. A phone shows its middle from top to bottom, a wide screen from side to side', size=(s.across, s.across), px=900, quality=s.quality,
    )


for s in art.skins(
    walnut=dict(
        name='Walnut', show=['white-king', 'black-knight'],
        colors={'table': '#284537', 'ink': '#f5efe2', 'mark': '#ffd873', 'last': '#f0b53c', 'good': '#9bd48a', 'bad': '#e0523f', 'names': '#e9d3ad', 'goal': '#8fe0d2'},
        piece=turned, white=boxwood(), black=ebony(), light=maple(), dark=walnut(), frame=walnut(), line=maple(), top=felt('#2c4a3d'), across=16, planks=1, quality=32,
    ),
    marble=dict(
        name='Marble', show=['white-queen', 'black-rook'],
        colors={'table': '#eceae5', 'ink': '#2a2c30', 'mark': '#b0800f', 'last': '#d8a93a', 'good': '#4f9a5b', 'bad': '#c8402f', 'names': '#d9c48e', 'goal': '#1f8f86'},
        piece=turned, white=marble_white(), black=marble_black(vein='#8b8577'), light=clay('#ddd0b8'), dark=clay('#6d8983'), frame=slate('#39434a'), line=ink('#c39a4a'), top=marble_white(vein='#cbbfa9'), across=5, planks=1, quality=60,
    ),
    toybox=dict(
        name='Toy Box', show=['white-knight', 'black-pawn'],
        colors={'table': '#ecd09b', 'ink': '#33302c', 'mark': '#e2603f', 'last': '#f2b632', 'good': '#3f8f6b', 'bad': '#d8432f', 'names': '#fff4de', 'goal': '#7a4fb0'},
        piece=toy, white=(painted('#fff5e0'), painted('#ee7a55'), ink('#3a2f2a')), black=(painted('#2b466f'), painted('#f4bd45'), ink('#fff3dc')),
        light=painted('#d9e8de'), dark=painted('#86bab0'), frame=painted('#3f7f7c'), line=painted('#f4bd45'), top=maple(), across=16, planks=9, quality=45,
    ),
):
    draw(s, s.piece)


# ---------- the pictures of the game ----------

LETTERS = {'k': 'king', 'q': 'queen', 'r': 'rook', 'b': 'bishop', 'n': 'knight', 'p': 'pawn'}


def scene(fen, knights=0):
    """A walnut board with the pieces of a position on it, as tall as turners make them.
    `knights` turns white's round; else they look to the left, as black's do."""
    things = [chequered(8, 8, maple(), walnut(), frame=walnut(), border=0.6, line=maple(), seed='cover')]
    men = {letter: chessman(LETTERS[letter.lower()], boxwood() if letter.isupper() else ebony(), seed=letter) for letter in set(fen) if letter.isalpha()}
    for row, line in enumerate(fen.split('/')):
        col = 0
        for one in line:
            if one.isdigit():
                col += int(one)
                continue
            x, y = at(col, row, 8, 8)
            # Nothing stands quite straight.
            things.append(place(men[one], x, y, 0, turn=(knights if one == 'N' else 0) + (row * 7 + col * 13) % 17 - 8))
            col += 1
    return things


def smothered():
    """The knight mates a king shut in by his own men. White's queen, given up for it, lies beside the board."""
    queen = chessman('queen', boxwood(), seed='Q')
    return [*scene('2r3rk/p4Npp/8/8/8/8/8/8', knights=155), lay(queen, 2.05, 6.65, -0.3, turn=-112)]


art.cover(smothered, look=(2.32, 2.95, 0.55), distance=11.5, height=22, turn=-16, lens=85, fstop=4.5, focus=(1.5, 2.3, 0.6), table=felt('#2c4a3d'))
art.icon(lambda: scene('8/8/8/3N4/8/8/8/8', knights=-6), look=(-0.47, 0.5, 0.56), distance=3.5, height=17, turn=-14, lens=85, fstop=5.6, focus=(-0.6, 0.3, 0.6), table=felt('#2c4a3d'))
