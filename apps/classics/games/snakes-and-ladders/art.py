"""Draws the pictures of Snakes and Ladders: blender/run games/snakes-and-ladders/art.py [painted/* cover …] [--draft]

A painted Indian board with turned wooden snakes and brass ladders, and the same
made of cut paper. view.tsx lays every snake and ladder out of small parts, so
those are seen straight from above; the light on what it turns is even all round."""
import tempfile

from cupboard import *
from PIL import Image, ImageDraw, ImageFilter

art = Art(__file__)

ROWS = 10
# Round the squares, as FRAME in view.tsx has it: above, right, below with the shelf, left.
TOP, SIDE, BELOW = 0.4, 0.4, 1.5
FACES = Path(tempfile.mkdtemp(prefix='snakes-'))


# ---------- a brush: the painted board is drawn flat, then laid under the lamp ----------


class Brush:
    """Draws in squares, y down, with (0, 0) at the top left square's corner."""

    def __init__(self, cols, scale, ground):
        self.cols, self.scale = cols, scale
        self.size = (cols + 2 * SIDE, ROWS + TOP + BELOW)
        self.image = Image.new('RGB', tuple(round(side * scale) for side in self.size), ground)
        self.pen = ImageDraw.Draw(self.image)

    def spot(self, points):
        return [((x + SIDE) * self.scale, (y + TOP) * self.scale) for x, y in points]

    def shape(self, points, colour):
        self.pen.polygon(self.spot(points), colour)

    def box(self, x0, y0, x1, y1, colour, line=None, corner=0.0):
        (a, b), (c, d) = self.spot([(x0, y0), (x1, y1)])
        if line:
            self.pen.rounded_rectangle((a, b, c, d), corner * self.scale, outline=colour, width=max(1, round(line * self.scale)))
        else:
            self.pen.rounded_rectangle((a, b, c, d), corner * self.scale, fill=colour)

    def dot(self, x, y, r, colour):
        self.shape([(x + r * math.cos(a), y + r * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 40)], colour)

    def petal(self, x, y, long, wide, turn, colour, start=0.0):
        """A leaf shape that grows from (x, y): `turn` degrees round from straight up."""
        a = math.radians(turn)
        rim = [(wide / 2 * math.sin(math.pi * t) ** 0.8 * side, start + (long - start) * t) for side, way in ((1, 1), (-1, -1)) for t in np.linspace(0, 1, 18)[::way]]
        self.shape([(x + u * math.cos(a) + v * math.sin(a), y + u * math.sin(a) - v * math.cos(a)) for u, v in rim], colour)

    def flower(self, x, y, r, petals, colours, turn=0.0):
        """Rings of petals, the largest first, and a heart."""
        *rings, heart = colours
        for k, colour in enumerate(rings):
            share = 1 - 0.3 * k
            for n in range(petals):
                self.petal(x, y, r * share, r * share * 5 / petals, turn + (n + k / 2) * 360 / petals, colour)
        self.dot(x, y, r * 0.26, heart)

    def curve(self, points, wide, colour):
        for (a, b), (c, d) in zip(points, points[1:]):
            long = math.hypot(c - a, d - b) or 1
            u, v = -(d - b) / long * wide / 2, (c - a) / long * wide / 2
            self.shape([(a + u, b + v), (c + u, d + v), (c - u, d - v), (a - u, b - v)], colour)
            self.dot(c, d, wide / 2, colour)


CREAM, SAND, MADDER, GOLD, LEAF, INDIGO, ROSE = '#f1e4c6', '#e4cb98', '#8f3226', '#dfa945', '#a3b981', '#2f4468', '#cf7a5c'


def vine(brush, a, b, wide):
    """A band of marigolds and leaves from a to b."""
    (x0, y0), (x1, y1) = a, b
    long = math.hypot(x1 - x0, y1 - y0)
    count = round(long / 0.9)
    each = long / count
    dx, dy = (x1 - x0) / long, (y1 - y0) / long
    at_ = lambda s, off: (x0 + dx * s - dy * off, y0 + dy * s + dx * off)
    brush.curve([at_(s, wide * 0.2 * math.sin(math.pi * s / each)) for s in np.linspace(0, long, count * 16)], 0.022, LEAF)
    # Straight up is no turn, and the band goes this way.
    along = math.degrees(math.atan2(dx, -dy))
    for k in range(count):
        side = 1 if k % 2 == 0 else -1
        middle = (k + 0.5) * each
        for lean, off in ((-38, 0.12), (38, 0.12), (142, -0.12), (218, -0.12)):
            brush.petal(*at_(middle + off, 0), 0.2, 0.09, along + lean, LEAF)
        brush.flower(*at_(middle, -wide * 0.04 * side), wide * 0.27, 8, [GOLD, '#f0c877', MADDER], k * 20)


