"""Draws the pictures of Thirty-One: blender/run games/thirty-one/art.py [parlour/* cover …] [--draft]

The cards and two of the table tops are shared (kit/art). Its own are the gavel
that knocks, the token that stands for a life, a kitchen table, and the cover."""
from cupboard import *

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards'


def heart(size=0.5):
    """A round one: it is seen as small as 14 points."""
    return svg('M50 90 C22 66 7 49 7 31 C7 17 17 8 29 8 C39 8 46 14 50 23 C54 14 61 8 71 8 C83 8 93 17 93 31 C93 49 78 66 50 90 Z', size, size)


def head(wood, band, seed=0):
    """The head of the gavel, standing on one face."""
    return join(
        lathe([(0, 0), (0.135, 0, 0.03), (0.165, 0.05, 0.02), (0.165, 0.13, 0.02), (0.135, 0.155, 0.01), (0.135, 0.405, 0.01), (0.165, 0.43, 0.02), (0.165, 0.51, 0.02), (0.135, 0.56, 0.03), (0, 0.56)], wood, seed),
        place(lathe([(0.12, 0.0), (0.153, 0.0, 0.012), (0.153, 0.09, 0.012), (0.12, 0.09)], band, seed), z=0.235),
    )


def handle(wood, seed=0):
    return lathe([(0, 0), (0.055, 0, 0.01), (0.05, 0.2), (0.062, 0.4), (0.066, 0.5), (0.05, 0.6), (0.076, 0.66, 0.02), (0.07, 0.72, 0.03), (0, 0.74)], wood, seed)


def gavel(wood, band, turn=-135.0):
    """Lying on its side with its head at the middle. `turn` is where the handle points: 0 is up the table."""
    a = math.radians(turn)
    return join(lay(head(wood, band), turn=turn + 90), lay(handle(wood, 3), -0.47 * math.sin(a), 0.47 * math.cos(a), 0.089, turn=turn))


def block(wood, band):
    """The round board that is struck."""
    return join(disc(0.4, 0.1, wood, edge=0.035, rim=0.05, seed=5), lathe([(0.375, 0.03), (0.412, 0.03, 0.01), (0.412, 0.062, 0.01), (0.375, 0.062)], band, 5))


def token(metal, field='#fbf1dc', colour='#d3283a'):
    """A badge: a heart of enamel on a pale ground, so that it can be counted on a dark table, small as it is."""
    return emboss(inlay(coin(0.45, 0.09, metal, rim=0.055), circle(0.39), enamel(field)), heart(0.6), 0.03, enamel(colour))


def sweet(colour):
    """A fat heart of glazed clay."""
    return extrude(heart(0.94), 0.2, glaze(colour), edge=0.06)


