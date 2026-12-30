"""Draws the pictures of Nonogram: blender/run games/nonogram/art.py [mosaic/* cover …] [--draft]

`fill` is a cell the player has filled, `cross` one that stays empty, and
`colour-red` … are the cells of the picture once it is solved. Each is one whole
cell, seen from above. The mosaic is modelled; stitches and pencil are drawn from
their threads and strokes, with the light from the top left as everywhere."""
import re

from PIL import Image

from cupboard import *

art = Art(__file__, quality=84)
PX = 96
HERE = Path(__file__).resolve().parent
COLOURS = dict(
    black='#2b2b34', white='#f4eee0', grey='#87909a', silver='#cbd0d4', red='#c83e32', wine='#86303f', pink='#ea9aa9', orange='#e4822f', yellow='#f0b83a', green='#559c4b',
    pine='#2b6547', lime='#a7c95f', blue='#3473b6', navy='#28406c', sky='#92c7e0', teal='#3e9b95', violet='#7a59a6', sand='#d5ab75', brown='#905a35', umber='#54341f',
    cream='#f1dcb2', blush='#f1cfc6', lilac='#d0c6e4', mint='#cfe2c8',
)
LIGHT = np.array([-0.5, -0.62, 0.6]) / np.linalg.norm([-0.5, -0.62, 0.6])
Y, X = (np.mgrid[0:PX * 4, 0:PX * 4] + 0.5) / (PX * 4)


def rgb(colour):
    return np.array([int(colour[k:k + 2], 16) / 255 for k in (1, 3, 5)])


def cloud(size, seed, stretch=(1, 1)):
    """A field from 0 to 1 whose blots are about `size` of a cell across."""
    small = chance('cloud', seed).random((max(2, round(1 / size / stretch[1])) + 1, max(2, round(1 / size / stretch[0])) + 1)).astype('f')
    return np.asarray(Image.fromarray(small).resize((PX * 4, PX * 4), Image.BICUBIC))


def small(colour, cover):
    """A drawing four times as large, as a picture."""
    whole = np.dstack([np.clip(colour, 0, 1), np.clip(cover, 0, 1)])
    whole[..., :3] *= whole[..., 3:]
    whole = whole.reshape(PX, 4, PX, 4, 4).mean((1, 3))
    whole[..., :3] /= np.maximum(whole[..., 3:], 1e-4)
    return Image.fromarray((whole * 255 + 0.5).astype('uint8'))


def strand(fall, seed):
    """One thread from corner to corner: how high it stands, and its normal. `fall` is 1 for the one that runs down to the right."""
    along, side = (X + fall * Y - (0.5 + fall * 0.5)) / 2**0.5, (Y - fall * X - (0.5 - fall * 0.5)) / 2**0.5
    r = 0.166 * (1 - 0.1 * np.exp(-(along / 0.14) ** 2)) * np.sqrt(np.clip(1 - (np.abs(along) / 0.69) ** 5, 0, 1))
    t = side / np.maximum(r, 1e-4)
    inside = np.abs(t) < 1
    round_ = np.sqrt(np.clip(1 - t**2, 0, 1))
    # Six strands of floss, twisted a little.
    twist = np.sin((np.arcsin(np.clip(t, -1, 1)) * 3.4 + along * 9 + seed) * 2.0)
    fibre = cloud(0.035, seed) - 0.5
    lean = t * 0.86 + 0.22 * np.cos((np.arcsin(np.clip(t, -1, 1)) * 3.4 + along * 9 + seed) * 2.0) + fibre * 0.3
    nx, ny = lean * (-fall) / 2**0.5, lean / 2**0.5
    end = np.clip(np.abs(along) - 0.5, 0, 1) * 3.2 * np.sign(along)
    nx, ny = nx + end / 2**0.5, ny + end * fall / 2**0.5
    nz = np.sqrt(np.clip(1 - nx**2 - ny**2, 0.05, 1))
    light = np.clip(nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2], 0, 1)
    return inside, (0.42 + 0.78 * light) * (0.9 + 0.1 * twist) * (0.95 + fibre * 0.16), round_


