"""Draws the pictures of Bridges: blender/run games/bridges/art.py [lagoon/* cover …] [--draft]

An island is two pictures, one on the other: the ground (`island-1`, and
`full-1` once it has all its bridges) and the plate the number stands on. The
number itself is type, so that it is sharp at any size. A bridge is one cell long
and repeats: `across` and `down` are two pictures, for the light comes from the
top left whichever way it runs."""
from PIL import Image, ImageDraw

from cupboard import *
from workshop import studio

art = Art(__file__, quality=84)
# The ground is wider than its cell: islands never touch, so there is room.
GROUND = 1.4
PLATE = 0.8
# How wide a bridge's picture is, in cells: the bridge, and room for its shadow.
BRIDGE = 0.4
SHAPES = 3


# ---------- the lagoon ----------


def mound(r, h, material, seed, wild=0.07, steep=5, spread=1.0):
    """A low hill with an uneven shore."""
    luck = chance('mound', seed)
    turn = np.linspace(0, 2 * math.pi, 120, endpoint=False)
    shore = 1 + sum(luck.uniform(0.3, 1) * wild / k * np.sin(k * turn + luck.uniform(0, 6.3)) for k in (2, 3, 5, 7)) + 0.008 * np.sin(17 * turn + 1)
    out = np.linspace(1, 0.04, 22)
    points = []
    for k in out:
        lumps = 0.1 * np.sin(3 * turn + 5 * k + seed) * k * (1 - k)
        points.append(np.column_stack([r * k * shore**spread * np.cos(turn), r * k * shore**spread * np.sin(turn), h * (1 - k**steep) * (1 + lumps)]))
    n = len(turn)
    faces = [[a * n + k, a * n + (k + 1) % n, (a + 1) * n + (k + 1) % n, (a + 1) * n + k] for a in range(len(out) - 1) for k in range(n)]
    faces.append([(len(out) - 1) * n + k for k in range(n)])
    return solid(np.concatenate(points), faces, material, seed, 'z', None, 60, 'mound')


def palm(size, seed):
    """From above, a star of leaves; from the side, a trunk under it."""
    luck = chance('palm', seed)
    leaves = []
    for k in range(7):
        leaf = lathe([(0.001, -0.5), (0.1, -0.2), (0.12, 0.05), (0.001, 0.5)], felt('#3f7f3c' if k % 2 else '#5a9a45'), seed=k)
        a = k * 360 / 7 + luck.uniform(-9, 9)
        leaves.append(place(leaf, 0.42 * math.cos(math.radians(a)), 0.42 * math.sin(math.radians(a)), 1.02, turn=a - 90, tilt=102))
    trunk = lathe([(0.09, 0), (0.06, 0.5), (0.05, 1.05)], driftwood())
    return place(join(*leaves, trunk), scale=size)


def bush(size, colour, seed):
    return place(pebble_shape(1, 0.9, 0.8, felt(colour), seed=seed, wobble=0.16), scale=size)


def hut(size):
    walls = rounded_box(0.78, 0.78, 0.42, 0.03, painted('#f4ecdc'))
    roof = place(lathe([(0.68, 0), (0.001, 0.5)], terracotta('#c4552f'), sides=4), z=0.4, turn=45)
    return place(join(walls, roof), scale=size)


def ashore(thing, r, turn):
    a = math.radians(turn)
    return place(thing, r * math.cos(a), r * math.sin(a), 0.1, turn=turn * 1.7, scale=thing.scale[0])


def sand(seed):
    """An island nobody lives on yet. What the sea left there lies between the ways that bridges come."""
    rock = lambda size, turn: ashore(place(pebble_shape(0.11, 0.08, 0.07, pebble('#9a9284'), seed=turn), scale=size), 0.45, turn)
    log = ashore(place(join(place(lathe([(0.001, -0.13), (0.04, -0.12), (0.032, 0.11), (0.001, 0.12)], driftwood()), tilt=90), place(lathe([(0.016, 0), (0.009, 0.07)], driftwood()), 0, 0.03, 0.01, tilt=60)), z=0.03), 0.45, 230)
    starfish = ashore(slab(star(5, 0.095, 0.42), 0.035, felt('#e07a55'), 0.014), 0.45, 48)
    grass = [ashore(palm(size, (seed, size)), 0.45, turn) for size, turn in ((0.16, 126), (0.11, 150))]
    left = {1: [log, rock(0.9, 50)], 2: [starfish, rock(1, 205), rock(0.7, 222)], 3: [*grass, rock(1, 315)]}[seed % 3 or 3]
    return [mound(0.56, 0.12, sandstone('#ecd6a6'), seed, 0.08), left]


