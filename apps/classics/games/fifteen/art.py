"""Draws the pictures of Fifteen: blender/run games/fifteen/art.py"""
from types import SimpleNamespace
from cupboard import *

art = Art(__file__, quality=74)
DEEP, WALL = 0.3, 0.36
SIDE = 4 + 2 * WALL

# ---------- tiles and trays ----------


def wooden(s, name):
    body = tile(0.968, 0.968, 0.26, s.piece, corner=0.085, edge=0.045, seed=f'tile {name}', grain='y')
    return engrave(body, letter(name, 0.5 if int(name) < 10 else 0.44, 'serif', space=0.95), 0.022, s.mark) if name else body


def fired(s, name):
    """A plate of enamel, as beside the doors of old houses."""
    body = tile(0.965, 0.965, 0.2, s.piece, corner=0.13, edge=0.07, seed=f'tile {name}')
    if not name:
        return body
    body = inlay(body, rect(0.8, 0.8, 0.075) + rect(0.765, 0.765, 0.06), s.mark, z=0.2)
    return inlay(body, letter(name, 0.42 if int(name) < 10 else 0.38, 'sans', space=0.96).bolder(0.006), s.mark, z=0.2)


def polished(s, name):
    body = tile(0.965, 0.965, 0.24, s.piece, corner=0.1, edge=0.06, seed=f'tile {name}')
    return engrave(body, letter(name, 0.5 if int(name) < 10 else 0.44, 'serif', space=0.95), 0.02, s.mark) if name else body


def corners(material, reach=0.62, wide=0.3, h=0.03):
    """A flat brass angle with three screws, for each corner of the tray."""
    half = SIDE / 2
    angle = outline([(0, 0), (reach, 0), (reach, -wide), (wide, -wide), (wide, -reach), (0, -reach)])
    plate = extrude(angle.scale(0.94).move(0.02, -0.02), h, material, edge=0.012)
    for x, y in ((0.155, -0.155), (0.47, -0.155), (0.155, -0.47)):
        screw = engrave(disc(0.062, 0.028, material, edge=0.014), rect(0.13, 0.016).turn(35 + 80 * x), 0.012, ink('#4a3416'))
        plate = join(plate, place(screw, x, y, h - 0.006))
    return [place(plate, half * a, half * b, DEEP, turn) for a, b, turn in ((-1, 1, 0), (1, 1, -90), (1, -1, 180), (-1, -1, 90))]


def dish(body, floor, bead, corner=0.32, width=0.1):
    """A tray without joints, with a coloured bead round its rim."""
    walls = extrude(rect(SIDE, SIDE, corner) + rect(4.03, 4.03, 0.12), DEEP + 0.1, body, edge=0.07, z=-0.1)
    rim = extrude(rect(SIDE, SIDE, corner) + rect(SIDE - 2 * width, SIDE - 2 * width, corner - width), 0.09, bead, edge=0.04, z=DEEP - 0.045)
    ground = slab(rect(4.1, 4.1), 0.1, floor, edge=0, foot=0)
    return [walls, rim, place(ground, 0, 0, -0.1)]


# ---------- the pictures ----------


