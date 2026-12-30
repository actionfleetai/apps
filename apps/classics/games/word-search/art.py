"""Draws the pictures of Word Search: blender/run games/word-search/art.py [paper/* cover …] [--draft]

A letter fills one cell, on nothing: what is drawn over a found word goes
between the letter and the page. `page` is the whole sheet with its rim, 48
points of its picture all round; style.css pulls it to any size at its middle."""
import string
import tempfile

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from cupboard import *
from workshop import studio

art = Art(__file__, quality=80)
PX = 112
PAGE = (720, 900)
RIM = 48


# ---------- letters ----------


def printed(symbol, px=PX, bold=0, fine=5):
    """How much of each point a symbol covers. `bold` makes its strokes that many points wider."""
    size = px * fine
    # Counted by how often the outline goes round a point: the parts of a letter overlap, and some cross themselves.
    turns = np.zeros((size, size + 1), int)
    for loop in symbol.loops:
        dots = np.asarray(loop, float) * (size, -size) + size / 2
        for (x0, y0), (x1, y1) in zip(dots, np.roll(dots, -1, 0)):
            low, high = sorted((y0, y1))
            rows = np.arange(max(0, int(np.ceil(low - 0.5))), min(size, int(np.ceil(high - 0.5))))
            if len(rows):
                x = x0 + (rows + 0.5 - y0) * (x1 - x0) / (y1 - y0)
                turns[rows, np.clip(np.ceil(x - 0.5), 0, size).astype(int)] += 1 if y1 > y0 else -1
    whole = np.cumsum(turns, 1)[:, :size] != 0
    image = Image.fromarray(whole.astype('uint8') * 255)
    if bold:
        image = image.filter(ImageFilter.MaxFilter(2 * round(bold * fine / 2) + 1))
    return np.asarray(image.resize((px, px), Image.BOX)) / 255


def noise(px, size, seed):
    """A field from 0 to 1 whose blots are about `size` points across."""
    small = chance('noise', seed).random((max(2, round(px[1] / size)) + 1, max(2, round(px[0] / size)) + 1)).astype('f')
    return np.asarray(Image.fromarray(small).resize(px, Image.BICUBIC))


def rgb(colour):
    return np.array([int(colour[k : k + 2], 16) / 255 for k in (1, 3, 5)])


def drawn(colour, alpha):
    """One colour on nothing."""
    return np.concatenate([np.broadcast_to(rgb(colour), (*alpha.shape, 3)), np.clip(alpha, 0, 1)[..., None]], 2)


def ink_letter(one):
    return drawn('#26211f', printed(letter(one, 0.56, 'sans', middle='line'), bold=2.4) * (0.92 + 0.08 * noise((PX, PX), 9, one)))


