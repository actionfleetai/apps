"""Draws the pictures of Light Up: blender/run games/light-up/art.py [night/* cover …] [--draft]

Every part fills one cell, but the walls: they are drawn 1.5 cells wide with the
wall in the middle, for the shadow they throw. A floor tile comes twice, `floor-1`
in the dark and `lit-1` under a lamp, from one picture, so that light can fade in."""
import bpy
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from cupboard import *
from workshop import studio
from workshop.nodes import Graph

art = Art(__file__, quality=80)
PX = 144
WALL = 1.5


# ---------- by hand ----------


def rgb(colour):
    return np.array([int(colour[k : k + 2], 16) / 255 for k in (1, 3, 5)])


def noise(px, size, seed):
    """A field from 0 to 1 whose blots are about `size` points across."""
    n = max(2, round(px / size)) + 1
    return np.asarray(Image.fromarray(chance('noise', seed).random((n, n)).astype('f')).resize((px, px), Image.BICUBIC))


def cover(px, draw, fine=6):
    """How much of each point is covered by what `draw(canvas, scale)` puts in white; a scale is a cell."""
    image = Image.new('L', (px * fine, px * fine), 0)
    draw(ImageDraw.Draw(image), px * fine)
    return np.asarray(image.resize((px, px), Image.BOX)) / 255


def one_colour(colour, alpha):
    return np.concatenate([np.broadcast_to(rgb(colour), (*alpha.shape, 3)), np.clip(alpha, 0, 1)[..., None]], 2)


def over(top, below):
    """One picture with alpha laid on another."""
    a, b = top[..., 3:], below[..., 3:]
    whole = a + b * (1 - a)
    return np.concatenate([(top[..., :3] * a + below[..., :3] * b * (1 - a)) / np.maximum(whole, 1e-6), whole], 2)


def strokes(lines, width, seed, wander=0.012, px=PX):
    """Lines drawn by hand, in cells from the top left: a little uneven, thinner at their ends."""
    def draw(canvas, scale):
        for n, points in enumerate(lines):
            luck = chance('stroke', seed, n)
            points = np.asarray(points, float)
            t = np.linspace(0, len(points) - 1, 90)
            way = np.column_stack([np.interp(t, range(len(points)), points[:, k]) for k in (0, 1)])
            s = np.linspace(0, 1, 90)
            way += np.column_stack([np.sin(s * a + b) for a, b in luck.uniform(2, 7, (2, 2))]) * wander
            for (x, y), k in zip(way, s):
                r = width / 2 * (0.72 + 0.34 * np.sin(np.pi * min(1, k * 1.15 + 0.12)))
                canvas.ellipse([(x - r) * scale, (y - r) * scale, (x + r) * scale, (y + r) * scale], fill=255)
    return cover(px, draw)


CROSS = [[(0.33, 0.34), (0.67, 0.67)], [(0.66, 0.33), (0.34, 0.68)]]


