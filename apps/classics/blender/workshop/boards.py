"""Boards, trays and dice. The top of a board is at z = 0, so what stands on it
needs no height; its middle is at x = y = 0, and 1 is a cell."""
import math

import bpy
import numpy as np
from mathutils import Matrix

from .materials import ink
from .shapes import _from_blocks, chance, cut, inlay, join, place, rounded_box, slab, solid, sphere
from .symbols import Strokes, circle, line, rect


def at(col, row, cols, rows):
    """The middle of a cell, or of a point where lines cross. Row 0 is at the top."""
    return col - (cols - 1) / 2, (rows - 1) / 2 - row


def _pieces(parts, materials, smooth=35):
    """Many solid bits as one thing, each from its own piece of wood: (points, faces, slots, seed, grain)."""
    points, faces, slots, blocks, piece, count = [], [], [], [], [], 0
    for co, face, slot, seed, grain in parts:
        points.append(np.asarray(co, float))
        faces += [[v + count for v in f] for f in face]
        slots += list(slot) if isinstance(slot, (list, tuple)) else [slot] * len(face)
        piece += [len(blocks)] * len(face)
        # Boards are cut so that the lines run straight: arches in a small square are blots.
        blocks.append([seed, grain, float(chance('spin', seed).uniform(-28, 28))])
        count += len(co)
    mesh = bpy.data.meshes.new('board')
    mesh.from_pydata(np.concatenate(points).tolist(), [], faces)
    for material in materials:
        mesh.materials.append(material)
    mesh.polygons.foreach_set('material_index', np.array(slots, 'i'))
    mesh.shade_smooth()
    mesh.set_sharp_from_angle(angle=math.radians(smooth))
    return _from_blocks(bpy.data.objects.new('board', mesh), blocks, np.array(piece))


def _square(x, y, w, d, z, gap, bevel, deep):
    """A block set beside others, its upper edges bevelled."""
    half = np.array([w, d]) / 2 - gap / 2
    corners = np.array([(-1, -1), (1, -1), (1, 1), (-1, 1)])
    points = [np.column_stack([corners * (half - inset) + (x, y), np.full(4, z - drop)]) for inset, drop in ((bevel, 0), (0, bevel), (0, deep))]
    faces = [[0, 1, 2, 3], [11, 10, 9, 8]] + [[4 * a + k + 4, 4 * a + (k + 1) % 4 + 4, 4 * a + (k + 1) % 4, 4 * a + k] for a in range(2) for k in range(4)]
    return np.concatenate(points), faces


def chequered(cols, rows, light, dark, frame=None, border=0.5, line=None, first=0, gap=0.008, seed=0, grain='y', thick=0.3, **more):
    """A chequered board of inlaid squares, each cut from its own piece of wood. The
    top left one is light, or dark with `first=1`. `frame` is the wood of a frame
    `border` wide, `line` that of a thin line let into it. More goes to `frame()`."""
    parts = []
    for row in range(rows):
        for col in range(cols):
            x, y = at(col, row, cols, rows)
            slot = (row + col + first) % 2
            parts.append((*_square(x, y, 1, 1, 0, gap, 0.005, thick - 0.03), slot, f'{seed}/{col}/{row}', grain))
    # What is seen at the bottom of the joints.
    parts.append((*_square(0, 0, cols, rows, -thick + 0.029, 0, 0, 0.029), 2, seed, 'x'))
    whole = _pieces(parts, [light, dark, ink('#1b1410')])
    return join(whole, globals()['frame'](cols, rows, border, frame, line=line, seed=seed, thick=thick, **more)) if frame else whole


def frame(w, d, width=0.5, material=None, line=None, line_at=0.14, line_width=0.045, high=0.0, round=0.07, seed=0, thick=0.3):
    """Four mitred sides about an opening of w × d. `high` lifts them above the
    board. `line` is another wood let in, `line_at` cells from the opening."""
    arc = [(width - round + round * math.sin(a), high - round + round * math.cos(a)) for a in np.linspace(0, math.pi / 2, 7)]
    side = [(0.0, -thick), (0.0, high - 0.008), (0.008, high)]
    if line:
        side += [(line_at, high), (line_at + line_width, high)]
    side += [*arc, (width, -thick + 0.02), (width - 0.02, -thick)]
    slots = [1 if line and k == 3 else 0 for k in range(len(side))]
    parts = []
    for k in range(4):
        long, other = (w, d) if k % 2 == 0 else (d, w)
        turn = [(1, 0), (0, 1), (-1, 0), (0, -1)][k]
        points = []
        for end in (-1, 1):
            for u, z in side:
                along, out = end * (long / 2 + u), -(other / 2 + u)
                points.append((along * turn[0] - out * turn[1], along * turn[1] + out * turn[0], z))
        n = len(side)
        faces = [[j, (j + 1) % n, (j + 1) % n + n, j + n] for j in range(n)] + [list(range(n))[::-1], list(range(n, 2 * n))]
        parts.append((points, faces, [*slots, 0, 0], f'{seed}/side{k}', 'x' if k % 2 == 0 else 'y'))
    return _pieces(parts, [material] + ([line] if line else []))


