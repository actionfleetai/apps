"""Draws the pictures of Bump Home: blender/run games/bump-home/art.py [meadow/* cover …] [--draft]

Painted wooden animals on stepping stones in the grass, and turned buoys on
pools of glaze in oak. The board is the same from all four sides: what belongs
to a seat, and the slides, are parts of their own that view.tsx lays over it."""
from types import SimpleNamespace

from cupboard import *

art = Art(__file__, quality=80)

# As in board.ts: how wide the board is, how far out the ring lies, home, a yard and its place.
SHAPES = {20: (8.84, 3.84, 1.14, 0.76, 0.82), 28: (11.3, 5.06, 1.36, 0.96, 1.02)}
SLIDE = {20: 3, 28: 4}
STANDS = dict(size=(1, 1.5), camera='stand', foot=0.33, samples=72)


def out(ring, cell, far=None):
    """A point at the angle of a cell, for a board seen from above with y going up."""
    a = math.radians(225 + (cell + 0.5) * 360 / ring)
    far = SHAPES[ring][1] if far is None else far
    return far * math.sin(a), far * math.cos(a)


def yard_at(ring, corner):
    half = SHAPES[ring][0] / 2 - SHAPES[ring][4]
    return (-half if corner < 2 else half), (-half if corner in (0, 3) else half)


# ---------- signs: one for each corner, told apart by shape alone ----------

HEART = 'M0 .42 C-.2 .22 -.46 .04 -.46 -.18 C-.46 -.36 -.33 -.44 -.21 -.44 C-.11 -.44 -.03 -.38 0 -.29 C.03 -.38 .11 -.44 .21 -.44 C.33 -.44 .46 -.36 .46 -.18 C.46 .04 .2 .22 0 .42 Z'
DROP = 'M0 -.5 C.12 -.24 .34 -.04 .34 .17 C.34 .37 .18 .48 0 .48 C-.18 .48 -.34 .37 -.34 .17 C-.34 -.04 -.12 -.24 0 -.5 Z'
MOON = 'M.16 -.47 A.5 .5 0 1 0 .47 .2 A.42 .42 0 0 1 .16 -.47 Z'
HOUSE = 'M0 -.5 L.52 -.04 L.36 -.04 L.36 .42 L.11 .42 L.11 .12 L-.11 .12 L-.11 .42 L-.36 .42 L-.36 -.04 L-.52 -.04 Z'
ANCHOR = (
    'M0 -.5 A.13 .13 0 0 1 .06 -.25 L.06 -.17 L.22 -.17 L.22 -.07 L.06 -.07 L.06 .34 C.2 .32 .32 .22 .35 .1 L.26 .13 L.4 -.08 L.5 .15 L.43 .13 '
    'C.38 .34 .2 .47 0 .5 C-.2 .47 -.38 .34 -.43 .13 L-.5 .15 L-.4 -.08 L-.26 .13 L-.35 .1 C-.32 .22 -.2 .32 -.06 .34 L-.06 -.07 L-.22 -.07 L-.22 -.17 L-.06 -.17 L-.06 -.25 A.13 .13 0 0 1 0 -.5 Z'
)
LAND = [lambda size: svg(MOON, size * 0.95), lambda size: svg(DROP, size), lambda size: svg(HEART, size), lambda size: star(8, size * 0.52, 0.62)]
SEA = [
    lambda size: circle(size * 0.4), lambda size: outline([(0, size * 0.48), (-size * 0.46, -size * 0.34), (size * 0.46, -size * 0.34)]),
    lambda size: rect(size * 0.72, size * 0.72, size * 0.05), lambda size: outline([(0, size * 0.52), (-size * 0.42, 0), (0, -size * 0.52), (size * 0.42, 0)]),
]

# ---------- animals: soft bodies, painted in patches ----------


def ball(p, middle, radii):
    """About how far a point is from an egg."""
    x, y, z = ((a - b) / r for a, b, r in zip(p, middle, radii))
    k = np.sqrt(x * x + y * y + z * z)
    return (k - 1) * min(radii)


