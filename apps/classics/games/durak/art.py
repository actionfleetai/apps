"""Draws the pictures of Durak: blender/run games/durak/art.py [samovar/* cover …] [--draft]

The cards are shared (kit/art/cards). Its own are the table, a sword and a
shield for who attacks and who defends, and the sign of the trump suit, which
stays when the stock is gone."""
from cupboard import *

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards'
SUITS = ['clubs', 'diamonds', 'hearts', 'spades']


def sword(blade, hilt):
    """Short and broad, for it is seen 20 px high."""
    steel_ = extrude(outline([(-0.115, -0.12), (0.115, -0.12), (0.115, 0.4), (0, 0.62), (-0.115, 0.4)]), 0.1, blade, edge=0.035)
    guard = place(rounded_box(0.62, 0.15, 0.17, 0.06, hilt), 0, -0.17, 0, vary=0)
    grip = place(rounded_box(0.15, 0.28, 0.14, 0.06, hilt), 0, -0.36, 0, vary=0)
    return place(join(steel_, guard, grip, place(sphere(0.115, hilt), 0, -0.53, 0.09, vary=0)), 0.02, 0.0, 0, turn=-38, scale=0.84, vary=0)


def heater(r):
    """The outline of a shield."""
    side = [(0.4, 0.42), (0.4, 0.02), (0.36, -0.16), (0.26, -0.32), (0.12, -0.44), (0, -0.5)]
    return outline([(x * r, y * r) for x, y in side + [(-x, y) for x, y in reversed(side[:-1])]])


def shield(rim, field, mark):
    body = extrude(heater(1.06), 0.12, rim, edge=0.04)
    face = place(extrude(heater(0.76), 0.04, field, edge=0.015), 0, 0.01, 0.105, vary=0)
    return place(join(body, face, place(extrude(circle(0.12), 0.07, mark, edge=0.03), 0, 0.04, 0.13, vary=0)), 0, 0.03, 0, scale=0.88, vary=0)


def sign(suit, pack, rim, ground, colour, k):
    """A round box lid, turned, with the suit laid on it."""
    mark = svg(CARDS / 'source' / pack / f'{suit}.svg', 0.52, 0.52)
    lid = disc(0.4, 0.1, ground, edge=0.01, seed=k)
    edge = lathe([(0.385, 0.0), (0.47, 0.0, 0.04), (0.47, 0.13, 0.05), (0.395, 0.13, 0.03), (0.385, 0.09)], rim, k)
    return join(lid, edge, extrude(mark, 0.045, colour, edge=0.012, z=0.09, seed=k))


for s in art.skins(
    samovar=dict(
        name='Samovar', from_=['cards/classic'], show=['trump-hearts', 'spades-ace'],
        colors={'table': '#46251c', 'ink': '#fbf1df', 'mark': '#ffd76a', 'on-mark': '#2a2310', 'last': '#e9b44c', 'good': '#c5efab', 'bad': '#ff9a80'},
        pack='classic', rim=gold(0.15), ground=lacquer('#17120f'), dark=ivory('#f3e6c6'), red=enamel('#d8392b'),
        blade=steel(0.1), hilt=gold(0.1), field=lacquer('#c22f24'), boss=gold(0.1),
        top=lambda: plank(8.4, 8.4, stained('#54281b'), 0.2, edge=0.012, corner=0, strips=6, grain='y', seed=5),
    ),
    frost=dict(
        name='Frost', from_=['cards/night'], show=['trump-clubs', 'hearts-queen'],
        colors={'table': '#22384d', 'ink': '#eef4fa', 'mark': '#f0c66b', 'on-mark': '#2b1c0c', 'last': '#d9a64a', 'good': '#a9e3c0', 'bad': '#ffa595'},
        pack='night', rim=glaze('#2456a8'), ground=glaze('#f4f6f5'), dark=glaze('#1b3f86'), red=glaze('#dd5a40'),
        blade=steel(0.05), hilt=glaze('#dfe8f2'), field=glaze('#f4f6f5'), boss=glaze('#2456a8'),
        top=lambda: plank(8.4, 8.4, painted('#29455f'), 0.2, edge=0.014, corner=0, strips=7, grain='y', seed=9),
    ),
    dacha=dict(
        name='Dacha', from_=['cards/four-colour'], show=['trump-diamonds', 'clubs-king'],
        colors={'table': '#e6d9bd', 'ink': '#2c2a22', 'mark': '#1d63c4', 'on-mark': '#ffffff', 'last': '#d99a2b', 'good': '#17693c', 'bad': '#b3261e'},
        pack='four-colour', rim=maple(), ground=painted('#fbf7ea'), dark=None, red=None,
        blade=boxwood(), hilt=painted('#d0432f'), field=painted('#2f7d5b'), boss=painted('#fbf7ea'),
        top=lambda: plank(8.4, 8.4, painted('#e9dcc0'), 0.2, edge=0.014, corner=0, strips=8, grain='y', seed=3),
    ),
):
    four = {'clubs': '#1f9d57', 'diamonds': '#2272e4', 'hearts': '#e4323f', 'spades': '#25242c'}
    s.sprite('attacker', lambda: sword(s.blade, s.hilt), 'A sword beside the name of whoever attacks, 1 × 1. It is seen at 20 px', px=96)
    s.sprite('defender', lambda: shield(s.blade if s.pack != 'four-colour' else s.hilt, s.field, s.boss), 'A shield beside the name of whoever defends, 1 × 1. It is seen at 20 px', px=96)
    for n, suit in enumerate(SUITS):
        colour = painted(four[suit]) if s.pack == 'four-colour' else s.red if suit in ('diamonds', 'hearts') else s.dark
        s.sprite(f'trump-{suit}', lambda: sign(suit, s.pack, s.rim, s.ground, colour, n), f'{suit.capitalize()} are trumps: it lies where the stock was, once all cards are drawn', px=160)
    s.picture('table', s.top, 'The table under everything. A tall screen shows its middle, a wide one all but its upper and lower edge', size=(8, 8), quality=60)


