"""Draws the pictures of Chinese checkers: blender/run games/chinese-checkers/art.py

Glass marbles with a ribbon in them on a star of pale wood, and glazed beads on
enamelled steel. No two players' pieces have the same pattern, or the same
outline, so that nobody needs the colours to tell them apart."""
from cupboard import *
from workshop.materials import _recipe
from workshop.shapes import _attribute

art = Art(__file__)

ROW = math.sqrt(3) / 2
# From the middle of an outer hole to the edge of the board; view.tsx has it as half a cell and FRAME.
EDGE = 0.72
FRAME = 0.25


# ---------- the boards ----------


def star_holes(n):
    """Every hole of a star whose points are n rows deep."""
    every = [(q, r, -q - r) for r in range(-2 * n, 2 * n + 1) for q in range(-2 * n, 2 * n + 1)]
    return [(q + r / 2, -r * ROW) for q, r, s in every if min(q, r, s) >= -n or max(q, r, s) <= n]


def star_outline(n, out):
    """The star that lies `out` beyond its outermost holes: round at its tips, sharp in the notches."""
    dots = []
    for k in range(6):
        tip = math.radians(90 + 60 * k)
        x, y = 2 * n * ROW * math.cos(tip), 2 * n * ROW * math.sin(tip)
        dots += [(x + out * math.cos(tip + t), y + out * math.sin(tip + t)) for t in np.linspace(-math.pi / 3, math.pi / 3, 17)]
        notch = tip + math.pi / 6
        far = n + out / math.cos(math.pi / 6)
        dots.append((far * math.cos(notch), far * math.sin(notch)))
    return outline(dots)


def star_lines(n, width):
    """The ways a marble can go: every line of holes, in three directions."""
    lines = Strokes([])
    holes_ = {(round(x, 3), round(y, 3)) for x, y in star_holes(n)}
    for a in (0, 60, 120):
        dx, dy = math.cos(math.radians(a)), math.sin(math.radians(a))
        for x, y in star_holes(n):
            if (round(x - dx, 3), round(y - dy, 3)) in holes_:
                continue
            k = 0
            while (round(x + (k + 1) * dx, 3), round(y + (k + 1) * dy, 3)) in holes_:
                k += 1
            if k:
                lines += line([(x, y), (x + k * dx, y + k * dy)], width, round=False)
    return lines


def square_lines(n, width):
    lines = grid(n, n, width, points=True)
    for k in range(-(n - 2), n - 1):
        a, b = max(0, k), min(n - 1, n - 1 + k)
        half = (n - 1) / 2
        lines += line([(a - half, a - k - half), (b - half, b - k - half)], width, round=False)
        lines += line([(a - half, half - a + k), (b - half, half - b + k)], width, round=False)
    return lines


def cups(where, r, deep, lip, material):
    """The hollows themselves, all in one, from the same block as the board. Set into plain
    round holes: a rim that rolled over into a face as large as a board would throw streaks on it."""
    big = (r * r + deep * deep) / (2 * deep)
    bowl = [(big * math.sin(t), big - deep - big * math.cos(t)) for t in np.linspace(0.02, math.asin(r / big), 16)]
    side = [(x, min(z, 0) - lip) for x, z in bowl] + [(r + lip * math.sin(t), -lip * math.cos(t)) for t in np.linspace(0.3, math.pi / 2, 7)]
    around = 48
    points, faces, dark = [], [], []
    for x, y in where:
        first = len(points)
        for d, z in side:
            for k in range(around):
                a = 2 * math.pi * k / around
                points.append((x + d * math.cos(a), y + d * math.sin(a), z))
                # The side towards the window lies in its own shade.
                towards = max(0, (-0.6 * math.cos(a) + 0.8 * math.sin(a)) * d / r)
                dark.append(min(0.75, math.sqrt(max(0, -z) / (deep + lip)) * (0.3 + 0.7 * towards)))
        for n in range(len(side) - 1):
            at_ = first + n * around
            faces += [[at_ + k, at_ + (k + 1) % around, at_ + around + (k + 1) % around, at_ + around + k] for k in range(around)]
        faces.append([first + k for k in range(around)])
    thing = solid(points, faces, material, seed='star', grain='x', spin=12, smooth=60)
    _attribute(thing.data, 'deep', 'FLOAT', dark)
    return thing


def drilled(s, plate, lines, where):
    whole = inlay(plate, lines, s.line, z=0)
    r, deep, lip = s.hole
    drill = disc(r + lip, 1, edge=0)
    whole = cut(whole, join(*[place(drill, x, y, -deep - 2 * lip) for x, y in where]))
    return join(whole, cups(where, r, deep, lip, s.inside or s.wood))


