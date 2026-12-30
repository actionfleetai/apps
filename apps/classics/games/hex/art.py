"""Draws the pictures of Hex: blender/run games/hex/art.py [kiln/* cover …] [--draft]

A board is tiles in a frame. Between the tiles and the frame runs a band in the
two sides' colours, with a sign for each: rings for dark, beads for light. The
rhombus lies on its long side; view.tsx turns it for a phone by swapping across and
down, which leaves the light where it is. view.tsx has the same measures."""
from cupboard import *

art = Art(__file__)

HIGH = math.sqrt(3) / 2
# From the middle of an outer tile: to the end of the band, and to the end of the frame.
BAND, FRAME = 0.84, 0.96
# The same at a sharp corner, which is cut off.
TIP, TIP_FRAME = 0.8, 0.92
POINT, POINT_FRAME = 0.88, 1.0


def hexagon(r):
    """A corner at the top."""
    return outline([(r * math.cos(math.radians(a)), r * math.sin(math.radians(a))) for a in range(30, 390, 60)])


def within(*walls):
    """The figure that is left of a large square: each wall is (nx, ny, how far from the middle)."""
    shape = [(-40, -40), (40, -40), (40, 40), (-40, 40)]
    for nx, ny, far in walls:
        over = [x * nx + y * ny - far for x, y in shape]
        left = []
        for k, (p, a) in enumerate(zip(shape, over)):
            q, b = shape[(k + 1) % len(shape)], over[(k + 1) % len(shape)]
            if a <= 0:
                left.append(p)
            if a * b < 0:
                left.append(tuple(u + (v - u) * a / (a - b) for u, v in zip(p, q)))
        shape = left
    return shape


class Rhombus:
    def __init__(self, n):
        w, h = 1.5 * (n - 1) / 2, HIGH * (n - 1) / 2
        self.cells = [(c + r / 2 - w, h - r * HIGH) for r in range(n) for c in range(n)]
        self.size, self.middle = (2 * (w + TIP_FRAME), 2 * (h + FRAME)), (0, 0)
        # Its sides, each with the way out: top, right, bottom, left.
        ways = [(0, 1), (HIGH, 0.5), (0, -1), (-HIGH, -0.5)]
        # Their corners: sharp at the left above and the right below, blunt at the other two.
        corners = [(-w, h), (n - 1 - w, h), (w, -h), (w - n + 1, -h)]
        self.walls = lambda side, tip: [(*way, h + side) for way in ways] + [(1, 0, w + tip), (-1, 0, w + tip)]
        self.wedges = [(corners[k], corners[(k + 1) % 4]) for k in range(4)]
        self.owner = [0, 1, 0, 1]
        # Between every two tiles of a side.
        top = [(c + 0.5 - w, h + 0.55) for c in range(n - 1)]
        right = [(n - 1 - w + (r + 0.5) / 2 + 0.55 * HIGH, h - (r + 0.5) * HIGH + 0.275) for r in range(n - 1)]
        self.signs = [top, right, [(-x, -y) for x, y in top], [(-x, -y) for x, y in right]]
        self.frames = (FRAME, TIP_FRAME)
        self.bands = (BAND, TIP)


class Triangle:
    def __init__(self, n):
        wide, tall = n - 1, HIGH * (n - 1)
        low, high = -tall / 3, 2 * tall / 3
        inner = tall / 3
        self.cells = [(c + r / 2 - wide / 2, low + r * HIGH) for r in range(n) for c in range(n - r)]
        self.size = (wide + 2 * (FRAME + POINT_FRAME) / 2 / HIGH, tall + FRAME + POINT_FRAME)
        self.middle = (0, (high + POINT_FRAME + low - FRAME) / 2)
        ways = [(0, -1), (HIGH, 0.5), (-HIGH, 0.5)]
        corners = [(-wide / 2, low), (wide / 2, low), (0, high)]
        self.walls = lambda side, tip: [(*way, inner + side) for way in ways] + [(x / high, y / high, high + tip) for x, y in corners]
        self.wedges = [(corners[k], corners[(k + 1) % 3]) for k in range(3)]
        self.owner = [2, 2, 2]
        base = [(c - wide / 2 + 0.5, low - 0.55) for c in range(n - 1)]
        spin = lambda p, a: (p[0] * math.cos(a) - p[1] * math.sin(a), p[0] * math.sin(a) + p[1] * math.cos(a))
        self.signs = [[spin(p, 2 * math.pi / 3 * k) for p in base] for k in range(3)]
        self.frames = (FRAME, POINT_FRAME)
        self.bands = (BAND, POINT)


