"""Draws the pictures of Flag Dash: blender/run games/flag-dash/art.py [garden/* cover …] [--draft]

Painted wooden runners on a mown lawn with chalk lines, and the same game in the
snow with bundled up runners, fir trees and ropes. Whatever stands is 1.1 cells
wide and 1.6 high, with its foot in the lower part: view.tsx sets it in its square."""
from cupboard import *

art = Art(__file__, quality=82)
STANDS = dict(size=(1.1, 1.6), camera='stand', foot=0.36, tilt=42, samples=64)
FRAME = 0.3
FIELDS = {'small': (5, 6), 'big': (7, 8)}


def split(thing, material, which):
    """The faces that `which` picks, by their middle and way, are of another material."""
    mesh = thing.data
    mesh.materials.append(material)
    for face in mesh.polygons:
        if which(face.center, face.normal):
            face.material_index = 1
    return thing


# ---------- the runners ----------

# From joint to joint, for one who runs to the right: x, y towards the back, z.
HIP, NECK = (-0.03, 0, 0.5), (0.05, 0, 0.75)
LIMBS = [
    (HIP, (0.15, -0.07, 0.47), 0.082, 0.07), ((0.15, -0.07, 0.47), (0.17, -0.07, 0.27), 0.068, 0.055), ((0.17, -0.07, 0.27), (0.235, -0.08, 0.265), 0.055, 0.045),
    (HIP, (-0.05, 0.05, 0.29), 0.082, 0.068), ((-0.05, 0.05, 0.29), (-0.2, 0.05, 0.16), 0.068, 0.055), ((-0.2, 0.05, 0.16), (-0.15, 0.05, 0.12), 0.055, 0.05),
    ((0.02, 0.11, 0.72), (-0.15, 0.16, 0.62), 0.058, 0.05), ((-0.15, 0.16, 0.62), (-0.25, 0.14, 0.5), 0.05, 0.05),
]
ARM = {False: [((0.05, -0.11, 0.72), (0.18, -0.19, 0.6), 0.058, 0.05), ((0.18, -0.19, 0.6), (0.29, -0.16, 0.72), 0.05, 0.05)],
       True: [((0.05, -0.11, 0.72), (0.2, -0.17, 0.74), 0.058, 0.05), ((0.2, -0.17, 0.74), (0.26, -0.15, 0.94), 0.05, 0.055)]}


def body(material, carries, stout):
    """The runner without a head, modelled round its joints."""
    def limb(p, a, b, ra, rb):
        a, b = np.array(a), np.array(b)
        way = b - a
        t = np.clip(sum((p[k] - a[k]) * way[k] for k in range(3)) / (way @ way), 0, 1)
        return np.sqrt(sum((p[k] - a[k] - t * way[k]) ** 2 for k in range(3))) - (ra + (rb - ra) * t) * stout

    def field(x, y, z):
        far = limb((x, y, z), HIP, NECK, 0.112, 0.128)
        for one in LIMBS + ARM[carries]:
            far = melt(far, limb((x, y, z), *one), 0.035)
        return far

    return sculpt(field, ((-0.42, -0.34, 0.02), (0.42, 0.34, 1.1)), 0.011, material)


def cloth(shape, colour, band):
    """A flag in the wind, its pole at x = 0: 'pennant' runs to a point, 'banner' has a notch."""
    n, m, long, high = 40, 13, 0.52, 0.34
    points, faces = [], []
    for back in (0, 1):
        for i in range(n + 1):
            for j in range(m + 1):
                u, v = i / n, 2 * j / m - 1
                tall = high / 2 * ((1 - u * 0.93) if shape == 'pennant' else 0.92)
                x = u * long * (1 if shape == 'pennant' else 1 - 0.24 * (1 - abs(v)))
                points.append((x, 0.045 * u * math.sin(u * 7.5 + v * 0.5) + back * 0.012, v * tall - 0.05 * u * u))
    at_ = lambda back, i, j: back * (n + 1) * (m + 1) + i * (m + 1) + j
    for i in range(n):
        for j in range(m):
            face = [at_(0, i, j), at_(0, i + 1, j), at_(0, i + 1, j + 1), at_(0, i, j + 1)]
            faces += [face, [k + (n + 1) * (m + 1) for k in face[::-1]]]
    thing = solid(points, faces, colour, smooth=60)
    # A stripe of white along the pole on one, across the middle on the other.
    return split(thing, band, (lambda c, _: 0.07 < c.x < 0.17) if shape == 'pennant' else (lambda c, _: abs(c.z + 0.05 * (c.x / long) ** 2) < 0.055))


