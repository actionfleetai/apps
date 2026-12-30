"""Draws the shogi pictures: blender/run games/shogi/art.py [kaya/* cover …] [--draft]

Wooden tiles with brushed signs on a board of kaya, and painted tiles with
pictures and dots that show how each piece moves. The signs come from
brush.woff2: the 17 that are used here, out of the font Yuji Boku (OFL,
brush-LICENSE.txt)."""
import re

from cupboard import *

art = Art(__file__, quality=84)
BRUSH = str(Path(__file__).resolve().parent / 'brush.woff2')

# A cell is a little higher than it is wide, as the pieces are.
HIGH = 1.04
FRAME = 0.3

# How wide each is: the higher its rank, the larger. What it is called, and its signs before and after it promotes.
MEN = {
    'pawn': (0.74, '歩'), 'lance': (0.76, '香'), 'knight': (0.79, '桂'), 'silver': (0.82, '銀'), 'gold': (0.82, '金'), 'bishop': (0.85, '角'), 'rook': (0.85, '飛'), 'king': (0.88, '玉'),
    'pawn-up': (0.74, 'と'), 'lance-up': (0.76, '杏'), 'knight-up': (0.79, '圭'), 'silver-up': (0.82, '全'), 'bishop-up': (0.85, '馬'), 'rook-up': (0.85, '龍'),
}


def wedge(wide, material, face, seed):
    """Five sides, thick at the foot and thin at the point. `face` puts something on its top."""
    high = wide * 1.1
    half = wide / 2
    outline = [(-half, 0), (half, 0), (half * 0.79, high * 0.8), (0, high), (-half * 0.79, high * 0.8)]
    thing = slab([(x, y - high / 2) for x, y in outline], 0.27, material, edge=0.022, foot=0.01, seed=seed, grain='y', spin=20)
    thing = face(thing, wide, high)
    for vertex in thing.data.vertices:
        vertex.co.z *= 1 - 0.42 * (vertex.co.y / high + 0.5)
    return thing


# ---------- brushed signs ----------


def signed(s, side, kind, seed):
    wide, sign = MEN[kind]
    # The weaker side's king has one dot more.
    sign = '王' if kind == 'king' and side == 'white' else sign

    def face(thing, wide, high):
        size = wide * (0.56 if sign == 'と' else 0.66)
        return inlay(thing, letter(sign, 1, BRUSH).fit(size, size * 1.08).bolder(0.006).move(0, -high * 0.045), s.red if kind.endswith('-up') else s.black)

    return wedge(wide, s.tile, face, seed)


# ---------- pictures and dots ----------

HORSE = 'M-.3 -.46 L.36 -.46 C.4 -.1 .36 .24 .1 .42 L.04 .54 L-.06 .43 C-.2 .38 -.28 .26 -.32 .14 L-.46 -.06 C-.48 -.18 -.38 -.24 -.28 -.19 C-.18 -.14 -.12 -.12 -.02 -.12 C-.04 -.26 -.24 -.3 -.3 -.46 Z'
CROWN = 'M-.44 -.4 L.44 -.4 L.5 .26 L.24 -.02 L0 .44 L-.24 -.02 L-.5 .26 Z'
TOWER = 'M-.4 -.46 L.4 -.46 L.4 -.3 L.28 -.22 L.28 .12 L.42 .2 L.42 .46 L.2 .46 L.2 .32 L.1 .32 L.1 .46 L-.1 .46 L-.1 .32 L-.2 .32 L-.2 .46 L-.42 .46 L-.42 .2 L-.28 .12 L-.28 -.22 L-.4 -.3 Z'
PAWN = 'M-.36 -.46 L.36 -.46 L.36 -.32 C.2 -.26 .14 -.12 .12 .04 L.22 .04 L.22 .12 L.13 .13 C.3 .24 .24 .5 0 .5 C-.24 .5 -.3 .24 -.13 .13 L-.22 .12 L-.22 .04 L-.12 .04 C-.14 -.12 -.2 -.26 -.36 -.32 Z'
SPEAR = 'M0 .56 L.26 .06 L.09 .02 L.09 -.52 L-.09 -.52 L-.09 .02 L-.26 .06 Z'
MITRE = 'M-.36 -.48 L.36 -.48 L.36 -.34 L.2 -.28 C.36 -.1 .34 .1 .14 .3 L-.02 .06 L-.1 .12 L.05 .38 L0 .52 C-.2 .36 -.4 .02 -.2 -.28 L-.36 -.34 Z'
MOON = 'M.16 .46 C-.24 .5 -.46 .24 -.44 -.04 C-.42 -.32 -.16 -.5 .12 -.46 C.26 -.44 .38 -.36 .44 -.24 C.2 -.3 -.02 -.16 -.04 .08 C-.05 .24 .02 .38 .16 .46 Z'


