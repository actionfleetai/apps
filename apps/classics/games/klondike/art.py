"""Draws the pictures of Klondike: blender/run games/klondike/art.py [felt/* cover …] [--draft]

The cards are shared (kit/art/cards). Its own are the tables, the suits that
mark the foundations, the red back of the garden's pack, and the cover."""
import math

import numpy as np
from PIL import Image, ImageDraw

from cupboard import *

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards'
SUITS = ['clubs', 'diamonds', 'hearts', 'spades']
ACROSS = 12


# ---------- the tables ----------


def baize():
    return plank(2 * ACROSS, 2 * ACROSS, felt('#21523d'), 0.2, edge=0, corner=0, seed=3)


def heaven():
    """Blue lacquer with small stars, some of them joined as on a map of the sky."""
    top = plank(ACROSS + 1, ACROSS + 1, lacquer('#414c66'), 0.2, edge=0, corner=0, seed=8)
    any_ = np.random.default_rng(12)
    signs = [
        [(-4.9, 4.2), (-3.7, 4.8), (-2.6, 4.3), (-1.5, 4.5), (-1.1, 3.4), (-2.3, 3.2), (-2.6, 4.3)],
        [(1.4, -2.1), (2.3, -2.9), (3.3, -2.5), (4.2, -3.3), (5.0, -2.9)],
        [(-3.2, -2.7), (-2.4, -3.6), (-1.3, -3.4), (-0.7, -4.4)],
        [(3.0, 1.9), (3.9, 1.0), (4.9, 1.3), (4.4, 2.4), (3.0, 1.9)],
    ]
    lines, stars = Strokes([]), Strokes([])
    for sign in signs:
        lines += line(sign, 0.012)
    places = [(x, y, 0.085) for sign in signs for x, y in sign] + [(x, y, r) for x, y, r in zip(any_.uniform(-6, 6, 60), any_.uniform(-6, 6, 60), any_.uniform(0.025, 0.055, 60))]
    for x, y, r in places:
        stars += star(4, r, 0.34).move(x, y)
    return [top, extrude(lines, 0.003, enamel('#8c8f98'), edge=0), extrude(stars, 0.006, enamel('#e9cd94'), edge=0)]


def planks():
    """A garden table: boards painted long ago, in the sun."""
    return plank(ACROSS + 1, ACROSS + 1, painted('#a8c5c1'), 0.2, edge=0.025, corner=0, strips=9, seed=5, grain='y')