def spike(p, foot, tip, wide, thin):
    """A tapering rod from `foot` to `tip`, round at both ends."""
    foot, tip = np.array(foot, float), np.array(tip, float)
    way = tip - foot
    d = [a - b for a, b in zip(p, foot)]
    t = np.clip(sum(a * w for a, w in zip(d, way)) / (way @ way), 0, 1)
    return np.sqrt(sum((a - t * w) ** 2 for a, w in zip(d, way))) - (wide + (thin - wide) * t)


def ear(p, foot, tip, wide, flat=0.55):
    """A pointed ear, flat from front to back."""
    x, y, z = p
    return spike((x, (y - foot[1]) / flat + foot[1], z), foot, tip, wide, 0.022) * flat ** 0.5


BOX = ((-0.5, -0.45, 0), (0.5, 0.45, 1.4))
BODY = ((0, 0, 0.27), (0.31, 0.29, 0.34))
HEAD = ((0, -0.02, 0.7), (0.29, 0.265, 0.26))


def animal(kind, paints, seed=0):
    """Fox, frog, rabbit or chick, looking at whoever plays."""
    coat, pale, bright, dark = paints
    trunk = lambda p: melt(ball(p, *BODY), ball(p, *HEAD), 0.09)
    made = lambda field, paint, box=BOX: sculpt(lambda x, y, z: field((x, y, z)), box, 0.011, paint, seed)
    # A patch of paint lies a hair above the coat.
    patch = lambda whole, where, paint: made(lambda p: np.maximum(whole(p) - 0.006, where(p)), paint)
    eyes = lambda aside, z, r=0.036, y=-0.262: [place(sphere(r, dark), side * aside, y, z - r) for side in (-1, 1)]

    if kind == 'fox':
        tail = lambda p: melt(spike(p, (0.14, 0.14, 0.1), (0.34, 0.06, 0.22), 0.1, 0.125), spike(p, (0.34, 0.06, 0.22), (0.39, 0.03, 0.6), 0.13, 0.03), 0.06)
        ears = lambda p: np.minimum(ear(p, (-0.17, 0, 0.86), (-0.245, 0.02, 1.17), 0.115), ear(p, (0.17, 0, 0.86), (0.245, 0.02, 1.17), 0.115))
        snout = lambda p: ball(p, (0, -0.235, 0.635), (0.105, 0.125, 0.08))
        face = lambda p: melt(ball(p, *HEAD), snout(p), 0.05)
        coated = lambda p: melt(melt(trunk(p), ears(p), 0.04), snout(p), 0.05)
        # The cheeks are painted on the head alone, so that they end in a clean line at the neck.
        cheeks = lambda p: np.minimum(ball(p, (-0.15, -0.27, 0.575), (0.17, 0.2, 0.115)), ball(p, (0.15, -0.27, 0.575), (0.17, 0.2, 0.115)))
        return join(
            made(coated, coat), made(tail, coat), patch(face, cheeks, pale), patch(coated, lambda p: ball(p, (0, -0.36, 0.25), (0.17, 0.2, 0.2)), pale),
            patch(coated, lambda p: 1.075 - p[2] + 0 * p[0] + 0 * p[1], dark), patch(tail, lambda p: 0.42 + 0.35 * (p[0] - 0.38) - p[2] + 0 * p[1], pale),
            place(sphere(0.042, dark), 0, -0.362, 0.625), *eyes(0.125, 0.75),
        )
    if kind == 'frog':
        wide = lambda p: melt(ball(p, (0, 0, 0.26), (0.34, 0.3, 0.34)), ball(p, (0, -0.02, 0.64), (0.34, 0.28, 0.22)), 0.09)
        knobs = lambda p: np.minimum(ball(p, (-0.19, -0.06, 0.86), (0.125, 0.125, 0.125)), ball(p, (0.19, -0.06, 0.86), (0.125, 0.125, 0.125)))
        feet = lambda p: np.minimum(ball(p, (-0.23, -0.24, 0.03), (0.15, 0.13, 0.075)), ball(p, (0.23, -0.24, 0.03), (0.15, 0.13, 0.075)))
        coated = lambda p: melt(melt(wide(p), knobs(p), 0.05), feet(p), 0.03)
        # The smile: a thin band where a bowl's edge meets the face.
        smile = lambda p: np.maximum(np.abs(np.sqrt(p[0] ** 2 + (p[2] - 0.86) ** 2) - 0.285) - 0.014, np.maximum(np.abs(p[0]) - 0.19, p[1]))
        whites = [place(sphere(0.082, pale), side * 0.19, -0.128, 0.79) for side in (-1, 1)]
        return join(made(coated, coat), patch(coated, lambda p: ball(p, (0, -0.36, 0.24), (0.2, 0.2, 0.2)), pale), patch(coated, smile, dark), *whites, *eyes(0.185, 0.873, 0.042, -0.182))
    if kind == 'rabbit':
        ears = lambda p: np.minimum(ball(p, (-0.125, 0, 1.08), (0.082, 0.06, 0.27)), ball(p, (0.125, 0, 1.08), (0.082, 0.06, 0.27)))
        cheeks = lambda p: np.minimum(ball(p, (-0.055, -0.245, 0.615), (0.075, 0.075, 0.062)), ball(p, (0.055, -0.245, 0.615), (0.075, 0.075, 0.062)))
        coated = lambda p: melt(trunk(p), ears(p), 0.04)
        inner = lambda p: np.minimum(ball(p, (-0.125, -0.07, 1.09), (0.042, 0.06, 0.19)), ball(p, (0.125, -0.07, 1.09), (0.042, 0.06, 0.19)))
        return join(
            made(coated, coat), made(cheeks, pale), patch(coated, inner, pale), patch(coated, lambda p: ball(p, (0, -0.36, 0.24), (0.17, 0.2, 0.21)), pale),
            made(lambda p: ball(p, (0.28, 0.17, 0.16), (0.1, 0.1, 0.1)), pale), place(sphere(0.036, bright), 0, -0.318, 0.625), *eyes(0.13, 0.74),
        )
    wings = lambda p: np.minimum(ball(p, (-0.3, -0.02, 0.34), (0.075, 0.16, 0.17)), ball(p, (0.3, -0.02, 0.34), (0.075, 0.16, 0.17)))
    tuft = lambda p: np.minimum(np.minimum(spike(p, (0, 0, 0.9), (0, 0.02, 1.09), 0.05, 0.022), spike(p, (0, 0, 0.9), (-0.1, 0.02, 1.04), 0.045, 0.02)), spike(p, (0, 0, 0.9), (0.1, 0.02, 1.04), 0.045, 0.02))
    round_ = lambda p: melt(ball(p, (0, 0, 0.27), (0.34, 0.32, 0.34)), ball(p, *HEAD), 0.09)
    coated = lambda p: melt(melt(round_(p), wings(p), 0.03), tuft(p), 0.03)
    beak = lambda p: spike(p, (0, -0.24, 0.655), (0, -0.4, 0.635), 0.085, 0.018)
    feet = lambda p: np.minimum(ball(p, (-0.13, -0.29, 0.02), (0.1, 0.12, 0.045)), ball(p, (0.13, -0.29, 0.02), (0.1, 0.12, 0.045)))
    return join(made(coated, coat), patch(coated, lambda p: ball(p, (0, -0.38, 0.27), (0.2, 0.2, 0.21)), pale), made(beak, bright), made(feet, bright), *eyes(0.14, 0.75))


