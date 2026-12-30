"""Draws the pictures of Oh Well: blender/run games/oh-hell/art.py [river/* cover …] [--draft]

The cards are shared (kit/art/cards). Its own are the table, and three small
things that count tricks: one taken, one still to take, one missed. They are
told apart by their shape alone: solid, a ring, a cross."""
from cupboard import *

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards/classic'


# ---------- a table with a river through it ----------


def bank(side, wide, long, seed):
    """One edge of the river, from the bottom to the top: the bark side of a slab."""
    luck = chance('bank', seed)
    waves = [(luck.uniform(0.7, 1.0) * high, turns, luck.uniform(0, 6.3)) for high, turns in ((0.07, 1.9), (0.035, 5.3), (0.012, 13.0))]
    ys = np.linspace(-long / 2, long / 2, 160)
    return [(1.05 * math.sin(y * 2 * math.pi / 9.5 + 0.5) + side * wide / 2 + sum(h * math.sin(y * t + p) for h, t, p in waves), float(y)) for y in ys]


def river_table(across=8.4, long=8.4, wide=1.75, grain='y'):
    """Two slabs of walnut with their natural edge, and dark resin poured between them: it is lighter at the banks, where it is shallow."""
    out = [plank(across, long, lacquer('#2d7484'), 0.2, edge=0, corner=0, seed=4)]
    for side in (-1, 1):
        edge = bank(side, wide, long, side)
        far = side * (across / 2 + 1.2)
        half = lambda more, z, wood: place(slab(outline([(x - side * more, y) for x, y in edge] + [(far, long / 2), (far, -long / 2)]), 0.1, wood, edge=0, foot=0, seed=11 + side, grain=grain), 0, 0, z - 0.1, vary=0)
        # What is left of the bark is a dark line in the resin.
        out += [half(0.05, 0.0014, ebony(0.2)), half(0, 0.002, walnut(0.25))]
    left, right = (bank(side, wide, long, side) for side in (-1, 1))
    for n in range(9):
        inset = 0.07 + 0.065 * n
        out.append(place(slab(outline([(x + inset, y) for x, y in left] + [(x - inset, y) for x, y in reversed(right)]), 0.1, lacquer(blend('#2d7484', '#143f4c', (n + 1) / 9)), edge=0, foot=0, seed=1), 0, 0, 0.00012 * (n + 1) - 0.1, vary=0))
    return out


def twigs(wood, seed=0):
    """Two sticks across each other."""
    rod = lambda k: lathe([(0.03, 0), (0.075, 0.03, 0.02), (0.085, 0.45), (0.07, 0.8, 0.02), (0.03, 0.86)], wood, seed=f'{seed}/{k}')
    return [lay(rod(k), z=k * 0.1, turn=turn) for k, turn in enumerate((45, -45))]


# ---------- a jetty, and what floats beside it ----------


def jetty(across=8.4, long=8.4, boards=9):
    """Painted boards with the water between them."""
    wide = across / boards
    return [plank(across, long, lacquer('#7fb9cb'), 0.1, edge=0, corner=0)] + [
        place(plank(wide - 0.024, long + 0.2, painted('#dde5e1'), 0.12, edge=0.025, corner=0, seed=n, grain='y'), (n - (boards - 1) / 2) * wide, 0, 0.04, vary=0) for n in range(boards)]


def boat(colour):
    """A boat folded from a square of paper, seen from its side."""
    paper_ = paper(colour)
    L, B, H, up = 0.46, 0.1, 0.2, 0.44
    hull = lambda s: [(-L, 0, H + 0.1), (L, 0, H + 0.1), (0.27, s * 0.03, 0), (-0.27, s * 0.03, 0), (0, s * B, H)]
    points, faces = [], []
    for s in (-1, 1):
        n = len(points)
        points += hull(s)
        faces += [[n, n + 3, n + 4], [n + 3, n + 2, n + 4], [n + 2, n + 1, n + 4]]
    n = len(points)
    points += [(-0.21, 0, H - 0.04), (0.21, 0, H - 0.04), (0, 0, up + 0.13), (0, -0.05, H), (0, 0.05, H)]
    faces += [[n, n + 3, n + 2], [n + 3, n + 1, n + 2], [n, n + 2, n + 4], [n + 4, n + 2, n + 1]]
    return solid(points, faces, paper_, smooth=5)


def buoy(light, dark):
    """A ring to throw to whoever falls in."""
    arc = lambda r, a: [(r * math.cos(math.radians(t)), r * math.sin(math.radians(t))) for t in np.linspace(a - 21, a + 21, 12)]
    bands = [extrude(outline(arc(0.425, a) + arc(0.195, a)[::-1]), 0.2, dark, edge=0.08) for a in (45, 135, 225, 315)]
    return [extrude(ring(0.42, 0.22), 0.19, light, edge=0.09), *bands]