# ---------- the pictures of the game ----------


def one(name):
    """A card of a shared pack."""
    return sheet(1.26, 1.76, card(), corner=0.09, h=0.012, face=picture(CARDS / 'classic' / f'{name}.webp'))


def pair(attack, over, x, y, turn):
    """A card, and what beats it."""
    a = math.radians(turn)
    dx, dy = 0.34 * math.cos(a) + 0.46 * math.sin(a), 0.34 * math.sin(a) - 0.46 * math.cos(a)
    out = [place(one(attack), x, y, 0.004, turn=turn, vary=0)]
    return out + ([place(one(over), x + dx, y + dy, 0.03, turn=turn - 9, tilt=0.6, vary=0)] if over else [])


def hoop(r, thick, metal):
    """A ring that stands on its edge, for a handle."""
    return extrude(ring(r, 2 * thick), 2 * thick, metal, edge=thick * 0.8)


def samovar():
    """An urn for tea: a foot, a full body, a neck with its crown, two handles and a tap."""
    metal = brass(0.12)
    body = lathe([
        (0.0, 0.0), (0.95, 0.0, 0.03), (0.95, 0.14, 0.05), (0.72, 0.2, 0.05), (0.42, 0.42, 0.1), (0.36, 0.7, 0.1), (0.62, 0.86, 0.08), (1.08, 1.35, 0.3), (1.28, 2.1, 0.4),
        (1.26, 2.75, 0.2), (1.34, 2.82, 0.03), (1.34, 2.92, 0.03), (1.0, 3.0, 0.08), (0.62, 3.14, 0.06), (0.52, 3.4, 0.05), (0.72, 3.5, 0.03), (0.72, 3.6, 0.03), (0.0, 3.62),
    ], metal)
    ears = [place(hoop(0.34, 0.075, metal), side * 1.5, 0, 2.3, tilt=90, vary=0) for side in (-1, 1)]
    spout = place(lathe([(0.0, 0), (0.12, 0.0, 0.03), (0.1, 0.5), (0.16, 0.56, 0.03), (0.16, 0.72, 0.03), (0, 0.74)], metal), 0, -0.92, 1.12, tilt=90, vary=0)
    key = place(lathe([(0, 0), (0.05, 0.0), (0.05, 0.3), (0.13, 0.36, 0.05), (0.13, 0.42, 0.05), (0, 0.46)], ebony()), 0, -1.5, 1.2, vary=0)
    return [body, *ears, spout, key]


def glass_of_tea():
    """Tea in a glass, in a metal holder."""
    cup = lathe([(0.0, 0.05), (0.42, 0.05, 0.05), (0.46, 1.25), (0.42, 1.25), (0.39, 0.12, 0.05), (0, 0.12)], glass('#f4efe6'))
    tea = lathe([(0, 0.13), (0.385, 0.13), (0.41, 0.98), (0, 0.98)], wax('#d8741c'))
    holder = lathe([(0, 0), (0.5, 0.0, 0.03), (0.5, 0.06, 0.03), (0.47, 0.1), (0.5, 0.72, 0.02), (0.53, 0.76, 0.02), (0.5, 0.8, 0.02), (0.47, 0.76), (0.44, 0.1), (0, 0.04)], brass(0.1))
    ring_ = place(hoop(0.25, 0.05, brass(0.1)), 0.7, 0.05, 0.42, tilt=90, vary=0)
    return [cup, tea, holder, ring_]


def scene():
    """Three attacks, two of them beaten, the stock across its trump, and tea."""
    group = lambda things, x, y, turn, scale=1: place(join(*things), x, y, 0, turn=turn, scale=scale, vary=0)
    stock = [place(one('hearts-9'), 2.62, 1.72, 0.004, turn=80, vary=0)] + [place(one('back'), 2.05 + (n * 7 % 5) * 0.008, 1.85 + (n * 3 % 4) * 0.008, 0.02 + n * 0.02, turn=-8 + (n * 5 % 3) * 0.7, vary=0) for n in range(14)]
    return [
        *pair('spades-10', 'spades-queen', -2.0, 0.1, 5), *pair('clubs-10', 'hearts-6', 0.05, 0.25, -3), *pair('diamonds-queen', None, 1.75, -0.65, -9),
        *stock, group(samovar(), -1.45, 4.55, 24, 0.57), group(glass_of_tea(), 0.45, 3.0, 20, 0.9),
    ]


art.cover(scene, look=(0.0, 1.74, 0.45), distance=15.9, height=29, turn=-6, lens=72, fstop=7, focus=(0.2, 0, 0.05), table=stained('#5e2c1e'))
# Small, only one thing can be read: a low trump on top of an ace.
art.icon(
    lambda: [place(one('spades-ace'), -0.3, 0.3, 0.004, turn=12, vary=0), place(one('hearts-6'), 0.28, -0.22, 0.03, turn=-9, tilt=0.6, vary=0)],
    look=(0, 0.02, 0), distance=6.2, height=66, turn=-3, lens=85, fstop=9, table=stained('#5e2c1e'),
)
