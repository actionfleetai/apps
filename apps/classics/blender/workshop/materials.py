"""The cupboard's shelves: every material, by name. All are made of noise, in
cells: a grain that is right on a pawn is right on a board.

Every material is a function. The same words give the same material, so call it
as often as you like. Each thing gets its own piece of the wood or stone by its
seed (see `paint` in shapes.py), so two things never look alike."""
import functools
import inspect

import bpy

from . import scene  # noqa: F401  (empties the scene before the first material)
from .nodes import Graph, blend, linear, shade

SHELF = {}
# How much of what lies under glass is a bright card.
CARD = 0.72
# How far a flat metal top leans at its rim, as light sees it.
CROWN = 0.24
WOODS = ('maple', 'boxwood', 'cherry', 'walnut', 'oak', 'pine', 'ebony', 'driftwood', 'stained', 'painted')


def _recipe(fn):
    """`fn(g, p, …)` wires a surface. It answers (surface, the colour from far away)."""
    signature = inspect.signature(fn)
    words = list(signature.parameters.values())[2:]

    @functools.lru_cache(None)
    def made(*args):
        mat = bpy.data.materials.new(fn.__name__)
        mat.use_nodes = True
        mat.use_fake_user = True
        g = Graph(mat.node_tree)
        # Where it is in the block it was cut from; `vary` moves a copy to another part of it.
        vary = g.attribute('vary', 'OBJECT', 'Fac')
        p = g.attribute('at') + g.join(vary * 1.1, vary * 0.4, vary * 11.0)
        g.tone = g.attribute('tone', out='Fac') + vary * 0.5
        full, plain = fn(g, p, *args)
        # Seen in a blur or by bounced light, its colour does without its grain. Twice as fast.
        far = g.node('ShaderNodeBsdfDiffuse', {'Color': plain}, out='BSDF')
        path = g.node('ShaderNodeLightPath', out='Is Camera Ray')
        sharp = g.math('MAXIMUM', path, g.node('ShaderNodeLightPath', out='Is Singular Ray'))
        # `deep` is the shade in a hollow: see `holes`.
        dim = g.node('ShaderNodeMixShader', {0: g.attribute('deep', out='Fac'), 1: full, 2: g.node('ShaderNodeBsdfDiffuse', {'Color': (0.0, 0.0, 0.0)}, out='BSDF')})
        both = g.node('ShaderNodeMixShader', {0: sharp, 1: far, 2: dim})
        if fn.__name__ != 'glass':
            # What glass lies on takes most of its light away, and it looks black. So on a part of a
            # skin it is seen through glass as a bright card is, with a little of itself.
            under = g.node('ShaderNodeLightPath', out='Is Transmission Ray') * g.attribute('sprite', 'VIEW_LAYER', 'Fac') * CARD
            both = g.node('ShaderNodeMixShader', {0: under, 1: both, 2: g.node('ShaderNodeEmission', {'Color': (1.0, 1.0, 1.0), 'Strength': 0.95}, out='Emission')})
        g.node('ShaderNodeOutputMaterial', {'Surface': both})
        # The cards of glass and metal are to be seen, not to light the room.
        mat.cycles.emission_sampling = 'NONE'
        return mat

    @functools.wraps(fn)
    def make(*args, **named):
        bound = inspect.Signature(words).bind(*args, **named)
        bound.apply_defaults()
        return made(*bound.arguments.values())

    make.__signature__ = inspect.Signature(words)
    SHELF[fn.__name__] = make
    return make


def materials():
    """Every material by its name: `materials()['maple']()`."""
    return dict(SHELF)


def _toned(g, colour, much=0.05):
    """A little lighter or darker from one thing to the next."""
    return colour * (g.tone * much + 1)


# ---------- woods ----------