def board(shape, s, seed):
    """Tiles, a band for each side, its signs, and the frame about it all."""
    tiles = [s.tile(k) for k in range(5)]
    luck = chance('tiles', seed)
    things = [place(tiles[luck.integers(5)], x, y, -0.2, turn=60 * luck.integers(6)) for x, y in shape.cells]
    outer = slab(outline(within(*shape.walls(*shape.frames))), 0.5, s.wood, edge=0.05, seed=seed, grain='x')
    hollow = slab(outline(within(*shape.walls(*shape.bands))), 0.5, ink('#17120e'), edge=0, foot=0)
    things.append(place(cut(outer, place(hollow, 0, 0, 0.14)), 0, 0, -0.44))
    # What shows between the tiles.
    things.append(place(slab(outline(within(*shape.walls(0.27, 0.2))), 0.2, s.grout, edge=0, foot=0), 0, 0, -0.26))
    bands = (s.dark, s.light, s.both)
    ring_, bead = extrude(ring(0.1, 0.045), 0.05, s.on_dark, edge=0.012), disc(0.1, 0.05, s.on_light, edge=0.02)
    ring_both, bead_both = extrude(ring(0.1, 0.045), 0.05, s.dark, edge=0.012), disc(0.1, 0.05, s.light, edge=0.02)
    for k, ((ax, ay), (bx, by)) in enumerate(shape.wedges):
        # Only what is between the two lines from the middle to the corners.
        la, lb = math.hypot(ax, ay), math.hypot(bx, by)
        turn = 1 if ax * by - ay * bx > 0 else -1
        lines = [(turn * ay / la, -turn * ax / la, -0.006), (-turn * by / lb, turn * bx / lb, -0.006)]
        figure_ = within(*shape.walls(shape.bands[0] - 0.012, shape.bands[1] - 0.012), *lines)
        who = shape.owner[k]
        things.append(place(slab(outline(figure_), 0.2, bands[who], edge=0.03, foot=0, seed=f'{seed}{k}'), 0, 0, -0.27))
        for n, (x, y) in enumerate(shape.signs[k]):
            sign = (ring_, bead)[who] if who < 2 else (ring_both, bead_both)[n % 2]
            things.append(place(sign, x, y, -0.085))
    return things


# ---------- fired clay ----------


def clay_tile(material):
    return lambda k: slab(hexagon(0.562), 0.2, material, edge=0.055, seed=f'tile{k}')


def button(material, inside, sign):
    """A glazed button, with its sign let in."""
    return inlay(disc(0.4, 0.17, material, edge=0.07), sign, inside)


# ---------- a honeycomb ----------


def cell_of_wax(k):
    wax_, honey = glaze('#d98f1f'), glaze('#efb443')
    return engrave(slab(hexagon(0.572), 0.2, wax_, edge=0.03, seed=f'wax{k}'), hexagon(0.475), 0.045, honey)


def bee():
    """Seen from above, on its way up."""
    black, amber, wing = glaze('#2a1d16'), glaze('#f3b22e'), glaze('#dfe9ee')
    # A round body in rings, turned on a lathe and laid down.
    cuts = [-1, -0.55, -0.2, 0.15, 0.5, 1]
    rings = []
    for k, (low, high) in enumerate(zip(cuts, cuts[1:])):
        a = np.linspace(math.asin(low), math.asin(high), 24)
        rings.append(place(lathe(list(zip(0.27 * np.cos(a), 0.37 * np.sin(a))), (black, amber)[k % 2], k), 0, -0.05, 0.27, tilt=90))
    wings = [place(extrude(circle(0.17).scale(0.75, 1.2), 0.03, wing, edge=0.014), side * 0.25, 0.06, 0.36, turn=side * -58, roll=side * 14) for side in (-1, 1)]
    return join(*rings, place(sphere(0.15, black), 0, 0.28, 0.08), *wings)


