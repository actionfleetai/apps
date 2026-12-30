"""Draws the pictures of Code Breaker: blender/run games/code-breaker/art.py [walnut/* cover …] [--draft]

Eight pegs told apart by their outline alone, so that no colour has to be. All
parts but the board and the table are 1 cell, the size of a hole and the rim
round it. The page writes the digits on `number`."""
import numpy as np
from PIL import Image, ImageDraw

from cupboard import *
from workshop import studio

art = Art(__file__)


# ---------- outlines ----------


def soft(points, r, n=9):
    """A figure whose corners, outer and inner, are arcs: `r` is how far from the corner each begins."""
    points, out = np.asarray(points, float), []
    r = np.broadcast_to(r, len(points))
    for k, corner in enumerate(points):
        a, b = points[k - 1] - corner, points[(k + 1) % len(points)] - corner
        a, b = (v / np.linalg.norm(v) * r[k] for v in (a, b))
        for t in np.linspace(0, 1, n):
            out.append(corner + a * (1 - t) ** 2 + b * t**2)
    return Symbol([out])


def heart():
    t = np.linspace(0, 2 * math.pi, 120, endpoint=False)
    x, y = 16 * np.sin(t) ** 3, 13 * np.cos(t) - 5 * np.cos(2 * t) - 2 * np.cos(3 * t) - np.cos(4 * t)
    return Symbol([np.column_stack([x, y])]).fit(0.78, 0.74).bolder(0)


def moon():
    outer = np.radians(np.linspace(52, 308, 70))
    inner = np.radians(np.linspace(-62, 62, 40)) + math.pi
    left = [(0.39 * math.cos(a), 0.39 * math.sin(a)) for a in outer]
    # The hollow is a circle too, from horn to horn.
    x, y = left[-1]
    r = -y / math.sin(math.radians(62))
    right = [(x + r * math.cos(math.radians(62)) + r * math.cos(a), r * math.sin(a)) for a in inner[::1]]
    right = right if right[0][1] < right[-1][1] else right[::-1]
    return Symbol([[*left, *right[1:-1]]]).centre()


def cross():
    a, b = 0.38, 0.145
    corners = [(b, a), (b, b), (a, b), (a, -b), (b, -b), (b, -a), (-b, -a), (-b, -b), (-a, -b), (-a, b), (-b, b), (-b, a)]
    return soft(corners, [0.09, 0.05, 0.09] * 4)


def five():
    corners = star(5, 0.46, 0.52).loops[0]
    return soft(corners, [0.09, 0.06] * 5).move(0, -0.03)


SHAPES = {
    'circle': lambda: circle(0.36),
    'square': lambda: rect(0.66, 0.66, 0.1),
    'triangle': lambda: soft([(0, 0.47), (-0.46, -0.31), (0.46, -0.31)], 0.15),
    'star': five,
    'cross': cross,
    'diamond': lambda: soft([(0, 0.46), (-0.35, 0), (0, -0.46), (0.35, 0)], 0.1),
    'moon': moon,
    'heart': heart,
}


# ---------- walnut: glazed pegs in a wooden board ----------


def pillow(shape, high, edge, material, seed=0):
    """The outline as a plate with a soft rim, modelled from points in space: an inner corner cannot fold over."""
    figure = SHAPES[shape]() if isinstance(shape, str) else shape

    def field(x, y, z):
        d = from_symbol(x[:, :, 0], y[:, :, 0], figure)[:, :, None] + edge
        q = np.abs(z - high / 2) - high / 2 + edge
        return np.hypot(np.maximum(d, 0), np.maximum(q, 0)) + np.minimum(np.maximum(d, q), 0) - edge

    return sculpt(field, ((-0.5, -0.5, -0.02), (0.5, 0.5, high + 0.02)), 0.011, material, seed)


def glazed(shape, colour):
    return pillow(shape, 0.22, 0.075, glaze(colour), shape)


def lid():
    """Covers a hole of the hidden code."""
    return join(disc(0.4, 0.14, ebony(), 0.05), place(sphere(0.13, brass(0.1)), z=0.13))


def stud():
    return lathe([(0, 0), (0.36, 0), (0.36, 0.1, 0.03), (0.27, 0.24, 0.12), (0, 0.29)], brass(0.1))