def flat(path, size):
    """Drawn with y up."""
    return Symbol(trace(path)).scale(size)


def sun(size):
    rays = Strokes([])
    for k in range(8):
        a = math.pi * k / 4
        rays += line([(0.36 * math.cos(a) * size, 0.36 * math.sin(a) * size), (0.47 * math.cos(a) * size, 0.47 * math.sin(a) * size)], 0.13 * size)
    return Strokes(circle(0.26 * size, 40).loops) + rays


PICTURES = {'pawn': lambda n: flat(PAWN, n), 'lance': lambda n: flat(SPEAR, n), 'knight': lambda n: flat(HORSE, n), 'silver': lambda n: flat(MOON, n * 0.9), 'gold': lambda n: sun(n * 1.05), 'bishop': lambda n: flat(MITRE, n), 'rook': lambda n: flat(TOWER, n), 'king': lambda n: flat(CROWN, n)}
# Those with room round them are larger.
LARGE = {'pawn': 0.47, 'bishop': 0.45, 'lance': 0.42, 'gold': 0.35}
SQUARE, SLANT = [(0, 1), (1, 0), (0, -1), (-1, 0)], [(1, 1), (1, -1), (-1, -1), (-1, 1)]
GOLD = [*SQUARE, (1, 1), (-1, 1)]
# One step, and as far as it is free.
STEPS = {'pawn': [(0, 1)], 'silver': [(0, 1), *SLANT], 'gold': GOLD, 'king': SQUARE + SLANT, 'bishop-up': SQUARE, 'rook-up': SLANT, **{f'{kind}-up': GOLD for kind in ('pawn', 'lance', 'knight', 'silver')}}
SLIDES = {'lance': [(0, 1)], 'bishop': SLANT, 'rook': SQUARE, 'bishop-up': SLANT, 'rook-up': SQUARE}


def dots(kind, high):
    """Where it may go, round the picture: a dot is one step, an arrow all the way."""
    middle = -0.045 * high
    where = lambda x, y: (x * (0.265 if y > 0 else 0.3), middle + y * (0.33 if x == 0 and y > 0 else 0.27))
    marks = Strokes([])
    for x, y in STEPS.get(kind, []):
        marks += Strokes(circle(0.052, 28).move(*where(x, y)).loops)
    for x, y in SLIDES.get(kind, []):
        arrow = outline([(0, 0.082), (0.08, -0.05), (-0.08, -0.05)]).turn(-math.degrees(math.atan2(x, y)))
        marks += Strokes(arrow.move(*where(x, y)).loops)
    if kind == 'knight':
        # Two ahead and one to the side, over whatever is there.
        for side in (-1, 1):
            marks += Strokes(circle(0.052, 28).move(0.125 * side, 0.335).loops)
            marks += line([(0.0, 0.205), (0.0, 0.215)], 0.03) + line([(0.045 * side, 0.245), (0.08 * side, 0.285)], 0.026)
    return marks


def pictured(s, side, kind, seed):
    paint, sign, risen = s[side]
    plain = kind.removesuffix('-up')
    up = kind != plain

    def face(thing, wide, high):
        colour = risen if up else sign
        thing = inlay(thing, PICTURES[plain](0.31 if kind == 'lance-up' else 0.4 if up else LARGE.get(plain, 0.42)).move(0, -0.045 * high - (0.06 if kind == 'knight' else 0)), colour)
        thing = inlay(thing, dots(kind, high), colour, z=0.2702)
        # A promoted one has a stripe at its foot, so that it is not told by its colour alone.
        return inlay(thing, rect(wide * 0.66, 0.035, 0.017).move(0, -high / 2 + 0.055), colour, z=0.2702) if up else thing

    return wedge(0.88, paint, face, seed)


# ---------- the skins ----------


def lined(s, size):
    """The board: lines, and four dots, by which to find one's place."""
    # The corner must be rounder than the rim, or its outline would cross itself.
    whole = plank(size + 2 * FRAME, size * HIGH + 2 * FRAME, s.board, 0.6, edge=0.045, corner=0.1, seed=f'board{size}', grain='y', spin=8)
    half, rim = size / 2, 0.042
    columns, rows, points = Strokes([]), Strokes([]), Strokes([])
    for k in range(size + 1):
        along, width = k - half, rim if k in (0, size) else 0.026
        columns += line([(along, -half * HIGH), (along, half * HIGH)], width, round=False)
        rows += line([(-half - rim / 2, along * HIGH), (half + rim / 2, along * HIGH)], width, round=False)
    for x in (-1.5, 1.5):
        for y in (-1.5, 1.5):
            points += Strokes(circle(0.075, 32).move(x, y * HIGH).loops)
    # One above the other: two that cross at the same height would show specks.
    for layer in (columns, rows, points):
        whole = inlay(whole, layer, s.line)
    return whole