def daisy():
    white, yolk = glaze('#fffaf0'), glaze('#f0a51e')
    leaf = extrude(circle(0.1).scale(1, 1.75), 0.06, white, edge=0.025)
    leaves = [place(leaf, 0.255 * math.sin(a), 0.255 * math.cos(a), 0.02 + 0.012 * (k % 2), turn=-math.degrees(a), tilt=-6) for k, a in enumerate(np.arange(9) * 2 * math.pi / 9)]
    return join(*leaves, disc(0.3, 0.05, white, edge=0.02), place(stone(0.125, 0.12, yolk), 0, 0, 0.03))


KILN = dict(
    name='Kiln', show=['dark', 'light'],
    colors={'table': '#33433f', 'ink': '#f6efe0', 'mark': '#ffcf6b', 'last': '#ffb52e', 'good': '#ffd45e', 'bad': '#ef8a7a', 'dark': '#28345c', 'light': '#fbf0d8'},
    tile=clay_tile(glaze('#a3bfae', speckle=0.25)), wood=walnut(), grout=clay('#4f5f55'), dark=glaze('#28345c'), light=glaze('#f8ecd2'), both=glaze('#5f8577'), on_dark=glaze('#f8ecd2'), on_light=glaze('#d2773a'),
    fine=70, stones=lambda s: (button(s.dark, s.on_dark, ring(0.2, 0.06)), button(s.light, s.on_light, circle(0.1))),
)
HONEY = dict(
    name='Honeycomb', show=['dark', 'light'],
    colors={'table': '#f8e6bd', 'ink': '#3d2a1c', 'mark': '#a8430f', 'last': '#a5cf6e', 'good': '#d23c1e', 'bad': '#b8321d', 'dark': '#2f2019', 'light': '#fffaf0'},
    tile=cell_of_wax, wood=painted('#8fae6c'), grout=clay('#8a4d12'), dark=glaze('#33231b'), light=glaze('#fff8ea'), both=glaze('#b9691a'), on_dark=glaze('#f3b22e'), on_light=glaze('#f0a51e'),
    fine=50, stones=lambda s: (bee(), daisy()),
)

for s in art.skins(kiln=KILN, honey=HONEY):
    for name, thing in zip(('dark', 'light'), s.stones(s)):
        s.sprite(name, thing, f'The {name} stone, seen from above: it has another sign than the other side’s, not only another colour', samples=64)
    # Eight large boards to a skin: they have to be small files, and wax has more in it than clay.
    for n in (7, 9, 11, 13):
        for name, kind, about in ((f'hex-{n}', Rhombus, f'The rhombus of {n} × {n} cells, on its long side'), (f'y-{n}', Triangle, f'The triangle with {n} cells to a side')):
            shape = kind(n)
            s.picture(name, lambda: board(shape, s, name), f'{about}. Each cell is a six-sided tile 1 wide; the frame ends {FRAME} from the middle of the outer cells', size=shape.size, middle=shape.middle, px=min(1200, round(max(shape.size) * {7: 90, 9: 80}.get(n, 70))), quality=s.fine)


# ---------- the pictures of the game ----------


def scene(n, rows):
    """A game half played: a row for each row of the board, x dark and o light."""
    shape, s = Rhombus(n), Look()
    dark, light = s.stones(s)
    luck = chance('scene')
    stones = [place(dark if one == 'x' else light, x + luck.uniform(-0.03, 0.03), y + luck.uniform(-0.03, 0.03), 0, turn=luck.uniform(0, 360)) for one, (x, y) in zip(''.join(rows), shape.cells) if one != '.']
    return board(shape, s, 'cover') + stones


class Look:
    """The first skin's materials, by name."""

    def __getattr__(self, name):
        return KILN[name]


GAME = ['....x..', '..o.x..', '...xoo.', '.oxo...', '..xo.x.', '.ox....', '.x..o..']
art.cover(lambda: scene(7, GAME), look=(-0.3, 0.1, 0), distance=11.5, height=36, turn=-20, lens=70, fstop=6, focus=(-0.6, -0.6, 0.1), table=linen('#b98f63'))
art.icon(lambda: scene(7, GAME), look=(-0.75, -0.1, 0), distance=4.6, height=50, turn=-20, fstop=9, table=linen('#b98f63'))
