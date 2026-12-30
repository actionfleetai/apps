"""Draws the pictures of President: blender/run games/president/art.py [parlour/* cover …] [--draft]

The cards are shared (kit/art/cards). Its own are the table, and a badge for each
place that can be won: a crown, a star, a leaf, a button and the wooden spoon.
They are told apart by their shape alone."""
from cupboard import *

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards'

PLACES = {
    'president': 'The badge of the president, first out: a crown',
    'vice': 'The badge of the vice, second out: a star',
    'citizen': 'The badge of everyone between the first two and the last two: a leaf',
    'second-last': 'The badge of the second last: a button with four holes',
    'last': 'The badge of the last: the wooden spoon',
}
CROWN = 'M8 72 L4 28 L28 46 L50 12 L72 46 L96 28 L92 72 Z M10 78 H90 V90 H10 Z'
# With its middle vein cut out.
LEAF = 'M50 4 C84 24 88 60 54 82 L54 98 L46 98 L46 82 C12 60 16 24 50 4 Z M50 28 L46.5 70 L53.5 70 Z'


def spoon():
    """A bowl and a handle, across the badge."""
    bowl = [(0.15 * math.cos(a), 0.19 + 0.19 * math.sin(a)) for a in np.radians(np.linspace(-72, 252, 60))]
    end = [(-0.05 * math.cos(a), -0.33 - 0.05 * math.sin(a)) for a in np.radians(np.linspace(0, 180, 16))]
    return outline(bowl + end)


def sign(place):
    """What stands on a badge."""
    return {'president': lambda: svg(CROWN, 0.56), 'vice': lambda: star(5, 0.34, 0.46), 'citizen': lambda: svg(LEAF, 0.6), 'last': lambda: spoon().turn(-38)}[place]()


def badge(place, body, mark, rim, seed=0):
    """A round of one material with a rim, and the sign raised on it."""
    round_ = disc(0.41, 0.1, body, edge=0.02, seed=seed)
    edge = lathe([(0.385, 0.0), (0.465, 0.0, 0.03), (0.465, 0.13, 0.04), (0.39, 0.13, 0.025), (0.385, 0.08)], rim, seed)
    if place == 'second-last':
        spots = [(0.115 * a, 0.115 * b) for a in (-1, 1) for b in (-1, 1)]
        dish = disc(0.29, 0.07, mark, edge=0.03, rim=0.06, dish=0.02, seed=seed)
        for x, y in spots:
            dish = cut(dish, place_(disc(0.052, 0.4, mark), x, y, -0.1), inside=body)
        return join(round_, edge, place_(dish, 0, 0, 0.09))
    return join(round_, edge, extrude(sign(place), 0.07, mark, edge=0.018, z=0.085, seed=seed))


def place_(thing, x, y, z):
    return place(thing, x, y, z, vary=0)


for s in art.skins(
    parlour=dict(
        name='Parlour', from_=['cards/classic'], show=['president', 'spades-2'],
        colors={'table': '#511b22', 'ink': '#fbf0e0', 'mark': '#ffd76a', 'on-mark': '#2a1a10', 'last': '#e9b44c', 'good': '#c5efab', 'bad': '#ffb09c'},
        # A tooled table top, seen from so far that its grain is gone.
        top=lambda: plank(9, 9, paper('#5c222b'), 0.2, edge=0, corner=0, seed=3), quality=60,
        looks={
            'president': (enamel('#8e2230'), enamel('#ffcf5c'), gold()), 'vice': (enamel('#1d3a5f'), enamel('#eef1f4'), steel(0.1)), 'citizen': (enamel('#24513b'), enamel('#d6e8b4'), copper(0.1)),
            'second-last': (walnut(), ivory('#e8dcc0'), walnut()), 'last': (walnut(), boxwood(), walnut()),
        },
    ),
    treehouse=dict(
        name='Tree House', from_=['cards/four-colour'], show=['president', 'hearts-2'],
        colors={'table': '#ead09c', 'ink': '#2f2115', 'mark': '#1d5fb8', 'on-mark': '#ffffff', 'last': '#b86a1b', 'good': '#17693c', 'bad': '#a8231b'},
        top=lambda: plank(9, 9, maple(0.1), 0.2, edge=0.02, corner=0, strips=5, seed=2, grain='y'), quality=55,
        looks={
            'president': (painted('#e0453a'), painted('#ffd34d'), painted('#e0453a')), 'vice': (painted('#2f7fd0'), painted('#ffffff'), painted('#2f7fd0')),
            'citizen': (painted('#3f9a56'), painted('#e9f5c8'), painted('#3f9a56')), 'second-last': (painted('#8a5bb5'), painted('#ffd9ec'), painted('#8a5bb5')),
            'last': (painted('#f3e6cb'), painted('#a5602c'), painted('#f3e6cb')),
        },
    ),
    midnight=dict(
        name='Midnight', from_=['cards/night'], show=['president', 'spades-2'],
        colors={'table': '#1f2733', 'ink': '#eef0fa', 'mark': '#f0c66b', 'on-mark': '#2b1c0c', 'last': '#d9a64a', 'good': '#a9dfb5', 'bad': '#ffa79c'},
        top=lambda: plank(9, 9, felt('#212c40'), 0.2, edge=0, corner=0, seed=6), quality=60,
        looks={
            'president': (enamel('#141d31'), enamel('#ffcf5c'), gold()), 'vice': (enamel('#141d31'), enamel('#e3e8f0'), steel(0.1)), 'citizen': (enamel('#141d31'), jade('#5fae8b'), jade('#5fae8b')),
            'second-last': (enamel('#141d31'), marble_white(), marble_white()), 'last': (enamel('#141d31'), copper(0.1), copper(0.1)),
        },
    ),
):
    for n, (name, about) in enumerate(PLACES.items()):
        s.sprite(name, lambda: badge(name, *s.looks[name], seed=n), f'{about}. It is seen at 18 to 40 px', px=112)
    s.picture('table', s.top, 'The table under everything, from above. A tall screen shows its middle, a wide one all but its upper and lower edge', size=(8, 8), quality=s.quality)