def stand(s, wide, high, seed):
    """Where taken pieces lie: a small table with a rim."""
    return tray(wide - 0.12, high - 0.12, s.stand, 0.07, 0.06, corner=0.06, seed=seed)


ABOUT = {
    'kaya': lambda kind: f'its sign is {MEN[kind][1]}' + (', in red' if kind.endswith('-up') else ''),
    'pictures': lambda kind: 'a picture, with a dot for each step it may take and an arrow where it may go on',
}


def draw(s):
    for side in ('black', 'white'):
        for kind in MEN:
            called = f'promoted {kind[:-3]}' if kind.endswith('-up') else kind
            s.sprite(
                f'{side}-{kind}', lambda: place(s.man(s, side, kind, f'{side}{kind}'), turn=180 if side == 'white' else 0),
                f"{side.capitalize()}'s {called}: {ABOUT[s.id](kind)}. " + ('It points up' if side == 'black' else 'It points down, for black sees it upside down'), size=(1, HIGH), px=144,
            )
    for size, name in ((9, 'board'), (5, 'board-5')):
        across, down = size + 2 * FRAME, size * HIGH + 2 * FRAME
        s.picture(name, lambda: lined(s, size), f'The {size} × {size} board. A cell is {HIGH} times as high as it is wide, and the edge {FRAME} of a cell', size=(across, down), px=1080 if size == 9 else 760, quality=78)
    for name, wide, high, about in (('tray', 9.6, 1.14, 'below or above the board'), ('tray-5', 5.6, 1.14, 'below or above the small board'), ('tray-side', 2.3, 4.5, 'beside the board')):
        s.picture(name, lambda: stand(s, wide, high, name), f'Where taken pieces lie, {about}', size=(wide, high), px=720 if wide > 5 else 420)


for s in art.skins(
    kaya=dict(
        name='Kaya', show=['black-king', 'white-rook-up'],
        colors={'table': '#26303f', 'ink': '#f5ecda', 'mark': '#3fa7b8', 'last': '#fff0b8', 'good': '#8fd19a', 'bad': '#d8432f', 'names': '#3a2413', 'stand': '#f1dfc2'},
        man=signed, tile=boxwood(), black=ink('#17100c'), red=ink('#b3241a'), board=stained('#cb9450'), line=ink('#2a1a0e'), stand=walnut(),
    ),
    pictures=dict(
        name='Pictures', show=['black-knight', 'white-gold'],
        colors={'table': '#ead9be', 'ink': '#2c2a33', 'mark': '#d97a1c', 'last': '#ffd36b', 'good': '#3f8a5c', 'bad': '#c93a2b', 'names': '#1d3937', 'stand': '#f6f3e6'},
        man=pictured, black=(painted('#2f4470'), ink('#fff4dc'), ink('#ffb25c')), white=(painted('#fbf2de'), ink('#33405c'), ink('#c8401f')),
        board=painted('#79a69b'), line=ink('#eef1e4'), stand=painted('#446c67'),
    ),
):
    draw(s)


# ---------- the pictures of the game ----------

LETTERS = dict(zip('plnsgbrk', ['pawn', 'lance', 'knight', 'silver', 'gold', 'bishop', 'rook', 'king']))


def scene(rows):
    """The wooden board with a position on it, in the usual notation."""
    class wood:
        tile, black, red, board, line = boxwood(), ink('#17100c'), ink('#b3241a'), stained('#cb9450'), ink('#2a1a0e')

    things = [lined(wood, 9)]
    for row, text in enumerate(rows.split('/')):
        col = 0
        for up, one in re.findall(r'(\+?)([a-zA-Z0-9])', text):
            if one.isdigit():
                col += int(one)
                continue
            side = 'black' if one.isupper() else 'white'
            x, y = at(col, row, 9, 9)
            # Nothing lies quite straight.
            things.append(place(signed(wood, side, LETTERS[one.lower()] + ('-up' if up else ''), f'{one}{col}{row}'), x, y * HIGH, 0, turn=(180 if side == 'white' else 0) + (row * 7 + col * 13) % 9 - 4))
            col += 1
    return things


art.cover(
    lambda: scene('lns1g2nl/4k1gb1/p1pppps1p/1p5p1/4P1+R2/2P1S1P2/PP1P1P1PP/1BG2S3/LN2KG1NL'),
    look=(1.5, 0.35, 0), distance=10.5, height=34, turn=-20, lens=85, fstop=9, focus=(2, 0, 0.2), table=felt('#26303f'),
)
art.icon(lambda: scene('9/9/9/9/4K4/9/9/9/9'), look=(0, -0.05, 0.1), distance=3.1, height=50, turn=-16, lens=85, fstop=11, table=felt('#26303f'))
