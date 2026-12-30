"""Draws the pictures of Twenty-Nine: blender/run games/twenty-nine/art.py [indigo/* cover …] [--draft]

The cards are shared (kit/art/cards). Its own are the table, and a piece with
two sides that stands for the trump: a flower while it is hidden, and the suit
once it is shown."""
from PIL import Image, ImageDraw, ImageFilter

from cupboard import *
from workshop import studio

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards'
TABLE = 1200
SUITS = ('clubs', 'diamonds', 'hearts', 'spades')


def suit_sign(name, size=0.5):
    return svg(CARDS / f'source/classic/{name}.svg', size, size)


def petal(long, wide, sharp=1.0, n=18):
    """A petal that grows out of the middle, to the right."""
    t = np.linspace(0, 1, n)
    side = wide / 2 * np.sin(math.pi * t ** 0.85) ** sharp
    return outline([*zip(t * long, side), *zip(t[-2:0:-1] * long, -side[-2:0:-1])])


def flower(petals, near, long, wide, first=0.0):
    out = Symbol([])
    for k in range(petals):
        out += petal(long, wide).move(near, 0).turn(first + 360 * k / petals)
    return out


# ---------- the trump ----------


def coin_back(metal, dark, bright):
    """Brass, cut with a lotus and filled with blue."""
    thing = disc(0.46, 0.13, metal, edge=0.035, rim=0.06)
    thing = engrave(thing, flower(8, 0.1, 0.27, 0.13), 0.028, dark)
    return engrave(thing, circle(0.06) + ring(0.395, 0.022), 0.028, bright)


def coin_suit(metal, ground, name, ink_):
    base = join(disc(0.46, 0.13, metal, edge=0.035, rim=0.06), place(disc(0.375, 0.03, ground, edge=0.008), z=0.118, vary=0))
    return join(base, extrude(suit_sign(name, 0.47), 0.035, ink_, edge=0.014, z=0.146))


def tile_back(ground, petals, leaves, middle):
    """A painted tile: a flower in the middle, and a quarter of one in each corner."""
    thing = tile(0.9, 0.9, 0.12, ground, corner=0.05, edge=0.03)
    thing = inlay(thing, flower(4, 0.07, 0.31, 0.19), petals)
    thing = inlay(thing, flower(4, 0.13, 0.27, 0.1, 45), leaves)
    thing = inlay(thing, circle(0.075), middle)
    corners = Symbol([])
    for x in (-1, 1):
        for y in (-1, 1):
            corners += circle(0.075).move(x * 0.33, y * 0.33)
    return inlay(thing, corners, petals)


def tile_suit(ground, name, colour):
    thing = tile(0.9, 0.9, 0.12, ground, corner=0.05, edge=0.03)
    thing = inlay(thing, rect(0.78, 0.78, 0.04) + rect(0.73, 0.73, 0.025), colour)
    return inlay(thing, suit_sign(name, 0.52), colour)


# ---------- the tables ----------


def shot(things, samples=40):
    return studio.shoot(things, (12, 12), (TABLE, TABLE), shadow=0, samples=samples)


def printed():
    """Cotton dyed with indigo and printed by hand: small flowers on the field, madder along
    the edges. Names and moves are written over it, so the print stays close to its ground."""
    luck = chance('print')
    cloth = [plank(12, 12, linen('#1d3252'), 0.2, edge=0, corner=0, seed=5, grain='z', spin=0)]
    pale, madder, rose, buff = linen('#2f4c74'), linen('#642820'), linen('#94553d'), linen('#87724d')
    field = Symbol([])
    for row in range(-9, 10):
        for col in range(-9, 10):
            x, y = (col + (row % 2) / 2) * 1.02, row * 0.9
            # Nobody sets the block down quite straight.
            x, y, a = x + luck.uniform(-0.018, 0.018), y + luck.uniform(-0.018, 0.018), luck.uniform(-3, 3)
            if max(abs(x), abs(y)) < 4.5:
                field += (flower(4, 0.05, 0.17, 0.1, 45) + flower(4, 0.24, 0.07, 0.07)).turn(a).move(x, y)
    band = lambda a, b, colour, z: extrude(rect(12 - 2 * a, 12 - 2 * a) + rect(12 - 2 * b, 12 - 2 * b), z, colour, edge=0, grain='z', spin=0)
    out = cloth + [extrude(field, 0.003, pale, edge=0, grain='z', spin=0), band(0.28, 1.22, madder, 0.003), band(1.31, 1.36, buff, 0.003), band(0.14, 0.19, buff, 0.003)]
    row = Symbol([])
    for k in range(-14, 15):
        x = k * 0.36 + luck.uniform(-0.01, 0.01)
        row += (flower(6, 0.03, 0.1, 0.055) if k % 2 else outline([(-0.09, 0), (0, 0.15), (0.09, 0), (0, -0.15)])).move(x, -5.25)
    strip = extrude(row, 0.006, rose, edge=0, grain='z', spin=0)
    return shot(out + [place(strip, turn=turn, vary=0) for turn in (0, 90, 180, 270)])