def painted_face(cols, scale=220):
    b = Brush(cols, scale, MADDER)
    # The band round the squares, between two gold lines.
    vine(b, (0, -TOP / 2), (cols, -TOP / 2), TOP)
    for x in (-SIDE / 2, cols + SIDE / 2):
        vine(b, (x, 0), (x, ROWS), SIDE)
        vine(b, (x, ROWS + 0.05), (x, ROWS + 1.45), SIDE)
    b.box(-SIDE + 0.06, -TOP + 0.06, cols + SIDE - 0.06, ROWS + BELOW - 0.06, GOLD, 0.03)
    for col in range(cols):
        for row in range(ROWS):
            light = (col + row) % 2 == 0
            ground = CREAM if light else SAND
            b.box(col, row, col + 1, row + 1, ground)
            # Faint, for a snake or a number has to be read over it.
            faint = blend(ground, ROSE if light else '#b98a4a', 0.2 if light else 0.24)
            if light:
                for n in range(8):
                    b.petal(col + 0.5, row + 0.5, 0.3, 0.13, n * 45, faint, 0.09)
                b.dot(col + 0.5, row + 0.5, 0.05, faint)
            else:
                for n in range(4):
                    b.petal(col + 0.5, row + 0.5, 0.33, 0.2, n * 90 + 45, faint, 0.05)
    # Home is a lotus.
    b.box(0, 0, 1, 1, '#f3d27e')
    b.flower(0.5, 0.52, 0.44, 12, ['#c65a45', '#eb9a72', '#fbe7b8', GOLD])
    for k in range(cols + 1):
        b.curve([(k, 0), (k, ROWS)], 0.026, INDIGO)
    for k in range(ROWS + 1):
        b.curve([(0, k), (cols, k)], 0.026, INDIGO)
    for col in range(cols + 1):
        for row in range(ROWS + 1):
            if (col + row) % 2 == 0:
                b.shape([(col, row - 0.07), (col + 0.07, row), (col, row + 0.07), (col - 0.07, row)], MADDER)
                b.dot(col, row, 0.022, GOLD)
    b.box(-0.05, -0.05, cols + 0.05, ROWS + 0.05, GOLD, 0.05)
    # The shelf for those who have not begun.
    b.box(0.02, ROWS + 0.17, cols - 0.02, ROWS + 1.3, GOLD, corner=0.3)
    b.box(0.06, ROWS + 0.21, cols - 0.06, ROWS + 1.26, '#e9d6a9', corner=0.26)
    b.box(0.13, ROWS + 0.28, cols - 0.13, ROWS + 1.19, MADDER, 0.018, corner=0.2)
    image = b.image
    # Paint is never quite even, and its edges are soft.
    rng = np.random.default_rng(5)
    cloud = lambda n: np.asarray(Image.fromarray((rng.random((n, n)) * 255).astype('uint8')).resize(image.size, Image.BICUBIC), float) / 255 - 0.5
    even = 1 + 0.06 * cloud(9) + 0.05 * cloud(60) + 0.05 * cloud(420)
    whole = np.clip(np.asarray(image.filter(ImageFilter.GaussianBlur(scale / 160)), float) * even[..., None], 0, 255).astype('uint8')
    file = FACES / f'face-{cols}.png'
    Image.fromarray(whole).save(file)
    return file


def square(n, cols):
    """The top left corner of a square, y down."""
    row, k = divmod(n - 1, cols)
    return (cols - 1 - k if row % 2 else k), ROWS - 1 - row


def painted_board(cols):
    w, d = cols + 2 * SIDE, ROWS + TOP + BELOW
    board = sheet(w - 0.1, d - 0.1, painted(MADDER), corner=0.05, h=0.1, face=picture(str(painted_face(cols)), coat=0.25))
    # The moulding stands a little higher, and throws a thin shadow.
    return [place(board, 0, 0, -0.1), frame(w - 0.14, d - 0.14, 0.07, walnut(), high=0.07, round=0.03, thick=0.1)]