def village():
    """A toy village of painted wood by a river."""
    luck = chance('village')
    ground = plank(40, 40, felt('#8fa75f'), 0.3, edge=0, corner=0)
    bank = [(-9, 1.2), (-6, 0.7), (-3.6, 1.5), (-1.4, 0.9), (0.4, -0.7), (2.2, -1.5), (4.2, -1.3), (6, -2.4), (9, -3.4)]
    smooth = [tuple(np.array(a) * (1 - t) ** 2 / 2 + np.array(b) * (0.5 + t * (1 - t)) + np.array(c) * t * t / 2) for a, b, c in zip(bank, bank[1:], bank[2:]) for t in np.linspace(0, 1, 9)[:-1]]
    ribbon = lambda width, h, material: extrude(line(smooth, width), h, material, edge=0)
    things = [ground, ribbon(1.75, 0.012, painted('#e8d7a4')), ribbon(1.35, 0.022, painted('#3f8fb0'))]
    road = [(-1.9, -7), (-1.6, -4), (-1.1, -2.2), (-0.35, -0.2), (0.1, 1.4), (1.2, 2.8), (2.9, 3.6), (7, 4.4), (12, 5.0), (16, 5)]
    road = [tuple(np.array(a) * (1 - t) ** 2 / 2 + np.array(b) * (0.5 + t * (1 - t)) + np.array(c) * t * t / 2) for a, b, c in zip(road, road[1:], road[2:]) for t in np.linspace(0, 1, 9)[:-1]]
    things.append(extrude(line(road, 0.5), 0.016, cork('#d9b98a'), edge=0))

    def house(w, d, h, wall, roof, high=0.55):
        a, b = w / 2 + 0.07, d / 2 + 0.08
        body = rounded_box(w, d, h, 0.02, painted(wall))
        gable = solid([(-w / 2, -d / 2, h), (w / 2, -d / 2, h), (0, -d / 2, h + high - 0.05), (-w / 2, d / 2, h), (w / 2, d / 2, h), (0, d / 2, h + high - 0.05)], [[0, 1, 2], [5, 4, 3], [0, 3, 4, 1], [1, 4, 5, 2], [2, 5, 3, 0]], painted(wall))
        low = h - 0.07 / (w / 2) * high * 0.8
        sides = [solid([(k * a, -b, low), (0, -b, h + high), (0, b, h + high), (k * a, b, low), (k * a, -b, low - 0.07), (0, -b, h + high - 0.07), (0, b, h + high - 0.07), (k * a, b, low - 0.07)],
                       [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [2, 6, 7, 3], [1, 5, 6, 2], [3, 7, 4, 0]], stained(roof), seed=k + 2) for k in (-1, 1)]
        door = place(rounded_box(0.17, 0.03, 0.32, 0.01, painted('#5b3a26')), 0, -d / 2 - 0.005, 0)
        panes = [place(rounded_box(0.13, 0.03, 0.15, 0.01, painted('#f7e7a6')), x, -d / 2 - 0.005, h * 0.5) for x in (-w * 0.32, w * 0.32)]
        flank = [place(rounded_box(0.03, 0.14, 0.15, 0.01, painted('#f7e7a6')), k * w / 2, y, h * 0.5) for k in (-1, 1) for y in (-d * 0.22, d * 0.22)]
        chimney = place(rounded_box(0.12, 0.12, 0.34, 0.01, painted('#8a4b3a')), w * 0.24, d * 0.2, h + high * 0.35)
        return join(body, gable, *sides, door, *panes, *flank, chimney)

    for x, y, turn, w, d, h, wall, roof in (
        (-3.3, -0.7, 16, 0.95, 1.1, 0.72, '#f2e4c6', '#b8432f'), (-1.95, -1.05, -12, 0.85, 0.95, 0.62, '#dfa23c', '#5d4a7a'), (-3.6, -2.7, 34, 1.0, 1.2, 0.8, '#c9d8d4', '#c65b34'),
        (0.25, -2.5, -22, 0.95, 1.15, 0.75, '#e9c9b4', '#3f6d73'), (1.85, -3.0, 12, 0.85, 0.9, 0.62, '#f3ead6', '#b8432f'), (3.5, -3.3, -30, 1.0, 1.1, 0.75, '#dfa23c', '#7b3f2c'),
        (2.0, 1.0, 20, 0.95, 1.1, 0.75, '#c9d8d4', '#b8432f'), (3.6, 1.35, -14, 0.9, 1.0, 0.65, '#f2e4c6', '#46659a'), (-1.0, 2.9, 24, 0.9, 1.1, 0.7, '#e9c9b4', '#c65b34'), (-3.7, 3.3, -20, 1.0, 1.1, 0.75, '#f3ead6', '#3f6d73'),
    ):
        things.append(place(house(w, d, h, wall, roof), x, y, 0, turn))
    # A church on the hill side, with a pointed tower.
    church = join(house(1.05, 1.6, 0.95, '#f6efe0', '#46659a', 0.7), place(rounded_box(0.62, 0.62, 1.75, 0.02, painted('#f6efe0')), 0, -0.95, 0), place(lathe([(0.52, 0), (0.5, 0.05), (0.03, 1.2, 0.02)], stained('#46659a'), sides=4, smooth=20), 0, -0.95, 1.72, 45), place(sphere(0.075, brass()), 0, -0.95, 2.86))
    things.append(place(church, 0.9, 4.2, 0, -14))
    # A bridge where the road crosses.
    arch = outline([(-1.0, 0), (-0.85, 0.16), (-0.45, 0.32), (0, 0.38), (0.45, 0.32), (0.85, 0.16), (1.0, 0), (0.62, 0), (0.4, 0.13), (0, 0.2), (-0.4, 0.13), (-0.62, 0)])
    span = extrude(arch, 0.62, oak(), edge=0.02)
    things.append(place(join(place(span, 0, 0.31, 0, 0, -90), *[place(extrude(arch.scale(1, 1).move(0, 0.12), 0.06, painted('#b8432f'), edge=0.015), 0, y, 0, 0, -90) for y in (0.33, -0.27)]), -0.42, 0.02, 0.02, 68))
    fir = lathe([(0.06, 0), (0.06, 0.2), (0.4, 0.2, 0.04), (0.2, 0.62, 0.02), (0.31, 0.62, 0.04), (0.13, 1.0, 0.02), (0.22, 1.0, 0.03), (0.02, 1.5, 0.02)], stained('#3c6b45'), sides=48)
    pale = lathe([(0.055, 0), (0.055, 0.2), (0.36, 0.2, 0.04), (0.02, 1.25, 0.03)], stained('#6d8f3e'), sides=48)
    ball = lambda colour: join(lathe([(0.05, 0), (0.045, 0.5)], walnut()), place(sphere(0.34, stained(colour)), 0, 0, 0.4))
    round_ = [ball('#d98a2b'), ball('#c8532e'), ball('#87a042')]
    spots = [(-4.5, -0.9), (-2.5, 0.05), (-4.6, 0.0), (-2.6, -2.2), (-4.9, -3.4), (-2.6, -3.7), (-0.7, -3.6), (1.0, -1.9), (0.9, -4.2), (2.8, -2.2), (2.75, -4.3), (4.7, -2.7), (4.6, -4.5), (1.2, 0.1), (2.9, 0.3), (4.6, 0.2), (4.9, 1.9), (2.5, 2.2),
             (-2.2, 2.0), (-3.0, 2.3), (-4.9, 2.2), (-2.4, 3.7), (-0.2, 3.6), (-1.5, 4.7), (-4.8, 4.5), (2.3, 4.6), (3.4, 4.7), (4.8, 5.1), (-3.3, 5.3), (0.0, 5.6), (-5.6, 1.6), (5.7, -0.8), (5.6, 3.3), (-0.2, 6.6), (1.8, 6.2), (-2.0, 6.4), (3.6, 6.2), (-4.4, 6.5), (5.2, 6.6)]
    for n, (x, y) in enumerate(spots):
        tree = [fir, pale, round_[n % 3], fir, round_[(n + 1) % 3]][n % 5]
        things.append(place(tree, x + luck.uniform(-0.1, 0.1), y + luck.uniform(-0.1, 0.1), 0, luck.uniform(0, 90), scale=luck.uniform(0.75, 1.05)))
    sheep = join(place(rounded_box(0.34, 0.2, 0.2, 0.09, painted('#fbf6ea')), 0, 0, 0.07), place(rounded_box(0.11, 0.11, 0.12, 0.04, painted('#3a2e28')), 0.2, 0, 0.17), *[place(disc(0.022, 0.1, painted('#3a2e28'), edge=0.004), a, b) for a in (-0.1, 0.1) for b in (-0.06, 0.06)])
    things += [place(sheep, x, y, 0, turn) for x, y, turn in ((3.0, -0.25, 20), (3.5, -0.55, 150), (3.75, 0.05, 80), (-0.55, -3.0, 200), (-0.45, -1.75, 40), (-4.4, 2.75, 10), (-2.75, 2.75, 190))]
    hull = slab(outline([(-0.42, 0), (-0.3, 0.14), (0.1, 0.17), (0.5, 0), (0.1, -0.17), (-0.3, -0.14)]), 0.13, painted('#b8432f'), edge=0.02, foot=0.04)
    sail = solid([(0, 0, 0.18), (-0.36, 0.05, 0.2), (0, 0, 0.95), (0, 0.012, 0.18), (-0.36, 0.062, 0.2), (0, 0.012, 0.95)], [[0, 1, 2], [5, 4, 3], [0, 3, 4, 1], [1, 4, 5, 2], [2, 5, 3, 0]], paper('#fdf8ec'))
    boat = join(hull, place(disc(0.018, 1.0, oak(), edge=0.004), 0.02, 0, 0.05), sail)
    things += [place(boat, -3.0, 1.25, 0.03, 24), place(boat, 3.4, -1.45, 0.03, -10)]
    return things