# ---------- the pictures of the game ----------


def crown(r=0.6, high=0.78, points=5):
    """A crown to wear: a wall with points, wider at the top, a pearl on each, and velvet inside."""
    metal, n, wall, spots, faces = glaze('#eeb23c'), 240, 0.045, [], []
    for k in range(n):
        a = 2 * math.pi * k / n
        near = abs((k * points / n) % 1 - 0.5) * 2
        top = high * (0.42 + 0.58 * near ** 1.3)
        for reach, z in ((0, 0), (0, top), (-wall, top), (-wall, 0)):
            out = r * (1 + 0.22 * (z / high) ** 1.6) + reach
            spots.append((out * math.cos(a), out * math.sin(a), z))
    for k in range(n):
        a, b = k * 4, (k + 1) % n * 4
        faces += [[a + j, b + j, b + (j + 1) % 4, a + (j + 1) % 4] for j in range(4)]
    band = lathe([(r - 0.05, 0.0), (r + 0.05, 0.0, 0.02), (r + 0.05, 0.13, 0.03), (r - 0.05, 0.13)], gold())
    velvet = lathe([(r - 0.05, 0.02), (r - 0.02, 0.2), (r * 0.85, high * 0.42), (r * 0.45, high * 0.54), (0, high * 0.56)], felt('#a51f33'))
    parts = [solid(spots, faces, metal, smooth=40), band, velvet]
    for k in range(points):
        a, reach = 2 * math.pi * k / points, r * 1.22 - wall / 2
        parts.append(place_(sphere(0.075, ivory('#fbf4e6')), reach * math.cos(a), reach * math.sin(a), high + 0.03))
        a += math.pi / points
        parts.append(place_(sphere(0.062, enamel('#c21f3a')), (r + 0.045) * math.cos(a), (r + 0.045) * math.sin(a), 0.075))
    return join(*parts)


def cards(names, x, y, z=0.0, turn=0.0, apart=0.52):
    """Cards laid down together, each over most of the one before."""
    out, a = [], math.radians(turn)
    for n, name in enumerate(names):
        off = (n - (len(names) - 1) / 2) * apart
        out.append(place(sheet(1.26, 1.76, card(), corner=0.09, h=0.012, face=picture(CARDS / 'classic' / f'{name}.webp')), x + off * math.cos(a), y + off * math.sin(a), z + n * 0.015, turn=turn - n * 2.5, vary=0))
    return out


def table():
    """Two nines, two queens over them, two twos on top, the crown for whoever is out first and badges for the others."""
    return [
        *cards(['clubs-9', 'diamonds-9'], -1.15, 1.5, turn=13), *cards(['hearts-queen', 'spades-queen'], 0.75, 1.25, 0.035, turn=-7), *cards(['hearts-2', 'spades-2'], -0.8, -0.35, 0.07, turn=6),
        place(crown(), 0.98, -0.75, turn=100, vary=0),
        place(badge('vice', enamel('#1d3a5f'), enamel('#eef1f4'), steel(0.1)), -1.6, 3.2, turn=14, vary=0),
        place(badge('citizen', enamel('#24513b'), enamel('#d6e8b4'), copper(0.1)), -0.4, 3.45, turn=-12, vary=0),
        place(badge('last', walnut(), boxwood(), walnut()), 0.8, 3.2, turn=8, vary=0),
    ]


COVER = leather('#5a252c')
art.cover(table, look=(0.4, 0.72, 0.15), distance=12, height=42, turn=-8, lens=80, light=35, fstop=13, focus=(0.98, -1.0, 0.4), table=COVER)
# Small, only one thing can be read: the crown.
art.icon(lambda: [*cards(['hearts-ace', 'spades-2'], 0, 0.75, turn=3, apart=1.1), place(crown(), 0, -0.45, 0.04, turn=90, vary=0)], look=(0, -0.22, 0.4), distance=4.5, height=28, lens=85, light=45, fstop=22, table=COVER)