# ---------- the paper board: a square of card for each square, glued down by hand ----------

STRIPES = ['#f7d9a8', '#f6c9a4', '#f3bba9', '#e9bdc4', '#cfc3df', '#b9cde6', '#b4dbe0', '#bce2cd', '#d2e6b6', '#f3e7a6']


def paper_board(cols):
    w, d = cols + 2 * SIDE, ROWS + TOP + BELOW
    middle_y = (BELOW - TOP) / 2
    things = [place(slab(rect(w, d, 0.35), 0.06, paper('#2f6f7a'), edge=0.012), 0, 0, -0.06)]
    # A scalloped edge of white paper under the squares.
    bumps = Strokes([])
    for k in range(cols * 2 + 1):
        for y in (0, ROWS):
            bumps += Strokes(circle(0.25, 24).move(k / 2 - cols / 2, y - ROWS / 2).loops)
    for k in range(1, ROWS * 2):
        for x in (0, cols):
            bumps += Strokes(circle(0.25, 24).move(x - cols / 2, k / 2 - ROWS / 2).loops)
    for loop in bumps.loops:
        things.append(place(slab(np.asarray(loop), 0.018, paper('#fbf6ea'), edge=0, foot=0), 0, middle_y))
    things.append(place(slab(rect(cols + 0.1, ROWS + 0.1), 0.02, paper('#fbf6ea'), edge=0, foot=0), 0, middle_y))
    rng = np.random.default_rng(8)
    for row in range(ROWS):
        hue = STRIPES[row]
        for col in range(cols):
            last = row == ROWS - 1 and col == 0
            tone = '#fff3c4' if last else hue if (row + col) % 2 else blend(hue, '#ffffff', 0.55)
            x, y = at(col, ROWS - 1 - row, cols, ROWS)
            things.append(place(slab(rect(0.955, 0.955, 0.03), 0.022, paper(tone), edge=0.004, foot=0, seed=f'{row}/{col}'), x + rng.uniform(-0.01, 0.01), y + middle_y + rng.uniform(-0.01, 0.01), 0.02, turn=rng.uniform(-0.8, 0.8)))
    # Home is a sun.
    x, y = at(0, 0, cols, ROWS)
    things += [place(slab(star(14, 0.42, 0.74), 0.02, paper('#f2a53c'), edge=0.004, foot=0), x, y + middle_y, 0.043), place(slab(circle(0.25), 0.02, paper('#fbd35f'), edge=0.004, foot=0), x, y + middle_y, 0.064)]
    # The shelf.
    foot = middle_y - ROWS / 2 - 0.82
    things += [place(slab(rect(cols - 0.02, 1.04, 0.3), 0.02, paper('#fbf6ea'), edge=0.004, foot=0), 0, foot), place(slab(rect(cols - 0.2, 0.86, 0.22), 0.02, paper('#cfe6e2'), edge=0.004, foot=0), 0, foot, 0.02)]
    return things


# ---------- what lies and stands on it ----------


def bead(material):
    """One of the turned beads a wooden snake is strung from, as wide as its picture."""
    r = 0.485
    return lathe([(0, 0), *[(r * math.cos(a), 0.12 + 0.36 * math.sin(a)) for a in np.linspace(0, math.pi / 2, 24)]], material)


HEAD = 'M 0 -.42 C .13 -.42 .2 -.36 .23 -.24 C .27 -.08 .4 .02 .39 .18 C .38 .36 .2 .5 0 .5 C -.2 .5 -.38 .36 -.39 .18 C -.4 .02 -.27 -.08 -.23 -.24 C -.2 -.36 -.13 -.42 0 -.42 Z'


def head_shape(scale=1.0):
    """The head from above, its nose to the top of the picture. SVG has y down, so it is turned over."""
    return outline([(-x * scale, y * scale) for x, y in Symbol(trace(HEAD)).loops[0]])


def tongue(material, high):
    fork = line([(0, 0.3), (0, 0.56), (-0.075, 0.68)], 0.045) + line([(0, 0.56), (0.075, 0.68)], 0.045)
    return extrude(fork, 0.03, material, edge=0.008, z=high)