# ---------- buoys: turned, with a waterline ----------


def buoy(kind, paints, seed=0):
    coat, pale, _, dark = paints
    foot = lathe([(0.27, 0), (0.33, 0.02, 0.02), (0.33, 0.1, 0.04), (0.2, 0.13, 0.02), (0.2, 0.14)], dark, seed)
    band = lambda r, z, high=0.085, top=None: lathe([(r - 0.03, z), (r, z, 0.012), (top or r, z + high, 0.012), ((top or r) - 0.03, z + high)], pale, seed)
    knob = lambda z: join(lathe([(0.035, z - 0.05), (0.035, z + 0.05)], dark, seed), place(sphere(0.062, pale), 0, 0, z + 0.03))
    if kind == 'ball':
        a = np.linspace(-1.15, math.pi / 2, 30)
        return join(foot, lathe([(0.12, 0.1), *zip(0.32 * np.cos(a), 0.43 + 0.32 * np.sin(a))], coat, seed), lathe([(0.29, 0.385), (0.325, 0.39, 0.012), (0.325, 0.47, 0.012), (0.29, 0.475)], pale, seed), knob(0.76))
    if kind == 'cone':
        return join(foot, lathe([(0.2, 0.12), (0.32, 0.15, 0.05), (0.31, 0.28, 0.06), (0.045, 0.98, 0.045), (0, 0.985)], coat, seed), band(0.243, 0.47, 0.1, 0.205))
    if kind == 'can':
        return join(foot, lathe([(0.2, 0.12), (0.285, 0.14, 0.04), (0.285, 0.76, 0.035), (0, 0.76)], coat, seed), band(0.293, 0.42, 0.1), knob(0.8))
    return join(foot, lathe([(0.1, 0.12), (0.12, 0.15, 0.03), (0.33, 0.5, 0.05), (0.06, 0.93, 0.05), (0, 0.94)], coat, seed), lathe([(0.27, 0.455), (0.325, 0.46, 0.012), (0.325, 0.54, 0.012), (0.27, 0.545)], pale, seed))


