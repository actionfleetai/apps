"""Draws the tiles, the tables and the cover of Mahjong Solitaire:
blender/run games/mahjong-solitaire/art.py [bamboo/* porcelain/tile cover …] [--draft]

Run art.mjs first: it draws the 42 faces, which the page lays over the one
blank `tile`. A tile is 1 wide and 1.36 long. It is seen a little from the lower
right, so that its right and its near side show, and a stack of them leans up
and to the left: THICK a layer, the same number as in view.tsx."""
import subprocess
import tempfile

import bpy
from mathutils import Matrix
from PIL import Image

from cupboard import *
from workshop import studio
from workshop.nodes import Graph

# The tile is one smooth surface, which shows every step of a poor picture.
art = Art(__file__, quality=96)
WIDE, LONG, HIGH, THICK = 1, 1.36, 0.5, 0.14
# What the picture of a tile holds beside its face: left and above, and right and below for its side and its shadow.
LEFT, RIGHT = 0.1, 0.3
SIZE = (LEFT + WIDE + RIGHT, LEFT + LONG + RIGHT)


def blank(top, base, seed=0, share=0.55):
    """A bare tile: the face on a back of something else."""
    w, d, foot = WIDE - 0.012, LONG - 0.012, HIGH * share
    lower = slab(rect(w, d, 0.1), foot, base, 0.012, foot=0.05, seed=seed, grain='x')
    upper = slab(rect(w, d, 0.1), HIGH - foot, top, 0.055, foot=0.012, seed=seed + 1, grain='y')
    return join(lower, place(upper, 0, 0, foot))


def leaning(thing):
    """As from the lower right: what is high moves up and to the left."""
    thing = join(thing)
    lean = Matrix.Identity(4)
    lean[0][2], lean[1][2] = -THICK / HIGH, THICK / HIGH
    thing.data.transform(lean)
    return thing


NAMES = [f'{suit} {n}' for suit in ('Dots', 'Bamboo', 'Characters') for n in range(1, 10)]
NAMES += ['East wind', 'South wind', 'West wind', 'North wind', 'Red dragon', 'Green dragon', 'White dragon', 'Plum', 'Orchid', 'Chrysanthemum', 'Lotus', 'Spring', 'Summer', 'Autumn', 'Winter']

for s in art.skins(
    bamboo=dict(
        name='Bone and bamboo', show=['sample-1', 'sample-2'], samples=(11, 35), top=ivory('#f3e8cf'), base=pine(0.3), cloth=linen('#2d4459'),
        colors={'table': '#2b4156', 'ink': '#f4ecda', 'mark': '#ffc65a', 'last': '#e9b44c', 'good': '#8fd18a', 'bad': '#f08a76', 'shade': '#1b22306b'},
    ),
    porcelain=dict(
        name='Bold', show=['sample-1', 'sample-2'], samples=(3, 39), top=enamel('#fffaf0'), base=enamel('#a862c4'), cloth=felt('#f2c9b4'),
        colors={'table': '#f2c9b4', 'ink': '#3d2037', 'mark': '#6a2c8f', 'last': '#a4602f', 'good': '#1c7a52', 'bad': '#b3261a', 'shade': '#6a3f6e6b'},
    ),
):
    s.sprite('tile', lambda: leaning(blank(s.top, s.base, 3)), 'A blank tile with its shadow. Its face, 1 wide and 1.36 high, begins 0.1 from the left and from the top', size=SIZE, px=150, shadow=0.8,
             middle=((RIGHT - LEFT) / 2 - THICK, THICK - (RIGHT - LEFT) / 2), samples=128)
    if s.wants('table'):
        picture = studio.shoot(plank(31, 31, s.cloth, 1, edge=0, corner=0), (30, 30), (1000, 1000), shadow=0, samples=32)
        # Calm, and of the very colour that the page has while this one loads.
        middle, colour = picture[..., :3].mean((0, 1)), np.array([int(s.words['colors']['table'][k : k + 2], 16) / 255 for k in (1, 3, 5)])
        save(colour + (picture[..., :3] - middle) * 0.3, s.folder / 'table.webp', 80)
    s.file('table', 'What lies behind everything, from above. It is cut to the shape of the screen, so keep it even', (1000, 1000))
    for n, name in enumerate(NAMES, 1):
        s.file(f'face-{n}', f'{name}: only what is on the tile. The same outline as the tile’s face, edge to edge', (150, 204))
    for n, face in enumerate(s.samples, 1):
        if s.wants(f'sample-{n}'):
            whole, on = (Image.open(s.folder / f'{name}.webp').convert('RGBA') for name in ('tile', f'face-{face}'))
            whole.alpha_composite(on, (15, 15))
            save(whole, s.folder / f'sample-{n}.webp', 84)
        s.file(f'sample-{n}', 'A whole tile, only for the list of skins', (210, 264))