def wooden_head(skin, spots, eye):
    face = sculpt(lambda x, y, z: np.sqrt(np.maximum(from_symbol(x[:, :, 0], y[:, :, 0], head_shape())[:, :, None] + 0.26, 0) ** 2 + (np.abs(z - 0.16) * 1.15) ** 2) - 0.26, ((-0.45, -0.5, -0.1), (0.45, 0.55, 0.42)), 0.018, skin)
    marks, eyes = [], []
    for side in (-1, 1):
        eyes += [place(sphere(0.095, ivory('#fbf0cf')), side * 0.2, 0.17, 0.25), place(sphere(0.052, eye), side * 0.21, 0.195, 0.355)]
        marks.append(place(sphere(0.022, eye), side * 0.075, 0.44, 0.27))
    crest = [place(lathe([(0, 0), (0.075, 0), (0.075, 0.01, 0.005), (0, 0.03)], spots), 0, y, z, scale=k) for y, z, k in ((0.2, 0.375, 1), (0.02, 0.38, 1.2), (-0.17, 0.375, 0.9))]
    return [tongue(painted('#b3271e'), 0.1), face, *eyes, *marks, *crest]


def diamond(r, long, material, h=0.03):
    return slab(outline([(0, -long), (r, 0), (0, long), (-r, 0)]), h, material, edge=0.012, foot=0)


def paper_disc(colour, r=0.485):
    return [slab(circle(r), 0.05, paper(shade(colour, 0.72)), edge=0, foot=0), place(slab(circle(r - 0.028), 0.03, paper(colour), edge=0.004, foot=0), 0, 0, 0.045)]


def paper_head(colour, spots):
    parts = [tongue(paper('#d8433a'), 0.0), slab(head_shape(), 0.05, paper(shade(colour, 0.72)), edge=0, foot=0), place(slab(head_shape(0.93), 0.03, paper(colour), edge=0.004, foot=0), 0, 0, 0.045)]
    for side in (-1, 1):
        parts += [place(slab(circle(0.105), 0.02, paper('#ffffff'), edge=0.004, foot=0), side * 0.19, 0.14, 0.08), place(slab(circle(0.055), 0.02, paper('#26323a'), edge=0.004, foot=0), side * 0.185, 0.175, 0.105)]
    return [*parts, place(diamond(0.09, 0.14, paper(spots), 0.02), 0, -0.12, 0.08)]


def rod(r, long, material):
    return lathe([(0, 0), (r, 0), (r, long), (0, long)], material, sides=48)


def brass_ladder(long=3):
    """A stretch of ladder with a rung in the middle of each 0.46. Its rails go on past the picture."""
    metal, parts = brass(), []
    for side in (-1, 1):
        parts.append(place(rod(0.052, long, metal), side * 0.2, -long / 2, 0.06, tilt=90, vary=0))
    for k in range(-3, 4):
        parts.append(place(rod(0.038, 0.4, metal), -0.2, k * 0.46, 0.06, roll=90, vary=0))
        parts += [place(sphere(0.066, metal), side * 0.2, k * 0.46, -0.006, vary=0) for side in (-1, 1)]
    return parts


def paper_ladder(long=3):
    parts = []
    for k in range(-3, 4):
        parts.append(place(slab(rect(0.44, 0.13, 0.02), 0.02, paper('#d98544'), edge=0.004, foot=0), 0, k * 0.46))
    for side in (-1, 1):
        parts += [place(slab(rect(0.13, long), 0.02, paper('#b5642e'), edge=0, foot=0), side * 0.215, 0, 0.012), place(slab(rect(0.085, long), 0.02, paper('#e2924c'), edge=0.004, foot=0), side * 0.215, 0, 0.03)]
    return parts


COLOURS = ['red', 'green', 'yellow', 'blue', 'white', 'purple']
LACQUER = ['#b8322a', '#2f7d50', '#e0a22a', '#2c5ea6', '#f3ead6', '#84509c']
TOPS = ['a ball', 'a pointed roof', 'a cube', 'a flat plate', 'an onion dome', 'two balls']


