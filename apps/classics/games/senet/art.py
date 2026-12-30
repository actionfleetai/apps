"""Draws the pictures of Senet: blender/run games/senet/art.py [faience/* cover …] [--draft]

`board` lies: three rows of ten, with a frame FRAME wide, and below it the two boxes
for the pieces that are off. `board-tall` is the same board standing up, for a phone,
with the boxes at its right: the first row is then the left column. The marks of the
houses are upright on both, so they are two pictures and not one turned."""
from cupboard import *

art = Art(__file__)
FRAME = 0.3


# ---------- the marks of the houses, drawn after the old signs ----------


def curve(points, n=10, closed=False):
    """A smooth line through points."""
    p = [points[-1], *points, *points[:2]] if closed else [points[0], *points, points[-1]]
    p = np.array(p, float)
    t = np.linspace(0, 1, n, endpoint=False)[:, None]
    runs = [0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3) for a, b, c, d in zip(p, p[1:], p[2:], p[3:])]
    return [tuple(q) for q in np.concatenate(runs if closed else [*runs, p[-2:-1]])]


def full(symbol):
    return Strokes(symbol.loops)


def life():
    loop = curve([(0, 0.0), (-0.13, 0.15), (-0.12, 0.29), (0, 0.36), (0.12, 0.29), (0.13, 0.15)], closed=True)
    return line(loop, 0.065, closed=True) + line([(-0.2, -0.02), (0.2, -0.02)], 0.085) + line([(0, 0), (0, -0.35)], 0.085)


def beauty():
    body = curve([(0, 0.02), (-0.1, -0.08), (-0.16, -0.22), (-0.09, -0.34), (0, -0.37), (0.09, -0.34), (0.16, -0.22), (0.1, -0.08)], closed=True)
    return full(outline(body)) + line([(0, 0), (0, 0.36)], 0.06) + line([(-0.13, 0.27), (0.13, 0.27)], 0.06) + line([(-0.1, 0.15), (0.1, 0.15)], 0.05)


def water():
    waves = Strokes([])
    for y in (0.22, 0, -0.22):
        waves += line([(-0.36 + 0.09 * k, y + (0.055 if k % 2 else -0.055)) for k in range(9)], 0.055)
    return waves


def feather():
    """One plume, its tip bent over, with two slits in its vane and a bare quill."""
    left = curve([(-0.02, -0.22), (-0.085, -0.1), (-0.1, 0.1), (-0.07, 0.28), (0.02, 0.37), (0.115, 0.33), (0.125, 0.23), (0.085, 0.18)])
    slits = [(0.085, 0.1), (0.015, 0.03), (0.08, 0.04), (0.075, -0.04), (0.01, -0.11), (0.065, -0.1), (0.02, -0.22)]
    return full(outline(left + slits)) + line([(0, -0.2), (0, -0.37)], 0.05)


def suns():
    one = line(circle(0.138, 32).loops[0], 0.05, closed=True) + full(circle(0.05))
    return one.move(-0.19, 0) + one.move(0.19, 0)


def eye():
    brow = line(curve([(-0.34, 0.17), (-0.16, 0.29), (0.08, 0.28), (0.35, 0.17)]), 0.06)
    lids = line(curve([(-0.34, 0.01), (-0.17, 0.13), (0.02, 0.14), (0.35, 0.02)])[:-1] + curve([(0.35, 0.02), (0.05, -0.08), (-0.15, -0.09), (-0.34, 0.01)]), 0.05)
    tear = line(curve([(-0.06, -0.08), (-0.07, -0.2), (-0.12, -0.33)]), 0.055)
    curl = line(curve([(0.03, -0.08), (0.1, -0.22), (0.24, -0.32), (0.35, -0.27), (0.33, -0.17), (0.25, -0.19)]), 0.05)
    return brow + lids + tear + curl + full(circle(0.085).move(-0.04, 0.03))