def fruit():
    """Fruit and blue plates on a striped cloth, from above."""
    luck = chance('fruit')
    cloth = plank(40, 40, felt('#ebe4d3'), 0.3, edge=0, corner=0)
    bands = [extrude(line([(-14, y), (14, y)], w, round=False).turn(24), 0.004, felt('#3b64a6'), edge=0) for y, w in ((-4.4, 0.5), (-3.95, 0.12), (4.1, 0.5), (3.65, 0.12), (4.55, 0.12), (-4.85, 0.12))]

    def plate(r, body):
        return lathe([(r * 0.55, 0), (r * 0.58, 0.05), (r * 0.98, 0.26, 0.02), (r, 0.3, 0.02), (r * 0.97, 0.31, 0.02), (r * 0.68, 0.13, 0.1), (0, 0.1)], glaze(body, 0.2), sides=160)

    def lemon(colour='#f2c230', long=0.56, r=0.42, seed=0):
        # A small knob at each end.
        far = [(r * math.sin(t) ** 0.9, long * (1 - math.cos(t))) for t in np.linspace(0.2, math.pi - 0.2, 36)]
        nub = r * 0.17
        return lathe([(0.001, -nub), (nub * 0.8, -nub * 0.8), *far, (nub * 0.7, 2 * long + nub * 0.9), (0.001, 2 * long + nub * 1.1)], wax(colour), seed=seed, sides=64, smooth=70)

    def orange(r, colour='#ea8420', seed=0):
        return join(sphere(r, clay(colour), seed=seed), place(disc(0.05, 0.03, painted('#5d7a35'), edge=0.01), 0, 0, 2 * r - 0.02))

    def half(r, skin, pith, flesh, parts=10):
        """Cut across, its face up."""
        a = np.linspace(-math.pi / 2, 0, 24)
        bowl = lathe([(math.cos(t) * r, r * 0.8 + math.sin(t) * r * 0.8) for t in a] + [(r * 0.97, r * 0.81)], clay(skin), sides=96)
        cut_ = [disc(r * 0.965, 0.012, paper(pith), edge=0)]
        wedges = []
        for k in range(parts):
            t0, t1 = 2 * math.pi * (k + 0.07) / parts, 2 * math.pi * (k + 0.93) / parts
            wedges.append([(0.13 * r * math.cos((t0 + t1) / 2), 0.13 * r * math.sin((t0 + t1) / 2))] + [(0.86 * r * math.cos(t), 0.86 * r * math.sin(t)) for t in np.linspace(t0, t1, 9)])
        cut_ += [extrude(outline(w), 0.022, wax(flesh), edge=0.008) for w in wedges]
        return join(bowl, *[place(one, 0, 0, r * 0.8) for one in cut_])

    def leaf(long=1.1, wide=0.42, colour='#4d7d3f'):
        t = np.linspace(0, 1, 18)
        side = wide / 2 * np.sin(math.pi * t ** 0.8)
        body = slab(outline([(x * long, y) for x, y in zip(t, side)] + [(x * long, -y) for x, y in list(zip(t, side))[-2:0:-1]]), 0.03, leather(colour), edge=0.012)
        return inlay(body, line([(0.02, 0), (long * 0.94, 0)], 0.022), ink('#a9c07c'))

    def pear():
        return lathe([(0.001, 0), (0.2, 0.02, 0.1), (0.46, 0.34, 0.3), (0.42, 0.68, 0.3), (0.21, 1.05, 0.25), (0.16, 1.24, 0.12), (0.001, 1.3)], wax('#b9c04a'), sides=64, smooth=70)

    def cherries():
        red = sphere(0.21, glaze('#a51f2d'))
        stem = extrude(line([(0, 0), (0.18, 0.4), (0.42, 0.72)], 0.03), 0.03, painted('#6e7c33'), edge=0.01)
        return [place(red, 0, 0, 0), place(red, 0.42, 0.04, 0), place(stem, 0.0, 0.05, 0.36), place(stem, 0.42, 0.05, 0.36, 28)]

    things = [cloth, *bands]
    big, white, small = plate(2.25, '#2f5fa8'), plate(1.55, '#f6f1e6'), plate(1.2, '#7fb0b8')
    things += [place(big, -1.6, 1.5), place(white, 2.7, -1.7), place(small, -3.2, -2.9)]
    group = lambda parts, x, y, z=0, turn=0: [place(one, x + one.location[0] * math.cos(math.radians(turn)) - one.location[1] * math.sin(math.radians(turn)), y + one.location[0] * math.sin(math.radians(turn)) + one.location[1] * math.cos(math.radians(turn)), z + one.location[2], turn + math.degrees(one.rotation_euler[2])) for one in parts]
    things += [lay(lemon(seed=1), -2.0, 2.75, 0.12, 60, 90), lay(lemon(seed=2), -0.75, 0.75, 0.12, -50, 90), lay(lemon('#f5cd45', seed=3), -2.0, 0.95, 0.12, 15, 90), place(orange(0.55, seed=4), -0.75, 2.2, 0.11)]
    things += [place(half(0.62, '#ea8420', '#fbeecb', '#f39a2c'), 2.2, -1.5, 0.1, 10), place(half(0.6, '#c94f3a', '#fbe3cf', '#e2553f'), 3.35, -2.0, 0.1, 40), place(half(0.44, '#7fa23a', '#f3f3d2', '#b8d16a'), 2.6, -2.6, 0.1)]
    things += [*group(cherries(), -3.6, -3.1, 0.1, 20), *group(cherries(), -3.0, -2.6, 0.1, 160)]
    things += [place(half(0.55, '#f2c230', '#fdf5d6', '#f7dc62', 9), 0.5, -0.9, 0), lay(lemon(seed=5), 0.1, -2.6, 0, 20, 90), place(orange(0.62, seed=6), 2.4, 1.15), place(orange(0.56, '#e2701c', seed=7), 3.55, 1.75), lay(pear(), 1.6, 2.5, 0, -30, 82), lay(pear(), -0.6, -4.3, 0, 75, 82)]
    things += [place(half(0.42, '#7fa23a', '#f3f3d2', '#b8d16a'), -1.1, -1.6), place(half(0.42, '#7fa23a', '#f3f3d2', '#b8d16a'), 4.4, 0.3), lay(lemon('#8fb046', 0.42, 0.34, 8), -1.9, -1.25, 0, 60, 90), lay(lemon('#8fb046', 0.42, 0.34, 9), 4.7, 3.3, 0, 10, 90)]
    for n, (x, y, turn) in enumerate(((0.75, 0.2, 30), (1.0, 0.0, -25), (-3.9, 0.0, 200), (2.9, 2.6, 80), (3.1, 2.7, 35), (0.9, -3.5, -10), (0.9, -3.4, 40), (-4.6, 3.6, 120), (-4.4, 3.5, 60), (4.5, -3.6, 250), (-2.0, -4.3, 170), (0.2, 4.2, 15), (0.1, 4.3, -30), (-4.6, -1.2, 80))):
        things.append(place(leaf(1.05 + 0.1 * (n % 3), 0.42, ['#4d7d3f', '#5f8f45', '#3f6c3c'][n % 3]), x, y, 0.02 + 0.03 * (n % 2), turn, luck.uniform(3, 9)))
    return things