def plank(w, d, material, h=0.3, edge=0.05, corner=0.06, strips=1, seed=0, grain='x', spin=None):
    """A plain board, w × d. `strips` is how many boards it is glued from."""
    if strips == 1:
        # Cut like the squares of a board: where a year lies flat in the face it is a dark blot.
        spin = float(chance('spin', seed).uniform(-28, 28)) if spin is None else spin
        thing = slab(rect(w, d, corner), h, material, edge, seed=seed, grain=grain, spin=spin)
        thing.data.transform(Matrix.Translation((0, 0, -h)))
        return thing
    wide = (d if grain == 'x' else w) / strips
    parts = []
    for k in range(strips):
        off = (k - (strips - 1) / 2) * wide
        x, y, sw, sd = (0, off, w, wide) if grain == 'x' else (off, 0, wide, d)
        parts.append((*_square(x, y, sw, sd, 0, 0.002, 0.003, h), 0, f'{seed}/strip{k}', grain))
    return _pieces(parts, [material])


def grid(cols, rows, width=0.03, points=False, rim=None):
    """The lines of a board: about cols × rows cells, or, with `points`, through
    cols × rows points. `rim` is the width of the outer lines."""
    rim = rim or width
    n, m = (cols - 1, rows - 1) if points else (cols, rows)
    lines = Strokes([])
    for k in range(n + 1):
        x = k - n / 2
        lines += line([(x, -m / 2), (x, m / 2)], rim if k in (0, n) else width, round=False)
    for k in range(m + 1):
        y = k - m / 2
        lines += line([(-n / 2 - rim / 2, y), (n / 2 + rim / 2, y)], rim if k in (0, m) else width, round=False)
    return lines


def ruled(cols, rows, material, margin=0.8, width=0.028, points=True, stars=(), star=0.075, colour=None, rim=None, h=0.6, strips=1, seed=0, grain='y', spin=None):
    """A board with lines: for stones on the points where they cross, or with
    `points=False` for pieces in the cells. `stars` are the (col, row) of its dots."""
    n, m = (cols - 1, rows - 1) if points else (cols, rows)
    colour = colour or ink()
    whole = plank(n + 2 * margin, m + 2 * margin, material, h, seed=seed, grain=grain, spin=spin, strips=strips)
    whole = inlay(whole, grid(cols, rows, width, points, rim), colour)
    if stars:
        dots = Strokes([])
        for col, row in stars:
            x, y = at(col, row, cols, rows)
            dots += Strokes(circle(star, 32).move(x, y).loops)
        whole = inlay(whole, dots, colour, z=0.0004)
    return whole


def tray(w, d, material, deep=0.4, wall=0.35, lining=None, corner=0.12, seed=0):
    """An open box: inside it is w × d, its floor at z = 0 and its rim `deep` above.
    `lining` is felt or leather for the floor."""
    sides = frame(w, d, wall, material, high=deep, seed=seed, thick=0.12)
    floor = slab(rect(w + 0.02, d + 0.02), 0.1, lining or material, edge=0, foot=0, seed=seed)
    floor.data.transform(Matrix.Translation((0, 0, -0.1)))
    return join(sides, floor)


# ---------- dice ----------

PIPS = {
    0: [],
    1: [(0, 0)],
    2: [(-1, 1), (1, -1)],
    3: [(-1, 1), (0, 0), (1, -1)],
    4: [(-1, 1), (1, 1), (-1, -1), (1, -1)],
    5: [(-1, 1), (1, 1), (0, 0), (-1, -1), (1, -1)],
    6: [(-1, 1), (-1, 0), (-1, -1), (1, 1), (1, 0), (1, -1)],
}


def die(top=1, front=2, material=None, pips=None, size=0.72, round=0.11, pip=0.066, spread=0.172, one=1.35, seed=0):
    """A die with drilled and filled pips. The faces are where they belong: those
    opposite add up to 7. `one` is how much larger the single pip is."""
    if front in (top, 7 - top):
        raise ValueError(f'{front} is not beside {top}')
    # 1, 2 and 3 meet at a corner and go round it anticlockwise.
    side = next(n for n in range(1, 7) if n not in (top, 7 - top, front, 7 - front) and _hand(top, front, n))
    body = rounded_box(size, size, size, round, material, seed=seed)
    faces = {top: (0, 0, 1), 7 - top: (0, 0, -1), front: (0, -1, 0), 7 - front: (0, 1, 0), side: (1, 0, 0), 7 - side: (-1, 0, 0)}
    # A pip that reaches the round edge is seen from the next side, as a bite out of it.
    out = min(spread * size / 0.72, size / 2 - round - pip)
    drills = []
    for n, way in faces.items():
        way = np.array(way, float)
        u = np.array((1.0, 0, 0)) if abs(way[0]) < 0.5 else np.array((0, 1.0, 0))
        v = np.cross(way, u)
        r = pip * (one if n == 1 else 1)
        for a, b in PIPS[n]:
            # The ball sits high, so that the hollow is shallow and its rim is round.
            middle = way * (size / 2 + r * 0.45) + (u * a + v * b) * out + (0, 0, size / 2)
            ball = sphere(r * 1.1, seed=1)
            drills.append(place(ball, *(middle - (0, 0, r * 1.1))))
    return cut(body, join(*drills), inside=pips or ink())


def _hand(top, front, side):
    """Whether a die with these three faces is a western one."""
    small = [min(n, 7 - n) for n in (top, front, side)]
    flips = sum(n > 3 for n in (top, front, side))
    turns = small in ([1, 2, 3], [2, 3, 1], [3, 1, 2])
    return turns != bool(flips % 2)
