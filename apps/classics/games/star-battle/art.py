"""Draws the pictures of Star Battle: blender/run games/star-battle/art.py [enamel/* cover …] [--draft]

Every region is laid with a ground of its own, ten in all: they differ in colour
and in pattern. A ground is a picture of 3 × 3 cells that goes on without
a seam; a wall runs along the sides of a region, 3 cells long, and goes on too;
a post stands where walls meet."""
from cupboard import *
from workshop import studio

art = Art(__file__, quality=84)
PX = 112
# Cells on a side of a ground, and how much more is drawn, to fade one end into the other.
SPAN, MORE = 3, 0.34
KINDS = range(1, 11)


def calm(picture, keep):
    """The same stuff with less to see in it, so that what lies on it is read."""
    middle = picture[..., :3].mean((0, 1))
    return middle + (picture[..., :3] - middle) * keep


def round_and_round(spots, reach=0.5):
    """Where copies go so that a ground of 3 × 3 cells repeats: `spots` are in cells from its lower left corner."""
    for x, y, *rest in spots:
        for i in (-SPAN, 0, SPAN):
            for j in (-SPAN, 0, SPAN):
                if -reach < x + i < SPAN + MORE + reach and -MORE - reach < y + j < SPAN + reach:
                    yield (x + i, y + j, *rest)


def seamless(picture, across=True, down=True):
    """Cuts a picture to its span, its first strip melting out of what comes after its last."""
    more = round(PX * MORE)
    if across:
        n = picture.shape[1] - more
        t = ((np.arange(more) + 0.5) / more)[None, :, None]
        picture = np.concatenate([picture[:, :more] * t + picture[:, n:] * (1 - t), picture[:, more:n]], 1)
    if down:
        n = picture.shape[0] - more
        t = ((np.arange(more) + 0.5) / more)[:, None, None]
        picture = np.concatenate([picture[:more] * t + picture[n:] * (1 - t), picture[more:n]], 0)
    return picture


# ---------- brass and enamel ----------

ENAMELS = {1: '#27406b', 2: '#2c6350', 3: '#84443c', 4: '#6f8c97', 5: '#54405f', 6: '#1d7480', 7: '#94666f', 8: '#6b6b3a', 9: '#40464e', 10: '#6d6990'}


def pattern(kind):
    """What is drawn on an enamel tile, about its middle."""
    thirds = (-1 / 3, 0, 1 / 3)
    if kind == 1:
        return sum((circle(0.052, 24).move(x, y) for x in thirds for y in thirds if (x, y) != (0, 0)), circle(0.052, 24))
    if kind == 2:
        return sum((line([(x, -0.36), (x, 0.36)], 0.035) for x in (-0.3, -0.1, 0.1)), line([(0.3, -0.36), (0.3, 0.36)], 0.035))
    if kind == 3:
        return outline([(0, 0.36), (-0.36, 0), (0, -0.36), (0.36, 0)]) + outline([(0, 0.3), (-0.3, 0), (0, -0.3), (0.3, 0)])
    if kind == 4:
        wave = lambda y: line([(x, y + 0.045 * math.sin(x * 2 * math.pi / 0.36)) for x in np.linspace(-0.36, 0.36, 33)], 0.032)
        return wave(-0.24) + wave(0) + wave(0.24)
    if kind == 5:
        return ring(0.34, 0.035) + ring(0.2, 0.035)
    if kind == 7:
        arch = lambda x, y: line([(x + 0.12 * math.cos(a), y + 0.12 * math.sin(a)) for a in np.linspace(0, math.pi, 17)], 0.032)
        return sum((arch(x, y) for x, y in ((0, 0.2), (0.24, 0.2), (-0.12, 0), (0.12, 0), (-0.24, -0.2), (0, -0.2), (0.24, -0.2))), arch(-0.24, 0.2))
    if kind == 8:
        square = lambda x, y: line([(x - 0.05, y), (x + 0.05, y)], 0.1)
        return sum((square(x, y) for x, y in ((0.27, -0.27), (-0.27, 0.27), (0.27, 0.27), (0, 0), (0, -0.27), (0, 0.27), (-0.27, 0), (0.27, 0))), square(-0.27, -0.27))
    if kind == 9:
        dash = lambda x, y: line([(x, y - 0.075), (x, y + 0.075)], 0.03) + line([(x - 0.075, y), (x + 0.075, y)], 0.03)
        return dash(-0.22, -0.22) + dash(0.22, -0.22) + dash(-0.22, 0.22) + dash(0.22, 0.22)
    if kind == 10:
        return sum((line([(max(-0.36, d - 0.36), max(-0.36, -0.36 - d)), (min(0.36, d + 0.36), min(0.36, 0.36 - d))], 0.034) for d in (-0.4, -0.2, 0.2, 0.4)), line([(-0.36, -0.36), (0.36, 0.36)], 0.034))
    step = [(-0.36, -0.2), (-0.12, 0.04), (0.12, -0.2), (0.36, 0.04)]
    return sum((line([(x, y + up) for x, y in step], 0.034) for up in (0.08, 0.3)), line([(x, y - 0.14) for x, y in step], 0.034))