def _wood(g, p, colours, rings=9.0, late=0.5, wave=0.3, fibre=0.35, cloud=0.35, pores=0.0, pore=(55, 4), curl=0.0, coat=0.35, rough=0.42, deep=0.0025, plain=None):
    """`colours` from the light early wood to the dark late wood, 3 of them."""
    warp = g.noise(p * (0.9, 0.9, 0.22), 1, 1.5, colour=True) - (0.5, 0.5, 0.5)
    x, y, z = g.split(p + warp * (wave * 2, wave * 2, 0))
    around = g.length(g.join(x, y, 0.0)) * rings + g.noise(p * (5, 5, 0.5), 1, 1) * 0.7
    ring = g.math('FLOOR', around)
    along = g.math('FRACT', around)
    # Each year the wood darkens slowly, then starts again pale.
    year = g.smooth(along, 0.05, 0.9) * (1 - g.smooth(along, 0.9, 1.0)) * (g.white(ring) * 0.75 + 0.25)
    strands = g.noise(p * (34, 34, 1.3), 1, 3, 0.62)
    # Where the wood ends its fibres are dots, not furrows: on the round edge of a board they
    # would be torn notches. A small turned piece shows them all over, and is told by them.
    long = g.math('MAXIMUM', g.smooth(g.ends(), 0.03, 0.42, 1.0, 0.0), g.attribute('small', out='Fac') * 0.85)
    t = year * late + (strands - 0.5) * (long * 0.7 + 0.3) * fibre * 2 + (g.noise(p * (1.7, 1.7, 0.5), 1, 2) - 0.5) * cloud * 2 + 0.28
    if curl:
        # Bands across the grain that catch the light, as in good maple.
        t = t + (g.noise(p * (1.6, 1.6, 7), 1, 1) - 0.5) * curl
    colour = g.ramp(t, list(zip((0.0, 0.45, 1.0), colours)))
    # Only what is cheap goes into the relief: it is worked out three times.
    height = strands * 0.6
    if pores:
        drill = g.smooth(g.noise(p * (pore[0], pore[0], pore[1]), 1, 1.0), 0.6, 0.72) * (long * 0.85 + 0.15)
        hole = drill * (1 - year * 0.6)
        colour = g.mix(colour, shade(colours[2], -0.45), hole * pores)
        height = height - drill * 1.2 * pores
    normal = g.bump(height, (long * 0.92 + 0.08) * deep)
    look = g.surface(_toned(g, colour), g.math('ADD', strands * 0.14, rough - 0.07), normal=normal, coat=coat, coat_rough=0.17, shine=0.42)
    return look, plain or blend(colours[0], colours[1], 0.6)


@_recipe
def maple(g, p, coat=0.35):
    return _wood(g, p, ('#f0d9b0', '#e5c394', '#bd8d58'), rings=9, late=0.4, wave=0.2, fibre=0.26, cloud=0.26, curl=0.3, coat=coat)


@_recipe
def boxwood(g, p, coat=0.4):
    return _wood(g, p, ('#ecd3a2', '#dcb880', '#aa8252'), rings=15, late=0.3, wave=0.2, fibre=0.18, cloud=0.35, coat=coat, rough=0.36)


@_recipe
def cherry(g, p, coat=0.4):
    return _wood(g, p, ('#c98a60', '#ae6642', '#733a22'), rings=9, late=0.5, fibre=0.28, cloud=0.4, pores=0.25, pore=(70, 5), coat=coat)


@_recipe
def walnut(g, p, coat=0.35):
    return _wood(g, p, ('#8f684a', '#65432b', '#2f1c12'), rings=9, late=0.55, wave=0.24, fibre=0.44, cloud=0.42, pores=0.5, pore=(75, 4), coat=coat)


@_recipe
def oak(g, p, coat=0.2):
    return _wood(g, p, ('#d9b98a', '#c09866', '#86613a'), rings=8.5, late=0.5, wave=0.2, fibre=0.36, cloud=0.25, pores=0.7, pore=(55, 2.2), coat=coat, rough=0.5, deep=0.005)


@_recipe
def pine(g, p, coat=0.15):
    return _wood(g, p, ('#f1d6a4', '#e6bf82', '#b97a40'), rings=6.5, late=0.75, wave=0.26, fibre=0.16, cloud=0.22, coat=coat, rough=0.5)


@_recipe
def ebony(g, p, coat=0.45):
    return _wood(g, p, ('#4a3a32', '#2a201c', '#120d0c'), rings=8, late=0.5, fibre=0.42, cloud=0.42, pores=0.35, pore=(80, 6), coat=coat, rough=0.36)