def feathers():
    return feather().move(-0.28, 0) + feather() + feather().move(0.28, 0)


MARKS = {15: life, 26: beauty, 27: water, 28: feathers, 29: suns, 30: eye}


# ---------- the board ----------


def square(n, tall):
    """The middle of a square: 1 to 30 along the S."""
    row, k = divmod(n - 1, 10)
    along = 9 - k if row == 1 else k
    return at(row, along, 3, 10) if tall else at(along, row, 10, 3)


def bends(tall):
    """Where the way turns from one row to the next: a small arrow in the frame."""
    marks = Strokes([])
    for a, b in ((10, 11), (20, 21)):
        (x, y), (u, v) = square(a, tall), square(b, tall)
        out = 0.63 if a == 10 else -0.63
        dots = [(x, y - out), (u, v - out)] if tall else [(x + out, y), (u + out, v)]
        (p, q) = (np.array(d, float) for d in dots)
        way = (q - p) / np.linalg.norm(q - p)
        side = np.array([-way[1], way[0]])
        p, q = p + way * 0.18, q - way * 0.18
        marks += line([p, q], 0.045) + line([q - way * 0.11 + side * 0.075, q, q - way * 0.11 - side * 0.075], 0.045)
    return marks


def set_in(s, tall):
    """Glazed squares let into a block of ebony, with a line of gold about them."""
    w, h = (3, 10) if tall else (10, 3)
    parts = [plank(w + 2 * FRAME, h + 2 * FRAME, s.wood, 0.4, edge=0.06, corner=0.1, grain='y' if tall else 'x', seed='box')]
    rim = rect(w + 0.13, h + 0.13, 0.05) + rect(w + 0.07, h + 0.07, 0.04)
    parts[0] = inlay(inlay(parts[0], rim, s.trim), bends(tall), s.trim)
    for n in range(1, 31):
        x, y = square(n, tall)
        tone = s.house if n in MARKS else s.squares[int(chance('tone', n).integers(len(s.squares)))]
        one = tile(0.92, 0.92, 0.09, tone, corner=0.05, edge=0.03, seed=n)
        if n in MARKS:
            one = inlay(one, MARKS[n](), s.mark)
        parts.append(place(one, x, y, -0.05))
    return parts


def carved(s, tall):
    """One slab of stone: hollow squares, and marks cut in and rubbed with ochre. It is
    cut along its beds: across them they look like the grain of wood."""
    w, h = (3, 10) if tall else (10, 3)
    parts = [plank(w + 2 * FRAME, h + 2 * FRAME, s.stone, 0.4, edge=0.09, corner=0.14, seed='slab', grain='z')]
    parts[0] = inlay(parts[0], bends(tall), s.mark)
    # The ground of the squares lies a little below the bars between them.
    parts.append(slab(rect(w, h), 0.02, s.groove, edge=0, grain='z'))
    for n in range(1, 31):
        x, y = square(n, tall)
        one = tile(0.93, 0.93, 0.075, s.house if n in MARKS else s.square, corner=0.07, edge=0.045, seed=n, grain='z')
        if n in MARKS:
            one = inlay(one, MARKS[n](), s.mark)
        parts.append(place(one, x, y, 0))
    return parts


def boxes(s, tall):
    """Where the pieces go that are off: one for each side. view.tsx has the same places."""
    middles = [(1.9, 4.35), (1.9, -4.35)] if tall else [(-3.75, -1.95), (3.75, -1.95)]
    return [place(s.box(n), x, y) for n, (x, y) in enumerate(middles)]


def joined(n):
    return tray(2.86, 1.66, ebony(), 0.16, 0.12, linen('#94603c'), corner=0.1, seed=f'box{n}')


