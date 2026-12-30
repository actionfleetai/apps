"""Draws the pictures of Whist: blender/run games/whist/art.py [parlour/* cover …] [--draft]

The cards are shared (kit/art/cards). Its own are the table, the counter for a
point, which is a fish as whist players had them of mother-of-pearl, and the cover."""
import math

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from cupboard import *
from workshop import studio

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards'
TABLE = 1200


# ---------- the counter ----------


def blunt(loop, points=240, soft=2.0):
    """An outline with its sharp tips worn round: a round edge would fold over at them."""
    along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(loop, axis=0), axis=1))])
    even = np.linspace(0, along[-1], points, endpoint=False)
    loop = np.column_stack([np.interp(even, along, loop[:, k]) for k in (0, 1)])
    near = np.arange(-9, 10)
    weight = np.exp(-near ** 2 / 2 / soft ** 2)
    return sum(w * np.roll(loop, k, 0) for k, w in zip(near, weight / weight.sum()))


def fish(material, line_, h=0.13, seed=0):
    """A flat fish as long as 1.4 cells, its eye, gill, scales and tail drawn in ink."""
    body = 'M-70 2C-60 -17 -34 -31 -6 -29C-2 -36 10 -39 18 -37C15 -33 15 -29 17 -26C28 -22 37 -15 43 -10C50 -17 60 -28 73 -31C68 -18 66 -9 66 0C66 9 68 18 73 31C60 28 50 17 43 10C33 18 20 25 4 28C6 32 5 35 2 37C-6 36 -13 33 -17 28C-40 25 -60 16 -70 2Z'
    shape = blunt(svg(body, 146).loops[0] * 0.0094)
    cuts = Strokes([])
    arc = lambda x, y, r, a, b, n=9: [(x + r * math.cos(math.radians(t)), y + r * math.sin(math.radians(t))) for t in np.linspace(a, b, n)]
    # Few and broad: on a phone the whole fish is 24 points long.
    cuts += line(arc(-0.56, 0, 0.21, -58, 58), 0.036)
    for x, rows in ((-0.14, (-0.11, 0.11)), (0.03, (0,)), (0.2, (-0.09, 0.09))):
        for y in rows:
            cuts += line(arc(x - 0.08, y, 0.09, -62, 62, 7), 0.03)
    for y in (-0.13, 0, 0.13):
        cuts += line([(0.5, y * 0.6), (0.61, y * 1.15)], 0.028)
    thing = extrude(Symbol([shape]), h, material, edge=0.03, seed=seed)
    return inlay(inlay(thing, cuts, line_), circle(0.04).move(-0.5, 0.055), line_)


# ---------- the tables ----------


def across(size=TABLE):
    """x and y of every point of a square picture, from -1 to 1."""
    return np.meshgrid(np.linspace(-1, 1, size), np.linspace(-1, 1, size))


def lamp(picture, near=1.12, far=0.62, at=(-0.08, -0.12), reach=1.25):
    """A lamp over the middle of the table."""
    x, y = across()
    d = np.clip(np.hypot(x - at[0], y - at[1]) / reach, 0, 1)[..., None]
    picture[..., :3] *= near + (far - near) * d * d * (3 - 2 * d)
    return picture