# ---------- the board, and what is laid on it ----------


def board(ring, s, whole=True):
    size, _, nest, _, _ = SHAPES[ring]
    ground = plank(size, size, s.ground, 0.35, edge=0.07, corner=0.95 if s.soft else 0.6, grain='x', seed=ring)
    ground = holes(ground, [out(ring, cell) for cell in range(ring)], r=0.455, deep=0.07, lip=0.025, inside=s.cell)
    ground = holes(ground, [(0, 0)], r=nest, deep=0.08, bowl=False, lip=0.03, inside=s.nest)
    ground = inlay(ground, s.middle(nest * 0.72), s.line, z=-0.079)
    if whole:
        # A corner where nobody sits is not bare.
        for corner in range(4):
            ground = inlay(ground, s.corner(corner), s.trim, *yard_at(ring, corner), z=0)
    return ground


def band(way, width):
    """The outline of a strip along a curve, with a round end."""
    way = np.array(way)
    along = np.gradient(way, axis=0)
    along /= np.linalg.norm(along, axis=1)[:, None]
    side = np.stack([-along[:, 1], along[:, 0]], 1) * width / 2
    tip = [way[-1] + along[-1] * math.cos(a) * width / 2 + side[-1] * math.sin(a) for a in np.linspace(math.pi / 2, -math.pi / 2, 16)[1:-1]]
    return outline([*(way + side), *tip, *(way - side)[::-1]])


def slides(ring, s):
    """The four slides: a trough each, from the middle of one cell to the rim of another."""
    radius, quarter = SHAPES[ring][1], ring // 4
    made = []
    for corner in range(4):
        # The same curve as `glideOf` in board.ts, but it ends at the rim of the last cell.
        t = np.linspace(0, 1 - 0.36 / SLIDE[ring], 40)
        way = [out(ring, corner * quarter + 1 + k * SLIDE[ring], radius - 0.95 * math.sin(math.pi * k) ** 0.7) for k in t]
        bed = slab(band(way, 0.46), 0.1, s.rail, edge=0.035, foot=0, seed=corner)
        hollow = place(slab(band(way, 0.29), 0.2, s.trough, edge=0, foot=0.02), 0, 0, 0.045)
        # Where it begins, the trough gives way to a round platform.
        head = cut(disc(0.43, 0.12, s.rail, edge=0.04), place(disc(0.34, 0.2, s.trough, edge=0.02), 0, 0, 0.05), inside=s.trough)
        made += [cut(bed, hollow, place(disc(0.4, 0.3), *way[0], -0.1), inside=s.trough), place(head, *way[0], 0)]
        for k in (13, 21, 29):
            (x, y), (x2, y2) = way[k], way[k + 1]
            chevron = line([(-0.05, 0.095), (0.05, 0), (-0.05, -0.095)], 0.045)
            made.append(place(extrude(chevron, 0.004, s.rail, edge=0), x, y, 0.046, turn=math.degrees(math.atan2(y2 - y, x2 - x))))
    return made


