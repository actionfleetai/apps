"""Draws the tables, the cover and the icon of Spider Solitaire, and writes
skin.json: blender/run games/spider-solitaire/art.py [cover silk/table …] [--draft]

The cards are drawn by art.mjs. Run that first: the cover shows them."""
from cupboard import *

art = Art(__file__)
SUITS = ['clubs', 'diamonds', 'hearts', 'spades']
RANKS = ['ace', *map(str, range(2, 11)), 'jack', 'queen', 'king']
ACROSS = 12


def cloth():
    return plank(ACROSS + 1, ACROSS + 1, felt('#2f404d'), 0.2, edge=0, corner=0, seed=4)


def boards():
    return plank(ACROSS + 1, ACROSS + 1, maple(), 0.2, edge=0.012, corner=0, strips=6, seed=6, grain='y')


for s in art.skins(
    dew=dict(
        name='Dew', show=['spades-ace', 'hearts-queen', 'back'],
        colors={'table': '#2f404d', 'ink': '#f4efe2', 'mark': '#ffd27a', 'lit': '#e07a10', 'last': '#d9a24a', 'good': '#a8dfa0', 'bad': '#f59a86'},
        top=cloth, quality=55,
    ),
    silk=dict(
        name='Silk', show=['spades-ace', 'hearts-queen', 'diamonds-10', 'back'],
        colors={'table': '#dcc39a', 'ink': '#2b2a33', 'mark': '#0c5fd0', 'lit': '#fff2a8', 'last': '#8a5a12', 'good': '#1f6a45', 'bad': '#a3263a'},
        top=boards, quality=50,
    ),
):
    for suit in SUITS:
        for rank in RANKS:
            s.file(f'{suit}-{rank}', f'The {rank} of {suit}: rank and suit large at its upper edge, which is all that shows in a column', (240, 336))
    s.file('back', 'The back of every card', (240, 336))
    s.file('slot', 'An empty place for a card: a faint groove', (240, 336))
    s.file('home', 'The sign on the empty places for whole runs', (240, 336))
    s.picture('table', s.top, 'The table from above, behind everything. A phone shows its middle from top to bottom, a wide screen from side to side', size=(ACROSS, ACROSS), px=1000, quality=s.quality)


# ---------- the pictures of the game ----------


def one(name):
    """A card as wide as a cell."""
    return sheet(1, 1.4, card(), corner=0.065, h=0.01, face=picture(art.home / 'dew' / f'{name}.webp'))


def column(x, y, closed, *names, show=0.5):
    """Cards on one another, those face down closer together. None lies quite straight."""
    out = []
    for n, name in enumerate(['back'] * closed + list(names)):
        skew = (n * 7 + round(x * 10)) % 5 - 2
        out.append(place(one(name), x + skew * 0.006, y, n * 0.0125, turn=skew * 0.5, tilt=0.6, vary=0))
        y -= 0.15 if n < closed else show
    return out


def spider(x, y, z, turn, size):
    """A small brass pin in the shape of a spider."""
    legs = Strokes([])
    for side in (-1, 1):
        for a, b, c in (((0.12, 0.16), (0.34, 0.52), (0.26, 0.86)), ((0.15, 0.09), (0.5, 0.3), (0.72, 0.52)), ((0.15, 0.0), (0.5, -0.12), (0.76, -0.36)), ((0.12, -0.07), (0.34, -0.42), (0.3, -0.84))):
            legs += line([(side * px, py) for px, py in (a, b, c)], 0.085)
    pin = join(
        place(extrude(legs, 0.07, gold(0.1), edge=0.025), 0, 0, 0.05),
        place(pebble_shape(0.4, 0.42, 0.3, gold(0.1)), 0, 0.12, 0.02),
        place(pebble_shape(0.56, 0.72, 0.44, enamel('#8e2436')), 0, -0.4, 0.02),
    )
    return place(pin, x, y, z, turn=turn, scale=size, vary=0)


def table():
    """A run of spades that lacks three cards, and the last of them close by."""
    step = 1.18
    return [
        *column(-2 * step, 1.0, 4, 'hearts-7', 'spades-6'),
        *column(-step, 1.0, 3, 'clubs-9', 'hearts-8'),
        *column(0, 1.0, 0, 'spades-king', 'spades-queen', 'spades-jack', 'spades-10', 'spades-9', 'spades-8'),
        *column(step, 1.0, 5, 'hearts-queen', 'hearts-jack'),
        *column(2 * step, 1.0, 4, 'diamonds-4'),
        *column(3 * step, 1.0, 5, 'clubs-king'),
        *column(-3 * step, 1.0, 5, 'hearts-3'),
        spider(-1.0 * step, -0.95, 0, 32, 0.6),
    ]


CLOTH = felt('#2f404d')
art.cover(table, look=(0.05, -0.55, 0), distance=10.8, height=46, turn=-15, lens=80, fstop=5, focus=(0, -1.3, 0.08), table=CLOTH)
# Small, only the corners can be read: the end of a run.
art.icon(
    lambda: [*column(0, 0.62, 0, 'spades-3', 'spades-2', 'spades-ace', show=0.5), spider(0.5, -0.72, 0.05, -24, 0.46)],
    look=(0.02, 0.02, 0), distance=4.7, height=70, turn=-13, lens=85, fstop=9, table=CLOTH,
)