def stitch(colour, seed=0):
    """Two threads, the one that rises to the right on top, as every stitcher does it all over a cloth.
    The cloth under them is dyed too, so that the cell reads as full and not as an X."""
    under, shade_under, _ = strand(1, seed)
    over, shade_over, _ = strand(-1, seed + 3)
    side = np.abs(Y + X - 1) / 2**0.5
    near = np.clip(1 - (side - 0.15) / 0.07, 0, 1) * 0.45
    drop = np.roll(under | over, (7, 6), (0, 1)).astype(float)
    drop = np.asarray(Image.fromarray((drop * 255).astype('uint8')).resize((48, 48), Image.BOX).resize((PX * 4, PX * 4), Image.BICUBIC)) / 255
    body = np.where(over[..., None], (shade_over)[..., None], (shade_under * (1 - near))[..., None]) * rgb(colour)
    # Dark thread still has a sheen.
    body += 0.05 * np.where(over, shade_over, shade_under * (1 - near))[..., None] ** 3
    both = under | over
    weave = 0.7 + 0.05 * np.sin(X * 2 * np.pi * 12) * np.sin(Y * 2 * np.pi * 12)
    return small(np.where(both[..., None], body, rgb(colour) * (weave * (1 - 0.35 * drop))[..., None]), np.ones_like(X))


def cloth(colour, across=96, px=768):
    """Even cloth for counting stitches: thread over and under thread, square and quiet, so that thin lines stay clear on it."""
    y, x = (np.mgrid[0:px * 2, 0:px * 2] + 0.5) / (px * 2) * across
    luck = chance('cloth')
    row, col = np.floor(y).astype(int), np.floor(x).astype(int)
    over = (row + col) % 2 == 0
    round_ = np.where(over, 1 - (2 * (y % 1) - 1) ** 2, 1 - (2 * (x % 1) - 1) ** 2)
    arch = np.where(over, 1 - (2 * (x % 1) - 1) ** 4, 1 - (2 * (y % 1) - 1) ** 4)
    lean = np.where(over, 0.5 - y % 1, 0.5 - x % 1)
    dye = np.where(over, luck.normal(0, 0.012, across)[row], luck.normal(0, 0.012, across)[col])
    tone = 0.87 + 0.12 * round_ * arch + 0.06 * lean + dye
    whole = np.clip(tone[..., None] * rgb(colour), 0, 1).reshape(px, 2, px, 2, 3).mean((1, 3))
    return Image.fromarray((whole * 255 + 0.5).astype('uint8'))


def pencilled(colour, seed=0):
    """A cell coloured in by hand: strokes side by side, the paper showing a little between."""
    edge = 0.035 + (cloud(0.1, seed + 1) - 0.5) * 0.028
    inside = np.clip(np.minimum(np.minimum(X, 1 - X), np.minimum(Y, 1 - Y)) / 0.012 - edge / 0.012, 0, 1)
    slope = X * 0.55 + Y
    lines = 0.5 + 0.5 * np.sin(slope * 2 * np.pi * 9 + (cloud(0.3, seed + 2) - 0.5) * 5)
    bare = np.clip(0.02 + 0.3 * (1 - lines) ** 2 + (cloud(0.05, seed + 3) - 0.5) * 0.22, 0, 1)[..., None]
    tone = 1.03 - 0.09 * lines + (cloud(0.25, seed + 4) - 0.5) * 0.08
    return small(tone[..., None] * rgb(colour) * (1 - bare) + rgb('#fffdf6') * bare, inside)


def inked(colour):
    """Black ink, brushed on: whole, a little uneven at the edge and at its pools."""
    edge = 0.04 + (cloud(0.12, 21) - 0.5) * 0.026
    inside = np.clip((np.minimum(np.minimum(X, 1 - X), np.minimum(Y, 1 - Y)) - edge) / 0.012, 0, 1)
    tone = 1.0 + (cloud(0.35, 23) - 0.45) * 0.5 + (cloud(0.02, 24) - 0.5) * 0.12
    return small(tone[..., None] * rgb(colour), inside * 0.97)