# ---------- the start screen ----------


def painted_on(file):
    """What is on a face, and nothing where there is nothing."""
    mat = bpy.data.materials.new('face')
    mat.use_nodes = True
    mat.use_fake_user = True
    g = Graph(mat.node_tree)
    texture = g.node('ShaderNodeTexImage', {'Vector': g.attribute('face')}, image=bpy.data.images.load(str(file)), extension='CLIP', interpolation='Cubic')
    look = g.node('ShaderNodeMixShader', {0: type(texture)(g, texture.s.node.outputs[1]), 1: g.node('ShaderNodeBsdfTransparent'), 2: g.surface(texture, 0.45, coat=0.1, coat_rough=0.3)})
    g.node('ShaderNodeOutputMaterial', {'Surface': look})
    return mat


# White on white, a stack is hard to read: the higher a tile lies, the lighter its bone.
BONE = ('#decda8', '#eadcbd', '#f3e8cf', '#fbf5e6')


def tiles_of(wanted):
    """Whole tiles with these faces: {face: one for each layer}, to be put down with `put`."""
    folder = Path(tempfile.mkdtemp(prefix='faces-'))
    subprocess.run(['node', str(Path(__file__).with_name('art.mjs')), 'bamboo', f'--large={folder}'], check=True)
    bone = [ivory(colour) for colour in BONE]
    body = [blank(one, pine(0.3), seed) for one, seed in zip(bone, (3, 11, 23, 31))]
    return {face: [(body[layer], sheet(WIDE, LONG, bone[layer], 0.1, 0.001, face=print_of)) for layer in range(len(BONE))]
            for face in wanted for print_of in [painted_on(folder / f'face-{face}.png')]}


def put(tile, x, y, layer=0, turn=0.0):
    body, face = tile[layer]
    return [place(body, x, y, layer * HIGH, turn), place(face, x, y, (layer + 1) * HIGH + 0.0008, turn)]


def scene():
    """The corner of a stack in the middle of a game, and a pair just taken."""
    tiles = tiles_of([10, 35, 1, 31, 32, 40, 23, 5, 14, 38, 18, 28, 7, 36, 19, 42, 12, 33, 37, 41, 9, 3])
    lines = [
        # layer 0: along the front, then what shows at the sides
        (0, [(-3, -2, 5), (-2, -2, 14), (-1, -2, 7), (0, -2, 19), (1, -2, 12), (2, -2, 9), (3, -2, 3), (-3.0, -1, 28), (3, -1, 18), (-3, 0, 23), (3, 0, 33), (-2, 1, 9), (3, 1, 12), (-3, 1, 5), (-3, 2, 7), (-1, 2, 19), (0, 2, 3), (1, 2, 14), (2, 2, 28), (3, 2, 9)]),
        (1, [(-2, -1, 1), (-1, -1, 23), (0, -1, 38), (1, -1, 28), (2, -1, 41), (-2, 0, 33), (-1, 0, 7), (0, 0, 9), (1, 0, 5), (2, 0, 14), (-1, 1, 12), (0, 1, 18), (1, 1, 19), (2, 1, 3)]),
        (2, [(-1, -0.5, 10), (0, -0.5, 32), (1, -0.5, 40), (-0.5, 0.5, 31), (0.5, 0.5, 42)]),
        (3, [(0, 0, 35)]),
    ]
    under = [(layer, x, y, 3) for layer, xs, ys in ((0, range(-2, 3), (-1, 0, 1)),) for x in xs for y in ys if (x, y) != (-2, 1)]
    things = [one for layer, rows in lines for x, y, face in rows for one in put(tiles[face], x * 1.004, y * LONG * 1.004, layer, chance(layer, x, y).uniform(-0.5, 0.5))]
    things += [one for layer, x, y, face in under for one in put(tiles[face], x * 1.004, y * LONG * 1.004, layer)]
    return things + put(tiles[37][2:], -2.1, -4.45, 0, 14) + put(tiles[36][2:], -0.85, -4.6, 0, -9)


art.cover(scene, quality=84, table=linen('#2d4459'), look=(0.1, -0.9, 0.7), distance=17.6, height=47, turn=16, power=0.86, light=24, fstop=6, focus=(0, -0.7, 1.8), samples=96)
art.icon(lambda: (lambda t: put(t[1][2:], -0.62, 0.45, 0, 6) + put(t[35][2:], 0.42, -0.25, 1, -7) + put(t[32], 0.6, 0.1, 0, -4))(tiles_of([1, 35, 32])), table=linen('#2d4459'), look=(0.02, 0.05, 0.4), distance=5.9, height=66, turn=8, power=0.9, fstop=11, samples=64)
