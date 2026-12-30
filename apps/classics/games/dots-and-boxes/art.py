"""Draws the pictures of Dots and Boxes: blender/run games/dots-and-boxes/art.py [paper/* cover …] [--draft]

Coloured pencils on a sheet of paper, and string round brass nails in walnut. A
pencil stroke is worked out here: it leaves colour where it presses harder than
the paper is deep. The cover is the paper of the first skin, photographed."""
import subprocess
import tempfile

from cupboard import *
from PIL import Image, ImageDraw

art = Art(__file__)

SIDES = ('1', '2', '3', '4', 'given')
WORDS = {'1': 'the first player', '2': 'the second player', '3': 'the third player', '4': 'the fourth player', 'given': 'nobody: it is there from the start'}
SIGNS = {
    '1': ('a star', star(5, 0.31, 0.52)),
    '2': ('a moon', svg('M 5 -9.5 A 10.500 10.500 0 1 0 9.500 5.500 A 9.200 9.200 0 0 1 5 -9.500 Z', 0.52)),
    '3': ('a heart', svg('M 0 9 C -13 0 -10 -10 -4.500 -9.500 C -2 -9.300 -.6 -7.500 0 -5.800 C .6 -7.500 2 -9.300 4.500 -9.500 C 10 -10 13 0 0 9 Z', 0.5)),
    '4': ('a leaf', svg('M -9 9 C -11 -4 -3 -10 10 -10 C 10 3 4 11 -9 9 Z', 0.5)),
}
# How long a line's picture is, and how wide: from the middle of one dot to the next, and a little more.
LONG, WIDE = 1.24, 0.3
NAIL = 0.3

# ---------- a coloured pencil ----------

DOT = 210  # points to a cell


def cloud(shape, sizes, luck):
    """Soft noise between 0 and 1: `sizes` are how many points across its clouds are."""
    total = np.zeros(shape)
    for size in sizes:
        small = luck.random((int(shape[0] / size) + 3, int(shape[1] / size) + 3)).astype('f')
        big = Image.fromarray(small).resize((int(small.shape[1] * size), int(small.shape[0] * size)), Image.BICUBIC)
        total += np.asarray(big)[: shape[0], : shape[1]]
    order = total.ravel().argsort().argsort().reshape(shape)
    return order / order.max()


class Pencil:
    """Strokes on a piece of paper `w` × `h` cells, its middle at 0, y up."""

    def __init__(self, w, h, seed):
        self.luck = chance('pencil', seed)
        self.shape = (round(h * DOT), round(w * DOT))
        self.w, self.h = w, h
        self.tooth = cloud(self.shape, (1.7, 2.6, 5), self.luck)
        self.bare = np.ones(self.shape)
        y, x = np.mgrid[: self.shape[0], : self.shape[1]]
        self.x, self.y = (x + 0.5) / DOT - w / 2, h / 2 - (y + 0.5) / DOT

    def stroke(self, points, width, press, shaky=0.008):
        """One stroke through the points. It presses less at both ends."""
        points = np.array(points, float)
        steps = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))])
        t = np.linspace(0, steps[-1], max(8, int(steps[-1] * 26)))
        along = np.column_stack([np.interp(t, steps, points[:, k]) for k in (0, 1)])
        for k in (0, 1):
            along[:, k] += shaky * np.sin(t * self.luck.uniform(3, 9) + self.luck.uniform(0, 6)) + shaky * 0.4 * np.sin(t * self.luck.uniform(14, 28))
        force = press * (0.9 + 0.1 * np.sin(t * self.luck.uniform(2, 7) + self.luck.uniform(0, 6))) * np.clip(np.minimum(t, t[-1] - t) / 0.05 + 0.55, 0, 1)
        field = np.zeros(self.shape)
        for a, b, fa, fb in zip(along, along[1:], force, force[1:]):
            d = b - a
            room = width + 0.02
            l, r = sorted((a[0], b[0]))
            low, high = sorted((a[1], b[1]))
            cols = slice(max(0, int((l - room + self.w / 2) * DOT)), max(0, int((r + room + self.w / 2) * DOT) + 1))
            rows = slice(max(0, int((self.h / 2 - high - room) * DOT)), max(0, int((self.h / 2 - low + room) * DOT) + 1))
            x, y = self.x[rows, cols], self.y[rows, cols]
            if not x.size:
                continue
            s = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1]) / max(d @ d, 1e-9), 0, 1)
            far = np.hypot(x - a[0] - s * d[0], y - a[1] - s * d[1]) / (width / 2)
            field[rows, cols] = np.maximum(field[rows, cols], (fa + (fb - fa) * s) * np.clip(1.25 - far**2.4 * 1.25, 0, 1))
        self.lay(field)

    def lay(self, force):
        self.bare *= 1 - np.clip((force - self.tooth * 0.86) * 2.3, 0, 1) * 0.88

    def picture(self, colour):
        """The colour laid down so far, on nothing. Thick wax is a little deeper."""
        rgb = np.array([int(colour[k : k + 2], 16) for k in (1, 3, 5)]) / 255
        much = 1 - self.bare
        whole = np.zeros((*self.shape, 4))
        whole[..., :3] = rgb * (1 - 0.13 * much[..., None])
        whole[..., 3] = much
        return whole


