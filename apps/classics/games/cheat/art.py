"""Draws the pictures of Cheat: blender/run games/cheat/art.py [parlour/* cover …] [--draft]

The cards are shared (kit/art/cards). Its own are the bell that is struck to
doubt, the two counters that say how it was, a mask for a lie and a tick for the
truth, the table tops and the cover."""
import math

from cupboard import *

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards'
MASK = ('M2 12 C16 20 32 6 50 15 C68 6 84 20 98 12 C101 38 91 57 73 57 C61 57 57 45 50 45 C43 45 39 57 27 57 C9 57 -1 38 2 12 Z '
        'M17 30 C24 21 37 24 42 35 C35 42 22 41 17 30 Z M83 30 C76 21 63 24 58 35 C65 42 78 41 83 30 Z')


def mask(size=0.6):
    return svg(MASK, size, size)


def tick(size=1.0):
    return outline([(-0.27 * size, 0.0), (-0.17 * size, 0.1 * size), (-0.06 * size, -0.02 * size), (0.18 * size, 0.23 * size), (0.28 * size, 0.13 * size), (-0.06 * size, -0.21 * size)])


def counter(mark, ground, rim, colour, seed=0):
    """An enamel ground in a metal rim, with the mark raised on it."""
    face = disc(0.385, 0.1, ground, edge=0.01, seed=seed)
    ring_ = lathe([(0.37, 0.0), (0.46, 0.0, 0.03), (0.46, 0.13, 0.035), (0.39, 0.13, 0.02), (0.375, 0.09)], rim, seed)
    return join(face, ring_, extrude(mark, 0.05, colour, edge=0.014, z=0.085, seed=seed))


def bell(metal, foot, knob, seed=0):
    """A bell for a counter: a foot, a dome that does not touch it, and the button on top."""
    return join(
        lathe([(0, 0), (0.44, 0, 0.03), (0.44, 0.07, 0.03), (0.36, 0.11, 0.02), (0, 0.11)], foot, seed),
        lathe([(0, 0.1), (0.1, 0.1), (0.1, 0.2), (0, 0.2)], foot, seed),
        lathe([(0.36, 0.15), (0.41, 0.14, 0.015), (0.405, 0.18, 0.015), (0.375, 0.21, 0.03), (0.35, 0.31, 0.08), (0.27, 0.42, 0.1), (0.14, 0.48, 0.08), (0, 0.49)], metal, seed),
        lathe([(0, 0.48), (0.05, 0.48), (0.045, 0.55), (0.085, 0.565, 0.015), (0.085, 0.6, 0.02), (0.05, 0.625, 0.02), (0, 0.63)], knob, seed),
    )


for s in art.skins(
    parlour=dict(
        name='Parlour', from_=['cards/classic'], show=['bell', 'hearts-queen'],
        colors={'table': '#3a2317', 'ink': '#f8efdc', 'mark': '#f3c969', 'on-mark': '#2b1a08', 'last': '#e2a94b', 'good': '#b4dc97', 'bad': '#f58a70', 'on-bad': '#2b0f0a'},
        bell=(brass(0.25), walnut(), brass(0.1)), lie=(enamel('#a8322c'), brass(0.2), enamel('#fbf3e2')), true=(enamel('#2f6b4c'), brass(0.2), enamel('#fbf3e2')),
        top=lambda: plank(9, 9, stained('#4a2c1c', 0.1), 0.3, corner=0, strips=5, grain='y'),
    ),
    carnival=dict(
        name='Carnival', from_=['cards/night'], show=['lie', 'spades-king'],
        colors={'table': '#0f4a4c', 'ink': '#fbf1da', 'mark': '#f7c95f', 'on-mark': '#23190a', 'last': '#e9a94c', 'good': '#b9e0a0', 'bad': '#ff9b80', 'on-bad': '#2b0f0a'},
        bell=(gold(0.05), lacquer('#1a2148'), enamel('#f0694c')), lie=(enamel('#b0305f'), gold(0.08), enamel('#fdf3df')), true=(enamel('#f6ecd4'), gold(0.08), enamel('#1b2550')),
        top=lambda: sheet(9, 9, felt('#0f4a4c'), corner=0),
    ),
    kitchen=dict(
        name='Kitchen', from_=['cards/four-colour'], show=['true', 'diamonds-jack'],
        colors={'table': '#c3dcdc', 'ink': '#20302f', 'mark': '#c93a2b', 'on-mark': '#ffffff', 'last': '#d99a2b', 'good': '#1d6b40', 'bad': '#b52a24', 'on-bad': '#ffffff'},
        bell=(painted('#e4483c'), painted('#f7f2e6'), painted('#f5bf3a')), lie=(painted('#7a4fb0'), painted('#7a4fb0'), painted('#ffffff')), true=(painted('#2c9a5b'), painted('#2c9a5b'), painted('#ffffff')),
        top=lambda: plank(9, 9, painted('#c3dcdc', 0.1), 0.3, corner=0, strips=5, grain='y'),
    ),
):
    s.sprite('bell', lambda: bell(*s['bell']), 'The bell on the button that doubts a play, seen from the front', size=(1, 0.95), px=176, camera='stand')
    s.sprite('lie', lambda: counter(mask(), *s['lie']), 'A counter with a mask: a card that is not what was said, and a bluff', px=160)
    s.sprite('true', lambda: counter(tick(), *s['true'], seed=1), 'A counter with a tick: what was said is true', px=160)
    s.picture('table', s.top, 'The table top, behind everything. Words are read on it, so keep it calm and as dark, or as light, as it is', px=1000, quality=62)


# ---------- the pictures of the game ----------


def one(name):
    """A card of a shared pack."""
    return sheet(1.26, 1.76, card(), corner=0.09, h=0.012, face=picture(CARDS / 'classic' / f'{name}.webp'))


def heap(x, y, many):
    """Cards face down, thrown on each other."""
    return [place(one('back'), x + ((n * 37) % 23 - 11) * 0.03, y + ((n * 29) % 17 - 8) * 0.03, n * 0.017, turn=(n * 53) % 71 - 35, vary=0) for n in range(many)]


def table():
    """Two queens, said to be three: the third is a four. Behind them the pile, and the bell that was struck."""
    high = 0.25
    return [
        *heap(-0.55, 0.95, 15),
        place(one('hearts-queen'), -1.2, -0.72, high, turn=13, vary=0), place(one('spades-queen'), 0.02, -0.55, high + 0.02, turn=1, vary=0), place(one('diamonds-4'), 1.28, -0.75, high + 0.04, turn=-12, vary=0),
        place(bell(brass(0.2), ebony(), brass(0.1)), 1.62, 1.5, 0, scale=1.65, vary=0),
        place(counter(mask(), enamel('#a8322c'), brass(0.2), enamel('#fbf3e2')), 1.4, -0.95, high + 0.06, turn=-12, scale=0.95, vary=0),
    ]


art.cover(table, look=(0.1, 0.24, 0.1), distance=11.6, height=48, turn=-5, lens=78, fstop=6, focus=(0.4, -0.6, 0.2))
art.icon(
    lambda: [place(one('back'), -0.42, 0.28, 0, turn=16, vary=0), place(one('spades-queen'), 0.4, 0.26, 0.02, turn=-12, vary=0), place(counter(mask(), enamel('#a8322c'), brass(0.2), enamel('#fbf3e2')), 0, -0.42, 0.05, scale=1.75, vary=0)],
    look=(0, -0.02, 0), distance=6.2, height=66, turn=-4, lens=85, fstop=9,
)
