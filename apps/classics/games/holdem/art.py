"""Draws the pictures of Hold'em: blender/run games/holdem/art.py [walnut/* cover …] [--draft]

The cards are shared (kit/art/cards). Its own are the counters in five values,
the button that says who deals, the playing cloth and the table it lies on."""
from cupboard import *

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards'
VALUES = [5, 25, 100, 500, 2500]
R = 0.42
# The cloth is drawn as a square of this many cells. The page keeps its corners and stretches what is between.
WIDE = 10
CORNER = 3.0


# ---------- counters ----------


def wedge(middle, width, inner, outer):
    """A piece of a ring, `width` degrees wide."""
    a = np.radians(np.linspace(middle - width / 2, middle + width / 2, 14))
    return outline([(outer * math.cos(t), outer * math.sin(t)) for t in a] + [(inner * math.cos(t), inner * math.sin(t)) for t in a[::-1]])


def clay_chip(n, colour, spot, face, h=0.15):
    """Pressed clay with paler pieces let into its rim: more of them, the more it is worth."""
    many = [4, 6, 8, 3, 5][n]
    wide = [26, 18, 14, 50, 36][n]
    body = disc(R, h, clay(colour), edge=0.02, seed=n)
    spots = [extrude(wedge(k * 360 / many + 20, wide, 0.31, R + 0.002), h + 0.0015, clay(spot), edge=0.02) for k in range(many)]
    middle = [inlay(disc(0.245, 0.004, paper(face), edge=0), ring(0.245, 0.018) + ring(0.2, 0.01), ink(shade(colour, -0.2)), proud=0.001)]
    return [body, *spots, place(middle[0], 0, 0, h)]


def sewing_button(n, colour, _spot, _face, h=0.16):
    """A wooden button from the sewing box, painted. Its holes tell it from the next."""
    body = disc(R, h, painted(colour), edge=0.06, rim=0.07, dish=0.045, seed=n)
    where = [
        [(-0.09, 0), (0.09, 0)], [(-0.085, -0.085), (0.085, -0.085), (-0.085, 0.085), (0.085, 0.085)], [(0, 0.11), (-0.095, -0.055), (0.095, -0.055)],
        [(-0.15, 0), (0, 0), (0.15, 0)], [(0, 0)],
    ][n]
    r = 0.12 if n == 4 else 0.042
    return cut(body, *[place(disc(r, 0.5, None, edge=0), x, y, -0.1) for x, y in where], inside=painted(shade(colour, -0.35)))


def band(h, metal, seed=0):
    """The metal round a coin of height h."""
    return lathe([(R - 0.045, 0.0), (R, 0.0, 0.02), (R, h - 0.005, 0.03), (R - 0.045, h - 0.005, 0.015)], metal, seed=seed)


def stone_coin(n, stone_, line_, _face, h=0.14):
    """A polished stone in a metal band, with a star of as many points as it is worth more."""
    mark = [circle(0.07), star(2, 0.21, 0.32), star(3, 0.21, 0.36), star(4, 0.23, 0.4), star(6, 0.24, 0.5)][n]
    body = inlay(disc(R - 0.03, h, stone_, edge=0.03, seed=n), mark, line_)
    return [body, band(h, line_, n)]


def dealer(plate, rim, mark):
    """The button: larger than a counter, and the only one with a letter."""
    if not rim:
        return inlay(disc(R, 0.13, plate, edge=0.05, rim=0.035), letter('D', 0.44), mark, z=0.13)
    return [inlay(disc(R - 0.03, 0.14, plate, edge=0.02), letter('D', 0.44), mark), band(0.14, rim)]


# ---------- the cloth ----------


def round_line(inset, width):
    """A line that follows the edge of the cloth."""
    side = WIDE - 2 * inset
    return rect(side, side, CORNER - inset, n=24) + rect(side - 2 * width, side - 2 * width, CORNER - inset - width, n=24)


def rail_table(cloth, rail, line_, stripe):
    """Cloth sunk in a padded rail, with a metal line where they meet."""
    size = WIDE - 0.1
    pad = cut(slab(rect(size, size, CORNER, n=24), 0.5, rail, edge=0.3, foot=0, steps=9), slab(rect(size - 1.5, size - 1.5, CORNER - 0.75, n=24), 2, None, edge=0))
    ground = slab(rect(size - 0.2, size - 0.2, CORNER - 0.1, n=24), 0.1, cloth, edge=0, foot=0)
    trim = extrude(round_line(0.72, 0.12), 0.16, line_, edge=0.05, z=0.1)
    return [pad, inlay(ground, round_line(1.5, 0.035), stripe), trim]


