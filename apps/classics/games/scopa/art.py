"""Draws the pictures of Scopa: blender/run games/scopa/art.py [osteria/* cover …] [--draft]

The French packs and their table tops are shared (kit/art). The Italian pack and
the signs of the suits are drawn by art.mjs: run that first, for the cover shows its
cards. Here are the table of the osteria, the broom that stands for a scopa, the
cover and the icon."""
import numpy as np
from PIL import Image

from cupboard import *

art = Art(__file__)
HERE = Path(__file__).resolve().parent
PACK = HERE / 'art/osteria'
SUITS = {'diamonds': 'coins', 'hearts': 'cups', 'spades': 'swords', 'clubs': 'clubs'}
RANKS = {'ace': 'ace', **{str(n): str(n) for n in range(2, 8)}, 'jack': 'page', 'queen': 'knight', 'king': 'king'}
VALUES = {'jack': ', worth 8', 'queen': ', worth 9', 'king': ', worth 10'}


def broom(straw='#e3b45c', cord='#b93326', wood=None):
    """A hand brush of broomcorn, 1 long: the stick at the top, the straw spread below."""
    luck = chance('broom')
    reeds = [(long, lathe([(0.0085, 0), (0.0095, long / 2), (0.003, long)], painted(shade(straw, by)), seed=n, sides=7)) for n, (by, long) in enumerate([(-0.16, 0.5), (-0.04, 0.54), (0.05, 0.56), (0.16, 0.52), (0, 0.57)])]
    things = []
    for layer in range(3):
        for n in range(34):
            a = (n - 16.5) / 16.5 * 24 + luck.uniform(-1.4, 1.4)
            long, reed = reeds[(n * 7 + layer * 3) % 5]
            x = math.sin(math.radians(a)) * long / 2 + a / 24 * 0.055
            things.append(lay(reed, x, 0.08 - math.cos(math.radians(a)) * long / 2, 0.012 + layer * 0.016, turn=a))
    neck = rounded_box(0.2, 0.17, 0.095, 0.045, painted(shade(straw, -0.1)), seed=3)
    ties = [place(rounded_box(0.225, 0.026, 0.108, 0.012, painted(cord), seed=n), 0, 0.045 + n * 0.042, 0) for n in range(3)]
    stick = lay(lathe([(0.034, 0), (0.038, 0.1), (0.032, 0.24), (0.04, 0.36, 0.02), (0.03, 0.385, 0.01)], wood or walnut()), 0, 0.31, 0.012, tilt=-90)
    return [*things, place(neck, 0, 0.09, 0.0), *ties, stick]


def whole(things, x=0.0, y=0.0, z=0.0, turn=0.0, scale=1.0):
    """The broom somewhere else."""
    return place(join(*things), x, y, z, turn=turn, scale=scale, vary=0)


def boards(material, many):
    """A table top of wide boards, each with its edges broken, so that the joints show."""
    wide = 12 / many
    return [place(rounded_box(12, wide - 0.012, 0.3, 0.02, material, seed=f'board {n}'), 0, (n - (many - 1) / 2) * wide, -0.3) for n in range(many)]


def evening(file):
    """The room grows dark away from a lamp at the top left, so that the cards are the brightest thing on the table."""
    image = np.asarray(Image.open(file).convert('RGB'), dtype=float)
    high, wide = image.shape[:2]
    y, x = np.mgrid[0:high, 0:wide]
    far = np.hypot(x / wide - 0.38, y / high - 0.32)
    lit = image * (0.8 - 0.36 * np.clip(far, 0, 1) ** 1.3)[..., None]
    Image.fromarray(lit.round().astype('uint8')).save(file, quality=78, method=6)


