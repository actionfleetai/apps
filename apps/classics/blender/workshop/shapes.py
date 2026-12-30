"""Shapes. Each answers one object, made of its material, standing on z = 0 with
its middle at x = y = 0. 1 is a cell. Nothing is in a picture until it is given
to one."""
import json
import math

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

from .materials import ink
from .scene import quiet, stage
from .symbols import Strokes, Symbol, circle, line, rect, svg, trace

# ---------- meshes ----------

# Turns a grain along x, y or z to the z of the material.
_WAY = {'z': np.eye(3), 'x': np.array([[0, 1, 0], [0, 0, 1], [1, 0, 0]]), 'y': np.array([[1, 0, 0], [0, 0, 1], [0, 1, 0]])}


def chance(*seed):
    """Numbers that are the same in every run for the same words."""
    return np.random.default_rng([_number(one) for one in seed])


def _block(points, seed, grain, spin):
    """Where each point is in the block of wood or stone it is cut from."""
    luck = chance(7, seed)
    a = math.radians(luck.uniform(0, 360) if spin is None else spin)
    turn = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]])
    way = turn @ _WAY[grain]
    points = points @ way.T
    # The heart of the tree is well outside the thing, as a turner chooses it. Through a wide
    # board it would make a dark blot, where a year lies flat in the face.
    beyond = max(0.0, -points[:, 0].min() - 1.2) * 2
    return points + (luck.uniform(1.7, 2.7) + beyond, luck.uniform(-0.3, 0.3), luck.uniform(0, 40)), luck.uniform(-1, 1), way[2]


def _number(seed):
    """The same number for the same words, in every run."""
    if isinstance(seed, (int, np.integer)):
        return abs(int(seed))
    n = 2166136261
    for byte in str(seed).encode():
        n = ((n ^ byte) * 16777619) & 0xFFFFFFFF
    return n


def paint(thing, material=None, seed=0, grain='z', spin=None):
    """Makes a thing of a material. `seed` picks the piece of wood or stone, `grain`
    the way it runs, `spin` turns the block about its grain: 0 shows straight lines
    on its face, 90 the arches."""
    if material is not None:
        thing.data.materials.clear()
        thing.data.materials.append(material)
    return _from_blocks(thing, [[seed, grain, spin]], np.zeros(len(thing.data.polygons), int))


def _from_blocks(thing, blocks, piece):
    """Notes for each point where it is in the block its piece is cut from. A thing
    may be of many pieces, as a board is: `piece` says which one a face belongs to."""
    mesh = thing.data
    co = _points(mesh)
    where, tone, along = np.zeros_like(co), np.zeros(len(co)), np.zeros_like(co)
    small = np.zeros(len(co))
    corners = np.empty(len(mesh.loops), 'i')
    mesh.loops.foreach_get('vertex_index', corners)
    sizes = np.empty(len(mesh.polygons), 'i')
    mesh.polygons.foreach_get('loop_total', sizes)
    of = np.zeros(len(co), int)
    of[corners] = np.repeat(piece, sizes)
    for k, block in enumerate(blocks):
        mine = of == k
        if mine.any():
            where[mine], tone[mine], along[mine] = _block(co[mine], *block)
            # 1 for a piece of a cell, 0 for one as wide as a board: marble has to know.
            small[mine] = np.clip((4 - np.ptp(co[mine], axis=0).max()) / 2.4, 0, 1)
    _attribute(mesh, 'at', 'FLOAT_VECTOR', where)
    _attribute(mesh, 'tone', 'FLOAT', tone)
    _attribute(mesh, 'grain', 'FLOAT_VECTOR', along)
    _attribute(mesh, 'small', 'FLOAT', small)
    _attribute(mesh, 'piece', 'INT', piece, 'FACE')
    thing['blocks'] = json.dumps(blocks)
    return thing


def _pieces_of(mesh):
    piece = np.zeros(len(mesh.polygons), 'i')
    if 'piece' in mesh.attributes:
        mesh.attributes['piece'].data.foreach_get('value', piece)
    return piece


def _points(mesh):
    co = np.empty(len(mesh.vertices) * 3, 'f')
    mesh.vertices.foreach_get('co', co)
    return co.reshape(-1, 3).astype(float)


def _attribute(mesh, name, kind, values, domain='POINT'):
    layer = mesh.attributes.get(name) or mesh.attributes.new(name, kind, domain)
    layer.data.foreach_set('vector' if kind == 'FLOAT_VECTOR' else 'value', np.asarray(values, 'i' if kind == 'INT' else 'f').ravel())


def solid(points, faces, material=None, seed=0, grain='z', spin=None, smooth=35, name='thing'):
    """A thing from points and faces. Edges sharper than `smooth` degrees stay sharp."""
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(np.asarray(points).tolist(), [], faces if isinstance(faces, list) else faces.tolist())
    mesh.validate()
    if _volume(mesh) < 0:
        # Drawn from the other end, it is inside out: it could not be cut.
        mesh.flip_normals()
    return _finish(mesh, material, seed, grain, spin, smooth)


def _volume(mesh):
    """Less than 0 if its faces look inwards."""
    mesh.calc_loop_triangles()
    corners = np.empty(len(mesh.loop_triangles) * 3, 'i')
    mesh.loop_triangles.foreach_get('vertices', corners)
    a, b, c = _points(mesh)[corners].reshape(-1, 3, 3).transpose(1, 0, 2)
    return float((a * np.cross(b, c)).sum() / 6)


def _finish(mesh, material, seed, grain, spin, smooth):
    _smooth(mesh, smooth)
    return paint(bpy.data.objects.new(mesh.name, mesh), material, seed, grain, spin)


