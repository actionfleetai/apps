"""Draws the tiles, the tables and the cover of Mahjong:
blender/run games/mahjong/art.py [bamboo/* bright/tile cover …] [--draft]

Run art.mjs first: it draws the 42 faces, which the page lays over the one blank
`tile`. A tile is 1 wide and 1.36 long. It is seen a little from its near side, so
that SIDE of that shows below it: the same numbers as in style.css."""
import subprocess
import tempfile

import bpy
from mathutils import Matrix
from PIL import Image

from cupboard import *
from workshop import studio
from workshop.nodes import Graph

art = Art(__file__, quality=94)
WIDE, LONG, HIGH, SIDE = 1, 1.36, 0.62, 0.17
# What the picture of a tile holds around its face: a little left and above, its side and its shadow right and below.
LEFT, RIGHT, ABOVE, BELOW = 0.06, 0.16, 0.06, 0.32
SIZE = (LEFT + WIDE + RIGHT, ABOVE + LONG + BELOW)


def blank(top, base, seed=0, over=False):
    """A bare tile, its face up or, turned over, its back."""
    w, d, foot = WIDE - 0.014, LONG - 0.014, HIGH * 0.42
    low, high, share = (top, base, HIGH - foot) if over else (base, top, foot)
    lower = slab(rect(w, d, 0.1), share, low, 0.012, foot=0.05, seed=seed, grain='x')
    upper = slab(rect(w, d, 0.1), HIGH - share, high, 0.055, foot=0.012, seed=seed + 1, grain='y')
    return join(lower, place(upper, 0, 0, share))


def leaning(thing):
    """As from its near side: what is high moves up."""
    thing = join(thing)
    lean = Matrix.Identity(4)
    lean[1][2] = SIDE / HIGH
    thing.data.transform(lean)
    return thing


NAMES = [f'{n} of {suit}' for suit in ('dots', 'bamboo', 'characters') for n in range(1, 10)]
NAMES += ['East wind', 'South wind', 'West wind', 'North wind', 'Red dragon', 'Green dragon', 'White dragon', 'Plum', 'Orchid', 'Chrysanthemum', 'Lotus', 'Spring', 'Summer', 'Autumn', 'Winter']
BONE, STICK, BAIZE = ivory('#f8e3b6'), pine(0.3), felt('#1d4a3c')

for s in art.skins(
    bamboo=dict(
        name='Bone and bamboo', show=['sample-1', 'sample-2'], samples=(32, 14), top=BONE, base=STICK, cloth=BAIZE,
        colors={'table': '#1c473a', 'ink': '#f6eeda', 'mark': '#ffcb5c', 'on-mark': '#2a2010', 'last': '#ff9a62', 'good': '#a4dd92', 'bad': '#ff9c88', 'tile': '#f3e8cf', 'tile-ink': '#2a2418'},
    ),
    bright=dict(
        name='Bright', show=['sample-1', 'sample-2'], samples=(5, 32), top=enamel('#fffaf0'), base=enamel('#ee7a5c'), cloth=felt('#bcdbe6'),
        colors={'table': '#bcdbe6', 'ink': '#16324a', 'mark': '#7a2a9c', 'on-mark': '#ffffff', 'last': '#b0400f', 'good': '#0f6644', 'bad': '#a3221a', 'tile': '#fdf8ee', 'tile-ink': '#16324a'},
    ),
):
    middle = ((RIGHT - LEFT) / 2, SIDE - (BELOW - ABOVE) / 2)
    for name, over, about in (('tile', False, 'A blank tile, face up'), ('back', True, 'A tile face down')):
        s.sprite(name, lambda: leaning(blank(s.top, s.base, 3, over)), f'{about}, with its near side and its shadow. Its upper side, 1 wide and 1.36 high, begins 0.06 from the left and from the top',
                 size=SIZE, px=132, shadow=0.75, middle=middle, samples=128)
    if s.wants('table'):
        picture = studio.shoot(plank(31, 31, s.cloth, 1, edge=0, corner=0), (30, 30), (1000, 1000), shadow=0, samples=32)
        # Calm, and of the very colour that the page has while this one loads.
        mean, colour = picture[..., :3].mean((0, 1)), np.array([int(s.words['colors']['table'][k : k + 2], 16) / 255 for k in (1, 3, 5)])
        save(colour + (picture[..., :3] - mean) * 0.45, s.folder / 'table.webp', 76)
    s.file('table', 'What lies behind everything, from above. It is cut to the shape of the screen, so keep it even', (1000, 1000))
    for n, name in enumerate(NAMES, 1):
        s.file(f'face-{n}', f'{name}: only what is on the tile. The same outline as the tile’s upper side, edge to edge', (132, 180))
    for n, face in enumerate(s.samples, 1):
        if s.wants(f'sample-{n}'):
            whole, on = (Image.open(s.folder / f'{name}.webp').convert('RGBA') for name in ('tile', f'face-{face}'))
            whole.alpha_composite(on, (8, 8))
            save(whole, s.folder / f'sample-{n}.webp', 84)
        s.file(f'sample-{n}', 'A whole tile, only for the list of skins', (161, 230))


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


