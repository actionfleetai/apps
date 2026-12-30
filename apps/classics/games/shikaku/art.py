"""Draws the pictures of Shikaku: blender/run games/shikaku/art.py [garden/* cover …] [--draft]

A patch is as many copies of `fill-N` as it has cells, with `edge` laid round
it, and each number stands on a `marker`. What is not covered yet shows
`ground`, inside `rim`. `edge` and `rim` are stretched: their corners stay, and
their sides grow (a border-image), so one picture does for every size.

Every plant and every stitch is modelled here, a cell to each."""
from cupboard import *

art = Art(__file__, quality=80)
FILLS = range(1, 8)
CELL = 150


# ---------- the garden ----------


def leaf(long, wide, material, lift=0.1, cup=0.25, curl=0.0, wavy=0.0, broad=0.55, seed=0):
    """A leaf from the middle outwards along y: `lift` is how high its tip is, `cup`
    how far its sides turn up, `broad` where it is widest."""
    n, m = 18, 10
    u, v = np.meshgrid(np.linspace(0, 1, n + 1), np.linspace(-1, 1, 2 * m + 1), indexing='ij')
    power = math.log(0.5) / math.log(broad)
    half = wide / 2 * (np.sin(np.pi * np.clip(u, 0.02, 0.985) ** power) ** 0.75)
    x, y = v * half, u * long
    ripple = wavy * np.sin(u * 17 + np.sign(v) * 1.3 + seed) * np.abs(v) ** 2
    z = lift * np.sin(u * np.pi * 0.62) / math.sin(math.pi * 0.62) + cup * half * np.abs(v) ** 1.6 + ripple - curl * u**3
    k = np.arange(n * 2 * m).reshape(n, 2 * m)
    a = (k // (2 * m)) * (2 * m + 1) + k % (2 * m)
    faces = np.stack([a, a + 1, a + 2 * m + 2, a + 2 * m + 1], -1).reshape(-1, 4)
    return solid(np.stack([x, y, z], -1).reshape(-1, 3), faces, material, seed=seed, smooth=80)


def ring(one, count, r=0.0, z=0.0, start=0.0, scale=1.0, tilt=0.0, name=0):
    """`count` of the same round a middle, none quite like the next."""
    luck = chance('ring', name, count)
    out = []
    for k in range(count):
        a = start + 360 * k / count + luck.uniform(-5, 5)
        s = math.radians(a)
        out.append(place(one, -math.sin(s) * r, math.cos(s) * r, z, turn=a, tilt=tilt, scale=scale * luck.uniform(0.92, 1.06)))
    return out


def moved(things, x, y, scale=1.0, turn=0.0):
    """A whole plant somewhere else."""
    s, c = math.sin(math.radians(turn)), math.cos(math.radians(turn))
    out = []
    for thing in things:
        px, py, pz = thing.location
        copy = place(thing, x + (px * c - py * s) * scale, y + (px * s + py * c) * scale, pz * scale, vary=0)
        copy.rotation_euler = (thing.rotation_euler[0], thing.rotation_euler[1], thing.rotation_euler[2] + math.radians(turn))
        copy.scale = [one * scale for one in thing.scale]
        out.append(copy)
    return out


def shifted(things, x=0.0, y=0.0, z=0.0):
    """The same, that much further."""
    out = []
    for thing in things:
        copy = place(thing, *(a + b for a, b in zip(thing.location, (x, y, z))))
        copy.rotation_euler, copy.scale = thing.rotation_euler, thing.scale
        out.append(copy)
    return out


def cabbage():
    outer, inner = wax('#5f8f7d'), wax('#a8c794')
    big = leaf(0.44, 0.42, outer, 0.1, 0.35, wavy=0.02, broad=0.62)
    mid = leaf(0.33, 0.36, wax('#7dab88'), 0.17, 0.5, wavy=0.015, broad=0.6, seed=2)
    small = leaf(0.2, 0.28, inner, 0.2, 0.7, broad=0.6, seed=3)
    heart = place(sphere(0.115, inner), z=0.05)
    return [*ring(big, 6, z=0.03, name=1), *ring(mid, 5, z=0.07, start=25, name=2), *ring(small, 5, z=0.1, start=10, name=3), heart]


def chicory():
    """A red one, with white ribs."""
    red, deep, rib = wax('#8c2f52'), wax('#6d2142'), wax('#f0dfe0')
    big, mid, small = (leaf(long, wide, colour, lift, cup, wavy=0.02, broad=0.6, seed=k) for k, (long, wide, colour, lift, cup) in enumerate([(0.42, 0.36, deep, 0.1, 0.3), (0.32, 0.31, red, 0.16, 0.45), (0.2, 0.22, wax('#a8486a'), 0.2, 0.7)]))
    ribs = [leaf(0.32, 0.055, rib, 0.1, 0, broad=0.3), leaf(0.25, 0.05, rib, 0.16, 0, broad=0.3), leaf(0.15, 0.04, rib, 0.2, 0, broad=0.3)]
    out = []
    for k, (one, line_) in enumerate(zip((big, mid, small), ribs)):
        for each in ring(one, 6 - k, z=0.03 + 0.035 * k, start=23 * k, name=f'c{k}'):
            out += [each, place(line_, *each.location[:2], each.location.z + 0.007, turn=math.degrees(each.rotation_euler[2]), scale=each.scale[0])]
    return out


def marigold():
    green, gold_, deep = wax('#4f7a45'), wax('#f2b63a'), wax('#d98a1e')
    petal = [leaf(0.27, 0.17, gold_, 0.05, 0.2, broad=0.72, wavy=0.01), leaf(0.2, 0.15, gold_, 0.09, 0.3, broad=0.7, seed=2), leaf(0.12, 0.11, deep, 0.1, 0.4, broad=0.7, seed=3)]
    return [
        *ring(leaf(0.45, 0.15, green, 0.05, 0.3, wavy=0.02), 7, z=0.02, name='g'),
        *ring(petal[0], 13, z=0.13, name='p'), *ring(petal[1], 11, z=0.165, start=14, name='q'), *ring(petal[2], 8, z=0.19, name='r'), place(sphere(0.035, deep), z=0.22),
    ]


def daisy():
    green = wax('#5d8a4f')
    petal = leaf(0.25, 0.085, wax('#f7f3e9'), 0.03, 0.12, broad=0.66, curl=0.02)
    eye = place(lathe([(0.075, 0), (0.08, 0.02, 0.01), (0.05, 0.05, 0.03), (0, 0.06)], wax('#e9b62f')), z=0.13)
    flower = [*ring(petal, 15, r=0.02, z=0.13, name='d'), *ring(petal, 13, r=0.02, z=0.145, start=12, scale=0.9, name='e'), place(eye, z=0.145)]
    return [*ring(leaf(0.44, 0.13, green, 0.05, 0.3, wavy=0.03), 8, z=0.02, name='h'), *moved(flower, 0.0, 0.0, 1.22)]


def lavender():
    """A clump of spikes that lean outwards."""
    grey, violet = wax('#7d9a86'), [wax('#7d68b8'), wax('#9582cf'), wax('#6652a0')]
    bud = pebble_shape(0.062, 0.062, 0.055, violet[0], wobble=0.02)
    luck, out = chance('lavender'), ring(leaf(0.42, 0.05, grey, 0.12, 0.3, broad=0.5), 17, z=0.02, name='l')
    for k in range(15):
        a, far = math.radians(360 * k / 15 * 2.4), 0.06 + 0.2 * math.sqrt((k + 0.3) / 15)
        for step in range(5):
            r = far + step * 0.034
            one = place(bud, math.cos(a) * r + luck.uniform(-0.008, 0.008), math.sin(a) * r + luck.uniform(-0.008, 0.008), 0.17 + step * 0.014 - far * 0.2, turn=luck.uniform(0, 360), scale=1.12 - step * 0.13)
            one.data = bud.data if (k + step) % 3 else _in(bud, violet[1 + k % 2]).data
            out.append(one)
    return out


_dyed = {}


def _in(thing, material):
    """The same shape in another colour, made once."""
    key = (thing.name, material.name)
    if key not in _dyed:
        copy = place(thing)
        copy.data = thing.data.copy()
        _dyed[key] = paint(copy, material)
    return _dyed[key]


def pumpkin():
    a, b = np.meshgrid(np.linspace(0, 2 * math.pi, 161)[:-1], np.linspace(0.02, math.pi - 0.02, 40), indexing='ij')
    rib = 1 - 0.13 * np.abs(np.cos(a * 5)) ** 5
    r = 0.33 * np.sin(b) ** 0.85 * rib
    points = np.stack([r * np.cos(a), r * np.sin(a), 0.2 + 0.2 * np.cos(b) * rib - 0.09 * np.exp(-((r / 0.09) ** 2)) * np.cos(b)], -1).reshape(-1, 3)
    n, m = a.shape
    k = np.arange(n * (m - 1)).reshape(n, m - 1)
    i, j = k // (m - 1), k % (m - 1)
    faces = np.stack([i * m + j, i * m + j + 1, (i + 1) % n * m + j + 1, (i + 1) % n * m + j], -1).reshape(-1, 4)
    stalk = lathe([(0.05, 0), (0.032, 0.05, 0.02), (0.03, 0.11), (0.04, 0.125, 0.01), (0, 0.13)], wax('#6f7f45'))
    big = leaf(0.4, 0.36, wax('#557f48'), 0.06, 0.25, wavy=0.03, broad=0.5)
    return [solid(points, faces, wax('#e0782c'), smooth=80), place(stalk, 0.01, 0.0, 0.29, tilt=16, roll=14), *(place(big, *at_, 0.02, turn=turn) for *at_, turn in ((-0.08, 0.1, 52), (0.1, -0.1, 222), (0.1, 0.12, -40)))]


def strawberry():
    green, red = wax('#4d8048'), wax('#cf3430')
    blade = leaf(0.24, 0.2, green, 0.06, 0.3, wavy=0.012, broad=0.6)
    three = ring(blade, 3, name='s')
    out = []
    for x, y, turn, scale in ((-0.17, 0.17, 20, 0.92), (0.18, 0.18, -30, 0.9), (0.02, -0.2, 170, 0.95), (-0.24, -0.12, 100, 0.72), (0.27, -0.08, 250, 0.7)):
        out += moved(three, x, y, scale, turn)
    berry = lathe([(0.02, 0), (0.075, 0.07, 0.05), (0.088, 0.13, 0.05), (0.05, 0.18, 0.03), (0, 0.185)], red, smooth=80)
    cap = leaf(0.07, 0.035, wax('#8fb765'), 0.02, 0.1)
    for x, y, turn in ((0.02, 0.05, 160), (-0.1, -0.1, 100), (0.17, -0.02, 215), (0.05, 0.27, 20), (-0.31, 0.05, 60)):
        s = math.radians(turn)
        out.append(place(berry, x, y, 0.13, turn=turn, tilt=78, scale=1.08))
        out += [place(cap, x + math.sin(s) * -0.19, y + math.cos(s) * 0.19, 0.17, turn=turn + 180 + d) for d in (-60, -20, 20, 60)]
    return moved(out, 0, 0, 0.86)


PLANTS = [cabbage, marigold, lavender, pumpkin, daisy, chicory, strawberry]


def crumbs(count, across, material, small, big, seed, down=0.35, deep=None):
    """Clods or gravel, strewn over the ground."""
    luck = chance('crumbs', seed)
    shapes = [pebble_shape(1, luck.uniform(0.7, 1), 0.7, material, seed=k, wobble=0.16) for k in range(6)]
    out = []
    for k in range(count):
        size = small + (big - small) * luck.random() ** 3
        x, y = luck.uniform(-0.5, 0.5, 2) * (across, deep or across)
        out.append(place(shapes[k % 6], x, y, -size * down, turn=luck.uniform(0, 360), tilt=luck.uniform(-25, 25), scale=size))
    return out


def soil(across, seed):
    earth = sandstone('#54402f')
    return [place(plank(across + 1, across + 1, earth, 0.1, 0, 0, seed=str(seed), grain='z', spin=0), 0, 0, 0), *crumbs(round(260 * across**2), across + 0.3, sandstone('#5f4835'), 0.02, 0.08, seed)]


def planted(kind):
    return [*soil(1, kind), *PLANTS[kind - 1]()]


def string(at_, up):
    """One pulled tight over the ground, five cells long."""
    return place(rounded_box(5, 0.024, 0.024, 0.012, linen('#8a7550')), *((at_, 0) if up else (0, at_)), turn=90 if up else 0)


def bare():
    """Pale earth, raked level, with a string along every cell."""
    earth = plank(5, 5, sandstone('#c9b48f'), 0.1, 0, 0, seed=3, grain='z', spin=0)
    return [earth, *(string(k - 1.5, up) for up in (True, False) for k in range(4)), *crumbs(900, 3.3, sandstone('#cdb992'), 0.012, 0.045, 'bare', 0.4), *crumbs(40, 3.3, pebble('#b5ab99'), 0.02, 0.06, 'stones', 0.3)]


def timber(across, deep, wide, high, wood, broad=1.5, tall=1.25):
    """Four boards round a bed, with a post in each corner, so much broader and taller than they are."""
    x, y = (across - wide) / 2, (deep - wide) / 2
    post = rounded_box(wide * broad, wide * broad, high * tall, 0.022, wood, grain='z', seed=9)
    flat, up = (rounded_box(long - wide * 1.2, wide, high, 0.018, wood) for long in (across, deep))
    return [
        *(place(flat, 0, side * y, turn=90 - side * 90) for side in (-1, 1)), *(place(up, side * x, 0, turn=90 * side) for side in (-1, 1)),
        *(place(post, a * x * 0.985, b * y * 0.985) for a in (-1, 1) for b in (-1, 1)),
    ]


def bark_slice(number=None):
    """A slice of a branch: the bark stays on."""
    face = disc(0.355, 0.03, maple(0.1), 0.008, seed=8)
    return [disc(0.4, 0.09, walnut(), 0.02, seed=3), place(inlay(face, letter(number, 0.46, 'sans'), ink('#2f2015')) if number else face, z=0.075)]


def lawn(across=6.4, thick=400, clear=None, mown=False):
    """`clear` is how far from the middle nothing grows, across and deep. `mown` is short and even, for words to be read on."""
    luck = chance('lawn')
    colours = ('#46653a', '#49693c', '#446338', '#4c6d3f') if mown else ('#496a3c', '#4f7141', '#456539', '#557646')
    blades = [leaf(0.15 if mown else 0.24, 0.03 if mown else 0.034, clay(colour), 0.03 if mown else 0.09, 0.2, broad=0.35) for colour in colours]
    spots = [luck.uniform(-across / 2, across / 2, 2) for _ in range(round(thick * across**2))]
    grass = [place(blades[k % 4], x, y, 0, turn=luck.uniform(0, 360), tilt=luck.uniform(-5, 8 if mown else 22), scale=luck.uniform(0.7, 1.2)) for k, (x, y) in enumerate(spots) if not clear or abs(x) > clear[0] or abs(y) > clear[1]]
    return [plank(across + 2, across + 2, sandstone('#3f5a35'), 0.1, 0, 0), *grass]


# ---------- the cloth ----------

WHITE, NIGHT = '#f1ece0', '#26375a'
_threads = {}


def stitch(a, b, thread, thick=0.034):
    """One stitch between two points of a cell from 0 to 1."""
    (x0, y0), (x1, y1) = a, b
    long = round(math.hypot(x1 - x0, y1 - y0), 3)
    key = (long, thread.name, thick)
    if key not in _threads:
        _threads[key] = pebble_shape(long, thick, thick * 0.75, thread, wobble=0.01)
    return place(_threads[key], (x0 + x1) / 2 - 0.5, (y0 + y1) / 2 - 0.5, -0.004, turn=math.degrees(math.atan2(y1 - y0, x1 - x0)))


def run(points, thread, step=0.105, gap=0.42, thick=0.034, closed=False):
    """A running stitch along a line: so much thread, then a gap."""
    p = np.array(points + points[:1] if closed else points, float)
    far = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
    count = max(1, round(far[-1] / step))
    along = lambda t: (np.interp(t, far, p[:, 0]), np.interp(t, far, p[:, 1]))
    each = far[-1] / count
    return [stitch(along(each * (k + gap / 2)), along(each * (k + 1 - gap / 2)), thread, thick) for k in range(count)]


def crosses(t):
    return [stitch(a, b, t, 0.04) for i in range(3) for j in range(3) for x, y in [((i + 0.5) / 3, (j + 0.5) / 3)] for a, b in (((x - 0.085, y), (x + 0.085, y)), ((x, y - 0.085), (x, y + 0.085)))]


def waves(t):
    """Circles that share their quarters, as in the old Seven Treasures."""
    arc = [(math.cos(a) * 0.5, math.sin(a) * 0.5) for a in np.linspace(0, math.pi / 2, 16)]
    out = []
    for cx, cy, sx, sy in ((0, 0, 1, 1), (1, 0, -1, 1), (0, 1, 1, -1), (1, 1, -1, -1)):
        out += run([(cx + sx * x, cy + sy * y) for x, y in arc], t, 0.112)
    ring_ = [(0.5 + math.cos(a) * 0.5, 0.5 + math.sin(a) * 0.5) for a in np.linspace(0, 2 * math.pi, 64)]
    return out + run(ring_, t, 0.112)


def hemp(t):
    """A star of six leaves, squared up to a cell."""
    c = (0.5, 0.5)
    out = []
    for a, b in ((c, (0, 0)), (c, (1, 0)), (c, (0, 1)), (c, (1, 1)), (c, (0.5, 0)), (c, (0.5, 1))):
        out += run([a, b], t, 0.115)
    for x in (0, 1):
        side = (0.22, 0.5) if x == 0 else (0.78, 0.5)
        for y in (0, 1):
            out += run([(x, y), side], t, 0.115)
        out += run([side, c], t, 0.115)
    return out


def squares(t):
    out = []
    for r in (0.13, 0.27, 0.41):
        out += run([(0.5 - r, 0.5 - r), (0.5 + r, 0.5 - r), (0.5 + r, 0.5 + r), (0.5 - r, 0.5 + r)], t, r / 1.5 if r > 0.2 else 0.13, closed=True)
    return out


def slants(t):
    out = []
    for k in range(-3, 4):
        a, b = max(0, k / 4), min(1, 1 + k / 4)
        out += run([(a, a - k / 4), (b, b - k / 4)], t, 0.118)
    return out


def flowers(t):
    """Four petals of a persimmon flower."""
    out = []
    for a in range(4):
        s, c = math.sin(a * math.pi / 2), math.cos(a * math.pi / 2)
        petal = [(0, 0.07), (0.13, 0.2), (0.1, 0.35), (0, 0.41), (-0.1, 0.35), (-0.13, 0.2), (0, 0.07)]
        out += run([(0.5 + x * c - y * s, 0.5 + x * s + y * c) for x, y in petal], t, 0.1)
    return out


def rows(t):
    return [one for k in range(6) for one in run([(0, (k + 0.5) / 6), (1, (k + 0.5) / 6)] if k % 2 else [(-0.0625, (k + 0.5) / 6), (1.0625, (k + 0.5) / 6)], t, 0.125, 0.4)]


CLOTHS = [('#2b3f66', WHITE, waves), ('#b7c6d4', NIGHT, crosses), ('#b85a3c', '#f6e3cf', slants), ('#5d7ea6', WHITE, flowers), ('#d0a146', NIGHT, hemp), ('#1b2438', '#c9d6e4', squares), ('#7f97a0', WHITE, rows)]


def sewn(kind):
    colour, thread, pattern = CLOTHS[kind - 1]
    return [plank(2, 2, linen(colour), 0.1, 0, 0, seed=kind, grain='z', spin=0), *pattern(cotton(thread))]


def cotton(colour):
    return clay(colour)


def basted():
    """The bare cloth, with a pale thread along every cell."""
    t = cotton('#8f7e60')
    out = [plank(5, 5, linen('#d9cfba'), 0.1, 0, 0, seed=2, grain='z', spin=0)]
    for k in range(-2, 3):
        for line_ in ([(-1.5, k), (2.5, k)], [(k, -1.5), (k, 2.5)]):
            out += run(line_, t, 0.125, 0.45, 0.028)
    return out


def hem(across, wide, colour, thread):
    """A band sewn down round a patch."""
    r = across / 2
    band = cut(slab(rect(across, across, 0.1), 0.045, linen(colour), 0.02, grain='z', spin=0), place(slab(rect(across - wide * 2, across - wide * 2, 0.05), 0.3, None, 0), z=-0.1))
    q = r - wide / 2
    square = [(0.5 - q, 0.5 - q), (0.5 + q, 0.5 - q), (0.5 + q, 0.5 + q), (0.5 - q, 0.5 + q)]
    return [band, *shifted(run(square, cotton(thread), 0.125, 0.45, wide * 0.26, closed=True), z=0.044)]


def button():
    return disc(0.39, 0.1, ivory('#fbf4e4'), 0.04, rim=0.045, dish=0.022)


def desk():
    return plank(9, 9, felt('#8fa0a8'), 0.1, 0, 0, seed=12)


# ---------- both ----------

for s in art.skins(
    garden=dict(
        name='Kitchen garden', show=['fill-1', 'fill-4', 'fill-3', 'fill-2'], fill=planted, ground=bare, marker=bark_slice, table=lambda: lawn(thick=900, mown=True),
        edge=lambda: timber(1.96, 1.96, 0.125, 0.14, driftwood()), # The posts and their shadows stay within the corners, which are not stretched.
        rim=lambda: timber(2, 2, 0.24, 0.2, oak(), 0.96, 1.05),
        about=['a cabbage', 'a marigold', 'lavender', 'a pumpkin', 'a daisy', 'red chicory', 'strawberries'],
        colors={
            'table': '#33492b', 'ink': '#f7f2e2', 'mark': '#ffd766', 'last': '#e9b44c', 'good': '#a9dc8d', 'bad': '#c8321f', 'digit': '#2f2015', 'draft': '#5b3a1e', 'label': '#3b2716', 'label-ink': '#fff6e2',
        },
    ),
    indigo=dict(
        name='Indigo cloth', show=['fill-1', 'fill-3', 'fill-2', 'fill-5'], fill=sewn, ground=basted, marker=button, table=desk,
        edge=lambda: hem(1.97, 0.1, '#f3eee2', '#6d7fa0'), rim=lambda: hem(2, 0.24, '#22304f', '#e8dfca'),
        about=['rings stitched on dark blue', 'crosses stitched on pale blue', 'slanting stitches on rust red', 'a flower stitched on mid blue', 'a star stitched on ochre', 'squares stitched on night blue', 'rows of stitches on grey'],
        colors={
            'table': '#8fa0a8', 'ink': '#141b2b', 'mark': '#e0930f', 'last': '#b85a3c', 'good': '#1f5d49', 'bad': '#c22d18', 'digit': '#1b2438', 'draft': '#26375a', 'label': '#1b2438', 'label-ink': '#fbf4e4',
        },
    ),
):
    for n in FILLS:
        s.picture(f'fill-{n}', lambda n=n: s.fill(n), f'One cell with {s.about[n - 1]}, edge to edge, for a patch that fits its number. Patches side by side have different ones', size=(1, 1), px=CELL, samples=48)
    s.picture('ground', s.ground, 'The bare board, three cells by three. It is repeated', size=(3, 3), px=420, samples=32)
    s.sprite('edge', s.edge, 'Round a patch, clear in the middle, two cells by two. The outer 0.2 of a cell is its border, and its sides are stretched', size=(2, 2), px=120)
    s.sprite('rim', s.rim, 'Round the whole board, clear in the middle, two cells by two. The outer 0.25 of a cell is its border, and its sides are stretched', size=(2, 2), px=120)
    s.sprite('marker', s.marker, 'What a number is written on. The digits come from the page', px=128)
    s.picture('table', s.table, 'What lies behind everything. It is cut to the shape of the screen, so keep it even', size=(6, 6), px=900, samples=24, quality=60)


# ---------- the cover ----------


def allotment():
    """A board in the middle of a game: one stretch is still bare."""
    cols, rows_ = 5, 4
    beds = [(0, 0, 2, 2, 0, (0, 0)), (2, 0, 3, 1, 1, (4, 0)), (4, 1, 1, 3, 2, (4, 3)), (0, 2, 2, 2, 3, (1, 3))]
    spot = lambda x, y: (x - (cols - 1) / 2, (rows_ - 1) / 2 - y)
    pale = plank(cols + 0.2, rows_ + 0.2, sandstone('#c9b48f'), 0.1, 0, 0, seed=3, grain='z', spin=0)
    out = [pale, string(0.5, True), string(0, False), string(-1, False)] + crumbs(1200, cols, sandstone('#cdb992'), 0.012, 0.045, 'cover', 0.5, deep=rows_) + timber(cols + 0.5, rows_ + 0.5, 0.24, 0.24, oak())
    earth, clods = sandstone('#54402f'), sandstone('#5f4835')
    for x, y, w, h, plant, number in beds:
        mx, my = x + (w - 1) / 2 - (cols - 1) / 2, (rows_ - 1) / 2 - y - (h - 1) / 2
        out.append(place(plank(w - 0.1, h - 0.1, earth, 0.1, 0, 0, seed=plant, grain='z', spin=0), mx, my, 0.05))
        out += shifted(crumbs(260 * w * h, w - 0.1, clods, 0.02, 0.08, f'bed{plant}', deep=h - 0.1), mx, my, 0.05)
        out += shifted(timber(w - 0.03, h - 0.03, 0.12, 0.17, driftwood()), mx, my)
        for i in range(w):
            for j in range(h):
                px, py = spot(x + i, y + j)
                if (x + i, y + j) == number:
                    out += shifted(bark_slice(w * h), px, py, 0.12)
                else:
                    out += shifted(moved(PLANTS[plant](), px, py, turn=37 * (i + 2 * j)), z=0.05)
    out += shifted(bark_slice(6), *spot(3, 2))
    return out


# A little lower than the bare earth, which would else be the same height.
grass = shifted(lawn(16, 260, (2.8, 2.3)), z=-0.05) if art.wants('cover') or art.wants('icon') else None
art.cover(allotment, look=(-0.2, -0.3, 0.1), distance=11.8, height=38, turn=-22, fstop=7, focus=(-1, -1, 0.3), light=12, power=1.3, dark=0.25, table=grass)
art.icon(allotment, look=(-1.45, -0.95, 0.15), distance=5.4, height=48, turn=-20, fstop=11, light=12, power=1.3, dark=0.2, table=grass)
