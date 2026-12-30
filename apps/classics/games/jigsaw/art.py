"""Draws every picture of the jigsaw: blender/run games/jigsaw/art.py
Six pictures to cut up, each photographed on a toy maker's table for one skin
and made of layers of cut paper for the other; the frame and the table of each
skin; the cover and the icon."""
import json
import subprocess

import bpy
from mathutils import Matrix

from cupboard import *
from cupboard import place as cupboard_place
from workshop.nodes import Graph

HERE = Path(__file__).resolve().parent
art = Art(__file__, quality=50)
WIDE, HIGH = 960, 720


# ---------- the toy maker's helpers ----------


def place(thing, *where, **more):
    """As the cupboard's, but what was placed before keeps its place in the new one."""
    if max(abs(a - b) for row, same in zip(thing.matrix_basis, Matrix()) for a, b in zip(row, same)) > 1e-6:
        mesh = thing.data.copy()
        mesh.transform(thing.matrix_basis)
        moved = bpy.data.objects.new(thing.name, mesh)
        if 'blocks' in thing:
            moved['blocks'] = thing['blocks']
        thing = moved
    return cupboard_place(thing, *where, **more)


def box(w, d, h, material, x=0.0, y=0.0, z=0.0, turn=0.0, round=0.04, **more):
    return place(rounded_box(w, d, h, round, material, seed=f'{w}{d}{h}{x}{y}'), x, y, z, turn, **more)


def gable(w, d, h, material, over=0.08, x=0.0, y=0.0, z=0.0, turn=0.0):
    """A roof, its ridge along y, resting on walls w × d."""
    a, b, t = w / 2 + over, d / 2 + over, 0.09
    low = -over * 2 * h / w
    side = [(-a, low), (0, h), (a, low), (a, low + t), (0, h + t * 1.25), (-a, low + t)]
    points = [(px, s * b, pz) for s in (-1, 1) for px, pz in side]
    faces = [[0, 1, 4, 5], [1, 2, 3, 4], [11, 10, 7, 6], [10, 9, 8, 7]] + [[k, k + 6, (k + 1) % 6 + 6, (k + 1) % 6] for k in range(6)]
    return place(solid(points, faces, material, seed=f'{x}{y}', smooth=20), x, y, z, turn)


def wedge(w, d, h, material, x=0.0, y=0.0, z=0.0, turn=0.0):
    """The wall under a gable."""
    points = [(px, s * d / 2, pz) for s in (-1, 1) for px, pz in ((-w / 2, 0), (w / 2, 0), (0, h))]
    return place(solid(points, [[0, 1, 2], [5, 4, 3], [0, 3, 4, 1], [1, 4, 5, 2], [2, 5, 3, 0]], material, seed=f'{x}{y}', smooth=20), x, y, z, turn)


def house(w, d, h, wall, roof, seed=0, door='#6b3a24', panes='#33424d', roofed=0.62, floors=1, trim='#f6f0e2'):
    """A small wooden house that looks towards us."""
    luck = chance('house', seed)
    wall, roof = (one if not isinstance(one, str) else painted(one) for one in (wall, roof))
    rise = w * roofed
    things = [box(w, d, h, wall, round=0.02), wedge(w, d, rise, wall, z=h - 0.001), gable(w, d, rise, roof, z=h)]
    front = -d / 2
    for level in range(floors):
        z = 0.32 * min(1, h / floors) + level * h / floors
        for k in (-1, 1) if level or w > 1.15 else (1,):
            things += [box(w * 0.27, 0.05, w * 0.33, painted(trim), k * w * 0.26, front - 0.01, z, round=0.01), box(w * 0.19, 0.05, w * 0.25, enamel(panes), k * w * 0.26, front - 0.028, z + w * 0.04, round=0.005)]
    side = 0 if w > 1.15 else -w * 0.22
    things += [box(w * 0.24, 0.06, 0.52, painted(door), side, front - 0.012, 0, round=0.015), place(sphere(0.022, brass()), side + w * 0.07, front - 0.055, 0.24)]
    things += [place(disc(w * 0.1, 0.04, enamel(panes), edge=0.008), 0, front + 0.01, h + rise * 0.3, tilt=-90)]
    chimney = w * luck.choice([-0.24, 0.24])
    things += [box(0.17, 0.17, 0.36, terracotta('#a85a3e'), chimney, d * 0.12, h + rise * 0.42, round=0.015)]
    return join(*things)


def tree(h=1.5, colour='#4f7f4a', kind='round', seed=0):
    trunk = lathe([(0.07, 0), (0.055, h * 0.4), (0.05, h * 0.5)], walnut(), seed)
    if kind == 'pine':
        cones = [place(lathe([(0.0, 0.0), (h * 0.3 * k, 0.02, 0.02), (h * 0.1 * k, h * 0.26, 0.02), (0.02, h * 0.34)], painted(shade(colour, 0.05 * n)), seed), 0, 0, h * (0.2 + 0.21 * n)) for n, k in enumerate((1, 0.8, 0.58))]
        return join(trunk, *cones)
    top = lathe([(0.02, 0), (h * 0.24, h * 0.12, 0.2), (h * 0.27, h * 0.36, 0.3), (h * 0.12, h * 0.62, 0.2), (0, h * 0.66)], painted(colour), seed)
    return join(trunk, place(top, 0, 0, h * 0.34))


def hull(l, w, h, material, inside, trim=None):
    """A boat's body, its bow to +x, and the deck a little below its rim."""
    s = np.concatenate([np.linspace(0, 1, 34)])
    half = (1 - s**3.0) * (0.74 + 0.26 * np.sin(np.minimum(s * 2.4, 1) * math.pi / 2)) * w / 2
    x = (s - 0.5) * l
    outline_ = np.concatenate([np.column_stack([x, -half]), np.column_stack([x[-2::-1], half[-2::-1]])])
    along = np.concatenate([s, s[-2::-1]])
    rows = []
    # From the keel up, over the rim and down to the deck.
    for wide, z, in_ in ((0.58, 0, 0), (0.7, 0.1, 0), (0.85, 0.38, 0), (0.95, 0.72, 0), (1, 1, 0), (1, 1.04, 0.02), (1, 1.04, 0.07), (1, 0.8, 0.075)):
        shrink = 1 - 2 * in_ * (0.5 / w)
        lean = (along - 0.35) * 0.16 * l * z
        rows.append(np.column_stack([outline_[:, 0] * (0.9 + 0.1 * wide) * (1 - in_ * 0.4) + lean * (along > 0.35), outline_[:, 1] * wide * shrink, z * h + 0.34 * h * along**2 * z]))
    n = len(outline_)
    def skin(part):
        return [[a * n + k, a * n + (k + 1) % n, (a + 1) * n + (k + 1) % n, (a + 1) * n + k] for a in range(len(part) - 1) for k in range(n)]
    low, high = rows[:4], rows[3:]
    body = solid(np.concatenate(low), skin(low) + [list(range(n))[::-1]], material, seed=l, grain='x', smooth=40)
    rim = solid(np.concatenate(high), skin(high), trim or material, seed=l + 1, grain='x', smooth=40)
    deck = solid(rows[-1] + (0, 0, 0.005), [list(range(n))], inside, seed=l + 2, grain='x')
    return join(body, rim, deck)


def sail(points, material, belly=0.12):
    """A cloth between three points (x, z), filled by the wind."""
    a, b, c = (np.array(p, float) for p in points)
    n, dots, faces = 14, [], []
    for i in range(n + 1):
        for j in range(n + 1 - i):
            u, v = i / n, j / n
            p = a + (b - a) * u + (c - a) * v
            dots.append((p[0], -belly * 27 * u * v * (1 - u - v) * 1.0 - belly * 0.7 * math.sin(math.pi * u) * (1 - v), p[1]))
    row = lambda i: sum(n + 1 - k for k in range(i))
    for i in range(n):
        for j in range(n - i):
            faces.append([row(i) + j, row(i + 1) + j, row(i) + j + 1])
            if j < n - i - 1:
                faces.append([row(i + 1) + j, row(i + 1) + j + 1, row(i) + j + 1])
    count = len(dots)
    dots += [(x, y + 0.012, z) for x, y, z in dots]
    faces += [[k + count for k in face[::-1]] for face in faces]
    return solid(dots, faces, material, smooth=60)


def stick(a, b, r, material):
    """A round bar from one point to another."""
    a, b = np.array(a, float), np.array(b, float)
    way = b - a
    long = np.linalg.norm(way)
    bar = lathe([(r, 0, 0), (r, long)], material, seed=f'{a}{b}', sides=24)
    tilt = math.degrees(math.acos(way[2] / long))
    turn = math.degrees(math.atan2(way[1], way[0])) - 90
    return place(bar, *a, turn=turn, tilt=tilt)


def glow(colour, power):
    """What shines by itself: a lit window, a flame."""
    name = f'glow{colour}{power}'
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    g = Graph(mat.node_tree)
    g.node('ShaderNodeOutputMaterial', {'Surface': g.node('ShaderNodeEmission', {'Color': colour, 'Strength': float(power)}, out='Emission')})
    return mat


VIEWS = {}


def view(**how):
    """How a scene is photographed."""
    def keep(make):
        VIEWS[make.__name__] = (make, how)
        return make
    return keep


# ---------- harbour ----------


def sailboat(body, cloth, second, l=2.1):
    things = [hull(l, l * 0.36, l * 0.22, painted(body), pine(), painted('#f4ecd8'))]
    deck = l * 0.18
    mast = l * 0.06
    things += [stick((mast, 0, deck), (mast, 0, l * 1.32), 0.035, oak()), stick((mast, 0, deck + 0.24), (-l * 0.42, 0, deck + 0.2), 0.025, oak())]
    things += [sail([(mast - 0.05, deck + 0.32), (mast - 0.05, l * 1.26), (-l * 0.4, deck + 0.28)], paper(cloth), 0.12), sail([(mast + 0.07, deck + 0.26), (mast + 0.05, l * 1.12), (l * 0.56, deck + 0.3)], paper(second), 0.09)]
    things += [box(l * 0.2, l * 0.17, 0.16, cherry(), -l * 0.14, 0, deck - 0.02)]
    return join(*things)


def tug(body, house_, funnel):
    things = [hull(2.9, 1.15, 0.62, painted(body), pine(), painted('#f4ecd8'))]
    things += [box(1.05, 0.72, 0.52, painted(house_), 0.1, 0, 0.5), box(1.25, 0.86, 0.08, painted(funnel), 0.1, 0, 1.0), box(0.58, 0.56, 0.42, painted(house_), 0.28, 0, 1.06), box(0.74, 0.7, 0.07, painted(funnel), 0.28, 0, 1.46)]
    for x in (-0.22, 0.1, 0.42):
        things.append(place(coin(0.105, 0.03, brass(), rim=0.03), x, -0.36, 0.77, tilt=-90))
    for x in (0.14, 0.42):
        things.append(box(0.17, 0.03, 0.2, enamel('#33424d'), x, -0.285, 1.19, round=0.01))
    things += [place(lathe([(0.17, 0), (0.15, 0.62, 0.02), (0.11, 0.62)], painted(body)), -0.28, 0, 1.04), place(lathe([(0.165, 0), (0.16, 0.16)], painted('#f4ecd8')), -0.28, 0, 1.36)]
    things += [stick((1.05, 0, 0.55), (1.05, 0, 1.75), 0.025, oak()), box(0.3, 0.012, 0.18, linen('#e0b23c'), 0.9, 0, 1.54, round=0.004)]
    for x in (-0.8, -0.35, 0.6):
        ring_ = place(extrude(ring(0.13, 0.075), 0.07, rubber(), 0.02), x, -0.53 if x < 0.5 else -0.44, 0.42, tilt=-90)
        things.append(ring_)
    return join(*things)


def rowboat(body):
    things = [hull(1.35, 0.6, 0.26, painted(body), oak(), painted('#f4ecd8'))]
    things += [box(0.12, 0.5, 0.05, pine(), x, 0, 0.24, round=0.01) for x in (-0.3, 0.12)]
    things += [stick((-0.25, -0.5, 0.33), (0.45, 0.3, 0.33), 0.018, maple())]
    return join(*things)


@view(look=(0.1, 0.35, 0.7), distance=23, height=31, turn=-7, lens=70, fstop=18, table=[], light=62, power=1.12, key=0.62, dark=0.1)
def harbour():
    luck = chance('harbour')
    sea = plank(60, 40, painted('#2d7f96'), 0.4, edge=0.02, strips=52)
    things = [place(sea, 0, 0, 0)]
    crest = [painted('#6fb3bd'), painted('#a9d3d2'), painted('#1f6880')]
    for k in range(120):
        x, y = luck.uniform(-9, 9), luck.uniform(-8.5, 2.4)
        long = luck.uniform(0.5, 1.5)
        points = [(u * long, 0.055 * math.sin(u * 3 * math.pi * 2)) for u in np.linspace(-0.5, 0.5, 40)]
        things.append(place(extrude(line(points, 0.055), 0.035, crest[k % 3], 0.012), x, y, 0))
    # The quay, with its row of houses.
    things += [place(plank(26, 1.7, oak(), 0.6, strips=40, grain='y'), 0, 3.45, 0.55), place(plank(40, 22, felt('#7c9a5c'), 0.4), 0, 15.2, 0.62)]
    things += [box(0.24, 0.24, 1.0, walnut(), x, 2.52, -0.2) for x in np.arange(-9, 9.1, 1.5)]
    walls = ['#d9583f', '#f0d9a6', '#4f8fa8', '#e9a23b', '#f3ece0', '#7fae8f', '#c8745a', '#efc64f', '#5a7fa6']
    roofs = ['#4a5661', '#a8452f', '#6a4636', '#46606a', '#b5523a', '#5a4a44', '#3f5560', '#a8452f', '#7a4a38']
    x = -8.4
    for k, (wall, roof) in enumerate(zip(walls, roofs)):
        w = [1.75, 1.45, 1.9, 1.5, 1.8, 1.5, 1.85, 1.5, 1.8][k]
        things.append(place(house(w, 1.5, [1.7, 2.3, 1.55, 2.2, 1.9, 2.45, 1.6, 2.2, 1.8][k], wall, roof, k, floors=[1, 2, 1, 2, 1, 2, 1, 2, 1][k], door=roofs[(k + 3) % 9]), x + w / 2, 5.1 + 0.1 * (k % 2), 0.62))
        x += w + 0.1
    for k in range(34):
        x, y = luck.uniform(-10, 10), luck.uniform(7.2, 14)
        things.append(place(tree(luck.uniform(1.5, 2.3), ['#4d7a4c', '#6b9150', '#3d6a55', '#8aa552', '#c08a3e'][k % 5], 'pine' if k % 3 == 0 else 'round', k % 6), x, y, 0.6))
    # What waits on the quay.
    crate = join(box(0.5, 0.5, 0.42, pine()), box(0.54, 0.54, 0.05, oak(), 0, 0, 0.4), box(0.54, 0.54, 0.05, oak(), 0, 0, 0.02))
    barrel = lathe([(0.17, 0), (0.22, 0.24, 0.3), (0.17, 0.5, 0.01), (0.14, 0.5), (0.14, 0.46)], cherry())
    hoop = lathe([(0.2, 0), (0.215, 0.03), (0.2, 0.06)], steel())
    barrel = join(barrel, place(hoop, 0, 0, 0.09), place(hoop, 0, 0, 0.35))
    for x, y, t in ((-6.3, 3.3, 8), (-5.7, 3.5, -12), (-6.0, 3.4, 20), (2.9, 3.2, 14), (3.5, 3.45, -6), (6.7, 3.3, 5)):
        things.append(place(crate, x, y, 0.55 + (0.44 if x == -6.0 else 0), t))
    for x, y in ((-4.9, 3.2), (-4.45, 3.5), (0.2, 3.3), (0.65, 3.15), (0.45, 3.65), (5.2, 3.2), (7.6, 3.5)):
        things.append(place(barrel, x, y, 0.55, x * 40))
    # The light at the end of its rock.
    for k in range(13):
        a = k * 2.4
        things.append(place(pebble_shape(1.1, 0.9, 0.55, pebble(['#8b8a86', '#a39d92', '#77797c'][k % 3]), k), -4.75 + math.cos(a) * 0.22 * math.sqrt(k) * 1.5, 0.25 + math.sin(a) * 0.17 * math.sqrt(k) * 1.5, -0.12 + (0.16 if k < 5 else 0), k * 50))
    r = lambda z: 0.5 - 0.075 * z
    for k in range(5):
        z = k * 0.62
        things.append(place(lathe([(r(z), 0), (r(z + 0.62), 0.62)], painted('#c8412f' if k % 2 == 0 else '#f6f0e2')), -4.75, 0.25, 0.42 + z))
    top = 0.42 + 3.1
    things += [place(disc(0.42, 0.09, painted('#f6f0e2')), -4.75, 0.25, top), place(lathe([(0.2, 0), (0.2, 0.42)], glow('#ffd98a', 2.2)), -4.75, 0.25, top + 0.09), place(lathe([(0.36, 0), (0.34, 0.06, 0.02), (0.04, 0.34, 0.02), (0.03, 0.44)], painted('#c8412f')), -4.75, 0.25, top + 0.5)]
    things += [box(0.03, 0.03, 0.42, brass(), -4.75 + 0.24 * math.cos(a), 0.25 + 0.24 * math.sin(a), top + 0.09, round=0.01) for a in np.arange(0, 6.2, math.pi / 3)]
    # The boats.
    things += [place(tug('#c8412f', '#f6f0e2', '#2f4858'), -0.7, -1.5, -0.1, 14)]
    things += [place(sailboat('#2f5d7c', '#f6efe0', '#e9a23b', 2.4), 3.7, -0.4, -0.08, -16), place(sailboat('#e0b23c', '#d9583f', '#f6efe0', 2.0), -3.5, -4.0, -0.08, 24), place(sailboat('#4f8a6a', '#f3e6c8', '#7fb3b8', 1.7), 0.7, 1.0, -0.06, 172)]
    things += [place(tug('#2f5d7c', '#efc64f', '#c8412f'), 4.0, -4.2, -0.1, 197)]
    things += [place(rowboat('#e9a23b'), -2.9, -0.4, -0.05, -34), place(rowboat('#f3ece0'), 0.8, -4.1, -0.05, 20), place(rowboat('#7fae8f'), 6.1, 1.4, -0.05, 6), place(rowboat('#c8412f'), 2.5, 2.0, -0.05, 4), place(rowboat('#5a7fa6'), -2.4, 1.9, -0.05, -5)]
    buoy = join(place(lathe([(0.2, 0), (0.3, 0.16, 0.14), (0.2, 0.34, 0.1), (0.06, 0.4, 0.02), (0.05, 0.62)], painted('#d9583f'))), place(lathe([(0.293, 0), (0.297, 0.07)], painted('#f6f0e2')), 0, 0, 0.12), place(sphere(0.085, painted('#e9a23b')), 0, 0, 0.58))
    for x, y in ((-6.4, -2.6), (1.7, -2.9), (6.2, -2.0), (-1.2, -4.6), (-4.4, -1.9)):
        things.append(place(buoy, x, y, -0.02, 0, 6))
    return things


