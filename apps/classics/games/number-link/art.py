"""Draws the pictures of Number Link: blender/run games/number-link/art.py [linen/* cover …] [--draft]

A line on the board is two things in one place. The view lays a stroke in the
pair's colour, 0.24 of a cell wide, and over it a picture for each cell the line
runs through. Those, `line-ns` and its fellows, are only light, shade and
shadow: black and white, see-through. So ten pictures do for every colour."""
from cupboard import *
from workshop import studio

art = Art(__file__, quality=84)
PX = 96
# Half as wide as a line.
R = 0.12
# The frame round the cells, as a part of the board's width. The view and its style go by it.
EDGE = 0.045

# ---------- thread and wire ----------


def rope(points, phase, strands, thick, material, shrink=None, sides=20):
    """Strands laid round each other along the points. `phase` counts the strands gone by, `thick` is one of them beside the whole."""
    points = np.column_stack([points, np.full(len(points), R)])
    up = np.array([0, 0, 1.0])
    unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=1), 1e-6)[:, None]
    aside = unit(np.cross(up, np.gradient(points, axis=0)))
    shrink = np.ones(len(points)) if shrink is None else shrink
    r, out = R * thick, R * (1 - thick)
    around = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    things = []
    for k in range(strands):
        a = (phase + k) * 2 * math.pi / strands
        middle = points + (np.sin(a) * out * shrink)[:, None] * aside + (np.cos(a) * out * shrink)[:, None] * up
        go = np.gradient(middle, axis=0)
        u = unit(np.cross(go, up))
        v = unit(np.cross(u, go))
        rings = middle[:, None] + (np.cos(around)[None, :, None] * u[:, None] + np.sin(around)[None, :, None] * v[:, None]) * (r * np.maximum(shrink, 0.02))[:, None, None]
        faces = [[i * sides + j, i * sides + (j + 1) % sides, (i + 1) * sides + (j + 1) % sides, (i + 1) * sides + j] for i in range(len(points) - 1) for j in range(sides)]
        things.append(solid(rings.reshape(-1, 3), faces, material, k, smooth=80, name='strand'))
    return things


# Strands that go by in a straight cell and in a turn: whole numbers, so that any two cells fit.
THREAD = dict(strands=3, thick=0.54, straight=4, turn=3)
WIRE = dict(strands=1, thick=1, straight=0, turn=0)
SIDES = {'n': (0, 1), 's': (0, -1), 'e': (1, 0), 'w': (-1, 0)}


def piece(kind, material, strands, thick, straight, turn):
    """The line through one cell, and on into the next so that nothing ends at the edge."""
    if len(kind) == 1:
        s = np.linspace(-R, 1.5, 200)
        return rope(np.outer(s, SIDES[kind]), s * straight, strands, thick, material, np.sqrt(np.clip(1 - np.minimum(s, 0) ** 2 / R**2, 0, 1)))
    a, b = np.array(SIDES[kind[0]]), np.array(SIDES[kind[1]])
    if kind in ('ns', 'ew'):
        s = np.linspace(-1.5, 1.5, 300)
        return rope(np.outer(s, b), (s + 0.5) * straight, strands, thick, material)
    # In at one side, a quarter round the corner, and out at the other.
    s = np.linspace(-1, 2, 360)
    round_ = np.clip(s, 0, 1) * math.pi / 2
    x, y = 0.5 - 0.5 * np.sin(round_) + np.maximum(-s, 0), 0.5 - 0.5 * np.cos(round_) + np.maximum(s - 1, 0)
    phase = np.where(s < 0, s * straight, np.where(s > 1, turn + (s - 1) * straight, s * turn))
    return rope(np.outer(x, a) + np.outer(y, b), phase, strands, thick, material)


def relief(things, level):
    """Only the light, the shade and the shadow of a grey thing: what is darker than `level` is black, what is lighter is white."""
    wide, middle = PX * 6, (slice(PX * 2, PX * 4),) * 2
    whole, bare = (studio.shoot(things, (3, 3), (wide, wide), shadow=shadow, samples=48)[middle] for shadow in (0.9, 0))
    inside, light = bare[..., 3], bare[..., :3].mean(2)
    dark, bright = np.clip(1 - light / level, 0, 1) * 0.95, np.clip((light - level) / (1 - level), 0, 1)
    shadow = np.clip((whole[..., 3] - inside) / np.maximum(1 - inside, 1e-3), 0, 1)
    alpha = np.maximum(dark, bright) * inside + shadow * (1 - inside)
    white = ((bright > dark) & (inside > 0.5)) * alpha
    # Half the size, each point by how much there is of it.
    picture = np.stack([white, alpha], 2).reshape(PX, 2, PX, 2, 2).mean((1, 3))
    return np.concatenate([np.repeat(picture[..., :1] / np.maximum(picture[..., 1:], 1e-4), 3, 2), picture[..., 1:]], 2)


