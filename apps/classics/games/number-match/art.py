"""Draws the pictures of Number Match, and makes its two sounds:
blender/run games/number-match/art.py [paper/* cover …] [--draft]

Every digit fills one square of the sheet. `digit-7` is still there and
`struck-7` is struck out. `sheet` is nine squares by nine of the bare sheet and
meets itself above and below, since the view lays it again and again. `frame`
is cut in nine pieces, 34 points from each side, and drawn out round the sheet."""
import os
import subprocess
import tempfile

import numpy as np
from PIL import Image, ImageDraw

from cupboard import *
from workshop import studio

art = Art(__file__, quality=84)
PX = 128
SQUARE = 108
TILE = 9
SLICE = 34

# ---------- a hand that writes numbers ----------

# Points along each stroke, in a box one high, from its top left.
HAND = {
    1: [[(0.3, 0.3), (0.44, 0.19), (0.58, 0.03)], [(0.58, 0.03), (0.55, 0.45), (0.54, 0.97)]],
    2: [[(0.16, 0.24), (0.3, 0.06), (0.56, 0.03), (0.78, 0.18), (0.74, 0.42), (0.48, 0.68), (0.14, 0.95)], [(0.14, 0.95), (0.5, 0.92), (0.88, 0.94)]],
    3: [[(0.17, 0.14), (0.42, 0.02), (0.72, 0.1), (0.73, 0.33), (0.4, 0.46)], [(0.4, 0.46), (0.76, 0.52), (0.84, 0.76), (0.62, 0.95), (0.33, 0.97), (0.11, 0.83)]],
    4: [[(0.42, 0.03), (0.27, 0.35), (0.12, 0.64)], [(0.12, 0.64), (0.5, 0.64), (0.92, 0.61)], [(0.72, 0.3), (0.69, 0.65), (0.67, 0.98)]],
    5: [[(0.8, 0.04), (0.55, 0.05), (0.28, 0.05)], [(0.28, 0.05), (0.24, 0.25), (0.21, 0.44)], [(0.21, 0.44), (0.5, 0.35), (0.79, 0.48), (0.82, 0.74), (0.6, 0.95), (0.33, 0.97), (0.11, 0.85)]],
    6: [[(0.72, 0.03), (0.42, 0.2), (0.2, 0.52), (0.19, 0.8), (0.4, 0.97), (0.67, 0.93), (0.82, 0.73), (0.7, 0.53), (0.45, 0.5), (0.21, 0.66)]],
    7: [[(0.12, 0.06), (0.48, 0.07), (0.86, 0.05)], [(0.86, 0.05), (0.62, 0.42), (0.42, 0.97)]],
    8: [[(0.75, 0.17), (0.52, 0.02), (0.26, 0.13), (0.29, 0.34), (0.53, 0.48), (0.8, 0.67), (0.77, 0.89), (0.5, 0.98), (0.22, 0.89), (0.22, 0.67), (0.5, 0.48), (0.73, 0.34), (0.75, 0.17)]],
    9: [[(0.8, 0.25), (0.63, 0.04), (0.37, 0.05), (0.19, 0.25), (0.28, 0.47), (0.53, 0.52), (0.74, 0.4), (0.8, 0.25)], [(0.8, 0.25), (0.78, 0.6), (0.7, 0.98)]],
}


def curve(points, n=22):
    """A smooth line through the points of a stroke. One that ends where it began goes round."""
    ends = (points[-2], points[1]) if points[0] == points[-1] else (points[0], points[-1])
    p = np.array([ends[0], *points, ends[1]], float)
    t = np.linspace(0, 1, n, endpoint=False)[:, None]
    runs = [0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3) for a, b, c, d in zip(p, p[1:], p[2:], p[3:])]
    return np.concatenate([*runs, p[-1:]])


def noise(px, size, seed):
    """A field from 0 to 1 whose blots are about `size` points across, and which goes on at its other side."""
    n = [max(3, round(side / size)) for side in px]
    small = np.pad(chance('noise', seed).random((n[1], n[0])).astype('f'), 2, mode='wrap')
    box = (2, 2, 2 + n[0], 2 + n[1])
    return np.asarray(Image.fromarray(small).resize(px, Image.BICUBIC, box=box))


