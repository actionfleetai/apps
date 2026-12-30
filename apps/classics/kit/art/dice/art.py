"""Draws the packs of dice: blender/run kit/art/dice/art.py [ivory/* die-6 …] [--draft]

One die is made for each pack, and rolled: so all six pictures are of the same
die in the same place, and opposite faces add up to 7 wherever you look."""
from cupboard import *

import bpy
from mathutils import Matrix

from workshop.boards import PIPS
from workshop.materials import _recipe, _wood
from workshop.nodes import Graph, Value
from workshop.scene import scene
from workshop.studio import _set_up

art = Art(__file__)
if not art.ask.out:
    # The packs stand beside this script, not in a folder of their own.
    art.home = Path(__file__).resolve().parent

SIZE, ROUND = 0.6, 0.1
# How to roll the die that lies with 1 on top, 2 in front and 3 at the right.
ROLLS = {1: (0, 0), 2: (90, 0), 3: (0, -90), 4: (0, 90), 5: (-90, 0), 6: (180, 0)}
# The three faces that then show. Pips on the others would break the outline where they reach
# round an edge, and behind clear glass would be counted with those in front.
SEEN = {1: (1, 2, 3), 2: (2, 6, 3), 3: (3, 2, 6), 4: (4, 2, 1), 5: (5, 1, 3), 6: (6, 5, 3)}
# Steep enough that the top is read first, and turned enough that a second side shows.
VIEW = dict(camera='stand', tilt=62, foot=0.42)
TURN = -17


@_recipe
def fine_walnut(g, p):
    """Walnut for a small thing. The grain of a board makes bands as wide as a pip, which
    look like steps in a die. It is also lighter and redder than a walnut table."""
    return _wood(g, p * (2.6, 2.6, 1.6), ('#b4784a', '#8a4f2d', '#4d2a18'), rings=15, late=0.14, wave=0.12, fibre=0.34, cloud=0.12, pores=0.3, pore=(48, 4), coat=0.6, rough=0.4)


@_recipe
def deep_glaze(g, p, colour):
    """A thick glaze: glossy, with little grey in its shade."""
    pool = g.smooth(g.noise(p, 1.5, 3, 0.55), 0.3, 0.72)
    return g.surface(g.mix(shade(colour, -0.14), shade(colour, 0.05), pool), 0.42, coat=1.0, coat_rough=0.03, coat_normal=g.bump(g.noise(p, 5, 1), 0.004), shine=0.1), colour


def ruby():
    """Clear red glass: bright where it is thin, deep where it is thick. It bends light less than
    real glass, and only on the way in. With all of it, the far edges are dark bars across the
    top, and the die looks like a box with a lid."""
    mat = bpy.data.materials.new('ruby')
    mat.use_nodes = True
    g = Graph(mat.node_tree)
    leaves = g.node('ShaderNodeNewGeometry', out='Backfacing')
    # On the way out, the length of the ray is the glass it went through.
    way = g.node('ShaderNodeLightPath', out='Ray Length') * leaves
    tint = g.join(*(g.math('EXPONENT', way * -k) * (leaves * (thin - 1) + 1) for k, thin in ((1.45, 1.0), (6.5, 0.38), (6.0, 0.34))))
    clear = g.node('ShaderNodeBsdfRefraction', {'Color': tint, 'Roughness': 0.0, 'IOR': 1.2 - leaves * 0.2}, out='BSDF')
    # Light gathers low down, on the side away from the window.
    x, y, z = g.split(g.node('ShaderNodeNewGeometry', out='Position'))
    glow = g.node('ShaderNodeEmission', {'Color': (1.0, 0.1, 0.05), 'Strength': g.smooth(x * 0.5 - y * 0.25 - z, -0.5, 0.35, 0, 0.35) * (1 - leaves)}, out='Emission')
    gloss = g.node('ShaderNodeBsdfGlossy', {'Color': (1.0, 1.0, 1.0), 'Roughness': 0.03}, out='BSDF')
    look = g.node('ShaderNodeMixShader', {0: g.node('ShaderNodeFresnel', {'IOR': 1.45}) * (1 - leaves), 1: g.node('ShaderNodeAddShader', {0: clear, 1: glow}), 2: gloss})
    through = g.node('ShaderNodeBsdfTransparent', {'Color': (0.95, 0.36, 0.32)}, out='BSDF')
    g.node('ShaderNodeOutputMaterial', {'Surface': g.node('ShaderNodeMixShader', {0: g.node('ShaderNodeLightPath', out='Is Shadow Ray'), 1: look, 2: through})})
    return mat