def flagpole(side, s, x, y, z, high, lean=0, left=False, scale=1.0):
    """A pole that stands at (x, y, z) with the flag of a side at its top."""
    pole = lathe([(0.02, 0), (0.02, high), (0.034, high + 0.01, 0.01), (0.034, high + 0.05, 0.02), (0, high + 0.06)], s.pole)
    flag = place(cloth(*({'red': ('pennant', s.red, s.band), 'blue': ('banner', s.blue, s.band)}[side])), 0.012, 0, high - 0.19)
    whole = join(pole, flag)
    return place(whole, x, y, z, turn=188 if left else -8, roll=-lean if left else lean, scale=scale, vary=0)


def runner(side, s, carries=False):
    """Red runs to the right on a round foot, blue to the left on a square one."""
    paint_ = s[side]
    red = side == 'red'
    foot = disc(0.33, 0.085, paint_, edge=0.025) if red else tile(0.6, 0.6, 0.085, paint_, corner=0.05, edge=0.022)
    trim = disc(0.275, 0.1, s.foot, edge=0.015) if red else tile(0.49, 0.49, 0.1, s.foot, corner=0.035, edge=0.015)
    head = [place(sphere(0.158, s.skin), 0.115, 0, 0.8), *s.hat(side, s)]
    man = [body(paint_, carries, s.stout), *head]
    if not red:
        man = [mirrored(join(*man))]
    x = 0.27 if red else -0.27
    flag = [flagpole('blue' if red else 'red', s, x, -0.15, 0.62, 0.98, lean=-9 if red else 9, left=red)] if carries else []
    return [foot, trim, *man, *flag]


def mirrored(thing, swap=(0, 1, 2), sign=(-1, 1, 1)):
    """The same, looking the other way; or with two of its axes swapped."""
    mesh = thing.data
    co = np.empty(len(mesh.vertices) * 3, 'f')
    mesh.vertices.foreach_get('co', co)
    mesh.vertices.foreach_set('co', (co.reshape(-1, 3)[:, list(swap)] * sign).astype('f').ravel())
    mesh.flip_normals()
    mesh.update()
    return thing


def bands(side, s):
    """Garden hats: a head band with its ends in the wind, and a flat cap with a brim."""
    if side == 'red':
        band = place(lathe([(0.13, -0.022), (0.163, -0.02, 0.008), (0.163, 0.02, 0.008), (0.13, 0.022)], s.band), 0.115, 0, 0.965, roll=-12)
        ends = [place(slab(outline([(0, -0.02), (-0.17, -0.045), (-0.15, 0), (-0.17, 0.04), (0, 0.02)]), 0.018, s.band, 0.005), -0.03, -0.03 + 0.05 * k, 0.94 + 0.03 * k, tilt=70, roll=12) for k in (0, 1)]
        return [band, *ends]
    crown = place(lathe([(0.163, 0, 0.01), (0.17, 0.05, 0.03), (0.15, 0.115, 0.04), (0, 0.13)], s.band), 0.11, 0, 0.985, roll=8)
    brim = place(slab(Symbol([np.array([(0.18 * math.cos(a) * (1.0 if math.cos(a) > 0 else 0.2), 0.14 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 60, endpoint=False)])]), 0.026, s.band, 0.01), 0.2, 0, 0.975, roll=12)
    return [crown, brim]


def knitted(side, s):
    """Winter hats: a cap with a bobble and a scarf, and a tall square one with flaps."""
    scarf = place(lathe([(0.08, -0.04), (0.155, -0.038, 0.03), (0.155, 0.038, 0.03), (0.08, 0.04)], s.band), 0.06, 0, 0.8, roll=14)
    tail = place(rounded_box(0.24, 0.075, 0.035, 0.015, s.band), -0.16, -0.05, 0.77, roll=18, turn=-6)
    if side == 'red':
        a = np.linspace(0.12, math.pi / 2, 20)
        cap = place(lathe([(0.172 * math.cos(t), 0.19 * math.sin(t)) for t in a], s.band), 0.1, 0, 0.965, roll=-8)
        rim = place(lathe([(0.15, 0), (0.183, 0.004, 0.018), (0.183, 0.066, 0.02), (0.15, 0.07)], s.red), 0.1, 0, 0.955, roll=-8)
        return [scarf, tail, cap, rim, place(sphere(0.066, s.red), 0.075, 0, 1.12)]
    hat = place(rounded_box(0.29, 0.29, 0.2, 0.05, s.blue), 0.1, 0, 1.0, roll=5)
    rim = place(rounded_box(0.345, 0.345, 0.08, 0.035, s.band), 0.1, 0, 0.965, roll=5)
    return [scarf, tail, hat, rim]