def _smooth(mesh, angle):
    """Round where faces meet at less than `angle` degrees, and flat where they are flat.

    Left alone, a corner takes the mean of its faces, so the large flat top beside a
    small round rim leans towards the rim all the way across, in wedges, and a straight
    cone looks cut with a knife. Here each face counts by its size, and all the bits of
    one flat count as one face."""
    mesh.shade_smooth()
    mesh.set_sharp_from_angle(angle=math.radians(angle))
    if 'custom_normal' in mesh.attributes:
        mesh.attributes.remove(mesh.attributes['custom_normal'])
    n, m = len(mesh.polygons), len(mesh.loops)
    # What is modelled from points in space has no flats, and is large.
    if not n or m > 400000:
        return
    read = lambda of, name, count, kind, wide=1: (lambda a: (of.foreach_get(name, a), a.reshape(-1, wide) if wide > 1 else a)[1])(np.empty(count * wide, kind))
    way, size = read(mesh.polygons, 'normal', n, 'f', 3).astype(float), read(mesh.polygons, 'area', n, 'f').astype(float)
    sizes, starts = read(mesh.polygons, 'loop_total', n, 'i'), read(mesh.polygons, 'loop_start', n, 'i')
    corner, edge = read(mesh.loops, 'vertex_index', m, 'i'), read(mesh.loops, 'edge_index', m, 'i')
    owner = np.repeat(np.arange(n), sizes)
    after = np.arange(m) + 1
    after[starts + sizes - 1] = starts
    sharp = np.zeros(len(mesh.edges), bool)
    if 'sharp_edge' in mesh.attributes:
        mesh.attributes['sharp_edge'].data.foreach_get('value', sharp)
    # The two sides of each edge that has two.
    order = np.argsort(edge, kind='stable')
    count = np.bincount(edge, minlength=len(sharp))
    first = (np.cumsum(count) - count)[count == 2]
    a, b, soft = order[first], order[first + 1], ~sharp[count == 2]
    level = (way[owner[a]] * way[owner[b]]).sum(1) > 0.999995
    flat = _together(n, owner[a][level], owner[b][level])
    weight = np.bincount(flat, size, n)[flat]
    # The corners that share one normal: those about a point with no sharp edge between.
    a, b = a[soft], b[soft]
    same = corner[a] == corner[b]
    fan = _together(m, np.concatenate([a, after[a]]), np.concatenate([np.where(same, b, after[b]), np.where(same, after[b], b)]))
    # A flat counts once at a point, however many triangles of it meet there.
    _, one = np.unique(fan.astype(np.int64) * n + flat[owner], return_index=True)
    whole = np.stack([np.bincount(fan[one], way[owner[one], k] * weight[owner[one]], m) for k in range(3)], 1)[fan]
    whole /= np.maximum(np.linalg.norm(whole, axis=1), 1e-12)[:, None]
    mesh.normals_split_custom_set(whole.tolist())


def _together(n, a, b):
    """The number of the group of each of n, where a[k] and b[k] are in one group."""
    group = np.arange(n)
    while True:
        low = np.minimum(group[a], group[b])
        new = group.copy()
        np.minimum.at(new, group[a], low)
        np.minimum.at(new, group[b], low)
        new = new[new]
        if (new == group).all():
            return group
        group = new


def _baked(thing):
    """The mesh as its modifiers leave it."""
    with stage(thing) as graph:
        return bpy.data.meshes.new_from_object(thing.evaluated_get(graph), preserve_all_data_layers=True, depsgraph=graph)


def top_of(thing):
    """Its highest point. Under a symbol it may lie lower: see `top_under`."""
    return max(corner[2] for corner in thing.bound_box)


def top_under(thing, symbol):
    """How high the surface is under a symbol: the floor of a dish, not its rim. If parts
    of it lie at several heights, it is the one under most of it; on a dome, the highest."""
    l, b, r, t = symbol.box
    # Along its outline, a hair to each side, for thin lines; and all over, for wide figures.
    step = sum(np.linalg.norm(np.roll(loop, -1, 0) - loop, axis=1).sum() for loop in symbol.loops) / 500
    spots = [np.stack(np.meshgrid(np.linspace(l, r, 24), np.linspace(b, t, 24)), -1).reshape(-1, 2)]
    for loop in symbol.loops:
        way = np.roll(loop, -1, 0) - loop
        far = np.linalg.norm(way, axis=1)
        many = np.maximum(1, np.ceil(far / step)).astype(int)
        k = np.repeat(np.arange(len(loop)), many)
        share = (np.arange(len(k)) - np.repeat(np.cumsum(many) - many, many) + 0.5) / many[k]
        side = np.stack([-way[k, 1], way[k, 0]], 1) / np.maximum(far[k], 1e-9)[:, None] * 0.004
        spots += [loop[k] + way[k] * share[:, None] + side, loop[k] + way[k] * share[:, None] - side]
    spots = np.concatenate(spots)
    spots = spots[from_symbol(spots[:, 0], spots[:, 1], symbol) < 0]
    skin = bmesh.new()
    skin.from_mesh(thing.data)
    tree, above = BVHTree.FromBMesh(skin), top_of(thing) + 1
    skin.free()
    hits = [tree.ray_cast(Vector((x, y, above)), Vector((0, 0, -1)))[0] for x, y in spots]
    high = np.sort([hit.z for hit in hits if hit is not None])
    if not len(high):
        raise ValueError(f'the symbol does not lie over {thing.name!r}: move it with x= and y=')
    # Paint is a hair thick, and is one height with what it is on.
    ends = np.searchsorted(high, high + 0.003, 'right')
    most = (ends - np.arange(len(high))).argmax()
    return float(high[ends[most] - 1] if ends[most] - most > len(high) / 3 else high[-1])


# ---------- placing ----------


def place(thing, x=0.0, y=0.0, z=0.0, turn=0.0, tilt=0.0, roll=0.0, scale=1.0, vary=None):
    """A copy somewhere else, from another part of the block: use it as often as you
    like, copies are free. `turn` is about the upright, `tilt` tips it away from
    you, `roll` to the right, in degrees."""
    copy = bpy.data.objects.new(thing.name, thing.data)
    copy.location = (x, y, z)
    copy.rotation_mode = 'XYZ'
    copy.rotation_euler = (math.radians(-tilt), math.radians(roll), math.radians(turn))
    copy.scale = (scale,) * 3
    for word in ('blocks', 'cuts'):
        if word in thing:
            copy[word] = thing[word]
    copy['vary'] = float(chance(3, f'{x:.3f} {y:.3f} {z:.3f}').uniform(-1, 1) if vary is None else vary)
    return copy


def lay(thing, x=0.0, y=0.0, z=0.0, turn=0.0, tilt=90.0, roll=0.0):
    """A copy tipped over, its middle at (x, y), resting on what is at height z."""
    copy = place(thing, x, y, z)
    way = Matrix.Rotation(math.radians(turn), 3, 'Z') @ Matrix.Rotation(math.radians(roll), 3, 'Y') @ Matrix.Rotation(math.radians(-tilt), 3, 'X')
    co = _points(thing.data) @ np.array(way).T
    low, high = co.min(0), co.max(0)
    copy.location = (x - (low[0] + high[0]) / 2, y - (low[1] + high[1]) / 2, z - low[2])
    copy.rotation_mode = 'QUATERNION'
    copy.rotation_quaternion = way.to_quaternion()
    return copy