def over(top, under):
    """One drawing on another."""
    a, b = top[..., 3:], under[..., 3:]
    alpha = a + b * (1 - a)
    return np.concatenate([(top[..., :3] * a + under[..., :3] * b * (1 - a)) / np.maximum(alpha, 1e-6), alpha], 2)


def pencil_line(colour, seed):
    pencil = Pencil(LONG, WIDE, seed)
    slip = lambda: pencil.luck.uniform(-0.011, 0.011)
    for press in (1.0, 0.92, 0.8):
        pencil.stroke([(-0.52 + slip(), slip()), (0, slip()), (0.52 + slip(), slip())], 0.075, press)
    return pencil.picture(colour)


def pencil_box(colour, sign, angle, seed):
    """Shaded to and fro, but for the sign, which is drawn round."""
    pencil = Pencil(1, 1, seed)
    a = math.radians(angle)
    way, side = np.array([math.cos(a), math.sin(a)]), np.array([-math.sin(a), math.cos(a)])
    half = 0.4

    def reach(at):
        """Where a line across the box meets its sides."""
        ends = []
        for k in (0, 1):
            if abs(way[k]) > 1e-6:
                ends.append(sorted(((-half - at[k]) / way[k], (half - at[k]) / way[k])))
        return max(e[0] for e in ends), min(e[1] for e in ends)

    zigzag = []
    for n, off in enumerate(np.arange(-0.62, 0.62, 0.046)):
        at = side * (off + pencil.luck.uniform(-0.007, 0.007))
        near, far = reach(at)
        if far - near < 0.03:
            continue
        ends = [at + way * (near + pencil.luck.uniform(-0.02, 0.025)), at + way * (far + pencil.luck.uniform(-0.025, 0.02))]
        zigzag += ends if n % 2 else ends[::-1]
    pencil.stroke(zigzag, 0.05, 0.98, shaky=0.004)
    loop = sign.loops[0]
    pencil.lay(cloud(pencil.shape, (60, 90), pencil.luck) * 0.42 * ((np.abs(pencil.x) < 0.39) & (np.abs(pencil.y) < 0.39)))
    inside = from_outline(pencil.x, pencil.y, loop)
    pencil.bare = 1 - (1 - pencil.bare) * np.clip(inside / 0.012 + 0.5, 0, 1)
    shaded = pencil.picture(colour)
    edge = Pencil(1, 1, seed + '-edge')
    for press in (1.0, 0.85):
        edge.stroke(np.concatenate([loop, loop[:3]]), 0.042, press, shaky=0.004)
    return over(edge.picture(shade(colour, -0.35)), shaded)