for s in art.skins(
    parlour=dict(
        name='Parlour', from_=['cards/classic', 'tops/felt-wine'], show=['knocker', 'spades-ace', 'life'],
        colors={'table': '#6f2735', 'ink': '#f8f2e4', 'mark': '#ffd76a', 'on-mark': '#33220a', 'last': '#e9b44c', 'good': '#b2e6a2', 'bad': '#ffab98', 'on-bad': '#3a0f0c', 'red': '#ffb3a0', 'black': '#f8f2e4'},
        wood=walnut(), under=cherry(), band=brass(0.15), life=lambda: token(gold()),
    ),
    midnight=dict(
        name='Midnight', from_=['cards/night', 'tops/night'], show=['knocker', 'hearts-ace', 'life'],
        colors={'table': '#13192c', 'ink': '#f8f2e4', 'mark': '#8fd3e8', 'on-mark': '#0c2430', 'last': '#d9a64a', 'good': '#a6e09a', 'bad': '#ff9f8c', 'on-bad': '#3a0f0c', 'red': '#ff9f82', 'black': '#f8f2e4'},
        wood=marble_white(), under=marble_black(), band=gold(), life=lambda: token(gold(), '#dff1f8', '#e0503f'),
    ),
    kitchen=dict(
        name='Kitchen Table', from_=['cards/four-colour'], show=['knocker', 'clubs-ace', 'life'],
        colors={'table': '#e6d2ac', 'ink': '#2b231b', 'mark': '#1b62b8', 'on-mark': '#ffffff', 'last': '#b86a12', 'good': '#1f6f3f', 'bad': '#b3261e', 'on-bad': '#ffffff', 'red': '#b3261e', 'black': '#2b231b', 'clubs': '#1a6432', 'diamonds': '#17529c'},
        wood=painted('#e0483a'), under=painted('#f3e6c8'), band=painted('#f6c445'), life=lambda: sweet('#e23a3a'),
    ),
):
    s.sprite('knocker', lambda: [place(block(s.under, s.band), -0.09, 0.09), place(gavel(s.wood, s.band), -0.14, 0.14, 0.1)], 'What you tap to knock: a gavel across its round block, seen from above', size=(1.12, 1.12), px=230)
    s.sprite('life', lambda: s.life(), 'One life. It is seen as small as 14 points', px=96)
    if s.id == 'kitchen':
        s.picture('table', lambda: plank(12, 12, maple(coat=0.1), strips=7, seed=4), 'The kitchen table: fills the screen behind the game, lit from the top left', size=(11.6, 11.6), px=1200, quality=66)


# ---------- the pictures of the game ----------


def one(name):
    """A card of the shared pack."""
    return sheet(1.26, 1.76, card(), corner=0.09, h=0.012, face=picture(CARDS / 'classic' / f'{name}.webp'))


def fan(cards, x, y, spread, reach=3.4, turn=0, z=0.0):
    """Cards as they lie when a hand puts them down: turned about a point below them."""
    out = []
    for n, name in enumerate(cards):
        a = (n - (len(cards) - 1) / 2) * spread - turn
        out.append(place(one(name), x + reach * math.sin(math.radians(a)), y + reach * (math.cos(math.radians(a)) - 1), z + n * 0.016, turn=-a, vary=0))
    return out


def stock(x, y, many, turn):
    return [place(one('back'), x + (n * 7 % 5) * 0.007, y + (n * 3 % 4) * 0.007, n * 0.02, turn=turn + (n * 5 % 3) * 0.6, vary=0) for n in range(many)]


def striker(x, y, turn=-120):
    """The gavel and its block, as large as they are beside real cards."""
    return [place(block(cherry(), brass(0.15)), x, y, scale=1.9, vary=0), place(gavel(walnut(), brass(0.15), turn), x - 0.05, y + 0.05, 0.19, scale=1.9, vary=0)]


def table():
    """Thirty-one in spades, just laid down, the gavel that ended it, and the lives still to play for."""
    tokens = [(1.5, -0.95, 0), (2.02, -1.12, 0), (1.78, -0.98, 0.055)]
    return [
        *stock(-1.55, 2.3, 22, 10),
        *fan(['spades-ace', 'spades-king', 'spades-queen'], -0.35, 0, 19, turn=4),
        *striker(1.35, 1.75),
        *[place(token(gold()), x, y, z, scale=0.62, turn=40 * n) for n, (x, y, z) in enumerate(tokens)],
    ]


art.cover(table, look=(0.05, 0.6, 0.1), distance=12.6, height=50, turn=-6, lens=78, fstop=5, focus=(-0.2, 0.2, 0.1), table=felt('#6d2635'))
# Small, only one thing can be read: three cards of one suit under the gavel.
art.icon(
    lambda: [*fan(['spades-ace', 'spades-king', 'spades-queen'], 0, 0.2, 27, reach=2.2), *striker(0.05, -0.55, -118)],
    look=(0, 0, 0), distance=6.6, height=66, turn=-4, lens=85, fstop=8, table=felt('#6d2635'),
)