def pond():
    """Koi of glazed clay among lily pads, from above."""
    luck = chance('pond')
    water = plank(40, 40, lacquer('#1f5a5c'), 0.3, edge=0, corner=0)
    things = [water]
    for x, y, r in ((-2.6, 2.4, 1.3), (-2.6, 2.4, 1.75), (2.9, -2.6, 1.2), (2.9, -2.6, 1.6), (0.4, 0.4, 1.5), (0.4, 0.4, 1.95), (-3.7, -3.3, 1.0), (-3.7, -3.3, 1.35), (3.9, 3.5, 1.1), (3.9, 3.5, 1.5)):
        things.append(extrude(ring(r, 0.03).move(x, y), 0.004, lacquer('#4f9593'), edge=0))

    def koi(long, bend, colours, seed):
        """Swims along +x. `bend` is how far it turns, in radians, from tail to head."""
        dice_ = chance('koi', seed)
        many, n = 180, 64
        t = np.linspace(0, 1, many)
        angle = bend * (t - 0.5)
        spine = np.cumsum(np.column_stack([np.cos(angle), np.sin(angle)]) * long / many, axis=0)
        spine -= spine.mean(0)
        wide = long * 0.125 * np.interp(t, [0, 0.08, 0.35, 0.65, 0.85, 0.95, 1], [0.12, 0.26, 0.72, 1, 0.86, 0.55, 0.05])
        a = np.linspace(0, 2 * math.pi, n, endpoint=False)
        points, faces = [], []
        for (x, y), w, g in zip(spine, wide, angle):
            for b in a:
                points.append((x - math.sin(g) * w * math.cos(b), y + math.cos(g) * w * math.cos(b), 0.16 + w * 0.8 * math.sin(b)))
        for k in range(many - 1):
            faces += [[k * n + j, k * n + (j + 1) % n, (k + 1) * n + (j + 1) % n, (k + 1) * n + j][::-1] for j in range(n)]
        body = solid(points, faces, glaze(colours[0]), seed=seed, smooth=80, name='koi')
        for colour in colours[1:]:
            body.data.materials.append(glaze(colour))
        blots = [(dice_.uniform(0.2, 0.95), dice_.uniform(-0.7, 0.7), dice_.uniform(0.1, 0.17), 1 + k % (len(colours) - 1)) for k in range(6)] if len(colours) > 1 else []
        for face, polygon in enumerate(body.data.polygons):
            k, j = divmod(face, n)
            for at, side, r, slot in blots:
                if math.hypot(k / many - at, (math.cos(a[j]) - side) * 0.13) < r * (1 + 0.25 * math.sin(3 * a[j] + 9 * at)):
                    polygon.material_index = slot
        fins = glaze(blend(colours[0], '#ffffff', 0.35) if len(colours) == 1 else '#f4ead8')
        w = long * 0.125
        def fin(shape, at, side=0, turn=0):
            k = int(at * (many - 1))
            g = math.degrees(angle[k])
            flat = slab(outline(shape), 0.03, fins, edge=0.012)
            x, y = spine[k] + np.array([-math.sin(angle[k]), math.cos(angle[k])]) * wide[k] * 0.8 * side
            return place(flat, x, y, 0.1, g + turn)
        tail = [(0.1, 0.03), (-0.5, 0.34), (-1.35, 0.72), (-1.55, 0.6), (-1.15, 0.2), (-0.95, 0), (-1.2, -0.25), (-1.7, -0.62), (-1.5, -0.78), (-0.5, -0.32), (0.1, -0.03)]
        side = [(0, 0), (0.25, 0.1), (0.05, 0.75), (-0.35, 1.05), (-0.62, 0.95), (-0.4, 0.3)]
        size = long * 0.17
        parts = [body, fin([(x * size, y * size) for x, y in tail], 0.03), fin([(x * size, y * size) for x, y in side], 0.72, 1), fin([(x * size, -y * size) for x, y in side][::-1], 0.72, -1),
                 fin([(x * size * 0.6, y * size * 0.6) for x, y in side], 0.36, 1), fin([(x * size * 0.6, -y * size * 0.6) for x, y in side][::-1], 0.36, -1)]
        k = int(many * 0.9)
        for one in (-1, 1):
            x, y = spine[k] + np.array([-math.sin(angle[k]), math.cos(angle[k])]) * wide[k] * 0.62 * one
            parts.append(place(sphere(0.035 * long / 2.4, glaze('#15110f')), x, y, 0.16 + wide[k] * 0.45))
        return join(*parts)

    for x, y, turn, long, bend, colours in (
        (-1.0, 0.95, 28, 3.0, 0.9, ['#f6efe2', '#d8502b']), (1.05, -1.0, 205, 2.9, -0.8, ['#e88a2a']), (3.45, 1.75, 100, 2.4, 0.7, ['#f6efe2', '#d8502b', '#2a2522']), (-3.6, -1.2, 72, 2.6, -0.9, ['#f1c24a']),
        (-0.8, -2.9, -12, 2.9, 1.0, ['#f6efe2', '#2a2522']), (0.9, 3.9, 172, 2.5, -0.8, ['#d8502b', '#f6efe2']), (4.2, -4.0, 130, 2.3, 0.8, ['#f6efe2', '#e88a2a']),
    ):
        things.append(place(koi(long, bend, colours, f'{x}{y}'), x, y, 0, turn))

    def pad(r, colour):
        cut_ = 0.32
        rim = [(r * math.cos(t) * (1 + 0.015 * math.sin(9 * t)), r * math.sin(t) * (1 + 0.015 * math.sin(9 * t))) for t in np.linspace(cut_, 2 * math.pi - cut_ * 0.4, 72)] + [(0.06 * r, 0)]
        body = slab(outline(rim), 0.05, leather(colour), edge=0.02)
        veins = line([(0, 0), (-r * 0.85, 0)], 0.02)
        for k in range(1, 8):
            t = cut_ + (2 * math.pi - 1.4 * cut_) * k / 8
            veins += line([(0, 0), (r * 0.86 * math.cos(t), r * 0.86 * math.sin(t))], 0.02)
        return inlay(body, veins, ink(shade(colour, 0.3)))

    def lotus(colour, size=0.62):
        petal = [(0, 0), (0.35, 0.16), (0.72, 0.17), (1.0, 0), (0.72, -0.17), (0.35, -0.16)]
        t = np.linspace(0, 1, 14)
        petal = [(x, 0.2 * math.sin(math.pi * x ** 0.75)) for x in t] + [(x, -0.2 * math.sin(math.pi * x ** 0.75)) for x in t[-2:0:-1]]
        leafy = slab(outline(petal).scale(size), 0.04, wax(colour), edge=0.018)
        pale = slab(outline(petal).scale(size * 0.72), 0.04, wax(blend(colour, '#ffffff', 0.45)), edge=0.018)
        out = [place(leafy, 0, 0, 0.05, k * 45, 0, -22) for k in range(8)] + [place(pale, 0, 0, 0.1, k * 45 + 22, 0, -48) for k in range(8)]
        return join(*out, place(sphere(0.12 * size / 0.62, wax('#f0b93a')), 0, 0, 0.12))

    pads = [(-3.0, 2.9, 1.0, 200), (-4.4, 1.7, 0.75, 320), (-1.7, 3.9, 0.6, 80), (-4.5, 4.4, 0.9, 30), (3.2, -2.1, 0.95, 60), (4.7, -1.3, 0.7, 170), (2.1, -3.2, 0.62, 280), (-3.0, -3.9, 0.95, 140), (-4.6, -3.0, 0.65, 10), (3.9, 3.8, 0.95, 250), (2.5, 4.7, 0.6, 100), (5.0, 0.3, 0.6, 20), (0.7, 1.75, 0.55, 330), (0.4, -4.6, 0.7, 60), (-1.75, -1.1, 0.5, 120), (1.6, -4.7, 0.42, 200), (0.3, -1.65, 0.42, 20)]
    for n, (x, y, r, turn) in enumerate(pads):
        things.append(place(pad(r, ['#5d8a4a', '#76a055', '#4a7a50'][n % 3]), x, y, 0.02 + 0.055 * (n % 2), turn))
    things += [place(lotus('#e88fa4'), -2.95, 2.75, 0.06, 10), place(lotus('#f3e4df', 0.55), 3.35, -2.2, 0.06, 30), place(lotus('#e88fa4', 0.5), 4.05, 3.9, 0.06, 50), place(lotus('#f3e4df', 0.58), -3.2, -3.8, 0.06, 0)]
    pebbles = [(2.3, 3.0), (2.55, 3.25), (-2.0, -4.9), (4.8, 1.5), (4.65, 1.85), (-4.9, 0.2)]
    things += [place(pebble_shape(0.42, 0.34, 0.2, pebble('#a9a294'), seed=n), x, y, 0, 40 * n) for n, (x, y) in enumerate(pebbles)]
    return things