def green(seed):
    """The same island once it has its bridges."""
    luck = chance('green', seed)
    things = [mound(0.56, 0.12, sandstone('#ecd6a6'), seed, 0.08), place(mound(0.49, 0.1, felt('#7fae52'), seed, 0.11, 4), z=0.05)]
    first = luck.uniform(0, 360)
    for k in range(8):
        turn = first + k * 45 + luck.uniform(-9, 9)
        if k == 3 * seed % 8:
            things.append(ashore(hut(0.19), 0.44, turn))
        elif k % 2:
            things.append(ashore(palm(0.21, (seed, k)), 0.41, turn))
        else:
            things.append(ashore(bush(luck.uniform(0.13, 0.19), ['#3d7a3a', '#5b9440', '#2f6a42'][k % 3], (seed, k)), 0.43, turn))
    return things


def planks(k=0):
    """One cell of a footbridge from left to right: boards on two beams."""
    luck = chance('planks', k)
    wood = [oak(), pine(0.1), stained('#c08a52')]
    boards = [place(rounded_box(0.168, 0.235, 0.03, 0.012, wood[int(luck.integers(0, 3)) if n % 3 else 0], seed=n, grain='y'), (n + 0.5) / 5 - 0.5, luck.uniform(-0.008, 0.008), 0.05, turn=luck.uniform(-2, 2)) for n in range(5)]
    rails = [place(rounded_box(1.0, 0.026, 0.05, 0.008, walnut(), seed=9), 0, y, 0.07) for y in (-0.117, 0.117)]
    return boards + rails


def rope(r=0.088, strands=3, turns=3):
    """One cell of twisted wire. It goes on where it began."""
    n, m = 121, 48
    x, a = np.meshgrid(np.linspace(-0.5, 0.5, n), np.linspace(0, 2 * math.pi, m, endpoint=False), indexing='ij')
    out = r * (0.74 + 0.26 * np.abs(np.cos(strands / 2 * (a + 2 * math.pi * turns / strands * x * strands / 2))))
    points = np.stack([x, out * np.cos(a), out * np.sin(a) + r], -1).reshape(-1, 3)
    faces = [[k * m + j, k * m + (j + 1) % m, (k + 1) * m + (j + 1) % m, (k + 1) * m + j] for k in range(n - 1) for j in range(m)]
    return [solid(points, faces, copper(0.25), 1, 'x', None, 50, 'rope')]


def span(piece, down):
    """The picture of one cell out of a longer bridge, so that it repeats without a seam."""
    whole = join(*piece)
    things = [place(whole, k, vary=0) for k in range(-2, 3)]
    if down:
        things = [place(join(*things), turn=-90)]
    px = 160
    size, points = ((BRIDGE, 3), (round(BRIDGE * px), 3 * px)) if down else ((3, BRIDGE), (3 * px, round(BRIDGE * px)))
    picture = studio.shoot(things, size, points, shadow=0.85, samples=64)
    return picture[px : 2 * px] if down else picture[:, px : 2 * px]


# ---------- without Blender ----------


def noise(px, size, seed):
    """A field from 0 to 1 whose blots are about `size` points across."""
    small = chance('noise', seed).random((max(2, round(px / size)) + 1,) * 2).astype('f')
    return np.asarray(Image.fromarray(small).resize((px, px), Image.BICUBIC))


def rgb(colour):
    return np.array([int(colour[k : k + 2], 16) / 255 for k in (1, 3, 5)])


def water(px=1000):
    """Shallow water over sand: patches of depth, and the net of light on the ground."""
    deep = noise(px, 330, 'deep') * 0.65 + noise(px, 140, 'deeper') * 0.35
    y, x = np.mgrid[0:px, 0:px].astype('f')
    net = np.zeros((px, px))
    for k, wide in enumerate((62, 40)):
        dx, dy = (noise(px, wide * 1.7, f'{way}{k}') - 0.5 for way in 'xy')
        points = chance('net', k).random((round((px / wide) ** 2), 2)) * px
        # How near a point is to being as far from one centre as from the next.
        near = np.full((2, px, px), 1e9)
        for cx, cy in points:
            far = np.hypot(x + dx * wide - cx, y + dy * wide - cy)
            near[1] = np.minimum(near[1], np.maximum(near[0], far))
            near[0] = np.minimum(near[0], far)
        net += np.exp(-((near[1] - near[0]) / (0.13 * wide))) * (0.6 if k else 1)
    base = rgb('#7fc9c6') + (rgb('#a5dfd6') - rgb('#7fc9c6')) * np.clip(deep * 1.5 - 0.3, 0, 1)[..., None]
    light = net * (0.35 + 0.65 * noise(px, 210, 'sun')) * 0.17
    return base + (1 - base) * np.clip(light, 0, 0.4)[..., None]