def plate(s, shape):
    """The board itself, its top at z = 0: a rim of brass below it, if the skin has one."""
    top = place(slab(shape(EDGE - (0.1 if s.rim else 0)), 0.5, s.wood, edge=0.09, seed='star', grain='x', spin=12), z=-0.5, vary=0)
    return join(top, place(slab(shape(EDGE), 0.4, s.rim, edge=0.06), z=-0.44)) if s.rim else join(top)


def star_board(s, n):
    return drilled(s, plate(s, lambda out: star_outline(n, out)), star_lines(n, 0.03), star_holes(n))


def square_board(s):
    where = [at(i, j, 10, 10) for i in range(10) for j in range(10)]
    return drilled(s, plate(s, lambda out: rect(9 + 2 * out, 9 + 2 * out, out)), square_lines(10, 0.03), where)


# ---------- marbles ----------


@_recipe
def swirl(g, p, colour, ribbon, arms=3, twist=7.0, wide=0.3, eye=0.0, glint=0.0):
    """Clear coloured glass with a ribbon of white glass turned into it, as seen from above.
    `arms` 0 is a cat's eye, a single leaf; `eye` puts a drop in the middle.
    `glint` is the window's reflection as a clear bright spot: from straight above it is too faint to say 'glass'."""
    x, y, z = g.split(g.node('ShaderNodeTexCoord', out='Object') + (0.0, 0.0, -0.4))
    wave = (g.noise(p, 3.2, 2) - 0.5) * 0.9
    r = g.length(g.join(x, y, 0.0)) * 2.5
    if arms:
        angle = g.math('ARCTAN2', y, x)
        band = g.math('SINE', angle * float(arms) + r * twist + wave) * 0.5 + 0.5
        # The ribbon runs together in the middle and thins out towards the edge.
        band = g.smooth(band + (0.6 - r) * 0.12, 1 - wide - 0.12, 1 - wide + 0.1)
    else:
        lens = g.math('ABSOLUTE', x * 2.5 + wave * 0.12) * 2.6 + g.math('ABSOLUTE', y * 2.5) * 1.05
        band = g.smooth(lens, 0.72, 0.98, 1.0, 0.0)
    if eye:
        band = g.math('MAXIMUM', band, g.smooth(r, eye - 0.06, eye + 0.06, 1.0, 0.0))
    # Thick glass: deep at the rim, and bright on the side where the light comes out again.
    lit = g.smooth(x * 1.4 - y * 1.5, 0.15, 0.85)
    glass_ = g.mix(shade(colour, -0.05), shade(colour, -0.45), g.smooth(r, 0.6, 1.02))
    glass_ = g.mix(glass_, shade(colour, 0.45), lit * 0.75)
    ribbon_ = g.mix(ribbon, blend(ribbon, colour, 0.55), g.smooth(r, 0.5, 1.0))
    body = g.mix(glass_, ribbon_, band)
    if glint:
        nx, ny, _ = g.split(g.node('ShaderNodeNewGeometry', out='Normal'))
        # Along the rim and narrow across it, as a window bends on a ball.
        along, across = (nx + ny) * 0.707, (ny - nx) * 0.707 - 0.62
        spot = g.smooth(g.length(g.join(along * 0.5, across, 0.0)), 0.085, 0.15, 1.0, 0.0)
        body = g.mix(body, '#ffffff', spot * glint)
    return g.surface(body, 0.3, coat=1.0, coat_rough=0.02, shine=0.4), colour


MARBLES = [
    ('blue with three white arms', ('#1f5fc4', '#f4f8ff', 3, 5.0, 0.34)),
    ('amber with one dark leaf', ('#ffb224', '#6b2a08', 0)),
    ('white with fine blue lines', ('#ffffff', '#4f7fae', 5, 3.0, 0.2)),
    ('red with two broad yellow arms', ('#c3202c', '#ffd98a', 2, 6.5, 0.4)),
    ('green with a pale drop in the middle', ('#178a50', '#eaf7c8', 1, 0.0, -0.4, 0.42)),
    ('black with four thin white arms', ('#23222c', '#e9e6f2', 4, -5.0, 0.2)),
]


def marble(k, **more):
    return sphere(0.4, swirl(*MARBLES[k][1], **more), seed=f'marble{k}')


# ---------- beads ----------


def petals(n, r, deep):
    """A round outline with n waves."""
    return outline([((r + deep * math.cos(n * a)) * math.sin(a), (r + deep * math.cos(n * a)) * math.cos(a)) for a in np.linspace(0, 2 * math.pi, 180, endpoint=False)])


