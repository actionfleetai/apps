"""Draws the pictures of Dou Dizhu: blender/run games/dou-dizhu/art.py [teahouse/* cover …] [--draft]

The cards are shared (kit/art/cards). Its own are the three tables, the marks of
the landlord (a square seal with a roof) and of the farmers (a round one with an
ear of rice), the two jokers, which have to be told apart, and the cover."""
import math

import numpy as np
from PIL import Image, ImageDraw

from cupboard import *
from workshop import studio
from workshop.symbols import trace

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards'
TABLE = 1200

# ---------- the marks ----------

ROOF = 'M4 41C22 40 39 29 45 10H55C61 29 78 40 96 41L91 51H9Z M20 57H31V80H20Z M69 57H80V80H69Z M42 57H58V80H42Z M12 86H88V95H12Z'


def ear():
    """An ear of rice: a stem with grains on both sides, none of them touching."""
    grain = 'M0 0C7 -5 9 -14 0 -25C-9 -14 -7 -5 0 0Z'
    leaf = Symbol(trace(grain)).scale(1, -1)
    out = leaf.scale(1.1).move(0, 26)
    for n, y in enumerate((16, 0, -16)):
        for side in (-1, 1):
            out += leaf.scale(1.05).turn(-side * 38).move(side * 4.5, y - 6)
    return out + rect(4, 40).move(0, -42)


def seal(ground, line_, roof):
    body = tile(0.86, 0.86, 0.13, ground, corner=0.13, edge=0.045)
    body = inlay(body, rect(0.74, 0.74, 0.08) + rect(0.69, 0.69, 0.06), line_)
    return join(body, extrude(svg(ROOF, 0.6, 0.56), 0.04, roof, edge=0.012, z=0.125))


def token(ground, line_, rice):
    body = disc(0.45, 0.13, ground, edge=0.045)
    body = inlay(body, ring(0.395, 0.022), line_)
    return join(body, extrude(ear().fit(0.54, 0.66), 0.04, rice, edge=0.012, z=0.125))


# ---------- the jokers ----------

W, H, K = 240, 336, 4


