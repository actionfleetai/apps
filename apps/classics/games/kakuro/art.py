"""Draws the pictures of Kakuro: blender/run games/kakuro/art.py [paper/* cover …] [--draft]

The view lays `cell`, `clue` and `blank` on the bare `board`, one picture to a
cell, so a skin fits every pattern. `clue` has the diagonal between its two sums;
the sums themselves are type, for they are small. `own-1` to `own-9` are what
the player writes."""
import numpy as np
from PIL import Image, ImageDraw

from cupboard import *
from workshop import studio

art = Art(__file__, quality=82)
PX = 144
# How much of the board is frame, in cells, all round: FRAME in view.tsx.
RIM = 0.2
# From the upper left corner to the lower right, short of the tile's edge.
SLANT = line([(-0.41, 0.41), (0.41, -0.41)], 0.022)


def calm(picture, keep):
    """The same stuff with less to see in it, so that what lies on it is read."""
    middle = picture[..., :3].mean((0, 1))
    return middle + (picture[..., :3] - middle) * keep


# ---------- paper: print and pencil ----------

# A hand that writes plainly, on 100 × 100, 60 wide.
HAND = {
    1: 'M34 26 Q46 20 55 6 L51 95',
    2: 'M27 25 C32 2 74 2 71 30 C69 52 40 72 24 93 C40 87 58 95 78 90',
    3: 'M28 15 C44 0 73 6 68 27 C65 42 52 46 42 47 C62 46 77 57 73 74 C68 98 34 99 23 83',
    4: 'M50 5 C44 28 34 46 20 65 C40 62 62 63 82 61 M65 38 C65 58 62 78 62 97',
    5: 'M73 7 C58 9 46 9 34 8 C33 21 31 33 28 45 C46 34 76 40 74 67 C72 96 38 99 23 86',
    6: 'M67 6 C42 18 25 46 26 72 C28 101 71 99 73 71 C74 46 40 43 28 68',
    7: 'M22 11 C40 8 60 10 78 7 C62 36 50 62 43 96 M36 53 L68 50',
    8: 'M70 20 C62 0 28 4 31 26 C34 46 74 50 73 75 C71 100 27 100 27 76 C27 54 70 44 70 20',
    9: 'M70 28 C66 2 27 4 28 31 C30 56 66 53 70 27 C72 52 66 76 55 96',
}


def noise(px, size, seed):
    """A field from 0 to 1 whose blots are about `size` points across."""
    small = chance('noise', seed).random((round(px[1] / size) + 2, round(px[0] / size) + 2)).astype('f')
    return np.clip(np.asarray(Image.fromarray(small).resize(px, Image.BICUBIC)), 0, 1)


def covered(draw, px=PX, fine=4):
    """How much of each point is drawn on by `draw(pen, scale)`, `scale` points to a cell."""
    image = Image.new('L', (px * fine, px * fine), 0)
    draw(ImageDraw.Draw(image), px * fine)
    return np.asarray(image.resize((px, px), Image.BOX)) / 255


def flat(colour, alpha):
    """One colour on nothing."""
    rgb = [int(colour[k : k + 2], 16) / 255 for k in (1, 3, 5)]
    return np.concatenate([np.broadcast_to(np.array(rgb), (*alpha.shape, 3)), np.clip(alpha, 0, 1)[..., None]], 2)


def pencilled(digit):
    """A soft pencil: darker where the hand presses, and it skips over the low places of the paper."""
    def draw(pen, scale):
        for stroke in trace(HAND[digit], 40):
            dots = ((stroke / 100 - 0.5) * (0.66, 0.68) + 0.5) * scale
            far = np.linspace(0, 1, len(dots))
            for (x, y), t in zip(dots, far):
                r = scale * (0.031 + 0.007 * np.sin(np.pi * t))
                pen.ellipse((x - r, y - r, x + r, y + r), fill=255)
            pen.line([tuple(dot) for dot in dots], fill=255, width=round(scale * 0.06), joint='curve')

    tooth = noise((PX, PX), 1.8, f'tooth{digit}') * 0.7 + noise((PX, PX), 6, f'press{digit}') * 0.3
    return flat('#2b3a5e', covered(draw) * (1.12 - 0.55 * np.clip(tooth - 0.4, 0, 1)))


