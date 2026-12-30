"""Draws the pictures of Pyramid: blender/run games/pyramid/art.py [sandstone/* cover …] [--draft]

The cards are shared (kit/art/cards). Its own are the table, a floor of sawn
sandstone or a slab of lapis with a sun set in it, and the sign on a spare cell."""
from cupboard import *

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards'


def pavement(colour, across=12, high=1.6, joint=0.022):
    """Courses of large blocks, no two of the same length or quite the same colour."""
    luck = chance('pavement')
    # The joints are filled nearly to the top: open ones would be black, and cut through the words that lie on them.
    out = [place(plank(across + 2, across + 2, sandstone(shade(colour, -0.2)), 0.1, edge=0, corner=0, grain='z'), 0, 0, -0.014)]
    rows = math.ceil(across / high) + 1
    for row in range(rows):
        x = -across / 2 - luck.uniform(0.2, 2.2)
        y = -across / 2 + (row + 0.5) * high - 0.35
        while x < across / 2:
            wide = luck.uniform(2.3, 3.7)
            block = tile(wide - joint, high - joint, 0.2, sandstone(shade(colour, luck.uniform(-0.055, 0.055))), corner=0.03, edge=0.022, grain='z', seed=int(luck.integers(1 << 30)))
            out.append(place(block, x + wide / 2, y, -0.2 + luck.uniform(-0.006, 0.006), vary=0))
            x += wide
    return out


def lapis(colour, line_, across=12):
    """A polished slab with flecks of pyrites, and the sun set in it in fine lines, low enough to stay under the cards."""
    luck = chance('lapis')
    lines = ring(5.05, 0.03) + ring(4.86, 0.014)
    for n in range(48):
        a = n * 2 * math.pi / 48
        near, far = 5.2, 5.75 if n % 2 else 6.4
        lines = lines + line([(near * math.cos(a), near * math.sin(a)), (far * math.cos(a), far * math.sin(a))], 0.026)
    out = [plank(across, across, slate(colour), 0.2, edge=0, corner=0, seed=4, grain='z'), place(extrude(lines, 0.012, line_, edge=0.003), 0, 0, 0)]
    # The flecks lie along a few veins, as in the stone.
    fleck = disc(0.012, 0.006, line_, edge=0.002)
    for _ in range(18):
        x, y, way = *luck.uniform(-across / 2, across / 2, 2), luck.uniform(0, math.pi)
        for t in luck.normal(0, 1.1, 34):
            out.append(place(fleck, x + t * math.cos(way) + luck.normal(0, 0.14), y + t * math.sin(way) + luck.normal(0, 0.14), 0, scale=luck.uniform(0.35, 1.2), vary=0))
    return out


def sign(metal, dark):
    """A small sun over a pyramid of two halves, one in the light."""
    return join(
        slab(outline([(-0.34, -0.3), (0.1, -0.3), (0.0, 0.16)]), 0.05, metal, edge=0.012, foot=0),
        slab(outline([(0.125, -0.3), (0.34, -0.3), (0.03, 0.14)]), 0.05, dark, edge=0.012, foot=0),
        place(disc(0.075, 0.05, metal, edge=0.012), 0.0, 0.31, 0),
    )


SAND = '#cfa97a'
for s in art.skins(
    sandstone=dict(
        name='Sandstone', from_=['cards/classic'], show=['spades-6', 'hearts-7', 'diamonds-king'],
        colors={'table': '#cda678', 'ink': '#2a1a0e', 'mark': '#0f5f73', 'on-mark': '#ffffff', 'last': '#8a5a24', 'hollow': '#4a2c12', 'count': '#2a1a0e', 'on-count': '#fbf1de', 'good': '#1d5a35', 'bad': '#8f231b', 'on-bad': '#ffffff'},
        top=lambda: pavement(SAND), sign=(copper(0.6), sandstone('#8a6237')), quality=66,
    ),
    lapis=dict(
        name='Lapis', from_=['cards/night'], show=['spades-6', 'hearts-7', 'back'],
        colors={'table': '#2f5f9e', 'ink': '#ffffff', 'mark': '#ffd36b', 'on-mark': '#1c1a2e', 'last': '#e0b25a', 'hollow': '#0c1c40', 'count': '#f3d58e', 'on-count': '#141a33', 'good': '#c4f0b4', 'bad': '#ffc2b2', 'on-bad': '#2a0f0c'},
        top=lambda: lapis('#2a558f', enamel('#d8b25c')), sign=(gold(0.15), brass(0.6)), quality=66,
    ),
):
    s.picture('table', s.top, 'The table under everything. It fills the screen: a phone shows the middle half of its width, a wide screen the middle of its height', size=(11, 11), px=1200, quality=s.quality)
    s.sprite('cell', lambda: sign(*s.sign), 'The sign on a spare cell while it is empty: a pyramid and the sun', px=160)


# ---------- the pictures of the game ----------


def one(name, pack='classic'):
    return sheet(1.26, 1.76, card(), corner=0.09, h=0.014, face=picture(CARDS / pack / f'{name}.webp'))


def lie(name, x, y, turn, z=0.0):
    return place(one(name), x, y, z, turn=turn, vary=0)


ROWS = [['hearts-queen'], ['clubs-4', 'diamonds-10'], ['spades-jack', 'hearts-2', 'clubs-9'], ['diamonds-3', 'spades-king', 'hearts-ace', 'clubs-5'], [None, 'hearts-7', 'spades-6', None, None]]


def pyramid(rows=ROWS, gap=1.36, down=0.92, top=1.9):
    """The rows as they are dealt, each on the last, never quite straight."""
    luck = chance('hand')
    return [
        lie(name, (k - y / 2) * gap + luck.uniform(-0.02, 0.02), top - y * down + luck.uniform(-0.02, 0.02), luck.uniform(-1.6, 1.6), 0.016 * y)
        for y, row in enumerate(rows) for k, name in enumerate(row) if name
    ]


def floor():
    return pavement(SAND, across=26)


def monument(high=1.25, foot=0.8):
    """A little pyramid of pale stone with a cap of gold."""
    def part(low, top, material):
        a, b = foot * (1 - low), foot * (1 - top)
        points = [(x * a, y * a, low * high) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))] + [(x * b, y * b, top * high) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        faces = [(3, 2, 1, 0), (4, 5, 6, 7)] + [(k, (k + 1) % 4, (k + 1) % 4 + 4, k + 4) for k in range(4)]
        return solid(np.array(points), np.array(faces), material, smooth=0, name='monument')
    return join(part(0, 0.69, clay('#ecd9b4')), part(0.7, 0.985, gold(0.1)))


def scene():
    """The six and the seven are free, and make thirteen."""
    stock = [lie('back', 3.35 + (n * 7 % 5) * 0.008, 1.55 + (n * 3 % 4) * 0.008, -13 + (n * 5 % 3) * 0.8, n * 0.02) for n in range(7)]
    return pyramid() + stock + [place(monument(), -2.75, 1.8, 0, turn=24, vary=0)] + floor()


art.cover(scene, look=(0.05, -0.12, 0), distance=15.2, height=48, turn=-7, lens=78, fstop=7, focus=(0, -1.0, 0.05))
# Small, three cards can be read, and they are a pyramid still.
art.icon(
    lambda: pyramid([['diamonds-king'], ['hearts-7', 'spades-6']], top=0.5) + floor(),
    look=(0.02, 0.02, 0), distance=7.1, height=68, turn=-3, lens=85, fstop=9,
)
