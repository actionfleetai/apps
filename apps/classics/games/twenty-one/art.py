"""Draws the pictures of Twenty-One: blender/run games/twenty-one/art.py [study/* cover …] [--draft]

The cards are shared (kit/art/cards). Its own are the table tops and the three
counters that stand for points. Each counter has a shape of its own, so that
nobody needs its colour or its number to know it."""
import math

from cupboard import *

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards'
COUNTERS = {4: 'round', 10: 'square', 20: 'six-sided'}


def shape(value, r=0.42):
    if value == 4:
        return circle(r * 0.95)
    if value == 10:
        return rect(r * 1.82, r * 1.82, r * 0.42)
    # Six sides with the corners taken off.
    return outline([(r * 1.1 * math.cos(a), r * 1.1 * math.sin(a)) for k in range(6) for a in (math.radians(60 * k - 4), math.radians(60 * k + 4))])


def number(text, size, r):
    return letter(text, size).fit(r * (1.02 if len(text) == 1 else 1.3), r * 0.98).centre()


def turned(value, body, line, seed=0, r=0.42, text=None):
    """A wooden counter: a thin line and the number let into it, in another wood."""
    whole = extrude(shape(value, r), 0.16, body, edge=0.035, seed=seed)
    return inlay(whole, number(text or str(value), 0.5, r), line)


def fired(value, body, line, seed=0, r=0.42, text=None):
    """A thick glazed tile, with the number raised on it."""
    return join(extrude(shape(value, r), 0.17, body, edge=0.06, seed=seed), extrude(number(text or str(value), 0.5, r), 0.03, line, edge=0.01, z=0.158, seed=seed))


def mounted(value, body, line, seed=0, r=0.42, text=None):
    """Enamel in a brass mount."""
    return join(
        extrude(shape(value, r), 0.12, brass(0.2), edge=0.025, seed=seed),
        extrude(shape(value, r * 0.84), 0.03, body, edge=0.012, z=0.105, seed=seed),
        extrude(number(text or str(value), 0.5, r), 0.02, line, edge=0.006, z=0.13, seed=seed),
    )


for s in art.skins(
    study=dict(
        name='Study', from_=['cards/classic'], show=['counter-20', 'spades-ace'],
        colors={'table': '#3a2418', 'ink': '#f8eedd', 'mark': '#ffd27a', 'last': '#e9b44c', 'good': '#bfe39a', 'bad': '#ffa48c', 'paper': '#fbf6ea', 'clubs': '#1f1d20', 'diamonds': '#b8282b', 'hearts': '#b8282b', 'spades': '#1f1d20'},
        make=turned, top=lambda: plank(12, 12, walnut(0.1), 1, edge=0, corner=0, strips=5, seed=3),
        looks={4: (boxwood(), ebony()), 10: (stained('#2f6f86'), boxwood()), 20: (stained('#a63a2e'), boxwood())},
    ),
    terrace=dict(
        name='Terrace', from_=['cards/four-colour'], show=['counter-20', 'hearts-king'],
        colors={'table': '#cfe0dc', 'ink': '#1f3338', 'mark': '#1f5fc4', 'last': '#d99a2b', 'good': '#14663a', 'bad': '#ab2320', 'paper': '#ffffff', 'clubs': '#137a3c', 'diamonds': '#1a5fc6', 'hearts': '#c91f35', 'spades': '#25242c'},
        make=fired, top=lambda: plank(12, 12, stained('#cbdfda'), 1, edge=0, corner=0, strips=6, seed=2),
        looks={4: (glaze('#f3b52f'), glaze('#4a3010')), 10: (glaze('#ee6a4d'), glaze('#fff6e8')), 20: (glaze('#1f7f86'), glaze('#fff6e8'))},
    ),
    night=dict(
        name='Night', from_=['cards/night'], show=['counter-20', 'spades-queen'],
        colors={'table': '#35263d', 'ink': '#fbeedb', 'mark': '#f5cb70', 'last': '#d9a64a', 'good': '#c4e3a4', 'bad': '#ffa68f', 'paper': '#1b2750', 'clubs': '#f7ecd4', 'diamonds': '#ff9a80', 'hearts': '#ff9a80', 'spades': '#f7ecd4'},
        make=mounted, top=lambda: plank(12, 12, stained('#46324f'), 1, edge=0, corner=0, strips=5, seed=4),
        looks={4: (enamel('#f7ecd4'), enamel('#1b2750')), 10: (enamel('#2f7f86'), enamel('#f7ecd4')), 20: (enamel('#1b2750'), enamel('#f5cb70'))},
    ),
):
    for n, (value, kind) in enumerate(COUNTERS.items()):
        s.sprite(f'counter-{value}', lambda: s.make(value, *s.looks[value], seed=n), f'A counter worth {value} points, {kind}, seen from above', px=176)
    s.picture('table', s.top, 'The table top that everything lies on. It fills the screen, and is cut to its shape', size=(8, 8), px=1100, quality=62)


# ---------- the pictures of the game ----------


def one(name, x, y, turn=0, z=0.0):
    """A card of the shared pack."""
    return place(sheet(1.26, 1.76, card(), corner=0.09, h=0.012, face=picture(CARDS / 'classic' / f'{name}.webp')), x, y, z, turn=turn, vary=0)


def counter(value, x, y, turn=0, z=0.0):
    looks = {4: (boxwood(), ebony()), 10: (stained('#2f6f86'), boxwood()), 20: (stained('#a63a2e'), boxwood())}
    return place(turned(value, *looks[value], seed=value), x, y, z, turn=turn, vary=x + y)


def table():
    """An ace and a king: twenty-one. Behind them the dealer's hand, half of it still face down."""
    return [
        one('spades-ace', -0.5, 0.0, 9), one('hearts-king', 0.42, -0.06, -7, 0.016),
        one('back', -0.95, 2.5, -4), one('diamonds-6', 0.5, 2.62, 5),
        *(place(one('back', 0, 0), 2.75 + (n * 7 % 5) * 0.008, 2.35 + (n * 3 % 4) * 0.008, n * 0.02, turn=-14 + (n * 5 % 3) * 0.6, vary=0) for n in range(24)),
        counter(20, 1.95, 0.42, 12), counter(20, 2.0, 0.38, 31, 0.165), counter(10, 2.48, -0.5, -16), counter(4, 1.62, -0.62, 8),
    ]


art.cover(table, look=(0.66, 0.78, 0.1), distance=11.7, height=48, turn=-8, lens=80, fstop=5, focus=(0.2, 0.1, 0.1), table=walnut(0.12))
# Small, only one thing can be read: 21, on a counter as big as a card.
art.icon(
    lambda: [one('spades-ace', -0.42, 0.5, 13), one('hearts-king', 0.42, 0.46, -12, 0.016), place(turned(20, stained('#a63a2e'), boxwood(), text='21'), 0, -0.42, 0.05, scale=1.75, vary=0)],
    look=(0, 0.05, 0), distance=6.2, height=66, turn=-4, lens=85, fstop=8, table=walnut(0.12),
)