def stand(side, s):
    red = side == 'red'
    foot = disc(0.2, 0.07, s[side], edge=0.02) if red else tile(0.37, 0.37, 0.07, s[side], corner=0.04, edge=0.02)
    hub = lathe([(0.075, 0.05), (0.075, 0.12, 0.02), (0.032, 0.15, 0.02), (0.032, 0.17), (0, 0.17)] , s.pole)
    return [place(foot, -0.1), place(hub, -0.1)]


# ---------- what grows ----------


def scatter(spots, ways, long, wide, slots, stuff, luck):
    """Many small leaves or blades: a foot, the way each grows, and which of `stuff` it is of."""
    n = len(spots)
    across = np.cross(ways, luck.normal(size=(n, 3)))
    across *= (np.broadcast_to(wide, n) / 2 / np.maximum(np.linalg.norm(across, axis=1), 1e-6))[:, None]
    long = np.broadcast_to(long, n)[:, None]
    points = np.stack([spots - across * 0.7, spots + across * 0.7, spots + ways * long * 0.55 + across, spots + ways * long, spots + ways * long * 0.55 - across], 1).reshape(-1, 3)
    thing = solid(points, np.arange(n * 5).reshape(n, 5), stuff[0], smooth=80)
    for one in stuff[1:]:
        thing.data.materials.append(one)
    thing.data.polygons.foreach_set('material_index', np.asarray(slots, 'i'))
    return thing


def unit(v):
    return v / np.linalg.norm(v, axis=1)[:, None]


def hedge(s):
    """A clipped box hedge, as wide as its square."""
    luck = chance('hedge')
    n, half = 9000, np.array([0.4, 0.4, 0.3])
    p = luck.uniform(-1, 1, (n, 3))
    side = np.abs(p).argmax(1)
    p[np.arange(n), side] = np.sign(p[np.arange(n), side])
    out = unit(np.sign(p) * np.abs(p) ** 7)
    spots = p * half * (1 - 0.05 * np.abs(p).prod(1))[:, None] + (0, 0, 0.32) + luck.normal(0, 0.012, (n, 3))
    ways = unit(out * 0.7 + luck.normal(0, 0.55, (n, 3)))
    keep = spots[:, 2] > 0.02
    leaves = scatter(spots[keep], ways[keep], luck.uniform(0.05, 0.085, keep.sum()), 0.045, luck.integers(0, 3, keep.sum()), s.leaves, luck)
    return [place(rounded_box(0.78, 0.78, 0.58, 0.06, s.shade), 0, 0, 0.01), leaves]


def fir(s):
    """A fir with snow on its three skirts."""
    parts = [lathe([(0.07, 0), (0.06, 0.2)], s.pole)]
    for k, (r, z, high) in enumerate([(0.42, 0.13, 0.42), (0.33, 0.4, 0.38), (0.23, 0.66, 0.42)]):
        for snow in (0, 1):
            a = np.linspace(0, 2 * math.pi, 121)[:-1]
            points, faces = [], []
            rows = [(1.0, 0.0), (0.97, 0.05), (0.7, 0.32), (0.35, 0.7), (0.0, 1.0)]
            for t, h in rows:
                wave = 1 + 0.1 * t * np.cos(a * 9 + k * 2 + 0.6 * np.sin(a * 2)) * (1.6 if snow else 1)
                far = r * t * wave * (0.86 if snow else 1)
                lift = 0.035 * (1 - h * 0.6) + 0.045 * (1 - t) if snow else 0
                points.append(np.column_stack([far * np.cos(a), far * np.sin(a), z + high * h + lift + (0.03 if t > 0.9 else 0) * np.cos(a * 9 + k * 2)]))
            for i in range(len(rows) - 1):
                faces += [[i * 120 + j, i * 120 + (j + 1) % 120, (i + 1) * 120 + (j + 1) % 120, (i + 1) * 120 + j] for j in range(120)]
            parts.append(solid(np.concatenate(points), faces, s.snow if snow else s.leaves, smooth=70))
    return parts


# ---------- the ground ----------


def marks(cols, rows):
    """The lines on the ground: the middle, and round each flag. As (points, closed)."""
    low, bend = -rows / 2, 0.42
    ring = [(-1.5, low), *[(-1.5 + bend - bend * math.cos(a), low + 2 - bend + bend * math.sin(a)) for a in np.linspace(0, math.pi / 2, 9)]]
    ring += [(-x, y) for x, y in ring[::-1]]
    return [[(-cols / 2, 0), (cols / 2, 0)], ring, [(-x, -y) for x, y in ring]]