def scrap(drawing):
    """A drawn box on a piece of paper of its own, small."""
    page = Image.new('RGBA', (DOT * 2, DOT * 2))
    ImageDraw.Draw(page).rounded_rectangle((4, 4, DOT * 2 - 5, DOT * 2 - 5), DOT * 0.16, '#fbf8ef')
    page.alpha_composite(Image.open(drawing).convert('RGBA').resize(page.size, Image.LANCZOS))
    return page.resize((round(DOT * 0.6),) * 2, Image.LANCZOS)


def pencil_dot(colour, seed):
    pencil = Pencil(NAIL, NAIL, seed)
    for press in (1.0, 1.0, 0.9):
        pencil.stroke([(0.025 * math.cos(t), 0.025 * math.sin(t)) for t in np.linspace(0, 9, 30)], 0.085, press, shaky=0.005)
    return pencil.picture(colour)


def scratch(file):
    """The sound of a stroke: the tooth of the paper going by under the tip, faster in the middle than at both ends."""
    rate, long = 44100, 0.25
    luck = chance('scratch')
    t = np.arange(int(rate * long)) / rate
    pace = np.sin(np.pi * np.clip(t / long, 0, 1)) ** 0.6
    hiss = np.fft.rfft(luck.normal(size=t.size))
    pitch = np.fft.rfftfreq(t.size, 1 / rate)
    hiss *= np.exp(-(np.log(np.maximum(pitch, 1) / 2600) ** 2) / (2 * 0.55**2)) + 0.3 * np.exp(-(np.log(np.maximum(pitch, 1) / 520) ** 2) / (2 * 0.4**2))
    wave = np.fft.irfft(hiss, t.size)
    # How the tip catches: some 260 bumps a second, no two alike.
    bumps = np.interp(np.cumsum(pace) / rate * 260, np.arange(400), luck.uniform(0.25, 1, 400))
    wave *= bumps * pace * (0.75 + 0.25 * np.sin(2 * np.pi * 9 * t + 1))
    # The tip comes down first.
    knock = 0.3 * np.sin(2 * np.pi * 210 * t) * np.exp(-t / 0.012)
    wave = wave / np.abs(wave).max() * 0.5 + knock
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(rate), '-ac', '1', '-i', '-', '-b:a', '64k', file], input=wave.astype('<f4').tobytes(), check=True)


# ---------- string and nails ----------


def cord(material, long, r=0.052, turns=5.5, seed=0):
    """Three strands twisted together, along x."""
    points, faces = [], []
    along, around = int(long * 150), 14
    for strand in range(3):
        base = len(points)
        for i in range(along + 1):
            x = long * (i / along - 0.5)
            a = 2 * math.pi * (turns * x + strand / 3)
            y, z = 0.5 * r * math.cos(a), 0.5 * r * math.sin(a)
            for k in range(around):
                b = 2 * math.pi * k / around
                points.append((x, y + 0.56 * r * math.cos(b), z + r + 0.56 * r * math.sin(b)))
        for i in range(along):
            for k in range(around):
                n = (k + 1) % around
                faces.append([base + i * around + k, base + i * around + n, base + (i + 1) * around + n, base + (i + 1) * around + k])
    return solid(points, faces, material, seed, smooth=80, name='cord')


def nail(material, seed=0):
    """A tack with a round head."""
    a = np.linspace(0, math.pi / 2, 18)
    return lathe([(0.02, 0), (0.02, 0.06), *[(0.094 * math.cos(t), 0.06 + 0.055 * math.sin(t)) for t in a]], material, seed)


def chip(colour, sign, seed):
    """A square of painted wood, its sign let in."""
    return inlay(tile(0.7, 0.7, 0.09, stained(colour, coat=0.5), corner=0.1, edge=0.028, seed=seed), sign, ivory('#fbf4e2'), joint=0.006, seed=seed)


# ---------- the skins ----------

PAPER = {'1': '#cf3b34', '2': '#2467b5', '3': '#e08a12', '4': '#37893f', 'given': '#4b4a50'}
STRING = {'1': '#d24a36', '2': '#4a9fd4', '3': '#e3a01f', '4': '#57a052', 'given': '#d8cbb0'}
COLOURS = lambda four: {f'seat{side}': four[side] for side in '1234'}

