"""Draws the pictures of Snap: blender/run games/snap/art.py [fireside/* cover …] [--draft]

The cards are shared (kit/art/cards). Its own are the button that everyone
hits, the table under it, and the cover."""
from cupboard import *

art = Art(__file__)
CLASSIC = Path(__file__).resolve().parents[2] / 'kit/art/cards/classic'


def dome(cap, ring, foot, high=0.3, seed=0):
    """A button as wide as a hand: a round cap in a metal or wooden ring, on a foot."""
    base = lathe([(0.47, 0.0), (0.485, 0.02, 0.02), (0.485, 0.07, 0.035), (0.44, 0.095)], foot, seed)
    collar = lathe([(0.37, 0.05), (0.452, 0.05), (0.452, 0.125, 0.03), (0.385, 0.15, 0.03), (0.372, 0.1)], ring, seed + 1)
    # A quarter of an ellipse: steep at the ring, all but flat where the word lies.
    curve = [(0.372 * math.cos(a), 0.09 + high * math.sin(a)) for a in np.linspace(0, math.pi / 2, 26)[:-1]]
    return join(base, collar, lathe([(0.372, 0.04), *curve, (0, 0.09 + high)], cap, seed + 2))


for s in art.skins(
    fireside=dict(
        name='Fireside', from_=['cards/classic'], show=['button', 'hearts-7'],
        colors={'table': '#1f5a4e', 'ink': '#fbf1df', 'mark': '#ffd76a', 'on-mark': '#2a2310', 'last': '#e9b44c', 'good': '#c6ec9f', 'on-good': '#1d2b10', 'bad': '#ffb39c', 'on-bad': '#3a120a', 'on-button': '#fff6e6'},
        button=lambda: dome(enamel('#c22f24'), brass(0.25), walnut()),
        cloth='#1f5a4e',
    ),
    playroom=dict(
        name='Playroom', from_=['cards/four-colour'], show=['button', 'diamonds-7'],
        colors={'table': '#a9d2c8', 'ink': '#1e2d33', 'mark': '#1d5fc0', 'on-mark': '#ffffff', 'last': '#d99a2b', 'good': '#0f5e35', 'on-good': '#ffffff', 'bad': '#a11f2c', 'on-bad': '#ffffff', 'on-button': '#3a2606'},
        button=lambda: dome(painted('#f6b51e'), painted('#2f6fd0'), painted('#f7f3ea'), high=0.24),
        cloth='#a9d2c8',
    ),
    moonlight=dict(
        name='Moonlight', from_=['cards/night'], show=['button', 'hearts-7'],
        colors={'table': '#5d5884', 'ink': '#fff8ea', 'mark': '#ffdf8f', 'on-mark': '#2a2310', 'last': '#d9a64a', 'good': '#cdf2b4', 'on-good': '#16240e', 'bad': '#ffc2b0', 'on-bad': '#3a120a', 'on-button': '#1b2550'},
        button=lambda: dome(marble_white('#8e93b4'), gold(0.1), lacquer('#1b2550'), high=0.27),
        cloth='#5d5884',
    ),
):
    s.sprite('button', s.button, 'The button everyone hits, from above, round, 1 × 1. The page writes the word on it, so keep its middle even', px=400, samples=64)
    # Seen from far off, so that its tufts are a fine even nap and not clouds behind the cards.
    s.picture('table', lambda: plank(36.6, 36.6, felt(s.cloth), 0.2, edge=0, corner=0), 'The table under everything. A tall screen shows its middle, a wide one all but its upper and lower edge: keep it even and calm', size=(36, 36), px=1200, quality=82)


# ---------- the pictures of the game ----------


def one(name, x, y, turn, z=0.0):
    """A card of the shared pack, as it fell."""
    return place(sheet(1.26, 1.76, card(), corner=0.09, h=0.012, face=picture(CLASSIC / f'{name}.webp')), x, y, z, turn=turn, vary=0)


def heap(x, y, names):
    """A pile that many hands threw down, a little askew."""
    return [one(name, x + (n * 7 % 5 - 2) * 0.09, y + (n * 11 % 7 - 3) * 0.06, (n * 37 % 53) - 26, n * 0.015) for n, name in enumerate(names)]


def button(x, y, scale):
    return place(dome(enamel('#c22f24'), brass(0.25), walnut()), x, y, 0, scale=scale, vary=0)


UNDER = ['spades-4', 'diamonds-king', 'clubs-9', 'hearts-3', 'spades-queen', 'clubs-5', 'diamonds-10', 'hearts-jack', 'spades-2', 'clubs-ace']


def table():
    """Two sevens on the pile, and the button that somebody is about to hit."""
    high = len(UNDER) * 0.015
    return [
        *heap(-0.35, 0.62, UNDER), one('clubs-7', -0.72, 0.62, 12, high + 0.01), one('hearts-7', 0.38, 0.5, -9, high + 0.03),
        button(0.05, -1.02, 1.72),
        *[one('back', 2.35 + n % 3 * 0.012, 0.75 + n % 4 * 0.01, -24 + n % 3, n * 0.015) for n in range(14)],
        *[one('back', -2.5 + n % 3 * 0.012, 0.05 + n % 4 * 0.01, 19 + n % 3, n * 0.015) for n in range(11)],
    ]


FELT = felt('#1f5a4e')
art.cover(table, look=(0, -0.12, 0.1), distance=11.6, height=52, turn=0, lens=80, fstop=6, focus=(0, -0.2, 0.25), table=FELT)
art.icon(lambda: [one('clubs-7', -0.52, 0.42, 14, 0.0), one('hearts-7', 0.5, 0.42, -12, 0.02), button(0, -0.52, 1.5)], look=(0, -0.02, 0.1), distance=6.6, height=64, turn=-4, lens=85, fstop=8, table=FELT)