@_recipe
def driftwood(g, p):
    return _wood(g, p, ('#cfc7ba', '#a9a093', '#645c52'), rings=9, late=0.8, wave=0.36, fibre=0.55, cloud=0.3, pores=0.45, pore=(34, 0.8), coat=0.0, rough=0.82, deep=0.018)


@_recipe
def stained(g, p, colour, coat=0.35):
    """Wood dyed any colour, with its grain showing through."""
    return _wood(g, p, (shade(colour, 0.2), colour, shade(colour, -0.42)), rings=7, late=0.45, fibre=0.28, cloud=0.22, curl=0.2, coat=coat)


@_recipe
def painted(g, p, colour, coat=0.3):
    """Wood under a coat of paint: hardly any grain, a soft shine."""
    strands = g.noise(p * (26, 26, 1.2), 1, 2)
    tone = g.noise(p, 2.2, 2) * 0.1 + 0.95
    return g.surface(g.mix(colour, colour, 0.0) * (tone + g.tone * 0.03), 0.42, normal=g.bump(strands, 0.0022), coat=coat, coat_rough=0.22), colour


# ---------- stones ----------


def _near(g, p):
    """The same block, with what is in it closer together in a small piece: a counter
    cut from the slab of a board would have no vein at all."""
    return p * (g.attribute('small', out='Fac') * 1.5 + 1)


def _veins(g, p, every, wides, wander, chance, seed=0.0):
    """Long veins that run one way through the block, about `every` cells apart, once for
    each width in `wides`, from 0 to 1. `wander` is how far they stray, `chance` how many
    are missing."""
    # Across the block, so that no way of cutting it shows a vein lying flat in the face.
    x, y, z = g.split(p + (seed, seed * 1.7, seed * 0.6))
    far = x * 0.56 + y * 0.3 + z * 0.77
    far = far + (g.noise(p + (seed, 0, 0), 0.42, 1) - 0.5) * wander * 2.4 + (g.noise(p + (0, seed, 0), 1.4, 5, 0.52) - 0.5) * wander * 0.6
    n = far * (1 / every)
    one = g.math('ROUND', n)
    # Veins are never evenly apart.
    off = g.math('ABSOLUTE', n - one + (g.white(one + 0.31 + seed) - 0.5) * 0.5) * every
    # Thick and thin along its way, and now and then lost.
    much = g.smooth(g.noise(p + (3, seed, 5), 1.1, 3, 0.6), 0.3, 0.7, 0.12, 1.0) * g.smooth(g.white(one + seed + 7.7), chance, chance + 0.25)
    strong = g.math('MINIMUM', much * 1.6, 1.0)
    return [g.smooth(off / (much * wide + 0.004), 0.0, 1.0, 1.0, 0.0) * strong for wide in wides]


def _clouds(g, p):
    """Faint shades drawn out along the veins."""
    x, y, z = g.split(p + (g.noise(p, 0.6, 1, colour=True) - (0.5, 0.5, 0.5)) * 1.1)
    far = x * 0.56 + y * 0.3 + z * 0.77
    return g.smooth(g.noise(g.join(far * 1.5, (x - z) * 0.45, y * 0.45), 1, 4, 0.6), 0.34, 0.72)


@_recipe
def marble_white(g, p, vein='#7d8188'):
    p = _near(g, p)
    # A vein, and the shade about it.
    main, halo = _veins(g, p, 2.3, (0.075, 0.42), 0.9, 0.05)
    side = _veins(g, p, 0.85, (0.022,), 0.8, 0.3, 4.0)[0]
    ground = g.mix('#faf8f4', '#e4e4e3', _clouds(g, p) * 0.8)
    colour = g.mix(ground, blend(vein, '#f4f3f0', 0.35), g.math('MINIMUM', halo * 0.4 + side * 0.42, 0.8))
    colour = g.mix(colour, vein, main * 0.8)
    return g.surface(_toned(g, colour, 0.03), 0.22, inside=0.25, inside_scale=0.06, inside_radius=(1.0, 0.9, 0.8), coat=0.4, coat_rough=0.08), '#f0eeea'


