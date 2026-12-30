"""Draws the pictures of FreeCell: blender/run games/freecell/art.py [linen/* cover …] [--draft]

The cards are shared (kit/art/cards). Its own are the three table tops, the marks
in the empty places, and the cover with its walnut tray of four cells."""
import numpy as np

from cupboard import *
from workshop import studio

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards'
SUITS = ['clubs', 'diamonds', 'hearts', 'spades']
TABLE = 1200


# ---------- the tables ----------


def lit(things, samples, near=1.1, far=0.68, at=(-0.25, -0.35), reach=1.6):
    """A table 12 cells across, seen from above, with the light coming in at the upper left."""
    picture = studio.shoot(things, (12, 12), (TABLE, TABLE), shadow=0, samples=samples)
    x, y = np.meshgrid(np.linspace(-1, 1, TABLE), np.linspace(-1, 1, TABLE))
    d = np.clip(np.hypot(x - at[0], y - at[1]) / reach, 0, 1)[..., None]
    picture[..., :3] *= near + (far - near) * d * d * (3 - 2 * d)
    return picture


def round_about(half, step=0.05):
    """Points along a square, `half` from the middle, `step` apart."""
    n = np.arange(-half, half + 1e-6, step)
    return [[(x, half) for x in n], [(half, -x) for x in n], [(-x, -half) for x in n], [(-half, x) for x in n]]


def stitched():
    """Indigo linen, with a border of white running stitches as they mend and quilt with in Japan."""
    cloth = plank(12.2, 12.2, linen('#31567a'), 0.2, edge=0, corner=0, grain='z', spin=0)
    thread = Strokes([])

    def sew(points, long=3, skip=2, width=0.034):
        nonlocal thread
        for n in range(0, len(points) - long, long + skip):
            thread += line(points[n:n + long + 1], width)

    # Close to the edge: what is written on the table must not lie on a seam.
    for half in (5.94, 5.8):
        for side in round_about(half):
            sew(side)
    for k in range(-31, 32):
        for x, y in ((k * 0.18, 5.87), (k * 0.18, -5.87), (5.87, k * 0.18), (-5.87, k * 0.18)):
            for way in (1, -1):
                thread += line([(x - 0.04, y - 0.04 * way), (x + 0.04, y + 0.04 * way)], 0.024)
    return lit([cloth, extrude(thread, 0.02, paper('#dfe6ea'), edge=0.006)], 32)


def tooled():
    """The top of a writing desk: oxblood leather with lines and stars pressed in gold."""
    hide = plank(12.2, 12.2, leather('#5a211d'), 0.2, edge=0, corner=0)
    lines = [rect(2 * a, 2 * a, 0.05) + rect(2 * a - 2 * w, 2 * a - 2 * w, 0.05) for a, w in ((5.95, 0.045), (5.78, 0.018))]
    bits = None
    for k in range(-26, 27):
        for x, y in ((k * 0.215, 5.86), (k * 0.215, -5.86), (5.86, k * 0.215), (-5.86, k * 0.215)):
            one = star(4, 0.07, 0.4).move(x, y) if k % 2 else ring(0.04, 0.02).move(x, y)
            bits = one if bits is None else bits + one
    return lit([hide, *(extrude(one, 0.004, gold(0.4), edge=0) for one in [*lines, bits])], 48)


def boards():
    """Dark boards under a lamp, with a fine line and stars of brass let in."""
    top = plank(12.2, 12.2, stained('#5c3e2b', 0.2), 0.2, edge=0.012, corner=0, strips=5, grain='y')
    inlaid = rect(11.71, 11.71, 0.3) + rect(11.65, 11.65, 0.27)
    stars = None
    for k in range(-5, 6):
        for x, y in ((k, 5.84), (k, -5.84), (5.84, k), (-5.84, k)):
            one = star(4, 0.12 if k % 2 == 0 else 0.07, 0.36).move(x, y)
            stars = one if stars is None else stars + one
    return lit([top, extrude(inlaid, 0.004, brass(), edge=0), extrude(stars, 0.006, brass(), edge=0)], 40, near=1.0, far=0.45, at=(0, -0.2), reach=1.4)


# ---------- the marks in the empty places ----------


def suit_of(suit, pack, size=0.8):
    return svg(CARDS / 'source' / pack / f'{suit}.svg', size, size)