class Paper:
    """A card drawn flat, four times too large, and the same upside down in the other corner."""

    def __init__(self, ground, rim):
        self.image = Image.new('RGBA', (W * K, H * K), (0, 0, 0, 0))
        self.pen = ImageDraw.Draw(self.image)
        self.pen.rounded_rectangle((K, K, W * K - K, H * K - K), 17 * K, fill=ground, outline=rim, width=round(1.6 * K))

    def path(self, d, colour, x=0, y=0, scale=1.0, turn=0):
        a = math.radians(turn)
        for loop in trace(d, 24) if isinstance(d, str) else d:
            loop = np.asarray(loop) @ np.array([[math.cos(a), math.sin(a)], [-math.sin(a), math.cos(a)]]) * scale + (x, y)
            self.pen.polygon([(px * K, py * K) for px, py in loop], fill=colour)

    def round(self, x, y, r, colour):
        self.pen.ellipse(((x - r) * K, (y - r) * K, (x + r) * K, (y + r) * K), fill=colour)

    def arc(self, x, y, r, a, b, colour, wide=2.6):
        n = np.radians(np.linspace(a, b, 40))
        dots = [((x + r * math.cos(t)) * K, (y + r * math.sin(t)) * K) for t in n]
        self.pen.line(dots, fill=colour, width=round(wide * K), joint='curve')
        for px, py in (dots[0], dots[-1]):
            half = wide * K / 2
            self.pen.ellipse((px - half, py - half, px + half, py + half), fill=colour)

    def sun(self, x, y, r, colour, core=None, second=None):
        for n in range(16):
            long = r * (1 if n % 2 == 0 else 0.86)
            half = r * 0.15
            self.path([[(-half, -r * 0.56), (0, -long), (half, -r * 0.56)]], colour if n % 2 == 0 else second or colour, x, y, turn=n * 22.5)
        self.round(x, y, r * 0.6, colour)
        if core:
            self.round(x, y, r * 0.53, core)

    def moon(self, x, y, r, colour, turn=0):
        self.path('M22 -97A100 100 0 1 0 22 97A125 125 0 0 1 22 -97Z', colour, x, y, r / 100, turn)

    def star(self, x, y, r, colour):
        self.path('M0 -10C1.500 -2.500 2.500 -1.500 10 0C2.500 1.500 1.500 2.500 0 10C-1.500 2.500 -2.500 1.500 -10 0C-2.500 -1.500 -1.500 -2.500 0 -10Z', colour, x, y, r / 10)

    def word(self, x, y, colour, face):
        for n, sign in enumerate('JOKER'):
            loops = [loop * (1, -1) for loop in letter(sign, 14.5, face).centre().loops]
            # The largest line is the letter. Those in it are holes, and the ground again.
            for k, loop in enumerate(sorted(loops, key=lambda one: -np.ptp(one[:, 1]))):
                self.path([loop], self.image.getpixel((W * K // 2, 12 * K)) if k else colour, x, y + n * 16.5)

    def both_ways(self):
        """The upper left corner, once more in the lower right."""
        corner = self.image.crop((0, 0, 66 * K, 168 * K)).rotate(180)
        box = Image.new('L', corner.size, 0)
        ImageDraw.Draw(box).rectangle((6 * K, 6 * K, 60 * K, 162 * K), fill=255)
        self.image.paste(corner, (W * K - corner.width, H * K - corner.height), box)

    def small(self):
        return self.image.resize((W, H), Image.LANCZOS)


def joker(big, s):
    """The big one is a sun, the small one a moon."""
    look = s.jokers
    card_ = Paper(look['paper'], look['rim'])
    colour = look['sun'] if big else look['moon']
    if big:
        card_.sun(37, 42, 27, colour)
    else:
        card_.moon(42, 41, 24, colour)
    card_.word(33, 84, colour, look['face'])
    card_.both_ways()
    x, y = W / 2, H / 2
    if big:
        card_.sun(x, y, 84, look['gold'], look['skin'], look['sun'])
        for side in (-1, 1):
            card_.round(x + side * 17, y - 7, 4.6, look['line'])
            card_.arc(x + side * 17, y - 11, 10, 205, 335, look['line'], 3)
            card_.round(x + side * 26, y + 9, 7, look['sun'])
        card_.arc(x, y - 1, 8, 50, 130, look['line'], 3)
        card_.arc(x, y + 2, 20, 30, 150, look['line'], 3.6)
    else:
        card_.round(x, y, 74, look['night'])
        for dx, dy, r in ((36, -42, 9), (52, -8, 6), (34, 34, 8), (12, -62, 4.5), (57, 20, 3.5), (18, 0, 5)):
            card_.star(x + dx, y + dy, r, look['gold'])
        card_.moon(x - 6, y, 58, look['skin'])
        card_.arc(x - 44, y - 12, 9, 20, 160, look['line'], 3.4)
        card_.round(x - 46, y + 9, 6.5, look['moon2'])
        card_.arc(x - 32, y + 10, 13, 50, 135, look['line'], 3.4)
    return card_.small()


# ---------- the tables ----------


def lamp(picture, near=1.1, far=0.66):
    """A lamp over the middle of the table."""
    x, y = np.meshgrid(np.linspace(-1, 1, TABLE), np.linspace(-1, 1, TABLE))
    d = np.clip(np.hypot(x + 0.06, y + 0.1) / 1.25, 0, 1)[..., None]
    picture[..., :3] *= near + (far - near) * d * d * (3 - 2 * d)
    return picture


def look_at(things, samples=36):
    return studio.shoot(things, (12, 12), (TABLE, TABLE), shadow=0, samples=samples)


def rosewood():
    return lamp(look_at(plank(12.4, 12.4, stained('#6a3423'), 0.2, strips=7, edge=0.02, corner=0)), 1.05, 0.62)


def tiles():
    """Glazed tiles, each corner painted so that four of them make a flower in a ring."""
    size, blue, things = 2.4, enamel('#d2deeb'), []
    petal = Symbol(trace('M4 0C12 -7 26 -8 38 0C26 8 12 7 4 0Z')).scale(0.02)
    petals = Symbol([loop for a in range(8) for loop in petal.turn(a * 45 + 22.5).loops])
    flower = join(extrude(petals, 0.008, blue, edge=0), *(extrude(ring(r, wide), 0.008, blue, edge=0) for r, wide in ((0.95, 0.035), (1.03, 0.012))))
    for n in range(36):
        x, y = (n % 6 - 2.5) * size, (n // 6 - 2.5) * size
        things.append(place(tile(size - 0.03, size - 0.03, 0.14, enamel('#f1f4f5'), corner=0.03, edge=0.022, seed=n), x, y, -0.14, vary=0.2))
        things.append(place(flower, x + size / 2, y + size / 2, 0, vary=0))
    return lamp(look_at([place(plank(14, 14, clay('#c4ccd2'), 0.1, edge=0, corner=0), z=-0.02), *things]), 1.03, 0.9)


def silk():
    """Red silk, woven with the old pattern of coins: rings that cross each other."""
    cloth = plank(12.4, 12.4, felt('#7c1f26'), 0.2, edge=0, corner=0)
    step, thread = 1.2, felt('#93343a')
    coin_ = extrude(ring(step * 0.7071, 0.045), 0.012, thread, edge=0)
    rings = [place(coin_, (col + half) * step, (row + half) * step, 0, vary=0) for row in range(-6, 7) for col in range(-6, 7) for half in (0, 0.5)]
    return lamp(look_at([cloth, *rings], 40), 1.08, 0.6)


# Real gold goes dark at the size of a name: there it is the colour of gold.
GILT = lambda: enamel('#ffd873')
CLASSIC = dict(paper='#fdf7ea', rim='#cfc4a2', sun='#c0282b', moon='#1d1c20', moon2='#c9ccd6', gold='#e3a63a', skin='#fbe3b0', line='#2a1c14', night='#26365f', face='serif')
SKINS = dict(
    teahouse=dict(
        name='Teahouse', from_=['cards/classic'], show=['landlord', 'farmer', 'joker-red'],
        colors={'table': '#4a2419', 'ink': '#fbf0dc', 'mark': '#f6c65a', 'on-mark': '#2b1a0c', 'last': '#e9b44c', 'good': '#c0e39a', 'bad': '#ff9c80', 'paper': '#fdf7ea', 'on-paper': '#2a1c14'},
        table=rosewood, quality=62, lord=(lambda: enamel('#c22f27'), GILT, GILT), hand=(lambda: enamel('#23694a'), GILT, GILT), jokers=CLASSIC,
    ),
    porcelain=dict(
        name='Porcelain', from_=['cards/four-colour'], show=['landlord', 'farmer', 'joker-red'],
        colors={'table': '#dfe7ea', 'ink': '#16305c', 'mark': '#c8361f', 'on-mark': '#ffffff', 'last': '#d58a1c', 'good': '#1c6e42', 'bad': '#a82a1b', 'paper': '#ffffff', 'on-paper': '#16305c'},
        table=tiles, quality=62, lord=(lambda: glaze('#c8361f'), lambda: glaze('#ffffff'), lambda: glaze('#ffffff')), hand=(lambda: glaze('#ffffff'), lambda: glaze('#2356a8'), lambda: glaze('#2356a8')),
        jokers=dict(paper='#ffffff', rim='#c9c6d6', sun='#e4323f', moon='#25242c', moon2='#c9d3ea', gold='#ffc42e', skin='#ffe9b5', line='#25242c', night='#2356a8', face='sans'),
    ),
    lantern=dict(
        name='Lantern', from_=['cards/night'], show=['landlord', 'farmer', 'joker-red'],
        colors={'table': '#5a161c', 'ink': '#fdeed3', 'mark': '#f4c763', 'on-mark': '#2b120c', 'last': '#d9a64a', 'good': '#c4e2a6', 'bad': '#ffa98f', 'paper': '#1b2750', 'on-paper': '#f7ecd4'},
        table=silk, quality=62, lord=(lambda: enamel('#f0bd55'), lambda: enamel('#8f1d22'), lambda: enamel('#8f1d22')), hand=(lambda: enamel('#a9d3b6'), lambda: enamel('#1f5a45'), lambda: enamel('#1f5a45')),
        jokers=dict(paper='#1b2750', rim='#4d64a8', sun='#f47a5c', moon='#f7ecd4', moon2='#e8b9a0', gold='#e0b05a', skin='#f7ecd4', line='#1b2040', night='#0f1838', face='sans'),
    ),
)
for s in art.skins(**SKINS):
    if s.wants('table'):
        save(s.table(), s.folder / 'table.webp', s.quality)
    s.file('table', 'The table from above, behind everything. A phone shows its middle from top to bottom, a wide screen from side to side: keep it plain', (TABLE, TABLE))
    s.sprite('landlord', lambda: seal(*(one() for one in s.lord)), 'The mark of the landlord: a square seal with a roof. 24 px beside a name, so it must differ from the farmer’s in shape', px=128, samples=64)
    s.sprite('farmer', lambda: token(*(one() for one in s.hand)), 'The mark of a farmer: a round token with an ear of rice', px=128, samples=64)
    for name, big in (('joker-red', True), ('joker-black', False)):
        if s.wants(name):
            save(joker(big, s), s.folder / f'{name}.webp', 88)
        s.file(name, f'The {"big joker, the highest card: a sun" if big else "small joker, below the big one: a moon"}', (W, H))


# ---------- the pictures of the game ----------


def one(name):
    own = art.home / 'teahouse' / f'{name}.webp'
    return sheet(1.26, 1.76, card(), corner=0.09, h=0.012, face=picture(own if own.exists() else CARDS / 'classic' / f'{name}.webp'))


def fan(cards, x, y, spread, reach=3.4, turn=0, z=0.0):
    """Cards as a hand lays them down: turned about a point below them."""
    out = []
    for n, name in enumerate(cards):
        a = (n - (len(cards) - 1) / 2) * spread - turn
        out.append(place(one(name), x + reach * math.sin(math.radians(a)), y + reach * (math.cos(math.radians(a)) - 1), z + n * 0.016, turn=-a, vary=0))
    return out


def cup(x, y):
    """A tea bowl without a handle."""
    bowl = lathe([(0, 0.0), (0.3, 0.0, 0.03), (0.33, 0.1, 0.03), (0.58, 0.42, 0.1), (0.66, 0.78, 0.03), (0.62, 0.78, 0.03), (0.52, 0.42, 0.1), (0.24, 0.14, 0.05), (0, 0.13)], glaze('#a9c4b2'))
    tea = disc(0.585, 0.02, enamel('#93480f'), edge=0.004)
    return [place(bowl, x, y, 0, vary=0), place(tea, x, y, 0.58, vary=0)]


def scene():
    """The rocket goes on a run of five, and the landlord's seal lies beside it."""
    lord, farm = seal(enamel('#c22f27'), gold(), gold()), token(enamel('#2f7a55'), gold(), gold())
    return [
        *fan(['hearts-10', 'clubs-jack', 'diamonds-queen', 'spades-king', 'hearts-ace'], 0.3, 1.42, 11.5, reach=4.6, turn=2),
        *fan(['joker-black', 'joker-red'], 0.25, -0.62, 26, reach=2.4, turn=-2, z=0.11),
        place(lord, -1.5, -0.62, 0, turn=16, scale=1.2, vary=0), place(farm, 1.95, -0.75, 0, turn=-14, vary=0), place(farm, 2.3, 0.05, 0, turn=22, vary=0),
        *cup(-2.3, 2.75),
    ]


WOOD = stained('#6a3423')
art.cover(scene, look=(0.12, 0.5, 0.1), distance=12, height=50, turn=-6, lens=74, fstop=5, focus=(0.2, -0.6, 0.1), table=WOOD)
# Small, only the two jokers and the seal can be read.
art.icon(
    lambda: [*fan(['joker-black', 'joker-red'], 0, 0.42, 30, reach=2.0), place(seal(enamel('#c22f27'), gold(), gold()), -0.02, -0.72, 0.05, turn=8, scale=1.25, vary=0)],
    look=(0, 0.04, 0), distance=6.0, height=64, turn=-4, lens=85, fstop=8, table=WOOD,
)