def enamel_tile(kind):
    colour = ENAMELS[kind]
    return inlay(tile(0.955, 0.955, 0.12, enamel(colour), 0.07, 0.04), pattern(kind), enamel(blend(colour, '#ffffff', 0.17)))


def enamel_ground(kind):
    one = enamel_tile(kind)
    return [place(plank(5, 5, ink('#141518'), 0.05), 1.5, 1.5, -0.05), *(place(one, x, y) for x, y in round_and_round([(i + 0.5, j + 0.5) for i in range(3) for j in range(3)]))]


def brass_wall():
    return place(rounded_box(6, 0.105, 0.1, 0.045, brass(0.25)), z=0)


def brass_star(r=0.42):
    """Ten flat sides that rise to one point, on a low foot: so low that those towards the window shine."""
    ends = [(r * (1 if k % 2 == 0 else 0.46) * math.sin(math.pi * k / 5), r * (1 if k % 2 == 0 else 0.46) * math.cos(math.pi * k / 5)) for k in range(10)]
    points = [(x * f, y * f, z) for f, z in ((0.97, 0), (1, 0.035), (0.96, 0.06)) for x, y in ends] + [(0, 0, 0.142)]
    faces = [(row + (k + 1) % 10, row + k, row + 10 + k, row + 10 + (k + 1) % 10) for row in (0, 10) for k in range(10)]
    faces += [(20 + (k + 1) % 10, 20 + k, 30) for k in range(10)]
    return solid(points, faces, gold(0.25), smooth=12)


def enamel_cross():
    return extrude(line([(-0.13, -0.13), (0.13, 0.13)], 0.075) + line([(-0.13, 0.13), (0.13, -0.13)], 0.075), 0.035, enamel('#efe6d2'), edge=0.014)


# ---------- sheep and fields ----------

EARTH = '#94694a'


def spread(name, count, near):
    """Spots strewn over 3 × 3 cells, none nearer to another than `near`."""
    luck, spots = chance('spread', name), []
    while len(spots) < count:
        x, y = luck.uniform(0, SPAN, 2)
        if all(math.hypot((x - a + 1.5) % SPAN - 1.5, (y - b + 1.5) % SPAN - 1.5) > near for a, b in spots):
            spots.append((x, y))
    return spots