for s in art.skins(
    linen=dict(
        name='Blue linen', from_=['cards/four-colour'], show=['spades-ace', 'diamonds-9', 'clubs-queen'],
        colors={'table': '#27465f', 'ink': '#f3f1ea', 'mark': '#ffd76a', 'on-mark': '#2a2310', 'last': '#e9b44c', 'good': '#a5e08c', 'bad': '#f39a8b'},
        table=stitched, pack='four-colour', mark=paper('#e4eaee'), quality=52,
    ),
    study=dict(
        name='Study', from_=['cards/classic'], show=['spades-ace', 'hearts-queen', 'back'],
        colors={'table': '#4c1f1b', 'ink': '#f8ecd9', 'mark': '#ffd76a', 'on-mark': '#2b1c0c', 'last': '#e0b050', 'good': '#b9dba2', 'bad': '#f5a08c'},
        table=tooled, pack='classic', mark=gold(0.4), quality=66,
    ),
    night=dict(
        name='Night', from_=['cards/night'], show=['spades-queen', 'hearts-king', 'back'],
        colors={'table': '#231c1a', 'ink': '#f5eee4', 'mark': '#ffc46b', 'on-mark': '#2b1c0c', 'last': '#c9994f', 'good': '#8fd9a8', 'bad': '#f0907f'},
        table=boards, pack='night', mark=brass(), quality=78,
    ),
):
    for suit in SUITS:
        s.sprite(f'home-{suit}', lambda: extrude(suit_of(suit, s.pack), 0.03, s.mark, edge=0.01), f'The mark in the empty foundation of {suit}, seen from above', px=128, shadow=0.6)
    s.sprite('cell', lambda: extrude(ring(0.17, 0.05), 0.03, s.mark, edge=0.01), 'The mark in an empty free cell: any card may lie here', px=128, shadow=0.6)
    if s.wants('table'):
        save(s.table(), s.folder / 'table.webp', s.quality)
    s.file('table', 'The table from above, behind everything. A phone shows its middle from top to bottom, a wide screen from side to side: keep all but the edge plain', (TABLE, TABLE))


# ---------- the pictures of the game ----------


def cloth():
    """The linen under the tray, whose floor would show through it if they were level."""
    return place(plank(60, 60, linen('#31567a'), 0.2, edge=0, corner=0, grain='z', spin=0), z=-0.12, vary=0)


def one(name, pack='four-colour'):
    """A card of a shared pack."""
    return sheet(1.26, 1.76, card(), corner=0.09, h=0.014, face=picture(CARDS / pack / f'{name}.webp'))


def cells(cols, rows, lining):
    """A walnut tray with a well for a card in each of its cells."""
    w, d, wall = 1.42, 1.92, 0.16
    wide, deep = cols * w + (cols - 1) * wall, rows * d + (rows - 1) * wall
    parts = [tray(wide, deep, walnut(), 0.2, 0.3, lining)]
    for c in range(1, cols):
        parts.append(place(rounded_box(wall, deep + 0.02, 0.17, 0.03, walnut(), grain='y', seed=c), -wide / 2 + c * (w + wall) - wall / 2, 0, 0))
    for r in range(1, rows):
        parts.append(place(rounded_box(wide + 0.02, wall, 0.17, 0.03, walnut(), seed=r + 9), 0, -deep / 2 + r * (d + wall) - wall / 2, 0))
    return parts, [(-wide / 2 + w / 2 + c * (w + wall), deep / 2 - d / 2 - r * (d + wall)) for r in range(rows) for c in range(cols)]


def column(names, x, y, turn=0.0, step=0.5):
    """Cards laid down a column, each on the lower part of the one before it."""
    out = []
    for n, name in enumerate(names):
        a = turn + ((n * 5) % 4 - 1.5) * 0.7
        out.append(place(one(name), x + ((n * 3) % 4 - 1.5) * 0.012, y - n * step, 0.012 + n * 0.017, turn=a, tilt=1.6, vary=0))
    return out


def scene():
    """A run from the king down, and the tray above it with two of its four cells free."""
    wood, wells = cells(4, 1, felt('#23415a'))
    (ax, ay), (bx, by) = wells[0], wells[2]
    return [
        *(place(part, 0, 2.45, 0, vary=0) if part is wood[0] else place(part, part.location.x, part.location.y + 2.45, part.location.z, vary=0) for part in wood),
        place(one('spades-9'), ax + 0.03, ay + 2.45, 0.01, turn=2, vary=0), place(one('diamonds-queen'), bx - 0.02, by + 2.46, 0.01, turn=-1.5, vary=0),
        *column(['spades-king', 'hearts-queen', 'clubs-jack', 'diamonds-10'], 0.2, 0.05),
        *column(['diamonds-5', 'spades-queen', 'clubs-8'], -1.42, 0.0),
        *column(['clubs-4', 'hearts-7'], 1.82, 0.02),
        *column(['hearts-3', 'clubs-9', 'diamonds-king', 'spades-6'], -3.04, 0.03),
        *column(['diamonds-jack', 'spades-2', 'clubs-6'], 3.44, 0.0),
    ]


art.cover(scene, look=(0.1, 0.55, 0), distance=15, height=50, turn=-9, lens=72, fstop=5, light=48, focus=(0.2, -0.6, 0.1), table=cloth())


def four():
    """Four cells, and one of them taken."""
    wood, wells = cells(2, 2, felt('#23415a'))
    x, y = wells[2]
    return [*wood, place(one('hearts-ace'), x + 0.02, y, 0.02, turn=-3, vary=0)]


art.icon(four, look=(0, 0, 0), distance=10.6, height=70, turn=-5, lens=85, fstop=10, light=48, table=cloth())
