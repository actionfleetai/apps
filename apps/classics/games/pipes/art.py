"""Draws the pictures of Pipes: blender/run games/pipes/art.py"""
from cupboard import *
from workshop.nodes import Graph
from workshop.scene import bpy

art = Art(__file__)

# The arms of a piece are bits, as in logic.ts.
WAYS = {1: ('up', (0, 1)), 2: ('right', (1, 0)), 4: ('down', (0, -1)), 8: ('left', (-1, 0))}
PIECES = range(1, 16)
name_of = lambda arms: '-'.join(word for bit, (word, _) in WAYS.items() if arms & bit)
ways_of = lambda arms: [np.array(way, float) for bit, (_, way) in WAYS.items() if arms & bit]
is_end = lambda arms: arms in WAYS


def runs(arms, reach, bend=0.25):
    """The middle lines of a piece, from its middle to `reach`. A corner is one round bend."""
    ways = ways_of(arms)
    if len(ways) == 2 and abs(ways[0] @ ways[1]) < 0.1:
        a, b = ways
        return [[a * reach, *[(a + b) * bend - (a * math.sin(t) + b * math.cos(t)) * bend for t in np.linspace(0, math.pi / 2, 14)], b * reach]]
    # Two arms across from each other are one line, or the glass would swell where they meet.
    across = {tuple(way) for way in ways if any((way == -other).all() for other in ways)}
    alone = [[np.zeros(2), way * reach] for way in ways if tuple(way) not in across]
    return [[way * reach, -way * reach] for way in (np.array((0.0, 1.0)), np.array((1.0, 0.0))) if tuple(way) in across] + alone


# ---------- copper and glass ----------


def thin_glass():
    """An empty tube: what is behind it shows through, and its rim and its lights are its own.
    The cupboard's glass is solid, and dark where little light is behind it."""
    mat = bpy.data.materials.new('thin glass')
    mat.use_nodes = True
    g = Graph(mat.node_tree)
    rim = g.node('ShaderNodeLayerWeight', {'Blend': 0.32}, out='Facing')
    clear = g.node('ShaderNodeBsdfTransparent', {'Color': (0.9, 0.96, 0.96)}, out='BSDF')
    milk = g.node('ShaderNodeBsdfDiffuse', {'Color': (0.62, 0.72, 0.73)}, out='BSDF')
    shine = g.node('ShaderNodeBsdfGlossy', {'Color': (1.0, 1.0, 1.0), 'Roughness': 0.06}, out='BSDF')
    body = g.node('ShaderNodeMixShader', {0: rim * 0.62 + 0.14, 1: clear, 2: milk})
    g.node('ShaderNodeOutputMaterial', {'Surface': g.node('ShaderNodeMixShader', {0: rim * 0.3 + 0.07, 1: body, 2: shine})})
    return mat


EMPTY = thin_glass()

HIGH = 0.2


def tube(arms, r, reach, material, bulb):
    """Round pipes that melt into each other, and a bulb on an end."""
    lines = runs(arms, reach)

    def field(x, y, z):
        whole = None
        for dots in lines:
            near = 9.0
            for p, q in zip(dots, dots[1:]):
                d = q - p
                t = np.clip(((x - p[0]) * d[0] + (y - p[1]) * d[1]) / (d @ d), 0, 1)
                near = np.minimum(near, (x - p[0] - t * d[0]) ** 2 + (y - p[1] - t * d[1]) ** 2)
            one = np.sqrt(near + (z - HIGH) ** 2) - r
            whole = one if whole is None else melt(whole, one, 0.03)
        return melt(whole, np.sqrt(x * x + y * y + (z - HIGH) ** 2) - bulb, 0.05) if is_end(arms) else whole

    side, tall = max(reach + r, bulb) + 0.03, max(r, bulb) + 0.03
    return sculpt(field, ((-side, -side, HIGH - tall), (side, side, HIGH + tall)), 0.0075, material, smooth=80)


def sleeves(arms, metal, solder, start=0.29):
    """The copper at each arm: a socket, its ring of solder, and half a coupling at the edge of the cell."""
    socket = lathe([(0.15, 0, 0.01), (0.15, 0.155), (0.182, 0.165, 0.008), (0.182, 0.5 - start)], metal, sides=64)
    bead = lathe([(0.14, -0.02), (0.166, -0.012, 0.01), (0.166, 0.014, 0.01), (0.15, 0.022)], solder, sides=64)
    lean = {1: dict(tilt=90), 4: dict(tilt=-90), 2: dict(roll=90), 8: dict(roll=-90)}
    return [place(one, *(np.array(WAYS[bit][1]) * start), HIGH, **lean[bit]) for bit in WAYS if arms & bit for one in (socket, bead)]


