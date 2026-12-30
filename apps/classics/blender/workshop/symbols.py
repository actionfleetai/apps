"""Flat outlines: letters, numerals, SVG paths and simple figures. A Symbol is
only its closed lines; shapes.py makes things of it. Up is +y, 1 is a cell."""
import math
import re
import xml.etree.ElementTree as ET
from pathlib import Path

import bpy
import numpy as np

from .scene import stage

FONTS = Path(__file__).resolve().parent.parent / 'fonts'


class Symbol:
    """Closed lines, each an array of points. Where two overlap there is a hole."""

    def __init__(self, loops, bold=0.0):
        self.loops = [np.asarray(loop, float) for loop in loops if len(loop) > 2]
        self.bold = bold

    @property
    def box(self):
        """(left, bottom, right, top)"""
        every = np.concatenate(self.loops)
        return (*every.min(0), *every.max(0))

    def _with(self, fn, bolder=0.0, grow=1.0):
        return type(self)([fn(loop) for loop in self.loops], self.bold * grow + bolder)

    def move(self, x=0.0, y=0.0):
        return self._with(lambda loop: loop + (x, y))

    def scale(self, x, y=None):
        return self._with(lambda loop: loop * (x, x if y is None else y), grow=abs(x))

    def turn(self, degrees):
        """Anticlockwise."""
        a = math.radians(degrees)
        return self._with(lambda loop: loop @ np.array([[math.cos(a), math.sin(a)], [-math.sin(a), math.cos(a)]]))

    def flip(self):
        """As in a mirror."""
        return self._with(lambda loop: loop * (-1, 1))

    def centre(self):
        l, b, r, t = self.box
        return self.move(-(l + r) / 2, -(b + t) / 2)

    def fit(self, w, h=None):
        """As large as goes into w × h, in the middle."""
        l, b, r, t = self.box
        return self.centre().scale(min(w / max(r - l, 1e-9), (w if h is None else h) / max(t - b, 1e-9)))

    def bolder(self, by=0.01):
        """Thicker all round by so many cells, or thinner if less than 0."""
        return self._with(lambda loop: loop, by)

    def __add__(self, other):
        return Symbol(self.loops + other.loops, self.bold)


# ---------- drawn by hand ----------


def _arc(p, q, rx, ry, turn, large, sweep, n=24):
    """An SVG arc as points: the standard's own way from ends to centre."""
    if rx == 0 or ry == 0 or np.allclose(p, q):
        return [q]
    a = math.radians(turn)
    spin = np.array([[math.cos(a), math.sin(a)], [-math.sin(a), math.cos(a)]])
    x, y = spin @ ((np.array(p) - q) / 2)
    rx, ry = abs(rx), abs(ry)
    grow = math.sqrt(max(1.0, (x / rx) ** 2 + (y / ry) ** 2))
    rx, ry = rx * grow, ry * grow
    under = (rx * y) ** 2 + (ry * x) ** 2
    k = math.sqrt(max(0.0, ((rx * ry) ** 2 - under) / under)) * (-1 if large == sweep else 1)
    cx, cy = k * rx * y / ry, -k * ry * x / rx
    centre = spin.T @ (cx, cy) + (np.array(p) + q) / 2
    start = math.atan2((y - cy) / ry, (x - cx) / rx)
    end = math.atan2((-y - cy) / ry, (-x - cx) / rx)
    if sweep and end < start:
        end += 2 * math.pi
    if not sweep and end > start:
        end -= 2 * math.pi
    steps = np.linspace(start, end, max(3, int(n * abs(end - start) / math.pi) + 1))[1:]
    return [spin.T @ (rx * math.cos(t), ry * math.sin(t)) + centre for t in steps]


_COUNT = dict(M=2, L=2, H=1, V=1, C=6, S=4, Q=4, T=2, A=7, Z=0)


