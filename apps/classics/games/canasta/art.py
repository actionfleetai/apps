"""Draws the pictures of Canasta: blender/run games/canasta/art.py [parlour/natural cover …] [--draft]

The cards are shared (kit/art/cards), and so are two of the tables (kit/art/tops).
Its own are the marks for a canasta and for a frozen pile, the woven mat of
Veranda, the cover and the icon. A canasta is a basket, so there is one."""
from cupboard import *

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards/classic'


# ---------- the marks ----------

def natural(rim, face, sign):
    """Round, with a star: seven cards of a kind and nothing else."""
    base = disc(0.45, 0.13, rim, edge=0.05)
    return [base, place(disc(0.36, 0.04, face, edge=0.015), z=0.12), place(extrude(star(5, 0.25, 0.44), 0.045, sign, edge=0.015), z=0.15)]


def mixed(rim, face, sign):
    """Square on its point, half of it filled: wild cards helped."""
    def diamond(w, h, material):
        return place(tile(w, w, h, material, corner=0.1, edge=0.03), turn=45)
    bar = rect(0.5, 0.11, 0.05)
    return [diamond(0.68, 0.13, rim), place(diamond(0.54, 0.04, face), z=0.12), *(place(extrude(bar, 0.04, sign, edge=0.012), y=y, z=0.15) for y in (-0.1, 0.1))]


def ice(block, sign):
    """A flake on a block of ice."""
    arms = None
    for turn in (0, 60, 120):
        arm = rect(0.075, 0.66, 0.03) + rect(0.24, 0.06, 0.03).move(0, 0.2) + rect(0.24, 0.06, 0.03).move(0, -0.2)
        arms = arm.turn(turn) if arms is None else arms + arm.turn(turn)
    return [rounded_box(0.86, 0.86, 0.26, 0.12, block), place(extrude(arms, 0.04, sign, edge=0.012), z=0.25)]


# ---------- things that are woven ----------

def strand(points, wide, thick, material, across, closed=False, sides=10, seed=0):
    """A cane that follows the points. `across` is the way it is wide, at each point."""
    points, across = np.asarray(points, float), np.asarray(across, float)
    along = np.roll(points, -1, 0) - np.roll(points, 1, 0)
    if not closed:
        along[0], along[-1] = points[1] - points[0], points[-1] - points[-2]
    up = np.cross(along, across)
    up /= np.linalg.norm(up, axis=1)[:, None]
    n = len(points)
    turn = np.arange(sides) / sides * 2 * np.pi
    skin = points[:, None] + across[:, None] * (np.cos(turn) * wide / 2)[None, :, None] + up[:, None] * (np.sin(turn) * thick / 2)[None, :, None]
    faces = [[i * sides + k, (i + 1) % n * sides + k, (i + 1) % n * sides + (k + 1) % sides, i * sides + (k + 1) % sides] for i in range(n if closed else n - 1) for k in range(sides)]
    return solid(skin.reshape(-1, 3), faces, material, seed=seed, grain='x', smooth=80)


def mat(canes, band=0.34, half=5.4):
    """Flat canes over and under each other, two by two."""
    out = []
    many = int(half / band) + 1
    for way in (0, 1):
        for row in range(-many, many + 1):
            s = np.linspace(-half - 0.6, half + 0.6, 260)
            height = 0.045 * np.clip(2.2 * np.cos((s / band + row) * np.pi / 2 + np.pi / 4), -1, 1) * (1 if way == 0 else -1)
            here = np.full_like(s, row * band)
            points = np.stack([s, here, height * 0.7] if way == 0 else [here, s, height * 0.7], 1)
            side = np.tile([0, 1, 0] if way == 0 else [1, 0, 0], (len(s), 1))
            out.append(strand(points, band * 1.01, 0.05, canes[(row * 5 + way * 3) % len(canes)], side, seed=row + way * 50))
    return [*out, place(sheet(14, 14, ink('#a8966f'), corner=0), z=-0.03, vary=0)]


def basket(cane, dark, wide=1.05, high=0.95, rows=9, stakes=31):
    """Round and open, a little wider at the top, with a plaited rim."""
    out = []
    radius = lambda z: wide * (0.8 + 0.2 * (z / high) ** 0.8)
    turn = np.linspace(0, 2 * np.pi, stakes * 10, endpoint=False)
    ups = np.tile([0, 0, 1], (len(turn), 1))
    step = high / rows
    for row in range(rows):
        z = step * (row + 0.5)
        r = radius(z) + 0.045 * np.cos(turn * stakes / 2 + (0 if row % 2 else np.pi))
        # Half as many waves as stakes would not close: the odd stake takes up the change.
        out.append(strand(np.stack([r * np.cos(turn), r * np.sin(turn), np.full_like(turn, z)], 1), step * 0.98, 0.06, dark if row in (3, 5) else cane, ups, closed=True, seed=row))
    z = np.linspace(0, high, 16)
    for k in range(stakes):
        a = 2 * np.pi * k / stakes
        r = np.array([radius(one) for one in z])
        out.append(strand(np.stack([r * math.cos(a), r * math.sin(a), z], 1), 0.075, 0.05, cane, np.tile([-math.sin(a), math.cos(a), 0], (len(z), 1)), seed=100 + k))
    for k in range(3):
        r = radius(high) + 0.055 * np.cos(turn * 13 + k * 2 * np.pi / 3)
        rise = high + 0.02 + 0.05 * np.sin(turn * 13 + k * 2 * np.pi / 3)
        out.append(strand(np.stack([r * np.cos(turn), r * np.sin(turn), rise], 1), 0.085, 0.085, cane, ups, closed=True, seed=200 + k))
    return [*out, disc(wide * 0.8, 0.05, dark)]