def join(*things):
    """Several things as one, each with its materials."""
    meshes, blocks, cuts = [], [], []
    for thing in things:
        mesh = thing.data.copy()
        with stage(thing):
            at = thing.matrix_world.copy()
        mesh.transform(at)
        if 'grain' in mesh.attributes:
            # The way of the grain turns with the thing.
            along = np.empty(len(mesh.vertices) * 3, 'f')
            mesh.attributes['grain'].data.foreach_get('vector', along)
            _attribute(mesh, 'grain', 'FLOAT_VECTOR', along.reshape(-1, 3) @ np.array(at.to_3x3().normalized()).T)
        cuts += [[name, [list(row) for row in at @ Matrix(way)]] for name, way in json.loads(thing.get('cuts', '[]'))]
        _attribute(mesh, 'piece', 'INT', _pieces_of(mesh) + len(blocks), 'FACE')
        blocks += json.loads(thing.get('blocks', '[[0, "z", null]]'))
        meshes.append(mesh)
    where = [bpy.data.objects.new('part', mesh) for mesh in meshes]
    with stage(*where):
        for one in where:
            one.select_set(True)
        bpy.context.view_layer.objects.active = where[0]
        if len(where) > 1:
            with bpy.context.temp_override(active_object=where[0], object=where[0], selected_objects=where, selected_editable_objects=where):
                bpy.ops.object.join()
    whole = where[0]
    whole['blocks'] = json.dumps(blocks)
    if cuts:
        whole['cuts'] = json.dumps(cuts)
    return whole


# ---------- turned ----------


def profile(points):
    """The line a turner follows, from the foot to the top, as points (r, z). A list
    of (r, z) or (r, z, round), where `round` rounds that corner, or the `d` of an
    SVG path with r across and z up."""
    if isinstance(points, str):
        return trace(points)[0]
    dots = [np.array(p[:2], float) for p in points]
    rounds = [p[2] if len(p) > 2 else 0 for p in points]
    out = []
    for k, (p, r) in enumerate(zip(dots, rounds)):
        if r <= 0 or k in (0, len(dots) - 1):
            out.append(p)
            continue
        a, b = dots[k - 1] - p, dots[k + 1] - p
        la, lb = np.linalg.norm(a), np.linalg.norm(b)
        a, b = a / max(la, 1e-9), b / max(lb, 1e-9)
        half = math.acos(np.clip(a @ b, -1, 1)) / 2
        if half > 1.55:
            out.append(p)
            continue
        # A corner never takes more than half of the line it is on.
        t = min(r / math.tan(half), la / (2 if rounds[k - 1] and k > 1 else 1), lb / (2 if rounds[k + 1] and k + 2 < len(dots) else 1))
        r = t * math.tan(half)
        centre = p + (a + b) / np.linalg.norm(a + b) * r / math.sin(half)
        start, end = p + a * t - centre, p + b * t - centre
        angle = math.acos(np.clip(start @ end / (r * r), -1, 1))
        steps = max(3, int(math.degrees(angle) / 7))
        for s in np.linspace(0, 1, steps + 1):
            out.append(centre + (start * math.sin((1 - s) * angle) + end * math.sin(s * angle)) / math.sin(angle))
    return np.array(out)


def lathe(points, material=None, seed=0, grain='z', spin=None, sides=96, smooth=32):
    """Turned from a profile (see `profile`). It is closed at the foot and the top. A
    profile that ends where it began makes a ring."""
    line_ = profile(points)
    ring = len(line_) > 3 and line_[0][0] > 1e-6 and np.linalg.norm(line_[0] - line_[-1]) < 1e-6
    if not ring:
        line_ = np.concatenate([[(0, line_[0][1])], line_, [(0, line_[-1][1])]])
    line_[:, 0] = np.maximum(line_[:, 0], 0)
    keep = [0] + [k for k in range(1, len(line_)) if np.linalg.norm(line_[k] - line_[k - 1]) > 1e-6]
    line_ = line_[keep]
    points_, rows = [], []
    a = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    for r, z in line_[:-1] if ring else line_:
        if r < 1e-6:
            rows.append([len(points_)] * sides)
            points_.append((0, 0, z))
        else:
            rows.append(range(len(points_), len(points_) + sides))
            points_ += list(zip(r * np.cos(a), r * np.sin(a), [z] * sides))
    if ring:
        rows.append(rows[0])
    faces = []
    for low, high in zip(rows, rows[1:]):
        for k in range(sides):
            n = (k + 1) % sides
            face = [low[k], low[n], high[n], high[k]]
            face = [v for i, v in enumerate(face) if v != face[i - 1]]
            if len(face) > 2:
                faces.append(face)
    return solid(points_, faces, material, seed, grain, spin, smooth, 'turned')


def disc(r=0.42, h=0.16, material=None, edge=0.03, rim=0.0, dish=0.0, seed=0, grain='x', spin=None):
    """A counter. `rim` is the width of a raised rim, `dish` how deep its middle lies."""
    top = [(r, h, edge), (0, h)] if not rim else [(r, h, edge), (r - rim, h, dish * 0.5), (r - rim - dish * 0.8, h - dish, dish * 0.6), (0, h - dish)]
    return lathe([(r - edge * 0.5, 0), (r, edge * 0.5, edge * 0.4), *top], material, seed, grain, spin, sides=128)


def coin(r=0.42, h=0.07, material=None, rim=0.035, reeded=0, seed=0):
    """A struck disc with a thin raised rim. `reeded` is how many ribs its side has.
    From above it stays round: the ribs begin below the rim."""
    if not reeded:
        return disc(r, h, material, edge=0.012, rim=rim, dish=0.018, seed=seed)
    # More ribs than this are finer than the points of a picture, and look torn.
    reeded = min(reeded, round(2 * math.pi * r / 0.03))
    sides, edge, low = reeded * 8, 0.012, h * 0.16
    top = [(r, h, edge), (r - rim, h, 0.009), (r - rim - 0.0144, h - 0.018, 0.0108), (0, h - 0.018)]
    thing = lathe([(r - 0.006, 0), (r, 0.006, 0.0048), (r, low), (r - 0.004, low + 0.003), (r - 0.004, h - low - 0.003), (r, h - low), *top], material, seed, 'x', sides=sides)
    co = _points(thing.data)
    far, a = np.hypot(co[:, 0], co[:, 1]), np.arctan2(co[:, 1], co[:, 0])
    rib = np.abs(far - (r - 0.004)) < 1e-4
    rib &= (co[:, 2] > low) & (co[:, 2] < h - low)
    co[rib, :2] *= ((r - 0.006 + 0.005 * np.cos(a[rib] * reeded)) / far[rib])[:, None]
    thing.data.vertices.foreach_set('co', co.astype('f').ravel())
    thing.data.update()
    _smooth(thing.data, 50)
    return _from_blocks(thing, json.loads(thing['blocks']), _pieces_of(thing.data))


def sphere(r=0.4, material=None, seed=0, grain='z', spin=None):
    """A ball, resting on the table: its middle is at z = r."""
    a = np.linspace(-math.pi / 2, math.pi / 2, 65)
    return lathe(list(zip(np.cos(a) * r, np.sin(a) * r + r)), material, seed, grain, spin, sides=128, smooth=80)