def stroke(points, width, px=PX, seed=0):
    """How far inside a line each point is, in points; less than 0 outside. `points` go from 0 to 1 over the picture."""
    y, x = np.mgrid[0:px, 0:px] + 0.5
    points = np.asarray(points) * px
    s = np.linspace(0, 1, len(points))
    # The hand presses more in the middle, and never quite evenly.
    press = width * px / 2 * (0.84 + 0.2 * np.sin(np.pi * s) + 0.06 * np.sin(8 * s + chance('hand', seed).uniform(0, 6)))
    far = np.full((px, px), -99.0)
    for a, b, w in zip(points, points[1:], press):
        d = b - a
        t = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1]) / max(d @ d, 1e-9), 0, 1)
        far = np.maximum(far, w - np.hypot(x - a[0] - t * d[0], y - a[1] - t * d[1]))
    return far


def written(digit, width=0.09, high=0.67, px=PX, seed=0):
    size = np.array([high * 0.72, high])
    lines = [(curve(one) - 0.5) * size for one in HAND[digit]]
    return np.max([stroke(line_ + 0.5, width, px, f'{seed}/{digit}/{k}') for k, line_ in enumerate(lines)], 0)


def slash(digit, width=0.072, px=PX):
    """One stroke through the square, a little different for each digit."""
    luck = chance('slash', digit)
    left, right, bow = luck.uniform(0.74, 0.82), luck.uniform(0.18, 0.27), luck.uniform(-0.035, 0.035)
    return stroke(curve([(0.12, left), (0.5 + bow, (left + right) / 2 + bow), (0.88, right)]), width, px, f'slash/{digit}')


def pencil(far, colour, seed, hard=0.0):
    """Pencil sits on the high points of the paper and misses the low ones, most of all at the edge of a line."""
    px = far.shape[::-1]
    tooth = noise(px, 2.1, f'{seed}/fine') * 0.6 + noise(px, 4.5, f'{seed}/wide') * 0.4
    cover = np.clip(far / 2.4 + 0.6, 0, 1)
    return tint(colour, np.clip(cover * (1.22 + hard) - np.clip(tooth - 0.4, 0, 1) * 1.9 * (1.45 - cover * 0.75), 0, 1))


def rgb(colour):
    return np.array([int(colour[k : k + 2], 16) / 255 for k in (1, 3, 5)])


def tint(colour, alpha):
    """One colour on nothing."""
    return np.concatenate([np.broadcast_to(rgb(colour), (*alpha.shape, 3)), np.clip(alpha, 0, 1)[..., None]], 2)


def over(top, under):
    """One picture on another, both with what can be seen through."""
    a, b = top[..., 3:], under[..., 3:]
    whole = a + b * (1 - a)
    return np.concatenate([(top[..., :3] * a + under[..., :3] * b * (1 - a)) / np.maximum(whole, 1e-6), whole], 2)


def faint(picture, much):
    return np.concatenate([picture[..., :3], picture[..., 3:] * much], 2)


def ringed(colour, width=0.06, px=160):
    """A circle drawn round a digit in one go, its ends past each other."""
    a = np.linspace(-0.35, 2 * np.pi + 0.35, 70) - 2.1
    r = 0.405 + 0.018 * np.linspace(-1, 1, 70)
    points = np.stack([0.5 + 1.03 * r * np.cos(a), 0.5 + 0.98 * r * np.sin(a)], 1)
    return pencil(stroke(points, width, px, 'ring'), colour, 'ring', 0.25)


# ---------- the two pads of paper ----------


def pad_paper(colour, rough, cells=(TILE, TILE), px=SQUARE):
    """Paper that goes on at its other side."""
    size = (cells[0] * px, cells[1] * px)
    fibre = noise(size, 2.4, 'fibre') * 0.55 + noise(size, 7, 'fibre/wide') * 0.25 + noise(size, 90, 'cloud') * 0.2
    return np.clip(rgb(colour) * (1 + (fibre - 0.5)[..., None] * rough), 0, 1)