def pawn_of(n):
    """A turned pawn. Each colour has a head of its own, so that nobody needs the colour."""
    coat, band = lacquer(LACQUER[n]), gold()
    ball = lambda r, z, start=-1.0: [(r * math.cos(a), z + r * math.sin(a)) for a in np.linspace(start, math.pi / 2, 20)]
    body = [(0.33, 0), (0.35, 0.05, 0.03), (0.35, 0.1, 0.03), (0.3, 0.16, 0.04), (0.17, 0.42, 0.14), (0.13, 0.56, 0.05)]
    heads = [
        [*ball(0.235, 0.78)],
        [(0.27, 0.6, 0.03), (0.27, 0.65, 0.03), (0.0, 1.12, 0.03)],
        [(0.0, 0.6)],
        [(0.14, 0.66, 0.03), (0.31, 0.78, 0.03), (0.31, 0.86, 0.03), (0.1, 0.9, 0.03), (0.07, 0.96, 0.03), (0, 0.98)],
        [(0.2, 0.62, 0.04), (0.25, 0.74, 0.08), (0.17, 0.9, 0.08), (0.05, 1.0, 0.04), (0.03, 1.12, 0.01), (0, 1.13)],
        [*ball(0.19, 0.7)[:15], *ball(0.135, 0.97, -0.75)],
    ]
    parts = [lathe([*body, *heads[n]], coat, seed=n), lathe([(0.13, 0.5), (0.19, 0.5, 0.02), (0.19, 0.57, 0.02), (0.13, 0.57)], band), lathe([(0.3, 0.085), (0.362, 0.085, 0.012), (0.362, 0.125, 0.012), (0.3, 0.125)], band)]
    if n == 2:
        parts.append(place(rounded_box(0.4, 0.4, 0.38, 0.05, coat), 0, 0, 0.58, turn=32))
    return parts


CUT = ['#e5533d', '#3a9a68', '#f0b429', '#3b7fc4', '#fbf4e4', '#7a4f9e']
SIGNS = ['a heart', 'a leaf', 'a star', 'a drop', 'a flower', 'a moon']


def sign(n):
    if n == 0:
        return svg('M 0 .9 C -1 .2 -1 -.4 -.62 -.66 C -.35 -.84 -.08 -.7 0 -.42 C .08 -.7 .35 -.84 .62 -.66 C 1 -.4 1 .2 0 .9 Z', 0.46)
    if n == 1:
        return svg('M 0 -1 C .75 -.5 .75 .4 0 1 C -.75 .4 -.75 -.5 0 -1 Z', 0.3, 0.52)
    if n == 2:
        return star(5, 0.29, 0.5)
    if n == 3:
        return svg('M 0 -1 C .3 -.45 .66 -.1 .66 .32 C .66 .72 .36 1 0 1 C -.36 1 -.66 .72 -.66 .32 C -.66 -.1 -.3 -.45 0 -1 Z', 0.34, 0.5)
    if n == 4:
        return outline([((0.215 + 0.05 * math.cos(6 * a)) * math.cos(a), (0.215 + 0.05 * math.cos(6 * a)) * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 90, endpoint=False)])
    return svg('M .35 -.95 C -.5 -.95 -.95 -.45 -.95 .05 C -.95 .6 -.45 1 .1 1 C .5 1 .8 .8 .95 .5 C .3 .7 -.2 .4 -.2 -.1 C -.2 -.5 .05 -.8 .35 -.95 Z', 0.46)


def token(n):
    """A round of card with a sign cut from another."""
    colour = CUT[n]
    on = paper('#33434c') if n == 4 else paper('#fffaf0')
    return [slab(circle(0.43), 0.07, card('#fffaf0'), edge=0.012), place(slab(circle(0.365), 0.03, paper(colour), edge=0.005, foot=0), 0, 0, 0.068), place(extrude(sign(n), 0.03, on, edge=0.005), 0, 0, 0.096)]


def paper_die(n):
    pips = [place(slab(circle(0.082 if n > 1 else 0.13), 0.02, paper('#d8433a' if n == 1 else '#2f6f7a'), edge=0.004, foot=0), x * 0.21, y * 0.21, 0.13) for x, y in PIPS[n]]
    return [slab(rect(0.8, 0.8, 0.14), 0.1, card('#fffaf0'), edge=0.02), place(slab(rect(0.7, 0.7, 0.1), 0.03, paper('#fdf1d2'), edge=0.004, foot=0), 0, 0, 0.098), *pips]


# ---------- the skins ----------

# (body, band, mark) of each snake.
WOODEN = [('#5f8f4e', '#49733d', '#f0c95c'), ('#c4573a', '#a3402a', '#f6dfae'), ('#3d5c94', '#2d4675', '#efa64f')]
PAPER = [('#58ab6b', '#8fd08c', '#fff0b8'), ('#ee7752', '#f9a878', '#fff0d2'), ('#7a68b8', '#a99bdc', '#ffe08a')]