def trace(path, n=12):
    """The lines of an SVG path, as lists of points. `n` points to a curve."""
    lines, at, start, last, how = [], np.zeros(2), np.zeros(2), None, ''
    for letter, rest in re.findall(r'([MmLlHhVvCcSsQqTtAaZz])([^MmLlHhVvCcSsQqTtAaZz]*)', path):
        kind, near = letter.upper(), letter.islower()
        if kind == 'A':
            # The two flags of an arc may be written without a space.
            numbers = []
            for arc in re.findall(r'\s*,?\s*([-+.\deE]+)[\s,]*([-+.\deE]+?)[\s,]+([-+.\deE]+)[\s,]+([01])[\s,]*([01])[\s,]*([-+]?[\d.]+(?:e-?\d+)?)[\s,]*([-+]?[\d.]+(?:e-?\d+)?)', rest):
                numbers += [float(x) for x in arc]
        else:
            numbers = [float(x) for x in re.findall(r'[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?', rest)]
        size = _COUNT[kind]
        for part in range(max(1, len(numbers) // size) if size else 1):
            v = numbers[part * size : (part + 1) * size]
            base = at if near else np.zeros(2)
            if kind == 'M':
                at = base + v
                if part == 0:
                    start = at
                    lines.append([at])
                else:
                    lines[-1].append(at)
            elif kind == 'Z':
                at = start
            else:
                if lines[-1] and how == 'Z':
                    lines.append([at])
                if kind == 'L':
                    at = base + v
                    lines[-1].append(at)
                elif kind == 'H':
                    at = np.array([v[0] + (at[0] if near else 0), at[1]])
                    lines[-1].append(at)
                elif kind == 'V':
                    at = np.array([at[0], v[0] + (at[1] if near else 0)])
                    lines[-1].append(at)
                elif kind == 'A':
                    end = base + v[5:]
                    lines[-1] += _arc(at, end, *v[:5], n=n * 2)
                    at = end
                else:
                    dots = [base + v[k : k + 2] for k in range(0, len(v), 2)]
                    if kind in 'ST':
                        mirrored = 2 * at - last if last is not None and how in ('CS' if kind == 'S' else 'QT') else at
                        dots.insert(0, mirrored)
                    last, end = dots[-2], dots[-1]
                    if len(dots) == 2:
                        dots = [at + (dots[0] - at) * 2 / 3, end + (dots[0] - end) * 2 / 3, end]
                    t = np.linspace(0, 1, n + 1)[1:, None]
                    curve = (1 - t) ** 3 * at + 3 * (1 - t) ** 2 * t * dots[0] + 3 * (1 - t) * t * t * dots[1] + t**3 * dots[2]
                    lines[-1] += list(curve)
                    at = end
            how = kind
    return [np.array(line) for line in lines if len(line) > 1]


def _matrix(text):
    whole = np.eye(3)
    for name, args in re.findall(r'(\w+)\(([^)]*)\)', text or ''):
        v = [float(x) for x in re.split(r'[\s,]+', args.strip())]
        m = np.eye(3)
        if name == 'translate':
            m[:2, 2] = v[0], v[1] if len(v) > 1 else 0
        elif name == 'scale':
            m[0, 0], m[1, 1] = v[0], v[-1]
        elif name == 'rotate':
            a = math.radians(v[0])
            m[:2, :2] = [[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]]
            if len(v) == 3:
                m[:2, 2] = np.array(v[1:]) - m[:2, :2] @ v[1:]
        elif name == 'matrix':
            m[:2] = np.array(v).reshape(3, 2).T
        whole = whole @ m
    return whole


def _loops(node, matrix):
    if node.get('display') == 'none' or node.tag.split('}')[-1] in ('defs', 'clipPath', 'mask'):
        return []
    matrix = matrix @ _matrix(node.get('transform'))
    kind = node.tag.split('}')[-1]
    f = lambda name, other=0.0: float(node.get(name, other))
    path = {
        'path': lambda: node.get('d'),
        'circle': lambda: f'M{f("cx") - f("r")} {f("cy")}a{f("r")} {f("r")} 0 1 0 {2 * f("r")} 0a{f("r")} {f("r")} 0 1 0 {-2 * f("r")} 0z',
        'ellipse': lambda: f'M{f("cx") - f("rx")} {f("cy")}a{f("rx")} {f("ry")} 0 1 0 {2 * f("rx")} 0a{f("rx")} {f("ry")} 0 1 0 {-2 * f("rx")} 0z',
        'rect': lambda: f'M{f("x")} {f("y")}h{f("width")}v{f("height")}h{-f("width")}z',
        'polygon': lambda: f'M{node.get("points")}z',
    }.get(kind, lambda: '')()
    loops = [line @ matrix[:2, :2].T + matrix[:2, 2] for line in trace(path)] if path else []
    for child in node:
        loops += _loops(child, matrix)
    return loops


def svg(path, size=1.0, high=None):
    """A figure from an .svg file or the `d` of a path, in the middle, `size` cells
    across or high. Only what is filled counts: `line()` draws strokes."""
    if str(path).lower().endswith('.svg'):
        loops = _loops(ET.parse(path).getroot(), np.eye(3))
    else:
        loops = trace(path)
    return Symbol([loop * (1, -1) for loop in loops]).fit(size, high)


def outline(points):
    """A figure from its corners."""
    return Symbol([points])


def circle(r, n=96):
    t = np.linspace(0, 2 * math.pi, n, endpoint=False)
    return Symbol([np.stack([np.cos(t), np.sin(t)], 1) * r])


def ring(r, width):
    """Its outer edge is at r."""
    return circle(r) + circle(r - width)


def rect(w, h, corner=0.0, n=10):
    corner = min(corner, w / 2, h / 2)
    if corner <= 0:
        return Symbol([[(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]])
    dots = []
    for q, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for k in range(n + 1):
            a = math.pi / 2 * (q + k / n)
            dots.append((sx * (w / 2 - corner) + corner * math.cos(a), sy * (h / 2 - corner) + corner * math.sin(a)))
    return Symbol([dots])


def star(points, r, inner=0.5):
    """`inner` is how far in the notches go; 1 makes it a polygon."""
    n = points * 2
    return Symbol([[(r * (1 if k % 2 == 0 else inner) * math.sin(math.pi * 2 * k / n), r * (1 if k % 2 == 0 else inner) * math.cos(math.pi * 2 * k / n)) for k in range(n)]])


def line(points, width, closed=False, round=True):
    """A stroke through the points. Its joints and ends are round."""
    points = [np.asarray(p, float) for p in points]
    if closed:
        points = points + [points[0]]
    loops = []
    for a, b in zip(points, points[1:]):
        d = (b - a) / max(np.linalg.norm(b - a), 1e-9) * width / 2
        side = np.array([-d[1], d[0]])
        if round:
            turn = [math.pi / 2 + math.pi * k / 12 for k in range(13)]
            loops.append([a + d * math.cos(t) + side * math.sin(t) for t in turn] + [b - d * math.cos(t) - side * math.sin(t) for t in turn])
        else:
            loops.append([a + side, a - side, b - side, b + side])
    return Strokes(loops)


class Strokes(Symbol):
    """Lines that cross without making holes: each is a piece of its own."""

    def __add__(self, other):
        return Strokes(self.loops + other.loops, self.bold)


# ---------- letters ----------

_fonts, _capitals = {}, {}


def font(name='serif'):
    """A font in blender/fonts by its name (serif, sans, cjk), or a path to any
    open font that Blender can read, .woff2 too. `cjk` has only the signs of xiangqi,
    shogi, mahjong, janggi, hanafuda and the numerals."""
    path = str(FONTS / f'{name}.woff2') if not Path(str(name)).suffix else str(name)
    if path not in _fonts:
        _fonts[path] = bpy.data.fonts.load(path)
    return _fonts[path]


def letter(text, size=0.6, face='serif', space=1.0, middle='ink'):
    """Letters or numerals, their capital height `size` cells. `middle='ink'` puts
    what is seen in the middle; 'line' keeps them on one line, for a row of tiles."""
    curve = bpy.data.curves.new('text', 'FONT')
    curve.body, curve.font, curve.space_character = str(text), font(face), space
    curve.resolution_u = 10
    thing = bpy.data.objects.new('text', curve)
    with stage(thing) as graph:
        loops = _splines(thing.evaluated_get(graph).to_curve(graph))
        far_east = any(ord(c) > 0x2E80 for c in str(text))
        if (face, far_east) not in _capitals:
            curve.body = '車' if far_east else 'H'
            bpy.context.view_layer.update()
            probe = _splines(thing.evaluated_get(graph).to_curve(graph))
            _capitals[face, far_east] = np.ptp(np.concatenate(probe)[:, 1]) if probe else 0.7
    bpy.data.objects.remove(thing)
    bpy.data.curves.remove(curve)
    one = Symbol(loops).scale(size / _capitals[face, far_east])
    l, b, r, t = one.box
    return one.move(-(l + r) / 2, -(b + t) / 2 if middle == 'ink' else -size / 2)


def _splines(curve, n=10):
    loops = []
    for spline in curve.splines:
        if spline.type == 'BEZIER':
            dots, points = [], spline.bezier_points
            for k in range(len(points)):
                a, b = points[k], points[(k + 1) % len(points)]
                p = [np.array(v[:2]) for v in (a.co, a.handle_right, b.handle_left, b.co)]
                straight = abs(np.cross(p[1] - p[0], p[3] - p[0])) + abs(np.cross(p[2] - p[0], p[3] - p[0])) < 1e-7
                for t in [0.0] if straight else np.linspace(0, 1, n, endpoint=False):
                    dots.append((1 - t) ** 3 * p[0] + 3 * (1 - t) ** 2 * t * p[1] + 3 * (1 - t) * t * t * p[2] + t**3 * p[3])
        else:
            dots = [np.array(p.co[:2]) for p in spline.points]
        loops.append(np.array(dots))
    return loops