def printed(kind, seed):
    """Printer's ink: a box of thin lines, or a black one, never quite even."""
    def draw(pen, scale):
        if kind == 'cell':
            pen.rectangle((0, 0, scale, scale), outline=255, width=round(scale * 0.012))
        else:
            pen.rectangle((0, 0, scale, scale), fill=255)
        if kind == 'clue':
            pen.line((scale * 0.03, scale * 0.03, scale * 0.97, scale * 0.97), fill=0, width=round(scale * 0.02))

    worn = noise((PX, PX), 2.2, f'{seed}/fine') * 0.5 + noise((PX, PX), 14, f'{seed}/wide') * 0.5
    return flat('#25211e', covered(draw) * (0.97 - 0.16 * np.clip(worn - 0.35, 0, 1)))


def sheet_of(rows):
    """The page: cream, with a heavy line round the puzzle."""
    page = plank(9 + 2 * RIM, rows + 2 * RIM, paper('#efe7d4'), 0.05, 0.01, 0.03, seed=rows)
    return inlay(page, rect(9.09, rows + 0.09) + rect(8.99, rows - 0.01), ink('#25211e'))


# ---------- tiles ----------


def laid(stuff, seed):
    return tile(0.955, 0.955, 0.12, stuff, 0.055, 0.045, seed=seed)


def bed(rows, floor, metal):
    """What the tiles are laid in, and a metal edge."""
    return [plank(9, rows, floor, 0.2, 0, 0, seed=rows), frame(9, rows, RIM, metal, high=0.12, round=0.06, seed=rows)]


def enamel_part(kind, seed):
    # Glaze pools in clouds: lovely close by, on the start screen, and like dirt at 40 points.
    made = laid(enamel('#f6f1e4' if kind == 'cell' else '#eaa827'), f'{kind}{seed}')
    return inlay(made, SLANT, ink('#4a2c08')) if kind == 'clue' else made


def written(digit):
    return extrude(letter(digit, 0.6, 'sans').bolder(0.004), 0.012, enamel('#20262b'), 0.004)


def lacquer_part(kind, seed):
    made = laid(BLACK if kind == 'cell' else RED, f'{kind}{seed}')
    return inlay(made, SLANT, GILT) if kind == 'clue' else made


CREAM, SAFFRON = glaze('#f6f1e4'), glaze('#eaa827')
BLACK, RED = lacquer('#2a211e'), lacquer('#a5291a')
# Gold dust in lacquer, not a mirror: that would be brown from straight above.
GILT = enamel('#efca70')
MADE = dict(cell=('An empty cell', 3), clue=('A clue: a diagonal between the sum to the right, above, and the sum below', 2), blank=('A cell without a clue', 2))