def bubbles(arms, seed):
    """Air in the water, just under the glass."""
    luck, air = chance('air', arms, seed), glaze('#d9f3ff')
    dots = np.array([dot for one in runs(arms, 0.24) for dot in one])
    out = []
    for k in range(5):
        near = np.zeros(2) if is_end(arms) else dots[luck.integers(len(dots))] * luck.uniform(0.4, 1)
        x, y = near + luck.uniform(-1, 1, 2) * (0.13 if is_end(arms) else 0.05)
        r = luck.uniform(0.011, 0.022)
        out.append(place(sphere(r, air), x, y, HIGH + (0.2 if is_end(arms) else 0.115) - r))
    return out


WATER = '#2fb0ec'


def pipe(arms, wet, metal, solder):
    # Water fills the glass, so what is seen of a full pipe is the water.
    inside = [tube(arms, 0.13, 0.33, glaze(WATER), 0.255), *bubbles(arms, 1)] if wet else [tube(arms, 0.13, 0.33, EMPTY, 0.255)]
    return [*inside, *sleeves(arms, metal, solder)]


def wheel(rim, hub):
    """A valve wheel."""
    ring_ = sculpt(lambda x, y, z: np.sqrt((np.sqrt(x * x + y * y) - 0.255) ** 2 + (z - 0.5) ** 2) - 0.045, ((-0.33, -0.33, 0.43), (0.33, 0.33, 0.57)), 0.01, rim, smooth=80)
    spokes = [place(rounded_box(0.5, 0.06, 0.045, 0.02, rim), 0, 0, 0.475, turn=turn) for turn in (20, 80, 140)]
    return [ring_, *spokes, place(lathe([(0.085, 0), (0.085, 0.1, 0.02), (0.05, 0.11, 0.01), (0.05, 0.14, 0.015), (0, 0.14)], hub), z=0.45)]


# ---------- a garden ----------


def bed(arms, wide=0.3, reach=0.52):
    """The channel through a stone, seen from above; a round pool at an end."""
    whole = Strokes([])
    for dots in runs(arms, reach):
        whole += line(dots, wide)
    return whole + line([(0, 0), (0.001, 0)], 0.62) if is_end(arms) else whole


def paving(arms, wet, stone_, soil, water):
    slab_ = engrave(tile(0.955, 0.955, 0.17, stone_, 0.1, 0.03, seed=arms), bed(arms), 0.1, soil)
    if not wet:
        luck = chance('dry', arms)
        dots = [dot for one in runs(arms, 0.42) for dot in one]
        where = [luck.uniform(-0.2, 0.2, 2) if is_end(arms) else dots[luck.integers(len(dots))] * luck.uniform(0.3, 1) + luck.uniform(-0.07, 0.07, 2) for _ in range(5)]
        return [slab_, *(place(pebble_shape(0.07, 0.055, 0.04, pebble('#c9c0ae'), seed=k), x, y, 0.07, turn=k * 50) for k, (x, y) in enumerate(where))]
    out = [slab_, extrude(bed(arms, 0.295, 0.5), 0.045, water, edge=0.005, z=0.075, seed=arms), *ripples(arms)]
    if is_end(arms):
        out += lily(-0.05 * ways_of(arms)[0] + (0.02, -0.02), 0.122, 40 * arms)
    return out


def ripples(arms):
    """Pale lines on the water, along the way it runs."""
    luck, out = chance('ripples', arms), []
    for dots in runs(arms, 0.44):
        dots = np.array(dots)
        if len(dots) == 2:
            dots = dots[0] + np.linspace(0, 1, 16)[:, None] * (dots[1] - dots[0])
        ahead = np.gradient(dots, axis=0)
        aside = np.stack([-ahead[:, 1], ahead[:, 0]], 1) / np.linalg.norm(ahead, axis=1)[:, None]
        for off in (-0.08, 0.0, 0.085):
            first = luck.integers(1, 9)
            part = slice(first, first + luck.integers(4, 7))
            out.append(extrude(line(dots[part] + aside[part] * (off + luck.uniform(-0.015, 0.015)), luck.uniform(0.009, 0.015)), 0.002, glaze('#a9dcec'), 0, z=0.12))
    return out


