"""Draws the pictures of Bingo: node games/bingo/art.mjs, then blender/run games/bingo/art.py [parlour/* cover …] [--draft]

What is printed and stamped on the cards is art.mjs, in ink. Here are the balls,
the tables, the cover and the icon, and skin.json, which lists both."""
import math
import subprocess
import tempfile

from cupboard import *
from workshop import studio

art = Art(__file__)
HERE = Path(__file__).resolve().parent
COLUMNS = ['the first', 'the second', 'the third', 'the fourth', 'the fifth']


def ball(coat, face, line, seed=0, number=None):
    """A turned wooden ball with a flat spot on top, painted white, where the number stands."""
    r, spot = 0.44, 0.285
    top = math.sqrt(r * r - spot * spot)
    round_ = [(r * math.cos(math.radians(a)), r + r * math.sin(math.radians(a))) for a in range(-88, 90, 4)]
    side = [(0.0, 0.0), *(p for p in round_ if p[1] < r + top - 0.004), (spot, r + top, 0.012), (0.0, r + top)]
    things = [lathe(side, coat, seed), disc(spot - 0.012, 0.012, face, edge=0.004, seed=seed)]
    things[1].location.z = r + top - 0.004
    things.append(extrude(ring(spot - 0.03, 0.016), 0.002, line, edge=0, z=r + top + 0.0075, seed=seed))
    if number:
        things.append(extrude(letter(number, 0.27, 'sans').centre(), 0.002, ink('#262530'), edge=0, z=r + top + 0.0085))
    return things


def calm(picture, keep=0.55):
    """The same stuff with less to see in it, so that what lies on it is read."""
    middle = picture[..., :3].mean((0, 1))
    return middle + (picture[..., :3] - middle) * keep


for s in art.skins(
    parlour=dict(
        name='Parlour', show=['ball-1', 'picture-teapot', 'dab-1', 'ball-3'],
        colors={
            'table': '#1f3f45', 'ink': '#f6eedc', 'mark': '#ffd06b', 'on-mark': '#2a2210', 'last': '#e9b44c', 'good': '#a9dd93', 'bad': '#ff9a86',
            'card-ink': '#2b2a3a', 'letter': '#b3224f', 'rule': '#2b2a3a66', 'ball-ink': '#262530', 'well': '#16323799',
        },
        coats=['#c6473a', '#e2a63a', '#4f8d5f', '#3f7da6', '#84507d'], finish=lambda c: painted(c, 0.55), face=painted('#fbf3e2', 0.3), ground=lambda: plank(16, 16, felt('#25505a'), 0.2, edge=0, corner=0),
    ),
    seaside=dict(
        name='Seaside', show=['ball-1', 'picture-whale', 'dab-1', 'ball-4'],
        colors={
            'table': '#e7dcc8', 'ink': '#1b3a55', 'mark': '#0f6c7a', 'on-mark': '#ffffff', 'last': '#b3722c', 'good': '#1f6b45', 'bad': '#b23a22',
            'card-ink': '#17405e', 'letter': '#c2481f', 'rule': '#17405e55', 'ball-ink': '#17405e', 'well': '#cdbd9f88',
        },
        coats=['#f08d74', '#f2c56b', '#8cc7b0', '#7fb8d6', '#b9a4d3'], finish=lambda c: glaze(c), face=glaze('#fffdf6'), ground=lambda: plank(16, 16, stained('#efe6d6'), 0.2, edge=0.02, corner=0, strips=9),
    ),
):
    for n, colour in enumerate(s.coats):
        s.sprite(f'ball-{n + 1}', lambda: ball(s.finish(colour), s.face, s.finish(colour), seed=n + 1), f'A ball for {COLUMNS[n]} column, seen from above, with an empty white spot where the page writes the number', px=200, quality=80)
    if s.wants('table'):
        save(calm(studio.shoot(s.ground(), (15, 15), (1000, 1000), shadow=0, samples=24)), s.folder / 'table.webp', 80)
    s.file('table', 'The table under everything: it fills the screen and is cut to fit', (1000, 1000))
    for n in (1, 2, 3):
        s.file(f'dab-{n}', 'The ink of the dauber on a marked place, see-through: it is multiplied with what is printed. Three, so that no two beside each other are the same', (144, 144))
    s.file('free', 'The star printed on the free middle of a 5 × 5 card', (128, 128))
    s.file('paper', 'The paper of the cards: it is repeated, so its edges meet', (512, 512))
    for name in sorted(file.stem for file in (HERE / 'art' / s.id).glob('picture-*.webp')):
        s.file(name, f'The {name[8:]} of the picture cards, printed on paper. Its name is written below it by the page', (176, 176))


# ---------- the pictures of the game ----------

faces = Path(tempfile.gettempdir()) / 'bingo-faces'
COATS = {c: painted(c, 0.55) for c in ('#c6473a', '#e2a63a', '#4f8d5f', '#3f7da6', '#84507d')}


def one(name, x, y, z, turn):
    return place(sheet(3.0, 3.54, card(), corner=0.1, h=0.045, face=picture(faces / f'{name}.png')), x, y, z, turn=turn, vary=0)


def rolled(number, colour, x, y, turn=0, tilt=0, roll=0, z=0.0, seed=0):
    return place(join(*ball(COATS[colour], painted('#fbf3e2', 0.3), COATS[colour], seed, number)), x, y, z, turn=turn, tilt=tilt, roll=roll, scale=1.12, vary=0)


def table():
    return [
        one('pictures', 1.75, 0.95, 0.0, -13), one('more', -2.2, 1.35, 0.0, 14), one('numbers', -0.35, -0.35, 0.05, 4),
        rolled('41', '#4f8d5f', 1.62, -1.35, turn=-14, tilt=16, seed=3), rolled('66', '#84507d', 2.42, -0.5, turn=12, tilt=10, roll=14, seed=5),
        rolled('12', '#c6473a', 2.2, -1.95, turn=-4, tilt=22, roll=-8, seed=1), rolled('27', '#e2a63a', -2.2, -1.75, turn=10, tilt=14, roll=-10, seed=2),
        rolled('58', '#3f7da6', 0.1, 1.95, turn=6, tilt=20, seed=4),
    ]


if art.wants('cover') or art.wants('icon'):
    subprocess.run(['node', str(HERE / 'art.mjs'), f'--faces={faces}'], check=True)
art.cover(table, look=(0.3, -0.05, 0.1), distance=12.9, height=47, turn=-5, lens=78, fstop=5.6, focus=(0.6, -1.1, 0.3), table=felt('#25505a'))
art.icon(lambda: [one('numbers', 1.25, 0.95, 0.0, 9), rolled('75', '#c6473a', -0.05, -0.35, turn=-6, tilt=26, seed=1), rolled('8', '#e2a63a', 1.0, -0.55, turn=10, tilt=20, seed=2)], look=(0.42, -0.2, 0.35), distance=4.6, height=48, turn=-6, lens=85, fstop=8, table=felt('#25505a'))
