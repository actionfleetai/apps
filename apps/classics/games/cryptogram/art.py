"""Draws the pictures of Cryptogram: blender/run games/cryptogram/art.py [letter/* cover …] [--draft]

The sheet is pulled apart in its middle to fit any saying: view.tsx keeps EDGE of
it as it is, all round. Letters are cut out of their picture as a stencil, so
only how dark they are counts, and the page gives them their colour."""
import tempfile

from PIL import Image, ImageChops, ImageDraw, ImageFilter

from cupboard import *
from workshop import shapes, studio

art = Art(__file__)
ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

# ---------- letters written with a broad pen ----------

# One line for each stroke, on paper 1 high: M, L and C as in SVG, y down.
STROKES = {
    'A': ['M.43 0L.04 1', 'M.41 0L.84 1', 'M.17 .67L.7 .67'],
    'B': ['M.12 0L.12 1', 'M.1 .03C.66 -.08 .68 .47 .14 .47', 'M.14 .47C.84 .4 .82 1.06 .08 .98'],
    'C': ['M.76 .16C.52 -.1 .05 .02 .05 .5C.05 .98 .5 1.1 .78 .85'],
    'D': ['M.12 0L.12 1', 'M.08 .03C1.04 -.12 1.04 1.12 .08 .98'],
    'E': ['M.12 0L.12 1', 'M.1 .03L.62 .03', 'M.12 .48L.54 .48', 'M.1 .98L.66 .98'],
    'F': ['M.12 0L.12 1', 'M.1 .03L.64 .03', 'M.12 .5L.54 .5'],
    'G': ['M.76 .16C.52 -.1 .05 .02 .05 .5C.05 1 .5 1.08 .78 .88', 'M.77 .56L.77 .95', 'M.54 .57L.82 .57'],
    'H': ['M.12 0L.12 1', 'M.76 0L.76 1', 'M.12 .49L.76 .49'],
    'I': ['M.28 0L.28 1', 'M.1 .02L.46 .02', 'M.1 .98L.46 .98'],
    'J': ['M.46 0L.46 .72C.46 1.02 .22 1.08 .04 .9', 'M.24 .02L.64 .02'],
    'K': ['M.12 0L.12 1', 'M.7 0L.14 .58', 'M.32 .44L.78 1'],
    'L': ['M.12 0L.12 1', 'M.1 .98L.64 .98'],
    'M': ['M.16 0L.06 1', 'M.16 0L.5 .82', 'M.5 .82L.86 0', 'M.86 0L.96 1'],
    'N': ['M.12 1L.12 0', 'M.12 0L.76 1', 'M.76 1L.76 0'],
    'O': ['M.46 0C-.1 0 -.1 1 .46 1', 'M.46 0C1.02 0 1.02 1 .46 1'],
    'P': ['M.12 0L.12 1', 'M.1 .03C.8 -.1 .8 .6 .12 .54'],
    'Q': ['M.46 0C-.1 0 -.1 1 .46 1', 'M.46 0C1.02 0 1.02 1 .46 1', 'M.48 .72L.92 1.12'],
    'R': ['M.12 0L.12 1', 'M.1 .03C.76 -.1 .76 .56 .12 .52', 'M.36 .52L.78 1'],
    'S': ['M.64 .13C.44 -.08 .05 0 .09 .26C.13 .5 .68 .46 .68 .74C.68 1.06 .22 1.06 .05 .86'],
    'T': ['M.02 .03L.82 .03', 'M.42 .03L.42 1'],
    'U': ['M.1 0L.1 .62C.1 1.12 .74 1.12 .74 .62L.74 0'],
    'V': ['M.03 0L.43 1', 'M.43 1L.82 0'],
    'W': ['M.02 0L.27 1', 'M.27 1L.51 .14', 'M.51 .14L.77 1', 'M.77 1L1 0'],
    'X': ['M.06 0L.76 1', 'M.74 0L.04 1'],
    'Y': ['M.03 0L.42 .5', 'M.8 0L.42 .5', 'M.42 .5L.42 1'],
    'Z': ['M.06 .03L.7 .03', 'M.7 .03L.05 .98', 'M.05 .98L.74 .98'],
}
# Pixels, four times as large as the picture. A capital takes three quarters of its height.
PIXELS, FINE = 96, 4
CAPITAL = 0.74