def yard(ring_yard, paint, pale, sign):
    dish = disc(ring_yard, 0.09, paint, edge=0.04, rim=0.085, dish=0.05)
    floor = extrude(circle(ring_yard - 0.12), 0.004, pale, edge=0, z=0.039)
    return join(dish, floor, extrude(sign(ring_yard * 0.95), 0.004, paint, edge=0, z=0.042))


def lane(paint, pale, sign):
    return engrave(disc(0.44, 0.07, paint, edge=0.03), sign(0.44), 0.012, pale)


COLOURS = ['red', 'green', 'blue', 'yellow']


def paints(*four, pale, bright, dark):
    return [(painted(colour, coat=0.35), painted(pale, coat=0.3), painted(bright), painted(dark, coat=0.6)) for colour in four]


SKINS = dict(
    meadow=dict(
        name='Meadow', show=['piece-1', 'piece-2', 'piece-3', 'piece-4'], soft=True,
        colors={'table': '#f3e3c8', 'ink': '#43322a', 'mark': '#6f3a96', 'last': '#d98a4e', 'good': '#2f7440', 'bad': '#b23a2a', 'arrow': '#fff6e0', 'edge': '#fff6e0', 'seat1': '#d9603a', 'seat2': '#4a9a55', 'seat3': '#5b86c4', 'seat4': '#eab63c'},
        four=['#dc5f36', '#4a9a4f', '#5887c8', '#f0b935'], pale='#fbf1dc', bright='#e9843a', dark='#33261f',
        make=animal, kinds=['fox', 'frog', 'rabbit', 'chick'], signs=LAND,
        ground=painted('#a0be84', coat=0.15), cell=painted('#f7ecd3', coat=0.15), nest=painted('#f7ecd3', coat=0.15), line=painted('#8db06e'), trim=painted('#f7ecd3'),
        middle=lambda size: svg(HOUSE, size), corner=lambda n: sum((circle(0.105).move(0.16 * math.cos(a), 0.16 * math.sin(a)) for a in np.arange(4) * math.pi * 2 / 5 + 0.3 + math.pi * 2 / 5), circle(0.105).move(0.16 * math.cos(0.3), 0.16 * math.sin(0.3))),
        rail=painted('#a987c4'), trough=painted('#d9c4e6'), die=painted('#fbf3e2', coat=0.6), pips=painted('#6d4a86'),
    ),
    harbour=dict(
        name='Harbour', show=['piece-1', 'piece-2', 'piece-3', 'piece-4'], soft=False,
        colors={'table': '#1f3039', 'ink': '#ece5d6', 'mark': '#ffd27a', 'last': '#d9a558', 'good': '#8fcba0', 'bad': '#f09a88', 'arrow': '#fff4dd', 'edge': '#1b272e', 'seat1': '#b0483a', 'seat2': '#4c7c5c', 'seat3': '#34587f', 'seat4': '#d3a043'},
        four=['#b8483a', '#47795a', '#2f5580', '#d8a13c'], pale='#efe4cc', bright='#c98d4e', dark='#2a2f33',
        make=lambda *what: place(buoy(*what), scale=1.14), kinds=['ball', 'cone', 'can', 'spindle'], signs=SEA,
        ground=oak(coat=0.12), cell=glaze('#a9c4c2'), nest=glaze('#7fa5a8'), line=painted('#e4ece4'), trim=stained('#7a5a3c'),
        middle=lambda size: svg(ANCHOR, size), corner=lambda n: star(4, 0.4, 0.3),
        rail=brass(0.5), trough=painted('#e9e2d0'), die=boxwood(coat=0.5), pips=painted('#233744'),
    ),
)
PLACES = ['at the bottom left', 'at the top left', 'at the top right', 'at the bottom right']