def lily(at_, z, turn):
    pad = Symbol([[(0, 0), *[(0.2 * math.cos(t), 0.2 * math.sin(t)) for t in np.linspace(0.25, 2 * math.pi - 0.25, 40)]]])
    petal = sculpt(lambda x, y, z_: np.sqrt((x / 1.9) ** 2 + y * y + (z_ * 2) ** 2) - 0.034, ((-0.08, -0.05, -0.03), (0.08, 0.05, 0.03)), 0.005, plastic('#f2a6bd'), smooth=80)
    out = [place(extrude(pad, 0.014, plastic('#4f8a45'), 0.005), *at_, z, turn=turn)]
    for ring_, (n, far, tilt) in enumerate(((7, 0.082, 18), (5, 0.045, 40))):
        for k in range(n):
            a = 360 * k / n + 25 * ring_ + turn
            out.append(place(petal, at_[0] + far * math.cos(math.radians(a)), at_[1] + far * math.sin(math.radians(a)), z + 0.045 + 0.03 * ring_, turn=a, roll=-tilt))
    return [*out, place(sphere(0.032, plastic('#f4c84c')), *at_, z + 0.05)]


def fountain(stone_, water):
    """A scalloped basin, and jets that fall outward from its middle: small, it must not look like a button."""
    def rim(x, y, z):
        far, a = np.sqrt(x * x + y * y), np.arctan2(y, x)
        return (np.sqrt((far - 0.285 - 0.02 * np.cos(8 * a)) ** 2 + ((z - 0.26) * 0.8) ** 2) - 0.055) * 0.8

    def jets(x, y, z):
        far, a = np.sqrt(x * x + y * y), np.arctan2(y, x)
        fold = (a % (math.pi / 4)) - math.pi / 8
        along = np.clip(far, 0.03, 0.2)
        high = 0.5 - 7 * (along - 0.07) ** 2
        return (np.sqrt((far - along) ** 2 + (far * fold) ** 2 + (z - high) ** 2) - (0.009 + 0.034 * along)) * 0.6

    basin = sculpt(rim, ((-0.38, -0.38, 0.17), (0.38, 0.38, 0.35)), 0.008, stone_, smooth=80)
    spray = sculpt(jets, ((-0.25, -0.25, 0.32), (0.25, 0.25, 0.55)), 0.006, glaze('#eefaff'), smooth=80)
    foam = [place(sphere(r, glaze('#eefaff')), 0.215 * math.cos(a), 0.215 * math.sin(a), 0.3) for k in range(8) for a, r in ((math.pi * (k + 0.5) / 4, 0.026), (math.pi * (k + 0.78) / 4, 0.014))]
    return [basin, place(disc(0.275, 0.03, water, 0.004), z=0.25), spray, *foam, place(sphere(0.045, brass(0.2)), 0, 0, 0.5)]


# ---------- both ----------


def padlock(body, bow):
    arch = [(0.052 * math.cos(t), 0.05 + 0.052 * math.sin(t)) for t in np.linspace(0, math.pi, 14)]
    hole = line([(0, 0.012), (0, 0.013)], 0.042) + line([(0, 0.01), (0, -0.03)], 0.02)
    return [
        extrude(line([(0.052, -0.02), *arch, (-0.052, -0.02)], 0.032), 0.032, bow, 0.013, z=0.012),
        place(engrave(tile(0.2, 0.155, 0.07, body, 0.03, 0.018), hole, 0.03, ink('#17120e')), 0, -0.05),
    ]


def bolts(metal, out):
    head = engrave(lathe([(0.066, 0), (0.066, 0.02, 0.012), (0.04, 0.04, 0.02), (0, 0.044)], metal, sides=48), line([(-0.045, 0), (0.045, 0)], 0.018), 0.02, ink('#1a1512'))
    return [place(head, x * out, y * out, 0, turn=turn) for (x, y), turn in zip(((1, 1), (-1, 1), (-1, -1), (1, -1)), (20, -40, 75, 10))]


