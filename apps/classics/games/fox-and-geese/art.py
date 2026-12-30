"""Draws the pictures of Fox and Geese: blender/run games/fox-and-geese/art.py"""
import math

import numpy as np

from cupboard import *

art = Art(__file__)

# ---------- the figures ----------


def egg(x, y, z, a, b, c, tilt=0.0):
    """A field for `sculpt`: an egg about (x, y, z), a × b × c half across, its x axis lifted by `tilt` degrees."""
    s, t = math.sin(math.radians(tilt)), math.cos(math.radians(tilt))

    def field(px, py, pz):
        dx, dz = px - x, pz - z
        u, w = dx * t + dz * s, dz * t - dx * s
        k = np.sqrt((u / a) ** 2 + ((py - y) / b) ** 2 + (w / c) ** 2)
        return (k - 1) * min(a, b, c) * (0.6 + 0.4 * np.clip(k, 0, 1))

    return field


def limb(p, q, r, s):
    """A field: a rod from p to q, r thick at p and s at q."""
    p, q = np.array(p, float), np.array(q, float)
    d = q - p

    def field(x, y, z):
        t = np.clip(((x - p[0]) * d[0] + (y - p[1]) * d[1] + (z - p[2]) * d[2]) / (d @ d), 0, 1)
        return np.sqrt((x - p[0] - t * d[0]) ** 2 + (y - p[1] - t * d[1]) ** 2 + (z - p[2] - t * d[2]) ** 2) - r - (s - r) * t

    return field


def soft(fields, much=0.05):
    def field(x, y, z):
        whole = fields[0](x, y, z)
        for one in fields[1:]:
            whole = melt(whole, one(x, y, z), much)
        return whole

    return field


def model(fields, material, much=0.05, box=((-0.5, -0.4, 0), (0.5, 0.4, 1.12)), step=0.0095):
    return sculpt(soft(fields, much), box, step, material)


def dots(where, r, material):
    return [place(sphere(r, material), x, y, z - r) for x, y, z in where]


def foot(material, r=0.31, h=0.075):
    return disc(r, h, material, edge=0.025)


def goose(s):
    body = model([egg(0.05, 0, 0.37, 0.275, 0.18, 0.16, 12), egg(0.3, 0, 0.485, 0.12, 0.075, 0.05, 36), limb((-0.13, 0, 0.42), (-0.2, 0, 0.88), 0.095, 0.054), egg(-0.225, 0, 0.945, 0.1, 0.076, 0.076)], s.white, 0.06)
    wings = [model([egg(0.09, side * 0.145, 0.41, 0.2, 0.055, 0.1, 16), egg(0.27, side * 0.125, 0.47, 0.09, 0.03, 0.036, 30)], s.wing, 0.05) for side in (-1, 1)]
    beak = model([egg(-0.335, 0, 0.93, 0.095, 0.042, 0.034, 10)], s.beak)
    legs = [place(lathe([(0.027, 0), (0.027, 0.24)], s.beak), 0.03, y, 0.05) for y in (-0.08, 0.08)]
    ribbon = model([lambda x, y, z: np.hypot(np.hypot(x + 0.158, y) - 0.076, (z - 0.62) - (x + 0.158) * 0.2) - 0.027], s.ribbon)
    eyes = dots([(-0.255, side * 0.068, 0.97) for side in (-1, 1)], 0.018, s.black)
    return place(join(foot(s.base), body, *wings, beak, *legs, ribbon, *eyes), turn=22, vary=0)