def squared(cells=(TILE, TILE), px=SQUARE):
    """Squared paper, as in a school book: the lines are printed, a little unevenly."""
    picture = pad_paper('#fbf7ea', 0.075, cells, px)
    high, wide = picture.shape[:2]
    near = lambda n: np.abs((np.arange(n) + 0.5 + px / 2) % px - px / 2)
    line_ = np.maximum(np.clip(1.35 * px / 108 - near(wide)[None, :] + 0.5, 0, 1), np.clip(1.35 * px / 108 - near(high)[:, None] + 0.5, 0, 1))
    line_ = line_ * (0.52 + 0.16 * noise((wide, high), 13, 'print'))
    return picture + (rgb('#7fa9cf') - picture) * line_[..., None]


def dotted():
    """Black paper with a dot at every corner."""
    picture = pad_paper('#272a33', 0.2)
    near = np.abs((np.arange(TILE * SQUARE) + 0.5 + SQUARE / 2) % SQUARE - SQUARE / 2)
    dot = np.clip(3.4 - np.hypot(near[None, :], near[:, None]) + 0.5, 0, 1) * 0.62
    return picture + (rgb('#8d94a8') - picture) * dot[..., None]


def pad_frame(colour, edge, under, px=200):
    """The margin round the squares, and the sheets that lie under this one."""
    y, x = np.mgrid[0:px, 0:px] + 0.5
    box = lambda l, t, r, b, round_: np.clip(0.5 - (np.hypot(np.maximum(np.abs(x - (l + r) / 2) - (r - l) / 2 + round_, 0), np.maximum(np.abs(y - (t + b) / 2) - (b - t) / 2 + round_, 0)) - round_), 0, 1)
    picture = np.zeros((px, px, 4))
    for k in (3, 2, 1, 0):
        low = k * 4.5
        shape = box(1, 1, px - 14 + low, px - 14 + low, 14)
        colour_ = shade(colour, -0.05 * k) if k else colour
        rim = box(1, 1, px - 14 + low, px - 14 + low, 14) - box(2.6, 2.6, px - 15.6 + low, px - 15.6 + low, 13)
        sheet_ = np.concatenate([rgb(colour_) + (rgb(under if k else edge) - rgb(colour_)) * (np.clip(rim, 0, 1) * 0.7)[..., None], shape[..., None]], 2)
        picture = over(sheet_, picture)
    return picture


# ---------- the tray of blocks ----------


def maple_block(digit):
    return engrave(tile(0.9, 0.9, 0.24, maple(), 0.13, 0.055, seed=digit), letter(digit, 0.54, 'sans').bolder(0.012), 0.028, enamel('#223a5e'))


def pocket(digit, px=PX):
    """What is left where a block was taken out: its number, burnt into the floor of the tray."""
    sign = letter(digit, 0.46, 'sans')
    big = Image.new('L', (px * 4, px * 4))
    whole = np.zeros((px * 4, px * 4), bool)
    for loop in sign.loops:
        one = big.copy()
        ImageDraw.Draw(one).polygon([((x + 0.5) * px * 4, (0.5 - y) * px * 4) for x, y in loop], fill=255)
        whole ^= np.asarray(one) > 0
    cover = np.asarray(Image.fromarray(whole.astype('uint8') * 255).resize((px, px), Image.BOX)) / 255
    lit = np.roll(cover, (1, 1), (0, 1)) * (1 - cover)
    return over(tint('#1c0f08', cover * 0.5), tint('#e9b98a', lit * 0.45))


def tray_floor():
    """Rows of pockets. Each has a floor of its own, so that no grain is cut where the picture meets itself."""
    n = TILE + 2
    floors = [place(plank(n, 0.998, walnut(), 0.2, 0, 0, seed=f'floor{k % TILE}'), 0, k - n / 2 + 0.5, 0) for k in range(n)]
    bars = [place(rounded_box(n, 0.085, 0.1, 0.03, cherry(), seed=f'bar{k % TILE}'), 0, k - n / 2, 0.03) for k in range(n + 1)]
    bars += [place(rounded_box(0.085, n, 0.1, 0.03, cherry(), seed=f'post{k}', grain='y'), k - n / 2, 0, 0.028) for k in range(n + 1)]
    return floors + bars