for s in art.skins(
    osteria=dict(
        name='Osteria', show=['diamonds-7', 'hearts-queen'],
        colors={'table': '#3a271b', 'ink': '#fbf1dd', 'mark': '#ffcf5c', 'on-mark': '#2c1d08', 'last': '#f09a5b', 'good': '#b9e08e', 'bad': '#f5856b'},
        sweep=broom,
    ),
    club=dict(
        name='Blue Cloth', from_=['cards/classic', 'tops/felt-blue'], show=['diamonds-7', 'spades-king'],
        colors={'table': '#264e77', 'ink': '#f4f1e6', 'mark': '#ffd76a', 'on-mark': '#2a2310', 'last': '#9fd3f7', 'good': '#b5e59a', 'bad': '#f58d79'},
        sweep=broom,
    ),
    riviera=dict(
        name='Riviera', from_=['cards/four-colour', 'tops/terrazzo-light'], show=['diamonds-7', 'hearts-king'],
        colors={'table': '#e1dcd0', 'ink': '#2a221b', 'mark': '#0b5680', 'on-mark': '#ffffff', 'last': '#d2601a', 'good': '#1b5f37', 'bad': '#a61c1a'},
        sweep=lambda: broom('#e0a63c', '#1f6fae', painted('#d9402f')),
    ),
):
    if s.id == 'osteria':
        for suit, of in SUITS.items():
            for rank, called in RANKS.items():
                s.file(f'{suit}-{rank}', f'The {called} of {of}{VALUES.get(rank, "")}', [240, 336])
        s.file('back', 'The back of every card', [240, 336])
    s.file('sign-coins', 'The sign of coins: beside the number a player took, and on the small tags of cards', [96, 96])
    for of in ('cups', 'swords', 'clubs'):
        s.file(f'sign-{of}', f'The sign of {of}, on the small tags of cards', [96, 96])
    s.sprite('sign-scopa', lambda: whole(s.sweep(), 0.03, 0.03, turn=-38, scale=0.98), 'A hand brush: a scopa. Small beside a name, and large when the table is swept', px=192)
    if s.id == 'osteria':
        s.picture('table', lambda: boards(walnut(), 5), 'The table top. It fills the screen, cut to its shape, so only its middle is sure to be seen', size=(9, 9), px=1400, quality=98)
        if s.wants('table'):
            evening(s.folder / 'table.webp')


# ---------- the pictures of the game ----------


def one(name):
    return sheet(1.26, 1.764, card('#fbf3e2'), corner=0.085, h=0.014, face=picture(PACK / f'{name}.webp'))


def scene():
    """A seven of coins about to take a four and a three; some coins won, and the brush that gave the game its name."""
    gold_piece = emboss(coin(0.3, 0.06, gold(0.25), rim=0.035, reeded=60), star(8, 0.19, 0.5), 0.02)
    return [
        place(one('clubs-4'), -1.62, 0.62, 0, turn=7, vary=0), place(one('hearts-3'), -0.2, 0.98, 0, turn=-5, vary=0), place(one('spades-queen'), 1.42, 1.1, 0, turn=-11, vary=0),
        place(one('diamonds-7'), -0.78, -0.62, 0.03, turn=5, tilt=1.2, vary=0),
        whole(broom(), 1.2, -0.62, 0, turn=30, scale=2.15),
        place(gold_piece, 0.3, -1.5, 0, vary=0), place(gold_piece, 0.18, -1.41, 0.062, turn=20, vary=0), place(gold_piece, -2.05, -0.95, 0, turn=40, vary=0),
    ]


art.cover(scene, look=(-0.02, -0.02, 0), distance=12.4, height=54, turn=-6, lens=80, fstop=6, focus=(-0.78, -0.4, 0.05), table=walnut())
art.icon(
    lambda: [place(one('diamonds-7'), -0.12, 0.06, 0, turn=9, vary=0), whole(broom(), 0.42, -0.3, 0.02, turn=36, scale=1.5)],
    look=(0.0, 0.0, 0), distance=5.7, height=66, turn=-4, lens=85, fstop=9, table=walnut(),
)
