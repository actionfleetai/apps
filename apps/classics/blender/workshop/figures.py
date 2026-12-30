"""Turned figures: a profile, and what is carved or added to it."""
import math

import numpy as np
from mathutils import Matrix

from .shapes import cut, extrude, from_outline, join, lathe, less, melt, place, rounded_box, sculpt, solid, sphere
from .symbols import svg, trace


def figure(points, material, add=(), cut_out=(), seed=0, spin=None, sides=96):
    """A turned piece with other parts joined to it and hollows cut from it."""
    whole = lathe(points, material, seed, 'z', spin, sides)
    if cut_out:
        whole = cut(whole, *cut_out)
    return join(whole, *add) if add else whole


def _foot(r):
    """The foot that all chessmen share: a plinth, a bead, and the start of the sweep."""
    return [(r * 0.96, 0), (r, 0.025, 0.015), (r, 0.1, 0.035), (r * 0.84, 0.145, 0.02), (r * 0.84, 0.163, 0.006), (r * 0.885, 0.175, 0.012), (r * 0.885, 0.207, 0.014), (r * 0.78, 0.235, 0.02)]


def _collar(r, z, neck):
    """Three rings, the first the widest."""
    return [(neck, z - 0.03, 0.02), (r, z, 0.01), (r, z + 0.032, 0.013), (r * 0.77, z + 0.042, 0.004), (r * 0.77, z + 0.055, 0.004), (r * 0.86, z + 0.064, 0.008), (r * 0.86, z + 0.088, 0.01), (neck * 1.05, z + 0.105, 0.02)]


def _dome(r, z, high, n=20):
    return [(r * math.cos(a), z + high * math.sin(a)) for a in np.linspace(0, math.pi / 2, n)]


def _ball(r, z, start=-0.9, n=24):
    return [(r * math.cos(a), z + r * math.sin(a)) for a in np.linspace(start, math.pi / 2, n)]


def pawn(material, r=0.31, h=0.88, seed=0, spin=None):
    head = h * 0.2
    low = h - head * 1.72
    return lathe([*_foot(r), (r * 0.42, h * 0.45, 0.14), (r * 0.33, low - 0.05, 0.1), (r * 0.62, low - 0.02, 0.012), (r * 0.62, low + 0.014, 0.012), (r * 0.36, low + 0.03, 0.01), *_ball(head, h - head, -1.0)], material, seed, 'z', spin)


def rook(material, r=0.34, h=0.98, seed=0, spin=None):
    body = [*_foot(r), (r * 0.62, 0.36, 0.14), (r * 0.5, h - 0.36, 0.3), (r * 0.52, h - 0.3, 0.02), (r * 0.72, h - 0.27, 0.012), (r * 0.72, h - 0.235, 0.012), (r * 0.6, h - 0.215, 0.01), (r * 0.74, h - 0.15, 0.04), (r * 0.76, h, 0.018), (r * 0.52, h, 0.012), (r * 0.5, h - 0.1, 0.02), (0, h - 0.085)]
    slots = [place(rounded_box(0.075, 0.4, 0.2, 0.012), 0.2 * math.cos(a), 0.2 * math.sin(a), h - 0.075, turn=math.degrees(a) + 90) for a in np.arange(6) * math.pi / 3 + math.pi / 6]
    return figure(body, material, cut_out=slots, seed=seed, spin=spin)


def bishop(material, r=0.34, h=1.2, seed=0, spin=None):
    top = h - 0.05
    head = [(0.105, h - 0.42, 0.02), (0.16, h - 0.31, 0.12), (0.125, h - 0.17, 0.12), (0.036, top - 0.035, 0.03), *_ball(0.047, top, -0.7)]
    body = [*_foot(r), (r * 0.42, 0.42, 0.2), (r * 0.31, h - 0.58, 0.3), *_collar(r * 0.6, h - 0.535, r * 0.33), *head]
    slot = place(rounded_box(0.3, 0.5, 0.03, 0.008), -0.155, -0.0, h - 0.19, roll=52)
    return figure(body, material, cut_out=[slot], seed=seed, spin=spin)


def queen(material, r=0.365, h=1.36, seed=0, spin=None):
    top = h - 0.055
    cup = [(0.115, h - 0.44, 0.02), (0.135, h - 0.3, 0.2), (0.215, h - 0.15, 0.03), (0.2, h - 0.125, 0.012), (0.165, h - 0.14, 0.01), (0.14, h - 0.125, 0.02), (0.05, top - 0.045, 0.03), *_ball(0.055, top, -0.8)]
    body = [*_foot(r), (r * 0.44, 0.44, 0.2), (r * 0.32, h - 0.6, 0.3), *_collar(r * 0.62, h - 0.56, r * 0.34), *cup]
    bites = [place(sphere(0.05), 0.225 * math.cos(a), 0.225 * math.sin(a), h - 0.16) for a in np.arange(8) * 2 * math.pi / 8 + math.pi / 2]
    return figure(body, material, cut_out=bites, seed=seed, spin=spin)


CROSS = 'M-3 -10 C-2 -5 -2 -4 -2 -3 C-4 -3 -6 -3.4 -9 -4.2 L-9 4.2 C-6 3.4 -4 3 -2 3 C-2 5 -2.4 8 -3.4 11 L3.4 11 C2.4 8 2 5 2 3 C4 3 6 3.4 9 4.2 L9 -4.2 C6 -3.4 4 -3 2 -3 C2 -4 2 -5 3 -10 Z'