def leaves(picture, dark=0.2, seed=4):
    """The shadow of a branch that moves in the sun, from the upper left."""
    draw, chance_ = Image.new('L', (TABLE, TABLE), 0), np.random.default_rng(seed)
    pen = ImageDraw.Draw(draw)
    for branch in range(7):
        x, y = -60 + branch * 90, -80 + chance_.uniform(-30, 60)
        a = math.radians(62 + chance_.uniform(-24, 18) - branch * 2)
        for k in range(int(9 + chance_.integers(0, 6))):
            x, y = x + math.cos(a) * 52, y + math.sin(a) * 52
            for side in (-1, 1):
                b = a + side * math.radians(48 + chance_.uniform(-14, 14))
                long, wide = chance_.uniform(48, 82), chance_.uniform(13, 21)
                n = np.linspace(0, 1, 14)
                rim = [(t * long, wide * math.sin(math.pi * t ** 0.8)) for t in n] + [(t * long, -wide * math.sin(math.pi * t ** 0.8)) for t in n[::-1]]
                pen.polygon([(x + u * math.cos(b) - v * math.sin(b), y + u * math.sin(b) + v * math.cos(b)) for u, v in rim], fill=255)
            a += math.radians(chance_.uniform(-9, 9))
    near, far = (np.asarray(draw.filter(ImageFilter.GaussianBlur(r)), float) / 255 for r in (7, 20))
    x, y = across()
    t = np.clip((x + y + 1.6) / 2.4, 0, 1)
    shade_ = near * (1 - t) + far * t
    picture[..., :3] *= 1 - shade_[..., None] * dark * np.array([1.15, 1.0, 0.72])
    return picture


def look_at(things, samples=40, side=12):
    return studio.shoot(things, (side, side), (TABLE, TABLE), shadow=0, samples=samples)


def card_table():
    """Baize let into walnut, with a line of boxwood. Twice the size of a cover's things, so that the nap of the cloth is fine."""
    rim = frame(22, 22, 1, walnut(), line=boxwood(), line_at=0.3, line_width=0.1, high=0.24, round=0.2)
    cloth = place(plank(22.2, 22.2, felt('#46552f'), 0.2, edge=0, corner=0), z=0)
    return lamp(look_at([rim, cloth], side=24))


def tablecloth():
    """Linen with a woven border, out of doors."""
    cloth = plank(24, 24, linen('#efe6d2'), 0.2, edge=0, corner=0)
    border = [rect(24 - 2 * a, 24 - 2 * a, 0.04) + rect(24 - 2 * b, 24 - 2 * b, 0.04) for a, b in ((0.34, 0.9), (1.06, 1.16), (0.12, 0.2))]
    for n, band in enumerate(border):
        cloth = join(cloth, extrude(band, 0.004, linen('#6f93b5'), edge=0, z=0.0))
    picture = look_at(cloth, side=24)
    # Washed often: the slubs of each colour are paler than the material has them, so that small words read well.
    cream = picture[..., 0] > picture[..., 2]
    for part in (cream, ~cream):
        picture[part, :3] = picture[part, :3] * 0.5 + picture[part, :3].mean(0) * 0.5
    return leaves(picture)


def lacquered():
    """Black lacquer, with waves sprinkled in gold along its edges."""
    top = plank(12, 12, lacquer('#1a1417'), 0.2, edge=0, corner=0)
    waves = Strokes([])
    step = 0.42
    for row in range(4):
        for col in range(-15, 16):
            x, y = (col + row % 2 / 2) * step, -6 + row * step / 2.6
            for r in (0.2, 0.135, 0.07):
                arc = [(x + r * math.cos(t), y + r * math.sin(t)) for t in np.linspace(0.1, 3.04, 12)]
                # The four sides meet at a mitre.
                arc = [(u, v) for u, v in arc if abs(u) < -v - 0.03]
                if len(arc) > 1:
                    waves += line(arc, 0.015)
    # Metal seen straight from above mirrors a dark room: powdered gold is matt.
    band = extrude(waves, 0.004, painted('#b98d45'), edge=0)
    sides = [place(band, turn=turn, vary=0) for turn in (0, 90, 180, 270)]
    return lamp(look_at([top, *sides], 64), 1.1, 0.7)