# ---------- what lies at the ends ----------


def corners(n, r, soft, turn=0.0):
    """A shape with n round corners."""
    loop = []
    for k in range(n):
        a = 2 * math.pi * k / n + math.radians(turn)
        for t in np.linspace(-math.pi / n, math.pi / n, 12):
            loop.append(((r - soft) * math.cos(a) + soft * math.cos(a + t), (r - soft) * math.sin(a) + soft * math.sin(a + t)))
    return outline(loop)


def waves(n, r, deep):
    a = np.linspace(0, 2 * math.pi, 240, endpoint=False)
    far = r - deep + deep * np.cos(n * a)
    return outline(np.column_stack([far * np.cos(a), far * np.sin(a)]))


# Pairs that come one after another differ in shape as well as in number and colour.
SHAPES = [lambda r: circle(r), lambda r: corners(4, r * 1.2, r * 0.42, 45), lambda r: waves(8, r * 1.05, r * 0.07), lambda r: corners(6, r * 1.07, r * 0.25)]


def numeral(n):
    return letter(n, 0.4 if n < 10 else 0.33, 'sans', 0.94).bolder(0.012)


def light(colour):
    return sum(int(colour[k : k + 2], 16) * much for k, much in ((1, 0.3), (3, 0.59), (5, 0.11))) / 255


def button(n, colour):
    """A sewing button with a raised rim and its number let in."""
    shape = SHAPES[(n - 1) % 4]
    thing = engrave(slab(shape(0.41), 0.15, plastic(colour), 0.05, seed=n), shape(0.33), 0.028)
    return inlay(thing, numeral(n), ink('#2b211b') if light(colour) > 0.56 else enamel('#fff8e8'), z=0.15 - 0.028)


def insulator(n, colour):
    """A porcelain knob in a collar of enamel, to wind a wire round."""
    shape = SHAPES[(n - 1) % 4]
    knob = inlay(slab(shape(0.315), 0.12, glaze('#f3ede0'), 0.045, seed=n), numeral(n), ink('#22262b'))
    return [slab(shape(0.42), 0.13, enamel(colour), 0.045, seed=n), place(knob, z=0.1)]


# ---------- boards ----------


def stitched():
    """Running stitches along the lines between cells: four cells meet round each corner."""
    stitch = extrude(line([(-0.085, 0), (0.085, 0)], 0.034), 0.03, clay('#a08d70'), 0.014)
    return [place(stitch, *((k, c + off) if way else (c + off, k)), turn=90 * way) for k in (-0.5, 0.5, -1.5, 1.5) for c in (-1, 0, 1) for off in (-0.333, 0, 0.333) for way in (0, 1)]


def scribed():
    """Lines scratched in slate: pale, with a dark lower rim."""
    y, x = np.mgrid[0:PX, 0:PX] + 0.5
    far = lambda v: np.minimum(v, PX - v)
    uneven = 1 + 0.25 * np.sin(x * 2 * math.pi / PX * 3) * np.sin(y * 2 * math.pi / PX * 2)
    pale = np.clip(1.5 - np.minimum(far(x), far(y)), 0, 1) * 0.34 * uneven
    dark = np.clip(1.2 - np.minimum(np.abs(x - 2.6), np.abs(y - 2.6)), 0, 1) * 0.3 * (1 - pale)
    whole = pale + dark
    return np.concatenate([np.repeat((pale * 0.95 / np.maximum(whole, 1e-4))[..., None], 3, 2), whole[..., None]], 2)


def cloth(cols, rows, side):
    # A small piece made larger, for a weave that can be seen on a phone.
    ground = place(plank((cols + side) / 2.5, (rows + side) / 2.5, linen('#e6dac4'), 0.04, 0, 0, seed=3, grain='z', spin=0), scale=2.5)
    return [ground, frame(cols, rows, side, maple(), high=0.12, round=0.09, seed=5)]


def stone_(cols, rows, side):
    return [plank(cols + side, rows + side, slate('#56616b'), 0.1, 0, 0, seed=2, grain='z'), frame(cols, rows, side, walnut(), line=copper(0.2), line_at=side * 0.2, line_width=side * 0.16, high=0.1, round=0.07, seed=6)]


def calm(picture, keep):
    """The same stuff with less to see in it, so that what lies on it is read."""
    middle = picture[..., :3].mean((0, 1))
    return middle + (picture[..., :3] - middle) * keep