# ---------- the shelf of old toys ----------


STAR = lambda r: star(5, r, 0.45)


def wheel(r, colour, w=0.12):
    return place(join(disc(r, w, painted(colour), edge=0.02), place(disc(r * 0.36, 0.02, painted('#f4ecd8'), edge=0.008), 0, 0, w)), tilt=-90)


def engine(body, trim):
    """A wooden engine that goes to the right."""
    things = [box(2.0, 0.62, 0.16, painted(trim), 0, 0, 0.2), place(lathe([(0.29, 0), (0.3, 0.02, 0.02), (0.3, 1.12, 0.05), (0.24, 1.2)], painted(body)), -0.2, 0, 0.66, turn=-90, tilt=90)]
    things += [box(0.7, 0.66, 0.82, painted(body), -0.62, 0, 0.34), box(0.86, 0.78, 0.09, painted(trim), -0.62, 0, 1.16), box(0.34, 0.02, 0.32, enamel('#33424d'), -0.62, -0.335, 0.72, round=0.01)]
    things += [place(lathe([(0.09, 0), (0.09, 0.26), (0.16, 0.42, 0.02), (0.13, 0.42)], painted(trim)), 0.72, 0, 0.92), place(lathe([(0.11, 0), (0.11, 0.05, 0.02), (0.08, 0.16, 0.05), (0, 0.18)], brass()), 0.22, 0, 0.93)]
    things += [place(lathe([(0.312, 0), (0.312, 0.05)], brass()), x, 0, 0.66, turn=-90, tilt=90) for x in (0.12, 0.62)]
    things += [place(wheel(r, '#c8412f' if body != '#c8412f' else '#2f5d7c'), x, -0.3, r) for x, r in ((-0.62, 0.3), (0.12, 0.23), (0.64, 0.23))]
    return join(*things)


def wagon(body, load):
    things = [box(1.15, 0.62, 0.4, painted(body), 0, 0, 0.22), *(place(wheel(0.21, '#e0b23c'), x, -0.3, 0.21) for x in (-0.34, 0.34))]
    luck = chance(body)
    for k in range(7):
        things.append(place(sphere(0.17, painted(load[k % len(load)])), -0.42 + 0.14 * k, luck.uniform(-0.12, 0.12), 0.46 + 0.09 * (k % 2)))
    return join(*things)


def nesting(h, coat, shawl, apron):
    """A turned doll, painted: no more than eyes, cheeks and a flower."""
    k = h / 1.6
    r = [(0.0, 0.2, 0), (0.4, 0.27, 0.3), (0.47, 0.6, 0.4), (0.37, 0.98, 0.2), (0.33, 1.06, 0.1), (0.35, 1.26, 0.25), (0.2, 1.52, 0.2), (0, 1.58, 0)]
    whole = [(a * k, max(0, b - 0.2) * k * 1.16) for a, b, _ in r]
    curve = profile([(0.3 * k, 0), (0.45 * k, 0.24 * k, 0.3 * k), (0.47 * k, 0.55 * k, 0.4 * k), (0.32 * k, 0.98 * k, 0.12 * k), (0.36 * k, 1.24 * k, 0.24 * k), (0.2 * k, 1.56 * k, 0.2 * k), (0, 1.6 * k)])
    cut_ = next(n for n, p in enumerate(curve) if p[1] > 0.62 * k)
    things = [lathe(curve[: cut_ + 1], painted(coat), smooth=60), lathe(curve[cut_:], painted(shawl), smooth=60)]
    face = place(sphere(0.25 * k, painted('#f3cfae')), 0, -0.145 * k, 1.0 * k)
    things += [face, *(place(sphere(0.026 * k, ink()), s * 0.085 * k, -0.375 * k, 1.27 * k) for s in (-1, 1)), *(place(disc(0.045 * k, 0.012, painted('#dd7f6e'), edge=0.004), s * 0.13 * k, -0.34 * k, 1.17 * k, turn=s * 22, tilt=-96) for s in (-1, 1))]
    things += [place(disc(0.055 * k, 0.03, painted('#e0b23c'), edge=0.01), 0, -0.44 * k, 0.42 * k, tilt=-90)]
    for a in range(6):
        t = a * math.pi / 3
        things.append(place(sphere(0.06 * k, painted(apron)), 0.1 * k * math.cos(t), -0.405 * k, 0.36 * k + 0.1 * k * math.sin(t)))
    return join(*things)


def rings(colours):
    things = [disc(0.5, 0.13, oak(), edge=0.03), place(lathe([(0.07, 0), (0.07, 1.3, 0.05), (0, 1.34)], oak()), 0, 0, 0.1)]
    z = 0.13
    for k, colour in enumerate(colours):
        r = 0.47 - 0.05 * k
        things.append(place(lathe([(r - 0.1, 0), (r, 0.1, 0.09), (r - 0.1, 0.2), (0.08, 0.2)], painted(colour)), 0, 0, z))
        z += 0.2
    things.append(place(sphere(0.13, painted('#c8412f')), 0, 0, z - 0.02))
    return join(*things)


def drum(side, rim):
    things = [lathe([(0.55, 0), (0.55, 0.62)], painted(side)), place(lathe([(0.58, 0), (0.59, 0.03, 0.02), (0.58, 0.12)], painted(rim))), place(lathe([(0.58, 0), (0.59, 0.09, 0.02), (0.55, 0.12, 0.02), (0.53, 0.09), (0, 0.09)], painted(rim)), 0, 0, 0.53), place(disc(0.53, 0.02, paper(), edge=0), 0, 0, 0.62)]
    for k in range(20):
        a, b = k * math.pi / 10, (k + 1) * math.pi / 10
        low, high = (0.09, 0.55) if k % 2 else (0.55, 0.09)
        things.append(stick((0.56 * math.cos(a), 0.56 * math.sin(a), low), (0.56 * math.cos(b), 0.56 * math.sin(b), high), 0.013, linen('#f4ecd8')))
    return join(*things)