def table_cloth(cloth, thread, band):
    """A soft cloth with a linen band and a sewn hem."""
    size = WIDE - 0.5
    ground = slab(rect(size, size, 1.1, n=20), 0.06, cloth, edge=0.025, foot=0)
    stitches = []
    side = size / 2 - 0.2
    corner = 0.9
    for k in range(4):
        for x in np.arange(-side + corner, side - corner + 0.01, 0.17):
            stitches.append(line([(x - 0.045, side), (x + 0.045, side)], 0.03).turn(k * 90))
        for a in np.arange(5, 90, 11):
            t = math.radians(a)
            m = np.array([side - corner + corner * math.cos(t), side - corner + corner * math.sin(t)])
            d = np.array([-math.sin(t), math.cos(t)]) * 0.045
            stitches.append(line([m - d, m + d], 0.03).turn(k * 90))
    sewn = Strokes([loop for one in stitches for loop in one.loops])
    ring_ = lambda inset, width: rect(size - 2 * inset, size - 2 * inset, 0.8, n=20) + rect(size - 2 * inset - 2 * width, size - 2 * inset - 2 * width, 0.8 - width, n=20)
    return [inlay(inlay(ground, ring_(0.5, 0.2), band, z=0.06), ring_(0.78, 0.05), band, z=0.06), extrude(sewn, 0.02, thread, edge=0, z=0.055)]


for s in art.skins(
    walnut=dict(
        name='Walnut and Baize', from_=['cards/classic'], show=['chip-100', 'spades-ace', 'chip-500'],
        colors={'table': '#2b1d15', 'ink': '#f7efe0', 'mark': '#ffd27a', 'on-mark': '#2a1c0a', 'last': '#e9b44c', 'good': '#a9e09a', 'bad': '#f28a72', 'plate': '#1c120c', 'cloth-ink': '#f3efdd'},
        chip=clay_chip, looks=[('#e9e1cf', '#8a4a34', '#f6efdd'), ('#b23a32', '#f1e7d2', '#f6efdd'), ('#2d5f8f', '#f1e7d2', '#f6efdd'), ('#26262b', '#d9a441', '#f3e3bd'), ('#6b3f86', '#f0c9d6', '#f6e6ee')],
        button=lambda: dealer(ivory(), None, ink('#5a2a1c')),
        cloth=lambda: rail_table(felt('#25614a'), leather('#5a3220'), brass(0.3), ink('#5f9a7c')),
        ground=lambda: plank(9, 9, walnut(0.1), 0.3, edge=0.01, corner=0, strips=5, seed=3, grain='y'),
    ),
    kitchen=dict(
        name='Kitchen Table', from_=['cards/four-colour'], show=['chip-25', 'diamonds-ace', 'chip-100'],
        colors={'table': '#e8cfa4', 'ink': '#33241a', 'mark': '#b8431f', 'on-mark': '#ffffff', 'last': '#d99a2b', 'good': '#1c6b3c', 'bad': '#b3301f', 'plate': '#fbf3e2', 'cloth-ink': '#2f2a2a'},
        chip=sewing_button, looks=[('#f4ead6', None, None), ('#e2643e', None, None), ('#2f86a8', None, None), ('#3f7d4c', None, None), ('#f0b63a', None, None)],
        button=lambda: dealer(glaze('#fbf7ec'), None, ink('#b8431f')),
        cloth=lambda: table_cloth(felt('#d3dfdb'), linen('#b8431f'), linen('#7fa9b0')),
        ground=lambda: plank(9, 9, pine(0.1), 0.3, edge=0.012, corner=0, strips=5, seed=8, grain='y'),
    ),
    midnight=dict(
        name='Midnight', from_=['cards/night'], show=['chip-100', 'hearts-ace', 'chip-2500'],
        colors={'table': '#12161f', 'ink': '#eef0f4', 'mark': '#8fd6c9', 'on-mark': '#0d2320', 'last': '#d9a64a', 'good': '#9fdf9f', 'bad': '#ff9a86', 'plate': '#0c1018', 'cloth-ink': '#e6e9f2'},
        chip=stone_coin, looks=[(marble_white(), steel(0.1), None), (jade('#4f9a76'), steel(0.1), None), (glaze('#b8432f', 0.15), steel(0.1), None), (marble_black(), gold(0.1), None), (glaze('#2f56a8', 0.2), gold(0.1), None)],
        button=lambda: dealer(lacquer('#17181d'), gold(0.1), ink('#f0cf7a')),
        cloth=lambda: rail_table(felt('#2b3557'), leather('#23201f'), steel(0.15), ink('#5d6a96')),
        ground=lambda: plank(9, 9, stained('#1d2636', 0.1), 0.3, edge=0.01, corner=0, strips=5, seed=6, grain='y'),
    ),
):
    for n, value in enumerate(VALUES):
        s.sprite(f'chip-{value}', lambda: s.chip(n, *s.looks[n]), f'The counter worth {value} points, seen from above and a little from the front, so that it can be stacked: each lies 11 % higher than the one below', px=112, camera='stand', tilt=52, foot=0.42)
    s.sprite('button', s.button, 'The button: it lies before whoever deals this hand', px=112, camera='stand', tilt=52, foot=0.44)
    s.picture('cloth', s.cloth, 'The playing cloth. The outer third on each side is its edge and keeps its shape; the middle is stretched to fit', size=(WIDE, WIDE), px=840, quality=74)
    s.picture('table', s.ground, 'The table under the cloth, behind everything', size=(8, 8), px=900, quality=66)