def stone(r=0.47, h=0.36, material=None, seed=0, wobble=0.012):
    """A go stone: a lens with a soft edge, never quite round."""
    a = np.linspace(-math.pi / 2, math.pi / 2, 73)
    # Between a lens and a pebble: the power says how sharp the edge is.
    x, z = np.cos(a) ** 0.86 * r, np.sign(np.sin(a)) * np.abs(np.sin(a)) ** 1.08 * h / 2
    thing = lathe(list(zip(x, z + h / 2)), material, seed, 'x', None, sides=128, smooth=80)
    return _wobble(thing, wobble, seed)


def pebble_shape(w=0.8, d=0.66, h=0.36, material=None, seed=0, wobble=0.07):
    """A stone from a river: smooth and lopsided."""
    a = np.linspace(-math.pi / 2, math.pi / 2, 73)
    thing = lathe(list(zip(np.cos(a) ** 0.8 * 0.5, np.sign(np.sin(a)) * np.abs(np.sin(a)) ** 0.9 * h / 2 + h / 2)), material, seed, 'x', None, sides=128, smooth=80)
    co = _points(thing.data) * (w, d, 1)
    thing.data.vertices.foreach_set('co', co.astype('f').ravel())
    return _wobble(thing, wobble, seed)


def _wobble(thing, much, seed):
    """Presses a thing gently out of shape. Its foot stays on the table."""
    luck = chance(11, seed)
    co = _points(thing.data)
    size = np.ptp(co, axis=0).max()
    push = np.ones(len(co))
    for k in range(5):
        way = luck.normal(size=3)
        way *= luck.uniform(2.5, 6) / np.linalg.norm(way) / size
        push += much / (1 + k * 0.6) * np.sin(co @ way + luck.uniform(0, 6.3))
    middle = co.mean(0)
    co = (co - middle) * push[:, None] + middle
    co[:, 2] -= co[:, 2].min()
    thing.data.vertices.foreach_set('co', co.astype('f').ravel())
    thing.data.update()
    _smooth(thing.data, 80)
    return _from_blocks(thing, json.loads(thing['blocks']), _pieces_of(thing.data))


# ---------- square ----------


def rounded_box(w=1.0, d=1.0, h=1.0, round=0.08, material=None, seed=0, grain='x', spin=None):
    """A box with every edge and corner round."""
    round = min(round, w / 2, d / 2, h / 2)
    arc = np.tan(np.linspace(0, math.pi / 4, 7))
    # Along each side: a corner, the flat, a corner.
    t = np.concatenate([-2 + (1 - arc[::-1]), [-0.33, 0.33], 1 + arc])
    n = len(t)
    u, v = np.meshgrid(t, t, indexing='ij')
    points, faces = [], []
    half = np.array([w, d, h]) / 2
    for axis in range(3):
        for sign in (-1, 1):
            p = np.empty((n * n, 3))
            p[:, axis] = sign * 2
            p[:, (axis + 1) % 3] = u.ravel()
            p[:, (axis + 2) % 3] = v.ravel()
            core = np.clip(p, -1, 1)
            out = p - core
            out /= np.linalg.norm(out, axis=1)[:, None]
            base = len(points) * n * n
            points.append(core * (half - round) + out * round + (0, 0, h / 2))
            k = np.arange(n - 1)
            a, b = np.meshgrid(k, k, indexing='ij')
            a = (a * n + b).ravel() + base
            quad = np.stack([a, a + n, a + n + 1, a + 1], 1)
            faces.append(quad if sign > 0 else quad[:, ::-1])
    return _welded(np.concatenate(points), np.concatenate(faces), material, seed, grain, spin, 40, 'box')


def _welded(points, faces, material, seed, grain, spin, smooth, name):
    keys, first, back = np.unique(np.round(points, 6), axis=0, return_index=True, return_inverse=True)
    return solid(points[first], back.ravel()[faces], material, seed, grain, spin, smooth, name)


def slab(shape, h=0.2, material=None, edge=0.03, foot=None, seed=0, grain='x', spin=None, steps=5):
    """Any outline without holes, as a thick plate: `edge` rounds its upper rim, `foot` its lower."""
    foot = edge if foot is None else foot
    loop = shape.loops[0] if isinstance(shape, Symbol) else np.asarray(shape, float)
    # The end of a path is often its start again, and a corner twice has no way out.
    loop = loop[np.linalg.norm(loop - np.roll(loop, 1, 0), axis=1) > 1e-6]
    if _area(loop) < 0:
        loop = loop[::-1]
    before, after = loop - np.roll(loop, 1, 0), np.roll(loop, -1, 0) - loop
    normal = lambda v: np.stack([v[:, 1], -v[:, 0]], 1) / np.maximum(np.linalg.norm(v, axis=1), 1e-9)[:, None]
    out = normal(before) + normal(after)
    out = out / np.maximum(1 + (normal(before) * normal(after)).sum(1), 0.2)[:, None]
    if edge + foot > h:
        edge, foot = edge * h / (edge + foot), foot * h / (edge + foot)
    share = {by: _room(loop, out, by)[:, None] for by in {edge, foot} if by}
    levels = [(foot * (1 - math.sin(a)) * share[foot], foot * (1 - math.cos(a))) for a in np.linspace(0, math.pi / 2, steps + 1)] if foot else [(0, 0)]
    levels += [(edge * (1 - math.cos(a)) * share[edge], h - edge * (1 - math.sin(a))) for a in np.linspace(0, math.pi / 2, steps + 1)] if edge else [(0, h)]
    points = [np.column_stack([loop - out * inset, np.full(len(loop), z)]) for inset, z in levels]
    n = len(loop)
    faces = [[a * n + k, a * n + (k + 1) % n, (a + 1) * n + (k + 1) % n, (a + 1) * n + k] for a in range(len(levels) - 1) for k in range(n)]
    faces += [list(range(n))[::-1], list(range((len(levels) - 1) * n, len(levels) * n))]
    return solid(np.concatenate(points), faces, material, seed, grain, spin, 35, 'slab')


def _room(loop, out, by):
    """How much of the way inwards, `by`, each corner of an outline can go: less in a
    sharp point or a thin strip, whose sides would cross."""
    share, along = np.ones(len(loop)), np.roll(loop, -1, 0) - loop
    for _ in range(60):
        inner = loop - out * by * share[:, None]
        back = ((np.roll(inner, -1, 0) - inner) * along).sum(1) < 0.02 * (along**2).sum(1)
        tight = back | np.roll(back, 1) | (-from_outline(inner[:, 0], inner[:, 1], loop) < 0.55 * by * share) | _crossing(inner)
        if not tight.any():
            break
        share[tight] *= 0.85
        # Its neighbours follow, so that the edge narrows softly.
        for _ in range(3):
            for way in (1, -1):
                far = np.linalg.norm(loop - np.roll(loop, way, 0), axis=1)
                share = np.minimum(share, np.roll(share, way) + far / by * 0.8)
    return share