def pencil_cross(colour, thick=0.038):
    cover = np.zeros_like(X)
    for (x0, y0), (x1, y1), seed in (((0.29, 0.27), (0.73, 0.74), 1), ((0.72, 0.28), (0.27, 0.72), 2)):
        length = np.hypot(x1 - x0, y1 - y0)
        t = np.clip(((X - x0) * (x1 - x0) + (Y - y0) * (y1 - y0)) / length**2, 0, 1)
        far = np.hypot(X - x0 - t * (x1 - x0), Y - y0 - t * (y1 - y0) - 0.02 * np.sin(t * 3))
        cover = np.maximum(cover, np.clip((thick - far) / 0.014, 0, 1) * (0.72 + 0.28 * np.sin(t * 2.6)))
    return small(np.ones((*X.shape, 3)) * rgb(colour), cover * np.clip(1.15 - cloud(0.018, 9) * 0.55, 0, 1))


def drawn(s, name, picture, about, px=PX):
    if s.wants(name):
        save(picture(), s.folder / f'{name}.webp', art.quality if px == PX else 60)
    s.file(name, about, (px, px))


ABOUT = {
    'fill': 'A cell the player has filled: one whole cell, from edge to edge',
    'cross': 'The mark on a cell that stays empty: quiet, and nothing like the filled one',
}


def colour_about(name):
    return f'{"An" if name[0] in "aeiou" else "A"} {name} cell of the picture, once it is solved'


for s in art.skins(
    mosaic=dict(name='Mosaic', show=['colour-orange', 'colour-teal', 'fill'],
                colors={'table': '#2f4a48', 'ink': '#f6f1e6', 'mark': '#e08a1e', 'last': '#d98a2b', 'good': '#7fb98a', 'bad': '#b3271c', 'heart': '#f08a78', 'board': '#e9e2d3', 'number': '#2c3440', 'cell': '#cfc7b7', 'line': '#7d7565', 'band': '#d9a54a55', 'key': '#f3ecdd', 'key-ink': '#2c3440'}),
    stitch=dict(name='Cross-stitch', show=['colour-red', 'colour-blue', 'fill'],
                colors={'table': '#5b3a28', 'ink': '#fbf3e4', 'mark': '#d2691e', 'last': '#d98a2b', 'good': '#7fb98a', 'bad': '#b3271c', 'heart': '#f29a86', 'board': '#efe6d2', 'number': '#3b2c50', 'cell': '#fffaf055', 'line': '#a08c6a', 'band': '#c98a5b42', 'key': '#f3e9d6', 'key-ink': '#3b2c50'}),
    paper=dict(name='Paper and pencil', show=['colour-green', 'colour-yellow', 'fill'],
               colors={'table': '#34435e', 'ink': '#f4f1e8', 'mark': '#d97a12', 'last': '#d98a2b', 'good': '#74b483', 'bad': '#c02a1c', 'heart': '#f0907e', 'board': '#f7f1e2', 'number': '#23262e', 'cell': '#fffdf6', 'line': '#7f8794', 'band': '#f2c14e52', 'key': '#f7f1e2', 'key-ink': '#23262e'}),
):
    if s.id == 'mosaic':
        s.sprite('fill', lambda: tile(0.93, 0.93, 0.13, glaze('#2f3f58'), 0.09, 0.055), ABOUT['fill'], px=PX)
        drawn(s, 'cross', lambda: pencil_cross('#7d7363'), ABOUT['cross'])
        for name, colour in COLOURS.items():
            s.sprite(f'colour-{name}', lambda: tile(0.94, 0.94, 0.13, glaze(colour), 0.09, 0.055), colour_about(name), px=PX)
        s.picture('board', lambda: sheet(8, 8, clay('#ece5d6')), 'The slab under the numbers and the cells: it is cut to the shape of the puzzle, so keep it even', px=800, quality=60)
        s.picture('table', lambda: sheet(8, 8, painted('#2f4a48')), 'What lies behind everything, from above: keep it even', px=900, quality=92)
    elif s.id == 'stitch':
        drawn(s, 'fill', lambda: stitch('#4a3866'), ABOUT['fill'])
        drawn(s, 'cross', lambda: pencil_cross('#7189b3', 0.046), ABOUT['cross'])
        for n, (name, colour) in enumerate(COLOURS.items()):
            drawn(s, f'colour-{name}', lambda: stitch(colour, n), colour_about(name))
        drawn(s, 'board', lambda: cloth('#f8efdb'), 'The cloth under the numbers and the cells: it is cut to the shape of the puzzle, so keep it even', px=768)
        s.picture('table', lambda: plank(8, 8, walnut(), 0.2, strips=5), 'What lies behind everything, from above: keep it even', px=1000, quality=60)
    else:
        drawn(s, 'fill', lambda: inked('#2a2f3d'), ABOUT['fill'])
        drawn(s, 'cross', lambda: pencil_cross('#7b7f88'), ABOUT['cross'])
        for n, (name, colour) in enumerate(COLOURS.items()):
            drawn(s, f'colour-{name}', lambda: pencilled(colour, n * 7), colour_about(name))
        s.picture('board', lambda: sheet(8, 8, paper('#f7f1e2')), 'The sheet under the numbers and the cells: it is cut to the shape of the puzzle, so keep it even', px=800, quality=60)
        s.picture('table', lambda: sheet(8, 8, paper('#34435e')), 'What lies behind everything, from above: keep it even', px=900, quality=92)


