"""Draws the pictures of Sudoku: blender/run games/sudoku/art.py [paper/* cover …] [--draft]

A digit fills one cell: `given-1` is part of the puzzle, `own-1` is the
player's, and the two never look alike. `board` is the bare board with its
edge, 3 in a hundred of its width; the view lays `line` and `wall` across it, so
one picture does for every size of board."""
import numpy as np
from PIL import Image, ImageDraw

from cupboard import *
from workshop import studio

art = Art(__file__, quality=82)
PX = 144
EDGE = 0.03
# The board picture in cells, if it held nine to a side.
WIDE = 9 / (1 - 2 * EDGE)


# ---------- by hand: ink, pencil and chalk ----------

# The strokes of a hand that writes plainly, in a box one high, from its top left.
HAND = {
    1: [[(0.27, 0.27), (0.42, 0.17), (0.54, 0.03)], [(0.54, 0.03), (0.52, 0.5), (0.49, 0.97)]],
    2: [[(0.17, 0.26), (0.27, 0.08), (0.52, 0.03), (0.74, 0.18), (0.68, 0.43), (0.42, 0.7), (0.15, 0.94)], [(0.15, 0.94), (0.47, 0.91), (0.83, 0.95)]],
    3: [[(0.19, 0.13), (0.43, 0.03), (0.69, 0.12), (0.67, 0.34), (0.4, 0.46)], [(0.4, 0.46), (0.7, 0.51), (0.81, 0.73), (0.62, 0.94), (0.35, 0.97), (0.13, 0.84)]],
    4: [[(0.5, 0.03), (0.33, 0.33), (0.12, 0.65)], [(0.12, 0.65), (0.5, 0.63), (0.89, 0.62)], [(0.67, 0.36), (0.65, 0.66), (0.61, 0.98)]],
    5: [[(0.76, 0.05), (0.5, 0.06), (0.29, 0.06)], [(0.29, 0.06), (0.26, 0.24), (0.22, 0.45)], [(0.22, 0.45), (0.47, 0.36), (0.74, 0.47), (0.79, 0.72), (0.6, 0.94), (0.35, 0.97), (0.13, 0.86)]],
    6: [[(0.68, 0.04), (0.42, 0.2), (0.22, 0.52), (0.2, 0.78), (0.38, 0.96), (0.62, 0.95), (0.79, 0.75), (0.7, 0.55), (0.48, 0.5), (0.27, 0.6), (0.2, 0.76)]],
    7: [[(0.14, 0.08), (0.45, 0.07), (0.83, 0.06)], [(0.83, 0.06), (0.6, 0.42), (0.41, 0.97)]],
    8: [[(0.7, 0.17), (0.5, 0.03), (0.27, 0.13), (0.3, 0.33), (0.52, 0.47), (0.76, 0.65), (0.74, 0.88), (0.5, 0.98), (0.25, 0.88), (0.25, 0.66), (0.48, 0.47), (0.7, 0.33), (0.7, 0.17)]],
    9: [[(0.76, 0.24), (0.6, 0.05), (0.36, 0.06), (0.21, 0.24), (0.29, 0.46), (0.5, 0.52), (0.7, 0.4), (0.76, 0.24)], [(0.76, 0.24), (0.74, 0.6), (0.62, 0.98)]],
}


def curve(points, n=24):
    """A smooth line through the points of one stroke. One that ends where it began goes round."""
    ends = (points[-2], points[1]) if points[0] == points[-1] else (points[0], points[-1])
    p = np.array([ends[0], *points, ends[1]], float)
    t = np.linspace(0, 1, n, endpoint=False)[:, None]
    runs = [0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3) for a, b, c, d in zip(p, p[1:], p[2:], p[3:])]
    return np.concatenate([*runs, p[-1:]])


def noise(px, size, seed):
    """A field from 0 to 1 whose blots are about `size` points across."""
    small = chance('noise', seed).random((max(2, round(px[1] / size)) + 1, max(2, round(px[0] / size)) + 1)).astype('f')
    return np.asarray(Image.fromarray(small).resize(px, Image.BICUBIC))


def written(digit, width, high=0.66, slim=0.62, lean=0.0, px=PX, seed=0):
    """How far inside the strokes of a written digit each point is, in points; less than 0 outside."""
    y, x = np.mgrid[0:px, 0:px] + 0.5
    far = np.full((px, px), -99.0)
    luck = chance('hand', digit, seed)
    for stroke in HAND[digit]:
        line_ = (curve(stroke) - 0.5) * (high * slim / 0.72, high) * px
        line_[:, 0] += lean * line_[:, 1]
        line_ += px / 2
        # The hand presses more in the middle of a stroke, and never quite evenly.
        s = np.linspace(0, 1, len(line_))
        press = width * px / 2 * (0.86 + 0.2 * np.sin(np.pi * s) + 0.05 * np.sin(9 * s + luck.uniform(0, 6)))
        for a, b, w in zip(line_, line_[1:], press):
            d = b - a
            t = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1]) / max(d @ d, 1e-9), 0, 1)
            far = np.maximum(far, w - np.hypot(x - a[0] - t * d[0], y - a[1] - t * d[1]))
    return far


