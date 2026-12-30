"""Draws the pictures of Pinochle: blender/run games/pinochle/art.py [parlor/* cover …] [--draft]

The cards are shared (kit/art/cards). Its own are the table and the button that
lies before whoever deals."""
from cupboard import *

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards'
TABLE = 8.4


def laminate(ground, inks, seed=5):
    """A kitchen table of the fifties: small loose shapes printed under a clear top."""
    top = plank(TABLE, TABLE, plastic(ground, 0.5), 0.2, edge=0, corner=0)
    luck = chance('laminate', seed)
    step = 0.6
    count = int(TABLE / step) + 1
    marks = [Strokes([]) for _ in inks]
    for row in range(count):
        for col in range(count):
            x, y = ((k + 0.5 + luck.uniform(-0.3, 0.3)) * step - TABLE / 2 for k in (col, row))
            a = luck.uniform(0, 2 * math.pi)
            # Part of a ring, never twice the same.
            round_, half = luck.uniform(0.07, 0.15), luck.uniform(0.6, 1.3)
            points = [(x + round_ * math.cos(a + half * k), y + round_ * math.sin(a + half * k)) for k in np.linspace(-1, 1, 15)]
            marks[int(luck.integers(0, len(inks)))] += line(points, 0.034)
    return [top] + [extrude(mark, 0.002, plastic(colour, 0.5), edge=0) for mark, colour in zip(marks, inks)]


def button(body, sign, seed=0):
    """A turned button with a star on it."""
    turned = lathe([(0.35, 0.0, 0.02), (0.44, 0.03, 0.03), (0.44, 0.11, 0.05), (0.36, 0.16, 0.02), (0.33, 0.135, 0.01), (0.0, 0.135)], body, seed, grain='x')
    return join(turned, extrude(star(8, 0.24, 0.52), 0.03, sign, edge=0.01, z=0.128, seed=seed))


for s in art.skins(
    parlor=dict(
        name='Parlor', from_=['cards/classic'], show=['spades-queen', 'diamonds-jack'],
        colors={'table': '#551f2a', 'ink': '#fbeee0', 'mark': '#ffd27a', 'on-mark': '#2b1408', 'last': '#e0a04a', 'good': '#b9e0a0', 'bad': '#ffb09a', 'clubs': '#23262e', 'diamonds': '#c8322b'},
        across=16, top=lambda: plank(16.2, 16.2, felt('#5a2230'), 0.2, edge=0, corner=0), dealer=lambda: button(brass(0.2), walnut()), quality=55,
    ),
    diner=dict(
        name='Diner', from_=['cards/four-colour'], show=['spades-queen', 'diamonds-jack'],
        colors={'table': '#c5e2d8', 'ink': '#12302c', 'mark': '#b3261e', 'on-mark': '#ffffff', 'last': '#d99a2b', 'good': '#0d5a35', 'bad': '#a3201a', 'clubs': '#1f8f50', 'diamonds': '#1f6fd6'},
        across=TABLE - 0.6, top=lambda: laminate('#c4e3da', ['#dbeee6', '#b2d8cd', '#dccdbb']), dealer=lambda: button(glaze('#d8402c'), enamel('#fff6e6')), quality=60,
    ),
):
    s.picture('table', s.top, 'The table under everything. A phone shows its middle from top to bottom, a wide screen from side to side', size=(s.across, s.across), px=1000, quality=s.quality)
    s.sprite('dealer', s.dealer, 'The dealer’s button, round. It lies before whoever deals while the others bid', px=128)


# ---------- the pictures of the game ----------


def lie(name, x, y, turn, z=0.0):
    """A card of the shared pack."""
    return place(sheet(1.26, 1.76, card(), corner=0.09, h=0.012, face=picture(CARDS / 'classic' / f'{name}.webp')), x, y, z, turn=turn, vary=0)


def fan(names, x, y, turn, step=0.5, spread=7, z=0.0):
    """Cards laid down in a row, each a little over the one before."""
    a = math.radians(turn)
    middle = (len(names) - 1) / 2
    return [lie(name, x + (n - middle) * step * math.cos(a), y + (n - middle) * step * math.sin(a) - abs(n - middle) ** 1.6 * 0.05, turn - (n - middle) * spread, z + n * 0.015) for n, name in enumerate(names)]


def scene():
    """A run in hearts laid down behind, and in front the pinochle the game is named for."""
    pack_ = [lie('back', 2.5 + (n * 7 % 5) * 0.008, 1.05 + (n * 3 % 4) * 0.008, -14 + (n * 5 % 3) * 0.8, n * 0.016) for n in range(10)]
    return [
        *fan(['hearts-ace', 'hearts-10', 'hearts-king', 'hearts-queen', 'hearts-jack'], -0.35, 1.35, 5),
        lie('spades-queen', -0.62, -0.75, 9, 0.02), lie('diamonds-jack', 0.52, -0.83, -8, 0.036),
        *pack_, place(button(brass(0.2), walnut()), 1.95, -0.85, 0, turn=12, vary=0),
    ]


art.cover(scene, look=(0.32, 0.3, 0.05), distance=12.3, height=47, turn=-8, lens=78, fstop=9, focus=(0, -0.2, 0.05), table=felt('#5a2230'))
art.icon(lambda: [lie('spades-queen', -0.4, 0.02, 12), lie('diamonds-jack', 0.38, -0.05, -10, 0.016)], look=(0, 0, 0), distance=6.1, height=66, turn=-4, lens=85, fstop=8, table=felt('#5a2230'))