def calm_ground(picture, keep):
    """The same for the ground of a board, but not for its frame and the shade beside that."""
    high, wide = picture.shape[:2]
    y, x = np.mgrid[0:high, 0:wide]
    far = np.minimum(np.minimum(x, wide - 1 - x), np.minimum(y, high - 1 - y)) / wide
    much = np.clip((far - EDGE - 0.004) / 0.03, 0, 1)[..., None]
    ground = picture[..., :3][much[..., 0] == 1].mean(0)
    return picture[..., :3] + (ground - picture[..., :3]) * (1 - keep) * much


FLOSS = ['#b5382f', '#33528f', '#e0a02e', '#3f7a4a', '#7b4482', '#d2692a', '#2391a0', '#4f3d34', '#dd86a4', '#83ab3c', '#7db0d8', '#a3195b', '#b08a5c', '#a48fd6', '#1f5c50', '#8d9296']
ENAMEL = ['#d97b45', '#5b9be0', '#e6c04e', '#5fb98f', '#d2524a', '#c9d0d4', '#a583d8', '#8fbf4a', '#ef9fb4', '#2fa3ad', '#f3e3b0', '#f29a3a', '#a9713f', '#b8dcf2', '#c25a98', '#7f8f3c']
KINDS = {
    'ns': 'from the top to the bottom', 'ew': 'from side to side', 'ne': 'from the top round to the right', 'nw': 'from the top round to the left',
    'se': 'from the bottom round to the right', 'sw': 'from the bottom round to the left', 'n': 'from its loose end in the middle to the top', 's': 'from its loose end in the middle to the bottom',
    'e': 'from its loose end in the middle to the right', 'w': 'from its loose end in the middle to the left',
}

for s in art.skins(
    linen=dict(
        name='Thread on linen', show=['mark-1', 'mark-3'], pairs=FLOSS, mark=button, board=cloth, cell=stitched, desk=felt('#4a5d57'), keep=0.5, quiet=0.55, fine=54,
        strand=(clay('#8c8c8c'), THREAD, 0.55), about='button',
        colors={'table': '#475a54', 'ink': '#f7f1e3', 'mark': '#f0b44c', 'last': '#e7c274', 'good': '#8fcf9f', 'bad': '#ffa08c', 'pick': '#c2321f'},
    ),
    slate=dict(
        name='Wire on slate', show=['mark-1', 'mark-2'], pairs=ENAMEL, mark=insulator, board=stone_, cell=scribed, desk=maple(0.1), keep=0.5, quiet=0.5, fine=80,
        strand=(steel(0.1), WIRE, 0.6), about='porcelain knob in a collar',
        colors={'table': '#d3b584', 'ink': '#30251a', 'mark': '#a8521f', 'last': '#b98a4a', 'good': '#2f7a55', 'bad': '#a8321f', 'pick': '#ffd3a1'},
    ),
):
    s.words['colors'].update({f'line-{n}': colour for n, colour in enumerate(s.pairs, 1)})
    if s.wants('table'):
        save(calm(studio.shoot(plank(23, 23, s.desk, 1, edge=0, corner=0), (22, 22), (1000, 1000), shadow=0, samples=24), s.keep), s.folder / 'table.webp', 50)
    s.file('table', 'What lies behind everything, from above. It is cut to the shape of the screen, so keep it even', (1000, 1000))
    for name, cols, rows, words in (('board', 8, 8, 'every square board'), ('board-tall', 7, 10, 'the board of 7 × 10')):
        side = cols * EDGE / (1 - 2 * EDGE)
        size, longer = (cols + 2 * side, rows + 2 * side), 1000 if cols == rows else 1080
        px = tuple(round(one * longer / max(size)) for one in size)
        if s.wants(name):
            save(calm_ground(studio.shoot(s.board(cols, rows, side), size, px, shadow=0, samples=20), s.quiet), s.folder / f'{name}.webp', s.fine)
        s.file(name, f'The bare ground of {words}, without cells. The frame is 4.5 in a hundred of its width', px)
    if s.wants('cell'):
        made = s.cell()
        save(made if isinstance(made, np.ndarray) else studio.shoot(made, (3, 3), (PX * 3, PX * 3), shadow=0.5)[PX : PX * 2, PX : PX * 2], s.folder / 'cell.webp')
    s.file('cell', 'The lines round one cell, half of each: the next cell has the other half', (PX, PX))
    grey, how, level = s.strand
    for kind, words in KINDS.items():
        if s.wants(f'line-{kind}'):
            save(relief(piece(kind, grey, **how), level), s.folder / f'line-{kind}.webp', 80)
        s.file(f'line-{kind}', f'A line {words}: only its light and shade, black and white. The colour lies under it, 0.24 of a cell wide', (PX, PX))
    for n, colour in enumerate(s.pairs, 1):
        s.sprite(f'mark-{n}', lambda: s.mark(n, colour), f'The mark at both ends of line {n}: a {s.about}', px=128, shadow=0.9, samples=40)