def oars(wood, blade, seed=0):
    """Two oars across each other."""
    def oar(k):
        shaft = lathe([(0.03, 0), (0.042, 0.02, 0.01), (0.04, 0.6), (0.03, 0.62)], wood, seed=f'{seed}/{k}')
        flat = lathe([(0.02, 0.52), (0.1, 0.62, 0.05), (0.12, 0.8, 0.05), (0.085, 0.92, 0.04), (0.0, 0.93)], blade, seed=f'{seed}/{k}')
        return join(shaft, flat)
    return [lay(oar(k), z=k * 0.07, turn=turn) for k, turn in enumerate((38, -38))]


for s in art.skins(
    river=dict(
        name='River Table', from_=['cards/classic'], show=['taken', 'spades-ace'],
        colors={'table': '#3a271b', 'ink': '#f6eddd', 'water': '#2f7f95', 'mark': '#ffd76a', 'on-mark': '#2a2310', 'last': '#e9b44c', 'good': '#b5e59a', 'bad': '#ff9a84', 'panel': '#2f1f15', 'key': '#6d5644', 'clubs': '#23262e', 'diamonds': '#c8322b'},
        taken=lambda: pebble_shape(0.84, 0.7, 0.36, marble_white('#8d9aa3'), 3), wanted=lambda: extrude(ring(0.4, 0.13), 0.09, brass(0.1), edge=0.035), off=lambda: twigs(stained('#d8573a')),
        top=lambda: river_table(), camera='top',
    ),
    regatta=dict(
        name='Regatta', from_=['cards/four-colour'], show=['taken', 'hearts-queen'],
        colors={'table': '#dfe6e2', 'ink': '#20313d', 'water': '#5aa5c8', 'mark': '#c2410c', 'on-mark': '#ffffff', 'last': '#d99a2b', 'good': '#17693c', 'bad': '#b3261e', 'panel': '#f8faf7', 'key': '#ffffff', 'clubs': '#1f9d57', 'diamonds': '#2374e1'},
        taken=lambda: boat('#2b72b8'), wanted=lambda: buoy(painted('#fbfaf5'), painted('#e0532f')), off=lambda: oars(painted('#3a4a57'), painted('#c2352b')),
        top=jetty, camera='stand',
    ),
):
    looks = dict(camera=s.camera, size=(1, 1), foot=0.24) if s.camera == 'stand' else dict(camera='top')
    s.sprite('taken', s.taken, 'A trick taken, one of those you bid: something solid, 1 × 1. It is seen at 16 to 24 px', px=96, **looks)
    s.sprite('to-take', s.wanted, 'A trick you bid and do not have yet: a ring, 1 × 1', px=96)
    s.sprite('missed', s.off, 'A trick too many, and a hand where you missed your bid: a cross, 1 × 1', px=96)
    s.picture('table', s.top, 'The table under everything. A tall screen shows its middle, a wide one all but its upper and lower edge', size=(8, 8), quality=62)


# ---------- the pictures of the game ----------


def one(name, x, y, z, turn):
    """A card of the shared pack."""
    return place(sheet(1.26, 1.76, card(), corner=0.09, h=0.012, face=picture(CARDS / f'{name}.webp')), x, y, z, turn=turn, vary=0)


def scene():
    """A paper boat on the river, a trick on one bank, and on the other what was bid: two taken, one still to take."""
    stones = [place(pebble_shape(0.84, 0.7, 0.36, marble_white('#8d9aa3'), n), x, y, 0, turn=n * 70, scale=0.78) for n, (x, y) in enumerate(((1.5, -1.75), (2.12, -1.2)))]
    return [
        place(boat('#ffa25e'), 0.0, -0.75, 0, turn=-32, scale=2.2),
        one('clubs-9', -1.55, 1.75, 0.01, 14), one('hearts-10', -2.5, 1.0, 0.024, -16), one('spades-ace', -1.75, 0.45, 0.04, 6),
        *stones, place(extrude(ring(0.4, 0.13), 0.09, brass(0.1), edge=0.035), 2.65, -0.55, 0, scale=0.86),
        *[one('back', 3.1 + k % 2 * 0.03, 1.25 - k % 3 * 0.02, 0.01 + k * 0.014, k % 4 - 14) for k in range(9)],
    ]


top = lambda: river_table(30, 30, 2.7)
art.cover(scene, look=(0.3, 0.1, 0.1), distance=12.6, height=48, turn=-8, lens=66, fstop=11, focus=(-0.1, -0.7, 0.4), light=40, table=top())
art.icon(
    lambda: [place(boat('#ffa25e'), 0.35, -0.35, 0, turn=-32, scale=2.3), one('spades-ace', -1.05, 0.75, 0.01, 12)],
    look=(-0.05, 0.1, 0.25), distance=7.6, height=42, turn=-8, lens=80, fstop=9, light=40, table=top(),
)