def ball(r, colours):
    """Six fields from pole to pole."""
    points, faces, slots = [], [], []
    n, m = 96, 48
    for j in range(m + 1):
        b = math.pi * j / m
        points += [(r * math.sin(b) * math.cos(2 * math.pi * k / n), r * math.sin(b) * math.sin(2 * math.pi * k / n), r * math.cos(b)) for k in range(n)]
    for j in range(m):
        for k in range(n):
            faces.append([j * n + k, (j + 1) * n + k, (j + 1) * n + (k + 1) % n, j * n + (k + 1) % n])
            slots.append(k * 6 // n % len(colours))
    thing = solid(points, faces, rubber(colours[0]), smooth=80)
    for colour in colours[1:]:
        thing.data.materials.append(rubber(colour))
    for face, slot in zip(thing.data.polygons, slots):
        face.material_index = slot
    return thing


def horse(coat, saddle, mane):
    """A rocking horse, cut from a board."""
    body = 'M-60 -8C-64 18 -52 40 -30 42C-8 42 8 38 22 44C30 56 34 72 42 84L48 98L56 88C68 86 82 74 88 64C90 56 82 52 74 56C66 60 62 58 60 52C58 40 60 24 54 12L62 -34L70 -52L52 -54L42 -30L34 0L-22 0L-38 -28L-34 -52L-54 -54L-56 -26Z'
    shape = Symbol(trace(body)).scale(0.0125)
    things = [place(extrude(shape, 0.24, painted(coat), 0.04), 0, 0.12, 0.92, tilt=-90)]
    strand = Symbol(trace('M46 98C34 92 22 74 18 48C12 58 14 84 28 100C34 106 42 104 46 98Z')).scale(0.0125)
    tail = Symbol(trace('M-56 36C-74 34 -86 14 -82 -14C-74 -4 -66 8 -54 14Z')).scale(0.0125)
    things += [place(extrude(one, 0.3, painted(mane), 0.03), 0, 0.15, 0.92, tilt=-90) for one in (strand, tail)]
    things += [place(extrude(Symbol(trace('M-30 46C-24 34 6 34 14 46C10 20 -4 10 -8 10C-14 10 -28 22 -30 46Z')).scale(0.0125), 0.32, painted(saddle), 0.03), 0, 0.16, 0.92, tilt=-90)]
    arc = [(1.0 * math.sin(a), 1.62 - 1.62 * math.cos(a)) for a in np.linspace(-0.72, 0.72, 40)]
    things += [place(extrude(line([(x * 1.05, z) for x, z in arc], 0.12), 0.09, painted(saddle), 0.02), 0, y, 0.1, tilt=-90) for y in (-0.16, 0.25)]
    things += [place(sphere(0.035, ink()), 0.78, -0.125, 1.82)]
    return join(*things)


def duck():
    yellow = painted('#efc040')
    body = lathe([(0.0, 0), (0.3, 0.05, 0.2), (0.36, 0.26, 0.2), (0.2, 0.46, 0.2), (0, 0.5)], yellow)
    things = [place(body, 0, 0, 0.24), place(sphere(0.21, yellow), 0.22, 0, 0.62), place(lathe([(0.075, 0), (0.07, 0.1, 0.03), (0, 0.17)], painted('#e07a2c')), 0.4, 0, 0.8, turn=-90, tilt=90), place(lathe([(0.12, 0), (0, 0.26)], yellow), -0.26, 0, 0.52, turn=90, tilt=50)]
    things += [place(sphere(0.03, ink()), 0.31, -0.18, 0.84), box(0.9, 0.3, 0.08, painted('#2f7f8f'), 0, 0, 0.17), *(place(wheel(0.13, '#c8412f', 0.07), x, -0.15, 0.13) for x in (-0.28, 0.28))]
    return join(*things)


def top(colours):
    line_ = [[(0.03, 0), (0.05, 0.1), (0.34, 0.34)], [(0.34, 0.34), (0.5, 0.5, 0.05), (0.47, 0.6)], [(0.47, 0.6), (0.3, 0.74)], [(0.3, 0.74), (0.08, 0.86), (0.055, 0.9)], [(0.055, 0.9), (0.05, 1.12), (0.1, 1.16, 0.04), (0.08, 1.26, 0.04), (0, 1.27)]]
    return join(*(lathe(points, painted(colour)) for points, colour in zip(line_, colours)))


def robot():
    tin, red, dark = enamel('#7fa9ad'), enamel('#c8412f'), enamel('#33424d')
    things = [box(0.78, 0.5, 0.8, tin, 0, 0, 0.62, round=0.06), box(0.56, 0.44, 0.46, tin, 0, 0, 1.52, round=0.07), box(0.2, 0.2, 0.12, dark, 0, 0, 1.41), box(0.46, 0.03, 0.34, enamel('#efe4c8'), 0, -0.25, 0.94, round=0.012)]
    things += [box(0.26, 0.38, 0.5, dark, s * 0.2, 0, 0.12, round=0.05) for s in (-1, 1)] + [box(0.32, 0.5, 0.15, red, s * 0.2, -0.05, 0, round=0.05) for s in (-1, 1)]
    things += [box(0.15, 0.2, 0.62, red, s * 0.49, 0, 0.74, s * 4, round=0.05) for s in (-1, 1)] + [place(sphere(0.11, dark), s * 0.5, 0, 0.6) for s in (-1, 1)]
    things += [place(disc(0.085, 0.04, glow('#ffd98a', 1.1), edge=0.01), s * 0.13, -0.21, 1.8, tilt=-90) for s in (-1, 1)] + [box(0.24, 0.03, 0.045, dark, 0, -0.21, 1.6, round=0.01)]
    things += [place(disc(0.05, 0.03, enamel(c), edge=0.01), x, -0.262, 1.17, tilt=-90) for x, c in ((-0.12, '#c8412f'), (0.02, '#e0b23c'), (0.15, '#4f8a6a'))]
    things += [stick((0, 0, 1.97), (0, 0, 2.2), 0.018, steel()), place(sphere(0.055, red), 0, 0, 2.18)]
    return join(*things)


def block(sign, colour, face, size=0.62):
    cube = rounded_box(size, size, size, 0.05, maple(), seed=sign)
    plate = place(join(extrude(rect(size * 0.78, size * 0.78, 0.05), 0.012, painted(colour), 0.004), place(extrude(letter(sign, size * 0.52), 0.012, painted(face), 0.003), 0, 0, 0.012)), 0, -size / 2, size / 2, tilt=-90)
    return join(cube, plate)


def book(w, d, h, colour, band='#e0b23c'):
    """It stands with its back to us."""
    return join(box(w, d, h, leather(colour), round=min(w * 0.4, 0.06)), *(box(w + 0.006, 0.1, 0.035, painted(band), 0, -d / 2 + 0.046, h * k, round=0.01) for k in (0.16, 0.8)))


@view(look=(0, 0, 1.98), distance=18.6, height=4, turn=-3, lens=80, fstop=16, table=[], light=108, power=1.25, key=0.7, dark=0.15)
def toys():
    board = cherry()
    things = [box(30, 0.3, 20, paper('#9cc3b4'), 0, 1.35, -8, round=0.01)]
    # Wallpaper: stripes, and a star or a flower between them.
    things += [box(0.42, 0.03, 20, paper('#bcd8c4'), x, 1.2, -8, round=0.01) for x in np.arange(-5.6, 5.7, 0.8)]
    sign = place(extrude(STAR(0.12), 0.02, paper('#e9b44c'), 0.004), 0, 0, 0, tilt=-90)
    dot = place(join(*(place(disc(0.05, 0.02, paper('#d9583f'), edge=0.005), 0.065 * math.cos(a), 0.065 * math.sin(a)) for a in np.arange(0, 6, math.pi / 2.5)), disc(0.04, 0.03, paper('#f6e3a0'), edge=0.005)), tilt=-90)
    for i, x in enumerate(np.arange(-5.2, 5.3, 0.8)):
        for j in range(16):
            things.append(place(sign if (i + j) % 2 else dot, x, 1.19, -0.8 + j * 0.62 + 0.31 * (i % 2)))
    things += [box(16, 2.6, 0.2, board, 0, 0.0, z - 0.2, round=0.03) for z in (-0.72, 2.32)]
    things += [box(16, 1.4, 0.2, board, 0, 0.6, 5.35, round=0.03)]
    # A lamp under the upper shelf: in its shadow a third of the pieces would be black.
    things += [box(11, 0.5, 0.02, glow('#ffe6bd', 8), 0, -0.7, 2.105, round=0.005), box(16, 0.1, 0.12, board, 0, -1.24, 2.03, round=0.02)]
    # The lower shelf.
    low = -0.72
    things += [place(engine('#c8412f', '#2f5d7c'), -2.05, -0.35, low, 4), place(wagon('#4f8a6a', ['#e0b23c', '#d9583f', '#f4ecd8']), -3.75, -0.32, low, 2)]
    things += [place(rings(['#c8412f', '#e07a2c', '#e0b23c', '#4f8a6a', '#2f7f8f', '#6a5a94'][:5]), -3.0, 0.62, low)]
    for x, h, colours in ((-0.36, 1.9, ('#a8323a', '#e0b23c', '#f4ecd8')), (0.52, 1.48, ('#2f5d7c', '#d9583f', '#f0d9a6')), (1.18, 1.1, ('#4f8a6a', '#e9a23b', '#f4ecd8')), (1.66, 0.76, ('#6a5a94', '#c8412f', '#e0b23c'))):
        things.append(place(nesting(h, *colours), x, -0.15 - (1.9 - h) * 0.35, low, -4))
    things += [place(robot(), 2.95, 0.05, low, -14), place(ball(0.42, ['#d9583f', '#f4ecd8', '#2f7f8f', '#f4ecd8', '#e0b23c', '#f4ecd8']), 2.22, -0.72, low + 0.42, 20, 24, 20)]
    things += [place(drum('#a8323a', '#e0b23c'), 4.15, -0.15, low), stick((3.7, -0.5, low + 0.72), (4.55, 0.25, low + 0.78), 0.03, maple())]
    # The upper shelf.
    high = 2.32
    things += [place(horse('#f0e2c4', '#a8323a', '#6a4636'), -2.55, 0.1, high, 0)]
    x = -4.65
    for w, h, colour in ((0.26, 1.55, '#2f5d7c'), (0.34, 1.75, '#a8323a'), (0.22, 1.45, '#e0b23c'), (0.3, 1.68, '#4f6f52')):
        things.append(place(book(w, 1.0, h, colour, '#f0d9a6'), x, 0.2, high))
        x += w + 0.015
    for sign, colour, face, bx, bz, t in (('A', '#c8412f', '#f4ecd8', -0.86, 0, 4), ('B', '#2f7f8f', '#f4ecd8', -0.16, 0, -7), ('C', '#e0b23c', '#5a3626', -0.52, 0.62, 9)):
        things.append(place(block(sign, colour, face), bx, -0.45, high + bz, t))
    things += [place(top(['#e0b23c', '#c8412f', '#f4ecd8', '#2f5d7c', '#e0b23c']), 0.78, -0.35, high, 30, 0, 0), place(sailboat('#a8323a', '#f3e6c8', '#7fb3b8', 1.75), 2.1, 0.45, high + 0.12, 6), box(0.9, 0.3, 0.12, oak(), 2.1, 0.45, high), place(duck(), 3.0, -0.55, high, -8, 0, 0, 1.0)]
    x = 3.72
    for w, h, colour in ((0.32, 1.62, '#c8745a'), (0.24, 1.42, '#3d6a7a'), (0.36, 1.78, '#7a4a68'), (0.28, 1.55, '#d9a23b')):
        things.append(place(book(w, 1.0, h, colour, '#f0d9a6'), x, 0.25, high))
        x += w + 0.015
    skittle = lambda c: join(lathe([(0.12, 0), (0.17, 0.22, 0.2), (0.07, 0.52, 0.1), (0.1, 0.68, 0.08), (0, 0.78)], painted(c)), place(lathe([(0.087, 0), (0.074, 0.05)], painted('#f4ecd8')), 0, 0, 0.46))
    for k, c in enumerate(('#c8412f', '#e0b23c', '#2f7f8f')):
        things.append(place(skittle(c), -1.62 + 0.0 * k + 0.24 * k, -0.86 + 0.14 * (k % 2), high))
    return things


# ---------- the garden table ----------


def cup(outside, inside, tea='#8a4a1f', r=0.42):
    body = lathe([(r * 0.5, 0), (r * 0.6, 0.05, 0.03), (r * 0.95, 0.34, 0.2), (r, 0.52, 0.015), (r * 0.93, 0.52, 0.015), (r * 0.86, 0.36, 0.1), (0, 0.34)], glaze(outside))
    drink = place(disc(r * 0.88, 0.012, glaze(tea), edge=0), 0, 0, 0.42)
    a = np.linspace(-1.75, 1.75, 30)
    ear = place(extrude(line([(r * 0.86 + 0.2 * math.cos(t), 0.28 + 0.16 * math.sin(t)) for t in a], 0.075), 0.08, glaze(outside), 0.03), 0, 0.04, 0, tilt=-90)
    saucer = lathe([(0.3, 0), (0.42, 0.02, 0.03), (0.74, 0.12, 0.02), (0.73, 0.145, 0.015), (0.42, 0.05, 0.05), (0, 0.045)], glaze(inside))
    return join(saucer, place(body, 0, 0, 0.05), place(drink, 0, 0, 0.05), place(ear, 0, 0, 0.05))


def pot(body, lid):
    curve = [(0.42, 0), (0.5, 0.04, 0.04), (0.8, 0.45, 0.4), (0.62, 0.92, 0.3), (0.4, 1.04, 0.02), (0.4, 1.0)]
    things = [lathe(curve, glaze(body)), place(lathe([(0.43, 0), (0.44, 0.04, 0.02), (0.28, 0.15, 0.1), (0.07, 0.2, 0.04), (0.06, 0.25), (0.13, 0.35, 0.09), (0, 0.42)], glaze(lid)), 0, 0, 1.02)]
    spout = []
    for u in np.linspace(0, 1, 26):
        spout.append(place(sphere(0.19 - 0.1 * u, glaze(body)), 0.6 + 0.72 * u, 0, 0.32 + 0.62 * u**1.7 - (0.19 - 0.1 * u)))
    things += spout
    a = np.linspace(-1.9, 1.9, 40)
    things.append(place(extrude(line([(-0.66 - 0.42 * math.cos(t), 0.55 + 0.32 * math.sin(t)) for t in a], 0.11), 0.13, glaze(lid), 0.05), 0, 0.065, 0, tilt=-90))
    return join(*things)


def flower(petal, heart, n=9, r=0.34, long=0.3, seed=0):
    """A daisy that looks up."""
    leaf = pebble_shape(long, long * 0.46, 0.05, paper(petal), seed, 0.03)
    things = [place(leaf, r * 0.62 * math.cos(a), r * 0.62 * math.sin(a), 0.03, math.degrees(a), 0, -14) for a in np.linspace(0, 2 * math.pi, n, endpoint=False)]
    if n > 7:
        things += [place(leaf, r * 0.45 * math.cos(a), r * 0.45 * math.sin(a), 0.07, math.degrees(a), 0, -26) for a in np.linspace(0.3, 0.3 + 2 * math.pi, n, endpoint=False)]
    return join(*things, place(lathe([(0.02, 0), (r * 0.34, 0.03, 0.03), (r * 0.26, 0.1, 0.05), (0, 0.13)], felt(heart)), 0, 0, 0.04))


def leaf(long, colour, seed=0):
    s = np.linspace(0, 1, 24)
    half = 0.24 * long * np.sin(math.pi * s**0.8)
    x = (s - 0.0) * long
    lift = 0.16 * long * np.sin(math.pi * s * 0.9)
    points = [(a, 0, c - 0.03) for a, c in zip(x, lift)] + [(a, h, c) for a, h, c in zip(x, half, lift)] + [(a, -h, c) for a, h, c in zip(x, half, lift)]
    n = len(s)
    faces = [[k, k + 1, n + k + 1, n + k] for k in range(n - 1)] + [[k + 1, k, 2 * n + k, 2 * n + k + 1] for k in range(n - 1)]
    return solid(points, faces, painted(colour), seed, smooth=30)


def lemon():
    return place(lathe([(0, 0), (0.05, 0.03, 0.03), (0.2, 0.14, 0.12), (0.3, 0.42, 0.3), (0.2, 0.7, 0.12), (0.06, 0.8, 0.03), (0, 0.84)], wax('#efc52f')))


def slice_(rind='#efc52f', flesh='#f4d44e'):
    things = [disc(0.3, 0.07, wax(rind), edge=0.015), place(disc(0.265, 0.004, painted('#fbf3d3'), edge=0), 0, 0, 0.07)]
    for k in range(9):
        a = k * 2 * math.pi / 9
        cell = Symbol([[(0.04, 0), (0.22, -0.066), (0.235, 0), (0.22, 0.066)]]).turn(math.degrees(a))
        things.append(place(extrude(cell, 0.012, enamel(flesh), 0.004), 0, 0, 0.07))
    return join(*things)


def strawberry(seed=0):
    red = lathe([(0, 0), (0.05, 0.01, 0.03), (0.15, 0.2, 0.12), (0.17, 0.31, 0.1), (0.06, 0.37, 0.05), (0, 0.36)], wax('#c62f2c'), seed)
    luck = chance('berry', seed)
    things = [red] + [place(sphere(0.011, painted('#f0cf6a')), 0.148 * math.cos(a), 0.148 * math.sin(a), 0.19 + luck.uniform(-0.02, 0.09)) for a in np.arange(0, 6.2, 0.52)]
    green = leaf(0.15, '#4d7a3c')
    return join(*things, *(place(green, 0, 0, 0.36, a * 72) for a in range(5)))


def bun(kind):
    if kind == 'ring':
        a = np.linspace(0, 2 * math.pi, 40, endpoint=False)
        ring_ = lathe([(0.13, 0.12, 0), (0.2, 0.0, 0.08), (0.3, 0.0, 0.08), (0.38, 0.11, 0.1), (0.3, 0.22, 0.1), (0.2, 0.22, 0.08), (0.13, 0.12)], clay('#d79a55'))
        icing = place(lathe([(0.15, 0.1), (0.2, 0.13, 0.05), (0.31, 0.13, 0.05), (0.36, 0.06)], glaze('#ef9fa6')), 0, 0, 0.1)
        luck = chance('sprinkles')
        bits = [place(rounded_box(0.05, 0.016, 0.016, 0.007, painted(luck.choice(['#f6f0e2', '#e0b23c', '#4f8fa8', '#c8412f']))), 0.255 * math.cos(t) + luck.uniform(-0.05, 0.05), 0.255 * math.sin(t) + luck.uniform(-0.05, 0.05), 0.222, luck.uniform(0, 180)) for t in a]
        return join(ring_, icing, *bits)
    cake = lathe([(0.2, 0), (0.28, 0.26, 0.02), (0.31, 0.3, 0.05), (0, 0.32)], paper('#e6d3b0'))
    cream = [place(lathe([(0.02, 0), (0.28 - 0.08 * k, 0.05, 0.05), (0.2 - 0.07 * k, 0.12, 0.05), (0, 0.13)], wax('#f8ead8' if kind == 'cream' else '#c98f6a')), 0, 0, 0.28 + 0.09 * k) for k in range(3)]
    return join(cake, *cream, place(sphere(0.085, wax('#b8232a')), 0, 0, 0.53))


def bunch(pot_, colours, leaves, seed=0, r=0.75, n=15):
    luck = chance('bunch', seed)
    things = [pot_]
    for k in range(n * 2):
        a, d = k * 2.4, r * 0.85 * math.sqrt((k + 0.5) / (n * 2))
        things.append(place(leaf(0.62, leaves[k % len(leaves)]), d * math.cos(a) * 0.7, d * math.sin(a) * 0.7, 0.98 + 0.25 * (1 - d / r), math.degrees(a) + luck.uniform(-30, 30), 0, 10))
    for k in range(n):
        a, d = k * 2.4 + 0.5, r * math.sqrt((k + 0.4) / n)
        petal, heart, count = colours[k % len(colours)]
        things.append(place(flower(petal, heart, count, 0.3 + 0.05 * (k % 3)), d * math.cos(a), d * math.sin(a), 1.32 - 0.32 * (d / r) ** 2, luck.uniform(0, 60), -28 * d / r * math.sin(a), 28 * d / r * math.cos(a)))
    return join(*things)


@view(look=(0, 0.05, 0.3), distance=17.5, height=57, turn=-14, lens=72, fstop=16, table=[], light=22, power=1.12, key=0.7, dark=0.12)
def garden():
    luck = chance('garden')
    cloth = chequered(26, 26, felt('#f0e6cf'), felt('#86adb6'), None, 0, seed='cloth', gap=0.0)
    cloth = place(cloth, 0, 0, 0, 32, scale=0.62)
    things = [cloth]
    vase = lathe([(0.34, 0), (0.42, 0.05, 0.04), (0.52, 0.5, 0.3), (0.42, 0.95, 0.1), (0.46, 1.02, 0.02), (0.38, 1.02), (0.36, 0.9)], glaze('#2f6f86'))
    things += [place(bunch(vase, [('#f6f0e2', '#e0a52c', 11), ('#d9583f', '#5a3626', 7), ('#e9b44c', '#7a4a2a', 9), ('#c978a0', '#e0b23c', 8), ('#f6f0e2', '#e0a52c', 11), ('#7f8fc8', '#f0d060', 8)], ['#4d7a4c', '#6b9150', '#3d6a4a'], 1, 1.0, 19), -2.35, 1.95, 0)]
    things += [place(pot('#d9583f', '#c04a34'), 0.65, 1.55, 0, -28)]
    things += [place(cup('#f6f0e2', '#d9583f'), -0.55, -0.75, 0, -40), place(cup('#e9b44c', '#f6f0e2'), 2.75, 0.75, 0, 205)]
    # Lemons on their board, a knife beside them.
    things += [place(tile(2.3, 1.45, 0.12, oak(), 0.22), -2.75, -1.55, 0, 16)]
    things += [lay(lemon(), -3.3, -1.45, 0.12, 40), place(slice_(), -2.45, -1.3, 0.12), place(slice_(), -2.12, -1.62, 0.12, 20, 0, 8), place(slice_(), -2.62, -1.88, 0.12, 50)]
    blade = Symbol(trace('M0 -7L70 -7C86 -6 96 0 100 8L0 8Z')).scale(0.0105)
    things += [place(extrude(blade, 0.02, steel(), 0.006), -2.9, -2.45, 0.02, 9), place(rounded_box(0.62, 0.17, 0.1, 0.045, walnut()), -3.2, -2.5, 0, 9)]
    # A bowl of strawberries.
    bowl = lathe([(0.4, 0), (0.46, 0.04, 0.03), (0.98, 0.5, 0.35), (1.0, 0.56, 0.02), (0.93, 0.56, 0.02), (0.72, 0.22, 0.3), (0, 0.12)], glaze('#f3ead4', 0.6))
    things.append(place(bowl, 1.35, -1.55, 0))
    for k in range(26):
        a, d = k * 2.4, 0.72 * math.sqrt((k % 19 + 0.3) / 19)
        things.append(place(strawberry(k % 4), 1.35 + d * math.cos(a), -1.55 + d * math.sin(a), 0.3 + (0.3 if k >= 19 else 0.16) * (1 - d), luck.uniform(0, 360), luck.uniform(70, 130), luck.uniform(-30, 30)))
    # A plate of cakes.
    plate = lathe([(0.6, 0), (0.7, 0.02, 0.03), (1.1, 0.12, 0.02), (1.09, 0.15, 0.015), (0.7, 0.05, 0.06), (0, 0.045)], glaze('#4f8f8a'))
    things += [place(plate, 3.55, -1.15, 0), place(bun('ring'), 3.2, -1.4, 0.05), place(bun('cream'), 3.92, -1.42, 0.05), place(bun('nut'), 3.6, -0.72, 0.05, 0)]
    things += [place(bun('ring'), 2.55, -2.75, 0.0, 30)]
    # What fell on the cloth.
    for x, y, c in ((-0.95, 0.75, ('#f6f0e2', '#e0a52c', 11)), (-1.4, -2.35, ('#c978a0', '#e0b23c', 8)), (3.9, 2.0, ('#e9b44c', '#7a4a2a', 9)), (0.2, -2.6, ('#f6f0e2', '#e0a52c', 11)), (2.3, 2.35, ('#7f8fc8', '#f0d060', 8)), (-4.1, 0.35, ('#d9583f', '#5a3626', 7))):
        things += [place(flower(*c), x, y, 0.02, x * 50, 6), place(leaf(0.55, '#5b8a4c'), x + 0.18, y - 0.1, 0.02, x * 70)]
    things += [place(strawberry(1), 0.05, -1.95, 0.1, 30, 95), place(lemon(), -3.9, 1.4, 0.02, 20, 82), place(strawberry(2), -0.05, 0.35, 0.1, 200, 95)]
    spoon = join(place(pebble_shape(0.34, 0.24, 0.06, steel(), 1, 0), 0.62, 0, 0), stick((-0.45, 0, 0.03), (0.5, 0, 0.03), 0.026, steel()))
    things += [place(spoon, 0.35, -0.85, 0.01, 65), place(spoon, 1.95, 0.15, 0.01, 140)]
    return things


# ---------- the night window ----------


def sky(low, high, bottom, top_):
    """Light from low to high, as between two heights."""
    mat = bpy.data.materials.new('sky')
    mat.use_nodes = True
    g = Graph(mat.node_tree)
    z = g.split(g.node('ShaderNodeNewGeometry', out='Position'))[2]
    colour = g.mix(low, high, g.smooth(z, bottom, top_))
    g.node('ShaderNodeOutputMaterial', {'Surface': g.node('ShaderNodeEmission', {'Color': colour, 'Strength': 1.0}, out='Emission')})
    return mat


def cat(coat, light):
    """It sits with its back to us and looks out."""
    fur, pale = felt(coat), felt(light)
    things = [lathe([(0.42, 0), (0.56, 0.1, 0.1), (0.54, 0.42, 0.3), (0.3, 1.0, 0.3), (0.24, 1.2)], fur), place(sphere(0.34, fur), 0, 0.02, 1.08)]
    things += [place(lathe([(0.13, 0), (0.1, 0.12, 0.05), (0, 0.27)], fur, sides=48), s * 0.2, 0.0, 1.6, roll=s * 14) for s in (-1, 1)]
    a = np.linspace(-0.2, 2.5, 60)
    tail = [(0.5 + 0.34 * t, -0.36 + 0.16 * math.sin(t * 2.4)) for t in a]
    things += [place(sphere(0.105, fur if k < 48 else pale), x, y, 0.0) for k, (x, y) in enumerate(tail)]
    things += [place(lathe([(r, z), (r + 0.012, z + 0.04), (r - 0.02, z + 0.08)], pale), 0, 0, 0) for r, z in ((0.5, 0.52), (0.43, 0.72), (0.35, 0.92))]
    return join(*things)


def candle(h, wax_='#f0e2c0'):
    dish = lathe([(0.3, 0), (0.42, 0.04, 0.03), (0.46, 0.12, 0.02), (0.44, 0.13, 0.01), (0.38, 0.05, 0.03), (0, 0.045)], brass())
    flame = lathe([(0, 0), (0.05, 0.05, 0.04), (0.065, 0.13, 0.06), (0.03, 0.25, 0.05), (0, 0.36)], glow('#ffb648', 34), sides=32)
    return join(dish, place(lathe([(0.15, 0), (0.15, h, 0.03), (0.06, h - 0.03), (0, h - 0.05)], wax(wax_)), 0, 0, 0.045), stick((0, 0, h - 0.05), (0, 0, h + 0.1), 0.012, ink()), place(flame, 0, 0, h + 0.09))


def curtain(w, h, colour, seed=0):
    luck = chance('curtain', seed)
    x = np.linspace(0, w, 90)
    fold = 0.13 * np.sin(x / w * 2 * math.pi * 4.5) + 0.04 * np.sin(x * 9 + luck.uniform(0, 6))
    n, rows = len(x), 24
    points, faces = [], []
    for j in range(rows + 1):
        v = j / rows
        # Tied back: narrow at a third of its height.
        pinch = 1 - 0.5 * math.exp(-(((v - 0.36) / 0.2) ** 2))
        points += [(a * pinch, b * (0.6 + 0.4 * pinch), v * h) for a, b in zip(x, fold)]
    for j in range(rows):
        faces += [[j * n + k, j * n + k + 1, (j + 1) * n + k + 1, (j + 1) * n + k] for k in range(n - 1)]
    return solid(points, faces, felt(colour), seed, smooth=60)


@view(look=(0, 0, 3.15), distance=20, height=6, turn=3, lens=74, fstop=22, table=[], light=100, power=0.66, key=0.55, dark=0.2)
def night():
    luck = chance('night')
    things = [box(80, 0.2, 60, sky('#5b6fae', '#16224f', 0.6, 6.5), 0, 22, -20, round=0.01)]
    # The town, its lamps lit.
    lamps = [glow('#ffce73', 1.5), glow('#ffb65a', 1.3)]
    walls = ['#5d7196', '#8a6a7e', '#6f8c98', '#a07a63', '#7a7fa8', '#93866f', '#5f8a86']
    roofs = ['#3a3f66', '#7e3f48', '#2f5568', '#5b3b52', '#434a70', '#8a4f3a', '#31506a']
    n = 0
    for y, base, count in ((9.5, 0.5, 9), (6.6, -0.5, 8), (4.0, -1.6, 7)):
        for k in range(count):
            w, h = luck.uniform(1.15, 1.6), luck.uniform(1.0, 1.9)
            one = house(w, 1.1, h, walls[n % 7], roofs[(n * 3) % 7], n, door='#3b2f3d', panes='#ffcf78', trim='#d8d2c8', floors=1 + (h > 1.45))
            for slot in one.material_slots:
                if slot.material == enamel('#ffcf78'):
                    slot.material = lamps[n % 2]
            things.append(place(one, (k - (count - 1) / 2) * 1.62 + luck.uniform(-0.1, 0.1), y, base, luck.uniform(-6, 6)))
            n += 1
    things += [place(tree(luck.uniform(1.6, 2.4), '#3f6a68', 'pine', k), x, y, z) for k, (x, y, z) in enumerate(((-2.6, 5.3, -0.9), (0.9, 5.4, -0.8), (3.2, 8.2, 0.2), (-4.2, 8.4, 0.1), (1.9, 2.9, -1.9), (-0.8, 8.3, 0.2)))]
    # Church tower.
    tower = join(box(0.95, 0.95, 3.0, painted('#8d8aa8')), place(lathe([(0.75, 0), (0.0, 1.5)], painted('#33406b'), sides=4, smooth=10), 0, 0, 3.0, 45), place(disc(0.27, 0.05, lamps[0], edge=0.01), 0, -0.48, 2.45, tilt=-90), box(0.26, 0.05, 0.5, lamps[1], 0, -0.48, 1.3, round=0.01))
    things.append(place(tower, -1.75, 8.0, 0.2, 5))
    things += [place(disc(1.0, 0.1, glow('#fff0c4', 1.25), edge=0.03), 2.15, 14, 5.0, tilt=-90)]
    things += [place(disc(r, 0.02, glow('#f0d9a0', 1.1), edge=0.005), 2.15 + x, 13.9, 5.0 + z, tilt=-90) for x, z, r in ((-0.3, 0.3, 0.2), (0.34, -0.1, 0.27), (-0.2, -0.42, 0.15), (0.2, 0.55, 0.11))]
    for k in range(46):
        x, z = luck.uniform(-5.8, 5.8), luck.uniform(3.2, 7.0)
        if math.hypot(x - 2.15, z - 5.0) > 1.3:
            things.append(place(extrude(STAR(luck.uniform(0.05, 0.13)), 0.02, glow('#fff3cf', 1.4), 0), x, 16, z, luck.uniform(0, 0), -90))
    things += [place(extrude(cloud_(w), 0.14, painted(c), 0.05), x, 13, z, tilt=-90) for w, x, z, c in ((2.6, -2.9, 5.2, '#7f8fc4'), (1.9, 3.5, 3.9, '#94a2d0'), (1.7, 0.2, 6.0, '#6c7cb4'), (2.0, -0.4, 4.1, '#8896ca'))]
    # The wall, the window and its sill.
    wall, white = paper('#3f6f7c'), painted('#ece4d2')
    things += [box(6, 0.3, 14, wall, s * 6.55, 0.2, -4, round=0.01) for s in (-1, 1)] + [box(20, 0.3, 4, wall, 0, 0.2, 5.95, round=0.01), box(20, 0.3, 6, wall, 0, 0.2, -5.9, round=0.01)]
    sign = place(extrude(STAR(0.1), 0.02, paper('#e0b665'), 0.003), tilt=-90)
    things += [place(sign, s * (3.95 + 0.55 * i), 0.04, -0.4 + 0.55 * j + 0.27 * (i % 2)) for s in (-1, 1) for i in range(4) for j in range(14)]
    things += [box(0.3, 0.5, 6.1, white, s * 3.55, 0.05, 0.0) for s in (-1, 1)] + [box(7.4, 0.5, 0.3, white, 0, 0.05, 5.75), box(0.16, 0.24, 5.9, white, 0, 0.1, 0.1, round=0.02), box(7, 0.23, 0.16, white, 0, 0.1, 3.75, round=0.02)]
    things += [box(8.6, 1.7, 0.24, white, 0, -0.75, -0.02), box(8.2, 0.2, 0.3, white, 0, 0.0, -0.32)]
    sill = 0.22
    things += [place(cat('#c9793a', '#f0d6ae'), 0.75, -0.62, sill, 6)]
    things += [place(candle(0.95), -0.95, -0.95, sill), place(candle(0.5, '#c8553f'), -0.25, -0.7, sill)]
    pot_ = lathe([(0.3, 0), (0.42, 0.58, 0.02), (0.46, 0.58, 0.01), (0.46, 0.72, 0.02), (0.36, 0.72), (0.34, 0.6)], terracotta())
    plant = [pot_, *(place(leaf(0.95 + 0.25 * (k % 3), ['#4f8a5a', '#6ba05c', '#3f7660'][k % 3], k), 0.05 * math.cos(k * 2.4), 0.05 * math.sin(k * 2.4), 0.6, k * 137.5, 0, -62 + 26 * (k % 3)) for k in range(17))]
    things += [place(join(*plant), -2.75, -0.7, sill), place(cup('#d9583f', '#efe6d2', '#5a3018', 0.36), 2.25, -1.05, sill, 25)]
    z = sill
    for k, (w, h, c) in enumerate(((1.5, 0.24, '#2f5d7c'), (1.35, 0.2, '#b8432f'), (1.2, 0.26, '#d9a23b'))):
        things += [place(join(box(w, 0.95, h, leather(c), round=0.03), box(w - 0.12, 0.98, h - 0.08, paper(), 0.05, 0.02, 0.04, round=0.01)), 3.25, -0.62, z, 6 - 9 * k)]
        z += h
    things += [place(curtain(2.3, 7.2, '#b0443a', 1), -5.0, -0.3, -0.3), place(curtain(2.3, 7.2, '#b0443a', 2), 5.0, -0.3, -0.3, 180)]
    things += [stick((-5.4, -0.32, 6.45), (5.4, -0.32, 6.45), 0.07, brass())]
    return things


# ---------- the sewing box ----------


def spool(colour, h=0.95, r=0.34):
    wood = maple()
    core = lathe([(r, 0), (r, 0.09, 0.02), (r * 0.55, 0.15), (r * 0.55, h - 0.15), (r, h - 0.09), (r, h, 0.02), (r * 0.25, h, 0.01), (r * 0.22, h - 0.1), (0, h - 0.1)], wood)
    turns = []
    for z in np.linspace(0.15, h - 0.15, 21):
        turns += [(r * 0.86 + 0.012, z), (r * 0.86 - 0.004, z + (h - 0.3) / 42)]
    return join(core, lathe([(r * 0.5, 0.13), *turns, (r * 0.5, h - 0.13)], linen(colour), smooth=70))


def button(r, colour, holes_=4, kind='plain'):
    body = disc(r, 0.075, plastic(colour) if kind == 'plain' else painted(colour), edge=0.025, rim=r * 0.24, dish=0.028)
    spots = [(r * 0.2 * math.cos(a), r * 0.2 * math.sin(a)) for a in np.arange(math.pi / holes_, 6.28, 2 * math.pi / holes_)]
    return join(body, *(place(disc(r * 0.095, 0.004, ink('#2b2420'), edge=0), x, y, 0.047) for x, y in spots))


def yarn(r, colour, seed=0):
    luck = chance('yarn', seed)
    t = 0.045
    a = np.linspace(0, 2 * math.pi, 9)
    loop = lathe([(r + t * math.cos(b), t * math.sin(b)) for b in a], felt(colour), sides=72, smooth=80)
    things = [place(sphere(r, felt(shade(colour, -0.25))), 0, 0, -r)]
    for k in range(9):
        tilt, turn = luck.uniform(0, 180), luck.uniform(0, 360)
        for j in range(-4, 5):
            # Winds that lie side by side.
            near = math.sqrt(max(0.05, 1 - (j * t * 1.9 / r) ** 2))
            m = Matrix.Rotation(math.radians(turn), 4, 'Z') @ Matrix.Rotation(math.radians(tilt), 4, 'X') @ Matrix.Translation((0, 0, j * t * 1.9)) @ Matrix.Diagonal((near, near, 1, 1))
            one = loop.data.copy()
            one.transform(m)
            things.append(bpy.data.objects.new('wind', one))
    return place(join(*things), 0, 0, r)


def ribbon(r, colour, second):
    line_ = []
    for k in range(12):
        x = 0.14 + (r - 0.14) * k / 12
        line_ += [(x + 0.004, 0.4), (x + (r - 0.14) / 24, 0.42), (x + (r - 0.14) / 12 - 0.004, 0.4)]
    return join(lathe([(r, 0), (r, 0.4, 0.01), *line_[::-1], (0.12, 0.3), (0, 0.3)], card(colour), smooth=50), place(lathe([(r + 0.003, 0), (r + 0.003, 0.09)], card(second)), 0, 0, 0.16))


def cushion():
    red = felt('#c8412f')
    a = np.linspace(-math.pi / 2, math.pi / 2, 40)
    points, faces, n = [], [], 96
    for t in a:
        for k in range(n):
            b = 2 * math.pi * k / n
            r = 0.82 * math.cos(t) ** 0.8 * (1 - 0.11 * abs(math.cos(b * 3)) ** 8)
            points.append((r * math.cos(b), r * math.sin(b), 0.5 + 0.5 * math.sin(t) - 0.16 * math.exp(-((r / 0.2) ** 2)) * (t > 0)))
    faces = [[j * n + k, j * n + (k + 1) % n, (j + 1) * n + (k + 1) % n, (j + 1) * n + k] for j in range(len(a) - 1) for k in range(n)]
    things = [solid(points, faces, red, smooth=70), *(place(leaf(0.52, '#4f7f4a'), 0, 0, 0.88, k * 60 + 30, 0, 8) for k in range(6))]
    luck = chance('pins')
    for k in range(13):
        b, d = k * 2.4, 0.36 + 0.3 * (k % 3) / 2
        x, y = d * math.cos(b), d * math.sin(b)
        end = (x * 1.35, y * 1.35, 1.35 + luck.uniform(-0.1, 0.1))
        things += [stick((x, y, 0.8), end, 0.012, steel()), place(sphere(0.062, plastic(['#f4ecd8', '#e0b23c', '#4f8fa8', '#2f5d7c', '#d978a0'][k % 5])), end[0], end[1], end[2] - 0.05)]
    return join(*things)


def cloth(w, d, colours, spots=None):
    """Folded, one on the other."""
    things, z = [], 0
    for k, colour in enumerate(colours):
        things.append(box(w - 0.04 * (k % 2), d, 0.16, felt(colour), 0.02 * (k % 3), 0, z, k * 1.5 - 2, round=0.075))
        z += 0.15
    if spots:
        things += [place(disc(0.055, 0.006, paper(spots), edge=0.002), x + (0.13 if j % 2 else 0), y, z + 0.008, 0) for j, y in enumerate(np.arange(-d / 2 + 0.16, d / 2 - 0.1, 0.23)) for x in np.arange(-w / 2 + 0.18, w / 2 - 0.2, 0.26)]
    return join(*things)


def scissors():
    metal = steel(0.1)
    half = Symbol(trace('M-4 -6L4 -6C8 20 7 60 0 96C-6 60 -7 20 -4 -6Z')).scale(0.0175)
    grip = extrude(ring(0.3, 0.13), 0.12, enamel('#2f6f86'), 0.05)
    grip = place(grip, 0, -0.62, 0, scale=1)
    one = join(extrude(half, 0.045, metal, 0.015), stick((0, -0.05, 0.03), (0.0, -0.4, 0.05), 0.075, enamel('#2f6f86')), grip)
    return join(place(one, 0.0, 0, 0, 13), place(one, 0.0, 0, 0.05, -13), place(disc(0.07, 0.04, brass(), edge=0.012), 0, 0.02, 0.1))


def tape(r=0.62):
    a = np.linspace(0, 9 * math.pi, 300)
    spiral = [((0.16 + (r - 0.16) * t / a[-1]) * math.cos(t), (0.16 + (r - 0.16) * t / a[-1]) * math.sin(t)) for t in a]
    spiral += [(spiral[-1][0] - 0.1 * k, spiral[-1][1] - 0.012 * k * k) for k in range(1, 10)]
    return extrude(line(spiral, 0.03), 0.34, card('#efc64f'), 0.004)


@view(look=(0, 0, 0.2), distance=22, height=74, turn=0, lens=77, fstop=22, table=[], light=14, power=1.1, key=0.72, dark=0.1)
def sewing():
    luck = chance('sewing')
    things = [plank(40, 40, painted('#7f9f97'), 0.4, strips=26)]
    wood, deep = cherry(), 0.86
    # A box of nine rooms, each with its own floor.
    xs, ys = [-4.85, -1.75, 1.6, 4.85], [3.6, 1.15, -1.3, -3.65]
    floors = ['#e6d3b0', '#a9c4b4', '#d8a08a', '#d9b45f', '#efe3c8', '#8fb0bc', '#a4b98f', '#d9a7a0', '#e6d3b0']
    for i in range(3):
        for j in range(3):
            things.append(box(xs[i + 1] - xs[i], ys[j] - ys[j + 1], 0.06, felt(floors[j * 3 + i]), (xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2, 0, round=0.005))
    for k, x in enumerate(xs):
        things.append(box(0.24 if k in (0, 3) else 0.13, ys[0] - ys[3] + 0.24, deep if k in (0, 3) else deep - 0.1, wood, x, (ys[0] + ys[3]) / 2, 0, round=0.03))
    for k, y in enumerate(ys):
        things.append(box(xs[3] - xs[0], 0.24 if k in (0, 3) else 0.13, deep - 0.012 if k in (0, 3) else deep - 0.112, wood, 0, y, 0, round=0.03))
    f = 0.06
    # Thread.
    tones = ['#c8412f', '#e9a23b', '#2f7f8f', '#4f8a6a', '#f0e2c4', '#7a5a94', '#d978a0', '#2f5d7c', '#efc64f', '#a8452f', '#8fb7a4', '#5a3626']
    for k in range(12):
        things.append(place(place(spool(tones[k], 0.74), 0, 0, -0.37), -4.36 + 0.71 * (k % 4), 3.1 - 0.76 * (k // 4), f + 0.34, (k * 37) % 9 - 4, tilt=90))
    # Buttons, some lying on others.
    for k in range(74):
        x, y = luck.uniform(-1.45, 1.3), luck.uniform(1.47, 3.27)
        r = luck.uniform(0.15, 0.29)
        tone = tones[(k * 5) % 12]
        things.append(place(button(r, tone, 2 + 2 * (k % 2), 'plain' if k % 3 else 'wood'), x, y, f + 0.0058 * k, luck.uniform(0, 90), luck.uniform(-9, 9), luck.uniform(-9, 9)))
    things.append(place(cushion(), 3.25, 2.4, f, 10, scale=1.12))
    # Cloth, wool and ribbons.
    things += [place(cloth(1.35, 2.0, ['#2f5d7c', '#efe3c8', '#d9583f'], '#f6f0e2'), -4.02, -0.08, f), place(cloth(1.25, 1.95, ['#e0b23c', '#4f8a6a', '#8fb7c4'], '#2f5d7c'), -2.55, -0.08, f, 2)]
    things += [place(yarn(0.66, '#e9a23b', 1), -0.98, 0.32, f), place(yarn(0.6, '#c8553f', 2), 0.42, 0.42, f), place(yarn(0.55, '#4f8fa8', 3), -0.42, -0.68, f), place(yarn(0.57, '#f0e2c4', 4), 0.85, -0.6, f)]
    things += [stick((-1.4, -0.75, 1.05), (1.45, 0.7, 1.35), 0.045, maple()), stick((-1.3, 0.85, 1.2), (1.3, -0.95, 1.45), 0.045, maple()), place(sphere(0.1, painted('#c8412f')), -1.42, -0.78, 0.95), place(sphere(0.1, painted('#c8412f')), -1.32, 0.87, 1.1)]
    for x, y, r, a, b in ((2.38, 0.42, 0.6, '#d978a0', '#f6e3d0'), (3.62, 0.5, 0.52, '#2f7f8f', '#e0b23c'), (4.32, -0.45, 0.4, '#4f8a6a', '#f0e2c4'), (3.05, -0.62, 0.52, '#c8412f', '#f6f0e2'), (2.02, -0.8, 0.34, '#e9a23b', '#c8412f')):
        things.append(place(ribbon(r, a, b), x, y, f))
    # Scissors, the tape, and small things.
    things += [place(scissors(), -3.6, -2.55, f, 58, scale=0.95), place(tape(0.66), 0.0, -2.3, f, 20)]
    thimble = lathe([(0.2, 0), (0.21, 0.03, 0.01), (0.16, 0.3, 0.06), (0.06, 0.37, 0.03), (0, 0.37)], brass())
    things += [place(thimble, x, y, f) for x, y in ((-2.2, -1.75), (1.05, -1.72), (-1.35, -3.2))]
    for k in range(16):
        x, y = luck.uniform(-1.5, 1.35), luck.uniform(-3.4, -1.55)
        if math.hypot(x, y + 2.3) > 0.78:
            things.append(place(button(luck.uniform(0.13, 0.2), tones[(k * 7) % 12]), x, y, f, luck.uniform(0, 90)))
    for k in range(120):
        x, y = luck.uniform(1.85, 4.55), luck.uniform(-3.35, -1.5)
        bead = tones[k % 12]
        things.append(place(lathe([(0.05, 0), (0.12, 0.05, 0.05), (0.12, 0.13, 0.05), (0.05, 0.18), (0.035, 0.12)], (glaze if k % 2 else plastic)(bead), sides=40), x, y, f + 0.0022 * k, luck.uniform(0, 90), luck.uniform(-50, 50), luck.uniform(-50, 50)))
    return things


# ---------- the village ----------


def balloon(colours):
    n, m = 96, 40
    curve = profile([(0.2, 0), (0.42, 0.3, 0.2), (1.0, 1.25, 0.7), (0.8, 2.1, 0.6), (0, 2.35)])
    points = [(r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n), z) for r, z in curve for k in range(n)]
    faces = [[j * n + k, j * n + (k + 1) % n, (j + 1) * n + (k + 1) % n, (j + 1) * n + k] for j in range(len(curve) - 1) for k in range(n)]
    skin = solid(points, faces, paper(colours[0]), smooth=70)
    for colour in colours[1:]:
        skin.data.materials.append(paper(colour))
    for at_, face in enumerate(skin.data.polygons):
        face.material_index = (at_ % n) * 12 // n % len(colours)
    things = [skin, place(join(box(0.36, 0.36, 0.3, oak(), round=0.05), box(0.4, 0.4, 0.06, cherry(), 0, 0, 0.27, round=0.02)), 0, 0, -0.75)]
    things += [stick((sx * 0.15, sy * 0.15, -0.46), (sx * 0.15, sy * 0.15, 0.06), 0.012, linen('#f4ecd8')) for sx in (-1, 1) for sy in (-1, 1)]
    return join(*things)


def sheep():
    wool, dark = felt('#f4efe2'), felt('#4a4038')
    luck = chance('sheep')
    things = [place(sphere(0.13, wool), luck.uniform(-0.15, 0.15), luck.uniform(-0.07, 0.07), 0.12 + luck.uniform(0, 0.08)) for _ in range(12)]
    return join(*things, place(sphere(0.085, dark), 0.27, 0, 0.24), *(box(0.05, 0.05, 0.16, dark, sx * 0.13, sy * 0.07, 0, round=0.015) for sx in (-1, 1) for sy in (-1, 1)))


def mill():
    things = [lathe([(0.7, 0), (0.48, 1.7), (0.46, 1.72)], painted('#f4ecd8')), place(lathe([(0.56, 0), (0.5, 0.1, 0.05), (0.05, 0.6, 0.05), (0, 0.62)], painted('#a8452f')), 0, 0, 1.7), box(0.32, 0.05, 0.6, painted('#2f5d7c'), 0, -0.66, 0, round=0.02), box(0.22, 0.05, 0.24, enamel('#33424d'), 0, -0.575, 1.05, round=0.01)]
    arm = join(box(0.05, 0.05, 1.45, oak(), round=0.012), *(box(0.3, 0.025, 0.03, oak(), 0.13, 0, 0.35 + 0.15 * k, round=0.006) for k in range(8)), box(0.26, 0.012, 1.08, linen('#f4ecd8'), 0.14, 0.018, 0.33, round=0.004))
    things += [place(arm, 0, -0.66, 1.86, 0, 0, 22 + 90 * k) for k in range(4)] + [place(sphere(0.09, brass()), 0, -0.68, 1.77)]
    return join(*things)


@view(look=(0, 0.5, 0.5), distance=26, height=40, turn=-9, lens=72, fstop=22, table=[], light=48, power=1.12, key=0.7, dark=0.1)
def village():
    luck = chance('village')
    things = [plank(60, 60, felt('#8fae62'), 0.4)]
    # Fields, with their furrows.
    for k, (x, y, w, d, t, c) in enumerate(((-5.6, 5.4, 4.6, 3.2, 6, '#e0b84f'), (0.3, 7.4, 5.2, 3.0, -3, '#a9bf62'), (6.2, 6.6, 4.6, 3.4, 4, '#c98f4a'), (-6.6, 9.6, 5.0, 3.6, 2, '#7a9a55'), (0.0, 11.4, 6.0, 3.6, 3, '#dcae5a'), (6.8, 11, 5.0, 3.8, -4, '#8fae62'), (6.6, -3.6, 3.6, 2.6, -8, '#d9a94c'), (-6.9, 0.3, 3.0, 3.0, 8, '#b9c46c'))):
        things.append(place(tile(w, d, 0.07, felt(c), 0.3, 0.03), x, y, 0, t))
        rows = np.arange(-d / 2 + 0.22, d / 2 - 0.1, 0.3)
        things.append(place(join(*(box(w - 0.5, 0.13, 0.1, felt(shade(c, -0.14 if k % 2 else 0.12)), 0, v, 0.03, round=0.05) for v in rows)), x, y, 0, t))
    # The river, the road and the bridge between them.
    u = np.linspace(-1, 1, 60)
    river = [(3.6 + 1.5 * math.sin(v * 3.0) - 1.2 * v, v * 11 + 1.5) for v in u]
    things += [extrude(line(river, 1.75), 0.05, felt('#c9b88a'), 0.02), extrude(line(river, 1.35), 0.075, lacquer('#3f95ad'), 0.01)]
    for k in range(26):
        v = luck.uniform(-0.95, 0.95)
        x, y = 3.6 + 1.5 * math.sin(v * 3.0) - 1.2 * v + luck.uniform(-0.4, 0.4), v * 11 + 1.5
        things.append(place(extrude(line([(q * 0.5, 0.03 * math.sin(q * 14)) for q in np.linspace(-0.5, 0.5, 24)], 0.035), 0.016, painted('#bfe0dc'), 0.004), x, y, 0.075, 60))
    road = [(-9 + 18 * v, -0.45 + 0.7 * math.sin(v * 6.0)) for v in np.linspace(0, 1, 60)]
    lane = [(-1.2 + 0.5 * math.sin(v * 4), -0.3 - 7 * v) for v in np.linspace(0, 1, 40)]
    things += [extrude(line(road, 0.62), 0.06, paper('#e3d2a8'), 0.015), extrude(line(lane, 0.5), 0.055, paper('#e3d2a8'), 0.015)]
    bx = next(x for x, y in river if y > -0.8)
    arch = Symbol(trace('M-130 0L-130 10C-60 58 60 58 130 10L130 0L62 0C50 34 -50 34 -62 0Z')).scale(0.0092)
    things += [place(extrude(arch, 0.9, sandstone('#c9a27a'), 0.02), bx, -0.12, 0.05, 6, -90)]
    # Houses along the road, and the church among them.
    walls = ['#f0d9a6', '#d9583f', '#f3ece0', '#7fb0b8', '#e9a23b', '#c8745a', '#8fb58a', '#efc64f', '#5a86a6', '#e6b7a0']
    roofs = ['#a8452f', '#4a5661', '#b5523a', '#6a4636', '#46606a', '#8a4a38']
    for k, (x, y, t) in enumerate(((-4.9, 1.0, 6), (-3.1, 1.25, -5), (1.0, 1.5, 4), (-4.7, -2.0, -8), (-2.9, -2.3, 7), (0.3, -2.0, -6), (0.55, -4.2, 5), (-3.0, -4.6, -7), (-5.4, -4.4, 4), (6.2, 1.2, -5), (6.0, -1.4, 7), (-1.9, 3.3, 3), (0.6, 3.7, -4), (7.8, 0.6, 3))):
        things.append(place(house(luck.uniform(1.15, 1.5), 1.35, luck.uniform(0.95, 1.6), walls[k % 10], roofs[(k * 5 + k // 6) % 6], 20 + k, door=roofs[(k + 2) % 6], floors=1 + k % 2), x, y, 0.02, t))
    church = join(box(1.2, 1.9, 1.35, painted('#f6f0e2')), gable(1.2, 1.9, 0.75, painted('#46606a'), z=1.35), wedge(1.2, 1.9, 0.75, painted('#f6f0e2'), z=1.35), box(0.78, 0.78, 2.5, painted('#f6f0e2'), 0, -1.15, 0), place(lathe([(0.62, 0), (0, 1.35)], painted('#46606a'), sides=4, smooth=10), 0, -1.15, 2.5, 45), place(disc(0.21, 0.04, enamel('#33424d'), edge=0.01), 0, -1.54, 2.05, tilt=-90), box(0.34, 0.06, 0.62, painted('#8a4a38'), 0, -1.54, 0), box(0.2, 0.05, 0.42, enamel('#4f8fa8'), 0, -1.55, 1.15, round=0.01))
    things.append(place(church, -0.95, 1.55, 0.02, -4, scale=1.05))
    things.append(place(mill(), 6.4, 3.9, 0.02, 8, scale=1.15))
    # Trees where nothing else is.
    taken = [(-0.95, 1.2, 1.5), (6.4, 3.9, 1.2)] + [(thing.location.x, thing.location.y, 1.05) for thing in things if thing.name.startswith('part')]
    tones = ['#4d7a4c', '#6b9150', '#3d6a55', '#d0913c', '#c8653a', '#8aa552']
    made = 0
    for k in range(900):
        x, y = luck.uniform(-8.5, 9), luck.uniform(-6.4, 9.5)
        clear = all(math.hypot(x - a, y - b) > c for a, b, c in taken) and all(math.hypot(x - a, y - b) > 1.05 for a, b in river) and all(math.hypot(x - a, y - b) > 0.62 for a, b in road + lane)
        if clear and made < 62:
            taken.append((x, y, 0.62))
            made += 1
            things.append(place(tree(luck.uniform(0.95, 1.6), tones[k % 6], 'pine' if k % 3 == 0 else 'round', k % 5), x, y, 0.02))
    for x, y, t in ((-6.7, 0.4, 20), (-7.3, -0.3, 160), (-6.2, -0.5, 70), (-6.9, 1.2, 210), (-0.6, -5.4, 30), (1.7, -5.6, 190), (-1.6, -3.2, 100)):
        things.append(place(sheep(), x, y, 0.1, t))
    bale = place(join(lathe([(0.26, 0), (0.28, 0.02, 0.02), (0.28, 0.42, 0.02), (0.05, 0.43)], linen('#dcb65a'))), tilt=-90)
    things += [place(bale, x, y, 0.36, t) for x, y, t in ((6.0, -3.4, 20), (7.2, -4.1, -30), (7.0, -2.9, 60), (-5.2, 5.6, 10), (-6.6, 4.8, 50), (-4.4, 6.2, -20))]
    things += [place(balloon(['#d9583f', '#f4ecd8', '#e9b44c', '#f4ecd8']), 2.3, -2.2, 3.1, 12), place(balloon(['#2f7f8f', '#f4ecd8', '#7fb7b0', '#e0b23c']), -5.6, 2.6, 3.6, 0, scale=0.85)]
    return things


def photo(name, px=(WIDE, HIGH), **more):
    make, how = VIEWS[name]
    things = make()
    table = how.get('table')
    if table == []:
        # The scene brings its own ground.
        more['table'] = things[0]
        things = things[1:]
    return photograph(things, **{'px': px, 'samples': 40, **how, **more})


# ---------- cut paper ----------


class Layers(list):
    """Sheets of paper on top of each other, 8 wide and 6 high about the middle. Every sheet throws its shadow on those below."""

    def __init__(self, ground):
        self.z = 0.0
        self.add(ground, rect(9, 7))

    def add(self, colour, *shapes, up=0.075):
        """One layer. What overlaps in it lies a hair higher, for two faces at one height come out black."""
        self.extend(extrude(shape, 0.045, paper(colour), edge=0.006, z=self.z + 0.0012 * (k % 7), seed=f'{colour}{k}') for k, shape in enumerate(shapes))
        self.z += up


def curve(path):
    return Symbol(trace(path))


def scallops(y, wide, high, off=0.0, low=-3.4):
    """Water, or a hedge: a strip whose upper edge is of round waves."""
    x = np.linspace(-4.4, 4.4, 260)
    return outline([(-4.4, low), (4.4, low)] + [(a, y + high * abs(math.sin(math.pi * (a / wide + off)))) for a in x[::-1]])


def hills(y, *waves, low=-3.4):
    """Land, its upper edge the sum of slow waves (high, how many, off)."""
    x = np.linspace(-4.4, 4.4, 160)
    return outline([(-4.4, low), (4.4, low)] + [(a, y + sum(h * math.sin(n * a + o) for h, n, o in waves)) for a in x[::-1]])


def leaf_(long, wide):
    return curve(f'M0 0C{wide} {long * 0.25} {wide} {long * 0.7} 0 {long}C{-wide} {long * 0.7} {-wide} {long * 0.25} 0 0Z')


def petals(r, n, deep=0.28):
    """A flower from above, as one sheet."""
    return outline([(r * (1 - deep + deep * math.cos(n * a)) * math.cos(a), r * (1 - deep + deep * math.cos(n * a)) * math.sin(a)) for a in np.linspace(0, math.tau, 24 * n, endpoint=False)])


def cloud_(w):
    return curve(f'M{-w / 2} 0C{-w * 0.62} {w * 0.2} {-w * 0.3} {w * 0.26} {-w * 0.24} {w * 0.17}C{-w * 0.16} {w * 0.4} {w * 0.18} {w * 0.36} {w * 0.18} {w * 0.18}C{w * 0.34} {w * 0.28} {w * 0.6} {w * 0.16} {w / 2} 0Z')


def cottage(sheets, x, y, w, h, wall, roof, window, door='#6e4a35'):
    """The front of a house, in four layers."""
    sheets.add(wall, outline([(x - w / 2, y), (x + w / 2, y), (x + w / 2, y + h), (x, y + h + w * 0.55), (x - w / 2, y + h)]), up=0.03)
    gap, t = w * 0.08, 0.1
    sheets.add(roof, outline([(x - w / 2 - gap, y + h - gap), (x, y + h + w * 0.55), (x + w / 2 + gap, y + h - gap), (x + w / 2 + gap, y + h - gap + t), (x, y + h + w * 0.55 + t * 1.2), (x - w / 2 - gap, y + h - gap + t)]), up=0)
    panes = [rect(w * 0.2, w * 0.24).move(x + k * w * 0.24, y + h * 0.66) for k in (-1, 1)]
    sheets.add(window, *panes, circle(w * 0.085, 40).move(x, y + h + w * 0.2), up=0)
    sheets.add(door, rect(w * 0.22, h * 0.36, 0.02).move(x, y + h * 0.18), up=-0.03)


def paper_harbour():
    p = Layers('#f3dcb8')
    p.add('#f7e8cd', circle(1.5).move(2.3, 1.5))
    p.add('#f2a65a', circle(0.95).move(2.3, 1.5))
    p.add('#fbf5e8', cloud_(1.9).move(-1.6, 2.1), cloud_(1.3).move(0.7, 2.45), cloud_(1.2).move(3.5, 2.3))
    p.add('#b9c9b4', hills(0.75, (0.3, 0.9, 0.4), (0.1, 2.3, 1)))
    p.add('#7fa394', hills(0.35, (0.25, 1.1, 2.4), (0.08, 3.1, 0)))
    walls = ['#d9694a', '#f0c765', '#f6eddc', '#3f7f86', '#e59a7a', '#f6eddc', '#c4553d']
    roofs = ['#5b3a33', '#a94434', '#35606b', '#a94434', '#5b3a33', '#d98a3d', '#35606b']
    for k, (wall, roof) in enumerate(zip(walls, roofs)):
        cottage(p, -1.75 + k * 0.86, -0.15, 0.74, 0.62 + 0.16 * ((k * 5) % 3), wall, roof, '#33525c')
    p.z += 0.06
    p.add('#a87c55', rect(6.4, 0.3).move(1.4, -0.2), *(rect(0.14, 0.7).move(-1.5 + 0.8 * k, -0.5) for k in range(7)))
    p.add('#8cc0bf', scallops(-0.62, 0.62, 0.12))

    def boat(x, y, k, body, one, two):
        p.add('#6b4a35', rect(0.05 * k, 1.7 * k).move(x, y + 0.95 * k), up=0.02)
        p.add(one, curve(f'M{x + 0.07 * k} {y + 0.35 * k}L{x + 0.07 * k} {y + 1.75 * k}C{x + 0.75 * k} {y + 1.2 * k} {x + 0.9 * k} {y + 0.7 * k} {x + 0.95 * k} {y + 0.35 * k}Z'), up=0)
        p.add(two, curve(f'M{x - 0.07 * k} {y + 0.35 * k}L{x - 0.07 * k} {y + 1.5 * k}C{x - 0.35 * k} {y + 1.0 * k} {x - 0.6 * k} {y + 0.6 * k} {x - 0.72 * k} {y + 0.35 * k}Z'), up=0.03)
        p.add(body, curve(f'M{x - 0.95 * k} {y + 0.25 * k}L{x + 1.1 * k} {y + 0.25 * k}C{x + 0.95 * k} {y - 0.1 * k} {x + 0.8 * k} {y - 0.35 * k} {x + 0.6 * k} {y - 0.4 * k}L{x - 0.6 * k} {y - 0.4 * k}C{x - 0.8 * k} {y - 0.3 * k} {x - 0.9 * k} {y} {x - 0.95 * k} {y + 0.25 * k}Z'), up=0.03)
        p.add('#f6eddc', rect(1.75 * k, 0.07 * k).move(x + 0.03 * k, y + 0.1 * k))

    boat(0.2, -0.75, 0.62, '#c4553d', '#fbf5e8', '#f0c765')
    p.add('#57a0a8', scallops(-1.05, 0.7, 0.14, 0.4))
    boat(2.55, -1.15, 0.86, '#2d5a66', '#e27d5a', '#fbf5e8')
    p.add('#a9a39a', curve('M-4.4 -2.4L-4.4 -0.9C-4 -0.6 -3.6 -0.75 -3.4 -0.9C-3 -0.8 -2.5 -1 -2.3 -1.4C-1.9 -1.5 -1.7 -1.9 -1.6 -2.4Z'))
    p.add('#fbf5e8', outline([(-3.55, -0.95), (-2.55, -0.95), (-2.75, 1.5), (-3.35, 1.5)]), up=0.04)
    p.add('#c4553d', *(outline([(-3.55 + 0.2 * a / 2.45, -0.95 + a), (-2.55 - 0.2 * a / 2.45, -0.95 + a), (-2.55 - 0.2 * (a + 0.45) / 2.45, -0.5 + a), (-3.55 + 0.2 * (a + 0.45) / 2.45, -0.5 + a)]) for a in (0.35, 1.25)), rect(0.86, 0.12).move(-3.05, 1.55), up=0.04)
    p.add('#f7c948', rect(0.44, 0.42).move(-3.05, 1.8), up=0.04)
    p.add('#5b3a33', outline([(-3.42, 2.0), (-2.68, 2.0), (-3.05, 2.45)]), rect(0.05, 0.42).move(-3.13, 1.8))
    p.add('#3a8593', scallops(-1.62, 0.8, 0.16, 0.15))
    boat(-0.95, -1.75, 0.95, '#e0a33c', '#fbf5e8', '#4d8f8a')
    p.add('#286a7c', scallops(-2.15, 0.92, 0.17, 0.6))
    p.add('#c4553d', curve('M1.5 -2.3C1.5 -1.9 1.62 -1.75 1.8 -1.75C1.98 -1.75 2.1 -1.9 2.1 -2.3Z'), rect(0.06, 0.4).move(1.8, -1.6), up=0.03)
    p.add('#fbf5e8', rect(0.52, 0.1).move(1.8, -2.02))
    p.add('#f0a04b', curve('M2.6 -2.35C2.9 -2.05 3.3 -2.05 3.6 -2.3L3.9 -2.08L3.86 -2.62L3.6 -2.42C3.3 -2.65 2.9 -2.65 2.6 -2.35Z'), curve('M-3.6 -2.45C-3.4 -2.25 -3.1 -2.25 -2.9 -2.42L-2.68 -2.28L-2.7 -2.65L-2.9 -2.52C-3.1 -2.68 -3.4 -2.68 -3.6 -2.45Z'))
    p.add('#1c4f63', scallops(-2.72, 1.05, 0.18, 0.3))
    p.add('#fbf5e8', *(curve(f'M{x} {y}C{x + 0.15} {y + 0.22} {x + 0.3} {y + 0.16} {x + 0.36} {y}C{x + 0.42} {y + 0.16} {x + 0.57} {y + 0.22} {x + 0.72} {y}C{x + 0.55} {y + 0.1} {x + 0.42} {y + 0.05} {x + 0.36} {y - 0.08}C{x + 0.3} {y + 0.05} {x + 0.17} {y + 0.1} {x} {y}Z') for x, y in ((-2.1, 1.35), (-0.7, 1.75), (0.5, 1.55))))
    return p


def paper_toys():
    p = Layers('#efc9a4')
    p.add('#e8bb92', *(rect(0.42, 7).move(-3.8 + 0.95 * k, 0) for k in range(9)), up=0.03)
    p.add('#c9563f', *(circle(0.05, 20).move(-3.32 + 0.95 * k, y) for k in range(8) for y in (2.7, 2.0, 1.3, 0.1, -0.6, -1.3)), up=0.05)
    p.add('#b5764a', rect(9, 0.3).move(0, -2.75), rect(9, 0.24).move(0, 0.62))
    p.add('#8f5836', rect(9, 0.1).move(0, -2.95), rect(9, 0.08).move(0, 0.44), up=0.05)
    # Above: books, a drum, a kite, a duck and a globe.
    for k, (colour, high, wide) in enumerate((('#2f6f73', 1.6, 0.32), ('#e2a93b', 1.35, 0.26), ('#c9563f', 1.75, 0.38), ('#f6ecd8', 1.45, 0.24), ('#4b5a8a', 1.62, 0.32))):
        x = -3.68 + 0.36 * k
        p.add(colour, rect(wide, high, 0.03).move(x, 0.74 + high / 2), up=0.02)
        p.add('#f6ecd8' if k != 3 else '#c9563f', rect(wide * 0.98, 0.07).move(x, 0.98), rect(wide * 0.98, 0.07).move(x, 0.44 + high), up=-0.02)
    p.z += 0.08
    p.add('#c9563f', rect(1.35, 0.85, 0.04).move(-0.9, 1.2), up=0.03)
    p.add('#f6ecd8', *(outline([(x - 0.13, 0.86), (x, 0.86), (x + 0.13, 1.54), (x, 1.54)]) for x in np.linspace(-1.42, -0.38, 5)), up=0.03)
    p.add('#e2a93b', rect(1.45, 0.14, 0.05).move(-0.9, 1.62), rect(1.45, 0.14, 0.05).move(-0.9, 0.81), up=0.04)
    p.add('#8f5836', line([(-1.5, 1.95), (-0.5, 1.75)], 0.07), line([(-1.3, 1.75), (-0.35, 2.05)], 0.07))
    p.add('#f2c84b', curve('M0.35 0.95C0.3 1.35 0.5 1.4 0.75 1.32C0.62 1.75 0.85 2.1 1.15 2.08C1.5 2.06 1.62 1.72 1.45 1.45C1.75 1.3 1.75 0.74 1.35 0.74L0.6 0.74C0.45 0.74 0.37 0.82 0.35 0.95Z'), up=0.04)
    p.add('#e07a2f', curve('M1.5 1.86L1.86 1.74L1.52 1.62Z'), up=0)
    p.add('#4a3327', circle(0.06, 24).move(1.26, 1.8), up=0)
    p.add('#e2a93b', curve('M0.6 1.12C0.75 0.85 1.1 0.85 1.25 1.15C1 1.25 0.8 1.22 0.6 1.12Z'))
    p.add('#8f5836', rect(0.8, 0.12, 0.04).move(2.95, 0.8), rect(0.1, 0.4).move(2.95, 0.95), up=0.03)
    p.add('#e2a93b', ring(0.86, 0.09).move(2.95, 1.86), up=0.02)
    p.add('#4f97a3', circle(0.72).move(2.95, 1.86), up=0.03)
    p.add('#8fb573', curve('M2.45 2.2C2.6 2.5 3 2.45 3.05 2.25C3.2 2.1 2.9 1.95 2.85 1.75C2.7 1.6 2.4 1.85 2.45 2.2Z'), curve('M3.1 1.75C3.3 1.95 3.6 1.8 3.5 1.55C3.35 1.3 3.2 1.25 3.1 1.45Z'), curve('M2.6 1.45C2.75 1.55 2.9 1.45 2.85 1.32C2.72 1.25 2.62 1.32 2.6 1.45Z'))
    p.add('#c9563f', *(outline([(x, 3.05), (x + 0.5, 3.05), (x + 0.25, 2.62)]) for x in (-4.0, -2.8, -1.6, -0.4, 0.8, 2.0, 3.2)), up=0)
    p.add('#2f6f73', *(outline([(x, 3.05), (x + 0.5, 3.05), (x + 0.25, 2.62)]) for x in (-3.4, -2.2, -1.0, 0.2, 1.4, 2.6)))
    # Below: a train, rings on a stick, a bear, blocks and a ball.
    x, y = -3.75, -2.58
    p.add('#2f6f73', rect(0.62, 1.0, 0.03).move(x + 0.38, y + 0.85), rect(1.15, 0.56, 0.1).move(x + 1.25, y + 0.62), outline([(x + 1.42, y + 0.9), (x + 1.66, y + 0.9), (x + 1.74, y + 1.36), (x + 1.34, y + 1.36)]), up=0.04)
    p.add('#c9563f', rect(0.8, 0.13, 0.04).move(x + 0.38, y + 1.4), rect(1.9, 0.14).move(x + 0.95, y + 0.36), outline([(x + 1.9, y + 0.16), (x + 2.15, y + 0.16), (x + 1.9, y + 0.5)]), up=0)
    p.add('#f6ecd8', rect(0.34, 0.36, 0.03).move(x + 0.38, y + 1.02), rect(0.08, 0.56).move(x + 0.95, y + 0.62), up=0.03)
    for wx, r in ((0.38, 0.27), (1.05, 0.2), (1.6, 0.2)):
        p.add('#e2a93b', circle(r).move(x + wx, y + r - 0.02), up=0.03)
        p.add('#8f5836', circle(r * 0.45).move(x + wx, y + r - 0.02), up=-0.03)
    p.z += 0.03
    p.add('#fbf5e8', cloud_(0.9).move(x + 1.75, y + 1.75), cloud_(0.6).move(x + 2.3, y + 2.2))
    p.add('#8f5836', rect(0.12, 1.75, 0.05).move(-0.85, -1.7), up=0.04)
    for k, colour in enumerate(('#c9563f', '#e2a93b', '#7fa35c', '#4f97a3', '#4b5a8a')):
        p.add(colour, rect(1.25 - 0.17 * k, 0.29, 0.14).move(-0.85, -2.45 + 0.3 * k), up=0)
    p.add('#c9563f', circle(0.17).move(-0.85, -0.85))
    p.add('#a9713f', circle(0.2).move(0.42, -0.72), circle(0.2).move(1.08, -0.72), leaf_(0.75, 0.2).turn(140).move(0.5, -1.45), leaf_(0.75, 0.2).turn(-140).move(1.0, -1.45), up=0.02)
    p.add('#bd8450', curve('M0.75 -1.4C0.1 -1.4 0 -2.6 0.4 -2.6L1.1 -2.6C1.5 -2.6 1.4 -1.4 0.75 -1.4Z'), up=0.04)
    p.add('#f0dcb4', circle(0.33).move(0.75, -2.08), up=0.02)
    p.add('#bd8450', circle(0.47).move(0.75, -1.05), up=0.04)
    p.add('#f0dcb4', curve('M0.5 -1.2C0.5 -0.95 1 -0.95 1 -1.2C1 -1.42 0.5 -1.42 0.5 -1.2Z'), up=0.03)
    p.add('#4a3327', circle(0.055, 24).move(0.58, -0.93), circle(0.055, 24).move(0.92, -0.93), curve('M0.66 -1.1L0.84 -1.1L0.75 -1.2Z'), up=0)
    p.add('#c9563f', curve('M0.75 -1.52L0.45 -1.38L0.45 -1.68ZM0.75 -1.52L1.05 -1.38L1.05 -1.68Z'))
    for (bx, by, colour, what) in ((2.0, -2.27, '#e2a93b', 'A'), (2.68, -2.27, '#4f97a3', 'B'), (2.34, -1.61, '#c9563f', 'C')):
        p.add(colour, rect(0.63, 0.63, 0.05).move(bx, by), up=0.03)
        p.add('#fbf5e8', rect(0.47, 0.47, 0.03).move(bx, by), up=0.03)
        p.add(colour, letter(what, 0.38).move(bx, by), up=-0.06)
    p.z += 0.08
    p.add('#f6ecd8', circle(0.48).move(3.5, -2.1), up=0.03)
    p.add('#c9563f', *(outline([(3.5, -2.1)] + [(3.5 + 0.48 * math.cos(a), -2.1 + 0.48 * math.sin(a)) for a in np.linspace(math.radians(k), math.radians(k + 60), 14)]) for k in (15, 135, 255)), up=0.03)
    p.add('#e2a93b', circle(0.1, 30).move(3.5, -2.1))
    p.add('#4b5a8a', outline([(3.35, 0.35), (3.85, -0.35), (3.35, -1.05), (2.85, -0.35)]), up=0.03)
    p.add('#e2a93b', outline([(3.35, 0.35), (3.35, -0.35), (2.85, -0.35)]), outline([(3.35, -1.05), (3.35, -0.35), (3.85, -0.35)]))
    return p


def paper_garden():
    p = Layers('#f7efdf')
    p.add('#c9ddcf', *(rect(0.5, 7).move(-3.75 + k, 0) for k in range(9)), up=0.012)
    p.add('#a9c9b8', *(rect(9, 0.5).move(0, -2.75 + k) for k in range(7)), up=0.012)
    p.add('#85b09c', *(rect(0.5, 0.5).move(-3.75 + i, -2.75 + j) for i in range(9) for j in range(7)))

    def flower(x, y, r, colour, heart, n=8, turn=0.0):
        p.add(shade(colour, -0.12), petals(r, n).turn(turn + 180 / n).move(x, y), up=0.04)
        p.add(colour, petals(r * 0.82, n).turn(turn).move(x, y), up=0.04)
        p.add(heart, circle(r * 0.3, 40).move(x, y), up=-0.08)

    def sprig(x, y, turn, long=1.5, colour='#4f7d56', n=5):
        p.add(colour, *(leaf_(0.42, 0.13).turn(side * 52).move(side * 0.02, long * (k + 0.6) / n).turn(turn).move(x, y) for k in range(n) for side in (-1, 1)), leaf_(0.45, 0.13).move(0, long).turn(turn).move(x, y), up=0.0)
        p.add(shade(colour, -0.1), rect(0.045, long + 0.1).move(0, long / 2).turn(turn).move(x, y), up=0.05)

    # The bunch, top left.
    for x, y, t in ((-3.2, 1.2, 80), (-2.9, 0.9, 150), (-1.9, 0.9, 215), (-1.3, 1.7, 275), (-1.5, 2.3, 310), (-2.6, 2.2, 10)):
        sprig(x, y, t, 1.1)
        p.z -= 0.035
    p.z += 0.2
    for x, y, r, colour, heart, n in ((-3.2, 2.2, 0.62, '#e8745a', '#f4cf5c', 8), (-2.1, 2.35, 0.6, '#fbf5e8', '#f0b23c', 10), (-2.75, 1.25, 0.66, '#f0b23c', '#8a4b2c', 9), (-1.55, 1.45, 0.58, '#d95a78', '#f6e3a1', 7), (-3.5, 0.95, 0.42, '#6f7fb8', '#f4cf5c', 6), (-2.15, 0.6, 0.4, '#6f7fb8', '#f4cf5c', 6), (-0.98, 2.2, 0.4, '#e8745a', '#f4cf5c', 7)):
        flower(x, y, r, colour, heart, n, x * 40)
    p.z += 0.14
    # The pot of tea, two cups and what there is to eat.
    p.add('#c9553f', curve('M1.95 2.3C2.35 2.75 2.75 2.55 2.5 2.05L2.2 2.05C2.35 2.35 2.2 2.4 2.05 2.15Z'), curve('M0.42 1.95C0 2.2 -0.35 2.1 -0.35 2.35C-0.1 2.5 0.4 2.45 0.7 2.2Z'), up=0.02)
    p.add('#d9694f', circle(0.95).move(1.3, 1.8), up=0.05)
    p.add('#e58468', circle(0.62).move(1.3, 1.8), up=0.05)
    p.add('#f7efdf', *(circle(0.07, 24).move(1.3 + 0.78 * math.cos(a), 1.8 + 0.78 * math.sin(a)) for a in np.linspace(0, math.tau, 12, endpoint=False)), circle(0.2).move(1.3, 1.8))

    def cup(x, y, plate, body, tea, turn):
        p.add(plate, circle(0.78).move(x, y), up=0.02)
        p.add(shade(plate, -0.1), ring(0.62, 0.05).move(x, y), up=0.04)
        p.add(body, ring(0.2, 0.08).move(0.52, 0).turn(turn).move(x, y), circle(0.46).move(x, y), up=0.03)
        p.add(tea, circle(0.36).move(x, y), up=0.02)
        p.add(blend(tea, '#ffffff', 0.35), curve('M-0.2 0.1C-0.1 0.25 0.1 0.25 0.2 0.12C0.1 0.18 -0.08 0.18 -0.2 0.1Z').move(x, y))

    cup(3.1, 0.55, '#fbf5e8', '#4f8f93', '#b5652c', -35)
    cup(-0.35, 0.1, '#4f8f93', '#fbf5e8', '#c98a3c', 200)
    p.add('#fbf5e8', circle(1.15).move(1.75, -1.55), up=0.02)
    p.add('#f0b23c', ring(1.05, 0.05).move(1.75, -1.55), up=0.04)
    p.add('#b9743c', circle(0.82).move(1.75, -1.55), up=0.05)
    p.add('#f3d9a0', circle(0.68).move(1.75, -1.55), up=0.05)
    berry = curve('M0 -0.24C0.26 -0.05 0.26 0.2 0 0.2C-0.26 0.2 -0.26 -0.05 0 -0.24Z')
    p.add('#cf3f3f', *(berry.turn(a + 90).move(1.75 + 0.42 * math.cos(math.radians(a)), -1.55 + 0.42 * math.sin(math.radians(a))) for a in range(0, 360, 60)), berry.move(1.75, -1.55), up=0.03)
    p.add('#4f7d56', *(star(5, 0.12, 0.4).move(1.75 + 0.55 * math.cos(math.radians(a)), -1.55 + 0.55 * math.sin(math.radians(a))) for a in range(0, 360, 60)))
    p.add('#c08a55', rect(2.4, 1.35, 0.2).turn(14).move(-2.55, -1.75), up=0.05)
    for x, y in ((-3.15, -1.95), (-2.45, -1.6)):
        p.add('#f2c53a', circle(0.4).move(x, y), up=0.02)
        p.add('#fbf3cf', circle(0.33).move(x, y), up=0.02)
        p.add('#f6d65a', *(outline([(x + 0.05 * math.cos(b), y + 0.05 * math.sin(b))] + [(x + 0.29 * math.cos(b + c), y + 0.29 * math.sin(b + c)) for c in np.linspace(-0.3, 0.3, 7)]) for b in np.linspace(0, math.tau, 8, endpoint=False)), up=-0.04)
    p.z += 0.05
    p.add('#f2c53a', curve('M-0.62 0C-0.5 0.4 0.45 0.4 0.5 0.1C0.66 0.1 0.66 -0.1 0.5 -0.1C0.45 -0.4 -0.5 -0.4 -0.62 0Z').turn(35).move(-1.35, -1.05))
    p.add('#e9ded0', rect(0.09, 1.0, 0.04).turn(-24).move(-0.2, -1.75), up=0.02)
    p.add('#e9ded0', circle(0.17).scale(1, 1.45).turn(-24).move(0.05, -1.13))
    for x, y, r, colour, heart, n in ((-0.75, -2.5, 0.48, '#d95a78', '#f6e3a1', 8), (3.55, -0.75, 0.42, '#f0b23c', '#8a4b2c', 9), (3.5, 2.5, 0.5, '#fbf5e8', '#f0b23c', 10), (0.35, -2.75, 0.34, '#6f7fb8', '#f4cf5c', 6), (-3.75, -0.35, 0.4, '#e8745a', '#f4cf5c', 7), (3.6, -2.65, 0.45, '#e8745a', '#f4cf5c', 8), (0.35, 0.95, 0.3, '#fbf5e8', '#f0b23c', 8)):
        flower(x, y, r, colour, heart, n, x * 30)
    p.z += 0.13
    p.add('#cf3f3f', berry.turn(40).move(-1.85, -0.35), berry.turn(-70).move(-2.3, -0.5), up=0.03)
    p.add('#4f7d56', star(5, 0.13, 0.4).move(-1.97, -0.22), star(5, 0.13, 0.4).move(-2.46, -0.45))
    return p


def paper_night():
    p = Layers('#141f45')
    for r, colour in ((3.6, '#1a2954'), (2.8, '#223464'), (2.1, '#2e4376'), (1.5, '#42588a')):
        p.add(colour, circle(r).move(1.2, 1.25), up=0.06)
    p.add('#fbe9b0', circle(0.92).move(1.2, 1.25), up=0.04)
    p.add('#efd48c', circle(0.17, 40).move(0.95, 1.5), circle(0.11, 40).move(1.45, 1.05), circle(0.13, 40).move(1.0, 0.8), circle(0.07, 30).move(1.6, 1.55))
    luck = chance('paper stars')
    sky_ = [(x, y) for x, y in zip(luck.uniform(-3.1, 3.1, 70), luck.uniform(0.3, 2.6, 70)) if math.hypot(x - 1.2, y - 1.25) > 1.15]
    p.add('#fbe9b0', *(star(4 if k % 3 else 5, 0.05 + 0.1 * (k % 4 == 0), 0.36).turn(20 * k).move(x, y) for k, (x, y) in enumerate(sky_[:34])))
    p.add('#5d73a3', cloud_(1.7).move(-1.9, 1.5), cloud_(1.2).move(2.6, 0.55), up=0.05)
    p.add('#8194ba', cloud_(1.1).move(-1.35, 1.3), cloud_(0.9).move(2.2, 0.4))
    p.add('#31507a', hills(-0.35, (0.35, 0.9, 1.2), (0.1, 2.2, 0)))
    p.add('#25415f', hills(-0.75, (0.2, 1.4, 0), (0.07, 3.3, 1)), *(outline([(x - 0.17, -0.8), (x + 0.17, -0.8), (x, -0.8 + h)]) for x, h in ((-2.95, 0.95), (-2.6, 0.75), (2.55, 0.9), (2.95, 1.05))))
    for x, y, w, h, wall, roof in ((-2.0, -1.2, 0.62, 0.5, '#7d5c74', '#4a3551'), (-1.25, -1.35, 0.7, 0.62, '#a06a63', '#5a3547'), (-0.45, -1.3, 0.55, 0.5, '#5f6f92', '#394a70'), (0.35, -1.4, 0.72, 0.58, '#8c6480', '#4a3551'), (1.15, -1.3, 0.58, 0.72, '#a87a5c', '#5a3547'), (1.95, -1.35, 0.7, 0.5, '#6a7a9c', '#394a70')):
        cottage(p, x, y, w, h, wall, roof, '#fbd267', '#2a2140')
    p.z += 0.05
    p.add('#1b3149', hills(-1.35, (0.1, 1.7, 2), (0.04, 4.1, 1)))
    # The window, from within.
    p.z += 0.08
    p.add('#8c5a44', *(rect(0.13, 5.0).move(x, 0.4) for x in (-1.1, 1.15)), rect(7, 0.13).move(0, 0.35), up=0.05)
    p.add('#a56c50', rect(9, 7) + rect(6.7, 4.55).move(0, 0.35))
    p.add('#bd8262', rect(9, 0.42).move(0, -2.0))
    p.add('#6d3b45', rect(9, 1.2).move(0, -2.9), up=0.04)
    p.add('#84505a', *(star(4, 0.17, 0.42).move(-3.6 + 0.8 * k, -2.6 + 0.12 * (k % 2)) for k in range(10)))
    for side in (-1, 1):
        for k, colour in enumerate(('#7d2f3f', '#a03e4a', '#bd5554')):
            a = 3.68 + 0.36 * k
            p.add(colour, curve(f'M{side * 4.4} 3.4L{side * (a - 1.75)} 3.4C{side * (a - 1.6)} 1.8 {side * (a - 0.95)} 0.7 {side * (a - 0.55)} 0.2C{side * (a - 0.75)} -0.6 {side * (a - 0.85)} -1.6 {side * (a - 0.8)} -3.4L{side * 4.4} -3.4Z'), up=0.06)
        p.add('#efc05e', curve(f'M{side * 4.4} 0.36L{side * 3.05} 0.3L{side * 3.05} 0.1L{side * 4.4} 0.1Z'))
    p.add('#33222f', curve('M-0.75 -1.85C-1.05 -1.1 -0.75 -0.45 -0.35 -0.2C-0.5 0.05 -0.5 0.3 -0.42 0.62L-0.2 0.4L0.08 0.4L0.3 0.62C0.38 0.3 0.36 0.02 0.18 -0.2C0.5 -0.6 0.62 -1.2 0.42 -1.85Z'), up=0.03)
    p.add('#33222f', line([(0.35, -1.72), (0.8, -1.72), (1.05, -1.5), (1.0, -1.15), (0.85, -1.05)], 0.16))
    p.add('#c9705a', outline([(-2.35, -1.85), (-1.65, -1.85), (-1.5, -1.2), (-2.5, -1.2)]), up=0.03)
    p.add('#5f8f6b', *(leaf_(0.95 - 0.09 * abs(k), 0.15).turn(-k * 24).move(-2.0, -1.25) for k in (-2, 0, 2)), up=0.03)
    p.add('#7fae82', *(leaf_(0.78, 0.13).turn(-k * 24).move(-2.0, -1.25) for k in (-3, -1, 1, 3)))
    p.add('#f3e3c3', rect(0.3, 0.75, 0.03).move(2.0, -1.47), up=0.03)
    p.add('#f7a63c', curve('M2 -1.05C2.2 -0.85 2.1 -0.65 2 -0.45C1.9 -0.65 1.8 -0.85 2 -1.05Z'), up=0.03)
    p.add('#fdeeb0', curve('M2 -1.02C2.09 -0.9 2.05 -0.8 2 -0.7C1.95 -0.8 1.91 -0.9 2 -1.02Z'))
    p.add('#3f7f8a', rect(1.1, 0.2, 0.03).move(1.98, -1.92), up=0.03)
    p.add('#efc05e', rect(1.1, 0.045).move(1.98, -1.92))
    return p


def paper_sewing():
    p = Layers('#efe3cc')
    colours = ['#e7b7a0', '#a8c3b4', '#f0d08a', '#c3b3cf', '#dfe3cf', '#e5a08a', '#9fbccb']
    for j in range(5):
        for i in range(6):
            a, b = colours[(i * 3 + j * 2) % 7], colours[(i * 3 + j * 2 + 3) % 7]
            x, y = -3.75 + 1.5 * i, -2.9 + 1.5 * j
            c = 0.735
            if (i + j) % 2:
                p.add(a, outline([(x - c, y - c), (x + c, y - c), (x - c, y + c)]), up=0)
                p.add(b, outline([(x + c, y + c), (x - c, y + c), (x + c, y - c)]), up=0)
            else:
                p.add(a, rect(2 * c, 2 * c).move(x, y), up=0.02)
                p.add(b, *(circle(0.09, 24).move(x + u * 0.42, y + v * 0.42) for u in (-1, 0, 1) for v in (-1, 0, 1)), up=-0.02)
    p.z += 0.09

    def button(x, y, r, colour, n=4):
        p.add(colour, circle(r).move(x, y), up=0.03)
        p.add(shade(colour, 0.12), ring(r * 0.92, r * 0.17).move(x, y), up=0.0)
        p.add(shade(colour, -0.45), *(circle(r * 0.12, 24).move(x + r * 0.26 * math.cos(a), y + r * 0.26 * math.sin(a)) for a in np.linspace(math.pi / 4, math.pi / 4 + math.tau, n, endpoint=False)), up=-0.03)

    def spool(x, y, turn, colour):
        p.add('#c79a64', *(one.turn(turn).move(x, y) for one in (rect(0.95, 0.2, 0.06).move(0, 0.62), rect(0.95, 0.2, 0.06).move(0, -0.62), rect(0.5, 1.2))), up=0.03)
        p.add(colour, rect(0.78, 0.98, 0.08).turn(turn).move(x, y), up=0.02)
        p.add(shade(colour, -0.12), *(rect(0.76, 0.05).move(0, -0.38 + 0.19 * k).turn(turn + 3).move(x, y) for k in range(5)))

    # The thread runs through it all.
    way = trace('M-2.9 1.5C-1.5 2.9 -0.9 1.2 -1.6 0.6C-2.4 -0.2 -0.6 -0.9 0.3 -0.3C1.4 0.4 1.6 -0.8 0.9 -1.3C0.2 -1.8 1 -2.6 2 -2.3', 24)[0]
    p.add('#c9473c', line(way, 0.055))
    spool(-3.1, 1.75, 18, '#c9473c')
    spool(-3.05, -0.35, -8, '#2f7f86')
    spool(-1.95, 2.1, -14, '#e2a02f')
    p.add('#b9c3c8', curve('M-0.1 -0.2C0 0.6 0.35 1.6 0.95 2.75C1.05 2.2 0.75 0.8 0.3 -0.3Z').turn(-52).move(0.6, 1.35), up=0.03)
    p.add('#d5dce0', curve('M0.1 -0.2C0 0.6 -0.35 1.6 -0.95 2.75C-1.05 2.2 -0.75 0.8 -0.3 -0.3Z').turn(-52).move(0.6, 1.35), up=0.03)
    p.add('#2f7f86', *((circle(0.5) + circle(0.3)).scale(0.85, 1.15).move(k * 0.42, -0.72).turn(-52).move(0.6, 1.35) for k in (-1.02, 1.02)), up=0.03)
    p.add('#e2a02f', circle(0.12).move(0.6, 1.35))
    p.add('#f0c33c', circle(0.72).move(3.05, -0.55), up=0.02)
    p.add('#e2a02f', ring(0.72, 0.07).move(3.05, -0.55), up=0.03)
    p.add('#f0c33c', outline([(2.35, -0.6), (2.65, -0.6), (2.4, -2.95), (2.0, -2.95)]), up=0.02)
    p.add('#5b4632', *(rect(0.18 if k % 2 else 0.26, 0.025).turn(-3).move(2.26 + 0.026 * (k % 14) * 0.7 + (0 if k % 2 else 0.0), -2.8 + 0.16 * k) for k in range(13)), up=0.02)
    p.add('#fbf5e8', circle(0.3).move(3.05, -0.55), up=0.03)
    p.add('#c9473c', petals(0.24, 6).move(3.05, -0.55))
    # A strawberry for the needles.
    p.add('#c9473c', curve('M-1.6 -2.75C-0.55 -2.35 -0.55 -1.05 -1.6 -1.05C-2.65 -1.05 -2.65 -2.35 -1.6 -2.75Z'), up=0.04)
    p.add('#f6e3a1', *(leaf_(0.13, 0.045).move(-1.6 + x, -1.95 + y) for x, y in ((-0.55, 0.15), (-0.2, 0.2), (0.2, 0.2), (0.55, 0.15), (-0.38, -0.15), (0, -0.12), (0.38, -0.15), (-0.18, -0.45), (0.18, -0.45))), up=0.03)
    p.add('#4f8a5b', star(6, 0.72, 0.42).scale(1, 0.62).move(-1.6, -1.15), up=0.04)
    for x, y, t, colour in ((-1.1, -1.25, -38, '#f0c33c'), (-0.95, -1.75, -62, '#fbf5e8'), (-2.2, -1.35, 42, '#2f7f86')):
        p.add('#b9c3c8', rect(0.03, 0.6).move(0, 0.3).turn(t).move(x, y), up=0.02)
        p.add(colour, circle(0.09, 30).move(0, 0.62).turn(t).move(x, y), up=0)
    p.z += 0.06
    for x, y, r, colour, n in ((0.25, -2.35, 0.42, '#2f7f86', 4), (1.35, -2.75, 0.28, '#e2a02f', 2), (-0.35, -0.7, 0.33, '#8c6aa8', 4), (0.85, -0.55, 0.36, '#c9473c', 4), (1.75, -0.35, 0.24, '#fbf5e8', 2), (3.55, 0.95, 0.4, '#4f8a5b', 4), (3.35, 2.45, 0.3, '#c9473c', 2), (2.45, 0.5, 0.27, '#8c6aa8', 4), (-3.6, -1.85, 0.36, '#e2a02f', 4), (-3.0, -2.6, 0.29, '#8c6aa8', 2), (-0.2, 2.55, 0.34, '#4f8a5b', 4), (3.45, -2.35, 0.38, '#2f7f86', 4), (-1.75, 0.35, 0.25, '#fbf5e8', 4), (1.35, 0.35, 0.2, '#e2a02f', 2), (-0.85, 1.35, 0.23, '#2f7f86', 2)):
        button(x, y, r, colour, n)
    p.z += 0.05
    return p


def paper_village():
    p = Layers('#bfdcdf')
    p.add('#fbeebf', circle(0.75).move(-2.7, 2.0))
    p.add('#fbf8ee', cloud_(1.7).move(-1.2, 2.35), cloud_(1.4).move(3.1, 2.1), cloud_(1.0).move(0.6, 1.55), cloud_(1.1).move(-3.5, 1.35))
    p.add('#9fc3b6', hills(0.95, (0.35, 1.0, 0.2), (0.12, 2.4, 1)))
    p.add('#84b08d', hills(0.55, (0.28, 1.3, 2.2), (0.08, 2.9, 0)))

    def balloon(x, y, k, one, two):
        p.add('#7a5236', rect(0.3 * k, 0.24 * k, 0.04).move(x, y - 1.22 * k), line([(x - 0.14 * k, y - 1.1 * k), (x - 0.32 * k, y - 0.55 * k)], 0.025), line([(x + 0.14 * k, y - 1.1 * k), (x + 0.32 * k, y - 0.55 * k)], 0.025), up=0.03)
        body = lambda s: curve(f'M{x - 0.2 * k * s} {y - 0.72 * k}C{x - 0.35 * k * s} {y - 0.45 * k} {x - 0.75 * k * s} {y - 0.2 * k} {x - 0.75 * k * s} {y + 0.15 * k}C{x - 0.75 * k * s} {y + 0.95 * k} {x + 0.75 * k * s} {y + 0.95 * k} {x + 0.75 * k * s} {y + 0.15 * k}C{x + 0.75 * k * s} {y - 0.2 * k} {x + 0.35 * k * s} {y - 0.45 * k} {x + 0.2 * k * s} {y - 0.72 * k}Z')
        p.add(one, body(1), up=0.025)
        p.add(two, body(0.66), up=0.025)
        p.add(one, body(0.28), up=0.06)

    def trees(*where):
        for x, y, h, colour in where:
            p.add('#7a5236', rect(0.07, h * 0.4).move(x, y + h * 0.2), up=0.02)
            p.add(colour, curve(f'M{x} {y + h * 0.25}C{x + h * 0.42} {y + h * 0.2} {x + h * 0.36} {y + h * 0.95} {x} {y + h}C{x - h * 0.36} {y + h * 0.95} {x - h * 0.42} {y + h * 0.2} {x} {y + h * 0.25}Z'), up=0.0)
        p.z += 0.03

    balloon(1.95, 1.75, 0.95, '#d9583f', '#fbf3e0')
    trees((-3.6, 0.65, 0.75, '#5f8f63'), (-3.05, 0.5, 0.6, '#4f7f5b'), (3.35, 0.6, 0.8, '#4f7f5b'), (3.75, 0.5, 0.65, '#5f8f63'))
    p.add('#a7c26a', hills(0.05, (0.22, 1.2, 0.6), (0.06, 3.7, 1)))
    p.add('#93b257', *(outline([(x, -0.6), (x + 0.16, -0.6), (x * 0.86 + 0.13, 0.05), (x * 0.86, 0.05)]) for x in np.arange(2.0, 4.3, 0.32)), up=0.02)
    # The mill.
    p.add('#fbf3e0', outline([(-2.75, -0.35), (-1.95, -0.35), (-2.1, 0.95), (-2.6, 0.95)]), up=0.03)
    p.add('#b5533c', curve('M-2.68 0.93C-2.6 1.4 -2.1 1.4 -2.02 0.93Z'), rect(0.22, 0.36, 0.05).move(-2.35, -0.17), up=0.03)
    p.add('#7a5236', *(outline([(-0.03, 0), (0.03, 0), (0.03, 0.95), (-0.03, 0.95)]).turn(20 + 90 * k).move(-2.35, 0.95) for k in range(4)), up=0.01)
    p.add('#efdcae', *(rect(0.2, 0.66).move(0.11, 0.6).turn(20 + 90 * k).move(-2.35, 0.95) for k in range(4)), up=0.03)
    p.add('#7a5236', circle(0.08, 30).move(-2.35, 0.95))
    for x, y, w, h, wall, roof in ((-0.95, -0.55, 0.8, 0.6, '#f3cf8a', '#b5533c'), (-0.1, -0.35, 0.66, 0.55, '#fbf3e0', '#4d7f8a'), (1.75, -0.4, 0.76, 0.58, '#eab39a', '#8a4636'), (2.55, -0.55, 0.7, 0.52, '#fbf3e0', '#b5533c')):
        cottage(p, x, y, w, h, wall, roof, '#4a6470')
    # The church.
    p.add('#f6ead2', rect(0.5, 1.45).move(0.8, 0.2), up=0.03)
    p.add('#4d7f8a', outline([(0.48, 0.9), (1.12, 0.9), (0.8, 1.85)]), up=0.03)
    p.add('#4a6470', circle(0.12, 40).move(0.8, 0.62), rect(0.16, 0.34, 0.08).move(0.8, 0.15), rect(0.22, 0.4, 0.1).move(0.8, -0.35))
    p.add('#7fa84f', hills(-0.85, (0.16, 1.1, 3.0), (0.05, 3.2, 2)))
    p.add('#5fa3b5', curve('M0.4 -0.75C1.3 -0.95 1.2 -1.25 0.3 -1.45C-1 -1.75 -1.2 -2.2 0 -3.4L2.6 -3.4C1.1 -2.5 0.9 -2.1 1.7 -1.75C2.9 -1.2 1.6 -0.75 0.9 -0.72Z'), up=0.02)
    p.add('#8cc3cb', *(line([(x, y), (x + 0.28, y + 0.03), (x + 0.5, y)], 0.035) for x, y in ((0.7, -1.2), (0.2, -1.9), (-0.1, -2.35), (0.6, -2.75), (1.0, -1.65))), up=0.04)
    p.add('#a87c55', curve('M-0.75 -1.95C-0.3 -1.35 0.95 -1.35 1.4 -1.95L1.4 -2.2C0.9 -1.68 -0.25 -1.68 -0.75 -2.2Z'), *(rect(0.08, 0.42).move(x, y) for x, y in ((-0.62, -1.7), (0.0, -1.38), (0.65, -1.38), (1.26, -1.7))))
    trees((-3.45, -1.15, 1.0, '#3f7350'), (-2.85, -1.35, 0.8, '#5f8f4a'), (3.35, -1.2, 1.05, '#3f7350'), (2.75, -1.45, 0.75, '#5f8f4a'))
    for x, y, k in ((-1.85, -1.55, 1), (-2.45, -2.05, 1.1), (-1.6, -2.35, 1.2), (2.45, -1.95, 1.1)):
        p.add('#4a3a34', *(rect(0.05, 0.2).move(x + d * k, y - 0.2 * k) for d in (-0.13, 0.13)), circle(0.1 * k, 30).move(x + 0.3 * k, y + 0.05), up=0.02)
        p.add('#fbf8ee', petals(0.28 * k, 9, 0.06).scale(1, 0.78).move(x, y), up=-0.02)
    p.z += 0.07
    balloon(-0.75, 1.75, 0.62, '#3f8a94', '#f3cf6a')
    p.z += 0.05
    p.add('#4f8246', scallops(-2.75, 0.5, 0.13, 0.2))
    for k, (x, colour) in enumerate(((-3.8, '#d9583f'), (-3.2, '#f3cf6a'), (-2.5, '#fbf3e0'), (-1.8, '#d9583f'), (-1.2, '#e59ab0'), (2.2, '#f3cf6a'), (2.75, '#d9583f'), (3.3, '#fbf3e0'), (3.8, '#e59ab0'))):
        y = -2.5 + 0.12 * (k % 3)
        p.add(colour, petals(0.22, 6).turn(20 * k).move(x, y), up=0.03)
        p.add('#7a5236', circle(0.065, 24).move(x, y), up=-0.03)
    return p


# ---------- what is drawn ----------

NAMES = {'harbour': 'Harbour', 'toys': 'Toy shelf', 'garden': 'Garden table', 'night': 'Night window', 'sewing': 'Sewing box', 'village': 'Village'}
PAPER = {'harbour': paper_harbour, 'toys': paper_toys, 'garden': paper_garden, 'night': paper_night, 'sewing': paper_sewing, 'village': paper_village}
FRAME = 'Lies under the pieces: its opening is 2400 × 1800 of its 2544 × 1944'
# A cell of the art is 100 steps of the game's grid.
TRAY = (25.44, 19.44)


def about(number, name):
    return f'Picture {number}, called {NAMES[name]} on the start screen. Any photo will do; it is cut to 4 wide and 3 high'


for s in art.skins(
    **{
        'still-life': dict(
            name='Still Life', show=['picture-1', 'picture-3'],
            colors={'table': '#3b2a20', 'ink': '#f6ecdb', 'mark': '#ffd76a', 'last': '#e9b44c', 'good': '#93d18a', 'bad': '#f0907e', 'cut': 'rgb(246 236 219 / 0.2)', 'tray': '#7a6551'},
        ),
        'cut-paper': dict(
            name='Cut Paper', show=['picture-1', 'picture-6'],
            colors={'table': '#e6d9c0', 'ink': '#3a3028', 'mark': '#d1440c', 'last': '#b07d2a', 'good': '#2c7444', 'bad': '#a32c17', 'cut': 'rgb(58 48 40 / 0.24)', 'tray': '#c4b08c'},
        ),
    }
):
    photos = s.id == 'still-life'
    for number, name in enumerate(NAMES, 1):
        part = f'picture-{number}'
        if photos:
            if s.wants(part):
                # Those full of small things take the most room, and show a loss the least.
                save(photo(name), s.folder / f'{part}.webp', 38 if name in ('garden', 'sewing') else art.quality)
            s.file(part, about(number, name), (WIDE, HIGH))
        else:
            s.picture(part, PAPER[name], about(number, name), size=(8, 6), px=WIDE, samples=32, quality=58)
    if photos:
        s.picture('frame', lambda: tray(24, 18, cherry(0.3), 0.55, 0.72, felt('#33463d'), corner=0.1), FRAME, size=TRAY, px=800, quality=58)
        s.picture('table', lambda: plank(16, 13, walnut(0.1), 1, edge=0, corner=0, strips=5, seed=4), 'What it all lies on, seen from above', size=(14, 10.5), px=1000, quality=42)
    else:
        s.picture('frame', lambda: join(extrude(rect(25.3, 19.3, 0.25), 0.1, paper('#f5ecda'), edge=0.02), extrude(rect(25.3, 19.3, 0.25) + rect(24, 18), 0.3, paper('#6f9aa0'), edge=0.03, z=0.1)), FRAME, size=TRAY, px=800, quality=58)
        s.picture('table', lambda: plank(16, 13, paper('#e6d9c0'), 1, edge=0, corner=0), 'What it all lies on, seen from above', size=(14, 10.5), px=1200, quality=80)


# ---------- the cover ----------


def cut_up(cols, rows, seed, which):
    """The real pieces, as the game cuts them: for each the line round it from its middle, a cell of 300 steps being 1 here."""
    code = f"import {{ homeOf, pathOf }} from '{HERE}/cut.ts'; const cut = {{ cols: {cols}, rows: {rows}, cut: {seed} }}; console.log(JSON.stringify({json.dumps(list(which))}.map((one) => [pathOf(cut, one), homeOf(cut, one)])))"
    pieces = json.loads(subprocess.run(['node', '--input-type=module', '-e', code], capture_output=True, text=True, check=True).stdout)
    return [(Symbol([(loop - (home['x'], home['y'])) * (1 / 300, -1 / 300) for loop in trace(path, 10)]), home) for path, home in pieces]


def printed(symbol, home, face):
    """A piece of card with its part of the picture on it."""
    thing = extrude(symbol, 0.17, card('#d8ccb4'), edge=0.022, seed=f"{home['x']}{home['y']}")
    mesh = thing.data
    mesh.materials.append(face)
    dots = np.array([v.co for v in mesh.vertices])
    on = np.column_stack([(dots[:, 0] * 300 + home['x']) / 2400, 1 - (home['y'] - dots[:, 1] * 300) / 1800, np.zeros(len(dots))])
    mesh.attributes.new('face', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', on.astype('f').ravel())
    for polygon in mesh.polygons:
        if polygon.normal.z > 0.35:
            polygon.material_index = 1
    return thing


def half_done():
    face = picture(art.home / 'still-life' / 'picture-1.webp')
    luck = chance('cover')
    things = []
    # Where each loose piece lies, and how it is turned.
    loose = {(5, 0): (5.1, 0.95, -12), (5, 1): (6.1, -0.2, 24), (6, 1): (7.0, 0.95, -38), (6, 4): (7.9, -0.75, 15), (5, 2): (6.2, -1.7, -8), (7, 2): (7.75, -2.35, -71), (4, 3): (5.75, -3.15, 16), (6, 3): (7.2, -3.8, 63), (5, 4): (6.05, -4.65, 40), (7, 0): (7.4, -5.3, -20), (7, 5): (5.75, -6.15, -48), (6, 5): (2.1, -6.95, 30)}
    spots = [(col, row) for row in range(6) for col in range(8)]
    for (col, row), (symbol, home) in zip(spots, cut_up(8, 6, 7, range(48))):
        done = col < 4 or (col == 4 and row in (0, 1, 4, 5))
        if done and (col, row) != (3, 3):
            things.append(place(printed(symbol, home, face), home['x'] / 300, -home['y'] / 300, luck.uniform(0, 0.006), luck.uniform(-0.25, 0.25)))
        elif (col, row) == (3, 3):
            # The one that is about to go in.
            things.append(place(printed(symbol, home, face), 3.95, -3.55, 0.62, -13, tilt=-9, roll=7))
        elif (col, row) in loose:
            x, y, turn = loose[col, row]
            things.append(place(printed(symbol, home, face), x, y, 0, turn))
    return things


def four():
    """The sign of the game: four pieces, one of them not in yet."""
    things = []
    coats = ['#f3e6cc', '#2f7f86', '#e9b03c', '#d9482f']
    for (symbol, home), coat in zip(cut_up(8, 6, 7, (19, 20, 27, 28)), coats):
        last = coat == coats[3]
        x, y = home['x'] / 300 - 4, 3 - home['y'] / 300
        things.append(place(extrude(symbol, 0.24, painted(coat), edge=0.045), x + 0.2 * last, y - 0.2 * last, 0.34 * last, -9 * last))
    return things


art.cover(half_done, quality=74, look=(4.15, -3.15, 0), distance=13.6, height=43, turn=14, lens=68, fstop=6.5, focus=(3.95, -3.6, 0.5), table=oak(0.2), light=18, power=1.12, key=0.75, dark=0.2, samples=48)
art.icon(four, look=(0.1, -0.12, 0.1), distance=7.0, height=66, turn=6, lens=80, fstop=12, table=walnut(0.2), light=14, power=1.15, dark=0.15)