def _crossing(loop):
    """Which corners of an outline have a side that crosses another."""
    a, b = loop, np.roll(loop, -1, 0)
    side = lambda p, q, r: (q[..., 0] - p[..., 0]) * (r[..., 1] - p[..., 1]) - (q[..., 1] - p[..., 1]) * (r[..., 0] - p[..., 0])
    a1, b1, a2, b2 = a[:, None], b[:, None], a[None], b[None]
    hit = (side(a1, b1, a2) * side(a1, b1, b2) < 0) & (side(a2, b2, a1) * side(a2, b2, b1) < 0)
    hit = hit.any(1)
    return hit | np.roll(hit, 1)


def _area(loop):
    x, y = loop.T
    return (x * np.roll(y, -1) - np.roll(x, -1) * y).sum() / 2


def tile(w=0.92, d=0.92, h=0.22, material=None, corner=0.09, edge=0.035, seed=0, grain='x', spin=None):
    """A flat tile with round corners and a soft rim: letters, dominoes, shogi (give `slab` an outline)."""
    return slab(rect(w, d, corner), h, material, edge, seed=seed, grain=grain, spin=spin)


def sheet(w=0.9, d=1.26, material=None, corner=0.06, h=0.012, face=None, bend=0.0, seed=0):
    """A card or a sheet of paper. `face` is the material of its upper side, such as
    `picture('…/queen.webp')`; `bend` lifts its ends, in cells."""
    if bend:
        # Strips across, so that it can bend.
        n = 24
        x = np.linspace(-w / 2, w / 2, n + 1)
        side = np.array([d / 2 - (corner - math.sqrt(max(0, corner**2 - max(0, abs(v) - (w / 2 - corner)) ** 2))) for v in x])
        lift = bend * (2 * x / w) ** 2
        points = [(v, s * y, z + t) for t in (0, h) for v, y, z in zip(x, side, lift) for s in (-1, 1)]
        m = 2 * (n + 1)
        faces = []
        for k in range(n):
            a, b, c, e = 2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2
            faces += [[a, b, c, e], [a + m, e + m, c + m, b + m], [a, e, e + m, a + m], [b, b + m, c + m, c]]
        faces += [[0, m, m + 1, 1], [m - 2, m - 1, 2 * m - 1, 2 * m - 2]]
        thing = solid(points, faces, material, seed, smooth=30, name='sheet')
    else:
        thing = slab(rect(w, d, corner), h, material, edge=0, foot=0, seed=seed)
    if face is not None:
        mesh = thing.data
        mesh.materials.append(face)
        co = _points(mesh)
        _attribute(mesh, 'face', 'FLOAT_VECTOR', co / (w, d, 1) + (0.5, 0.5, 0))
        for polygon in mesh.polygons:
            if polygon.normal.z > 0.5:
                polygon.material_index = 1
    return thing


# ---------- symbols made solid ----------


def _curve(loops, depth, bevel, steps=4):
    """A plate between closed lines, z from 0 to `depth`; None if its skin has a hole."""
    curve = bpy.data.curves.new('symbol', 'CURVE')
    curve.dimensions, curve.fill_mode = '2D', 'BOTH'
    curve.extrude, curve.bevel_depth, curve.offset, curve.bevel_resolution = max(depth / 2 - bevel, 0), bevel, -bevel, steps
    for loop in loops:
        spline = curve.splines.new('POLY')
        spline.points.add(len(loop) - 1)
        spline.points.foreach_set('co', np.column_stack([loop, np.zeros(len(loop)), np.ones(len(loop))]).astype('f').ravel())
        spline.use_cyclic_u = True
    thing = bpy.data.objects.new('symbol', curve)
    mesh = _baked(thing)
    bpy.data.objects.remove(thing)
    bpy.data.curves.remove(curve)
    # The rims and the faces come apart: only one skin can be cut with.
    b = bmesh.new()
    b.from_mesh(mesh)
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    whole = len(b.faces) > 0 and all(edge.is_manifold for edge in b.edges)
    b.to_mesh(mesh)
    b.free()
    mesh.transform(Matrix.Translation((0, 0, depth / 2)))
    return mesh if whole else None


def _long(symbol):
    """Whether its strokes are much too thin for its size to be modelled as one."""
    l, b, r, t = symbol.box
    thin = min(2 * abs(_area(loop)) / np.linalg.norm(np.roll(loop, -1, 0) - loop, axis=1).sum() for loop in symbol.loops)
    return math.sqrt((r - l) * (t - b) / 60000) > thin / 5


def from_symbol(x, y, symbol):
    """How far each point (x, y) is from the edge of a symbol: less than 0 inside. For `sculpt`."""
    if isinstance(symbol, Strokes):
        far = np.minimum.reduce([from_outline(x, y, loop) for loop in symbol.loops])
    else:
        each = [from_outline(x, y, loop) for loop in symbol.loops]
        inside = np.logical_xor.reduce([one < 0 for one in each])
        far = np.minimum.reduce([np.abs(one) for one in each]) * np.where(inside, -1, 1)
    return far - symbol.bold


def _cast(symbol, depth, edge):
    """The same plate modelled from points in space: slower, but it cannot fail, and strokes that cross become one."""
    l, b, r, t = symbol.box
    step = max(0.0045, math.sqrt((r - l) * (t - b) / 60000))
    # A line needs a few steps across, or it falls between them and is not there.
    around = sum(np.linalg.norm(np.roll(loop, -1, 0) - loop, axis=1).sum() for loop in symbol.loops)
    inside = sum(abs(_area(loop)) for loop in symbol.loops) if isinstance(symbol, Strokes) else abs(sum(_area(loop) for loop in symbol.loops))
    step = max(min(step, (2 * inside / around + 2 * symbol.bold) / 5), math.sqrt((r - l) * (t - b) / 900000), 0.001)
    room = symbol.bold + 2.5 * step

    def field(x, y, z):
        d = from_symbol(x[:, :, 0], y[:, :, 0], symbol)[:, :, None] + edge
        q = np.abs(z - depth / 2) - depth / 2 + edge
        return np.hypot(np.maximum(d, 0), np.maximum(q, 0)) + np.minimum(np.maximum(d, q), 0) - edge

    return sculpt(field, ((l - room, b - room, -1.5 * step), (r + room, t + room, depth + 1.5 * step)), step).data


def extrude(symbol, h=0.1, material=None, edge=0.015, z=0.0, seed=0, grain='x', spin=None):
    """A symbol as a solid plate, its rim rounded by `edge`."""
    edge = max(0, min(edge, h / 2 - 1e-4)) if h > 0.004 else 0
    if isinstance(symbol, Strokes) and (edge < 0.004 or len(symbol.loops) > 24 or _long(symbol)) and not symbol.bold:
        # Thin lines lie a hair above each other where they cross.
        meshes = []
        for k, loop in enumerate(symbol.loops):
            meshes.append(_curve([loop], h, edge))
            meshes[-1].transform(Matrix.Translation((0, 0, (k % 7) * 0.0001)))
    else:
        meshes = [None if symbol.bold or isinstance(symbol, Strokes) else _curve(symbol.loops, h, edge)]
        if meshes[0] is None:
            meshes = [_cast(symbol, h, edge)]
    parts = []
    for mesh in meshes:
        mesh.transform(Matrix.Translation((0, 0, z)))
        parts.append(_finish(mesh, material, seed, grain, spin, 35))
    return parts[0] if len(parts) == 1 else join(*parts)