def printed(symbol, px=PX, fine=6):
    """How much of each point a symbol covers."""
    image = Image.new('L', (px * fine, px * fine), 0)
    whole = np.zeros((px * fine, px * fine), bool)
    for loop in symbol.loops:
        one = image.copy()
        ImageDraw.Draw(one).polygon([((x + 0.5) * px * fine, (0.5 - y) * px * fine) for x, y in loop], fill=255)
        whole ^= np.asarray(one) > 0
    return np.asarray(Image.fromarray(whole.astype('uint8') * 255).resize((px, px), Image.BOX)) / 255


def drawn(colour, alpha):
    """One colour on nothing."""
    r, g, b = (int(colour[k : k + 2], 16) / 255 for k in (1, 3, 5))
    return np.concatenate([np.broadcast_to(np.array([r, g, b]), (*alpha.shape, 3)), np.clip(alpha, 0, 1)[..., None]], 2)


def chalky(cover, seed, thick=1.0):
    """Chalk stays on the high points of the slate and misses the low ones."""
    px = cover.shape[::-1]
    tooth = noise(px, 2.2, f'{seed}/fine') * 0.6 + noise(px, 5, f'{seed}/wide') * 0.4
    return np.clip(cover * (1.25 * thick) - np.clip(tooth - 0.42, 0, 1) * 2.1 * (1.35 - cover * 0.55), 0, 1)


def inky(cover, seed):
    """Ink sinks in a little less here and there."""
    px = cover.shape[::-1]
    return cover * (0.9 + 0.1 * noise(px, 9, seed))


def ruler(cover, high, seed, px=1080, wander=0.0):
    """A line across the whole board, `cover` of its picture thick. `wander` is how far a hand strays."""
    y, x = np.mgrid[0:high, 0:px] + 0.5
    stray = (noise((px, 1), 160, f'{seed}/way') - 0.5) * wander * high
    press = 1 + (noise((px, 1), 60, f'{seed}/press') - 0.5) * wander
    return np.clip(cover * high / 2 * press - np.abs(y - high / 2 - stray) + 0.5, 0, 1)