for s in art.skins(
    painted=dict(
        name='Painted', show=['piece-1', 'snake-1-head', 'die-5', 'piece-4'],
        colors={'table': '#33211c', 'ink': '#f7ecd8', 'mark': '#ffc94d', 'last': '#e9b44c', 'good': '#9fd48a', 'bad': '#f08f78', 'number': '#4a3323', 'ground': '#f1e4c6', 'start': '#a87f4f', 'stop': '#b3271e'},
        board=painted_board, ladder=brass_ladder, piece=pawn_of, die=lambda n: die(n, 2 if n in (1, 6) else 1, ivory(), ink('#7a2318'), seed=n), tall=True,
        body=lambda c: bead(painted(c[0])), band=lambda c: bead(painted(c[1])), mark=lambda c: diamond(0.36, 0.47, painted(c[2])), head=lambda c: wooden_head(painted(c[0]), painted(c[2]), ink('#1d1712')), snakes=WOODEN,
    ),
    paper=dict(
        name='Paper', show=['piece-3', 'snake-2-head', 'die-3', 'piece-6'],
        colors={'table': '#f6ead8', 'ink': '#2b3b42', 'mark': '#d9482f', 'last': '#e08a2e', 'good': '#2f7f4f', 'bad': '#c23c2b', 'number': '#3f4f5a', 'ground': '#fffaf0', 'start': '#6d9a97', 'stop': '#d9482f'},
        board=paper_board, ladder=paper_ladder, piece=token, die=paper_die, tall=False,
        body=lambda c: paper_disc(c[0]), band=lambda c: paper_disc(c[1]), mark=lambda c: diamond(0.33, 0.44, paper(c[2]), 0.02), head=lambda c: paper_head(c[0], c[2]), snakes=PAPER,
    ),
):
    for cols, name in ((10, 'board'), (5, 'board-short')):
        s.picture(name, lambda: s.board(cols), f'The board of {cols * ROWS} squares, {cols} across and {ROWS} up, without numbers: they are drawn over it. Round the squares it has {TOP} of a square above, {SIDE} at the sides, and {BELOW} below, where the pieces wait',
                  size=(cols + 2 * SIDE, ROWS + TOP + BELOW), px=1200 if cols == 10 else 1000)
    s.sprite('ladder', lambda: s.ladder(), 'A stretch of ladder with one rung, seen from above, rails up and down. It is repeated along a ladder, so its upper and lower edges have to fit together', size=(0.62, 0.46), px=(124, 92), shadow=0)
    for n, colours in enumerate(s.snakes, 1):
        about = f'Snake {n}'
        s.sprite(f'snake-{n}-body', lambda: s.body(colours), f'{about}: one bead of its body, as wide as the picture. A row of them, each over half of the next, is the snake', px=80, shadow=0)
        s.sprite(f'snake-{n}-band', lambda: s.band(colours), f'{about}: the other bead, for its stripes', px=80, shadow=0)
        s.sprite(f'snake-{n}-mark', lambda: s.mark(colours), f'{about}: the mark on its back, along the body', px=64, shadow=0)
        s.sprite(f'snake-{n}-head', lambda: s.head(colours), f'{about}: its head from above, the nose up, the neck below', size=(1, 1.4), px=140, shadow=0)
    for n in range(6):
        what = f'The {COLOURS[n]} piece, with {(TOPS if s.tall else SIGNS)[n]}'
        if s.tall:
            s.sprite(f'piece-{n + 1}', lambda: s.piece(n), f'{what}: standing, its foot on the lower part of the picture', size=(1, 1.4), px=160, camera='stand', foot=0.36, tilt=40)
        else:
            s.sprite(f'piece-{n + 1}', lambda: s.piece(n), f'{what}: lying, seen from above', px=160)
    for n in range(1, 7):
        s.sprite(f'die-{n}', lambda: s.die(n), f'The die, showing {n}', size=(0.92, 0.92), px=140)


# ---------- the pictures of the game ----------