def palm(picture, dark=0.16):
    """The shadow of a palm by the wall, from the upper left."""
    draw = Image.new('L', (TABLE, TABLE), 0)
    pen, luck = ImageDraw.Draw(draw), chance('palm')
    for x0, y0, a0, long in ((-170, 40, 18, 900), (260, -190, 62, 760), (-170, 640, -12, 560)):
        a, x, y = math.radians(a0), x0, y0
        for k in range(30):
            t = k / 29
            a += 0.017
            x, y = x + math.cos(a) * long / 30, y + math.sin(a) * long / 30
            blade = 210 * math.sin(math.pi * (0.12 + 0.83 * t)) ** 0.7
            for side in (-1, 1):
                b = a + side * (1.05 - 0.5 * t + luck.uniform(-0.07, 0.07))
                tip = (x + math.cos(b) * blade, y + math.sin(b) * blade)
                across = (-math.sin(b) * 6, math.cos(b) * 6)
                mid = (x + math.cos(b) * blade * 0.4, y + math.sin(b) * blade * 0.4)
                pen.polygon([(x, y), (mid[0] + across[0], mid[1] + across[1]), tip, (mid[0] - across[0], mid[1] - across[1])], fill=255)
    shade_ = np.asarray(draw.filter(ImageFilter.GaussianBlur(4)), float)[..., None] / 255
    picture[..., :3] *= 1 - shade_ * dark * np.array([1.15, 1.0, 0.8])
    return picture


def courtyard():
    """Painted cement tiles, worn pale, in the sun."""
    base = lambda k: tile(1.49, 1.49, 0.1, clay('#d3c29f'), corner=0.02, edge=0.012, seed=k)
    corners, heart = Symbol([]), flower(4, 0.1, 0.32, 0.17)
    for x in (-1, 1):
        for y in (-1, 1):
            # A quarter of a ring in each corner: four tiles make it whole.
            a = np.linspace(0, math.pi / 2, 16) + {(-1, -1): 0, (1, -1): math.pi / 2, (1, 1): math.pi, (-1, 1): 1.5 * math.pi}[(x, y)]
            point = lambda r, t: (x * 0.735 + r * math.cos(t), y * 0.735 + r * math.sin(t))
            corners += outline([point(0.5, t) for t in a] + [point(0.38, t) for t in a[::-1]])
            corners += outline([(x * 0.735, y * 0.735)] + [point(0.17, t) for t in a])
    kinds = []
    for k in range(3):
        one = inlay(base(k), corners, clay('#c3aa7d'))
        kinds.append(inlay(one, heart, clay('#a9b5a0')))
    tiles = [place(kinds[(i * 2 + j * 5) % 3], (i - 3.5) * 1.5, (j - 3.5) * 1.5, -0.1, vary=i * 9 + j) for i in range(8) for j in range(8)]
    return palm(shot(tiles + [place(plank(13, 13, clay('#bfae8a'), 0.1, edge=0, corner=0), z=-0.03)]))


COIN = lambda name: coin_suit(brass(0.25), ivory('#f3ead6'), name, enamel('#c42f27') if name in ('hearts', 'diamonds') else enamel('#1c2230'))
PAINT = {'clubs': '#1f9d57', 'diamonds': '#2473e0', 'hearts': '#e0333f', 'spades': '#23242e'}
TILE = lambda name: tile_suit(glaze('#fbf8f0'), name, glaze(PAINT[name]))
TILE_BACK = lambda: tile_back(glaze('#fbf8f0'), glaze('#2473e0'), glaze('#1f9d57'), glaze('#f2b330'))
COIN_BACK = lambda: coin_back(brass(0.25), ink('#1d3252'), ink('#6b2b22'))

