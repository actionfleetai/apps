"""Draws the xiangqi pictures: blender/run games/xiangqi/art.py [jade/* cover …] [--draft]

Thick discs that lie on the crossings of a board: boxwood and jade with the
signs cut in, and painted counters with pictures for those who do not read
them. The signs come from blender/fonts/cjk.woff2, whose licence is beside the
first skin."""
import math

import numpy as np
from cupboard import *

art = Art(__file__, quality=82)

KINDS = {
    'general': ('帥', '將', "a general in a plumed helmet"), 'adviser': ('仕', '士', 'a folding fan'), 'elephant': ('相', '象', 'an elephant'),
    'horse': ('傌', '馬', "a horse's head"), 'rook': ('俥', '車', 'a chariot with a canopy'), 'cannon': ('炮', '砲', 'a cannon on wheels'),
    'soldier': ('兵', '卒', 'a man in a straw hat with a spear'),
}
R = 0.46
# How far the board goes past the outermost points: half a cell for the discs, and a frame.
FRAME_X, FRAME_Y = 0.1, 0.34
SIZE = (9 + 2 * FRAME_X, 10 + 2 * FRAME_Y)


# ---------- the board ----------


def spot(col, row):
    return at(col, row, 9, 10)


def strokes(lines, width):
    whole = Strokes([])
    for points in lines:
        whole += line(points, width, round=False)
    return whole


def field(width):
    """Every line of the board: the columns stop at the river, all but the outer ones."""
    lines = [[spot(0, row), spot(8, row)] for row in range(10)]
    for col in range(9):
        lines += [[spot(col, 0), spot(col, 9)]] if col in (0, 8) else [[spot(col, 0), spot(col, 4)], [spot(col, 5), spot(col, 9)]]
    for top in (0, 7):
        lines += [[spot(3, top), spot(5, top + 2)], [spot(5, top), spot(3, top + 2)]]
    whole = strokes(lines, width)
    # Small corners where cannons and soldiers begin.
    near, far = 0.075, 0.2
    for col, row in [(1, 2), (7, 2), (1, 7), (7, 7), *[(col, row) for row in (3, 6) for col in range(0, 9, 2)]]:
        x, y = spot(col, row)
        for a in (-1, 1):
            for b in (-1, 1):
                if 0 <= col + a <= 8:
                    whole += strokes([[(x + a * near, y + b * far), (x + a * near, y + b * (near - width / 2))], [(x + a * far, y + b * near), (x + a * near, y + b * near)]], width)
    w, h, off = 8, 9, 0.11
    edge = [(-w / 2 - off, -h / 2 - off), (w / 2 + off, -h / 2 - off), (w / 2 + off, h / 2 + off), (-w / 2 - off, h / 2 + off)]
    for k in range(4):
        whole += line([edge[k], edge[(k + 1) % 4]], width * 2.2)
    return whole


def ripples(rows, long, width):
    """Water: short waves, one row shifted against the next."""
    whole = Strokes([])
    for row, y in enumerate(rows):
        for k in range(-4, 4):
            x = k + 0.5 + (0.2 if row % 2 else -0.2)
            whole += line([(x + t * long, y + 0.045 * math.sin(t * 2 * math.pi)) for t in np.linspace(-0.5, 0.5, 15)], width)
    return whole


def board(s):
    thing = plank(*SIZE, s.ground, 0.3, edge=0.04, corner=0.12, seed='board', grain='x')
    if s.river:
        thing = inlay(thing, rect(8, 1), s.river, z=0, proud=0.0006)
    if s.floor:
        for y in (3.5, -3.5):
            thing = inlay(thing, rect(2, 2), s.floor, y=y, z=0, proud=0.0006)
    thing = inlay(thing, field(0.034), s.line, z=0, proud=0.0016)
    if s.waves:
        thing = inlay(thing, ripples((0.24, 0, -0.24), 0.42, 0.03), s.waves, z=0, proud=0.0016)
    else:
        for x, signs in ((-2.45, '楚河'), (2.45, '漢界')):
            for k, sign in enumerate(signs):
                thing = inlay(thing, letter(sign, 0.56, 'cjk').bolder(0.004), s.line, x=x + (k - 0.5) * 1.15, z=0, proud=0.0016)
    return thing


# ---------- pictures for the painted counters: 100 units to a figure, y down ----------


def drawn(path):
    return Symbol([(loop - 50) * (0.01, -0.01) for loop in trace(path)])


def round_at(x, y, r):
    return f'M{x - r} {y}a{r} {r} 0 1 0 {2 * r} 0a{r} {r} 0 1 0 {-2 * r} 0z'