for s in art.skins(
    parlour=dict(
        name='Parlour', from_=['cards/classic'], show=['point', 'hearts-queen'],
        colors={'table': '#39452a', 'ink': '#f7f1e1', 'mark': '#ffd76a', 'on-mark': '#2a2310', 'last': '#e9b44c', 'good': '#bfe79c', 'bad': '#f58a6e'},
        table=card_table, counter=lambda: fish(ivory('#f3ead6'), ink('#5b4a37')), quality=74,
    ),
    veranda=dict(
        name='Veranda', from_=['cards/four-colour'], show=['point', 'hearts-queen'],
        colors={'table': '#e6dcc6', 'ink': '#2b2a2e', 'mark': '#1a5fb4', 'on-mark': '#ffffff', 'last': '#c98a1b', 'good': '#1d7a45', 'bad': '#b8331f'},
        table=tablecloth, counter=lambda: fish(glaze('#d9472b'), ink('#7d1c10')), quality=68,
    ),
    lacquer=dict(
        name='Lacquer', from_=['cards/night'], show=['point', 'hearts-queen'],
        colors={'table': '#1c1619', 'ink': '#f6ead4', 'mark': '#f0c66b', 'on-mark': '#2b1c0c', 'last': '#d9a64a', 'good': '#a9dfb5', 'bad': '#f5938a'},
        table=lacquered, counter=lambda: fish(gold(), ink('#5a3a10')), quality=70,
    ),
):
    s.sprite('point', s.counter, 'A counter for one point: a fish, 1.56 × 0.8. A side has as many as it has points', size=(1.56, 0.84), px=100, samples=96)
    if s.wants('table'):
        save(s.table(), s.folder / 'table.webp', s.quality)
    s.file('table', 'The table from above, behind everything. A phone shows its middle from top to bottom, a wide screen from side to side: keep the middle plain', (TABLE, TABLE))


# ---------- the pictures of the game ----------


def one(name):
    """A card of a shared pack."""
    return sheet(1.26, 1.76, card(), corner=0.09, h=0.012, face=picture(CARDS / 'classic' / f'{name}.webp'))


def packet(x, y, turn, z=0.0):
    """A trick that was taken: four cards face down, not quite square."""
    return [place(one('back'), x + (n * 7 % 5 - 2) * 0.008, y + (n * 3 % 4 - 1) * 0.01, z + n * 0.014, turn=turn + (n * 5 % 4 - 1.5) * 0.9, vary=0) for n in range(4)]


def scene():
    """The four honours of hearts in one trick, the tricks before it, three points, and the edge of the table."""
    trick = [place(one('hearts-king'), 0, 0.98, 0.0, turn=3, vary=0), place(one('hearts-jack'), -0.94, 0.06, 0.014, turn=84, vary=0), place(one('hearts-queen'), 0.98, 0.02, 0.028, turn=-95, vary=0), place(one('hearts-ace'), 0.05, -0.86, 0.042, turn=-4, vary=0)]
    taken = [*packet(-2.6, 2.45, 12), *packet(-2.25, 2.6, 100, 0.06), *packet(-1.85, 2.45, 16, 0.12)]
    fishes = [place(fish(ivory('#f3ead6'), ink('#5b4a37'), seed=n), x, y, 0, turn=turn, scale=0.86) for n, (x, y, turn) in enumerate([(2.2, -1.06, 20), (1.7, -1.78, -9), (1.02, -2.42, 13)])]
    rim = [place(plank(18, 1.3, walnut(), 0.13), 0, 4.65, 0.13, vary=0), place(plank(18, 0.07, boxwood(), 0.13, edge=0.01, corner=0.01), 0, 4.3, 0.134, vary=0)]
    return [*trick, *taken, *fishes, *rim]


art.cover(scene, look=(0.22, 0.12, 0), distance=12.9, height=41, turn=-9, lens=74, fstop=5.6, focus=(0.05, -0.6, 0.05), table=felt('#46552f'))
art.icon(
    lambda: [place(one('spades-king'), -0.42, 0.35, 0, turn=14, vary=0), place(one('hearts-ace'), 0.32, 0.3, 0.02, turn=-8, vary=0), place(fish(ivory('#f3ead6'), ink('#5b4a37')), -0.12, -0.78, 0.05, turn=10, scale=1.35)],
    look=(0, 0.02, 0), distance=6.6, height=62, turn=-4, lens=85, fstop=8, table=felt('#46552f'),
)