def hoop(material):
    return pillow(ring(0.39, 0.16), 0.16, 0.075, material)


# ---------- sweets: boiled sugar on an enamel tray ----------


def boiled(shape, colour):
    return pillow(shape, 0.26, 0.12, wax(colour), shape)


def chocolate_coin():
    return join(coin(0.4, 0.1, gold(0.05), rim=0.05, reeded=60), place(pillow(five().scale(0.55), 0.08, 0.035, gold(0.05)), z=0.07))


# ---------- the board ----------


def well(material, inside, r=0.45, deep=0.16):
    """A hole: only what is inside its rim, so that it lies on the board wherever the page puts it."""
    block = holes(slab(rect(2, 2), 0.4, material, 0, seed=4, grain='y', spin=0), [(0, 0)], r=r, deep=deep, bowl=False, lip=0.03, inside=inside)
    picture = studio.shoot(block, (1, 1), (160, 160), shadow=0, samples=72)
    mask = Image.new('L', (640, 640))
    ImageDraw.Draw(mask).ellipse([320 - (r + 0.028) * 640, 320 - (r + 0.028) * 640, 320 + (r + 0.028) * 640, 320 + (r + 0.028) * 640], fill=255)
    picture[..., 3] = np.asarray(mask.resize((160, 160), Image.LANCZOS)) / 255
    return picture


def framed(floor, rim, line):
    """A square board with a raised rim. The page pulls it apart at its middle to fit the rows."""
    return [plank(9, 9, floor, 0.3, edge=0, corner=0, seed=4, grain='y', spin=0), frame(8, 8, 0.5, rim, line=line, line_at=0.2, line_width=0.06, high=0.22, round=0.12, seed=3)]


PEG = dict(px=160, samples=72)

for s in art.skins(
    walnut=dict(
        name='Walnut', show=['peg-circle', 'peg-star'], peg=glazed, floor=walnut(), rim=walnut(), line=brass(0.1), inside=ebony(), cloth=felt('#2f4a4d'),
        lid=lid, number=lambda: disc(0.38, 0.2, glaze('#f3ead6'), 0.07), right=stud, near=lambda: hoop(ivory('#f7efdc')), empty=lambda: hoop(brass(0.5)),
        tones=dict(circle='#c23a2b', square='#2a62b8', triangle='#f2b628', star='#f4ecdc', cross='#3f9a56', diamond='#8a55b5', moon='#45b7bd', heart='#ee86a0'),
        colors={'table': '#2c4042', 'ink': '#f6efe0', 'mark': '#f0c976', 'mark-ink': '#2b1c10', 'last': '#e9b44c', 'good': '#9ad6a6', 'bad': '#f0937f', 'board-ink': '#ecd9bd', 'number-ink': '#2b2320', 'tray': '#1f2e30'},
    ),
    sweets=dict(
        name='Sweets', show=['peg-heart', 'peg-triangle'], peg=boiled, floor=enamel('#f6f1e6'), rim=enamel('#f6f1e6'), line=enamel('#2c5f9e'), inside=enamel('#d9d2c4'), cloth=felt('#ffd6c8'),
        lid=chocolate_coin, number=lambda: disc(0.38, 0.2, enamel('#fffaf3'), 0.08), right=lambda: disc(0.36, 0.24, glaze('#4a2618'), 0.12), near=lambda: hoop(wax('#e2447a')), empty=lambda: hoop(wax('#c9a27a')),
        tones=dict(circle='#e23a35', square='#2f7fd6', triangle='#f7a81c', star='#f6dc3a', cross='#48b04c', diamond='#8f4fc4', moon='#25b5b0', heart='#f0609a'),
        colors={'table': '#eac7ba', 'ink': '#3c2320', 'mark': '#a02a58', 'mark-ink': '#fff8f2', 'last': '#c98a6e', 'good': '#1f6b46', 'bad': '#a02a2a', 'board-ink': '#4c3a3a', 'number-ink': '#43241a', 'tray': '#f7e3d8'},
    ),
):
    for shape, tone in s.tones.items():
        s.sprite(f'peg-{shape}', lambda: s.peg(shape, tone), f'A peg, seen from above: the {shape}. Its outline tells it from the others', **PEG)
    s.sprite('number', s.number, 'A blank peg. The page writes a digit on it', **PEG)
    s.sprite('lid', s.lid, 'What lies over a hole while its peg is hidden', **PEG)
    s.sprite('empty', s.empty, 'A hole left empty on purpose, in games with empty holes', **PEG)
    s.sprite('mark-right', s.right, 'A mark: a right peg in the right hole. Full, and told by that', px=96, samples=96)
    s.sprite('mark-near', s.near, 'A mark: a right peg in the wrong hole. A ring, and told by that', px=96, samples=96)
    if s.wants('hole'):
        save(well(s.floor, s.inside), s.folder / 'hole.webp')
    s.file('hole', 'A hole in the board, with nothing round it', (160, 160))
    s.picture('board', lambda: framed(s.floor, s.rim, s.line), 'The board with its rim, 0.5 of 9 cells wide. It is pulled apart at its middle: keep that even', size=(9, 9), px=720, samples=40)
    if s.wants('table'):
        save(studio.shoot(plank(13, 13, s.cloth, 1, edge=0, corner=0), (12, 12), (900, 900), shadow=0, samples=48), s.folder / 'table.webp', 70)
    s.file('table', 'What lies behind everything, from above. It is cut to the shape of the screen, so keep it even', (900, 900))