def surf(picture):
    """Laid under an island: the shallows round it, and a line of foam."""
    from PIL import ImageFilter

    px = picture.shape[0]
    land = Image.fromarray((picture[..., 3] > 0.9).astype('uint8') * 255)
    blur = lambda by: np.asarray(land.filter(ImageFilter.GaussianBlur(by * px)), 'f') / 255
    shallow = np.clip(blur(0.035) * 1.7, 0, 1) * 0.55
    foam = np.exp(-(((blur(0.016) - 0.24) / 0.13) ** 2)) * (0.45 + 0.5 * noise(px, px / 14, 'foam')) * (np.asarray(land) == 0)
    under = np.concatenate([np.broadcast_to(rgb('#d3efe2'), (px, px, 3)), shallow[..., None]], 2)
    for colour, much in ((np.ones(3), foam), (picture[..., :3], picture[..., 3])):
        whole = much + under[..., 3] * (1 - much)
        under[..., :3] = (colour * much[..., None] + under[..., :3] * (under[..., 3] * (1 - much))[..., None]) / np.maximum(whole, 1e-6)[..., None]
        under[..., 3] = whole
    return under


def drawn(size, px, draw):
    """Ink on nothing: `draw` gets a pen that works in cells from the middle, eight times as fine."""
    fine = 8
    wide = (round(size[0] * px) * fine, round(size[1] * px) * fine)
    image = Image.new('RGBA', wide, (0, 0, 0, 0))
    pen = ImageDraw.Draw(image)

    def ring(r, width, colour, fill=None, seed=0, corners=0):
        """Round by hand: it strays a little, and presses more on one side."""
        luck = chance('ring', seed)
        a = np.linspace(0, 2 * math.pi, corners or 160, endpoint=False) + (math.pi / corners if corners else 0)
        stray = 1 + sum(0.012 * luck.uniform(-1, 1) * np.sin(k * a + luck.uniform(0, 6)) for k in (2, 3)) if not corners else np.ones(len(a))
        press = width / 2 * (1 + (0.22 * np.sin(a + luck.uniform(0, 6)) if not corners else 0))
        xy = lambda far: [(wide[0] / 2 + f * px * fine * math.cos(t), wide[1] / 2 + f * px * fine * math.sin(t)) for f, t in zip(far, a)]
        pen.polygon(xy(r * stray + press), fill=colour)
        pen.polygon(xy(r * stray - press), fill=fill or (0, 0, 0, 0))

    draw(ring, pen, wide)
    return image.resize((wide[0] // fine, wide[1] // fine), Image.LANCZOS)


# ---------- the skins ----------


def brass_node(lit):
    """A turned terminal. Lit, a ring of light is let into it."""
    base = lathe([(0.56, 0), (0.56, 0.05, 0.015), (0.5, 0.09, 0.02), (0.49, 0.14, 0.02), (0.44, 0.17, 0.02), (0.36, 0.17, 0.02), (0.34, 0.1), (0.001, 0.1)], brass(0.3))
    bolts = [place(lathe([(0.03, 0), (0.03, 0.02, 0.01), (0.001, 0.03)], steel()), 0.53 * math.cos(a), 0.53 * math.sin(a), 0.05) for a in (0.8, 0.8 + math.pi / 2, 0.8 + math.pi, 0.8 + 3 * math.pi / 2)]
    ring_ = [place(extrude(ring(0.425, 0.075), 0.02, enamel('#7df0b0'), 0.008), z=0.165)] if lit else []
    return [base, *bolts, *ring_]


def lit(picture):
    """What the ring throws on the board round it."""
    h, w = picture.shape[:2]
    y, x = np.mgrid[0:h, 0:w]
    far = np.hypot((x + 0.5) / w - 0.5, (y + 0.5) / h - 0.5) * GROUND
    glow = np.clip(1 - (far - 0.5) / 0.2, 0, 1) ** 2 * 0.55
    alpha = picture[..., 3]
    whole = alpha + glow * (1 - alpha)
    colour = (picture[..., :3] * alpha[..., None] + rgb('#6fe0a4') * (glow * (1 - alpha))[..., None]) / np.maximum(whole, 1e-6)[..., None]
    return np.concatenate([colour, whole[..., None]], 2)


INK, RED, BLUE = '#1f2a44', '#c5301f', '#2b5c9e'


def lined(down):
    def draw(ring, pen, wide):
        mid, half = wide[not down] / 2, 0.045 * 160 * 8
        box = [(0, mid - half), (wide[down], mid + half)]
        pen.rectangle([(y, x) for x, y in box] if down else box, fill=INK)

    return drawn((BRIDGE, 1) if down else (1, BRIDGE), 160, draw)


STOP = star(4, 0.355, 1).turn(22.5)

for s in art.skins(
    lagoon=dict(
        name='Lagoon', show=['island-1', 'full-2'],
        ground=lambda n: sand(n), full=lambda n: green(n), after=(surf, surf), shapes=SHAPES,
        plates=lambda: (disc(0.33, 0.1, ivory('#fbf5e6'), edge=0.03), disc(0.33, 0.1, painted('#2c5a37'), edge=0.03), slab(STOP, 0.1, painted('#c5301f'), 0.03)),
        bridge=planks, table=water,
        colors={'table': '#8fd0cb', 'ink': '#0d3540', 'mark': '#ff7a3d', 'last': '#ffb35c', 'good': '#2c7a46', 'bad': '#c5301f', 'number': '#2b2a26', 'number-full': '#f3f7e6', 'number-over': '#ffffff', 'dot': '#0d354033', 'way': '#ffffff'},
    ),
    brass=dict(
        name='Brass and copper', show=['island-1', 'full-1'],
        ground=lambda n: brass_node(False), full=lambda n: brass_node(True), after=(None, lit), shapes=1,
        plates=lambda: (disc(0.33, 0.12, ivory('#f3e8cf'), edge=0.025), disc(0.33, 0.12, enamel('#11402c'), edge=0.025), slab(STOP, 0.12, enamel('#c22f20'), 0.025)),
        bridge=rope, table=lambda: calm(studio.shoot(tile(15, 15, 1, slate('#39434c'), 0, 0, seed=3, grain='z'), (14, 14), (1000, 1000), shadow=0, samples=32), 0.18),
        colors={'table': '#343d45', 'ink': '#f3ead8', 'mark': '#ffc94d', 'last': '#e6b36a', 'good': '#7df0b0', 'bad': '#ff6a55', 'number': '#2a1d10', 'number-full': '#c9ffe0', 'number-over': '#ffffff', 'dot': '#ffffff26', 'way': '#ffe2a0'},
    ),
    ink=dict(
        name='Pen and paper', show=['plate', 'plate-full'], shapes=1,
        colors={'table': '#f4eedf', 'ink': '#1f2a44', 'mark': '#c26a00', 'last': '#d99a3c', 'good': '#2b5c9e', 'bad': '#c5301f', 'number': '#1f2a44', 'number-full': '#ffffff', 'number-over': '#ffffff', 'dot': '#1f2a4433', 'way': '#c26a00'},
        table=lambda: calm(studio.shoot(plank(27, 27, paper('#f5efe0'), 1, edge=0, corner=0, seed=3), (26, 26), (1000, 1000), shadow=0, samples=32), 0.8),
    ),
):
    def calm(picture, keep):
        """The same stuff with less to see in it, so that what lies on it is read."""
        middle = picture[..., :3].mean((0, 1))
        return middle + (picture[..., :3] - middle) * keep

    pen = s.id == 'ink'
    if s.wants('table'):
        save(s.table(), s.folder / 'table.webp', 84)
    s.file('table', 'What lies behind everything, from above. It is cut to the shape of the screen, so keep it even', (1000, 1000))
    points = round(GROUND * 160)
    for n in range(1, SHAPES + 1):
        for k, (name, about) in enumerate((('island', 'An island from above, 1.4 cells wide'), ('full', 'The same island once it has all its bridges'))):
            one = f'{name}-{n}'
            if n <= s.shapes and s.wants(one):
                if pen:
                    # The plate is all there is to see: under it, bridges end at a clean edge.
                    picture = drawn((GROUND, GROUND), 160, lambda ring, pen, wide: ring(0.4, 0.05, INK, '#fbf7ec', seed=n))
                else:
                    picture = studio.shoot((s.ground, s.full)[k](n), (GROUND, GROUND), (points, points), shadow=0.9, samples=64, vary=f'{s.id}/{n}')
                    picture = s.after[k](picture) if s.after[k] else picture
                save(picture, s.folder / f'{one}.webp', art.quality)
            s.file(one, f'{about}. Shape {n} of {SHAPES}', (points, points), None if n <= s.shapes else f'{name}-1.webp')
    plates = (('plate', 'What the number stands on, 0.8 of a cell'), ('plate-full', 'The same for an island with all its bridges'), ('plate-over', 'The same for an island with too many: another shape, not only another colour'))
    things = s.plates() if not pen and any(s.wants(name) for name, _ in plates) else (None,) * 3
    for k, (name, about) in enumerate(plates):
        if pen:
            if s.wants(name):
                how = ((0.375, 0.05, INK, '#fbf7ec'), (0.36, 0.08, BLUE, BLUE), (0.36, 0.08, RED, RED))[k]
                save(drawn((PLATE, PLATE), 200, lambda ring, pen, wide: ring(*how, seed=1, corners=8 if k == 2 else 0)), s.folder / f'{name}.webp', art.quality)
            s.file(name, about, (160, 160))
        else:
            s.sprite(name, things[k], about, size=PLATE, px=200, shadow=0.7)
    for name, down in (('bridge-across', False), ('bridge-down', True)):
        if s.wants(name):
            save(lined(down) if pen else span(s.bridge(), down), s.folder / f'{name}.webp', art.quality)
        s.file(name, f'One cell of a bridge that runs {"from the top down" if down else "from left to right"}. It repeats, so its ends must fit each other', (64, 160) if down else (160, 64))


# ---------- the start screen ----------

# Islands by where they are, with the bridges each still lacks; then the bridges.
ISLES = {(0, 0): 0, (3, 0): 0, (6, 0): 1, (3, 2): 0, (6, 2): 0, (0, 3): 0, (2, 3): 0, (5, 3): 2, (2, 5): 0, (5, 5): 1}
SPANS = [((0, 0), (3, 0), 2), ((3, 0), (3, 2), 2), ((3, 2), (6, 2), 1), ((6, 0), (6, 2), 1), ((0, 0), (0, 3), 1), ((0, 3), (2, 3), 1), ((2, 3), (2, 5), 1), ((2, 5), (5, 5), 2), ((5, 3), (5, 5), 1)]


def isle(need, short, seed):
    """An island with its number, in the shallows."""
    number = letter(need, 0.42, 'sans').bolder(0.012)
    plate = engrave(disc(0.33, 0.1, ivory('#fbf5e6') if short else painted('#2c5a37'), edge=0.03), number, 0.025, ink('#26241f') if short else enamel('#f3f7e6'))
    ground = sand(seed) if short else green(seed)
    shallows = [place(mound(0.66, 0.012, glaze('#b4e4d8'), seed, 0.08), z=-0.004), place(mound(0.6, 0.014, painted('#eefaf2'), seed, 0.09), z=-0.002)]
    return [*shallows, *(one for part in ground for one in (part if isinstance(part, list) else [part])), place(plate, z=0.12)]


def sea(isles, spans):
    things = []
    for n, ((x, y), short) in enumerate(isles.items()):
        need = short + sum(many for a, b, many in spans if (x, y) in (a, b))
        things.append(place(join(*isle(need, short, n + 1)), x, -y))
    piece = join(*planks(), *(place(lathe([(0.02, -0.02), (0.02, 0.16)], walnut()), x, y) for x in (-0.3, 0.2) for y in (-0.135, 0.135)))
    for (ax, ay), (bx, by), many in spans:
        for aside in (-0.17, 0.17) if many == 2 else (0,):
            for k in range(1, bx - ax + by - ay + 1):
                things.append(place(piece, ax + k - 0.5, -ay + aside, 0.03) if ay == by else place(piece, ax + aside, -ay - k + 0.5, 0.03, turn=-90))
    return things


WATER = glaze('#58b1b0')
art.cover(lambda: sea(ISLES, SPANS), table=WATER, look=(3.3, -2.5, 0), distance=13.8, height=40, turn=-20, fstop=7, focus=(3, -2, 0.1), samples=64)
art.icon(lambda: sea({(0, 0): 0, (2, 0): 2, (0, 2): 0}, [((0, 0), (2, 0), 2), ((0, 0), (0, 2), 1)]), table=WATER, look=(0.8, -1.08, 0), distance=7.3, height=62, turn=-12, fstop=11)