for s in art.skins(
    copper=dict(
        name='Copper', show=['wet-up-right', 'source', 'dry-right-left', 'wet-down'],
        colors={'table': '#2a221d', 'ink': '#f3e9dc', 'mark': '#ffd76a', 'last': '#e9b44c', 'good': '#8fd18a', 'bad': '#ef8a7a', 'water': '#4cc0f2'},
        metal=copper(0.25), solder=steel(0.1), lock=brass(0.2), bow=steel(0.1), bolt=brass(0.3), corner=0.405,
        ground=lambda: [plank(1, 1, plastic('#1d2f35'), 0.1, 0, 0), tile(0.965, 0.965, 0.05, glaze('#2d4a52'), 0.03, 0.02)], rail=walnut(0.4), top=stained('#3b2a21', 0.1)),
    garden=dict(
        name='Garden', show=['wet-up', 'source', 'dry-right-left', 'wet-right-down'],
        colors={'table': '#e3d8bf', 'ink': '#33301f', 'mark': '#c2410c', 'last': '#b7791f', 'good': '#2f7a35', 'bad': '#b3261e', 'water': '#1f86ad'},
        lock=brass(0.1), bow=steel(0.3), bolt=steel(0.5), corner=0.385,
        stone=clay('#c5bfae'), soil=terracotta('#8f6b49'), water=glaze('#3399c4'),
        ground=lambda: plank(1, 1, felt('#5f8142'), 0.1, 0, 0), rail=driftwood(), top=clay('#e3d8bf')),
):
    for arms in PIECES:
        for wet in (False, True):
            part, about = f'{"wet" if wet else "dry"}-{name_of(arms)}', f'A piece with arms {name_of(arms).replace("-", ", ")}, {"full of water" if wet else "empty"}. The arms end in the middle of each edge'
            if s.id == 'garden':
                s.picture(part, lambda: paving(arms, wet, s.stone, s.soil, s.water), about, size=(1, 1), px=192, samples=40)
            else:
                s.sprite(part, lambda: pipe(arms, wet, s.metal, s.solder), about)
    s.sprite('source', lambda: fountain(terracotta('#c4562f'), s.water) if s.id == 'garden' else wheel(enamel('#c8392c'), brass(0.2)), 'Where the water comes from: lies on the piece in the middle, which turns under it', shadow=0.9)
    s.sprite('lock', lambda: padlock(s.lock, s.bow), 'On a piece the player has locked, in its corner', size=0.36, px=(96, 96))
    s.sprite('fixed', lambda: bolts(s.bolt, s.corner), 'On a piece that is bolted down: a bolt in each corner')
    s.picture('tile', s.ground, 'The ground under each piece, edge to edge with the next', size=(1, 1), px=192, samples=48)
    s.picture('frame', lambda: frame(3, 3, 0.3, s.rail, high=0.12), 'The frame round the board: its rail is a twelfth of the picture wide, and the page stretches the sides', size=(3.6, 3.6), px=576, shadow=0)
    s.picture('table', lambda: plank(12, 12, s.top, 0.3, 0, 0, strips=6 if s.id == 'copper' else 1), 'Behind everything', size=(11.8, 11.8), px=900)


# The middle of a game: the arms of each piece, less than 0 where no water is.
GAME = [
    [4, 2, 12, -4, -2, -12, -4],
    [3, 12, 5, -7, -10, -13, -5],
    [6, 11, 11, 14, -6, -11, -13],
    [1, 6, 10, 13, -2, -2, -13],
    [-4, 3, -1, 7, 14, 8, -1],
    [-12, -5, 12, 5, -14, -10, -12],
    [2, 10, 11, 9, -3, -8, -8],
]


def beside(thing, x, y):
    """A copy moved along, turned as it was."""
    copy = thing.copy()
    copy.location.x += x
    copy.location.y += y
    return copy


def wall():
    metal, solder = copper(0.25), steel(0.1)
    square = [plank(1, 1, plastic('#1d2f35'), 0.1, 0, 0), tile(0.965, 0.965, 0.05, slate('#2f4d56'), 0.03, 0.02)]
    out = [frame(7, 7, 0.4, walnut(0.4), high=0.14)]
    for row, line_ in enumerate(GAME):
        for col, arms in enumerate(line_):
            x, y = at(col, row, 7, 7)
            out += [place(one, x, y) for one in square] + [beside(one, x, y) for one in pipe(abs(arms), arms > 0, metal, solder)]
    return [*out, *wheel(enamel('#c8392c'), brass(0.2))]


art.cover(wall, table=walnut(0.1), look=(-0.1, 0.25, 0.1), distance=11.5, height=50, turn=-20, fstop=6)
art.icon(wall, table=walnut(0.1), look=(0, 0.05, 0.2), distance=5.4, height=62, turn=-16, fstop=9)