def fox(s):
    coat = model([egg(0.05, 0, 0.27, 0.225, 0.2, 0.21), limb((0.02, 0, 0.36), (-0.06, 0, 0.6), 0.145, 0.105), egg(-0.08, 0, 0.75, 0.165, 0.19, 0.145), limb((-0.16, 0, 0.72), (-0.35, 0, 0.685), 0.085, 0.036)], s.red, 0.06)
    ears = [model([limb((-0.03, side * 0.11, 0.83), (-0.015, side * 0.16, 0.965), 0.085, 0.02)], s.red) for side in (-1, 1)]
    tips = [model([limb((-0.018, side * 0.15, 0.935), (-0.012, side * 0.166, 0.995), 0.041, 0.014)], s.black) for side in (-1, 1)]
    inner = [model([limb((-0.085, side * 0.115, 0.845), (-0.055, side * 0.147, 0.925), 0.045, 0.012)], s.white) for side in (-1, 1)]
    bib = model([egg(-0.13, 0, 0.4, 0.09, 0.115, 0.19, -14)], s.white)
    # The white of the cheeks runs down to the nose.
    cheeks = [model([limb((-0.175, side * 0.12, 0.7), (-0.31, side * 0.026, 0.668), 0.056, 0.022)], s.white) for side in (-1, 1)]
    legs = [model([limb((-0.13, y, 0.32), (-0.19, y, 0.1), 0.055, 0.05), egg(-0.215, y, 0.095, 0.065, 0.048, 0.04)], s.black, 0.03) for y in (-0.075, 0.075)]
    tail = model([limb((0.22, -0.02, 0.15), (0.31, -0.1, 0.3), 0.075, 0.12), egg(0.315, -0.11, 0.38, 0.115, 0.115, 0.16)], s.red, 0.08)
    brush = model([egg(0.302, -0.11, 0.5, 0.085, 0.085, 0.13)], s.white)
    nose = dots([(-0.385, 0, 0.695)], 0.034, s.black)
    eyes = dots([(-0.222, side * 0.092, 0.785) for side in (-1, 1)], 0.023, s.black)
    return place(join(foot(s.base, 0.34), coat, *ears, *tips, *inner, bib, *cheeks, *legs, tail, brush, *nose, *eyes), turn=48, vary=0)


def person(s, coat, more):
    body = lathe([(0.17, 0.06), (0.2, 0.09, 0.02), (0.15, 0.4, 0.2), (0.145, 0.5, 0.06), (0.05, 0.58, 0.02), (0.05, 0.62)], coat)
    head = place(sphere(0.14, s.skin), z=0.56)
    arms = [model([limb((side * 0.135, 0, 0.48), (side * 0.2, -0.045, 0.3), 0.05, 0.045)], coat) for side in (-1, 1)]
    hands = [place(sphere(0.043, s.skin), side * 0.205, -0.05, 0.215) for side in (-1, 1)]
    eyes = dots([(x, -0.131, 0.71) for x in (-0.052, 0.052)], 0.019, s.black)
    nose = dots([(0, -0.143, 0.675)], 0.023, s.skin)
    cheeks = [model([egg(side * 0.086, -0.099, 0.658, 0.026, 0.02, 0.02)], s.blush) for side in (-1, 1)]
    # Hair at the back and the sides, down to the collar.
    hair = model([egg(0, 0.035, 0.715, 0.148, 0.125, 0.115)], s.hair)
    return place(join(foot(s.base), body, head, hair, *arms, *hands, *eyes, *nose, *cheeks, *more), turn=-18, vary=0)


def rebel(s):
    hat = join(lathe([(0.0, 0.02), (0.215, 0.0, 0.01), (0.22, 0.02, 0.008), (0.135, 0.045, 0.02), (0.115, 0.135, 0.05), (0, 0.15)], s.straw), lathe([(0.12, 0.04), (0.141, 0.045, 0.005), (0.137, 0.08, 0.005), (0.11, 0.085)], s.ribbon))
    scarf = lathe([(0.06, 0.51), (0.145, 0.525, 0.03), (0.13, 0.575, 0.03), (0.05, 0.59)], s.ribbon)
    belt = lathe([(0.12, 0.27), (0.18, 0.275, 0.005), (0.176, 0.31, 0.005), (0.1, 0.315)], s.straw)
    # Shaped as the body is, and a little wider.
    vest = lathe([(0.1, 0.3), (0.178, 0.3, 0.005), (0.163, 0.4, 0.2), (0.157, 0.5, 0.05), (0.06, 0.56)], s.vest)
    return person(s, s.smock, [place(hat, 0, 0.07, 0.785, tilt=34, scale=0.93), scarf, vest, belt])