for s in art.skins(
    indigo=dict(
        name='Indigo', from_=['cards/classic'], show=['trump-hidden', 'hearts-jack'],
        colors={'table': '#1d3252', 'ink': '#f7efdf', 'mark': '#ffd06a', 'on-mark': '#2a2310', 'last': '#e9b44c', 'good': '#a8e0a4', 'bad': '#ff9d88', 'bidders': '#ffd06a', 'others': '#e58a72',
                'red': '#c8322b', 'black': '#23262e', 'clubs': '#23262e', 'diamonds': '#c8322b'},
        table=printed, back=COIN_BACK, front=COIN,
    ),
    courtyard=dict(
        name='Courtyard', from_=['cards/four-colour'], show=['trump-hidden', 'hearts-jack'],
        colors={'table': '#e6dac0', 'ink': '#2b2621', 'mark': '#a8401c', 'on-mark': '#ffffff', 'last': '#c98a1b', 'good': '#1b6e3f', 'bad': '#ad2a1c', 'bidders': '#1f63bf', 'others': '#a8401c',
                'red': '#e0333f', 'black': '#23242e', 'clubs': '#1f9d57', 'diamonds': '#2473e0'},
        table=courtyard, back=TILE_BACK, front=TILE,
    ),
):
    s.sprite('trump-hidden', s.back, 'The trump while it is hidden: the side of the piece that is the same for every suit, 1 × 1', px=180, samples=64)
    for name in SUITS:
        s.sprite(f'trump-{name}', lambda name=name: s.front(name), f'The other side of the piece: {name} are trump, 1 × 1', px=180, samples=64)
    if s.wants('table'):
        save(s.table(), s.folder / 'table.webp', 62)
    s.file('table', 'The table from above, behind everything. A phone shows its middle from top to bottom, a wide screen from side to side: keep the middle calm', (TABLE, TABLE))


# ---------- the pictures of the game ----------


def one(name, x, y, z, turn):
    face_ = picture(CARDS / 'classic' / f'{name}.webp')
    return place(sheet(1.26, 1.76, card(), corner=0.09, h=0.012, face=face_), x, y, z, turn=turn, vary=0)


def print_cloth():
    """The table's own picture, to lie under the cards."""
    return [place(sheet(16, 16, linen('#1d3252'), corner=0.01, h=0.01, face=picture(art.home / 'indigo/table.webp', coat=0)), 0.4, 1.2, -0.012, turn=9, vary=0)]


def scene():
    """The four best hearts as they are held, the jack on top, and the piece that hides the trump on a card that nobody has seen."""
    fan = [one(name, x, y, k * 0.016, turn) for k, (name, x, y, turn) in enumerate([('hearts-10', -0.78, -0.42, 19), ('hearts-ace', -0.14, -0.12, 8), ('hearts-9', 0.52, -0.06, -4), ('hearts-jack', 1.16, -0.26, -16)])]
    hidden = [one('back', -1.35, 1.75, 0, 34), place(COIN_BACK(), -1.35, 1.75, 0.014, turn=12, scale=1.2)]
    taken = [one('back', 1.95 + (n % 2) * 0.05, 2.15 + (n % 3) * 0.02, n * 0.014, -34 + n * 1.5) for n in range(4)]
    return [*fan, *hidden, *taken]


art.cover(scene, look=(0.0, 0.32, 0.1), distance=11.4, height=50, turn=-8, lens=74, fstop=5, focus=(1.0, 0.1, 0.05), table=print_cloth())
art.icon(
    lambda: [one('hearts-jack', -0.34, 0.24, 0, 10), one('hearts-9', 0.36, 0.2, 0.02, -8), place(COIN_BACK(), -0.42, -0.6, 0.04, turn=8, scale=1.1)],
    look=(0.02, 0.02, 0), distance=6.0, height=64, turn=-3, lens=85, fstop=8, table=print_cloth(),
)