for s in art.skins(**SKINS):
    each = paints(*s.four, pale=s.pale, bright=s.bright, dark=s.dark)
    for n, paint in enumerate(each):
        who = f'the {COLOURS[n]} seat, whose corner is {PLACES[n]}'
        s.sprite(f'piece-{n + 1}', lambda n=n, paint=paint: s.make(s.kinds[n], paint, n), f'The piece of {who}: a {s.kinds[n]}, standing, its foot a fifth up from the lower edge', **STANDS)
    tinted = [painted(blend(colour, s.pale, 0.72), coat=0.1) for colour in s.four]
    for n, paint in enumerate(each):
        s.sprite(f'start-{n + 1}', lambda paint=paint: disc(0.465, 0.07, paint[0], edge=0.03, rim=0.05, dish=0.02), f'The start of the {COLOURS[n]} seat, laid over its cell; an arrow is drawn on it', size=1.06, px=150, samples=40)
        s.sprite(f'lane-{n + 1}', lambda n=n, paint=paint: lane(paint[0], paint[1], s.signs[n]), f'A cell of the {COLOURS[n]} lane, with its sign', px=150, samples=40)
        s.sprite(f'yard-{n + 1}', lambda n=n, paint=paint: yard(0.76, paint[0], tinted[n], s.signs[n]), f'The yard of the {COLOURS[n]} seat, where its pieces wait', size=0.76 * 2.12, px=200 / (0.76 * 2.12), samples=40)
    for ring in SHAPES:
        size = SHAPES[ring][0]
        # Plain paint shows every blotch of a rough render or a small file.
        s.picture(f'board-{ring}', lambda ring=ring: board(ring, s), f'The board of {ring} cells, edge to edge: the ring, home in the middle, and a sign in each corner for when nobody sits there', size=(size, size), px=860, samples=72 if s.soft else 24, quality=92 if s.soft else 80)
        s.sprite(f'slides-{ring}', lambda ring=ring: slides(ring, s), f'The four slides, laid over the board of {ring}', size=(size, size), px=900 / size, samples=24)
    for top in range(1, 7):
        s.sprite(f'die-{top}', lambda top=top: die(top, 2 if top in (1, 6) else 1 if top in (2, 5) else 5, s.die, s.pips, size=0.74, round=0.15, pip=0.08), f'The die, showing {top}', px=150, samples=48)

    s.sprite('die-blank', lambda: rounded_box(0.74, 0.74, 0.74, 0.15, s.die), 'The die before anybody has rolled: no pips', px=150, samples=48)


def scene():
    s = SimpleNamespace(**SKINS['meadow'])
    each = paints(*s.four, pale=s.pale, bright=s.bright, dark=s.dark)
    whole = [board(20, s)]
    for n, paint in enumerate(each):
        tint = painted(blend(s.four[n], s.pale, 0.72), coat=0.1)
        whole += [place(yard(0.76, paint[0], tint, s.signs[n]), *yard_at(20, n)), place(disc(0.465, 0.07, paint[0], edge=0.03, rim=0.05, dish=0.02), *out(20, n * 5), -0.04)]
        whole += [place(lane(paint[0], paint[1], s.signs[n]), *out(20, n * 5 - 1, 3.84 - 1.06 * k), 0) for k in (1, 2)]
    fox, frog, rabbit, chick = (s.make(kind, paint, n) for n, (kind, paint) in enumerate(zip(s.kinds, each)))
    on = lambda thing, cell, turn=0, z=-0.06, far=None: place(thing, *out(20, cell, far), z, turn=turn)
    whole += [on(fox, 17, 14), on(rabbit, 16, 4), place(chick, -0.6, 0.32, -0.08, turn=14), on(frog, 2, 24), on(frog, 19, 10, 0.07, 2.78)]
    whole.append(place(die(6, 2, s.die, s.pips, size=0.74, round=0.15, pip=0.08), 0.75, -2.0, 0, turn=28))
    return whole


LOOK = dict(table=painted('#f3e3c8', coat=0.05))
art.cover(scene, look=(-0.3, -2.3, 0.35), distance=11.5, height=30, turn=8, fstop=9, focus=(0, -3.9, 0.6), **LOOK)
art.icon(scene, look=(0.04, -3.85, 0.62), distance=3.3, height=20, turn=-6, fstop=7, focus=(0, -4.0, 0.6), **LOOK)