# ---------- the pictures of the game ----------


def one(name):
    return sheet(1.26, 1.76, card(), corner=0.09, h=0.014, face=picture(CARDS / 'classic' / f'{name}.webp'))


CLAY = [('#e9e1cf', '#8a4a34', '#f6efdd'), ('#b23a32', '#f1e7d2', '#f6efdd'), ('#2d5f8f', '#f1e7d2', '#f6efdd'), ('#26262b', '#d9a441', '#f3e3bd')]


def stack(n, x, y, many):
    """Counters as a hand puts them down: none quite above the other."""
    luck = chance('stack', n, x)
    out = []
    for k in range(many):
        chip = clay_chip(n, *CLAY[n], h=0.105)
        dx, dy = luck.uniform(-0.018, 0.018, 2)
        turn = luck.uniform(0, 360)
        out += [place(part, x + dx, y + dy, k * 0.107 + part.location.z, turn=turn, scale=0.93) for part in chip]
    return out


def table():
    """The moment before the last bet: two kings in hand, one more on the table."""
    board = ['hearts-king', 'spades-10', 'diamonds-4', 'clubs-queen']
    out = [place(one(name), -2.35 + n * 1.42, 1.75 + [0, 0.05, -0.03, 0.03][n], 0, turn=[1.5, -1, 0.5, -2.5][n], vary=0) for n, name in enumerate(board)]
    out += [place(one('spades-king'), -1.0, -1.05, 0.0, turn=10, vary=0), place(one('clubs-king'), -0.28, -1.15, 0.016, turn=-7, vary=0)]
    out += stack(1, 1.35, -0.75, 7) + stack(2, 2.15, -0.45, 5) + stack(3, 1.75, 0.05, 3)
    out += stack(0, 0.72, 0.2, 1)
    button = dealer(ivory(), None, ink('#5a2a1c'))
    return [*out, place(button, -2.1, -0.6, 0, turn=12)]


art.cover(table, look=(-0.2, 0.36, 0.1), distance=12.9, height=46, turn=-7, lens=75, fstop=5.6, focus=(-0.4, -0.7, 0.1), table=felt('#25614a'))
# Small, only this can be read: two aces, and a stack to play for.
art.icon(
    lambda: [place(one('spades-ace'), -0.5, 0.35, 0, turn=11, vary=0), place(one('hearts-ace'), 0.32, 0.28, 0.016, turn=-9, vary=0), *stack(1, 0.74, -0.66, 5), *stack(3, -0.32, -0.92, 3)],
    look=(0, -0.1, 0.1), distance=6.6, height=55, turn=-6, lens=85, fstop=9, table=felt('#25614a'),
)