def woven(colour, much, px=1000, thread=5):
    """Linen from above. `much` is how far its threads differ in light."""
    y, x = np.mgrid[0:px, 0:px]

    def threads(way):
        # Each has its own strength, and grows thick and thin along its way.
        slub = chance('slub', way).random((px // thread, 14)).astype('f')
        return np.asarray(Image.fromarray(slub).resize((px, px // thread), Image.BICUBIC)).repeat(thread, 0)

    def rounded(across, along):
        middle = lambda v: np.sin(np.pi * (v % thread + 0.5) / thread)
        return middle(across) ** 0.7 * (0.75 + 0.25 * middle(along))

    over = (x // thread + y // thread) % 2 == 0
    light = np.where(over, threads('across') * 0.9 + rounded(y, x) * 0.5, threads('down').T * 0.9 + rounded(x, y) * 0.5) + noise((px, px), 240, 'wear') * 0.2
    light = (light - light.mean()) / light.std()
    return drawn(colour, np.ones((px, px)))[..., :3] * (1 + much * light[..., None])


def incised(high, px=1080):
    """A thin cut in a dark board: its near side is in the shade, its far side in the light."""
    y = np.broadcast_to(((np.arange(high) + 0.5) / high)[:, None], (high, px))
    dark = np.exp(-(((y - 0.42) / 0.2) ** 2)) * 0.72
    light = np.exp(-(((y - 0.78) / 0.12) ** 2)) * 0.3
    whole = dark + light * (1 - dark)
    colour = np.array([0.07, 0.04, 0.03]) * dark[..., None] + np.array([1, 0.86, 0.68]) * (light * (1 - dark))[..., None]
    return np.concatenate([colour / np.maximum(whole, 1e-6)[..., None], whole[..., None]], 2)


# ---------- the skins ----------


def paper_digits(digit):
    given = drawn('#231e1b', inky(printed(letter(digit, 0.62, 'serif')), f'given{digit}'))
    own = drawn('#2746a0', inky(np.clip(written(digit, 0.082) + 0.5, 0, 1), f'own{digit}'))
    return given, own


def slate_digits(digit):
    given = drawn('#f6f4ec', chalky(printed(letter(digit, 0.6, 'sans')), f'given{digit}', 1.1))
    own = drawn('#ffd574', chalky(np.clip(written(digit, 0.098) / 3 + 0.55, 0, 1), f'own{digit}'))
    return given, own


def ivory_digits(digit):
    sign = letter(digit, 0.56, 'serif')
    given = engrave(tile(0.92, 0.92, 0.16, ivory(), 0.1, 0.035, seed=digit), sign, 0.03, ink('#1d1613'))
    own = engrave(tile(0.92, 0.92, 0.16, plastic('#255f52'), 0.1, 0.035, seed=digit + 20), sign, 0.03, enamel('#fff6df'))
    return given, own


def paper_board():
    return plank(WIDE, WIDE, paper('#f6efdf'), 0.05, 0.02, 0.05)


def ivory_board():
    return plank(WIDE, WIDE, walnut(), 0.4, 0.09, 0.1, strips=3, seed=4)


def slate_board():
    side = WIDE * EDGE
    return [plank(9, 9, slate('#3d474f'), 0.2, 0, 0, seed=2), frame(9, 9, side, pine(), high=0.09, round=0.06, seed=6)]


def walnut_desk():
    return calm(studio.shoot(plank(15, 15, walnut(0.1), 1, edge=0, corner=0), (14, 14), (1000, 1000), shadow=0, samples=32), 0.6)


def calm(picture, keep):
    """The same stuff with less to see in it, so that what lies on it is read."""
    middle = picture[..., :3].mean((0, 1))
    return middle + (picture[..., :3] - middle) * keep


def wiped(picture):
    """Slate, and what a cloth leaves of the last puzzle."""
    px = picture.shape[1::-1]
    y, x = np.mgrid[0 : px[1], 0 : px[0]] / px[0]
    streaks = noise((px[0], px[1]), 90, 'cloth') * 0.6 + noise(px, 24, 'dust') * 0.4
    arcs = 0.5 + 0.5 * np.sin(38 * np.hypot(x - 0.1, y - 1.3) + 5 * noise(px, 200, 'hand'))
    inside = np.clip((0.5 - EDGE - np.maximum(abs(x - 0.5), abs(y - 0.5))) * 60, 0, 1)
    much = (0.05 + 0.11 * np.clip(streaks * 1.5 - 0.35, 0, 1) * (0.6 + 0.4 * arcs)) * inside
    margin = round(px[0] * EDGE) + 2
    middle = (slice(margin, -margin),) * 2
    picture[middle] = np.concatenate([calm(picture[middle], 0.55), picture[middle][..., 3:]], 2)
    picture[..., :3] += (np.array([0.93, 0.94, 0.92]) - picture[..., :3]) * much[..., None]
    return picture


GIVEN, OWN = 'The digit {} as the puzzle gives it', 'The digit {} as the player writes it. It is on the key of the pad too'
LINE, WALL = 'A thin line, from one side of the board to the other', 'A thick line, round each box'

for s in art.skins(
    paper=dict(
        name='Paper and ink', show=['given-4', 'own-7'], digits=paper_digits, board=paper_board, desk=lambda: woven('#39565f', 0.055),
        line=lambda: drawn('#4a423a', ruler(0.42, 13, 'line') * 0.75), wall=lambda: drawn('#231e1b', inky(ruler(0.56, 24, 'wall'), 'wall')),
        colors={'table': '#39565f', 'ink': '#f6f1e4', 'mark': '#f0b44c', 'last': '#e7c274', 'good': '#8fcf9f', 'bad': '#cf2f1f', 'board': '#fbf7ec', 'chosen': '#c96f0a', 'near': '#f0a52c3a', 'same': '#f0a52c70', 'extra': '#6fa8e04d', 'note': '#3c4f86', 'key': '#f8f2e3', 'key-ink': '#2a2420'},
    ),
    ivory=dict(
        name='Walnut and ivory', show=['given-4', 'own-7'], digits=ivory_digits, board=ivory_board, desk=lambda: woven('#d0c3ab', 0.026),
        line=lambda: incised(13), wall=lambda: place(rounded_box(9.02, 0.12, 0.1, 0.03, brass(0.2)), z=0),
        colors={'table': '#d6cab4', 'ink': '#33271d', 'mark': '#8a5312', 'last': '#b98a4a', 'good': '#2f7a55', 'bad': '#d1301c', 'board': '#2c1c13', 'chosen': '#ffb52e', 'near': '#ffc65a2b', 'same': '#ffb52e38', 'extra': '#5fb0ff70', 'note': '#f3dfb9', 'key': '#c4b495', 'key-ink': '#33271d'},
    ),
    slate=dict(
        name='Slate and chalk', show=['given-4', 'own-7'], digits=slate_digits, board=slate_board, desk=walnut_desk,
        line=lambda: drawn('#dfe4e2', chalky(ruler(0.55, 13, 'line', wander=0.5), 'line') * 0.55), wall=lambda: drawn('#f6f4ec', chalky(ruler(0.5, 24, 'wall', wander=0.3), 'wall', 1.25)),
        colors={'table': '#4a3426', 'ink': '#f6efe2', 'mark': '#8fd0ff', 'last': '#e6c07a', 'good': '#9ad58f', 'bad': '#ff7d66', 'board': '#2a333a', 'chosen': '#8fd0ff', 'near': '#bfe3ff21', 'same': '#8fd0ff2e', 'extra': '#ff7fb84a', 'note': '#dbe4e8', 'key': '#434e57', 'key-ink': '#f4f1e6'},
    ),
):
    if art.wants(f'{s.id}/table'):
        save(s.desk(), s.folder / 'table.webp', 50)
    s.file('table', 'What lies behind everything, from above. It is cut to the shape of the screen, so keep it even', (1000, 1000))
    if s.wants('board'):
        picture = studio.shoot(s.board(), (WIDE, WIDE), (960, 960), shadow=0, samples=40)
        save(wiped(picture) if s.id == 'slate' else picture, s.folder / 'board.webp', 76)
    s.file('board', 'The bare board for every size of puzzle: the cells begin 3 in a hundred of its width from its edge', (960, 960))
    for name, about, high in (('line', LINE, 13), ('wall', WALL, 24)):
        if s.wants(name):
            made = s[name]()
            save(made if isinstance(made, np.ndarray) else studio.shoot(made, (9, 0.2), (1080, 24), shadow=0.8), s.folder / f'{name}.webp')
        s.file(name, about, (1080, high))
    for digit in range(1, 10):
        kinds = {f'given-{digit}': GIVEN, f'own-{digit}': OWN}
        made = s.digits(digit) if any(map(s.wants, kinds)) else ()
        for (name, about), thing in zip(kinds.items(), made or (None, None)):
            if isinstance(thing, np.ndarray):
                if s.wants(name):
                    save(thing, s.folder / f'{name}.webp', art.quality)
                s.file(name, about.format(digit), (PX, PX))
            else:
                s.sprite(name, thing, about.format(digit), px=PX, shadow=0.9)


# ---------- the start screen ----------

# A puzzle some way on: a letter is a digit of the player's, `a` a 1 and `i` a 9.
SCENE = ['...2.74c8', '..d..3..6', '.3...92e.', '976cb581.', 'c..a9..bg', '.127..395', 'a.89eb.4.', '2.c4.....', '7d96.1.hb']


def boxes(n):
    """The thick lines round n × n boxes, in one piece."""
    lines = rect(3 * n + 0.1, 3 * n + 0.1)
    for k in range(n * n):
        lines += rect(2.9, 2.9).move(*(3 * v for v in at(k % n, k // n, n, n)))
    return lines


def set_out():
    """The walnut board in the middle of a game, and the tiles that wait beside it."""
    tiles = [None, *map(ivory_digits, range(1, 10))]
    things = [inlay(inlay(ivory_board(), grid(9, 9, 0.035), ink('#1a0f0a')), boxes(3), brass(0.2))]
    for row, marks in enumerate(SCENE):
        for col, mark in enumerate(marks):
            if mark != '.':
                own = 'abcdefghi'.find(mark) + 1
                things.append(place(tiles[own or int(mark)][own > 0], *at(col, row, 9, 9), 0.002, turn=chance('scene', row, col).uniform(-1.6, 1.6)))
    return tiles, things


def scene():
    tiles, things = set_out()
    for digit, x, y, turn in ((4, 5.75, -1.2, 14), (7, 5.6, 0.2, -9), (1, 6.7, -0.4, 31), (9, -1.6, -5.7, -12), (5, -0.4, -5.95, 8)):
        things.append(place(tiles[digit][1], x, y, -0.4, turn=turn))
    return things


art.cover(scene, table=linen('#d8ccb6'), look=(0.7, -1.3, 0), distance=21, height=48, turn=-16, fstop=4, samples=96)


def badge():
    """One box of nine."""
    tiles = [None, *map(ivory_digits, range(1, 10))]
    board = inlay(plank(3.7, 3.7, walnut(), 0.4, 0.12, 0.3, seed=4), boxes(1), brass(0.2))
    return [board, *(place(tiles[digit][digit in (5, 7)], *at(k % 3, k // 3, 3, 3), 0.002) for k, digit in enumerate((5, 3, 4, 6, 7, 2, 1, 9, 8)))]


art.icon(badge, table=linen('#d8ccb6'), look=(0, -0.05, 0), distance=9.4, height=72, turn=0)
