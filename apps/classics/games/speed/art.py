"""Draws the pictures of Speed: blender/run games/speed/art.py [harbour/* cover …] [--draft]

The cards are shared (kit/art/cards). Its own are the table top, the tray under
each middle pile, the bell that says you are ready, and the cover."""
import math

from cupboard import *

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards'
# A card is 1 wide and 1.4 high.
WIDE, HIGH = 1.0, 1.4


def bell(dome, base, button):
    """A counter bell: a low turned foot, a dome with a lip, and the button on top."""
    foot = lathe([(0.0, 0.0), (0.44, 0.0, 0.03), (0.44, 0.07, 0.03), (0.39, 0.1, 0.02), (0.0, 0.1)], base)
    cap = lathe([(0.0, 0.12), (0.4, 0.12), (0.415, 0.135, 0.012), (0.4, 0.16, 0.012), (0.37, 0.25, 0.08), (0.27, 0.4, 0.12), (0.12, 0.465, 0.08), (0.0, 0.475)], dome)
    knob = lathe([(0.0, 0.46), (0.045, 0.46), (0.045, 0.53), (0.1, 0.54, 0.015), (0.1, 0.575, 0.03), (0.0, 0.595)], button)
    return [foot, cap, knob]


def rest(wood, lining):
    """A shallow tray, a card and a finger's breadth."""
    return tray(WIDE + 0.08, HIGH + 0.08, wood, deep=0.06, wall=0.08, lining=lining, corner=0.09)


SKINS = dict(
    harbour=dict(
        name='Harbour', from_=['cards/classic'], show=['bell', 'hearts-7', 'spades-8'],
        colors={'table': '#1d4652', 'ink': '#f6f0e2', 'mark': '#ffcf5c', 'last': '#ff9d6b', 'good': '#a9dfa0', 'bad': '#ff8f78', 'on-bad': '#2a0f0a'},
        top=lambda: plank(8, 8, painted('#1f5261'), h=0.1, strips=6),
        bell=lambda: bell(brass(0.15), ebony(), brass(0.3)), rest=lambda: rest(walnut(), felt('#17333c')),
    ),
    lantern=dict(
        name='Lantern', from_=['cards/night'], show=['bell', 'diamonds-9', 'back'],
        colors={'table': '#2a1d1b', 'ink': '#f8ead2', 'mark': '#f2c25e', 'last': '#ff8a5c', 'good': '#b9dba2', 'bad': '#ff8a72', 'on-bad': '#2b0f0c'},
        top=lambda: plank(8, 8, ebony(), h=0.1, strips=5),
        bell=lambda: bell(lacquer('#a52a1f'), lacquer('#15110f'), gold(0.1)), rest=lambda: rest(lacquer('#8c231b'), lacquer('#15110f')),
    ),
    sunroom=dict(
        name='Sunroom', from_=['cards/four-colour'], show=['bell', 'clubs-7', 'diamonds-8'],
        colors={'table': '#bcd6d0', 'ink': '#1f2f33', 'mark': '#d2410f', 'last': '#8a3fc0', 'good': '#1b6e42', 'bad': '#b3271f', 'on-bad': '#ffffff'},
        top=lambda: plank(8, 8, painted('#c4dcd6'), h=0.1, strips=6),
        bell=lambda: bell(glaze('#f2b632'), painted('#f7f1e4'), painted('#2f6f73')), rest=lambda: rest(maple(), felt('#f3e9d5')),
    ),
)

for s in art.skins(**SKINS):
    s.picture('table', s.top, 'The table, seen from above. It fills the screen whatever its shape, so its edges are cut off', size=(8, 8), px=1200, quality=90)
    s.sprite('rest', s.rest, 'What a middle pile lies in: a tray, 1.24 of a card wide and 1.17 of a card high', size=(1.24, 1.64), px=170)
    s.sprite('bell', s.bell, 'The bell that is tapped to say you are ready', size=(1.1, 1.1), px=230, camera='stand', foot=0.36)


# ---------- the pictures of the game ----------


def one(name, pack='classic'):
    """A card of a shared pack."""
    return sheet(1.26, 1.764, card(), corner=0.09, h=0.012, face=picture(CARDS / pack / f'{name}.webp'))


def fan(cards, x, y, spread, reach=3.2, turn=0.0, z=0.0):
    """Cards as a hand holds them: turned about a point below them."""
    out = []
    for n, name in enumerate(cards):
        a = math.radians((n - (len(cards) - 1) / 2) * spread - turn)
        out.append(place(one(name), x + reach * (math.sin(a) - math.sin(math.radians(-turn))), y + reach * (math.cos(a) - math.cos(math.radians(turn))), z + n * 0.016, turn=-math.degrees(a), vary=0))
    return out


def pile(cards, x, y, turns):
    return [place(one(name), x + n * 0.03, y - n * 0.02, n * 0.02, turn=turn, vary=0) for n, (name, turn) in enumerate(zip(cards, turns))]


def table():
    """The two piles, a seven on its way to the eight, another to the queen, and the bell behind."""
    return [
        *pile(['clubs-3', 'diamonds-9', 'spades-8'], -0.95, 0.6, [14, -9, 5]),
        *pile(['hearts-5', 'clubs-jack', 'hearts-queen'], 0.95, 0.45, [-12, 10, -5]),
        place(one('hearts-7'), -1.5, -0.95, 0.6, turn=17, tilt=-14, roll=6, vary=0),
        *[place(part, 2.55, 1.35, 0, scale=1.3, vary=0) for part in SKINS['harbour']['bell']()],
        *fan(['spades-6', 'clubs-ace', 'diamonds-king'], 1.15, -1.95, 14, turn=-6),
    ]


art.cover(table, look=(0.25, -0.25, 0.2), distance=12.5, height=50, turn=-8, lens=78, fstop=8, focus=(-0.6, -0.4, 0.4), key=0.62, light=25, table=plank(24, 24, painted('#1f5261'), h=0.1, strips=12))
# Small, only one thing can be read: a seven that lands on an eight.
art.icon(
    lambda: [*pile(['diamonds-9', 'spades-8'], 0.32, 0.3, [-16, -5]), place(one('hearts-7'), -0.42, -0.42, 0.5, turn=12, tilt=-8, vary=0)],
    look=(0, 0.0, 0.1), distance=6.6, height=66, turn=-4, lens=85, fstop=9, table=painted('#1f5261'),
)