def hollowed(n):
    """A block with a hollow in it, cut along its beds as the board is."""
    block = plank(3.1, 1.9, sandstone('#bd8d5b'), 0.4, edge=0.05, corner=0.12, seed=f'box{n}', grain='z')
    hollow = place(slab(rect(2.8, 1.6, 0.1), 0.5, sandstone('#a67747'), edge=0), z=-0.16)
    return cut(block, hollow, inside=sandstone('#a67747'))


def table(s, tall):
    """The board and its boxes, on nothing. Its middle is that of the picture."""
    x, y = (-1.65, 0) if tall else (0, 1.4)
    things = s.make(s, tall)
    for one in things:
        one.location.x += x
        one.location.y += y
    return things + boxes(s, tall)


# ---------- the pieces and the sticks ----------


def cone(material, band=None):
    body = [(0, 0), (0.34, 0, 0.03), (0.34, 0.09, 0.03), (0.3, 0.12, 0.02), (0.13, 0.64, 0.05), (0.16, 0.69, 0.03), (0.12, 0.81, 0.05), (0, 0.83)]
    whole = lathe(body, material)
    return join(whole, place(lathe([(0, 0), (0.308, 0, 0.01), (0.296, 0.055, 0.01), (0, 0.055)], band), z=0.118)) if band else whole


def spool(material, band=None):
    body = [(0, 0), (0.36, 0, 0.04), (0.36, 0.1, 0.04), (0.23, 0.2, 0.08), (0.2, 0.29, 0.08), (0.23, 0.38, 0.08), (0.35, 0.48, 0.04), (0.35, 0.58, 0.04), (0, 0.58)]
    whole = lathe(body, material)
    return join(whole, place(lathe([(0, 0), (0.25, 0, 0.02), (0.25, 0.06, 0.02), (0, 0.06)], band), z=0.26), place(lathe([(0, 0), (0.2, 0), (0.2, 0.006), (0, 0.006)], band), z=0.578)) if band else whole


STICK = (0.56, 2.7)


LONG, WIDE = 2.46, 0.36


def half_round(low, high, material, r=WIDE / 2):
    """A stick split lengthways, from y = low to high, on its flat side. Its ends are half round, as those of the flat side."""
    a = np.linspace(0, math.pi, 25)
    # Close together where they are round.
    ends = (low + high) / 2 + (high - low) / 2 * np.sin(np.linspace(-math.pi / 2, math.pi / 2, 61))
    points, faces = [], []
    for y in ends:
        size = r * max(0.0004, 1 - max(0, (abs(y) - LONG / 2 + r) / r) ** 2) ** 0.5
        points += [(-size * math.cos(t), y, size * 0.94 * math.sin(t)) for t in a]
    n = len(a)
    for k in range(len(ends) - 1):
        faces += [[k * n + j, k * n + j + 1, (k + 1) * n + j + 1, (k + 1) * n + j] for j in range(n - 1)]
        faces.append([k * n, (k + 1) * n, (k + 1) * n + n - 1, k * n + n - 1])
    faces += [list(range(n)), [len(points) - n + j for j in reversed(range(n))]]
    return solid(points, faces, material, grain='y', smooth=60)


def stick(s, flat):
    """A split stick, straight up: its flat side with its marks, or its round back with two bands about each end."""
    ends = (-0.92, -0.82, 0.82, 0.92)
    if not flat:
        return join(half_round(-LONG / 2, LONG / 2, s.back), *(half_round(y - 0.022, y + 0.022, s.band, WIDE / 2 + 0.008) for y in ends))
    lines = line([(0, -0.5), (0, 0.5)], 0.035)
    for y in ends:
        lines += line([(-0.13, y), (0.13, y)], 0.03)
    return inlay(slab(rect(WIDE, LONG, 0.17), 0.13, s.flat, edge=0.025, grain='y'), lines, s.lines)