def lawn(cols, rows, s):
    """Mown grass, each square brushed the other way, with lines of white in it. Short and even: the runners are what should be seen."""
    luck = chance('lawn', cols)
    n = int(3000 * cols * rows)
    xy = luck.uniform(-1, 1, (n, 2)) * (cols / 2 + 0.03, rows / 2 + 0.03)
    dark = (np.floor(xy[:, 0] + cols / 2) + np.floor(xy[:, 1] + rows / 2)).astype(int) % 2
    near = np.full(n, 9.0)
    for path in marks(cols, rows):
        for a, b in zip(path, path[1:]):
            a, way = np.array(a), np.array(b) - np.array(a)
            t = np.clip(((xy - a) @ way) / (way @ way), 0, 1)
            near = np.minimum(near, np.linalg.norm(xy - a - t[:, None] * way, axis=1))
    chalk = near < 0.05 + luck.normal(0, 0.003, n)
    ways = unit(np.column_stack([np.where(dark, -0.55, 0.6) + luck.normal(0, 0.17, n), np.where(dark, 0.25, -0.25) + luck.normal(0, 0.17, n), np.full(n, 0.42)]))
    # The white blades lie flat, whichever way: leaning, half of them would be grey.
    ways[chalk] = unit(np.column_stack([luck.normal(0, 1, (chalk.sum(), 2)), np.full(chalk.sum(), 0.12)]))
    slots = np.where(chalk, 4, dark * 2 + luck.integers(0, 2, n))
    grass = scatter(np.column_stack([xy, np.where(chalk, -0.026, -0.04)]), ways, luck.uniform(0.06, 0.085, n), np.where(chalk, 0.036, 0.024), slots, [*s.grass, s.chalk], luck)
    return [place(rounded_box(cols + 0.3, rows + 0.3, 0.1, 0.01, s.soil), 0, 0, -0.13), grass, frame(cols, rows, FRAME, s.edge, high=0.03, round=0.05)]


def snowfield(cols, rows, s):
    """Trodden snow, a soft cushion to each square, with ropes laid on it."""
    luck = chance('snow', cols)
    n = 26
    parts = []
    for row in range(rows):
        for col in range(cols):
            t = np.linspace(-0.5, 0.5, n)
            x, y = np.meshgrid(t, t, indexing='ij')
            rim = np.maximum(np.abs(x), np.abs(y)) * 2
            dents = sum(luck.uniform(0.3, 1) * np.sin(x * luck.uniform(-9, 9) + y * luck.uniform(-9, 9) + luck.uniform(0, 6)) for _ in range(4))
            z = -0.05 * np.clip((rim - 0.82) / 0.18, 0, 1) ** 2 + 0.006 * dents * (1 - rim**4)
            k = np.arange((n - 1) * n).reshape(n - 1, n)[:, :-1].ravel()
            cx, cy = at(col, row, cols, rows)
            parts.append(solid(np.column_stack([x.ravel() + cx, y.ravel() + cy, z.ravel()]), np.stack([k, k + n, k + n + 1, k + 1], 1), s.snows[(col + row) % 2], seed=f'{col} {row}', smooth=80))
    ropes = []
    for path in marks(cols, rows):
        a = np.array(path)
        far = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(a, axis=0), axis=1))])
        steps = np.arange(0.03, far[-1], 0.055)
        for d in steps:
            x, y = np.interp(d, far, a[:, 0]), np.interp(d, far, a[:, 1])
            k = min(np.searchsorted(far, d), len(a) - 1)
            way = a[k] - a[k - 1]
            ropes.append(place(s.strand, x, y, 0.012, turn=math.degrees(math.atan2(way[1], way[0])) + 28, vary=0))
    return [place(rounded_box(cols + 0.3, rows + 0.3, 0.1, 0.01, s.snows[1]), 0, 0, -0.17), *parts, *ropes, frame(cols, rows, FRAME, s.edge, high=0.03, round=0.05)]


def strand(material):
    """One turn of a rope."""
    a = np.linspace(0, math.pi, 12)
    thing = lathe([(0.026 * math.sin(t) ** 0.7, -0.045 * math.cos(t)) for t in a], material, sides=14)
    return mirrored(thing, (2, 1, 0), (1, 1, 1))