def officer(s):
    hat = lathe([(0.12, 0.775), (0.135, 0.785, 0.008), (0.12, 0.9, 0.05), (0.145, 1.02, 0.012), (0.0, 1.03)], s.black)
    band = lathe([(0.11, 0.78), (0.144, 0.785, 0.005), (0.141, 0.82, 0.005), (0.11, 0.825)], s.gold)
    plume = model([egg(0, -0.125, 1.02, 0.036, 0.036, 0.1)], s.plume)
    badge = place(sphere(0.03, s.gold), 0, -0.122, 0.875)
    shoulders = [place(disc(0.062, 0.035, s.gold, edge=0.012), x, 0, 0.515, roll=math.copysign(22, x)) for x in (-0.14, 0.14)]
    belt = lathe([(0.12, 0.27), (0.18, 0.275, 0.005), (0.176, 0.315, 0.005), (0.1, 0.32)], s.white)
    buttons = dots([(0, -0.152, z) for z in (0.38, 0.45)], 0.018, s.gold)
    return person(s, s.coat, [place(join(hat, band, plume, badge), 0, 0.02, 0.03), *shoulders, belt, *buttons])


# ---------- the board ----------

POINTS = [at(col, row, 7, 7) for row in range(7) for col in range(7) if abs(col - 3) < 2 or abs(row - 3) < 2]
ROUND = 3.85


def sprig():
    """A twig with seven leaves, for each of the bare corners."""
    leaf = 'M0 0 C.1 .06 .13 .2 0 .36 C-.13 .2 -.1 .06 0 0 Z'
    whole = line([(0, -0.42), (0, 0.2)], 0.022)
    for x, y, turn in ((0, 0.12, 0), (0, -0.02, 48), (0, -0.02, -48), (0, -0.2, 58), (0, -0.2, -58)):
        whole += Strokes(svg(leaf, 1, 0.28).centre().move(0, 0.16).turn(turn).move(x, y).loops)
    return whole


def flake():
    """A snowflake."""
    whole = Strokes([])
    for k in range(6):
        arm = line([(0, 0), (0, 0.42)], 0.03) + line([(-0.1, 0.36), (0, 0.25), (0.1, 0.36)], 0.026) + line([(-0.07, 0.23), (0, 0.15), (0.07, 0.23)], 0.026)
        whole += Strokes(arm.turn(k * 60).loops)
    return whole


def lines():
    """All the lines of the field. On the page they are drawn by view.tsx, for they differ by the rules."""
    whole = Strokes([])
    for x, y in POINTS:
        for dx, dy in ((1, 0), (0, -1), (1, -1), (-1, -1)):
            if (x + dx, y + dy) in POINTS and not (dx and dy and round(x + y) % 2):
                # From rim to rim of the holes.
                k = 0.13 / math.hypot(dx, dy)
                whole += line([(x + dx * k, y + dy * k), (x + dx * (1 - k), y + dy * (1 - k))], 0.034 if dx and dy else 0.05)
    return whole


def board(s, lined=False):
    field = lathe([(3.6, -0.3), (3.6, 0), (0, 0)], s.field, sides=256, grain='x')
    field = inlay(holes(field, POINTS, 0.1, 0.09, lip=0.025, inside=s.hole), Strokes([loop for x in (-1, 1) for y in (-1, 1) for loop in s.motif().turn(-45 * x * y if y > 0 else 180 + 45 * x).move(x * 2.12, y * 2.12).loops]), s.leaf, z=0)
    if lined:
        field = inlay(field, lines(), ink('#e6dcbb'), z=0)
    rim = lathe([(3.56, -0.3), (3.56, 0.02), (3.6, 0.1, 0.05), (ROUND, 0.1, 0.09), (ROUND, -0.3)], s.rim, sides=256, grain='x')
    return join(field, rim)