def painted_dot():
    """The white of the pips in clear glass. Light goes past it: each would throw a spot of its own."""
    mat = enamel('#fbf7ee').copy()
    g = Graph.__new__(Graph)
    g.tree, g.nodes = mat.node_tree, mat.node_tree.nodes
    end = next(node for node in g.nodes if node.type == 'OUTPUT_MATERIAL').inputs['Surface']
    clear = g.node('ShaderNodeBsdfTransparent', out='BSDF')
    look = g.node('ShaderNodeMixShader', {0: g.node('ShaderNodeLightPath', out='Is Shadow Ray'), 1: Value(g, end.links[0].from_socket), 2: clear})
    g.tree.links.new(look.s, end)
    return mat


def card(way, far, w, h, colour, power, aim=(0, 0, 0), soft=0.0):
    """A card held up `far` from `aim`, facing it, its long side along the die. It is seen only as
    a reflection in the die: the picture, the light and the shadow go on as if it were not there.
    `soft` is how wide its edges fade."""
    way = np.array(way, float) / np.linalg.norm(way)
    a = math.radians(TURN)
    up = np.cross(way, (math.cos(a), math.sin(a), 0))
    up /= np.linalg.norm(up)
    right = np.cross(up, way)
    mesh = bpy.data.meshes.new('card')
    mesh.from_pydata([(i * w / 2, j * h / 2, 0) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [], [(0, 1, 2, 3)])
    mat = bpy.data.materials.new('card')
    mat.use_nodes = True
    g = Graph(mat.node_tree)
    shown = 1.0
    if soft:
        x, y, _ = g.split(g.node('ShaderNodeTexCoord', out='Object'))
        shown = g.smooth(g.math('ABSOLUTE', x), w / 2 - soft, w / 2, 1, 0) * g.smooth(g.math('ABSOLUTE', y), h / 2 - soft, h / 2, 1, 0)
    light = g.node('ShaderNodeEmission', {'Color': colour, 'Strength': power}, out='Emission')
    g.node('ShaderNodeOutputMaterial', {'Surface': g.node('ShaderNodeMixShader', {0: shown, 1: g.node('ShaderNodeBsdfTransparent', out='BSDF'), 2: light})})
    mesh.materials.append(mat)
    thing = bpy.data.objects.new('card', mesh)
    thing.matrix_world = Matrix.Translation(way * far + aim) @ Matrix(np.stack([right, up, way], 1)).to_4x4()
    for ray in ('camera', 'diffuse', 'shadow', 'transmission', 'volume_scatter'):
        setattr(thing, f'visible_{ray}', False)
    return thing


def shine(window, edge, table=None):
    """What a polished die reflects: a window on its top, a line of light along its front top
    edge, and a dark cloth in front of it, so that its shaded sides stay deep and not grey."""
    cards = [card((0, 0.469, 0.883), 1.6, 0.46, 0.4, '#fff6e8', window, (-0.12, 0.17, SIZE), soft=0.12), card((-0.39, -0.8, 0.45), 2, 2.4, 0.42, '#fff6e8', edge)]
    return cards + ([card((0, 0, 1), 0.002, 6, 6, table, 1.0)] if table else [])


def pip(at_, u, v, way, r, material, seed):
    """One pip, let into the face. Its top keeps to the die, round edge and all: a flat one
    would stand out past the outline."""
    n, rings = 48, 8
    points = []
    for t in np.linspace(1, 0, rings, endpoint=False):
        for k in range(n):
            a = 2 * math.pi * k / n
            points.append((at_[0] + r * t * math.cos(a), at_[1] + r * t * math.sin(a), 0.0009))
    points.append((*at_, 0.0009))
    flat = np.array(points)
    past = np.maximum(np.abs(flat[:, :2]) - (SIZE / 2 - ROUND), 0)
    flat[:, 2] -= ROUND - np.sqrt(np.maximum(ROUND**2 - (past**2).sum(1), 0))
    foot = flat[:n] - (0, 0, 0.012)
    all_ = np.concatenate([flat, foot])
    top, low = rings * n, rings * n + 1
    faces = [[q * n + k, q * n + (k + 1) % n, (q + 1) * n + (k + 1) % n, (q + 1) * n + k] for q in range(rings - 1) for k in range(n)]
    faces += [[(rings - 1) * n + k, (rings - 1) * n + (k + 1) % n, top] for k in range(n)]
    faces += [[low + k, low + (k + 1) % n, (k + 1) % n, k] for k in range(n)] + [[low + k for k in range(n)][::-1]]
    points = way * SIZE / 2 + all_[:, :1] * u + all_[:, 1:2] * v + all_[:, 2:] * way + (0, 0, SIZE / 2)
    return solid(points, faces, material, seed, grain='z' if way[2] == 0 else 'x', smooth=50)


def cube(body, pips=None, drilled=True, r=0.062, spread=0.165, only=range(1, 7)):
    """A die with 1 on top. Its pips are hollows with paint in them, or let in level with it."""
    box = rounded_box(SIZE, SIZE, SIZE, ROUND, body, seed=4)
    if not pips:
        return box
    ways = {1: (0, 0, 1), 6: (0, 0, -1), 2: (0, -1, 0), 5: (0, 1, 0), 3: (1, 0, 0), 4: (-1, 0, 0)}
    all_ = []
    for n in only:
        way = np.array(ways[n], float)
        u = np.array((1.0, 0, 0)) if not way[0] else np.array((0, 1.0, 0))
        v = np.cross(way, u)
        big = r * (1.4 if n == 1 else 1)
        for k, (a, b) in enumerate(PIPS[n]):
            if drilled:
                on = way * SIZE / 2 + (u * a + v * b) * spread + (0, 0, SIZE / 2)
                # The ball sits high, so that the hollow is shallow.
                all_.append(place(sphere(big * 1.14), *(on + way * big * 0.55 - (0, 0, big * 1.14))))
            else:
                all_.append(pip((a * spread, b * spread), u, v, way, big, pips, n * 7 + k))
    return cut(box, join(*all_), inside=pips) if drilled else join(box, *all_)


def cord(r, z, thick, material):
    """A cord lying flat, round the axis."""
    n, m = 160, 10
    a, b = np.meshgrid(np.arange(n) * 2 * math.pi / n, np.arange(m) * 2 * math.pi / m, indexing='ij')
    out = r + np.cos(b) * thick
    points = np.stack([out * np.cos(a), out * np.sin(a), z + np.sin(b) * thick], -1).reshape(-1, 3)
    faces = [[i * m + j, (i + 1) % n * m + j, (i + 1) % n * m + (j + 1) % m, i * m + (j + 1) % m] for i in range(n) for j in range(m)]
    return solid(points, faces, material, smooth=80)


def cup(hide, thread, lining, band):
    """A cup of thick leather: sewn at the lip and the foot, with two cords let into it.
    It is made large, or the grain of the leather would be that of an elephant."""
    _set_up()
    scene.cycles.adaptive_threshold = 0.05
    foot, lip, high, wall = 0.78, 0.94, 2.1, 0.085
    at_ = lambda z: foot + (lip - foot) * z / high
    out = [(foot - 0.04, 0), (foot + 0.035, 0.02, 0.03), (at_(0.24) + 0.035, 0.24, 0.03), (at_(0.25), 0.262, 0.01)]
    cords = (0.42, 1.66)
    for z in cords:
        out += [(at_(z), z - 0.026, 0.008), (at_(z) - 0.02, z, 0.01), (at_(z), z + 0.026, 0.008)]
    out += [(at_(1.8), 1.818, 0.01), (at_(1.82) + 0.035, 1.84, 0.03), (lip + 0.035, high, 0.05), (lip - wall, high, 0.05), (lip - wall - 0.01, high - 0.12), (0, high - 0.12)]
    body = lathe(out, hide, seed=2, sides=160)
    hollow = lathe([(foot - wall, 0.12, 0.06), (lip - wall - 0.012, high - 0.09), (lip - wall - 0.012, high + 0.2)], sides=160)
    things = [cut(body, hollow, inside=lining), *(cord(at_(z) - 0.004, z, 0.02, band) for z in cords)]
    stitch = lathe([(0.008, 0), (0.0135, 0.012), (0.0135, 0.075), (0.008, 0.087)], thread, sides=12)
    for z, n in ((0.12, 44), (1.965, 52)):
        r = at_(z) + 0.036
        for k in range(n):
            a = 2 * math.pi * k / n
            things.append(place(stitch, r * math.cos(a), r * math.sin(a), z, turn=math.degrees(a), tilt=90))
    return things


for s in art.skins(
    ivory=dict(name='Ivory', body=ivory('#ead8b2'), pips=ink('#1d1a1c'), how=dict(), cards=lambda: [],
               cup=(leather('#8a4f2b'), linen('#ecdcb8'), felt('#6e2f2a'), leather('#4a2716'))),
    crimson=dict(name='Crimson', body=ruby(), pips=painted_dot(), how=dict(drilled=False), cards=lambda: shine(2.5, 9),
                 cup=(leather('#2b2426'), linen('#c8323c'), felt('#a01f2d'), leather('#8f1f2b'))),
    walnut=dict(name='Walnut', body=fine_walnut(), pips=maple(), how=dict(drilled=False), cards=lambda: shine(1.2, 3.5, '#2a1408'),
                cup=(leather('#a5683c'), linen('#f0dcae'), felt('#3c5a45'), leather('#4a2a18'))),
    midnight=dict(name='Midnight', body=deep_glaze('#14287c'), pips=enamel('#efbd55'), how=dict(drilled=False), cards=lambda: shine(3, 7, '#04081c'),
                  cup=(leather('#24335f'), linen('#e2b661'), felt('#7d6a3c'), gold())),
):
    clear = s.id == 'crimson'
    s.words |= dict(show=['die-5', 'die-2', 'cup'])

    def thrown(tilt, roll, pips=None, only=()):
        # Reflections in glass and glaze come out speckled at the level that does for leather.
        _set_up()
        scene.cycles.adaptive_threshold = 0.01
        # On a speck, for light that leaves the glass and meets the table at the same point is lost.
        lift = [place(sphere(0.001), 0, 0, -0.012)] if clear else []
        return [lay(cube(s.body, pips, **s.how, only=only), turn=TURN, tilt=tilt, roll=roll), *s.cards(), *lift]

    how = dict(px=192, quality=80, samples=256 if clear else 96, **VIEW)
    for n in range(1, 7):
        s.sprite(f'die-{n}', lambda: thrown(*ROLLS[n], s.pips, range(1, 7) if 'drilled' not in s.how else SEEN[n]), f'The die with {n} on top, on the table. All six are in one pose, so that one can take the place of another', **how)
    s.sprite('die-blank', lambda: thrown(0, 0), 'The die without pips, in the same pose. <Dice> does not use it: a game can, for a die not rolled yet', **how)
    s.sprite('cup', lambda: cup(*s.cup), 'The leather cup the dice are shaken in, standing', size=(3.1, 3.1), px=(320, 320), camera='stand', tilt=42, foot=0.86, quality=74)