@_recipe
def marble_black(g, p, vein='#cfc6b4'):
    p = _near(g, p)
    main = _veins(g, p, 2.5, (0.055,), 0.9, 0.05)[0]
    side = _veins(g, p, 0.95, (0.02,), 0.8, 0.3, 4.0)[0]
    ground = g.mix('#131417', '#2a2c31', _clouds(g, p))
    colour = g.mix(ground, blend(vein, '#1c1d20', 0.45), side * 0.5)
    colour = g.mix(colour, vein, main * 0.8)
    return g.surface(_toned(g, colour), 0.2, coat=0.5, coat_rough=0.06), '#1c1d20'


@_recipe
def slate(g, p, colour='#4b545d'):
    """Split and rubbed: an even matt grey, a little clouded, with a few fine lines."""
    warp = (g.noise(p, 0.8, 2, colour=True) - (0.5, 0.5, 0.5)) * 0.5
    cloud = g.noise(p + warp, 1.1, 6, 0.68)
    grain = g.noise(p, 30, 3, 0.7)
    # Where a thin layer has come away: seldom, and not far.
    split = g.math('POWER', g.ridge(g.noise(p * (0.9, 0.9, 0.22) + warp * 0.2, 0.7, 2, 0.4)), 220) * g.smooth(g.noise(p + (9, 2, 4), 0.7, 1), 0.42, 0.6)
    colour_ = g.mix(shade(colour, -0.12), shade(colour, 0.09), g.smooth(cloud * 0.42 + grain * 0.58, 0.3, 0.7))
    colour_ = g.mix(colour_, shade(colour, 0.3), split * 0.42)
    return g.surface(_toned(g, colour_, 0.06), 0.6, normal=g.bump(cloud * 2 + grain * 0.35 - split * 0.8, 0.006), shine=0.4), colour


@_recipe
def jade(g, p, colour='#5a9a72'):
    warp = g.noise(p, 1.3, 2, colour=True)
    cloud = g.noise(p + warp * 1.4, 2.0, 4, 0.55)
    wisps = g.math('POWER', g.ridge(g.noise(p + warp * 2, 1.7, 3)), 8)
    colour_ = g.mix(shade(colour, -0.3), shade(colour, 0.42), g.smooth(cloud, 0.3, 0.74))
    colour_ = g.mix(colour_, '#e6efdc', wisps * 0.4)
    return g.surface(_toned(g, colour_), 0.24, inside=0.45, inside_scale=0.12, inside_radius=(0.5, 1.0, 0.6), coat=0.7, coat_rough=0.07), colour


@_recipe
def sandstone(g, p, colour='#cfa471'):
    beds = g.noise(p * (0.6, 0.6, 7), 1, 3, 0.6, 0.4)
    grain = g.noise(p, 75, 1)
    colour_ = g.mix(shade(colour, -0.2), shade(colour, 0.22), g.smooth(beds * 0.62 + grain * 0.38, 0.34, 0.66))
    return g.surface(_toned(g, colour_, 0.06), 0.9, normal=g.bump(grain * 0.6 + g.noise(p, 9, 3), 0.018), shine=0.2), colour


@_recipe
def granite(g, p, colour='#a9a4a0'):
    cell = g.split(g.cells(p + (g.noise(p, 14, 1, colour=True) - (0.5, 0.5, 0.5)) * 0.06, 17, out='Color'))[0]
    small = g.split(g.cells(p + (3, 1, 2), 42, out='Color'))[1]
    colour_ = g.ramp(cell * 0.72 + small * 0.28, [(0.2, '#2b2a2c'), (0.33, shade(colour, -0.35)), (0.52, colour), (0.72, shade(colour, 0.35)), (0.85, blend(colour, '#c69a86', 0.6))])
    return g.surface(_toned(g, colour_), 0.26, coat=0.5, coat_rough=0.09), colour


@_recipe
def pebble(g, p, colour='#8b8a86'):
    """A river stone: matt and clouded, with a pale line or two."""
    warp = g.noise(p, 1.2, 2, colour=True)
    cloud = g.noise(p + warp * 0.6, 1.5, 4, 0.62)
    band = g.math('POWER', g.ridge(g.noise(p * (0.35, 0.35, 1.3) + warp * 0.35 + 5, 1.0, 1)), 40)
    speck = g.noise(p, 55, 2)
    colour_ = g.mix(shade(colour, -0.24), shade(colour, 0.22), g.smooth(cloud * 0.72 + speck * 0.28, 0.34, 0.66))
    colour_ = g.mix(colour_, '#ece7dc', band * 0.7)
    return g.surface(_toned(g, colour_, 0.1), 0.5, normal=g.bump(speck, 0.003), shine=0.45), colour