def extrude_svg(path, size=0.8, h=0.1, material=None, **more):
    """A solid figure from an .svg file or the `d` of a path."""
    return extrude(svg(path, size), h, material, **more)


def emboss(thing, symbol, high=0.03, material=None, x=0.0, y=0.0, z=None, soft=1.0):
    """The thing with a symbol raised on its top, soft as if struck."""
    symbol = symbol.move(x, y)
    z = top_under(thing, symbol) if z is None else z
    raised = extrude(symbol, high * 2, material or thing.data.materials[0], edge=high * soft * 0.98, z=z - high)
    paint(raised, None, *json.loads(thing['blocks'])[0])
    return join(thing, raised)


def inlay(thing, symbol, material=None, x=0.0, y=0.0, z=None, joint=0.0, seed=1, grain='x', proud=0.0012):
    """The thing with a symbol let into its top, level with it: paint, or another
    wood. `joint` draws a hairline round it. It stops at what is cut from the thing,
    before or after."""
    symbol = symbol.move(x, y)
    z = top_under(thing, symbol) if z is None else z
    flat = extrude(symbol, proud * 2, material or ink(), edge=0, z=z - proud, seed=seed, grain=grain)
    flats = [flat]
    if joint:
        l, b, r, t = symbol.box
        grown = symbol.centre().scale((r - l + 2 * joint) / (r - l), (t - b + 2 * joint) / (t - b)).move((l + r) / 2, (b + t) / 2)
        flats.append(extrude(grown, proud, ink(), edge=0, z=z - proud / 2))
    blades = [(bpy.data.meshes[name], Matrix(way)) for name, way in json.loads(thing.get('cuts', '[]'))]
    parts = [thing]
    for one in flats:
        # So that a cut knows it for paint: see `cut`.
        _attribute(one.data, 'paint', 'INT', np.ones(len(one.data.polygons)), 'FACE')
        for blade, way in blades:
            blade = blade.copy()
            blade.transform(way)
            one.data = _trimmed(one.data, blade)
        if len(one.data.polygons):
            parts.append(one)
    return join(*parts)


def _trimmed(sheets, blade):
    """What is let into a thing, without what a cutter takes away. It ends a hair
    before the cut, so that none of it lies in the same place as the new face."""
    grown = blade.copy()
    way = np.empty(len(grown.vertices) * 3, 'f')
    grown.vertex_normals.foreach_get('vector', way)
    grown.vertices.foreach_set('co', (_points(grown) + way.reshape(-1, 3) * 0.0015).astype('f').ravel())
    low, high = _points(grown).min(0), _points(grown).max(0)
    b = bmesh.new()
    # Lines lie across each other, and the solver wants one skin at a time.
    for part in _apart(sheets):
        co = _points(part)
        done = part if (co.max(0) < low).any() or (co.min(0) > high).any() else _without(part, grown, 'inlay', True)
        if len(done.polygons):
            b.from_mesh(done)
    out = sheets.copy()
    b.to_mesh(out)
    b.free()
    _smooth(out, 35)
    return out


def cut(thing, *cutters, inside=None):
    """The thing with the cutters taken out of it. `inside` is the material of the
    cut faces; that of what is cut, if left out. The cutters may touch each other.
    It is an error if it cannot be done, and it says so if a cutter misses."""
    whole = thing.data.copy()
    painted = np.zeros(len(whole.polygons), 'i')
    if 'paint' in whole.attributes:
        whole.attributes['paint'].data.foreach_get('value', painted)
    # Paint and inlays are cut by themselves: they lie inside the thing, and would colour the cut.
    mesh, sheets = (_only(whole, painted == 0), _only(whole, painted == 1)) if painted.any() else (whole, None)
    if inside is not None and inside.name not in mesh.materials:
        mesh.materials.append(inside)
    slot = list(mesh.materials).index(inside) if inside is not None else 0
    cuts = json.loads(thing.get('cuts', '[]'))
    for cutter in cutters:
        blade = cutter.data.copy()
        blade.transform(cutter.matrix_basis)
        blade.materials.clear()
        for material in mesh.materials:
            blade.materials.append(material)
        blade.polygons.foreach_set('material_index', np.full(len(blade.polygons), slot, 'i'))
        _attribute(blade, 'piece', 'INT', np.full(len(blade.polygons), -1), 'FACE')
        mesh = _without(mesh, blade, thing.name)
        if sheets is not None and len(sheets.polygons):
            sheets = _trimmed(sheets, blade)
        # An inlay made later stops here too.
        blade.use_fake_user = True
        cuts.append([blade.name, [list(row) for row in Matrix()]])
    if not len(mesh.vertices):
        raise ValueError(f'cut: nothing is left of {thing.name!r}')
    _smooth(mesh, 35)
    piece = _heal(mesh, None if inside is None else slot)
    blocks = json.loads(thing['blocks'])
    work = _from_blocks(bpy.data.objects.new(thing.name, mesh), blocks, piece)
    if sheets is not None and len(sheets.polygons):
        # A trimmed end is of the piece it is cut from.
        sheets = _from_blocks(bpy.data.objects.new(thing.name, sheets), blocks, np.maximum(_heal(sheets, None), 0))
        work = join(work, sheets)
    work['cuts'] = json.dumps(cuts)
    return work


def _only(mesh, those):
    """A mesh with some of its faces."""
    part = mesh.copy()
    b = bmesh.new()
    b.from_mesh(part)
    b.faces.ensure_lookup_table()
    bmesh.ops.delete(b, geom=[face for face, stays in zip(b.faces, those) if not stays], context='FACES')
    b.to_mesh(part)
    b.free()
    return part