# ---------- the start screen ----------


def strung(material, col, row, steps, cols, rows):
    """A thread from cell to cell: `steps` are the ways it goes, such as 'eess'."""
    path = [np.array(at(col, row, cols, rows))]
    for step in steps:
        path.append(path[-1] + SIDES[step])
    dots = [path[0]]
    for a, b, c in zip(path, path[1:], path[2:]):
        t = np.linspace(0, math.pi / 2, 24)[:, None]
        turned = abs(np.dot(b - a, c - b)) < 0.5
        dots.extend((a + c) / 2 - (c - b) / 2 * np.cos(t) + (b - a) / 2 * np.sin(t) if turned else [b])
    dots = np.array([*dots, path[-1]])
    far = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(dots, axis=0).T))])
    s = np.arange(0, far[-1], 0.02)
    return rope(np.column_stack([np.interp(s, far, dots[:, k]) for k in (0, 1)]), s * 4, 3, 0.54, material)


def spool(colour):
    """Thread on a turned wooden spool, standing."""
    wood = lathe([(0.62, 0), (0.62, 0.16, 0.05), (0.4, 0.3), (0.4, 1.5), (0.62, 1.64), (0.62, 1.8, 0.05), (0.13, 1.8, 0.02), (0.13, 1.4), (0, 1.4)], boxwood(), 4)
    around = np.linspace(0, 2 * math.pi * 11, 1400)
    turns = np.column_stack([0.47 * np.cos(around), 0.47 * np.sin(around), 0.32 + 1.16 * around / around[-1]])
    ring = np.linspace(0, 2 * math.pi, 12, endpoint=False)
    out = np.column_stack([np.cos(around), np.sin(around), 0 * around])
    rings = turns[:, None] + 0.058 * (np.cos(ring)[None, :, None] * out[:, None] + np.sin(ring)[None, :, None] * np.array([0, 0, 1.0]))
    faces = [[i * 12 + j, i * 12 + (j + 1) % 12, (i + 1) * 12 + (j + 1) % 12, (i + 1) * 12 + j] for i in range(len(around) - 1) for j in range(12)]
    return [wood, solid(rings.reshape(-1, 3), faces, clay(colour), 1, smooth=80, name='wound')]


# A puzzle some way on: where each line begins, the way it goes, and how much of it is drawn.
SCENE = [(1, 1, 'sss', 3), (4, 5, 'nnnnw', 2), (1, 0, 'wssssseeen', 10), (3, 2, 'wnneeesssss', 11), (3, 3, 'ws', 0)]


def ground(n):
    """The linen board, with its stitches."""
    stitch = extrude(line([(-0.085, 0), (0.085, 0)], 0.034), 0.03, clay('#b5a284'), 0.014)
    ways = [((c + 0.5) / 3 - n / 2, k - n / 2) for k in range(1, n) for c in range(n * 3)]
    return cloth(n, n, 0.4) + [place(stitch, along, off) for along, off in ways] + [place(stitch, off, along, turn=90) for along, off in ways]


def puzzle(n, lines):
    """A board with its buttons, and as much of each line as is drawn."""
    things = ground(n)
    for number, (colour, (col, row, steps, much)) in enumerate(zip(FLOSS, lines), 1):
        if much:
            things += strung(clay(colour), col, row, steps[:much], n, n)
        x, y = at(col, row, n, n)
        there = np.array([x, y]) + sum(np.array(SIDES[step]) for step in steps)
        one = button(number, colour)
        things += [place(one, x, y, 0.135, turn=3), place(one, *there, 0.135, turn=-4)]
    return things


def table_top():
    spools = [(FLOSS[1], 4.4, 1.7, 20), (FLOSS[0], 4.75, 0.2, 140)]
    return puzzle(6, SCENE) + [place(part, x, y, -0.3, turn=turn) for colour, x, y, turn in spools for part in spool(colour)] + [place(button(6, FLOSS[5]), 4.1, -1.1, -0.3, turn=25), place(button(7, FLOSS[6]), 4.75, -1.9, -0.3, turn=-30)]


art.cover(table_top, table=felt('#4a5d57'), look=(0.75, -0.35, 0), distance=15.6, height=45, turn=-14, fstop=5.6, samples=72)
art.icon(lambda: puzzle(3, [(0, 2, 'nne', 3), (1, 2, 'nen', 3)]), table=felt('#4a5d57'), look=(0, 0, 0), distance=6.6, height=74, turn=0, fstop=16)