def scene():
    """A fox in the making: most of it lies, some tiles wait beside the board."""
    source = (HERE / 'pictures.ts').read_text()
    letters = dict(re.findall(r"(\w): '(\w+)'", (HERE / 'colours.ts').read_text()))
    ground, rows = re.search(r"\['Fox', '(\w)', '([^']+)'\]", source).groups()
    rows = rows.split()
    n = len(rows)
    glazes = {name: glaze(colour) for name, colour in COLOURS.items()}
    slab_ = tile(n + 3.6, n + 3.6, 0.34, sandstone('#e9e2d3'), 0.3, 0.06)
    bed = inlay(tile(n + 0.12, n + 0.12, 0.05, clay('#cfc7b7'), 0.03, 0.01), grid(n, n, 0.02), ink('#8d8474'))
    things = [place(slab_, -1.4, 1.4, -0.34), place(bed, 0, 0, -0.035)]
    runs = lambda line: [len(run) for run in ''.join('#' if one.islower() else ' ' for one in line).split()]
    figure_ = lambda run: extrude(letter(str(run), 0.52, 'sans'), 0.012, ink('#2c3440'), 0.002)
    for k, row in enumerate(rows):
        for m, run in enumerate(reversed(runs(row))):
            things.append(place(figure_(run), -n / 2 - 0.55 - m * 0.72, n / 2 - k - 0.5, 0.0))
        for m, run in enumerate(reversed(runs(''.join(one[k] for one in rows)))):
            things.append(place(figure_(run), k - n / 2 + 0.5, n / 2 + 0.55 + m * 0.74, 0.0))
    luck = chance('fox', 4)
    kinds = {name: tile(0.93, 0.93, 0.17, glazes[name], 0.09, 0.055) for name in COLOURS}
    for k, row in enumerate(rows):
        for m, one in enumerate(row):
            # The lower right is still to do; what the numbers leave empty stays bare.
            if one.islower() and m + k <= 13:
                things.append(place(kinds[letters[one]], *at(m, k, n, n), 0.015, turn=luck.uniform(-1.6, 1.6)))
    for x, y, turn, name in ((6.6, -0.6, 24, 'orange'), (7.5, -1.9, -17, 'orange'), (6.5, -2.9, 8, 'orange'), (7.9, -3.7, 41, 'black'), (6.8, 1.2, -32, 'orange'), (8.0, 0.4, 12, 'orange')):
        things.append(place(kinds[name], x, y, -0.34, turn=turn))
    return things


art.cover(scene, look=(0.1, 0.5, 0), distance=26, height=54, turn=16, lens=60, fstop=9, focus=(0, 0, 0), table=painted('#2f4a48'))


def tiles():
    """A small heart of tiles."""
    rows = ('.r.r.', 'rrrrr', 'rrrrr', '.rrr.', '..r..')
    things = [tile(5.5, 5.5, 0.2, sandstone('#e9e2d3'), 0.5, 0.06)]
    red, pale = (tile(0.94, 0.94, 0.17, glaze(colour), 0.09, 0.04) for colour in ('#d2452f', '#33445c'))
    return [place(things[0], 0, 0, -0.2)] + [place(red if one == 'r' else pale, *at(m, k, 5, 5)) for k, row in enumerate(rows) for m, one in enumerate(row)]


art.icon(tiles, look=(0, 0, 0), distance=14.6, height=78, turn=0, lens=85, fstop=16, table=painted('#2f4a48'))