def soft(alpha, by):
    return np.asarray(Image.fromarray((np.clip(alpha, 0, 1) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(by))) / 255


def halo(colour, strong, px=160):
    """Light round a lamp, two cells across: gone before the edge."""
    y, x = (np.mgrid[0:px, 0:px] + 0.5) / px * 2 - 1
    r = np.clip(np.hypot(x, y), 0, 1)
    return one_colour(colour, strong * (1 - r) ** 2 * (1 + 2 * r))


# ---------- things ----------


def glowing(middle, rim, strong):
    """Glass or paper with a flame behind it: brightest where one looks straight in."""
    mat = bpy.data.materials.new('glowing')
    mat.use_nodes = True
    mat.use_fake_user = True
    g = Graph(mat.node_tree)
    facing = g.node('ShaderNodeLayerWeight', {'Blend': 0.45}, out='Facing')
    colour = g.mix(middle, rim, facing)
    light = g.node('ShaderNodeEmission', {'Color': colour, 'Strength': strong}, out='Emission')
    skin = g.surface(colour, 0.35, coat=0.6, coat_rough=0.08)
    g.node('ShaderNodeOutputMaterial', {'Surface': g.node('ShaderNodeAddShader', {0: light, 1: skin})})
    return mat


def brass_lamp(strong=1.1, middle='#fff6d2', rim='#ffb347', ring=True):
    """A chamber lamp: a brass dish to carry it by, and a globe of glass."""
    dish = lathe([(0, 0), (0.28, 0), (0.36, 0.05, 0.02), (0.375, 0.085, 0.012), (0.345, 0.085, 0.012), (0.27, 0.03, 0.02), (0, 0.03)], brass(0.8))
    # From straight above, the hole of a ring holds only its own shadow: a black dot. There it is a plate for the thumb.
    handle = lathe([(0.092, 0.03, 0.01), (0.132, 0.03, 0.01), (0.132, 0.06, 0.01), (0.092, 0.06, 0.01), (0.092, 0.03, 0.01)], brass(0.4)) if ring else lathe([(0, 0.03), (0.13, 0.03), (0.13, 0.07, 0.015), (0.1, 0.07, 0.015), (0.085, 0.05, 0.015), (0, 0.05)], brass(0.8))
    # Something dark round the light, so that it is seen on a floor as bright as itself.
    collar = lathe([(0, 0.02), (0.235, 0.02), (0.235, 0.07, 0.02), (0.2, 0.12, 0.02), (0, 0.12)], lacquer('#4a2610'), seed=3)
    globe = sphere(0.195, glowing(middle, rim, strong))
    return [dish, place(handle, 0.342, -0.342), collar, place(globe, z=0.09)]


def paper_lantern(strong=0.62):
    """A round garden lantern: red paper on hoops of cane, brightest over the candle, with a thin brass ring round its open top."""
    flat, wide, middle = 0.72, 0.385, 0.385 * 0.72
    paper_ = sphere(wide, glowing('#ff8f40', '#a80f0a', strong))
    paper_.scale[2] = flat
    hoops = []
    for k in range(1, 5):
        # They lie flat, one above the other: from the top, rings within rings, where a pumpkin has spokes.
        a = math.radians(18 * k - 6)
        r, z = wide * math.cos(a), middle + wide * flat * math.sin(a)
        hoops.append(lathe([(r - 0.003, z - 0.008), (r + 0.005, z - 0.008), (r + 0.005, z + 0.008), (r - 0.003, z + 0.008), (r - 0.003, z - 0.008)], lacquer('#8e1d10')))
    foot = lathe([(wide - 0.02, middle - 0.03), (wide + 0.012, middle - 0.03), (wide + 0.012, middle + 0.03, 0.01), (wide - 0.02, middle + 0.03, 0.01), (wide - 0.02, middle - 0.03)], lacquer('#7c120c'))
    top = middle + wide * flat
    rim = lathe([(0.125, top - 0.04), (0.15, top - 0.04), (0.15, top + 0.02, 0.008), (0.125, top + 0.02, 0.008), (0.125, top - 0.04)], brass(0.3))
    flame = place(sphere(0.11, glowing('#fffbe6', '#ffc85a', 1.3)), z=top - 0.13)
    return [paper_, *hoops, foot, rim, flame]


def block(number, stone_, sign, high=0.34):
    """A wall of plaster, square to its neighbours, with its number let in."""
    body = rounded_box(0.985, 0.985, high, 0.045, stone_, seed=f'wall{number}')
    return body if number is None else inlay(body, letter(number, 0.6, 'sans').bolder(0.012), sign)


def leaves(seed):
    """A clipped box hedge."""
    luck = chance('hedge', seed)
    greens = [pebble_shape(0.13, 0.085, 0.03, glaze(c), seed=k, wobble=0.05) for k, c in enumerate(('#4f8246', '#5e9350', '#43743f', '#73a35a'))]
    out = [place(rounded_box(0.985, 0.985, 0.34, 0.05, felt('#2b4f2f')), z=0)]
    for k in range(620):
        x, y = luck.uniform(-0.465, 0.465, 2)
        edge = max(abs(x), abs(y))
        z = 0.355 - max(0, edge - 0.38) * 0.9
        out.append(place(greens[k % 4], x, y, z + luck.uniform(-0.015, 0.02), turn=luck.uniform(0, 360), tilt=luck.uniform(-38, 38), roll=luck.uniform(-38, 38)))
    return out


def hedge(number):
    things = leaves(number)
    if number is None:
        return things
    plate = inlay(disc(0.36, 0.05, enamel('#f3ead2'), edge=0.02, rim=0.03), letter(number, 0.5, 'serif').bolder(0.016), enamel('#23301f'))
    return things + [place(plate, z=0.4)]


def tiles(thing, dark, bright, calm):
    """The same tile by night and by lamplight. `calm` is how much of its grain is left: it lies under signs that have to be read."""
    picture = studio.shoot(thing, (1, 1), (PX, PX), shadow=0, samples=48)[..., :3]
    picture = picture.mean((0, 1)) * (1 - calm) + picture * calm
    grey = picture.mean(2, keepdims=True)
    night = (grey * 0.62 + picture * 0.38) * rgb(dark) * 1.5
    return night, np.clip(picture * rgb(bright) * 1.42, 0, 1) ** 0.86


# ---------- the drawing ----------


def washed(colour, seed, strong, px=PX):
    """Watercolour on paper: uneven, and it stands in the grain."""
    paper_ = rgb('#f5eedd') * (0.975 + 0.04 * noise(px, 2.5, f'{seed}/grain'))[..., None]
    much = strong * (0.8 + 0.24 * noise(px, 40, f'{seed}/pool') + 0.1 * noise(px, 6, f'{seed}/fine'))[..., None]
    return paper_ * (1 - much) + paper_ * rgb(colour) * much


def ruled_edge(picture, colour, much):
    """The faint squares of the paper: each tile has its upper and its left line."""
    line_ = np.zeros(picture.shape[:2])
    line_[:2], line_[:, :2] = much, much
    return picture * (1 - line_[..., None]) + rgb(colour) * line_[..., None]


def inked_wall(number):
    """Walls as an architect fills them in: solid ink. The number is left out of it."""
    px = round(PX * WALL)
    m = (1 - 1 / WALL) / 2
    solid = cover(px, lambda c, s: c.rectangle([m * s, m * s, (1 - m) * s, (1 - m) * s], fill=255))
    ink_ = rgb('#2b3140') * (0.9 + 0.2 * noise(px, 14, f'ink{number}') + 0.08 * noise(px, 3, f'fine{number}'))[..., None]
    if number is not None:
        def sign(canvas, scale):
            for loop in letter(number, 0.64 / WALL, 'serif').bolder(0.008).loops:
                points = [((x + 0.5) * scale, (0.5 - y) * scale) for x, y in loop]
                inside = canvas._image.getpixel((min(scale - 1, int(points[0][0])), min(scale - 1, int(points[0][1]))))
                canvas.polygon(points, fill=0 if inside else 255)
        left = cover(px, sign)[..., None]
        ink_ = ink_ * (1 - left) + rgb('#fbf5e6') * left
    return np.concatenate([ink_, solid[..., None]], 2)


def drawn_lamp():
    """A lamp as an architect draws it in a hurry: a bulb, its cap and some rays."""
    rays = [[(0.5 + math.cos(a) * r, 0.45 - math.sin(a) * r) for r in (0.32, 0.41)] for a in np.radians(range(-36, 217, 42))]
    turn = np.radians(np.linspace(-62, 242, 40))
    glass = [[(0.5 + math.cos(a) * 0.235, 0.45 - math.sin(a) * 0.235) for a in turn]]
    cap = [[(0.39, y), (0.61, y)] for y in (0.69, 0.76, 0.83)]
    body = cover(PX, lambda c, s: c.ellipse([0.27 * s, 0.22 * s, 0.73 * s, 0.68 * s], fill=255))
    fill = one_colour('#ffe07a', body)
    shine = one_colour('#fff8dc', cover(PX, lambda c, s: c.ellipse([0.35 * s, 0.29 * s, 0.5 * s, 0.42 * s], fill=255)) * 0.9)
    lines = np.maximum(np.maximum(strokes(glass, 0.055, 'glass', 0.005), strokes(rays, 0.05, 'rays', 0.004)), strokes(cap, 0.055, 'cap', 0.004))
    return over(one_colour('#a63b16', lines), over(shine, fill))


def built_frame(material, px=600):
    """The outer wall from above, a tenth of the picture wide."""
    picture = studio.shoot(frame(8, 8, 1, material, high=0.3, round=0.2), (10, 10), (px, px), shadow=0, samples=32)
    inside = slice(px // 10 + 1, px - px // 10 - 1)
    picture[inside, inside] = 0
    return picture


def drawn_frame(px=600):
    whole = np.concatenate([np.broadcast_to(rgb('#2b3140'), (px, px, 3)), np.ones((px, px, 1))], 2)
    whole[px // 10 : -px // 10, px // 10 : -px // 10] = 0
    return whole


# ---------- the skins ----------


def parquet(n):
    return plank(1.01, 1.01, oak(0.1), 0.1, strips=4, seed=f'floor{n}', grain='x' if n % 2 else 'y')


def strips(picture, n):
    """The four strips of a square of parquet, each of its own piece of wood, with a dark joint between."""
    along = np.arange(PX) * 4 // PX
    tone = chance('strips', n).uniform(0.93, 1.05, 4)[along]
    tone[1:][np.diff(along) > 0] *= 0.8
    tone[-1] *= 0.8
    rows_ = np.broadcast_to(tone[:, None], (PX, PX))
    picture = picture * (rows_ if n % 2 else rows_.T)[..., None]
    end = np.ones((PX, PX))
    end[(slice(None), -1) if n % 2 else -1] = 0.86
    return picture * end[..., None]


def lawn(n):
    """Mown to and fro: one way is lighter than the other."""
    return plank(1.02, 1.02, felt('#8f9a62' if n % 2 else '#7f8c55'), 0.1, 0, 0, seed=f'lawn{n}')


ABOUT = {
    'floor': 'The floor in the dark. 1 and 3, and 2 and 4, lie side by side like the squares of a chessboard',
    'lit': 'The same tile of floor under a lamp',
    'wall': 'A wall that says nothing, one and a half cells wide with its shadow',
}

for s in art.skins(
    night=dict(
        name='House at night', show=['lamp', 'wall-2'],
        tile=parquet, dark='#39436e', bright='#ffdca4', calm=0.42, from_=['tops/night'],
        wall=lambda n: block(n, painted('#5b678c'), enamel('#ffe6ab')), lamp=lambda: brass_lamp(ring=False),
        cross=lambda: over(one_colour('#e4e9fa', strokes(CROSS, 0.085, 'night')), one_colour('#141a2c', soft(strokes(CROSS, 0.15, 'night'), 2.5) * 0.75)),
        frame=lambda: built_frame(painted('#6b779c')), glow=('#ffdf96', 0.7),
        colors={'table': '#171e35', 'ink': '#f1ecdd', 'mark': '#ffc65a', 'mark-edge': '#171e35', 'last': '#9fc3ff', 'good': '#9ad58f', 'bad': '#ff8d76', 'alarm': '#ff4b3a', 'alarm-ink': '#ffffff', 'met': '#a9f0a0', 'met-edge': '#2a3352', 'chip': '#39436a', 'key': '#f2dfb4', 'key-ink': '#2a2230'},
    ),
    garden=dict(
        name='Garden lanterns', show=['lamp', 'wall-2'],
        tile=lawn, dark='#2f4f64', bright='#ffce86', calm=0.8, from_=['tops/sand'],
        wall=hedge, lamp=paper_lantern, cross=None,
        frame=lambda: built_frame(terracotta()), glow=('#ffd27a', 0.65),
        colors={'table': '#d7c19b', 'ink': '#2c2a20', 'mark': '#9a4a08', 'mark-edge': '#fff3cf', 'last': '#2d6f9f', 'good': '#2f7a45', 'bad': '#b3301c', 'alarm': '#c9201a', 'alarm-ink': '#ffffff', 'met': '#dcff9c', 'met-edge': '#1d4a26', 'chip': '#2b5048', 'key': '#35543a', 'key-ink': '#fbf5e2'},
    ),
    drawing=dict(
        name='Drawing', show=['lamp', 'wall-2'],
        tile=None, from_=['tops/walnut'],
        wall=inked_wall, lamp=drawn_lamp, cross=lambda: one_colour('#3a5fae', strokes(CROSS, 0.065, 'pencil') * (0.7 + 0.3 * noise(PX, 3, 'pencil'))),
        frame=drawn_frame, glow=('#ffb62e', 0.45),
        colors={'table': '#5b3e26', 'ink': '#f7f1e2', 'mark': '#ffc65a', 'mark-edge': '#2b3140', 'last': '#5aa0e0', 'good': '#9ad58f', 'bad': '#ff9d86', 'alarm': '#d5281c', 'alarm-ink': '#ffffff', 'met': '#8fe08a', 'met-edge': '#2b3140', 'chip': '#b9c1d3', 'key': '#f5eedd', 'key-ink': '#2b3140'},
    ),
):
    for n in range(1, 5):
        if any(s.wants(f'{kind}-{n}') for kind in ('floor', 'lit')):
            if s.tile:
                night, day = tiles(s.tile(n), s.dark, s.bright, s.calm)
                if s.id == 'night':
                    night, day = strips(night, n), strips(day, n)
            else:
                night, day = (ruled_edge(washed(colour, f'{colour}{n}', strong + (0.05 if n % 2 else 0)), '#5c6c8c', 0.3) for colour, strong in (('#6f85b5', 0.62), ('#ffce54', 0.7)))
            save(night, s.folder / f'floor-{n}.webp', 78)
            save(day, s.folder / f'lit-{n}.webp', 78)
        for kind in ('floor', 'lit'):
            s.file(f'{kind}-{n}', ABOUT[kind], (PX, PX))
    for number in (None, 0, 1, 2, 3, 4):
        name = 'wall' if number is None else f'wall-{number}'
        about = ABOUT['wall'] if number is None else f'A wall that wants {number} lamp{"" if number == 1 else "s"} beside it'
        if s.id == 'drawing':
            if s.wants(name):
                save(s.wall(number), s.folder / f'{name}.webp')
            s.file(name, about, (round(PX * WALL),) * 2)
        else:
            s.sprite(name, lambda: s.wall(number), about, (WALL, WALL), PX, shadow=0.95)
    if s.id == 'drawing':
        if s.wants('lamp'):
            save(s.lamp(), s.folder / 'lamp.webp', 86)
        s.file('lamp', 'A lamp, from above', (PX, PX))
    else:
        s.sprite('lamp', s.lamp, 'A lamp, from above', px=192, samples=128)
    if s.id == 'garden':
        twig = lathe([(0, 0), (0.038, 0.01), (0.046, 0.25), (0.036, 0.5), (0.04, 0.6), (0, 0.61)], maple(0.0))
        s.sprite('cross', [lay(twig, 0, 0, 0.0, 45), lay(twig, 0, 0, 0.05, -48)], 'What marks a cell without a lamp: small and quiet', px=PX)
    else:
        if s.wants('cross'):
            save(s.cross(), s.folder / 'cross.webp', 86)
        s.file('cross', 'What marks a cell without a lamp: small and quiet', (PX, PX))
    if s.wants('frame'):
        save(s.frame(), s.folder / 'frame.webp')
    s.file('frame', 'The outer wall, a tenth of the picture wide, with nothing inside: its corners stay, its sides are drawn out', (600, 600))
    if s.wants('glow'):
        save(halo(*s.glow), s.folder / 'glow.webp', 86)
    s.file('glow', 'Light round a lamp, two cells across, under the lamp and the walls', (160, 160))


# ---------- the start screen ----------

# A floor all lit: `*` is a lamp, `#` a wall that says nothing.
HOUSE = ['*.#2*1.', '...*...', '.*.#.#*', '1.*...1', '*#.1.*.', '...*...', '.0.1#.*']


def set_out(rows, strong):
    """A model of the house, its lamps lit."""
    n, m = len(rows[0]), len(rows)
    walls = {None: None} | {k: None for k in range(5)}
    lamp = brass_lamp(strong, '#ffc873', '#ff8f2e')
    things = [frame(n, m, 0.3, painted('#7f8cb8'), high=0.5, round=0.05)]
    for row, line_ in enumerate(rows):
        for col, mark in enumerate(line_):
            x, y = at(col, row, n, m)
            if mark in '.*':
                things.append(place(plank(1, 1, oak(0.1), 0.1, strips=4, seed='floor', grain='x' if (row + col) % 2 else 'y'), x, y))
            if mark == '*':
                luck = chance('lamp', row, col)
                a = luck.uniform(-60, 60)
                for part in lamp:
                    u, v, w = part.location
                    c, d = math.cos(math.radians(a)), math.sin(math.radians(a))
                    things.append(place(part, x + u * c - v * d, y + u * d + v * c, w, turn=a))
            if mark in '#01234':
                number = None if mark == '#' else int(mark)
                walls[number] = walls[number] or block(number, painted('#7f8cb8'), enamel('#fff0c4'), 0.5)
                things.append(place(walls[number], x, y))
    return things


NIGHT = dict(table=walnut(0.2), power=0.3, key=0.55)
art.cover(lambda: set_out(HOUSE, 15), look=(0.1, -0.55, 0), distance=17.5, height=42, turn=-22, lens=80, fstop=6, samples=110, dark=0.3, **NIGHT)
art.icon(lambda: set_out(['#..', '.*1', '...'], 15), look=(0.1, -0.05, 0.1), distance=6.6, height=56, turn=-14, fstop=14, **NIGHT)
