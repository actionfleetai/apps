"""Draws the pictures of Same Colours: blender/run games/same-game/art.py [shore/* cover …] [--draft]

`colour-1` to `colour-5` are the pieces, each with a shape or a pattern of its
own as well as a colour. The board is a tray with a rim 0.3 of a cell wide, one
picture for each size."""
import functools

import bpy
from mathutils import Matrix

from cupboard import *
from workshop.nodes import Graph, linear

art = Art(__file__, quality=82)
RIM = 0.3
SIZES = [(10, 10), (8, 12), (15, 10)]


@functools.lru_cache(None)
def lit(colour, rough=0.0, chalk=0.0, milk=0.0, glow=0.0, edge=-0.35):
    """Glass that lets the light in to what is inside it, or under it. `rough` is
    how frosted it is, `chalk` how pale the salt has made its face, `milk` how
    much light stays in it, `glow` the light that has gone through and gathers at the
    side away from the window: seen from above, it is what tells glass from clay. `edge` is
    how far a face must turn that way to have any, from -1 to 1."""
    bright = colour
    if glow:
        colour = shade(colour, -0.15)
    material = bpy.data.materials.new('lit')
    material.use_nodes = True
    material.use_fake_user = True
    g = Graph(material.node_tree)
    half = g.node('ShaderNodeGamma', {'Color': linear(colour), 'Gamma': 0.5})
    grain = g.noise(g.attribute('at'), 30, 3)
    look = g.surface(half, rough, clear=1.0, ior=1.45, coat=0.2, coat_rough=0.2, **({'normal': g.bump(grain, 0.006)} if rough else {}))
    held = g.node('ShaderNodeBsdfTranslucent', {'Color': colour}, out='BSDF')
    look = g.node('ShaderNodeMixShader', {0: milk, 1: look, 2: held})
    dust = g.node('ShaderNodeBsdfDiffuse', {'Color': blend(colour, '#ffffff', 0.4)}, out='BSDF')
    look = g.node('ShaderNodeMixShader', {0: grain * 2 * chalk, 1: look, 2: dust})
    if glow:
        x, y, _ = g.split(g.node('ShaderNodeNewGeometry', out='Normal'))
        far = g.smooth((x - y) * 0.7, edge, 0.98)
        look = g.node('ShaderNodeAddShader', {0: look, 1: g.node('ShaderNodeEmission', {'Color': blend(bright, '#ffffff', 0.12), 'Strength': far * glow}, out='Emission')})
    # As through a lens: most of the light falls in the middle, and the rim throws the shadow.
    slant = g.smooth(g.node('ShaderNodeLayerWeight', {'Blend': 0.5}, out='Facing'), 0.2, 0.75)
    through = g.node('ShaderNodeBsdfTransparent', {'Color': g.mix(blend(colour, '#ffffff', 0.65), blend(colour, '#ffffff', 0.05), slant)}, out='BSDF')
    shadow = g.node('ShaderNodeLightPath', out='Is Shadow Ray')
    g.node('ShaderNodeOutputMaterial', {'Surface': g.node('ShaderNodeMixShader', {0: shadow, 1: look, 2: through})})
    return material


# ---------- sea glass: what the sea makes of broken bottles ----------


def corners(n, r, sharp, turn=0.0):
    """A figure of n sides whose corners are worn: `sharp` from 0, a circle, to 1."""
    t = np.linspace(0, 2 * math.pi, 144, endpoint=False)
    wide = 2 * math.pi / n
    far = r * (math.cos(wide / 2) / np.cos((t % wide) - wide / 2)) ** sharp
    a = t + math.radians(turn)
    return outline(np.stack([np.cos(a) * far, np.sin(a) * far], 1))


def leaf(r, w):
    """Pointed at both ends."""
    t = np.linspace(-1, 1, 72, endpoint=False)
    side = w * (1 - t**2) ** 0.8
    return outline(np.concatenate([np.stack([t * r, -side], 1), np.stack([-t * r, side], 1)]))


# How round the sea has worn it: no corner is sharper than this.
WORN = 0.11
SHARDS = [
    corners(8, 0.32, 0.4, 10),
    corners(3, 0.41, 0.7, 90).centre(),
    corners(4, 0.42, 0.8, 45),
    leaf(0.43, 0.17).turn(45),
    ring(0.33, 0.05),
]
SEA = ['#2c68cc', '#e39a1e', '#1f9c5c', '#cf3a50', '#bfe6e4']


