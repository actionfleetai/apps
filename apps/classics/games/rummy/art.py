"""Draws the pictures of Rummy: blender/run games/rummy/art.py [porch/table cover …] [--draft]

The cards are shared (kit/art/cards), and so are two of the tables (kit/art/tops).
Its own are the painted boards of Porch, the cover and the icon."""
import math

from cupboard import *

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards/classic'
LIGHT = {'mark': '#ffd76a', 'on-mark': '#2a2310', 'last': '#e9b44c'}


def boards(paint):
    """A garden table: boards side by side, with a little air between them."""
    return [place(sheet(14, 14, ink(shade(paint, -0.12)), corner=0), z=-0.045, vary=0)] + [place(rounded_box(1.97, 14, 0.2, 0.03, stained(paint), seed=n, grain='y'), (n - 3) * 2.0, z=-0.2, vary=0) for n in range(7)]


for s in art.skins(
    den=dict(
        name='Den', from_=['cards/classic', 'tops/felt-green'], show=['spades-queen', 'hearts-7'],
        colors={'table': '#256045', 'ink': '#f8f2e4', **LIGHT, 'good': '#b5e59a', 'bad': '#ffa08f', 'pick': '#2467a8'},
    ),
    lamplight=dict(
        name='Lamplight', from_=['cards/night', 'tops/felt-wine'], show=['spades-queen', 'hearts-7'],
        colors={'table': '#6f2735', 'ink': '#f8f2e4', **LIGHT, 'good': '#a6e09a', 'bad': '#ffa08f', 'pick': '#f8f2e4'},
    ),
    porch=dict(
        name='Porch', from_=['cards/four-colour'], show=['spades-queen', 'clubs-7'],
        colors={'table': '#cbd8cf', 'ink': '#2b2620', 'mark': '#1a63b8', 'on-mark': '#ffffff', 'last': '#c46a12', 'good': '#1c6b3e', 'bad': '#b3261e', 'pick': '#1a63b8'},
        paint='#cbd8cf',
    ),
):
    if s.id == 'porch':
        s.picture('table', lambda: boards(s.paint), 'Painted garden boards that run away from you: fills the screen behind the game, lit from the top left', size=(10, 10), px=1200, quality=60)


# ---------- the pictures of the game ----------


def one(name):
    return sheet(1.26, 1.76, card(), corner=0.09, h=0.012, face=picture(CARDS / f'{name}.webp'))


def meld(names, x, y, turn, step=0.46):
    """Cards laid down side by side, each over the last, as a hand leaves them: not quite straight."""
    a = math.radians(turn)
    return [place(one(name), x + n * step * math.cos(a), y + n * step * math.sin(a), n * 0.016, turn=turn + (n * 5 % 3 - 1) * 1.3, vary=0) for n, name in enumerate(names)]


def stock(x, y, many, turn):
    return [place(one('back'), x + (n * 7 % 5) * 0.007, y + (n * 3 % 4) * 0.007, n * 0.02, turn=turn + (n * 5 % 3) * 0.6, vary=0) for n in range(many)]


def table():
    """A run and a set on the table, and behind them the stock and a queen just thrown away."""
    return [
        *meld(['hearts-7', 'hearts-8', 'hearts-9', 'hearts-10', 'hearts-jack'], -1.75, -0.35, -7),
        *meld(['clubs-queen', 'diamonds-queen', 'spades-queen'], 0.95, 1.55, 9),
        *stock(-1.95, 2.25, 24, 8),
        place(one('clubs-4'), -0.45, 2.42, 0, turn=-14, vary=0),
    ]


art.cover(table, look=(-0.12, 0.72, 0.1), distance=12.2, power=1.15, height=50, turn=8, lens=78, fstop=5.6, focus=(-0.2, -0.4, 0.1), table=walnut())
# Small, three cards in a row can still be read.
art.icon(lambda: meld(['hearts-7', 'hearts-8', 'hearts-9'], -0.5, 0, 0, step=0.52), look=(0.07, 0, 0), distance=6.6, height=72, turn=-6, lens=85, fstop=9, table=walnut())