def _without(mesh, blade, name, may_miss=False):
    """One mesh with another taken out. No solver of Blender's can do them all, and none
    says when it fails, so what each one made is tried at points of both."""
    body, knife = _tree(mesh), _tree(blade)
    tried = [p for p in [*_just_inside(mesh), *_just_inside(blade), *_between(mesh, blade)] if _within(body, p) and _far(body, p) and _far(knife, p)]
    cleared = [p for p in tried if _within(knife, p)]
    kept = [p for p in tried if not _within(knife, p)]
    if not cleared and not body.overlap(knife):
        if not may_miss:
            print(f'cut: a cutter does not touch {name!r}', flush=True)
        return mesh

    def right(made):
        if made is mesh or not len(made.polygons):
            return not kept
        tree = _tree(made)
        return sum(_surely(tree, p, True) for p in cleared) <= len(cleared) * 0.03 and sum(_surely(tree, p, False) for p in kept) <= len(kept) * 0.03

    def in_turns():
        # The quick solver is confused by a cutter whose bits cross, as lines do.
        made = mesh
        for part in _apart(blade):
            made = _boolean(made, part, 'MANIFOLD')
        return made

    for way in (lambda: _boolean(mesh, blade, 'MANIFOLD'), in_turns, lambda: _boolean(mesh, blade, 'EXACT', True), lambda: _boolean(mesh, blade, 'EXACT')):
        made = way()
        if right(made):
            return made
    raise ValueError(f'cut: {name!r} cannot be cut with this. Each must be closed all round; move or turn the cutter by a hair if their faces lie in one plane.')


def _boolean(mesh, blade, solver, crossing=False):
    work, tool = bpy.data.objects.new('work', mesh), bpy.data.objects.new('cutter', blade)
    try:
        with stage(work, tool), quiet():
            mod = work.modifiers.new('cut', 'BOOLEAN')
            mod.operation, mod.solver, mod.object = 'DIFFERENCE', solver, tool
            if crossing:
                mod.use_self = True
            bpy.context.view_layer.update()
            graph = bpy.context.evaluated_depsgraph_get()
            return bpy.data.meshes.new_from_object(work.evaluated_get(graph), preserve_all_data_layers=True, depsgraph=graph)
    finally:
        bpy.data.objects.remove(work)
        bpy.data.objects.remove(tool)


def _apart(mesh):
    """The bits of a mesh that do not hang together, in as few meshes as it takes for
    none to touch another in its own."""
    b = bmesh.new()
    b.from_mesh(mesh)
    b.faces.ensure_lookup_table()
    turn, boxes = {}, []
    for first in b.faces:
        if first.index in turn:
            continue
        bit, todo = {first.index}, [first]
        for face in todo:
            for edge in face.edges:
                for near in edge.link_faces:
                    if near.index not in bit:
                        bit.add(near.index)
                        todo.append(near)
        co = np.array([v.co for face in todo for v in face.verts])
        low, high = co.min(0) - 0.001, co.max(0) + 0.001
        k = next((k for k, others in enumerate(boxes) if all((high < l).any() or (low > h).any() for l, h in others)), len(boxes))
        if k == len(boxes):
            boxes.append([])
        boxes[k].append((low, high))
        turn.update(dict.fromkeys(bit, k))
    b.free()
    group = np.array([turn[k] for k in range(len(mesh.polygons))])
    return [_only(mesh, group == k) for k in range(len(boxes))]


# How far inside the surface a cut is tried.
_HAIR = 4e-4


def _tree(mesh):
    corners = np.empty(len(mesh.loops), 'i')
    mesh.loops.foreach_get('vertex_index', corners)
    ends = np.cumsum([0] + [len(p.vertices) for p in mesh.polygons]).tolist()
    corners = corners.tolist()
    return BVHTree.FromPolygons(_points(mesh).tolist(), [corners[a:b] for a, b in zip(ends, ends[1:])])