def king(material, r=0.375, h=1.52, seed=0, spin=None):
    top = h - 0.225
    cup = [(0.118, top - 0.36, 0.02), (0.14, top - 0.24, 0.2), (0.205, top - 0.085, 0.025), (0.19, top - 0.062, 0.012), *_dome(0.165, top - 0.062, 0.062, 12)[:-4], (0.05, top - 0.004, 0.02), (0.045, top + 0.012, 0.01), (0.03, top + 0.026, 0.01)]
    body = [*_foot(r), (r * 0.44, 0.46, 0.2), (r * 0.33, top - 0.52, 0.3), *_collar(r * 0.62, top - 0.475, r * 0.34), *cup]
    cross = extrude(svg(CROSS, 1, 0.225), 0.06, material, edge=0.014)
    return figure(body, material, [place(cross, 0, 0.03, top + 0.112, tilt=-90, vary=0)], seed=seed, spin=spin)


HORSE = (
    'M.215 .2 C.27 .42 .285 .68 .205 .87 C.165 .965 .09 1.03 0 1.05 L-.035 1.125 C-.075 1.1 -.1 1.06 -.112 1.015 '
    'C-.155 .975 -.18 .93 -.2 .87 C-.235 .79 -.3 .71 -.345 .645 C-.375 .6 -.37 .55 -.335 .53 C-.315 .515 -.29 .51 -.265 .515 '
    'C-.245 .52 -.235 .535 -.215 .555 C-.17 .59 -.1 .6 -.06 .585 C-.03 .57 -.03 .53 -.05 .49 C-.09 .42 -.17 .36 -.2 .29 C-.215 .26 -.215 .22 -.21 .2 Z'
)


def knight(material, r=0.345, h=1.12, seed=0, spin=None, step=0.0085):
    """The horse's head looks to the left."""
    edge = trace(HORSE, 10)[0]
    back = trace('M.215 .2 C.27 .42 .285 .68 .205 .87 C.165 .965 .09 1.03 0 1.05', 16)[0]
    bump = lambda x, z, a, b, wide: np.exp(-((x - a) ** 2 + (z - b) ** 2) / wide**2)

    def field(x, y, z):
        d = -from_outline(x[:, 0, :], z[:, 0, :], edge)
        X, Z = np.broadcast_to(x[:, 0, :], d.shape), np.broadcast_to(z[:, 0, :], d.shape)
        # Half as wide as it is thick here: broad in the chest, narrow at the nose.
        wide = np.interp(Z, [0.2, 0.42, 0.7, 0.95, 1.1], [0.2, 0.155, 0.128, 0.105, 0.07])
        wide = wide - 0.052 * np.clip((-X - 0.13) / 0.2, 0, 1)
        wide = wide + 0.03 * bump(X, Z, -0.095, 0.745, 0.095) + 0.014 * bump(X, Z, -0.32, 0.6, 0.04)
        # The mane: locks that sweep down from the crest.
        k = ((X[..., None] - back[:, 0]) ** 2 + (Z[..., None] - back[:, 1]) ** 2).argmin(-1)
        far = np.sqrt(((X[..., None] - back[:, 0]) ** 2 + (Z[..., None] - back[:, 1]) ** 2).min(-1))
        run = k / len(back)
        reach = 0.125 - 0.03 * run
        mane = 1 / (1 + np.exp((far - reach) / 0.006)) * (Z > 0.3)
        locks = np.abs(np.sin((run * 7.5 + far * 2.6) * math.pi))
        wide = wide + mane * (0.004 + 0.016 * locks - 0.012 * (1 - locks) ** 3) - 0.01 * np.exp(-(((far - reach - 0.012) / 0.012) ** 2)) * (Z > 0.3)
        # Under the brow, and between nose and cheek.
        wide = wide - 0.02 * bump(X, Z, -0.165, 0.86, 0.03) - 0.01 * bump(X, Z, -0.235, 0.7, 0.05)
        soft = 0.085
        a, b = np.clip((soft - d) / soft, 0, None)[:, None, :], np.abs(y) / wide[:, None, :]
        f = (np.sqrt(a**2 + b**2) - 1) * soft
        ball = lambda cx, cy, cz, r: np.sqrt((x - cx) ** 2 + (np.abs(y) - cy) ** 2 + (z - cz) ** 2) - r
        f = melt(f, ball(-0.162, 0.068, 0.862, 0.021), 0.006)
        f = less(f, ball(-0.335, 0.078, 0.59, 0.017), 0.008)
        # The mouth, and the gap between the ears.
        mx = np.clip(((x + 0.36) * 0.09 + (z - 0.548) * 0.03) / (0.09**2 + 0.03**2), 0, 1)
        f = less(f, np.sqrt((x + 0.36 - mx * 0.09) ** 2 + (z - 0.548 - mx * 0.03) ** 2 + (np.maximum(0.045 - np.abs(y), 0)) ** 2) - 0.008, 0.006)
        f = less(f, np.sqrt(y**2 + np.maximum(1.075 - z, 0) ** 2 * 1.0) - 0.022 - 0.35 * np.maximum(z - 1.06, 0), 0.012)
        return f

    head = sculpt(field, ((-0.42, -0.24, 0.18), (0.32, 0.24, 1.15)), step, material, seed, 'z', spin)
    neck = [*_foot(r), (r * 0.7, 0.262, 0.012), (r * 0.6, 0.27)]
    whole = join(lathe(neck, material, seed, 'z', spin), head)
    if h != 1.12:
        whole.data.transform(Matrix.Diagonal((1, 1, h / 1.12, 1)))
    return whole


CHESSMEN = {'pawn': pawn, 'rook': rook, 'knight': knight, 'bishop': bishop, 'queen': queen, 'king': king}


def chessman(kind, material, seed=0, **more):
    """'pawn', 'rook', 'knight', 'bishop', 'queen' or 'king', as turners make them."""
    return CHESSMEN[kind](material, seed=seed, **more)