def calm(picture, keep):
    """The same stuff with less to see in it, so that what lies on it is read."""
    middle = picture[..., :3].mean((0, 1))
    return middle + (picture[..., :3] - middle) * keep


# ---------- sounds ----------

RATE = 44100


def scratch(length, seed, bright=1.0):
    """A pencil drawn over paper: hiss that comes and goes with the tooth of the sheet."""
    luck = chance('scratch', seed)
    n = int(RATE * length)
    t = np.arange(n) / RATE
    wave = np.fft.rfft(luck.normal(size=n))
    f = np.fft.rfftfreq(n, 1 / RATE)
    wave *= np.exp(-((np.log(np.maximum(f, 1) / (2900 * bright)) / 0.62) ** 2)) + 0.5 * np.exp(-((np.log(np.maximum(f, 1) / 480) / 0.4) ** 2))
    hiss = np.fft.irfft(wave, n)
    tooth = np.interp(t, np.arange(0, length + 0.01, 0.0035), 0.55 + 0.45 * luck.random(len(np.arange(0, length + 0.01, 0.0035))))
    push = np.sin(np.pi * np.clip(t / length, 0, 1) ** 0.7) ** 1.3
    return hiss / np.abs(hiss).max() * tooth * push


def knock(seed):
    """A small block set down in a wooden tray."""
    luck = chance('knock', seed)
    t = np.arange(int(RATE * 0.12)) / RATE
    tones = [(980, 0.013, 1.0), (1730, 0.009, 0.7), (2650, 0.006, 0.5), (310, 0.02, 0.55)]
    return sum(a * np.sin(2 * np.pi * f * luck.uniform(0.94, 1.06) * t) * np.exp(-t / fade) for f, fade, a in tones) * np.clip(t / 0.0006, 0, 1)


def laid(length, hits):
    """Sounds one after another: (when, how loud, what)."""
    whole = np.zeros(int(RATE * length))
    for when, loud, wave in hits:
        at_ = int(when * RATE)
        wave = wave[: len(whole) - at_]
        whole[at_ : at_ + len(wave)] += wave * loud
    return whole


def write_sound(path, wave, loud):
    wave = (wave / np.abs(wave).max() * loud * 32767).astype('<i2')
    path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-b:a', '64k', '-map_metadata', '-1', str(path)], input=wave.tobytes(), check=True)


def strike_sound():
    return laid(0.3, [(0.0, 1.0, scratch(0.21, 'strike'))])


def writing_sound():
    luck = chance('writing')
    hits, when = [], 0.0
    while when < 0.85:
        long = luck.uniform(0.05, 0.11)
        hits.append((when, luck.uniform(0.5, 1), scratch(long, when, luck.uniform(0.85, 1.15))))
        when += long + luck.uniform(0.01, 0.045)
    return laid(1.05, hits)


def blocks_sound():
    luck = chance('blocks')
    return laid(1.0, [(k * 0.085 + luck.uniform(0, 0.03), luck.uniform(0.5, 1) * 0.93**k, knock(k)) for k in range(10)])


# ---------- the skins ----------

DIGIT, STRUCK = 'The digit {}, still to be struck out: one square of the sheet', 'The digit {}, struck out: still to be read, but faint'
SHEET = 'The bare sheet, nine squares by nine. It is laid again below itself, so its upper and lower edges have to meet'
FRAME = 'The edge of the sheet, cut in nine: the corners are 34 points wide, and the sides between them are drawn out'
RING = 'Goes round the digit you chose, a little larger than its square'
TABLE = 'What lies behind everything, from above. It is cut to the shape of the screen, so keep it even'


def pencil_skin(lead, line_, ring_, **more):
    return dict(
        digit=lambda n: pencil(written(n), lead, f'digit{n}', 0.2),
        struck=lambda n: over(pencil(slash(n), line_, f'slash{n}', 0.15), faint(pencil(written(n), lead, f'digit{n}'), 0.36)),
        ring=lambda: ringed(ring_), **more)