for s in art.skins(
    paper=dict(
        name='Pencils', show=['sign-1', 'sign-2'], sounds={'place': {'file': 'place.mp3', 'about': 'One stroke of a pencil on paper'}}, marks=PAPER, ground=lambda: plank(9, 9, stained('#36525e', coat=0.1), 0.1, edge=0, corner=0, seed=14),
        colors={'table': '#33505d', 'ink': '#f6f1e4', 'mark': '#ffd36b', 'last': '#f2c94c', 'good': '#a5e08c', 'bad': '#ff9d8c', **COLOURS(PAPER)},
    ),
    string=dict(
        name='String and Nails', show=['sign-1', 'sign-2'], marks=STRING, ground=lambda: plank(9, 9, maple(coat=0.1), 0.1, edge=0, corner=0, strips=6, seed=4),
        colors={'table': '#d8bd92', 'ink': '#2c2119', 'mark': '#8a4b12', 'last': '#ffe9b0', 'good': '#2f6b2a', 'bad': '#a32c17', **COLOURS(STRING)},
    ),
):
    drawn = s.id == 'paper'

    def put(name, about, draw, size):
        s.file(name, about, [round(side * DOT) for side in size])
        if s.wants(name):
            save(draw(), s.folder / f'{name}.webp', 84)

    for side in SIDES:
        colour = s.marks[side]
        for way, turn, size in (('across', 0, (LONG, WIDE)), ('down', 90, (WIDE, LONG))):
            about = f'A line {way}, drawn by {WORDS[side]}. It goes from the middle of one dot to the middle of the next, {(LONG - 1) / 2:.2f} of a cell from each end'
            if drawn:
                put(f'{way}-{side}', about, lambda: np.rot90(pencil_line(colour, way + side), turn // 90), size)
            else:
                s.sprite(f'{way}-{side}', lambda: place(cord(felt(colour), 1.03, seed=side), turn=turn), about, size=size, px=DOT)
        if side in SIGNS:
            word, sign = SIGNS[side]
            about = f'A box closed by {WORDS[side]}: {word}'
            beside = f'The same sign beside the name of {WORDS[side]}'
            if drawn:
                put(f'box-{side}', about, lambda: pencil_box(colour, sign, (38, -42, 12, 78)[int(side) - 1], 'box' + side), (1, 1))
                put(f'sign-{side}', beside + ', on a scrap of paper', lambda: scrap(s.folder / f'box-{side}.webp'), (0.6, 0.6))
            else:
                s.sprite(f'box-{side}', lambda: chip(colour, sign, side), about, px=DOT)
                s.file(f'sign-{side}', beside, (DOT, DOT), f'box-{side}.webp')
    if drawn:
        if s.wants('place'):
            scratch(s.folder / 'place.mp3')
        put('dot', 'A dot', lambda: pencil_dot('#2b2b30', 'dot'), (NAIL, NAIL))
    else:
        s.sprite('dot', lambda: nail(brass()), 'A dot: the head of a nail', size=NAIL, px=DOT)
    s.picture('board', lambda: sheet(8, 8, paper('#fffdf4'), corner=0.03, h=0.02) if drawn else plank(8, 8, walnut(), 0.35, edge=0.08, corner=0.16, seed=3),
              'What the dots are on, whatever their number, edge to edge', size=(8, 8), px=1050, quality=90 if drawn else 84)
    s.picture('table', s.ground, 'Behind everything', size=(8, 8), px=900, samples=16, quality=88)


# ---------- the cover ----------


def played():
    """The paper of the first skin with a game half played on it, as a picture. `lines`
    are by who drew them, row by row; `boxes` by who has them."""
    many, scale = 5, 200
    across = ['112..', '2121.', '1212.', '.122.', '2.1..', '.12.1']
    down = ['121.2.', '.1212.', '..2121', '2..1.2', '.2....']
    folder = Path(__file__).resolve().parent / 'art/paper'
    whole = Image.new('RGBA', ((many + 1) * scale,) * 2, '#fffdf4ff')
    # The tooth of the paper.
    grain = cloud((whole.height, whole.width), (2, 3, 5), chance('sheet'))
    whole = Image.fromarray((np.asarray(whole).astype('f') * (0.965 + 0.035 * grain[..., None])).clip(0, 255).astype('uint8'))
    whole.putalpha(255)

    def stick(name, x, y, w, h):
        part = Image.open(folder / f'{name}.webp').convert('RGBA').resize((round(w * scale), round(h * scale)), Image.LANCZOS)
        whole.alpha_composite(part, (round((x + 0.5 - w / 2) * scale), round((y + 0.5 - h / 2) * scale)))

    side = lambda grid, row, col: grid[row][col]
    for y in range(many):
        for x in range(many):
            round_ = [side(across, y, x), side(across, y + 1, x), side(down, y, x), side(down, y, x + 1)]
            if '.' not in round_:
                stick(f'box-{1 + (x + y // 2) % 2}', x + 0.5, y + 0.5, 1, 1)
    for y, row in enumerate(across):
        for x, who in enumerate(row):
            if who != '.':
                stick(f'across-{who}', x + 0.5, y, LONG, WIDE)
    for y, row in enumerate(down):
        for x, who in enumerate(row):
            if who != '.':
                stick(f'down-{who}', x, y + 0.5, WIDE, LONG)
    for y in range(many + 1):
        for x in range(many + 1):
            stick('dot', x, y, NAIL, NAIL)
    file = Path(tempfile.mkdtemp()) / 'played.png'
    whole.convert('RGB').save(file)
    return file


def colour_pencil(colour, long=5.2, r=0.17):
    """Six sides, sharpened: where the cone meets a flat, the paint ends in a curve."""
    around, along = 144, 260
    tip = 0.95
    z = np.concatenate([np.linspace(0, long - tip - 0.15, 12), np.linspace(long - tip - 0.15, long, along)[1:]])
    a = np.linspace(0, 2 * math.pi, around, endpoint=False)
    flat = r * math.cos(math.pi / 6) / np.cos((a + math.pi / 6) % (math.pi / 3) - math.pi / 6)
    # The corners are not sharp.
    flat = np.minimum(flat, r * 0.965)
    cone = np.maximum((long - z) / tip * r * 0.93, 0.012)
    points = [(min(f, c) * math.cos(t), min(f, c) * math.sin(t), h) for h, c in zip(z, cone) for f, t in zip(flat, a)]
    faces, slots = [], []
    for i in range(len(z) - 1):
        for k in range(around):
            n = (k + 1) % around
            faces.append([i * around + k, i * around + n, (i + 1) * around + n, (i + 1) * around + k])
            slots.append(0 if cone[i] >= flat[k] else 2 if z[i] > long - 0.34 else 1)
    faces += [list(range(around))[::-1], list(range((len(z) - 1) * around, len(z) * around))]
    thing = solid(points, faces, lacquer(colour), smooth=24, name='pencil')
    for material in (maple(coat=0), wax(shade(colour, -0.05))):
        thing.data.materials.append(material)
    thing.data.polygons.foreach_set('material_index', np.array([*slots, 1, 2], 'i'))
    return thing


def scene():
    page = sheet(6, 6, paper('#fffdf4'), corner=0.02, h=0.015, face=picture(played(), coat=0))
    red, blue = colour_pencil(PAPER['1']), colour_pencil(PAPER['2'])
    return [page, lay(red, 4.62, -4.72, 0.0, turn=52, tilt=91.6), lay(blue, 5.0, 0.4, 0, turn=22)]


art.cover(scene, look=(0.35, 0.1, 0), distance=16, height=54, turn=-16, lens=80, fstop=9, table=stained('#3d6170'))
art.icon(scene, look=(-0.35, 1.0, 0), distance=5.6, height=66, turn=-10, fstop=14, table=stained('#3d6170'))