SKINS = dict(
    meadow=dict(
        name='Meadow', show=['goose', 'fox'],
        colors={'table': '#3a2a20', 'ink': '#f6ecd9', 'line': '#eee3c4', 'fort': '#e9c46a', 'mark': '#ffd76a', 'last': '#f2c14e', 'good': '#a9dc8e', 'bad': '#ff9b85'},
        white=painted('#f6f0e2'), wing=painted('#e2d9c6'), beak=painted('#e98a2b'), ribbon=painted('#3f78a8'), black=painted('#2a2320'), red=painted('#c9571f'), base=walnut(),
        skin=painted('#eec39a'), blush=painted('#e39a78'), hair=painted('#6e4529'), smock=painted('#f1e7cf'), vest=painted('#b5543a'), straw=painted('#d9a441'), coat=painted('#2f4f86'), gold=painted('#e0ab3a'), plume=painted('#c5402c'),
        field=painted('#64855a'), hole=ink('#2c3a26'), rim=oak(), leaf=ink('#7e9d6c'), motif=sprig, cloth=walnut(0.15)),
    porcelain=dict(
        name='Winter Porcelain', show=['goose', 'fox'],
        colors={'table': '#d6e0e7', 'ink': '#1d2b45', 'line': '#d9e6f5', 'fort': '#f0c674', 'mark': '#f0a024', 'last': '#8fd0f5', 'good': '#1f6b4a', 'bad': '#a8321f'},
        white=glaze('#f8f8f5'), wing=glaze('#a9c3e2'), beak=glaze('#e39a3c'), ribbon=glaze('#2b56a5'), black=glaze('#1c2742'), red=glaze('#cf4a26'), base=glaze('#f1f2f0'),
        skin=glaze('#f6d9c2'), blush=glaze('#eda78c'), hair=glaze('#8a5436'), smock=glaze('#f6f8fa'), vest=glaze('#6f9bd0'), straw=glaze('#8db0d8'), coat=glaze('#c23a22'), gold=gold(0), plume=glaze('#f8f8f5'),
        field=glaze('#24488c'), hole=ink('#0e1e42'), rim=glaze('#f4f5f3'), leaf=ink('#4a70b4'), motif=flake, cloth=stained('#d6e0e7')),
)

for s in art.skins(**SKINS):
    for name, make, about in (('goose', goose, 'A goose, one of the flock'), ('fox', fox, 'The fox'), ('rebel', rebel, 'A rebel, in place of a goose where there is a fort'), ('officer', officer, 'An officer, in place of the fox where there is a fort')):
        s.sprite(name, lambda make=make: make(s), f'{about}: stands on its point, the middle of its foot 0.33 of a cell above the lower edge', size=(1, 1.3), camera='stand')
    s.picture('board', lambda: board(s), 'The round board, 7.7 cells across: 33 holes a cell apart. The lines are drawn on it by the page, in the colour "line"', size=(7.7, 7.7), px=1200)
    s.picture('table', lambda: plank(12, 12, s.cloth, strips=8), 'Behind everything', size=(12, 12), px=900, quality=62)


class Meadow:
    """The stuff of the first skin, for the cover."""

    def __getattr__(self, name):
        return SKINS['meadow'][name]


HERO = (0, 0)
FLOCK = [(-1, 1), (1, 1), (2, 0), (1, 0), (-2, 1), (-1, 2), (1, 2), (0, 2), (3, 1), (-2, -1), (2, -1)]


def scene():
    s = Meadow()
    white, red = goose(s), fox(s)
    # Every goose looks at the fox.
    flock = [place(white, x, y, turn=math.degrees(math.atan2(HERO[1] - y, HERO[0] - x)) - 180 + 9 * math.sin(5 * x + 3 * y)) for x, y in FLOCK]
    return [board(s, True), place(red, *HERO, turn=40), *flock]


art.cover(scene, look=(0.1, 0.45, 0.35), distance=9.6, height=33, turn=-16, fstop=6, focus=(0, -0.2, 0.5), light=40)
art.icon(scene, look=(0.05, 0, 0.47), distance=3.6, height=24, turn=-8, fstop=5, light=40)