# ---------- what is fired, blown, cast and poured ----------


@_recipe
def glaze(g, p, colour, speckle=0.0):
    """Fired and glossy, a little deeper where it pooled."""
    pool = g.smooth(g.noise(p, 1.5, 3, 0.55), 0.3, 0.72)
    colour_ = g.mix(shade(colour, -0.12), shade(colour, 0.1), pool)
    if speckle:
        dots = g.smooth(g.cells(p, 26), 0.05, 0.13, 1, 0) * g.smooth(g.noise(p, 11, 1), 0.45, 0.6)
        colour_ = g.mix(colour_, shade(colour, -0.65), dots * speckle)
    waves = g.noise(p, 6, 1.5)
    return g.surface(_toned(g, colour_, 0.04), 0.4, coat=1.0, coat_rough=0.045, coat_normal=g.bump(waves, 0.012), shine=0.3), colour


@_recipe
def enamel(g, p, colour):
    """Even and hard, as on a badge."""
    tone = g.noise(p, 3, 1) * 0.06 + 0.97
    return g.surface(g.mix(colour, colour, 0.0) * (tone + g.tone * 0.02), 0.3, coat=1.0, coat_rough=0.03), colour


@_recipe
def glass(g, p, colour='#8fc7c0', rough=0.0):
    """Clear all through. The shadow it throws has its colour."""
    front = 1 - g.node('ShaderNodeNewGeometry', out='Backfacing')
    # Light goes in and out again, so each way takes half of the colour. At its rim it goes the longest way.
    half = g.node('ShaderNodeGamma', {'Color': linear(colour), 'Gamma': 0.5})
    rim = g.smooth(g.node('ShaderNodeLayerWeight', {'Blend': 0.5}, out='Facing'), 0.45, 1.0) * front
    x, y, _ = g.split(g.seen(g.node('ShaderNodeNewGeometry', out='Normal')))
    # Deeper towards the window, clearer where its light arrives.
    way = g.smooth(x - y, -1.1, 0.7, 0.62, 1.12) * front + (1 - front)
    tint = g.mix(half, shade(colour, -0.45), rim * 0.8) * way
    look = g.node('ShaderNodeBsdfGlass', {'Color': tint, 'Roughness': rough, 'IOR': 1.45}, out='BSDF')
    shine = g.node('ShaderNodeFresnel', {'IOR': 1.45}) * front
    window = g.node('ShaderNodeBsdfGlossy', {'Color': (1.0, 1.0, 1.0), 'Roughness': max(rough, 0.03)}, out='BSDF')
    look = g.node('ShaderNodeMixShader', {0: shine, 1: look, 2: window})
    # The light that came in at the window leaves on the other side, low on the right. It is
    # painted in: to find it by chance takes thousands of rays, and leaves grain.
    straight = front * g.node('ShaderNodeLightPath', out='Is Camera Ray')
    a, b = x - 0.42, y + 0.5
    spot = g.math('EXPONENT', (a * a + b * b) * -9.0) * straight
    glow = g.node('ShaderNodeEmission', {'Color': shade(colour, 0.3), 'Strength': spot * 0.75}, out='Emission')
    look = g.node('ShaderNodeAddShader', {0: look, 1: glow})
    # The window itself, small and sharp, where a ball shows it. A photograph has a real one.
    a, b = (x + y + 0.02) * 9.0, (x - y + 0.55) * 7.5
    pane = g.smooth(a * a * a * a + b * b * b * b, 0.45, 1.5, 1.0, 0.0) * straight * (1 - min(rough * 2, 1)) * g.attribute('sprite', 'VIEW_LAYER', 'Fac')
    look = g.node('ShaderNodeMixShader', {0: pane * 0.9, 1: look, 2: g.node('ShaderNodeEmission', {'Color': (1.0, 0.99, 0.96), 'Strength': 1.3}, out='Emission')})
    through = g.node('ShaderNodeBsdfTransparent', {'Color': blend(colour, '#ffffff', 0.35)}, out='BSDF')
    shadow = g.node('ShaderNodeLightPath', out='Is Shadow Ray')
    return g.node('ShaderNodeMixShader', {0: shadow, 1: look, 2: through}), colour