def winding(a, b, side=1, gap=0.09):
    """The line of a snake from its head to its tail, as things.tsx draws it."""
    a, b = np.array(a, float), np.array(b, float)
    long = np.linalg.norm(b - a)
    across = np.array([-(b - a)[1], (b - a)[0]]) / long
    bends = max(2, round(long / 1.25))
    t = np.linspace(0, 1, 1200)
    line_ = a + np.outer(t, b - a) + np.outer(np.sin(math.pi * bends * t) * 0.36 * side, across)
    gone = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line_, axis=0), axis=1))])
    want = np.linspace(0, gone[-1], round(gone[-1] / gap))
    return np.stack([np.interp(want, gone, line_[:, k]) for k in (0, 1)], 1)


def whole_snake(a, b, colours, side=1):
    """A wooden snake in the round, its head lifted a little."""
    way = winding(a, b, side)
    skins = [sphere(0.5, painted(c)) for c in colours[:2]]
    things, last = [], len(way) - 1
    for k, (x, y) in enumerate(way):
        t = k / last
        wide = 0.44 * (0.8 + t * 1.67 if t < 0.12 else 1 - 0.62 * ((t - 0.12) / 0.88) ** 2)
        lift = 0.16 * max(0, 1 - t * 7) ** 2
        things.append(place(skins[0 if k % 6 < 3 else 1], x, y, lift, scale=wide))
        if k % 6 == 1 and 5 < k < last - 5:
            (px, py), (qx, qy) = way[k - 1], way[k + 1]
            things.append(place(diamond(0.36, 0.47, painted(colours[2]), 0.05), x, y, wide + lift - 0.006, turn=math.degrees(math.atan2(qy - py, qx - px)) - 90, scale=wide * 0.6))
    (hx, hy), (nx, ny) = way[0], way[5]
    turn = math.degrees(math.atan2(hy - ny, hx - nx)) - 90
    return things + [place(join(*wooden_head(painted(colours[0]), painted(colours[2]), ink('#1d1712'))), hx, hy, 0.17, turn=turn, scale=0.86)]


def whole_ladder(a, b):
    (ax, ay), (bx, by) = a, b
    long = math.hypot(bx - ax, by - ay) + 0.5
    turn = math.degrees(math.atan2(by - ay, bx - ax)) - 90
    metal, steps = brass(), round(long / 0.46)
    parts = [place(rod(0.052, long, metal), side * 0.2, -0.25, 0.07, tilt=90, vary=0) for side in (-1, 1)]
    for k in range(steps):
        y = -0.25 + (k + 0.5) * long / steps
        parts.append(place(rod(0.038, 0.4, metal), -0.2, y, 0.07, roll=90, vary=0))
        parts += [place(sphere(0.066, metal), side * 0.2, y, 0.004, vary=0) for side in (-1, 1)]
    return place(join(*parts), ax, ay, 0, turn=turn)


def scene(pawns=((0, 36, 10), (3, 46, 0), (2, 26, 20)), ladders=((24, 62), (29, 71))):
    """The painted board in play. Its middle is where the squares have theirs."""
    down = (BELOW - TOP) / 2
    things = [place(one, one.location.x, one.location.y - down, one.location.z) for one in painted_board(10)]
    spot = lambda n: at(*square(n, 10), 10, ROWS)
    for n in range(1, 101):
        x, y = spot(n)
        text = letter(str(n), 0.25, 'sans')
        left, bottom, *_ = text.box
        things.append(extrude(text.move(x - 0.41 - left, y + 0.22 - bottom), 0.002, ink('#4a3323'), edge=0, z=0.001))
    things += whole_snake(spot(54), spot(8), WOODEN[1])
    things += whole_snake(spot(77), spot(41), WOODEN[0], -1)
    things += whole_snake(spot(92), spot(68), WOODEN[2])
    things += [whole_ladder(spot(foot), spot(top)) for foot, top in ladders]
    for n, where, turn in pawns:
        x, y = spot(where)
        things += [place(one, x + one.location.x, y + one.location.y, one.location.z, turn=math.degrees(one.rotation_euler.z), vary=0) for one in pawn_of(n)]
    x, y = spot(33)
    return things + [place(die(6, 2, ivory(), ink('#7a2318'), size=0.62), x + 0.05, y - 0.1, 0, turn=28)]


art.cover(scene, look=(0.75, -0.75, 0.1), distance=13.5, height=40, turn=-14, fstop=9, focus=(0.4, -0.6, 0.4))
# One of each: more is a muddle at the size of a thumb.
art.icon(lambda: scene(((0, 35, 0),), ((36, 65),)), look=(0.65, -0.6, 0.3), distance=6.8, height=48, turn=-8, fstop=11)