def route(path):
    """Points along a stroke, close together."""
    points = []
    for part in path.replace('M', '|M').replace('L', '|L').replace('C', '|C').split('|')[1:]:
        numbers = np.array(part[1:].split(), float).reshape(-1, 2)
        if part[0] == 'M':
            points.append(numbers[0])
            continue
        a = points[-1]
        t = np.linspace(0, 1, 60)[1:, None]
        if part[0] == 'L':
            points += list(a + (numbers[0] - a) * t)
        else:
            b, c, d = numbers
            points += list(a * (1 - t) ** 3 + 3 * b * t * (1 - t) ** 2 + 3 * c * t**2 * (1 - t) + d * t**3)
    return np.array(points)


def written(one, nib=0.17, angle=32):
    """A capital as a pen with a broad tip writes it: thick down to the right, thin up to it."""
    luck = chance('pen', one)
    side = PIXELS * FINE
    high = CAPITAL * side
    strokes = [route(path) for path in STROKES[one]]
    every = np.concatenate(strokes)
    # The hand leans a little.
    lean = lambda p: np.column_stack([p[:, 0] - 0.09 * (p[:, 1] - 0.5), p[:, 1]])
    middle = (lean(every)[:, 0].min() + lean(every)[:, 0].max()) / 2
    tip = np.array([math.cos(math.radians(angle)), -math.sin(math.radians(angle))]) * nib * high / 2
    stem = np.array([0.028 * high, 0.028 * high])
    whole = np.zeros((side, side))
    for points in strokes:
        at = (lean(points) - (middle, 0.5)) * high + side / 2
        # Never quite straight, and pressed harder in one place than in another.
        t = np.linspace(0, 1, len(at))
        at = at + np.column_stack([np.sin(t * 5 + luck.uniform(0, 6)), np.sin(t * 4 + luck.uniform(0, 6))]) * 0.008 * high
        press = 0.94 + 0.1 * np.sin(t * 3 + luck.uniform(0, 6))
        image = Image.new('L', (side, side))
        draw = ImageDraw.Draw(image)
        for k in range(len(at) - 1):
            a, b = tip * press[k], tip * press[k + 1]
            draw.polygon([tuple(p) for p in (at[k] - a, at[k] + a, at[k + 1] + b, at[k + 1] - b)], fill=255)
            draw.ellipse([*(at[k] - stem), *(at[k] + stem)], fill=255)
        whole = np.maximum(whole, np.asarray(image) / 255)
    # The edge soaks into the paper, and the ink dries darker in some places.
    grain = cloud((side, side), 26, luck)
    soaked = np.asarray(Image.fromarray((whole * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(5))) / 255
    whole = np.clip((soaked + 0.16 * grain - 0.5) * 7 + 0.5, 0, 1)
    whole *= 0.93 + 0.09 * cloud((side, side), 80, luck)
    return stencil(whole)


def cast(one):
    """The capital of a printer's type, for an engraved plate."""
    side = PIXELS * FINE
    symbol = letter(one, 0.735, 'serif', middle='ink')
    left, low, right, high = symbol.box
    # An M is wider than its place.
    symbol = symbol.scale(min(1, 0.9 / (right - left)), 1)
    whole = Image.new('L', (side, side))
    for loop in symbol.loops:
        one_ = Image.new('L', (side, side))
        ImageDraw.Draw(one_).polygon([(side * (0.5 + x), side * (0.5 - y)) for x, y in loop], fill=255)
        whole = ImageChops.difference(whole, one_)
    return stencil(np.asarray(whole) / 255)


def stencil(dark):
    small = Image.fromarray((np.clip(dark, 0, 1) * 255).astype('uint8')).resize((PIXELS, PIXELS), Image.LANCZOS)
    return Image.merge('LA', (Image.new('L', small.size), small)).convert('RGBA')


# ---------- old paper ----------


def cloud(shape, size, luck):
    """Soft noise from -1 to 1, its spots about `size` points wide."""
    high, wide = shape
    few = luck.uniform(-1, 1, (max(2, round(high / size) + 1), max(2, round(wide / size) + 1))).astype('f')
    return np.asarray(Image.fromarray(few).resize((wide, high), Image.BICUBIC))


def old_paper(wide, high, seed='letter', folds=True, colour='#f0e4c8'):
    """A sheet made by hand: a torn edge, the lines of the mould, two folds and some brown at the rim."""
    luck = chance(seed)
    shape = (high, wide)
    x, y = np.meshgrid(np.arange(wide), np.arange(high))
    rough = cloud(shape, 90, luck) * 0.5 + cloud(shape, 26, luck) * 0.35 + cloud(shape, 7, luck) * 0.3
    inside = np.minimum(np.minimum(x, wide - 1 - x), np.minimum(y, high - 1 - y)) - 11 - 7 * rough
    alpha = np.clip(inside / 1.6 + 0.5, 0, 1)
    clouds = cloud(shape, 240, luck) * 0.5 + cloud(shape, 90, luck) * 0.35 + cloud(shape, 30, luck) * 0.15
    light = 1 + 0.028 * clouds + 0.012 * cloud(shape, 2, luck) + 0.006 * np.sin(y * 2 * np.pi / 7) + 0.008 * np.exp(-(((x % 118) - 59) ** 2) / 5)
    if folds:
        for along, at in ((y, high * 0.49), (x, wide * 0.505)):
            off = along - at - 2.2 * cloud(shape, 130, luck)
            light = light - 0.05 * np.exp(-((off - 1.4) ** 2) / 3) + 0.035 * np.exp(-((off + 1.6) ** 2) / 4) - 0.014 * np.sign(off) * np.exp(-np.abs(off) / 60)
    tone = np.array([int(colour[k : k + 2], 16) / 255 for k in (1, 3, 5)])
    paper_ = tone * light[..., None]
    age = np.clip(np.exp(-np.maximum(inside, 0) / 26) * (0.6 + 0.5 * cloud(shape, 60, luck)) + 0.1 * np.clip(clouds - 0.25, 0, 1), 0, 1)
    paper_ = paper_ * (1 - age[..., None] * np.array([0.16, 0.26, 0.42]))
    # The rim catches the light at the top left, and is dark at the lower right.
    rim = np.exp(-np.maximum(inside, 0) / 1.8)
    slope = np.where(np.minimum(x, y) < np.minimum(wide - x, high - y), 0.1, -0.16)
    paper_ = paper_ * (1 + (rim * slope)[..., None])
    return np.dstack([np.clip(paper_, 0, 1), alpha])


# ---------- the seal, and the key on it ----------


def key_sign(size=0.4):
    """A key, which is what this is about."""
    bow = ring(0.15, 0.062).move(0, 0.24)
    stem = rect(0.066, 0.52, 0.02).move(0, -0.14)
    teeth = rect(0.15, 0.06, 0.012).move(0.09, -0.34) + rect(0.12, 0.06, 0.012).move(0.075, -0.22)
    return (bow + stem + teeth + rect(0.15, 0.05, 0.015).move(0, 0.06)).fit(size, size * 1.6)


def wax_seal(colour='#a3231d'):
    """Wax that ran out from under the stamp, with the stamp's round hollow and a key raised in it."""
    luck = chance('seal')
    a = np.linspace(0, 2 * np.pi, 160, endpoint=False)
    r = 0.44 + sum(luck.uniform(0.004, 0.02) * np.sin(k * a + luck.uniform(0, 6)) for k in (2, 3, 4, 5, 7))
    blob = slab(outline(np.column_stack([r * np.cos(a), r * np.sin(a)])), 0.13, wax(colour), 0.06)
    stamped = engrave(blob, circle(0.31), 0.05, wax(colour))
    return emboss(emboss(stamped, key_sign(0.32), 0.04, wax(colour), z=0.08), ring(0.265, 0.016), 0.02, wax(colour), z=0.08)


def brass_seal():
    """A round plate with a key cut in it."""
    return engrave(coin(0.45, 0.1, brass(0.2), rim=0.05), key_sign(0.32), 0.03, enamel('#7d1f1a'))


# ---------- the brass machine ----------


def enamel_plate(wide, high, colour='#14222c', rim=0.16):
    """An enamelled plate in a brass frame, held by four screws."""
    plate = tile(wide - rim, high - rim, 0.1, enamel(colour), 0.12, 0.02)
    edge = frame(wide - 2 * rim, high - 2 * rim, rim, brass(0.5), high=0.14, round=0.05, thick=0)
    screws = []
    for k, (sx, sy) in enumerate(((-1, -1), (1, -1), (-1, 1), (1, 1))):
        head = engrave(disc(0.095, 0.06, brass(0.2), 0.02), rect(0.17, 0.024), 0.03, ink('#2b1d0e'))
        screws.append(place(head, sx * (wide / 2 - rim - 0.17), sy * (high / 2 - rim - 0.17), 0.1, turn=[20, 75, -35, 50][k]))
    return [plate, edge, *screws]


def cipher_parts(turned=100):
    """Two brass rings of letters, one turning in the other, and the knob: each with how high it lies and how it is turned."""
    def ringed(r, h, at, size, letters, fill):
        thing = coin(r, h, brass(0.3), rim=0.05)
        signs = None
        for k, one in enumerate(letters):
            angle = k * 360 / 26
            sign = letter(one, size, 'serif').turn(-angle).move(at * math.sin(math.radians(angle)), at * math.cos(math.radians(angle)))
            signs = sign if signs is None else signs + sign
        return inlay(thing, signs, ink(fill))
    outer = ringed(1.7, 0.12, 1.47, 0.25, ABC, '#1c130b')
    inner = ringed(1.24, 0.1, 1.04, 0.2, 'QMWXBTREPSZCKLNHVYGAUFDIJO', '#7d1f1a')
    knob = lathe([(0.24, 0), (0.24, 0.1, 0.03), (0.13, 0.16, 0.03), (0.15, 0.3, 0.05), (0, 0.34)], brass(0.15))
    return [(outer, 0, 0), (inner, 0.1, turned), (knob, 0.2, 0)]


# ---------- drawing them ----------

SHEET = 'The sheet the saying is on. Its middle is pulled to fit, and 110 points at each edge are not: keep the middle plain'
LETTER = 'The letter {} as the player writes it: a stencil, coloured by the page'

for s in art.skins(
    letter=dict(
        name='Sealed letter', show=['seal', 'key'], pen=written, desk=leather('#22463c'), across=9, grain=0.5, quality=52,
        sheet=lambda: old_paper(1000, 800), seal=wax_seal, key=lambda: tile(1, 1, 0.14, ivory('#efe3c8'), 0.16, 0.05),
        colors={
            'table': '#1f3f36', 'ink': '#f5ecd8', 'mark': '#f0c268', 'last': '#c9a86a', 'good': '#9fd6a8', 'bad': '#f09a84',
            'text': '#1c2546', 'gift': '#6b4a26', 'code': '#6a5236', 'line': '#8a7048', 'chosen': '#b4521c', 'lit': '#e8a94a66', 'slip': '#b3261a', 'under': '#f0e4c8', 'slot': 'transparent', 'cut': 'transparent',
            'key-ink': '#33271a', 'shade': '#0b1a1599',
        },
    ),
    brass=dict(
        name='Brass machine', show=['seal', 'key'], pen=cast, desk=walnut(0.2), across=16, grain=0.75, quality=58,
        sheet=lambda: studio.shoot(enamel_plate(10, 8), (10, 8), (1000, 800), shadow=0, samples=64), seal=brass_seal,
        key=lambda: inlay(tile(1, 1, 0.16, enamel('#1b2c37'), 0.24, 0.05), rect(0.88, 0.88, 0.2) + rect(0.8, 0.8, 0.17), brass(0.1)),
        colors={
            'table': '#3a2417', 'ink': '#f6ead4', 'mark': '#f0c268', 'last': '#b98a4a', 'good': '#9fd6a8', 'bad': '#ff9a80',
            'text': '#fbf0d4', 'gift': '#e9b95c', 'code': '#c3ced2', 'line': '#c79a4c', 'chosen': '#ffcf6b', 'lit': '#f0c26838', 'slip': '#ff8a70', 'under': '#18242d', 'slot': '#00000047', 'cut': '#000000b3',
            'key-ink': '#f6ead4', 'shade': '#00000080',
        },
    ),
):
    if s.wants('table'):
        ground = studio.shoot(plank(s.across + 1, s.across + 1, s.desk, 1, edge=0, corner=0), (s.across, s.across), (1000, 1000), shadow=0, samples=48)
        # Less of its grain, so that small text can be read on it.
        middle = ground.mean((0, 1))
        save(middle + (ground - middle) * s.grain, s.folder / 'table.webp', s.quality)
    s.file('table', 'What lies behind everything, from above. It is cut to the shape of the screen, so keep it even', (1000, 1000))
    if s.wants('sheet'):
        save(s.sheet(), s.folder / 'sheet.webp', 84)
    s.file('sheet', SHEET, (1000, 800))
    s.sprite('seal', s.seal, 'Stamped on the sheet when the saying is solved', px=192, samples=128)
    s.sprite('key', s.key, 'A key of the keyboard, without its letter. Its middle is pulled to fit', size=1.12, px=128, samples=96)
    for one in ABC:
        if s.wants(f'letter-{one.lower()}'):
            save(s.pen(one), s.folder / f'letter-{one.lower()}.webp', 60)
        s.file(f'letter-{one.lower()}', LETTER.format(one), (PIXELS, PIXELS))


# ---------- the start screen ----------

# What each letter is written as, and the letters that are still to be found.
MESSAGE, BLANK = ('READ ME', 'IF YOU', 'CAN'), 'EU'
CODE = dict(zip('READMIFYOUCN', 'KWSPBVTGZLHJ'))


def puzzle_page(wide=2000, high=1500):
    """The drawing on the paper: a saying, half read."""
    page = old_paper(wide, high, 'cover', colour='#f3e6c8')[..., :3]
    ink_, brown, big, small = np.array([0.1, 0.13, 0.27]), np.array([0.42, 0.29, 0.17]), 270, 104

    def stamp(one, x, y, size, colour):
        mark = np.asarray(written(one).resize((size, size), Image.LANCZOS))[..., 3:] / 255 * 0.94
        x, y = round(x), round(y)
        page[y : y + size, x : x + size] = page[y : y + size, x : x + size] * (1 - mark) + colour * mark

    for row, text in enumerate(MESSAGE):
        x = 130
        for one in text:
            if one != ' ':
                y = 120 + row * 430
                if one not in BLANK:
                    stamp(one, x - 20, y, big, ink_)
                page[y + 262 : y + 268, round(x) : round(x) + 196] *= (0.55, 0.45, 0.35)
                stamp(CODE[one], x + 48, y + 272, small, brown)
            x += 222 if one != ' ' else 130
    return page


def torn(w, d, face):
    """A sheet with a rough edge, and a drawing on it."""
    luck = chance('torn')
    sides = [np.linspace((-w / 2, -d / 2), (w / 2, -d / 2), 90), np.linspace((w / 2, -d / 2), (w / 2, d / 2), 80), np.linspace((w / 2, d / 2), (-w / 2, d / 2), 90), np.linspace((-w / 2, d / 2), (-w / 2, -d / 2), 80)]
    loop = np.concatenate([side[:-1] for side in sides])
    thing = slab(outline(loop + luck.uniform(-0.028, 0.028, loop.shape)), 0.03, paper('#efe0bf'), edge=0.006, foot=0)
    mesh = thing.data
    mesh.materials.append(face)
    co = shapes._points(mesh)
    shapes._attribute(mesh, 'face', 'FLOAT_VECTOR', co / (w, d, 1) + (0.5, 0.5, 0))
    for polygon in mesh.polygons:
        if polygon.normal.z > 0.5:
            polygon.material_index = 1
    return thing


scratch = tempfile.TemporaryDirectory()


def scene():
    drawing = Path(scratch.name) / 'page.png'
    Image.fromarray((np.clip(puzzle_page(), 0, 1) * 255).astype('uint8')).save(drawing)
    sheet_ = torn(10, 7.5, picture(drawing, 0))
    return [place(sheet_, turn=5), *(place(thing, 2.75, -1.95, 0.031 + z, turn=-14 + more) for thing, z, more in cipher_parts()), place(wax_seal(), 4.2, 2.35, 0.031, turn=12, scale=1.5)]


art.cover(scene, table=leather('#22463c'), look=(0.15, -0.25, 0), distance=22.5, height=56, turn=-9, light=20, fstop=6, power=0.92, focus=(1.6, -1.6, 0.2), samples=64)
art.icon(lambda: [place(torn(5, 5, paper('#f3e6c8')), turn=8), place(wax_seal(), 0, 0, 0.03, turn=6, scale=1.0)], table=leather('#22463c'), look=(0, 0, 0.05), distance=2.7, height=68, turn=-8, light=20)