def red_back():
    """The garden's pack: a trellis with a flower in each opening, terracotta on cream."""
    k = 4
    w, h = 240 * k, 336 * k
    cream, red, pale = (252, 246, 234), (178, 62, 38), (247, 214, 188)
    whole = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    pen = ImageDraw.Draw(whole)
    pen.rounded_rectangle((0, 0, w - 1, h - 1), 15 * k, fill=(205, 190, 160))
    pen.rounded_rectangle((2 * k, 2 * k, w - 1 - 2 * k, h - 1 - 2 * k), 13 * k, fill=cream)
    left, top, right, low = 12 * k, 12 * k, w - 12 * k, h - 12 * k
    field = Image.new('RGBA', (w, h), red)
    draw = ImageDraw.Draw(field)
    # Openings that come out even on all four sides.
    across, down = (right - left) / 5, (low - top) / 7
    for i in range(-8, 14):
        x = left + i * across
        for way in (1, -1):
            draw.line([(x, top), (x + way * across * 7, low)], fill=pale, width=int(2.6 * k))
    for row in range(15):
        for col in range(11):
            if (row + col) % 2 == 0:
                continue
            x, y = left + col * across / 2, top + row * down / 2
            for n in range(4):
                a = math.radians(n * 90 + 45)
                px, py, r = x + math.cos(a) * 5.2 * k, y + math.sin(a) * 5.2 * k, 4.3 * k
                draw.ellipse((px - r, py - r, px + r, py + r), fill=cream)
            draw.ellipse((x - 2.7 * k, y - 2.7 * k, x + 2.7 * k, y + 2.7 * k), fill=(226, 160, 58))
    mask = Image.new('L', (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle((left, top, right, low), 5 * k, fill=255)
    whole.paste(field, (0, 0), mask)
    pen.rounded_rectangle((left, top, right, low), 5 * k, outline=red, width=int(4 * k))
    pen.rounded_rectangle((left + 4 * k, top + 4 * k, right - 4 * k, low - 4 * k), 3 * k, outline=cream, width=int(1.4 * k))
    return whole.resize((240, 336), Image.LANCZOS)


def mark(suit, material):
    """A suit cut from thin stuff, lying where its foundation goes."""
    return lambda: extrude(svg(CARDS / 'source/classic' / f'{suit}.svg', 0.74, 0.74), 0.035, material, edge=0.013, seed=suit)


for s in art.skins(
    felt=dict(
        name='Green felt', from_=['cards/classic'], show=['spades-ace', 'hearts-queen', 'back'],
        colors={'table': '#21523d', 'ink': '#f6f1e3', 'mark': '#ffd76a', 'last': '#e9b44c', 'good': '#b5e59a', 'bad': '#f58a6e'},
        top=baize, wide=2 * ACROSS - 1, marks=[brass(0.3)] * 4, quality=45,
    ),
    garden=dict(
        name='Garden table', from_=['cards/classic'], show=['hearts-king', 'clubs-7', 'back'],
        colors={'table': '#a8c5c1', 'ink': '#20302f', 'mark': '#1450b4', 'last': '#b9791a', 'good': '#1c6b3c', 'bad': '#a52c18'},
        top=planks, wide=ACROSS, marks=[painted('#2f4444'), painted('#b9482c'), painted('#b9482c'), painted('#2f4444')], quality=55,
    ),
    night=dict(
        name='Night', from_=['cards/night'], show=['spades-queen', 'hearts-king', 'back'],
        colors={'table': '#414c66', 'ink': '#f6f1e6', 'mark': '#ffd27a', 'last': '#e3a94e', 'good': '#a9e6b4', 'bad': '#ffa28c'},
        top=heaven, wide=ACROSS, marks=[enamel('#e6c583')] * 4, quality=60,
    ),
):
    for suit, material in zip(SUITS, s.marks):
        s.sprite(f'home-{suit}', mark(suit, material), f'The empty foundation for {suit}: the suit by itself, on the empty place for a card', px=128, samples=64)
    s.picture('table', s.top, 'The table from above, behind everything. A phone shows its middle from top to bottom, a wide screen from side to side', size=(s.wide, s.wide), px=1000, quality=s.quality)
    if s.id == 'garden':
        if s.wants('back'):
            save(red_back(), s.folder / 'back.webp', 82)
        s.file('back', 'The back of every card', (240, 336))


# ---------- the pictures of the game ----------


def one(name):
    """A card of a shared pack, as wide as a cell."""
    return sheet(1, 1.4, card(), corner=0.065, h=0.01, face=picture(CARDS / 'classic' / f'{name}.webp'))


def column(x, y, closed, *names, show=0.36):
    """Cards on one another, those face down closer together. None lies quite straight."""
    out, at_ = [], y
    for n, name in enumerate(['back'] * closed + list(names)):
        skew = (n * 7 + round(x * 10)) % 5 - 2
        out.append(place(one(name), x + skew * 0.006, at_, n * 0.0125, turn=skew * 0.5, tilt=0.6, vary=0))
        at_ -= 0.16 if n < closed else show
    return out


def table():
    """In the middle of a game: a long run in front, two aces home."""
    step = 1.16
    return [
        *column(-2 * step, 0, 2, 'hearts-9', 'clubs-8'),
        *column(-step, 0, 3, 'clubs-10'),
        *column(0, 0, 1, 'spades-king', 'hearts-queen', 'clubs-jack', 'diamonds-10', 'spades-9', 'hearts-8'),
        *column(step, 0, 4, 'spades-6', 'diamonds-5'),
        *column(2 * step, 0, 5, 'diamonds-jack'),
        *column(3 * step, 0, 6, 'clubs-4'),
        *column(-3 * step, 0, 0, 'diamonds-7'),
        *[place(one('back'), -2.6 * step + n % 3 * 0.006, 1.75, n * 0.011, turn=n % 4 * 0.4, vary=0) for n in range(16)],
        place(one('diamonds-king'), -1.55 * step, 1.75, 0, turn=2, vary=0),
        *[place(one(name), x * step, 1.75, 0, turn=turn, vary=0) for name, x, turn in (('spades-ace', 0, -1.5), ('hearts-2', step * 0.86, 1), ('clubs-ace', 2 * step * 0.86, 2))],
    ]


art.cover(table, look=(0.12, -0.62, 0), distance=10.9, height=47, turn=-15, lens=80, fstop=5, focus=(0, -1.3, 0.08), table=felt('#23573f'))
# Small, only the corners can be read: three cards of a run.
art.icon(
    lambda: column(0, 0.52, 0, 'spades-king', 'hearts-queen', 'spades-jack', show=0.5),
    look=(-0.02, 0.02, 0), distance=4.7, height=70, turn=-13, lens=85, fstop=9, table=felt('#23573f'),
)