for s in art.skins(
    enamel=dict(
        name='Enamel', show=['clue-1', 'sample'], desk=painted('#2f5a66'), keep=0.5, part=enamel_part, board=lambda rows: bed(rows, clay('#b9ad97'), steel(0.3)),
        digit=written,
        colors={'table': '#2f5a66', 'ink': '#f8f3e6', 'mark': '#ffcf66', 'last': '#ffcf66', 'good': '#7fd0a2', 'bad': '#d3301d', 'board': '#fbf7ec', 'digit': '#20262b', 'note': '#33454f', 'chosen': '#0f6db3', 'near': '#2f8fd62b', 'same': '#2f8fd640', 'key': '#f6f1e4', 'key-ink': '#20262b', 'clue': '#2c1a05'},
    ),
    paper=dict(
        name='Newsprint', show=['clue-1', 'sample'], desk=walnut(0.15), keep=0.7, part=printed, board=sheet_of, digit=pencilled,
        colors={'table': '#4b3021', 'ink': '#f7efe0', 'mark': '#f0b957', 'last': '#e7c274', 'good': '#7cbf8a', 'bad': '#d02c1b', 'board': '#f6efde', 'digit': '#25211e', 'note': '#3b4a70', 'chosen': '#c4550c', 'near': '#e8942c2e', 'same': '#e8942c4a', 'key': '#efe7d4', 'key-ink': '#25211e', 'clue': '#f8f1e0'},
    ),
    lacquer=dict(
        name='Lacquer and gold', show=['clue-1', 'sample'], desk=linen('#3b4741'), keep=0.45, part=lacquer_part, board=lambda rows: bed(rows, ink('#0d0a09'), gold()),
        digit=lambda digit: extrude(letter(digit, 0.6, 'serif').bolder(0.006), 0.05, GILT, 0.018),
        colors={'table': '#36423c', 'ink': '#f5eedd', 'mark': '#eac15c', 'last': '#eac15c', 'good': '#79c68f', 'bad': '#ff6b52', 'board': '#2a211e', 'digit': '#f5e6bd', 'note': '#ecd9a6', 'chosen': '#8fd6ff', 'near': '#8fd6ff24', 'same': '#8fd6ff33', 'key': '#2a211e', 'key-ink': '#f5e6bd', 'clue': '#fff3d8'},
    ),
):
    if s.wants('table'):
        picture = studio.shoot(plank(25, 25, s.desk, 1, edge=0, corner=0, strips=9 if s.id == 'paper' else 1, seed=3), (24, 24), (900, 900), shadow=0, samples=24)
        save(calm(picture, s.keep), s.folder / 'table.webp', 50)
    s.file('table', 'What lies behind everything, from above. It is cut to the shape of the screen, so keep it even', (900, 900))
    for name, rows in (('board', 9), ('board-tall', 12)):
        s.picture(name, lambda: s.board(rows), f'What lies under 9 × {rows} cells. Its edge is {RIM} of a cell wide', size=(9 + 2 * RIM, rows + 2 * RIM), px=960, samples=32, quality=74)
    for kind, (about, many) in MADE.items():
        for n in range(1, many + 1):
            name, about_n = f'{kind}-{n}', f'{about}, {"one" if n == 1 else "another"} of {many}'
            if s.id != 'paper':
                s.sprite(name, lambda: s.part(kind, n), about_n, px=PX, shadow=0)
            else:
                if s.wants(name):
                    save(s.part(kind, n), s.folder / f'{name}.webp', art.quality)
                s.file(name, about_n, (PX, PX))
    for digit in range(1, 10):
        name, about = f'own-{digit}', f'The digit {digit} as the player writes it. It is on the key of the pad too'
        if s.id != 'paper':
            s.sprite(name, lambda: s.digit(digit), about, px=PX, shadow=0.7 if s.id == 'lacquer' else 0)
        else:
            if s.wants(name):
                save(s.digit(digit), s.folder / f'{name}.webp', art.quality)
            s.file(name, about, (PX, PX))
    if s.wants('sample'):
        cell, digit = (Image.open(s.folder / f'{name}.webp').convert('RGBA') for name in ('cell-1', 'own-7'))
        cell.alpha_composite(digit)
        if s.id == 'paper':
            # Its cells are ink alone.
            page = Image.new('RGBA', cell.size, s.words['colors']['board'])
            page.alpha_composite(cell)
            cell = page
        save(np.asarray(cell) / 255, s.folder / 'sample.webp', art.quality)
    s.file('sample', 'A digit on its cell, to choose this look by', (PX, PX))


# ---------- the start screen ----------

# A small puzzle some way on: each wall's sums, below and to the right; a digit in brackets is not written yet.
PUZZLE = [
    '.      15/   20/   .     27/   11/',
    '/14    9     5     17/4  1     (3)',
    '/30    6     4     3     (9)   (8)',
    '.      14/12 1     5     6     5/',
    '/29    (5)   (3)   9     8     4',
    '/16    (9)   7     /4    3     1',
]


def tiled(rows):
    """A board in the middle of a game, with its tiles laid by hand."""
    n = len(rows)
    things = [plank(n, n, clay('#b9ad97'), 0.2, 0, 0, seed=n), frame(n, n, 0.24, steel(0.3), high=0.12, round=0.07)]
    for row, line_ in enumerate(rows):
        for col, mark in enumerate(line_.split()):
            seed = f'{row}/{col}'
            made = laid(SAFFRON if '/' in mark or mark == '.' else CREAM, seed)
            if '/' in mark:
                made = inlay(made, SLANT, ink('#4a2c08'))
                for text, x, y in zip(mark.split('/'), (-0.2, 0.2), (-0.24, 0.24)):
                    if text:
                        made = inlay(made, letter(text, 0.23, 'sans').move(x, y), ink('#2c1a05'))
            elif mark.isdigit():
                made = join(made, place(written(mark), z=0.12))
            things.append(place(made, *at(col, row, n, n), turn=chance('laid', seed).uniform(-0.8, 0.8)))
    return things


art.cover(lambda: tiled(PUZZLE), table=painted('#2f5a66'), look=(0.35, -0.1, 0), distance=13.6, height=50, turn=-20, fstop=5, focus=(0, -0.6, 0), samples=64)
art.icon(lambda: tiled(['.  17/  4/', '/12  9  3', '/9  8  1']), table=painted('#2f5a66'), look=(0, -0.05, 0), distance=8.6, height=72, turn=0)