def shard(n, step=0.009, high=0.3):
    """Worn smooth all round, and never quite even but where it lies: glass that dips
    into the sand shows it as a stain."""
    symbol = SHARDS[n]
    a, b, c = chance('shard', n).uniform(0, 6, 3)
    soft = high * 0.5

    def field(x, y, z):
        # Lower towards the rim: a face quite flat bends no light, and looks like paint.
        z = z / np.maximum(1 - 1.9 * (x * x + y * y), 0.4)
        uneven = 0.012 * np.sin(6 * x + a) * np.sin(5 * y + b) + 0.006 * np.sin(13 * x + 9 * y + c)
        out = from_symbol(x, y, symbol) - WORN + soft + uneven
        up = np.abs(z - 0.004 - high / 2) - high / 2 + soft + uneven * 0.6 * np.clip(2 * z / high - 1, 0, 1)
        return np.hypot(np.maximum(out, 0), np.maximum(up, 0)) + np.minimum(np.maximum(out, up), 0) - soft

    return sculpt(field, ((-0.56, -0.56, -0.03), (0.56, 0.56, high + 0.03)), step, lit(SEA[n], 0.2, 0.03, 0.05, 0.45, 0.02), seed=n)


# ---------- marbles ----------


def wave(y):
    x = np.linspace(-0.36, 0.36, 15)
    return line(np.stack([x, y + 0.075 * np.sin(x * 9)], 1), 0.105)


PATTERNS = [
    leaf(0.36, 0.15).turn(40),
    wave(0.12) + wave(-0.12),
    star(4, 0.4, 0.36).turn(20),
    ring(0.27, 0.105),
    circle(0.1) + circle(0.078).move(0.23, 0.1) + circle(0.078).move(-0.16, 0.2) + circle(0.078).move(-0.2, -0.13) + circle(0.078).move(0.09, -0.24),
]
GLASS = ['#b81f27', '#1d56b4', '#1f8242', '#f2a516', '#f5f2ea']
VANES = ['#ffeed6', '#dff0ff', '#f1e88c', '#6b2a08', '#23303f']


def marble(n, milk, glow=0.0, step=0.006):
    """A glass ball with its pattern just under the skin. `milk` is how much light it holds."""
    body = glaze(GLASS[n]) if n == 4 else lit(GLASS[n], 0, 0, milk, glow)
    r = 0.43
    symbol = PATTERNS[n]

    def field(x, y, z):
        inside = np.sqrt(x * x + y * y + (z - r) ** 2) - r * 1.004
        return np.maximum(np.maximum(inside, from_symbol(x, y, symbol) + 0 * z), r * 1.35 - z)

    return join(sphere(r, body, seed=n), sculpt(field, ((-0.45, -0.45, r), (0.45, 0.45, 2 * r + 0.03)), step, enamel(VANES[n]), smooth=180))


def sand():
    """Fine and pale, as the last wave left it."""
    material = bpy.data.materials.new('sand')
    material.use_nodes = True
    material.use_fake_user = True
    g = Graph(material.node_tree)
    p = g.attribute('at')
    grain = g.noise(p, 60, 2, 0.7)
    colour = g.mix('#d3bf99', '#efe2c4', g.smooth(grain, 0.3, 0.68))
    g.node('ShaderNodeOutputMaterial', {'Surface': g.surface(colour, 0.95, normal=g.bump(grain, 0.012), shine=0.1)})
    return material