def burnt_letter(one):
    """Pressed into wood with a hot iron: brown at the rim, and the lower edge catches the light."""
    symbol = letter(one, 0.56, 'serif', middle='line')
    # The widest letter would hang over the rim of its block.
    if one == 'W':
        symbol = Symbol([loop * (0.86, 1) for loop in symbol.loops], symbol.bold)
    cover = printed(symbol, bold=2.4)
    glow = np.asarray(Image.fromarray((cover * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(3))) / 255
    lit = np.clip(np.roll(cover, (2, 1), (0, 1)) - cover, 0, 1) * 0.6
    alpha = np.maximum(cover, np.maximum(glow * 0.32, lit))
    colour = rgb('#2b170c') * cover[..., None] + (1 - cover[..., None]) * np.where(lit[..., None] > glow[..., None] * 0.32, rgb('#fff0cf'), rgb('#6b3a17'))
    return np.concatenate([colour, alpha[..., None]], 2)


def chalk_letter(one):
    """Chalk stays on the high points of the slate and misses the low ones."""
    cover = printed(letter(one, 0.57, 'sans', middle='line'), bold=1.6)
    tooth = noise((PX, PX), 2, f'{one}/fine') * 0.6 + noise((PX, PX), 5, f'{one}/wide') * 0.4
    return drawn('#f7f5ec', cover * 1.3 - np.clip(tooth - 0.46, 0, 1) * 1.7)


# ---------- the page and what is behind it ----------


def calm(picture, keep):
    """The same stuff with less to see in it, so that what lies on it is read."""
    middle = picture[..., :3].mean((0, 1))
    return middle + (picture[..., :3] - middle) * keep


def paper_page():
    """Cheap, warm paper: flecks, and a thin line printed inside its edge."""
    wide, high = PAGE
    flecks = noise(PAGE, 3, 'fleck')
    page = rgb('#fbf5e6') + (flecks[..., None] - 0.5) * 0.035
    y, x = np.mgrid[0:high, 0:wide] + 0.5
    edge = np.minimum(np.minimum(x, wide - x), np.minimum(y, high - y))
    page -= np.clip(1 - edge / 5, 0, 1)[..., None] * 0.1
    line = np.clip(1.6 - abs(edge - 26), 0, 1)[..., None] * 0.55
    return page * (1 - line) + rgb('#6d655c') * line


def framed(floor, wood, high=0.3):
    """A floor in a frame, 48 points of it wood."""
    cell = 80
    size = (PAGE[0] / cell, PAGE[1] / cell)
    rim = RIM / cell
    inside = (size[0] - 2 * rim, size[1] - 2 * rim)
    things = [plank(*inside, floor, 0.2, 0, 0, seed=2), frame(*inside, rim, wood, high=high, round=0.12, seed=6)]
    return studio.shoot(things, size, PAGE, shadow=0, samples=48)


def chalk_page():
    """Slate, and what the cloth left of the last puzzle."""
    picture = framed(slate('#36443f'), pine())
    wide, high = PAGE
    inside = (slice(RIM + 2, high - RIM - 2), slice(RIM + 2, wide - RIM - 2))
    y, x = np.mgrid[0:high, 0:wide] / wide
    arcs = 0.5 + 0.5 * np.sin(34 * np.hypot(x + 0.2, y - 1.6) + 5 * noise(PAGE, 200, 'hand'))
    dust = np.clip(noise(PAGE, 90, 'cloth') * 1.5 - 0.4, 0, 1) * (0.5 + 0.5 * arcs)
    much = (0.03 + 0.08 * dust)[..., None]
    calmed = calm(picture[inside], 0.6)
    picture[inside] = np.concatenate([calmed + (rgb('#eef0ea') - calmed) * much[inside], picture[inside][..., 3:]], 2)
    return picture


ABOUT_PAGE = 'What the grid and the list are on, with its rim: 48 points of the picture all round. The middle is pulled to fit, so keep it plain'

for s in art.skins(
    paper=dict(
        name='Puzzle page', show=['letter-a', 'letter-w'], letters=ink_letter, page=paper_page, desk=oak(0.05), keep=0.55, block=None,
        colors={
            'table': '#c79a63', 'ink': '#2a1a0d', 'mark': '#1f4e9c', 'last': '#b9803a', 'good': '#1f6b45', 'bad': '#a3271b',
            'page-ink': '#26211f', 'under': '#fbf5e6', 'faint': '#6f665c', 'shade': '#0000',
            'wash-1': '#ffe14d', 'wash-2': '#8fdcff', 'wash-3': '#ff9fc6', 'wash-4': '#a9e86a', 'wash-5': '#ffb765', 'wash-6': '#cdb2ff',
            'loop-1': '#0000', 'loop-2': '#0000', 'loop-3': '#0000', 'loop-4': '#0000', 'loop-5': '#0000', 'loop-6': '#0000',
        },
    ),
    blocks=dict(
        name='Letter blocks', show=['cell-1', 'cell-2'], letters=burnt_letter, page=lambda: framed(felt('#24443f'), walnut()), desk=linen('#d5c8b0'), keep=0.4, block=maple,
        colors={
            'table': '#d3c6ae', 'ink': '#2f241a', 'mark': '#c8501a', 'last': '#b98a4a', 'good': '#2a6f4c', 'bad': '#a8321f',
            'page-ink': '#f7efdd', 'under': '#24443f', 'faint': '#a9bdb4', 'shade': '#00000059',
            'wash-1': '#ffb31f8c', 'wash-2': '#3fa3e085', 'wash-3': '#f0567a80', 'wash-4': '#5db64a85', 'wash-5': '#f27f2a8c', 'wash-6': '#9b74dd85',
            'loop-1': '#e08a00', 'loop-2': '#1c6fae', 'loop-3': '#c42850', 'loop-4': '#2f8527', 'loop-5': '#c9560a', 'loop-6': '#6c44b8',
        },
    ),
    chalk=dict(
        name='Chalkboard', show=['letter-a', 'letter-w'], letters=chalk_letter, page=chalk_page, desk=walnut(0.05), keep=0.6, block=None,
        colors={
            'table': '#4c3425', 'ink': '#f7efe2', 'mark': '#ffe08a', 'last': '#e6c07a', 'good': '#9ad58f', 'bad': '#ff9a86',
            'page-ink': '#f5f3ea', 'under': '#36443f', 'faint': '#b4c2bb', 'shade': '#0000',
            'wash-1': '#ffd95c2e', 'wash-2': '#7fcbff2e', 'wash-3': '#ff9cc02e', 'wash-4': '#a5e88a2e', 'wash-5': '#ffb27a2e', 'wash-6': '#cbb4ff2e',
            'loop-1': '#ffd95c', 'loop-2': '#7fcbff', 'loop-3': '#ff9cc0', 'loop-4': '#a5e88a', 'loop-5': '#ffb27a', 'loop-6': '#cbb4ff',
        },
    ),
):
    if s.wants('table'):
        wide = 16 if s.id != 'blocks' else 26
        shot = studio.shoot(plank(wide + 1, wide + 1, s.desk, 1, edge=0, corner=0, strips=1 if s.id == 'blocks' else 4, seed=3), (wide, wide), (900, 900), shadow=0, samples=32)
        save(calm(shot, s.keep), s.folder / 'table.webp', 50)
    s.file('table', 'What lies behind everything, from above. It is cut to the shape of the screen, so keep it even', (900, 900))
    if s.wants('page'):
        save(s.page(), s.folder / 'page.webp', 84 if s.id == 'paper' else 66)
    s.file('page', ABOUT_PAGE, PAGE)
    if s.block:
        for n in range(1, 5):
            s.sprite(f'cell-{n}', tile(0.95, 0.95, 0.2, s.block(), 0.09, 0.05, seed=n * 7), f'A blank block under a letter, one of four that are mixed: number {n}', px=PX, shadow=0.7)
    for one in string.ascii_lowercase:
        if s.wants(f'letter-{one}'):
            save(s.letters(one.upper()), s.folder / f'letter-{one}.webp', 76)
        s.file(f'letter-{one}', f'The letter {one.upper()} in the grid, on nothing', (PX, PX))


# ---------- the start screen ----------

GRID = ['wanplsnglk', 'hrfeanowsc', 'estunaesrl', 'lphknpnape', 'kapeapsmak', 'snnhreionr', 'psccwrhdna', 'saiuhcidpe', 'hldsaornhr', 'amgelpvaga', 'rospratybe', 'kncoraltpu']
FOUND = [('salmon', '#ffe14d'), ('snapper', '#8fdcff'), ('coral', '#ff9fc6'), ('whelk', '#a9e86a'), ('shark', '#ffb765')]
LIST = ['anchovy', 'coral', 'crab', 'herring', 'narwhal', 'salmon', 'shark', 'shrimp', 'snapper', 'sprat', 'tuna', 'whelk']


def where(word):
    for j in range(12):
        for i in range(10):
            for dx, dy in ((1, 0), (0, 1), (1, 1), (1, -1)):
                cells = [(i + n * dx, j + n * dy) for n in range(len(word))]
                if all(0 <= x < 10 and 0 <= y < 12 for x, y in cells) and all(GRID[y][x] == c for c, (x, y) in zip(word, cells)):
                    return cells
    raise ValueError(word)


def set_type(page, text, x, y, size, colour='#26211f'):
    """Letters of the kit's own face on a picture, one by one. Gives the width."""
    pen = 0
    for one in text:
        if one != ' ':
            loops = letter(one, 0.6, 'sans', middle='line')
            px = round(size * 1.67)
            stamp = Image.fromarray((printed(loops, px, bold=size * 0.03) * 255).astype('uint8'))
            page.paste(Image.new('RGB', stamp.size, colour), (round(x + pen - px / 2), round(y - px / 2)), stamp)
        pen += size * (1.0 if one != ' ' else 0.55)
    return pen


def stroke(page, a, b, colour, wide):
    """A highlighter: it darkens what is there, and more so at its edges and where it was lifted."""
    a, b = np.array(a, float), np.array(b, float)
    along = (b - a) / np.hypot(*(b - a))
    across = np.array([-along[1], along[0]])
    ends = [a - along * wide * 0.6, b + along * wide * 0.6]
    slant = along * wide * 0.12
    mask = Image.new('L', page.size, 0)
    ImageDraw.Draw(mask).polygon([tuple(p) for p in (ends[0] - across * wide / 2 + slant, ends[1] - across * wide / 2 + slant, ends[1] + across * wide / 2 - slant, ends[0] + across * wide / 2 - slant)], fill=255)
    cover = np.asarray(mask.filter(ImageFilter.GaussianBlur(1.2))) / 255
    inner = np.asarray(mask.filter(ImageFilter.GaussianBlur(9))) / 255
    y, x = np.mgrid[0 : page.height, 0 : page.width]
    streak = 0.5 + 0.5 * np.sin(((x - a[0]) * across[0] + (y - a[1]) * across[1]) * 0.55)
    much = cover * (0.84 + 0.16 * np.clip((1 - inner) * 2.5, 0, 1) + 0.05 * streak)
    below = np.asarray(page).astype('f') / 255
    return Image.fromarray(np.clip(below * (1 - much[..., None] * (1 - rgb(colour))) * 255, 0, 255).astype('uint8'))


def dull(page):
    """Print on cheap paper, which does not shine: the light must not wash the letters out."""
    with tempfile.NamedTemporaryFile(suffix='.png') as file:
        page.save(file.name)
        mat = picture(file.name, coat=0)
        # Kept in the scene itself, for the file is gone before the picture is taken.
        for node in mat.node_tree.nodes:
            if node.type == 'TEX_IMAGE':
                node.image.pack()
            if node.type == 'BSDF_PRINCIPLED':
                node.inputs['Specular IOR Level'].default_value = 0.04
    return mat


def puzzle_page():
    """The puzzle as it is printed, with a few words found."""
    cell = 128
    page = Image.fromarray((np.clip(rgb('#fbf5e6') + (noise((1536, 2150), 4, 'cover')[..., None] - 0.5) * 0.03, 0, 1) * 255).astype('uint8'))
    left, top = 192, 330
    set_type(page, 'IN THE SEA', 326, 160, 104)
    for j, row in enumerate(GRID):
        for i, one in enumerate(row):
            set_type(page, one.upper(), left + i * cell, top + j * cell, 72)
    pen = ImageDraw.Draw(page)
    for n, word in enumerate(LIST):
        x, y = 190 + (n % 3) * 430, top + 12 * cell + 20 + (n // 3) * 74
        wide = set_type(page, word.upper(), x, y, 40)
        if word in dict(FOUND):
            pen.line([(x - 30, y + 3), (x + wide - 12, y - 3)], fill='#26211f', width=5)
    for word, colour in FOUND:
        (i, j), *_, (k, m) = where(word)
        page = stroke(page, (left + i * cell, top + j * cell), (left + k * cell, top + m * cell), colour, 96)
    return sheet(12, 16.8, paper('#fbf5e6'), 0.05, 0.03, face=dull(page))


def corner_page():
    """A few large letters with one word marked, for the icon."""
    cell = 341
    page = Image.new('RGB', (1024, 1024), '#fbf5e6')
    for j, row in enumerate(('FIR', 'SUM', 'TEN')):
        for i, one in enumerate(row):
            set_type(page, one, 171 + i * cell, 171 + j * cell, 225)
    page = stroke(page, (171, 171), (853, 853), '#ffe14d', 270)
    return sheet(8, 8, paper('#fbf5e6'), 0.05, 0.03, face=dull(page))


def marker(colour, x, y, turn):
    """A highlighter lying on its side, its tip at x, y."""
    body, soft = plastic(colour), plastic('#fdfaf0')
    parts = [
        place(slab(outline([(0, 0.2), (0.55, 0.34), (0.55, -0.34), (0, -0.05)]), 0.3, felt(shade(colour, -0.12)), 0.03), z=0.32),
        place(rounded_box(1.1, 0.86, 0.66, 0.2, soft), x=0.98, z=0.14),
        place(rounded_box(6.2, 1.3, 0.94, 0.3, body), x=4.4),
        place(rounded_box(0.5, 1.34, 0.98, 0.3, soft), x=6.6, z=-0.02),
    ]
    return place(join(*parts), x, y, 0.04, turn=turn)


def scene():
    return [puzzle_page(), marker('#ffd21f', 8.0, 3.6, -88)]


art.cover(scene, table=oak(0.05), look=(1.8, -0.1, 0), distance=36, height=56, turn=-12, fstop=7, samples=64)
art.icon(corner_page, table=oak(0.05), look=(0, 0, 0), distance=17.6, height=88, turn=0)