def field(kind):
    luck = chance('field', kind)
    earth = lambda colour: place(plank(6, 6, felt(colour), 0.05), 1.5, 1.5, -0.05)
    strewn = lambda things, spots: [place(things[int(luck.integers(len(things)))], x, y, 0, turn=luck.uniform(0, 360), scale=luck.uniform(0.85, 1.15)) for x, y in round_and_round(spots)]
    if kind == 1:
        # A meadow with daisies.
        daisy = join(*(place(sphere(0.022, painted('#fbf7ea')), 0.034 * math.cos(a), 0.034 * math.sin(a), 0) for a in np.arange(5) * 2 * math.pi / 5), place(sphere(0.02, painted('#f0b83c')), 0, 0, 0.012))
        tuft = [pebble_shape(0.1, 0.05, 0.05, felt(c), seed=n) for n, c in enumerate(('#5f8f3f', '#6d9d48', '#83b058'))]
        return [earth('#719f4b'), *strewn(tuft, spread('tuft', 60, 0.2)), *strewn([daisy], spread('daisy', 26, 0.4))]
    if kind == 2:
        # Wheat, in rows that run up the page.
        ear = [pebble_shape(0.075, 0.2, 0.09, felt(c), seed=n) for n, c in enumerate(('#d6a544', '#e0b355', '#c99537'))]
        return [earth('#a9782f'), *(place(ear[int(luck.integers(3))], x, y, 0, turn=luck.uniform(-9, 9)) for x, y in round_and_round([((i + 0.5) / 7, (j + 0.5 * (i % 2)) / 7) for i in range(21) for j in range(21)]))]
    if kind == 3:
        # Ploughed land, slantwise.
        ridge = lambda c, n: place(rounded_box(12, 0.13, 0.1, 0.05, clay(c), seed=n), 0, 0, 0)
        ridges = [ridge('#83583c', 1), ridge('#8f6345', 2)]
        return [earth('#5f3d29'), *(place(ridges[k % 2], 1.5 + (k + 0.5) / 4, 1.5, 0, turn=45) for k in range(-16, 16))]
    if kind == 4:
        # Lavender, in rows across.
        tuft = [pebble_shape(0.19, 0.17, 0.13, felt(c), seed=n) for n, c in enumerate(('#8574b5', '#9684c4', '#7767a8'))]
        return [earth('#8f9a62'), *(place(tuft[int(luck.integers(3))], x, y, 0, turn=luck.uniform(0, 360)) for x, y in round_and_round([((i + 0.5) / 8, (j + 0.5) / 3) for i in range(24) for j in range(9)]))]
    if kind == 5:
        # Cabbages, three by three.
        leaf = join(*(place(sphere(0.062, felt(c)), 0.058 * math.cos(a), 0.058 * math.sin(a), 0) for a, c in zip(np.arange(6) * math.pi / 3, ('#3f8572', '#4a937e') * 3)), place(sphere(0.06, felt('#74b79d')), 0, 0, 0.03))
        return [earth(EARTH), *(place(leaf, x, y, 0, turn=luck.uniform(0, 360)) for x, y in round_and_round([((i + 0.5) / 3, (j + 0.5) / 3) for i in range(9) for j in range(9)]))]
    if kind == 7:
        # Tulips, in close rows that run up the page.
        tulip = [join(place(sphere(0.078, painted(c)), 0, 0, 0.05), place(sphere(0.03, painted('#f6d9cf')), 0, 0, 0.115)) for c in ('#d9607a', '#e4798c', '#cc4e6b')]
        return [earth('#4f7a45'), *(place(tulip[int(luck.integers(3))], x, y, 0) for x, y in round_and_round([((i + 0.5) / 4, (j + 0.5 * (i % 2)) / 6) for i in range(12) for j in range(18)]))]
    if kind == 8:
        # Pumpkins among their leaves.
        rib = [place(sphere(0.07, felt('#e07b2c')), 0.055 * math.cos(a), 0.055 * math.sin(a), 0.02) for a in np.arange(7) * 2 * math.pi / 7]
        pumpkin = join(*rib, place(sphere(0.022, felt('#6b6b34')), 0, 0, 0.09))
        leaves = [pebble_shape(0.2, 0.13, 0.05, felt(c), seed=n) for n, c in enumerate(('#4c6b3a', '#5a7a43', '#42602f'))]
        return [earth('#3f4f2c'), *strewn(leaves, spread('leaf', 90, 0.2)), *(place(pumpkin, x, y, 0.03, turn=luck.uniform(0, 360)) for x, y in round_and_round([((i + 0.5) / 2, (j + 0.5) / 2) for i in range(6) for j in range(6)]))]
    if kind == 9:
        # Flax in flower.
        bloom = [sphere(0.034, painted(c)) for c in ('#a9c8ec', '#8fb4e2', '#c0d8f2')]
        return [earth('#6d94a8'), *strewn(bloom, spread('flax', 260, 0.13))]
    if kind == 10:
        # Red cabbages, in rows set apart by half.
        head = join(*(place(sphere(0.075, felt(c)), 0.075 * math.cos(a), 0.075 * math.sin(a), 0) for a, c in zip(np.arange(6) * math.pi / 3, ('#7d3556', '#8f4064') * 3)), place(sphere(0.07, felt('#b0688a')), 0, 0, 0.035))
        return [earth('#b99a72'), *(place(head, x, y, 0, turn=luck.uniform(0, 360)) for x, y in round_and_round([((i + 0.5 * (j % 2)) / 2, (j + 0.5) / 2) for i in range(6) for j in range(6)]))]
    # Mown grass, light and dark bands, slantwise the other way.
    band = [rounded_box(12, 0.3536, 0.05, 0.02, felt(c), seed=n) for n, c in enumerate(('#c3c96f', '#a9b558'))]
    return [earth('#b4bd62'), *(place(band[k % 2], 1.5 + (k + 0.5) / 2, 1.5, 0, turn=-45) for k in range(-10, 10))]