for s in art.skins(
    paper=dict(
        name='Squared paper', show=['digit-7', 'struck-3'], desk=lambda: oak(0.1),
        **pencil_skin('#33363d', '#d23a2a', '#1f6fb8', sheet=squared, frame=lambda: pad_frame('#fbf7ea', '#cfc6ae', '#a99f86')),
        sounds={'capture': {'file': 'strike.mp3', 'about': 'A pencil drawn across paper once: two digits are struck out'}, 'deal': {'file': 'writing.mp3', 'about': 'A pencil writing fast: the digits left are written again'}},
        colors={'table': '#d3b389', 'ink': '#33261a', 'mark': '#1f6fb8', 'last': '#d23a2a', 'good': '#1f6b3c', 'bad': '#b3271a', 'sheet': '#faf6e9', 'strike': '#d23a2a', 'chosen': '#1f6fb8', 'fold': '#5c4a2a47', 'fold-light': '#ffffffb0', 'act': '#2c3f56', 'act-ink': '#fdf9ee'},
    ),
    blocks=dict(
        name='Wooden blocks', show=['digit-7', 'digit-3'], from_=['sounds'], desk=lambda: linen('#2f5f5b'),
        sheet=tray_floor, digit=maple_block, struck=pocket,
        frame=lambda: frame(2 - 2 * SLICE / 100, 2 - 2 * SLICE / 100, SLICE / 100, cherry(), high=0.12, round=0.06, seed=3),
        ring=lambda: frame(0.84, 0.84, 0.075, enamel('#3fd0dc'), high=0.06, round=0.035),
        sounds={'deal': {'file': 'blocks.mp3', 'about': 'Small blocks set down in a wooden tray, one after another: the digits left are laid again'}},
        colors={'table': '#2f5b57', 'ink': '#f8f1e2', 'mark': '#ffa45c', 'last': '#ffa45c', 'good': '#a5dfa3', 'bad': '#ffa08e', 'sheet': '#5d3a26', 'strike': '#c98a55', 'chosen': '#3fd0dc', 'fold': '#1a0d0694', 'fold-light': '#d69a6a80', 'act': '#f1d6a5', 'act-ink': '#33241a'},
    ),
    night=dict(
        name='Black paper', show=['digit-7', 'struck-3'], desk=lambda: slate('#15171d'),
        **pencil_skin('#f1f0ea', '#ff7a66', '#ffd35c', sheet=dotted, frame=lambda: pad_frame('#272a33', '#6d7488', '#6d7488')),
        colors={'table': '#14161c', 'ink': '#eceae2', 'mark': '#ffd35c', 'last': '#ff7a66', 'good': '#93d79a', 'bad': '#ff8f7d', 'sheet': '#262932', 'strike': '#ff7a66', 'chosen': '#ffd35c', 'fold': '#00000080', 'fold-light': '#6a708440', 'act': '#ffd35c', 'act-ink': '#1d1a10'},
    ),
):
    blocks = s.id == 'blocks'
    if s.wants('table'):
        wide = 26 if blocks else 16
        shot = studio.shoot(plank(wide + 1, wide + 1, s.desk(), 1, edge=0, corner=0, grain='y'), (wide, wide), (1000, 1000), shadow=0, samples=32)
        # The black sheet has to stand out from the stone it lies on.
        save(calm(shot, {'paper': 0.5, 'blocks': 0.35, 'night': 0.6}[s.id]) * (0.52 if s.id == 'night' else 1), s.folder / 'table.webp', 50)
    s.file('table', TABLE, (1000, 1000))
    if s.wants('sheet'):
        save(studio.shoot(s.sheet(), (TILE, TILE), (TILE * SQUARE, TILE * SQUARE), shadow=0, samples=40) if blocks else s.sheet(), s.folder / 'sheet.webp', 74)
    s.file('sheet', SHEET, (TILE * SQUARE, TILE * SQUARE))
    for name, about, size, cells in (('frame', FRAME, 200, 2), ('ring', RING, 160, 1.14)):
        if s.wants(name):
            made = s[name]()
            save(made if isinstance(made, np.ndarray) else studio.shoot(made, (cells, cells), (size, size), shadow=0 if name == 'frame' else 0.8), s.folder / f'{name}.webp', 88)
        s.file(name, about, (size, size))
    for n in range(1, 10):
        for name, about, make in ((f'digit-{n}', DIGIT, s.digit), (f'struck-{n}', STRUCK, s.struck)):
            if s.wants(name):
                made = make(n)
                save(made if isinstance(made, np.ndarray) else studio.shoot(made, (1, 1), (PX, PX), vary=f'{s.id}/{name}'), s.folder / f'{name}.webp', art.quality)
            s.file(name, about.format(n), (PX, PX))