SKINS = dict(
    walnut=dict(name='Walnut', show=['tile-1', 'tile-5'], make=wooden, piece=maple(), mark=ink('#3a2115'),
                tray=lambda: [tray(4, 4, walnut(), DEEP, WALL, felt('#2f6648')), *corners(brass())],
                top=felt('#2f4144'), wide=7, fine=60, scene=village, look=dict(look=(0, 0.55, 0), distance=23, height=52, fstop=22, light=10),
                about='The picture, square: a toy village by a river',
                colors={'table': '#2a383a', 'ink': '#f3ecdc', 'mark': '#f0c869', 'last': '#d8a452', 'good': '#9fd29a', 'bad': '#ef8a7a'}),
    enamel=dict(name='Enamel', show=['tile-1', 'tile-5'], make=fired, piece=enamel('#23559f'), mark=enamel('#fbf8ef'),
                tray=lambda: dish(enamel('#f6f2e8'), enamel('#e4dfd2'), enamel('#23559f')),
                top=marble_white('#c9c6ba'), wide=5, fine=70, scene=fruit, look=dict(look=(0, 0, 0.2), distance=22, height=74, fstop=16, light=10),
                about='The picture, square: fruit and blue plates on a striped cloth',
                colors={'table': '#d6cfbe', 'ink': '#22304a', 'mark': '#d9480f', 'last': '#c9773f', 'good': '#2f7a4a', 'bad': '#b3341f'}),
    jade=dict(name='Jade', show=['tile-1', 'tile-5'], make=polished, piece=jade('#a9cdb0'), mark=ink('#6a1412'),
              tray=lambda: dish(lacquer('#1d1716'), lacquer('#6b1f1d'), gold(), corner=0.4, width=0.06),
              top=lacquer('#43202a'), wide=5, fine=90, scene=pond, look=dict(look=(0, 0, 0.1), distance=22, height=82, fstop=16, light=10),
              about='The picture, square: koi among lily pads',
              colors={'table': '#43202a', 'ink': '#f6ead8', 'mark': '#ffd06a', 'last': '#d99b3c', 'good': '#9fd6ae', 'bad': '#ff9a86'}),
)
for s in art.skins(**SKINS):
    for n in range(1, 25):
        s.sprite(f'tile-{n}', lambda: s.make(s, str(n)), f'The tile {n}', px=224 if n < 9 else 192 if n < 16 else 152)
    s.sprite('tile', lambda: s.make(s, ''), 'A tile without a number: a piece of the picture lies on it', px=192)
    s.picture('tray', s.tray, 'The empty 4 × 4 tray, its rim 0.36 of a cell wide. Other sizes keep its corners and stretch its sides', size=(SIDE, SIDE), px=720)
    s.picture('table', lambda: plank(12, 12, s.top, 0.3, edge=0, corner=0), 'The table top behind everything', size=(s.wide, s.wide), px=900, samples=16, quality=s.fine)
    if s.wants('picture'):
        save(photograph(s.scene(), table=[], px=(800, 800), dark=0.12, samples=48, **s.look), s.folder / 'picture.webp', 72)
    s.file('picture', s.about, (800, 800))


# ---------- the cover ----------


def scene():
    """A game half done, in the wooden tray."""

    s = SimpleNamespace(**SKINS['walnut'])
    rows = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 14, 10, 12], [13, 0, 11, 15]]
    things = [*s.tray()]
    for j, row in enumerate(rows):
        for i, name in enumerate(row):
            if name:
                things.append(place(wooden(s, str(name)), *at(i, j, 4, 4), 0.001))
    return things


art.cover(scene, quality=84, table=linen('#33484a'), look=(-0.1, -0.7, 0.2), distance=13.8, height=38, turn=-24, fstop=7, focus=(0, -1.2, 0.26))
art.icon(scene, table=linen('#33484a'), look=(-0.62, -1.0, 0.2), distance=6.0, height=52, turn=-20, fstop=12)