def stone_wall():
    """A dry stone wall, two stones thick."""
    luck, things = chance('wall'), []
    for side in (-0.042, 0.042):
        x = 0.0
        ends = np.cumsum(luck.uniform(0.8, 1.3, 21))
        ends = ends / ends[-1] * SPAN
        for n, end in enumerate(ends):
            one = pebble_shape(end - x + 0.012, luck.uniform(0.095, 0.12), luck.uniform(0.12, 0.17), pebble(('#c9c2b2', '#b3ac9d', '#d6d0c2')[int(luck.integers(3))]), seed=f'{side}{n}', wobble=0.05)
            things += [place(one, (x + end) / 2 + i, side, 0) for i in (-SPAN, 0, SPAN)]
            x = end
    return [place(thing, thing.location.x - SPAN / 2, thing.location.y, 0) for thing in things]


def sheep():
    """A round one, looking at whoever plays."""
    def egg(x, y, z, at, size):
        k = [(v - a) / s for v, a, s in zip((x, y, z), at, size)]
        return (np.sqrt(k[0] ** 2 + k[1] ** 2 + k[2] ** 2) - 1) * min(size)

    def fleece(x, y, z):
        curls = np.sin(x * 44 + np.sin(z * 30)) * np.sin(y * 44 + 1) * np.sin(z * 44 + 2)
        body = melt(egg(x, y, z, (0.03, 0.02, 0.27), (0.31, 0.21, 0.2)), egg(x, y, z, (-0.2, -0.06, 0.4), (0.12, 0.11, 0.1)), 0.05)
        return body + curls * 0.016

    def face(x, y, z):
        head = egg(x, y, z, (-0.26, -0.17, 0.33), (0.085, 0.12, 0.095))
        ears = np.minimum(egg(x, y, z, (-0.385, -0.1, 0.38), (0.06, 0.03, 0.028)), egg(x, y, z, (-0.135, -0.14, 0.38), (0.06, 0.03, 0.028)))
        return melt(head, ears, 0.02)

    leg = rounded_box(0.06, 0.06, 0.16, 0.025, felt('#2e2724'))
    eye = sphere(0.016, painted('#fbf7ea'))
    parts = [
        sculpt(fleece, ((-0.4, -0.3, 0.0), (0.42, 0.3, 0.6)), 0.011, felt('#f3ecdc')),
        sculpt(face, ((-0.5, -0.36, 0.15), (0, 0.05, 0.5)), 0.009, felt('#352d2a')),
        *(place(leg, x, y) for x, y in ((-0.13, -0.09), (0.17, -0.09), (-0.12, 0.1), (0.18, 0.1))),
        place(eye, -0.3, -0.268, 0.34), place(eye, -0.225, -0.268, 0.34),
    ]
    return [place(join(*parts), 0.05, 0, 0, scale=1.12)]