for name, wave, loud in (('paper/strike', strike_sound, 0.5), ('paper/writing', writing_sound, 0.42), ('blocks/blocks', blocks_sound, 0.6)):
    if art.wants(name):
        write_sound(art.home / f'{name}.mp3', wave(), loud)


# ---------- the start screen ----------

# A sheet some way on: a letter is a struck digit, `a` a 1 and `i` a 9.
PAGE = ['1b3dee7hi', 'a1aba3d41', '5a6aga819', '1c4716a81', '9.......']


def page(rows, px, cols, circled=()):
    """The sheet as it lies on the desk, drawn at the size of the photograph."""
    picture = squared((cols, len(rows)), px)
    picture = np.concatenate([picture, np.ones((*picture.shape[:2], 1))], 2)
    lead, red = '#33363d', '#d23a2a'
    for row, marks in enumerate(rows):
        for col, mark in enumerate(marks):
            if mark == '.':
                continue
            struck = 'abcdefghi'.find(mark) + 1
            n, seed = struck or int(mark), f'page{row}/{col}'
            drawing = pencil(written(n, px=px, seed=seed), lead, seed, 0.2)
            if struck:
                drawing = over(pencil(slash(f'{row}/{col}', px=px), red, seed, 0.15), faint(drawing, 0.6))
            if (row, col) in circled:
                drawing = over(ringed('#1f6fb8', px=px), drawing)
            box = (slice(row * px, (row + 1) * px), slice(col * px, (col + 1) * px))
            picture[box] = over(drawing, picture[box])
    path = Path(tempfile.gettempdir()) / f'number-match-page-{os.getpid()}-{cols}.png'
    Image.fromarray((np.clip(picture[..., :3], 0, 1) * 255).astype('uint8')).save(path)
    return path


def pencil_of(colour, lead, long=9.0):
    """A pencil with six sides, standing on its end with the point up."""
    r = 0.36
    body = lathe([(r, 0), (r, long)], lacquer(colour), sides=6, smooth=20)
    cone = lathe([(r * 0.985, 0), (0.1, 1.15)], maple(0.1), sides=48)
    tip = lathe([(0.1, 0), (0.028, 0.32), (0.0, 0.35)], lead, sides=32)
    return join(body, place(cone, 0, 0, long), place(tip, 0, 0, long + 1.15))


def pad(rows, cols, px, **how):
    face = picture(page(rows, px, cols, **how), coat=0)
    under = [place(sheet(cols, len(rows), paper('#efe8d5'), 0.12, 0.02), *xy, 0.02 * k, turn=turn) for k, (xy, turn) in enumerate((((0.1, -0.08), -0.7), ((-0.05, -0.05), 0.5)))]
    return [*under, place(sheet(cols, len(rows), paper('#fbf7ea'), 0.12, 0.02, face=face), 0, 0, 0.045)]


def scene():
    red = lay(pencil_of('#c8382a', plastic('#d23a2a')), 4.48, -4.0, 0.065, turn=42)
    return [*pad(['28719364', *(row[:8] for row in PAGE)], 8, 230), red]


art.cover(scene, table=oak(0.1), look=(1.0, -0.1, 0), distance=14.2, height=47, turn=-13, fstop=4.5, samples=80)


def badge():
    return pad(['a7e', '3c7', 'b61'], 3, 420, circled=((1, 0), (0, 1)))


art.icon(badge, table=oak(0.1), look=(0, 0, 0), distance=6.6, height=80, turn=0, fstop=16)