GARDEN = dict(
    ground=lawn, px=1000, quality=38, block=hedge, hat=bands, stout=1.0, red=painted('#d63f2c'), blue=painted('#2c67b5'), skin=maple(), foot=maple(), band=painted('#fff6e2'), pole=boxwood(),
    grass=[clay('#b3d785'), clay('#c1e194'), clay('#abd280'), clay('#b9dc8d')], chalk=clay('#fbfaf2'), soil=clay('#7fb35d'), edge=maple(),
    leaves=[clay('#7fb868'), clay('#9acb80'), clay('#69a35a')], shade=felt('#47803f'),
)
SNOW = dict(
    ground=snowfield, px=1000, quality=70, block=fir, hat=knitted, stout=1.22, red=felt('#cf3230'), blue=felt('#2a57a6'), skin=maple(), foot=walnut(), band=felt('#f6efdf'), pole=walnut(),
    snows=[clay('#f7fafd'), clay('#e3ebf3')], snow=clay('#fbfdff'), leaves=felt('#2d6a58'), edge=stained('#4f7390'), strand=strand(linen('#8a5a3a')),
)

for s in art.skins(
    garden=dict(
        name='Garden', show=['red-runner', 'blue-carrier', 'red-flag', 'hedge'], **GARDEN,
        colors={'table': '#26402f', 'ink': '#f6f1e1', 'mark': '#ffe27a', 'last': '#ffd45c', 'good': '#a6dc8c', 'bad': '#f08a6c', 'red': '#d8432f', 'blue': '#2f6fc0', 'names': '#4a3018'},
    ),
    snow=dict(
        name='Snow', show=['blue-runner', 'red-carrier', 'blue-flag', 'hedge'], **SNOW,
        colors={'table': '#c3d3e0', 'ink': '#1d2f42', 'mark': '#e08a1e', 'last': '#f0b24a', 'good': '#2f8a5a', 'bad': '#c23b2c', 'red': '#c8322c', 'blue': '#234f9a', 'names': '#eaf2f8'},
    ),
):
    for side, far, looks in (('red', 'blue', 'runs to the right on a round foot'), ('blue', 'red', 'runs to the left on a square foot')):
        s.sprite(f'{side}-runner', lambda: runner(side, s), f'A {side} runner, who {looks}. The foot is in the lower part', **STANDS)
        s.sprite(f'{side}-carrier', lambda: runner(side, s, True), f'The same {side} runner with the {far} flag in hand', **STANDS)
        s.sprite(f'{side}-flag', lambda: [*stand(side, s), flagpole(side, s, -0.1, 0, 0.1, 1.0)], f'The {side} flag on its stand: ' + ('a pennant that runs to a point' if side == 'red' else 'a banner with a notch'), **STANDS)
        s.sprite(f'{side}-stand', lambda: stand(side, s), f'The stand of the {side} flag, empty', **STANDS)
    s.sprite('hedge', lambda: s.block(s), 'What nobody steps on: it fills its square', **STANDS)
    for name, (cols, rows) in FIELDS.items():
        s.picture(name, lambda: s.ground(cols, rows, s), f'The {cols} × {rows} field from above, with an edge {FRAME} squares wide, a line across the middle and one round each flag', size=(cols + 2 * FRAME, rows + 2 * FRAME), px=s.px, quality=s.quality)


# ---------- the pictures of the game ----------


class Look(dict):
    """The things of a skin, outside of it."""

    __getattr__ = dict.__getitem__


def scene():
    """Red has the blue flag and runs for home, with a blue runner at its heels."""
    s = Look(GARDEN)

    def put(things, col, row, turn=0):
        x, y = at(col, row, 5, 6)
        # Turned about the middle of its square, whatever it is made of.
        a = math.radians(turn)
        out = []
        for thing in things:
            px, py, pz = thing.location
            copy = place(thing, x + px * math.cos(a) - py * math.sin(a), y + px * math.sin(a) + py * math.cos(a), pz, scale=thing.scale[0])
            copy.rotation_mode = 'XYZ'
            copy.rotation_euler = (*thing.rotation_euler[:2], thing.rotation_euler[2] + a)
            out.append(copy)
        return out

    return [
        *lawn(5, 6, s), *put(runner('red', s, True), 2, 3, -12), *put(runner('blue', s), 3, 2, 10), *put(runner('blue', s), 0, 2, -8), *put(runner('red', s), 4, 4, 14),
        *put(stand('blue', s), 2, 0), *put([*stand('red', s), flagpole('red', s, -0.1, 0, 0.1, 1.0)], 2, 5, 6), *put(hedge(s), 1, 1),
    ]


art.cover(scene, look=(0.1, -0.35, 0.6), distance=8.6, height=24, turn=-13, lens=85, fstop=7, focus=(0, -0.6, 0.7), light=45, power=1.35, table=walnut(), quality=80)
art.icon(scene, look=(-0.02, -0.5, 0.76), distance=3.7, height=20, turn=-8, lens=85, fstop=7, light=45, power=1.4, table=walnut())