def wheel(x, y, r, width=5.0, spokes=8):
    x, y, r, width = (x - 50) / 100, (50 - y) / 100, r / 100, width / 100
    turn = [2 * math.pi * k / spokes for k in range(spokes // 2)]
    return [ring(r, width).move(x, y), Strokes(circle(width * 1.15).loops).move(x, y) + strokes([[(x + (r - width / 2) * math.cos(a), y + (r - width / 2) * math.sin(a)), (x - (r - width / 2) * math.cos(a), y - (r - width / 2) * math.sin(a))] for a in turn], width * 0.62)]


def fan():
    """Seven leaves on their sticks, open to a half circle."""
    parts, sticks = [], Strokes([])
    x, y = 0, -0.24
    for k in range(7):
        a, b = (math.radians(12 + (156 * n) / 7) for n in (k, k + 1))
        gap = 0.03
        arc = lambda r, one, two: [(x + r * math.cos(t), y + r * math.sin(t)) for t in np.linspace(one, two, 8)]
        parts.append(outline(arc(0.58, a + gap / 2, b - gap / 2) + arc(0.27, b - gap, a + gap)))
        sticks += line([(x, y), arc(0.29, (a + b) / 2, b)[0]], 0.036)
    return [*parts, sticks + Strokes(circle(0.048).move(x, y).loops)]


def cannon():
    barrel = drawn('M8 38 L84 41 L84 37 L93 37 L93 63 L84 63 L84 59 L8 62 C4 58 3 53 3 50 C3 47 4 42 8 38 Z').move(-0.02, 0.0).turn(17).move(0, 0.12)
    return [part.scale(0.9) for part in (barrel, *wheel(42, 70, 23, 5.5), drawn('M50 84 L88 87 L88 94 L46 93 Z'))]


FIGURES = {
    'general': lambda: [
        drawn('M50 0 C57 5 57 10 53 15 H47 C43 10 43 5 50 0 Z'), drawn('M20 49 V43 C22 29 38 27 45 19 H55 C62 27 78 29 80 43 V49 Z M50 26.5 L44 33.5 L50 40.5 L56 33.5 Z'),
        drawn('M20 53 H33 C33 64 35 70 41 76 L28 79 C22 72 20 63 20 53 Z'), drawn('M80 53 H67 C67 64 65 70 59 76 L72 79 C78 72 80 63 80 53 Z'),
        drawn('M37 53 H63 C63 66 58 75 50 75 C42 75 37 66 37 53 Z'), drawn('M15 95 V91 C17 85 23 82 31 82 L50 89 L69 82 C77 82 83 85 85 91 V95 Z'),
    ],
    'adviser': fan,
    'elephant': lambda: [drawn(
        'M27 32 C32 21 44 18 55 21 C73 17 90 27 91 47 C91 56 94 62 95 68 L90 70 C88 65 87 61 86 58 L86 86 H71 V68 C64 71 57 71 51 69 V86 H36 V63 '
        'C31 62 27 59 25 55 C24 63 26 70 22 77 C18 84 7 82 5 73 L11 71 C12 76 16 75 16 70 C17 62 14 54 16 46 C17 40 21 35 27 32 Z ' + round_at(27, 43, 2.8)
        + ' M42 30 C53 30 58 41 53 52 C49 60 41 57 39 50 C45 52 50 46 47 39 C46 35 44 32 42 30 Z'
    )],
    'horse': lambda: [drawn(
        'M76 96 H28 C28 79 42 73 45 58 C39 62 33 64 28 66 C22 70 14 67 12 60 L11 54 C18 46 22 38 26 30 C30 22 36 18 42 15 L44 3 L54 12 C76 17 86 36 84 60 C83 75 79 84 76 96 Z '
        + round_at(36, 34, 3.4) + ' M58 21 C70 30 75 45 72 66 C69 48 65 35 58 21 Z'
    )],
    'rook': lambda: [
        drawn('M10 18 C26 4 58 4 74 18 L74 24 H10 Z'), drawn('M39 24 H45 V36 H39 Z'), drawn('M16 36 H70 V44 L98 52 L97 58 L70 53 L70 50 H60 C52 42 34 42 26 50 H12 Z'), *wheel(43, 71, 25, 5.5),
    ],
    'cannon': cannon,
    'soldier': lambda: [part.scale(0.88).move(-0.01) for part in (
        drawn('M43 6 L78 36 C64 42 22 42 8 36 Z'), drawn('M26 44 C36 47 50 47 60 44 C60 58 52 66 43 66 C34 66 26 58 26 44 Z'),
        drawn('M10 96 C10 80 20 73 32 70 C38 76 48 76 54 70 C66 73 76 80 76 96 Z'), drawn('M88 4 L95 22 L90.5 26 V96 H85.5 V26 L81 22 Z'),
    )],
}


# ---------- the discs ----------


def signed(s, kind, side):
    """A thick disc with its sign and a ring round it cut in."""
    wood, paint = (s.red, s.red_ink) if side == 'red' else (s.black, s.black_ink)
    thing = disc(R, 0.24, wood, edge=0.075, seed=f'{side}{kind}')
    thing = engrave(thing, ring(R - 0.07, 0.018), 0.016, paint)
    return engrave(thing, letter(KINDS[kind][side == 'black'], 0.54, 'cjk').bolder(0.011), 0.026, paint)


def painted_counter(s, kind, side):
    """Red's have a light face in a red rim, Black's are dark all over: they differ in light too."""
    body, face, paint = (s.red, s.cream, s.red) if side == 'red' else (s.black, s.black, s.cream)
    thing = disc(R, 0.2, body, edge=0.07, seed=f'{side}{kind}')
    if side == 'red':
        thing = inlay(thing, circle(R - 0.085), face, proud=0.002)
    else:
        thing = inlay(thing, ring(R - 0.075, 0.022), paint, proud=0.002)
    for part in FIGURES[kind]():
        thing = emboss(thing, part.scale(0.62), 0.018, paint, z=0.2)
    return thing


def draw(s):
    for side in ('red', 'black'):
        for kind, (red, black, picture) in KINDS.items():
            what = picture if s.id == 'pictures' else f'the sign {black if side == "black" else red}'
            s.sprite(f'{side}-{kind}', lambda: s.piece(s, kind, side), f"{side.capitalize()}'s {kind}: {what}. A disc from above, nearly as wide as a cell", px=168)
    s.picture(
        'board', lambda: board(s),
        f'The board from above: 9 × 10 points in the middles of cells, with a frame {FRAME_X} cells wide at the sides and {FRAME_Y} at top and bottom', size=SIZE, px=1200,
    )


for s in art.skins(
    boxwood=dict(
        name='Boxwood', show=['red-general', 'black-horse'],
        colors={'table': '#223230', 'ink': '#f5eddc', 'mark': '#ffe08a', 'last': '#bfe8d8', 'good': '#9bd48a', 'bad': '#ff6a4d', 'names': '#33190f'},
        piece=signed, red=boxwood(), black=boxwood(), red_ink=ink('#a81d14'), black_ink=ink('#17120f'),
        ground=cherry(), line=ink('#2a130b'), river=None, floor=None, waves=None,
    ),
    pictures=dict(
        name='Pictures', show=['red-elephant', 'black-cannon'],
        colors={'table': '#e9dfc9', 'ink': '#24303a', 'mark': '#e0861a', 'last': '#fffaea', 'good': '#3f8f6b', 'bad': '#d5301f', 'names': '#2f5a58'},
        piece=painted_counter, red=painted('#c93a2a'), black=painted('#22364f'), cream=painted('#fbf3e0'),
        ground=painted('#a5c6b4'), line=painted('#33605c'), river=painted('#74aecb'), floor=painted('#bcd6bf'), waves=painted('#e6f2f2'),
    ),
    jade=dict(
        name='Jade', show=['red-rook', 'black-general'],
        colors={'table': '#1d2226', 'ink': '#ece9df', 'mark': '#ffd36b', 'last': '#e6f2f2', 'good': '#8fd1a3', 'bad': '#ff6f55', 'names': '#24302d'},
        piece=signed, red=jade('#e4e9d3'), black=glaze('#15432f'), red_ink=ink('#ab1f17'), black_ink=ink('#f3d27c'),
        ground=clay('#8f9d96'), line=ink('#2c3835'), river=clay('#6d847f'), floor=None, waves=ink('#c3d1ca'),
    ),
):
    draw(s)


# ---------- the pictures of the game ----------

LETTERS = {'k': 'general', 'a': 'adviser', 'e': 'elephant', 'h': 'horse', 'r': 'rook', 'c': 'cannon', 'p': 'soldier'}


class Boxwood:
    """What `board` and `signed` draw with, for the photographs."""

    red = black = boxwood()
    red_ink, black_ink = ink('#a81d14'), ink('#17120f')
    ground, line, river, floor, waves = cherry(), ink('#2a130b'), None, None, None


def scene(rows):
    things = [board(Boxwood)]
    men = {}
    for row, text in enumerate(rows):
        for col, one in enumerate(text):
            if one == '.':
                continue
            if one not in men:
                men[one] = signed(Boxwood, LETTERS[one.lower()], 'red' if one.isupper() else 'black')
            x, y = spot(col, row)
            # Nothing lies quite straight.
            things.append(place(men[one], x + 0.03 * math.sin(row * 5 + col), y + 0.03 * math.cos(col * 3 + row), 0, turn=(row * 7 + col * 13) % 15 - 7))
    return things


# A cannon looks over a soldier at the palace, and the horse waits beside it.
GAME = ['..eakae.r', '.........', 'h.....h..', 'p.p.p.p.p', '.........', '..P.C....', 'P..H..P.P', '.........', '....A....', 'R.E.KAEHR']
art.cover(lambda: scene(GAME), look=(-0.15, 0.1, 0), distance=10.5, height=36, turn=-14, lens=85, fstop=4.5, focus=(0, -0.5, 0.2), table=linen('#33484a'))
art.icon(lambda: scene(['.........'] * 8 + ['....K....', '.........']), look=(0.02, -3.47, 0.1), distance=3.3, height=50, turn=-12, lens=85, fstop=9, focus=(0, -3.6, 0.2), table=linen('#33484a'))