@_recipe
def terracotta(g, p, colour='#bd6a44'):
    cloud = g.noise(p, 2.1, 4, 0.6)
    grain = g.noise(p, 55, 2)
    colour_ = g.mix(shade(colour, -0.2), shade(colour, 0.2), g.smooth(cloud * 0.7 + grain * 0.3, 0.32, 0.68))
    pale = g.smooth(g.noise(p + (4, 4, 4), 1.4, 3), 0.55, 0.8)
    colour_ = g.mix(colour_, '#dcae91', pale * 0.45)
    return g.surface(_toned(g, colour_, 0.08), 0.86, normal=g.bump(grain * 0.5 + cloud, 0.012), shine=0.25), colour


@_recipe
def clay(g, p, colour='#d9cdb9'):
    """Pale and unglazed, like bisque."""
    cloud = g.noise(p, 1.8, 3)
    grain = g.noise(p, 40, 2)
    colour_ = g.mix(shade(colour, -0.12), shade(colour, 0.14), g.smooth(cloud * 0.6 + grain * 0.4, 0.34, 0.66))
    return g.surface(_toned(g, colour_, 0.05), 0.8, normal=g.bump(grain, 0.006), shine=0.3), colour


@_recipe
def plastic(g, p, colour, coat=0.0):
    """Satin, a little soft inside: toys and counters."""
    return g.surface(g.mix(colour, colour, 0.0) * (g.tone * 0.02 + 1), 0.34, normal=g.bump(g.noise(p, 90, 1), 0.0006), inside=0.12, inside_scale=0.05, inside_radius=(1.0, 1.0, 1.0), coat=coat, coat_rough=0.05), colour


@_recipe
def rubber(g, p, colour='#2f3133'):
    dust = g.noise(p, 7, 3)
    return g.surface(_toned(g, g.mix(shade(colour, -0.12), shade(colour, 0.14), dust)), 0.68, normal=g.bump(g.noise(p, 70, 1), 0.002), shine=0.35), colour


@_recipe
def wax(g, p, colour='#ead9a8'):
    cloud = g.noise(p, 2.0, 2)
    return g.surface(g.mix(shade(colour, -0.08), shade(colour, 0.12), cloud), 0.4, normal=g.bump(g.noise(p, 5, 2), 0.02), inside=0.8, inside_scale=0.16, inside_radius=(1.0, 0.75, 0.45), coat=0.15, coat_rough=0.25), colour


@_recipe
def ivory(g, p, colour='#f1e6cc'):
    """Cream, with the faintest lines: dice, tiles, counters. A resin, not a tusk."""
    lines = g.noise(p * (14, 14, 0.8), 1, 2)
    cloud = g.noise(p, 1.6, 2)
    colour_ = g.mix(shade(colour, -0.07), shade(colour, 0.12), g.smooth(lines * 0.5 + cloud * 0.5, 0.35, 0.65))
    return g.surface(_toned(g, colour_, 0.03), 0.3, inside=0.2, inside_scale=0.05, inside_radius=(1.0, 0.8, 0.55), coat=0.45, coat_rough=0.09), colour


# ---------- metals ----------