def tiles_of(wanted):
    """Whole tiles with these faces, each with its foot on z = 0."""
    folder = Path(tempfile.mkdtemp(prefix='faces-'))
    subprocess.run(['node', str(Path(__file__).with_name('art.mjs')), 'bamboo', f'--large={folder}'], check=True)
    body = blank(BONE, STICK, 3)
    return {face: join(body, place(sheet(WIDE, LONG, BONE, 0.1, 0.001, face=painted_on(folder / f'face-{face}.png')), 0, 0, HIGH + 0.0008)) for face in wanted}


def row(tiles, faces, x, y, turn=0.0, tilt=0.0, gap=1.01, seed=0):
    """Tiles side by side from (x, y) on, lying, or with `tilt` leaning back as on a rack."""
    a = math.radians(turn)
    out = []
    for n, face in enumerate(faces):
        wild = chance(seed, n).uniform(-1, 1, 2)
        along, off = n * gap, wild[0] * 0.02
        at_x, at_y = x + along * math.cos(a) - off * math.sin(a), y + along * math.sin(a) + off * math.cos(a)
        out.append(lay(tiles[face], at_x, at_y, 0, turn + wild[1] * 0.8, tilt) if tilt else place(tiles[face], at_x, at_y, 0, turn + wild[1] * 0.8))
    return out


def scene():
    """The last tile of a hand has just come: three red dragons, before the wall and what was thrown away."""
    tiles = tiles_of([1, 5, 9, 10, 12, 13, 14, 18, 21, 24, 28, 30, 32, 33, 34, 3, 16, 26])
    back = blank(BONE, STICK, 11, over=True)
    wall = [place(back, -6.2 + n * 1.01 + chance(5, n, z).uniform(-0.02, 0.02), 5.3, z * HIGH, 0) for n in range(14) for z in range(2) if not (n > 9 and z)]
    thrown = [(-3.3, 2.7, 12, 9), (-1.7, 3.1, -16, 28), (0.0, 2.5, 7, 18), (1.7, 3.0, 24, 3), (3.4, 2.4, -9, 33), (-4.6, 1.2, -21, 26), (4.9, 3.3, 14, 16), (-2.2, 1.2, 5, 5), (3.0, 0.9, 17, 30)]
    hand = row(tiles, [12, 13, 14, 1, 1], -3.9, -2.3, tilt=-66, seed=2)
    pung = [place(tiles[32], x, y, 0, turn) for x, y, turn in ((1.62, -1.75, -5), (2.68, -1.85, -3), (3.75, -1.9, -8))]
    return wall + hand + pung + [place(tiles[face], x, y, 0, turn) for x, y, turn, face in thrown]


art.cover(scene, quality=84, table=BAIZE, look=(-0.1, 0.5, 0.3), distance=23.8, height=38, turn=4, power=0.95, light=62, fstop=5, focus=(0.6, -1.9, 0.6), samples=96)
art.icon(lambda: (lambda t: [place(t[32], -0.35, 0.1, 0, 8), place(t[1], 0.95, 0.75, 0, -14), place(t[14], 0.75, -0.85, 0, -9)])(tiles_of([1, 14, 32])), table=BAIZE, look=(0.2, -0.05, 0.3), distance=7.6, height=62, turn=6, power=0.92, fstop=11, samples=64)