# ---------- the start screen ----------

TONES = dict(circle='#c23a2b', square='#2a62b8', triangle='#f2b628', star='#f4ecdc', cross='#3f9a56', diamond='#8a55b5')
WIDE, ROWS = 6.6, 5


def spot(col, row):
    """The middle of a hole on the board of the picture: the first guess is furthest away."""
    return col - 2.55, (ROWS - 1) / 2 - row


def scene():
    dots = [spot(col, row) for row in range(ROWS) for col in range(4)]
    floor = holes(plank(WIDE + 0.1, ROWS + 0.5, walnut(), 0.5, edge=0, corner=0, seed=4, spin=0), dots, r=0.45, deep=0.12, bowl=False, lip=0.03, inside=ebony())
    things = [floor, frame(WIDE, ROWS + 0.4, 0.45, walnut(), line=brass(0.1), line_at=0.17, line_width=0.05, high=0.22, round=0.12, seed=3)]
    # Searching for star, cross, circle, triangle: the marks of each guess are right.
    guesses = [('circle circle square square', 0, 1), ('triangle star circle diamond', 1, 2), ('star diamond circle cross', 2, 1), ('star cross circle triangle', 4, 0)]
    for row, (pegs, right, near) in enumerate(guesses):
        for col, shape in enumerate(pegs.split()):
            things.append(place(glazed(shape, TONES[shape]), *spot(col, row), -0.12, turn=(col * 7 + row * 5) % 11 - 5))
        for k in range(right + near):
            x, y = spot(3, row)
            things.append(place(stud() if k < right else hoop(ivory('#f7efdc')), x + 0.92 + k * 0.42, y, scale=0.44))
    return things + [place(glazed('heart', '#ee86a0'), 0.45, -3.75, -0.5, turn=14), place(glazed('moon', '#45b7bd'), 4.4, -2.6, -0.5, turn=-24)]


art.cover(scene, table=felt('#2f4a4d'), look=(-0.35, -0.85, 0), distance=17, height=44, turn=-20, light=30, power=1.15, fstop=8, samples=80)


def badge():
    floor = holes(plank(9, 9, walnut(), 0.5, edge=0, corner=0, seed=4, spin=0), [(x, y) for x in (-1.5, -0.5, 0.5, 1.5) for y in (-1.5, -0.5, 0.5, 1.5)], r=0.45, deep=0.12, bowl=False, lip=0.03, inside=ebony())
    shown = {(-0.5, 0.5): 'circle', (0.5, 0.5): 'star', (-0.5, -0.5): 'triangle', (0.5, -0.5): 'square'}
    return [floor, *[place(glazed(shape, TONES[shape]), x, y, -0.12) for (x, y), shape in shown.items()]]


art.icon(badge, look=(0, 0, 0), distance=5, height=66, light=30, fstop=11)