def _metal(g, p, colour, tarnish, rough=0.24, worn=0.35):
    patch = g.smooth(g.noise(p, 1.6, 3, 0.55), 0.42, 0.78)
    lines = g.noise(p * (60, 3, 60), 1, 2)
    colour_ = g.mix(colour, tarnish, patch * worn)
    # Metal seen in metal has its colour twice, and glows like a coal. So what is seen there is greyer and darker.
    far = shade(blend(colour, '#a8a49c', 0.6), -0.25)
    own = g.node('ShaderNodeNewGeometry', out='Normal')
    flat = g.smooth(g.split(own)[2], 0.93, 1.0) * g.node('ShaderNodeLightPath', out='Is Camera Ray')
    # A flat top seen from straight above shows one spot of the room, and is dull as card. On a
    # part of a skin it is lit as if it rose a little to its middle: the window lies on its upper
    # left, and it darkens to the lower right.
    sprite = g.attribute('sprite', 'VIEW_LAYER', 'Fac')
    x, y, _ = g.split(g.node('ShaderNodeTexCoord', out='Generated') * 2 - (1, 1, 1))
    slope = g.node('ShaderNodeVectorTransform', {0: g.join(x, y, 0.0)}, vector_type='VECTOR', convert_from='OBJECT', convert_to='WORLD')
    risen = g.node('ShaderNodeVectorMath', {0: own + slope * (flat * sprite * CROWN)}, operation='NORMALIZE')
    normal = g.bump(g.noise(p, 5, 1), 0.0014, risen)
    look = g.surface(colour_, patch * 0.12 * worn * 2 + lines * 0.03 + rough - 0.02, metal=1.0, normal=normal)
    # A photographer also holds a card over it, which only metal sees: in the room, it would lie
    # as a haze on all that is glossy.
    card = g.node('ShaderNodeEmission', {'Color': colour_, 'Strength': flat * (0.36 - sprite * 0.18)}, out='Emission')
    return g.node('ShaderNodeAddShader', {0: look, 1: card}), far


@_recipe
def brass(g, p, worn=0.35):
    """Greener and duller than gold."""
    return _metal(g, p, '#c9b078', '#8f7a4c', 0.28, worn)


@_recipe
def gold(g, p, worn=0.12):
    """Pale, warm and bright."""
    return _metal(g, p, '#ffdc8c', '#ecbd68', 0.17, worn)


@_recipe
def copper(g, p, worn=0.4):
    return _metal(g, p, '#eeaa8a', '#94563f', 0.24, worn)


@_recipe
def steel(g, p, worn=0.25):
    return _metal(g, p, '#d4d6d8', '#94989c', 0.25, worn)


# ---------- cloth, hide, paper ----------


@_recipe
def felt(g, p, colour='#2f5d49'):
    fuzz = g.noise(p, 34, 2, 0.6)
    tufts = g.noise(p, 6, 3, 0.6)
    colour_ = g.mix(shade(colour, -0.14), shade(colour, 0.14), g.smooth(fuzz * 0.62 + tufts * 0.38, 0.28, 0.72))
    return g.surface(colour_, 0.95, normal=g.bump(fuzz + tufts * 0.6, 0.011), sheen=0.35, sheen_rough=0.45, sheen_tint=shade(colour, 0.45), shine=0.1), colour


@_recipe
def linen(g, p, colour='#c9bda6', threads=30.0):
    """A plain weave, square to the thing, `threads` to a cell each way."""
    # Cloth lies on a thing and is not cut from a block: it takes its place from the thing's own sides.
    here = g.node('ShaderNodeTexCoord', out='Object')
    x, y, z = g.split(here + (g.noise(here, 1.5, 1, colour=True) - (0.5, 0.5, 0.5)) * 0.03)
    nx, ny, nz = (g.math('ABSOLUTE', n) for n in g.split(g.node('ShaderNodeTexCoord', out='Normal')))
    side = g.math('GREATER_THAN', nx, ny) * g.math('LESS_THAN', nz, 0.6)
    front = (1 - g.math('GREATER_THAN', nx, ny)) * g.math('LESS_THAN', nz, 0.6)
    u = (x * (1 - side) + y * side) * threads
    v = (y * (1 - side - front) + z * (side + front)) * threads
    iu, iv = g.math('FLOOR', u), g.math('FLOOR', v)
    fu, fv = u - iu, v - iv
    round_ = lambda f: 1 - (f * 2 - 1) * (f * 2 - 1)
    # Over one, under one.
    over = g.math('PINGPONG', iu + iv, 1.0)
    height = round_(fu) * (round_(fv) * 0.5 + 0.5) * over + round_(fv) * (round_(fu) * 0.5 + 0.5) * (1 - over)
    # No two threads are alike, and each is thick and thin along its way.
    warp = g.white(iu + 0.5) + g.noise(g.join(iu * 7.31, v * 0.16, 1.0), 1, 1)
    weft = g.white(iv + 700.5) + g.noise(g.join(iv * 7.31, u * 0.16, 9.0), 1, 1)
    thread = (warp * over + weft * (1 - over)) * 0.5
    colour_ = g.mix(colour, colour, 0.0) * g.smooth(height * 0.62 + thread * 0.42, 0.05, 0.95, 0.7, 1.5)
    return g.surface(colour_, 0.9, normal=g.bump(height + thread * 0.3, 0.006), sheen=0.16, shine=0.2), colour