faience = dict(
        make=set_in, wood=ebony(), trim=gold(), squares=[glaze('#3d9d9c'), glaze('#47a7a2'), glaze('#379395')], house=glaze('#a8d3c4'), mark=ink('#12304a'),
        one=ivory(), one_band=glaze('#c98f2e'), two=glaze('#1c2a55'), two_band=ivory('#f0dcae'), flat=ivory('#ecdcb8'), back=stained('#1f6f78'), band=gold(), lines=ink('#7a2a1c'), table=stained('#4b3122', coat=0.1), box=joined)

for s in art.skins(
    faience=dict(
        name='Faience and Ebony', show=['piece-1', 'piece-2', 'stick-1'],
        colors={'table': '#46302a', 'ink': '#f5ead8', 'mark': '#ffc94d', 'last': '#e9b44c', 'good': '#9bd18a', 'bad': '#f09a88', 'number': '#0d3638'},
        **faience),
    sandstone=dict(
        name='Sandstone', show=['piece-1', 'piece-2', 'stick-1'],
        colors={'table': '#e2d6bf', 'ink': '#38271a', 'mark': '#0f6f7d', 'last': '#94561c', 'good': '#2f6b2a', 'bad': '#a32c17', 'number': '#6b4526'},
        make=carved, stone=sandstone('#bd8d5b'), square=sandstone('#d9b484'), house=sandstone('#ecd3a8'), groove=sandstone('#8a5f38'), mark=ink('#9c3320'),
        one=marble_white(), one_band=None, two=marble_black(), two_band=None, flat=boxwood(), back=stained('#5a2f1f'), band=boxwood(), lines=ink('#38271a'),
        box=hollowed, table=None, from_=['tops/linen']),
):
    s.sprite('piece-1', lambda: cone(s.one, s.one_band), 'A piece of the first side: a cone, seen a little from above', camera='stand', foot=0.27)
    s.sprite('piece-2', lambda: spool(s.two, s.two_band), 'A piece of the second side: a spool, seen a little from above', camera='stand', foot=0.3)
    s.sprite('stick-0', lambda: stick(s, False), 'A throwing stick, its round back up: it does not count', size=STICK, px=120)
    s.sprite('stick-1', lambda: stick(s, True), 'A throwing stick, its flat side up: it counts 1', size=STICK, px=120)
    if s.table:
        s.picture('table', lambda: plank(20, 20, s.table, 0.2, edge=0.01, corner=0, strips=5), 'Behind everything: a wooden table', size=(12, 12), px=900)
    for name, tall, about in (('board', False, 'The board lying, 10 × 3 squares, with a frame 0.3 of a square wide, and below it a box for the pieces of each side'),
                              ('board-tall', True, 'The board standing, 3 × 10 squares, the first row at the left, and a box for the pieces of each side: for a phone')):
        size = (7.1, 10.8) if tall else (10.8, 6.6)  # 0.1 all round is for the shadow.
        s.picture(name, lambda: table(s, tall), about, size=size, shadow=1)


# ---------- the cover ----------


class Scene:
    """The materials of the first skin, for the photographs."""
    __getattr__ = faience.__getitem__


def scene():
    s = Scene()
    things = set_in(s, False)
    for piece, squares in ((cone(s.one, s.one_band), (26, 24, 12, 13, 18, 3)), (spool(s.two, s.two_band), (29, 22, 23, 16, 9, 7, 5))):
        for n in squares:
            x, y = square(n, False)
            things.append(place(piece, x, y, 0.04, turn=n * 37))
    # The throw lies in front of the board: three flat sides up.
    for n, (x, y, turn) in enumerate(((0.35, -2.65, 84), (0.75, -3.35, 97), (3.35, -2.75, 100), (3.6, -3.4, 85))):
        things.append(place(stick(s, n != 1), x, y, -0.4, turn=turn))
    return things


art.cover(scene, look=(2.3, -1.1, 0), distance=13.5, height=33, turn=-24, fstop=9, power=1.12, focus=(2.0, -1, 0.3))
art.icon(scene, look=(3.35, -0.75, 0.2), distance=5.4, height=36, turn=-22, fstop=11)