def on_sand(thing, px=144):
    """The thing as it lies on the sand, cut out with its shadow. Glass is what is seen
    through it: photographed on nothing it looks like clay, and its shadow has no colour."""
    big = 2 * px
    ground = slab(rect(30, 30), 0.1, sand(), edge=0, foot=0)
    ground.data.transform(Matrix.Translation((0, 0, -0.1)))
    # From so far away that it is seen straight from above all over.
    how = dict(look=(0, 0, 0), distance=40, lens=36 * 40, height=89.9, fstop=900, dark=0, px=(big, big), samples=64, power=1.25)
    full, bare = (photograph([ground, *more], table=[], **how) for more in ([thing], []))
    bare = bare.mean((0, 1))
    alpha = shoot(thing, px=(big, big), shadow=0, samples=24)[..., 3:]
    # The shadow is the least paint that makes this of the bare sand, and fades before the edge.
    depth = np.clip(((1 - full / bare).max(2, keepdims=True) - 0.05) / 0.95, 0.001, 1)
    tint = np.clip((full - bare * (1 - depth)) / depth, 0, 1)
    side = np.clip(np.minimum(np.arange(big), np.arange(big)[::-1]) / (0.1 * big), 0, 1)
    depth = depth * np.outer(side, side)[..., None]
    whole = alpha + depth * (1 - alpha)
    colour = (full * alpha + tint * depth * (1 - alpha)) / np.maximum(whole, 1e-6)
    paint = np.concatenate([colour * whole, whole], 2).reshape(px, 2, px, 2, 4).mean((1, 3))
    return np.concatenate([paint[..., :3] / np.maximum(paint[..., 3:], 1e-6), paint[..., 3:]], 2)


for s in art.skins(
    shore=dict(name='Sea Glass', show=['colour-1', 'colour-2', 'colour-3', 'colour-4'], colors={'table': '#e3d8c4', 'ink': '#33291f', 'mark': '#2a6f80', 'plate': '#2b4f59', 'tag': '#24434d', 'tag-ink': '#fff7e2', 'gain': '#1d3a44', 'halo': '#fff7e2', 'last': '#b3702a', 'good': '#1f7a54', 'bad': '#b23a35'},
               make=shard, names=['Blue, round', 'Amber, three corners', 'Green, square', 'Red, long', 'White, a ring'], wood=driftwood(), floor=sand()),
    marbles=dict(name='Marbles', show=['colour-1', 'colour-2', 'colour-3', 'colour-4'], colors={'table': '#1f2b2a', 'ink': '#f3ead9', 'mark': '#f0c968', 'plate': '#f0c968', 'tag': '#ffe3a0', 'tag-ink': '#2a1c0c', 'gain': '#ffe9b8', 'halo': '#14201f', 'last': '#e9b44c', 'good': '#8fd18a', 'bad': '#ef8a7a'},
                 make=lambda n: marble(n, 0.2, 0.95), names=['Red, one flash', 'Blue, two waves', 'Green, a star', 'Amber, a ring', 'White, dots'], wood=walnut(), floor=felt('#2c4a44')),
):
    for n, name in enumerate(s.names):
        if s.id == 'marbles':
            s.sprite(f'colour-{n + 1}', lambda: s.make(n), name, px=144)
            continue
        if s.wants(f'colour-{n + 1}'):
            save(on_sand(s.make(n)), s.folder / f'colour-{n + 1}.webp', art.quality)
        s.file(f'colour-{n + 1}', name, (144, 144))
    for cols, rows in SIZES:
        s.picture(f'board-{cols}x{rows}', lambda: tray(cols, rows, s.wood, 0.22, RIM, s.floor, corner=0.16), f'The tray for {cols} across and {rows} down, with a rim {RIM} of a cell wide',
                  size=(cols + 2 * RIM, rows + 2 * RIM), px=960)


def scene(rows):
    """Sea glass in its tray, a digit for each piece from 1."""
    every = [shard(n) for n in range(5)]
    n = len(rows)
    things = [tray(n, n, driftwood(), 0.22, RIM, sand(), corner=0.16)]
    luck = chance('lie', 3)
    for j, row in enumerate(rows):
        for i, sign in enumerate(row):
            if sign != '.':
                things.append(place(every[int(sign) - 1], *at(i, j, n, n), turn=luck.uniform(-9, 9)))
    return things


# A board part way through: great groups, and the hollows that others left.
art.cover(lambda: scene(['.......', '4......', '45..1..', '442.11.', '4223113', '1223353', '1125533']),
          look=(-0.35, -1.15, 0.1), distance=11.5, height=44, turn=-18, fstop=8, power=1.4, dark=0.15)
art.icon(lambda: scene(['14', '23']), look=(0, 0, 0.1), distance=5.2, height=64, turn=-12, fstop=12, power=1.5, dark=0.1)