# ---------- the skins ----------

straw = lambda tone=0.0: stained(shade('#d3b98a', tone))
for s in art.skins(
    parlour=dict(
        name='Parlour', from_=['cards/classic', 'tops/felt-wine'], show=['hearts-king', 'natural', 'mixed'],
        colors={'table': '#6f2735', 'ink': '#f8f2e4', 'mark': '#ffd76a', 'on-mark': '#2a2310', 'last': '#e9b44c', 'good': '#b5e59a', 'bad': '#ffa08f'},
        rim=brass(), red=enamel('#b3242b'), black=enamel('#20242c'), sign=ivory(), block=enamel('#a9d5ea'), flake=ivory('#ffffff'),
    ),
    veranda=dict(
        name='Veranda', from_=['cards/four-colour'], show=['clubs-queen', 'natural', 'mixed'],
        colors={'table': '#d9cba9', 'ink': '#2b2418', 'mark': '#0f5f77', 'on-mark': '#ffffff', 'last': '#b8500f', 'good': '#1b5e36', 'bad': '#a3241a'},
        rim=cherry(), red=painted('#d1493a'), black=painted('#23506b'), sign=painted('#fbf3df'), block=painted('#5fa9c4'), flake=painted('#ffffff'),
    ),
    lagoon=dict(
        name='Lagoon', from_=['cards/night', 'tops/sea'], show=['spades-queen', 'natural', 'mixed'],
        colors={'table': '#103746', 'ink': '#f8f2e4', 'mark': '#ffd76a', 'on-mark': '#2a2310', 'last': '#e9b44c', 'good': '#a6e09a', 'bad': '#ffa08f'},
        rim=steel(), red=enamel('#1f9c86'), black=enamel('#2b2350'), sign=ivory(), block=glaze('#cfeaf2'), flake=enamel('#1c6b8a'),
    ),
):
    s.sprite('natural', natural(s.rim, s.red, s.sign), 'The mark of a natural canasta: round, with a star. 24 px and more on the screen')
    s.sprite('mixed', mixed(s.rim, s.black, s.sign), 'The mark of a mixed canasta: a square on its point, with two bars')
    s.sprite('ice', ice(s.block, s.flake), 'It lies on a frozen pile: a flake')
    if s.id == 'veranda':
        s.picture('table', lambda: mat([stained(shade('#dfd2b2', by)) for by in (0, 0.02, -0.02)]), 'A woven cane mat: fills the screen behind the game, lit from the top left', size=(10, 10), px=1200, quality=55)


# ---------- the pictures of the game ----------

def one(name):
    return sheet(1.26, 1.76, card(), corner=0.09, h=0.012, face=picture(CARDS / f'{name}.webp'))


def fan(names, x, y, turn, step=0.3, z=0.0):
    a = math.radians(turn)
    return [place(one(name), x + n * step * math.cos(a), y + n * step * math.sin(a), z + n * 0.016, turn=turn + (n * 5 % 3 - 1) * 1.4, vary=0) for n, name in enumerate(names)]


def moved(things, x, y, scale=1.0):
    """All of it somewhere else, each part as high over the others as it was."""
    return [place(thing, x, y, thing.location.z * scale, turn=math.degrees(thing.rotation_euler.z), scale=scale, vary=0) for thing in things]


def standing(names, x, y, turn=22):
    """Cards that lean in the basket, spread like the fingers of a hand."""
    middle = (len(names) - 1) / 2
    return [lay(one(name), x + (n - middle) * 0.3, y + 0.28 - n * 0.16, 0.16 - abs(n - middle) * 0.05, turn=(middle - n) * 7, tilt=-78, roll=(n - middle) * turn) for n, name in enumerate(names)]


KINGS = ['clubs-king', 'diamonds-king', 'spades-king', 'hearts-king', 'clubs-king', 'diamonds-king', 'hearts-king']


def scene():
    return [
        *fan(KINGS, -2.3, -0.45, -5, 0.36),
        *moved(natural(brass(), enamel('#b3242b'), ivory()), 1.45, -1.15, 0.9),
        *moved(basket(straw(), stained('#8a4a2c')), 1.25, 1.65),
        *standing(['spades-ace', 'hearts-queen', 'joker-red'], 1.25, 1.65),
        *fan(['diamonds-7', 'clubs-7', 'spades-7'], -2.7, 2.0, 9, 0.42),
    ]


def small():
    return [*basket(straw(), stained('#8a4a2c')), *standing(['spades-ace', 'hearts-queen', 'joker-red'], 0, 0, 24)]


art.cover(scene, look=(-0.35, 0.8, 0.5), distance=13.2, height=36, turn=6, lens=78, fstop=7, focus=(-0.4, 0.2, 0.3), light=48, power=1.3, table=felt('#6b2433'))
art.icon(small, look=(0, 0, 0.98), distance=8.1, height=22, turn=0, lens=85, fstop=14, light=62, power=1.35, table=felt('#6b2433'))