BEADS = [
    ('round and blue', '#3f8fe0', lambda: circle(0.37), 0.12),
    ('six-sided and yellow', '#ffc02e', lambda: petals(6, 0.375, 0.022), 0.12),
    ('white, a flower of five petals', '#fbf6ea', lambda: petals(5, 0.35, 0.05), 0.07),
    ('square and red', '#f0503c', lambda: rect(0.64, 0.64, 0.15), 0.12),
    ('three-sided and green', '#43b56a', lambda: petals(3, 0.355, 0.06), 0.12),
    ('violet, a star of seven points', '#a463d8', lambda: petals(7, 0.365, 0.035), 0.07),
]


def bead(k):
    _, colour, shape, edge = BEADS[k]
    body = slab(shape(), 0.26, glaze(colour), edge=edge, foot=0.06, steps=9)
    return holes(body, [(0, 0)], r=0.1, deep=0.09, lip=0.035, inside=glaze(shade(colour, -0.55)))


for s in art.skins(
    marbles=dict(
        name='Marbles', show=['marble-1', 'marble-2', 'marble-4'],
        colors={
            'table': '#21403c', 'ink': '#f5efe0', 'mark': '#ffd76a', 'spot': '#0f7d78', 'last': '#c2451b', 'good': '#8fd18a', 'bad': '#ef8a7a', 'lit': '#fffaf0',
            'seat-1': '#2f6fd0', 'seat-2': '#e8921a', 'seat-3': '#ffffff', 'seat-4': '#c8303a', 'seat-5': '#1f9058', 'seat-6': '#33313c',
        },
        wood=maple(), rim=None, line=ink('#a97e4e'), inside=None, hole=(0.28, 0.13, 0.03), piece=lambda k: marble(k, glint=0.95), looks=[one[0] for one in MARBLES],
    ),
    enamel=dict(
        name='Enamel', show=['marble-2', 'marble-3', 'marble-4'],
        colors={
            'table': '#efd9c3', 'ink': '#2b3440', 'mark': '#1d6f8c', 'spot': '#ffd34d', 'last': '#ff8f5a', 'good': '#3f8f6b', 'bad': '#d8432f', 'lit': '#17323f',
            'seat-1': '#58a5f0', 'seat-2': '#ffc93f', 'seat-3': '#fffaf0', 'seat-4': '#f3624f', 'seat-5': '#57c67d', 'seat-6': '#b67be6',
        },
        wood=enamel('#1d4a5c'), rim=brass(), line=ink('#3d7185'), inside=enamel('#9cc4c4'), hole=(0.2, 0.07, 0.03), piece=bead, looks=[one[0] for one in BEADS],
    ),
):
    for k in range(6):
        s.sprite(f'marble-{k + 1}', lambda: s.piece(k), f'What seat {k + 1} plays with, seen from above: {s.looks[k]}')
    for name, n in (('star', 4), ('star-small', 3)):
        s.picture(
            name, lambda: star_board(s, n), f'The star with {len(star_holes(n))} hollows, from above. The outer hollows are {EDGE} from the edge; the space between two is 1',
            size=(3 * n + 1 + 2 * FRAME, 4 * n * ROW + 1 + 2 * FRAME), px=1190 if n == 4 else 900,
        )
    s.picture('square', lambda: square_board(s), f'The square board of 10 × 10 hollows, from above, {EDGE} from the outer ones to its edge', size=(10 + 2 * FRAME, 10 + 2 * FRAME), px=900)


# ---------- the pictures of the game ----------


def scene(rows):
    """The pale star with marbles in the middle of a game: a letter for each hole, from the far tip on."""
    looks = dict(name='', wood=maple(), rim=None, line=ink('#a97e4e'), inside=None, hole=(0.28, 0.13, 0.03))
    board = star_board(type('Looks', (), looks), 4)
    # Their middle is where they turn about.
    men = [join(place(marble(k), z=-0.4, vary=0)) for k in range(6)]
    things = [board]
    for k, ((x, y), who) in enumerate(zip(star_holes(4), ''.join(rows.split()))):
        if who != '.':
            # Each lies as it came to rest: its ribbon looks another way.
            things.append(place(men[int(who) - 1], x, y, 0.29, turn=k * 47 % 360, tilt=k * 31 % 70 - 10))
    return things


PLAY = """
2 22 .22 22.2
....2........ ....2.1..... ..1.2.1.... ...214.... ...1.2...
....4.1... ....1.2.4.. ....1..1.... ......1......
1.11 .1. 1. 1
"""

art.cover(lambda: scene(PLAY), look=(0, -0.6, 0), distance=26, height=44, turn=-14, lens=85, fstop=9, focus=(0, -2.5, 0.3), table=felt("#256045"))
art.icon(lambda: scene(PLAY), look=(0.4, 1.0, 0.3), distance=3.9, height=48, turn=-14, lens=85, fstop=9, table=felt('#21403c'))
