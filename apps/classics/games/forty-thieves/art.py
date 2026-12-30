"""Draws what lies round the cards of Forty Thieves: blender/run games/forty-thieves/art.py [lamplight/* cover …] [--draft]

Run art.mjs first: it draws the cards. Here are the tables, the signs of the
eight foundations, the cover with its oil jars and gold, and the icon."""
import math

from cupboard import *
from workshop import studio

art = Art(__file__, quality=84)
HERE = Path(__file__).resolve().parent
SOURCES = HERE.parents[1] / 'kit/art/cards/source'
SUITS = ['clubs', 'diamonds', 'hearts', 'spades']
RANKS = ['ace', *map(str, range(2, 11)), 'jack', 'queen', 'king']


def lattice(count, step, r):
    """Eight-pointed stars in rows, as on old rugs and tiled walls."""
    whole = None
    for row in range(count):
        for col in range(count):
            one = star(8, r, 0.765).move((col - (count - 1) / 2) * step, (row - (count - 1) / 2) * step)
            whole = one if whole is None else whole + one
    return whole


def rug():
    """Wine-red wool with stars a shade lighter. It must stay calm: a hundred cards lie on it."""
    return inlay(inlay(plank(13, 13, felt('#451620'), 1, edge=0, corner=0), lattice(9, 1.5, 0.68), felt('#592330')), lattice(9, 1.5, 0.3), felt('#451620'))


def floor():
    """Glazed tiles in the shade: stars, and the crosses between them."""
    return inlay(inlay(plank(13, 13, enamel('#acceca'), 1, edge=0, corner=0), lattice(9, 1.5, 0.71), enamel('#bfd8d4')), lattice(9, 1.5, 0.32), enamel('#acceca'))


for s in art.skins(
    lamplight=dict(
        name='Lamplight', show=['spades-ace', 'hearts-queen', 'back'], ground=rug, pack='classic', signs=lambda suit: brass(0.25),
        colors={'table': '#4b1a24', 'ink': '#f8ecd6', 'mark': '#f4a93a', 'last': '#dca04a', 'good': '#b9dc94', 'bad': '#ff9a82'},
    ),
    courtyard=dict(
        name='Courtyard', show=['clubs-queen', 'diamonds-9', 'back'], ground=floor, pack='four-colour',
        signs=lambda suit: glaze({'clubs': '#2f9a62', 'diamonds': '#3f7fdc', 'hearts': '#df4a58', 'spades': '#4a4c5c'}[suit]),
        colors={'table': '#bdd6d2', 'ink': '#173238', 'mark': '#d2461c', 'last': '#e08a3c', 'good': '#0f5f3c', 'bad': '#a3222c'},
    ),
):
    for suit in SUITS:
        for rank in RANKS:
            s.file(f'{suit}-{rank}', f'The {rank} of {suit}: rank and suit beside each other along the top edge, which is all that shows in a column', (240, 336))
        s.sprite(f'home-{suit}', lambda: extrude(svg(SOURCES / s.pack / f'{suit}.svg', 0.86, 0.86), 0.07, s.signs(suit), edge=0.03), f'The empty foundation of {suit}, shown small and half clear in the middle of the slot', px=128)
    s.file('back', 'The back of every card', (240, 336))
    s.file('slot', 'An empty place for a card', (240, 336))
    s.picture('table', s.ground, 'What lies behind everything, from above. It is cut to the shape of the screen, so keep it even and calm', size=(12, 12), px=900, quality=60, samples=48)


# ---------- the start screen ----------


def one(name):
    return sheet(1.26, 1.764, card(), corner=0.08, h=0.014, face=picture(HERE / 'art/lamplight' / f'{name}.webp', coat=0))


def column(cards, x, y, turn=0.0):
    """Cards laid down one on another, by hand."""
    a = math.radians(turn)
    return [place(one(name), x + k * 0.66 * math.sin(a), y - k * 0.66 * math.cos(a), k * 0.017, turn=turn + (k * 7 % 5 - 2) * 0.5, tilt=0.8, vary=0) for k, name in enumerate(cards)]


def jar(seed, belly=0.62, high=1.75):
    """An oil jar with a wide shoulder and its mouth open."""
    out = [(0.3, 0), (0.33, 0.05, 0.03), (0.36, 0.12), (belly * 0.86, high * 0.36, 0.3), (belly, high * 0.6, 0.3), (belly * 0.8, high * 0.82, 0.2), (0.3, high * 0.92, 0.08), (0.29, high * 0.96, 0.05), (0.4, high, 0.03)]
    return lathe([*out, (0.38, high + 0.05, 0.03), (0.25, high, 0.04), (0.23, high * 0.8), (0, high * 0.78)], terracotta('#b9683f'), seed)


def gold_coins(spots):
    piece = engrave(coin(0.24, 0.05, gold(0.7), reeded=True), star(8, 0.12, 0.6), 0.012, ink('#7a4d12'))
    return [place(piece, x, y, z, turn=turn) for x, y, z, turn in spots]


def night():
    wool = plank(26, 26, felt('#521a25'), 0.4, edge=0, corner=0)
    return [
        place(inlay(inlay(wool, lattice(15, 1.7, 0.77), felt('#6a2a36')), lattice(15, 1.7, 0.34), felt('#521a25')), 0, 3),
        *column(['spades-king', 'spades-queen', 'spades-jack', 'spades-10'], -2.05, 1.5, 3),
        *column(['hearts-9', 'hearts-8', 'hearts-7'], -0.5, 1.45, -1),
        *column(['clubs-queen', 'clubs-jack'], 1.02, 1.5, -4),
        place(jar(1), -1.5, 3.5), place(jar(2, 0.55, 1.45), -0.1, 3.75, turn=70),
        lay(jar(3, 0.6, 1.6), 2.75, 2.75, 0, turn=205),
        *gold_coins([(2.2, 0.62, 0, 10), (2.58, 0.8, 0, 60), (2.36, 0.72, 0.05, 130), (2.72, 0.36, 0, 30), (1.95, 0.15, 0, 80), (2.5, 0.02, 0, 100), (2.3, 1.15, 0, 45)]),
    ]


art.cover(night, look=(0.05, 1.2, 0.35), distance=15.8, height=38, turn=-6, lens=80, fstop=7, focus=(-0.3, 0.4, 0), dark=0.3)


def badge():
    return [
        *[place(one(name), x, y, z, turn=turn, vary=0) for name, x, y, z, turn in (('back', -0.42, 0.2, 0, 14), ('spades-ace', 0.16, -0.06, 0.03, -6))],
        *gold_coins([(-0.62, -0.72, 0.04, 10), (-0.32, -0.92, 0.02, 60), (-0.52, -0.82, 0.09, 130)]),
    ]


art.icon(badge, look=(-0.1, -0.05, 0), distance=4.7, height=66, turn=-4, lens=85, fstop=9, table=felt('#5a1f2a'))