def twigs():
    """Two peeled sticks, one across the other."""
    stick = lambda seed: place(pebble_shape(0.54, 0.1, 0.075, cork('#fdf5e2'), seed=seed, wobble=0.03), 0, 0, 0)
    return [place(stick(1), 0, 0, 0, turn=43), place(stick(2), 0, 0, 0.045, turn=-46)]


# ---------- the skins ----------

GROUND = 'What the cells of a region are laid with, one of ten: 3 × 3 cells, and its right and lower ends go on at its left and upper'
EDGE = 0.02

for s in art.skins(
    enamel=dict(
        name='Brass and enamel', show=['star', 'cross'], ground=enamel_ground, keep=1, wall=brass_wall, post=lambda: disc(0.075, 0.115, brass(0.25), edge=0.03),
        star=brass_star, stand=90, cross=enamel_cross, desk=linen('#2a3138'), base=lambda w: plank(w, w, lacquer('#15171a'), 0.2, 0.05, 0.12),
        colors={'table': '#272d34', 'ink': '#f3ecdd', 'mark': '#ffd36b', 'last': '#ffd36b', 'good': '#8fd6a8', 'bad': '#ff7a63', 'line': '#00000000', 'line-light': '#00000000', 'key': '#3b434c', 'key-ink': '#f3ecdd'},
    ),
    fields=dict(
        name='Sheep and fields', show=['star', 'cross'], ground=field, keep=0.66, wall=stone_wall, post=lambda: pebble_shape(0.24, 0.22, 0.2, pebble('#cfc8b9'), seed=5, wobble=0.05),
        star=sheep, stand=52, cross=twigs, desk=painted('#c8d9da'), base=lambda w: plank(w, w, oak(), 0.3, 0.07, 0.16, seed=3),
        colors={'table': '#c5d6d7', 'ink': '#2b3335', 'mark': '#1d5cb0', 'last': '#1d5cb0', 'good': '#2f7a4d', 'bad': '#c22f1c', 'line': '#2a1c1273', 'line-light': '#fff6e073', 'key': '#eef3f0', 'key-ink': '#2b3335'},
    ),
):
    if s.wants('table'):
        picture = studio.shoot(plank(27, 27, s.desk, 1, edge=0, corner=0), (26, 26), (900, 900), shadow=0, samples=32)
        save(calm(picture, 0.35), s.folder / 'table.webp', 70)
    s.file('table', 'What lies behind everything, from above. It is cut to the shape of the screen, so keep it even', (900, 900))
    if s.wants('board'):
        wide = 8 / (1 - 2 * EDGE)
        save(studio.shoot(s.base(wide), (wide, wide), (900, 900), shadow=0, samples=24), s.folder / 'board.webp', 60)
    s.file('board', 'What the grounds lie on: only its edge shows, 2 in a hundred of its width on each side', (900, 900))
    for kind in KINDS:
        if s.wants(f'ground-{kind}'):
            wide = SPAN + MORE
            points = round(PX * SPAN) + round(PX * MORE)
            picture = studio.shoot(s.ground(kind), (wide, wide), (points, points), shadow=0, samples=48, middle=(wide / 2, SPAN - wide / 2))
            save(calm(seamless(picture), s.keep), s.folder / f'ground-{kind}.webp', 74)
        s.file(f'ground-{kind}', GROUND, (PX * SPAN, PX * SPAN))
    for name, about, turn in (('wall-across', 'A wall between regions, 3 cells long, across. It lies along the middle of the picture and goes on without a seam', 0), ('wall-down', 'The same, down', 90)):
        size = (0.4, SPAN + 1) if turn else (SPAN + 1, 0.4)
        if s.wants(name):
            things = [place(thing, *((-thing.location.y, thing.location.x) if turn else thing.location[:2]), 0, turn=turn) for thing in studio._flat(s.wall())]
            picture = studio.shoot(things, size, tuple(round(v * PX) for v in size), samples=64, shadow=0.9)
            cut_ = slice(PX // 2, PX // 2 + SPAN * PX)
            save(picture[cut_] if turn else picture[:, cut_], s.folder / f'{name}.webp', 80)
        s.file(name, about, (round(0.4 * PX), SPAN * PX) if turn else (SPAN * PX, round(0.4 * PX)))
    s.sprite('post', s.post, 'Stands where walls meet or turn', size=0.5, px=(72, 72))
    s.sprite('star', s.star, 'A star: what the player puts down', px=192, samples=96, **({} if s.stand == 90 else {'camera': 'stand', 'tilt': s.stand, 'foot': 0.3}))
    s.sprite('cross', s.cross, 'A cross: no star goes here', px=128)


# ---------- the start screen ----------

# A board some way on: its regions, its stars, and a cross for each `x`.
REGIONS = ['accdde', 'accdde', 'fccbee', 'fffbee', 'fffeee', 'fffffe']
MARKS = ['*.....', 'xx..*.', '.*x..x', 'xxx...', '......', '..*x..']


def board(crosses=True):
    """Enamel tiles, brass walls and the stars that are down, about the middle of the board."""
    n = len(REGIONS)
    where = lambda col, row: at(col, row, n, n)
    region = lambda col, row: REGIONS[row][col] if 0 <= col < n and 0 <= row < n else ''
    tiles = {letter: enamel_tile(kind) for letter, kind in zip('abcdef', (2, 4, 3, 6, 5, 1))}
    star, cross, wall, post = brass_star(), enamel_cross(), rounded_box(1.05, 0.105, 0.1, 0.045, brass(0.25)), disc(0.075, 0.115, brass(0.25), edge=0.03)
    things, posts = [place(plank(n + 0.36, n + 0.36, lacquer('#15171a'), 0.34, 0.06, 0.14), z=-0.05)], set()
    for row in range(n + 1):
        for col in range(n + 1):
            x, y = where(col, row)
            if region(col, row):
                things.append(place(tiles[region(col, row)], x, y))
                mark = MARKS[row][col]
                if mark == '*' or (mark == 'x' and crosses):
                    things.append(place(star if mark == '*' else cross, x, y, 0.121, turn=chance('turn', row, col).uniform(-4, 4)))
            for other, spot, turn, ends in ((region(col, row - 1), (x, y + 0.5), 0, ((-0.5, 0.5), (0.5, 0.5))), (region(col - 1, row), (x - 0.5, y), 90, ((-0.5, 0.5), (-0.5, -0.5)))):
                if other != region(col, row):
                    things.append(place(wall, *spot, 0.09, turn=turn))
                    posts |= {(round(x + dx, 2), round(y + dy, 2)) for dx, dy in ends}
    return things + [place(post, x, y, 0.09) for x, y in posts]


def scene():
    star = brass_star()
    return [*board(), place(star, 3.72, -2.1, -0.39, turn=20), place(star, 4.2, -1.15, -0.39, turn=-31)]


art.cover(scene, table=linen('#8fa3a6'), look=(0.35, -0.55, 0), distance=14, height=46, turn=-18, light=48, power=1.15, fstop=5, focus=(-0.5, -2.5, 0), samples=96)
art.icon(lambda: board(crosses=False), table=linen('#8fa3a6'), look=(-1.5, 0.5, 0), distance=4.5, height=76, turn=0)