def _just_inside(mesh, many=80):
    """Points a hair below its faces: half on the largest, half on any."""
    n = len(mesh.polygons)
    if not n:
        return []
    size, way, middle = np.empty(n, 'f'), np.empty(n * 3, 'f'), np.empty(n * 3, 'f')
    mesh.polygons.foreach_get('area', size)
    mesh.polygons.foreach_get('normal', way)
    mesh.polygons.foreach_get('center', middle)
    luck = np.random.default_rng(5)
    pick = np.unique(np.concatenate([np.argsort(-size)[:many // 2], luck.integers(0, n, many // 2)]))
    return [Vector(p) for p in middle.reshape(-1, 3)[pick] - way.reshape(-1, 3)[pick] * _HAIR]


def _between(a, b, many=120):
    """Points where both might be."""
    boxes = [(co.min(0), co.max(0)) for co in (_points(a), _points(b))]
    low, high = np.maximum(boxes[0][0], boxes[1][0]), np.minimum(boxes[0][1], boxes[1][1])
    return [Vector(p) for p in np.random.default_rng(6).uniform(low, high, (many, 3))] if (high > low).all() else []


def _far(tree, p):
    """Not so near to a surface that a rounding could decide."""
    return tree.find_nearest(p)[3] > _HAIR / 2


_WAYS = [Vector(way).normalized() for way in ((0.4243, 0.3161, 0.8486), (-0.61, 0.523, -0.594), (0.317, -0.823, 0.471))]


def _surely(tree, p, inside):
    """The same from three sides, by most of them: a line may slip through the seam of two faces."""
    return sum(_within(tree, p, way) == inside for way in _WAYS) > 1


def _within(tree, p, way=_WAYS[0]):
    """Whether a point is inside: how often a line from it goes out more than in."""
    turns = 0
    p = p.copy()
    for _ in range(400):
        hit, normal, _face, _distance = tree.ray_cast(p, way)
        if hit is None:
            break
        turns += 1 if normal.dot(way) > 0 else -1
        p = hit + way * 1e-5
    return turns > 0


def _heal(mesh, slot):
    """The faces a cutter leaves are of the piece they were cut in: each learns it
    from its neighbour. So is their material, if `slot` is None."""
    piece, faces = _pieces_of(mesh), np.empty(len(mesh.polygons), 'i')
    mesh.polygons.foreach_get('material_index', faces)
    sizes, corners = np.empty(len(piece), 'i'), np.empty(len(mesh.loops), 'i')
    mesh.polygons.foreach_get('loop_total', sizes)
    mesh.loops.foreach_get('vertex_index', corners)
    owner = np.repeat(np.arange(len(piece)), sizes)
    # Two numbers in one, so that both spread together.
    known = np.where(piece < 0, -1, piece * 64 + faces)
    while (known < 0).any():
        points, spread = np.full(len(mesh.vertices), -1), known.copy()
        np.maximum.at(points, corners, known[owner])
        np.maximum.at(spread, owner, points[corners])
        spread = np.where(known < 0, spread, known)
        if (spread == known).all():
            break
        known = spread
    known = np.maximum(known, 0)
    if slot is None:
        mesh.polygons.foreach_set('material_index', (known % 64).astype('i'))
    return known // 64


def engrave(thing, symbol, deep=0.03, material=None, x=0.0, y=0.0, z=None):
    """The thing with a symbol cut into its top, its walls and floor painted with `material`
    (left bare, if left out). It stays a hollow, with a lit side and a dark one."""
    symbol = symbol.move(x, y)
    z = top_under(thing, symbol) if z is None else z
    # The lower rim of the cutter is round; its upper one is out of the way.
    blade = extrude(symbol, deep * 3, None, edge=deep * 0.55, z=z - deep)
    if not _tree(thing.data).overlap(_tree(blade.data)):
        raise ValueError(f'engrave: the symbol lies above the surface of {thing.name!r}, or inside it; give z=')
    return cut(thing, blade, inside=material)


def holes(thing, where, r=0.2, deep=0.12, bowl=True, lip=0.02, inside=None, z=None):
    """Hollows at the points `where` in its top. `bowl` is round below, else flat; `lip` softens the rim."""
    where = list(where)
    if z is None:
        z = top_under(thing, Strokes([loop for x, y in where for loop in circle(r, 16).move(x, y).loops]))
    if bowl:
        # A piece of a ball: r wide at the top, `deep` below it.
        big = (r * r + deep * deep) / (2 * deep)
        a = np.linspace(0, math.asin(min(1, r / big)) if deep <= r else math.pi - math.asin(r / big), 26)
        side = [(big * math.sin(t), -deep + big - big * math.cos(t)) for t in a]
    else:
        side = [(0, -deep), (r, -deep, min(deep, r) * 0.35), (r, 0)]
        side = [tuple(p) for p in profile(side)]
    # The rim is rolled outwards.
    turn = [(r + lip * (1 - math.cos(t)), -lip + lip * math.sin(t)) for t in np.linspace(0, math.pi / 2 * 0.92, 7)]
    side = [p for p in side if p[1] < -lip * 1.02] + turn
    blade = lathe([*side, (side[-1][0] + 0.004, 0.05)], sides=64)
    cutter = join(*[place(blade, x, y, z) for x, y in where]) if len(where) > 1 else place(blade, *where[0], z)
    done = cut(thing, cutter, inside=inside)
    # The side towards the window lies in its own shade. In light as soft as ours that is
    # faint, and a hollow would be taken for a ball: so it is made a little darker.
    co = _points(done.data)
    off = co[:, None, :2] - np.array(where, float)[None]
    near = np.linalg.norm(off, axis=2).argmin(1)
    off = off[np.arange(len(co)), near] / r
    down = np.clip((z - co[:, 2]) / deep, 0, 1) * (np.linalg.norm(off, axis=1) < 1.02)
    towards = np.clip(off @ (-0.6, 0.8), 0, 1)
    _attribute(done.data, 'deep', 'FLOAT', np.clip(np.sqrt(down) * (0.1 + 0.9 * towards), 0, 0.75))
    return done


def groove(thing, points, width=0.06, deep=0.03, closed=False, material=None):
    """A line cut into its top through the points."""
    return engrave(thing, line(points, width, closed), deep, material)


# ---------- modelled ----------


def sculpt(field, box, step=0.012, material=None, seed=0, grain='z', spin=None, smooth=60):
    """A soft shape from `field(x, y, z)`: how far each point is from the surface,
    less than 0 inside. `box` is ((x0, y0, z0), (x1, y1, z1)). For what cannot be
    turned or cut: a horse's head, an animal, a face."""
    low, high = np.array(box[0], float), np.array(box[1], float)
    n = np.ceil((high - low) / step).astype(int) + 1
    axes = [low[k] + step * np.arange(n[k]) for k in range(3)]
    f = field(*np.meshgrid(*axes, indexing='ij', sparse=True))
    f = np.broadcast_to(f, n).copy()
    # Closed where it meets the box.
    for k in range(3):
        side = [slice(None)] * 3
        for end in (0, -1):
            side[k] = end
            f[tuple(side)] = np.maximum(f[tuple(side)], step * 0.5)
    inside = f < 0
    corners = [np.array(c) for c in np.ndindex(2, 2, 2)]
    m = n - 1
    pick = lambda a, c: a[c[0] : c[0] + m[0], c[1] : c[1] + m[1], c[2] : c[2] + m[2]]
    many = sum(pick(inside, c).astype(int) for c in corners)
    cell = (many > 0) & (many < 8)
    number = np.full(m, -1)
    number[cell] = np.arange(cell.sum())
    total, crossings = np.zeros((cell.sum(), 3)), np.zeros(cell.sum())
    for a in corners:
        for k in range(3):
            if a[k]:
                continue
            b = a.copy()
            b[k] = 1
            fa, fb = pick(f, a)[cell], pick(f, b)[cell]
            hit = (fa < 0) != (fb < 0)
            t = np.where(hit, fa / np.where(hit, fa - fb, 1), 0)
            total += np.where(hit, 1, 0)[:, None] * (a + t[:, None] * (b - a))
            crossings += hit
    points = low + (np.argwhere(cell) + total / crossings[:, None]) * step
    faces = []
    for k in range(3):
        i, j = (k + 1) % 3, (k + 2) % 3
        a = [slice(1, -1)] * 3
        a[k] = slice(0, -1)
        b = list(a)
        b[k] = slice(1, None)
        out = inside[tuple(a)] != inside[tuple(b)]
        at = np.argwhere(out) + [0 if q == k else 1 for q in range(3)]
        flip = inside[tuple(a)][out]
        around = []
        for di, dj in ((-1, -1), (0, -1), (0, 0), (-1, 0)):
            c = at.copy()
            c[:, i] += di
            c[:, j] += dj
            around.append(number[c[:, 0], c[:, 1], c[:, 2]])
        quad = np.stack(around, 1)
        quad[~flip] = quad[~flip][:, ::-1]
        faces.append(quad)
    return solid(points, np.concatenate(faces), material, seed, grain, spin, smooth, 'sculpted')


def from_outline(x, y, loop):
    """How far each point (x, y) is from a closed line: less than 0 inside. For `sculpt`."""
    loop = np.asarray(loop, float)
    shape = np.broadcast(x, y).shape
    px, py = np.broadcast_to(x, shape).ravel(), np.broadcast_to(y, shape).ravel()
    best, inside = np.full(px.size, np.inf), np.zeros(px.size, bool)
    for a, b in zip(loop, np.roll(loop, -1, 0)):
        d = b - a
        t = np.clip(((px - a[0]) * d[0] + (py - a[1]) * d[1]) / max(d @ d, 1e-12), 0, 1)
        best = np.minimum(best, (px - a[0] - t * d[0]) ** 2 + (py - a[1] - t * d[1]) ** 2)
        if a[1] != b[1]:
            inside ^= ((a[1] > py) != (b[1] > py)) & (px < d[0] * (py - a[1]) / d[1] + a[0])
    return (np.sqrt(best) * np.where(inside, -1, 1)).reshape(shape)


def melt(a, b, soft=0.03):
    """Two fields as one, with a soft joint."""
    h = np.clip(0.5 + 0.5 * (b - a) / soft, 0, 1)
    return b + (a - b) * h - soft * h * (1 - h)


def less(a, b, soft=0.015):
    """The field a with b carved out of it."""
    return -melt(-a, b, soft)