@_recipe
def leather(g, p, colour='#6b3a24'):
    wrinkle = g.noise(p, 3.2, 3, colour=True) * 0.12
    pores = g.cells(p + wrinkle, 30, 'DISTANCE_TO_EDGE')
    grain = g.smooth(pores, 0.0, 0.3)
    cloud = g.noise(p, 2, 3)
    colour_ = g.mix(shade(colour, -0.3), shade(colour, 0.12), grain * 0.35 + cloud * 0.65)
    return g.surface(_toned(g, colour_), 0.46, normal=g.bump(grain + cloud * 0.6, 0.006), coat=0.12, coat_rough=0.35), colour


@_recipe
def paper(g, p, colour='#f3ecdc'):
    fibre = g.noise(p * (30, 30, 8), 1, 3, 0.6)
    cloud = g.noise(p, 2.4, 2)
    colour_ = g.mix(shade(colour, -0.07), shade(colour, 0.05), g.smooth(fibre * 0.6 + cloud * 0.4, 0.34, 0.66))
    return g.surface(_toned(g, colour_, 0.02), 0.85, normal=g.bump(fibre, 0.0025), shine=0.2), colour


@_recipe
def card(g, p, colour='#faf6ec'):
    """Smooth and sized, for playing cards and counters."""
    return g.surface(g.mix(colour, colour, 0.0) * (g.noise(p, 3, 2) * 0.04 + 0.98), 0.42, normal=g.bump(g.noise(p, 60, 1), 0.0008), shine=0.4, coat=0.12, coat_rough=0.2), colour


@_recipe
def cork(g, p, colour='#c69a66'):
    q = p + (g.noise(p, 11, 2, colour=True) - (0.5, 0.5, 0.5)) * 0.12
    big = g.split(g.cells(q, 15, out='Color'))[0]
    small = g.split(g.cells(q + (4, 1, 7), 38, out='Color'))[1]
    dark = g.smooth(g.noise(q, 13, 2), 0.62, 0.7)
    colour_ = g.mix(shade(colour, -0.16), shade(colour, 0.2), big * 0.55 + small * 0.45)
    colour_ = g.mix(colour_, shade(colour, -0.58), dark * 0.8)
    return g.surface(_toned(g, colour_), 0.9, normal=g.bump(big * 0.3 + small * 0.3 - dark, 0.012), shine=0.2), colour


@_recipe
def lacquer(g, p, colour='#17120f'):
    """Many thin coats, rubbed: deep and even."""
    return g.surface(g.mix(shade(colour, -0.1), shade(colour, 0.06), g.noise(p, 1.4, 2)), 0.28, coat=0.8, coat_rough=0.09, coat_normal=g.bump(g.noise(p, 3, 2), 0.006)), colour


@_recipe
def ink(g, p, colour='#26211d'):
    """What a line, a pip or a letter is filled with."""
    return g.surface(g.mix(colour, colour, 0.0) * (g.noise(p, 12, 2) * 0.12 + 0.94), 0.5, shine=0.35), colour


@functools.lru_cache(None)
def picture(path, coat=0.12):
    """A drawing from a file, on the top of a card or a board made with `face=`."""
    mat = bpy.data.materials.new('picture')
    mat.use_nodes = True
    mat.use_fake_user = True
    g = Graph(mat.node_tree)
    image = bpy.data.images.load(str(path))
    node = g.node('ShaderNodeTexImage', {'Vector': g.attribute('face')}, image=image, extension='EXTEND', interpolation='Cubic')
    look = g.surface(node, 0.45, coat=coat, coat_rough=0.2, shine=0.35)
    g.node('ShaderNodeOutputMaterial', {'Surface': look})
    return mat
