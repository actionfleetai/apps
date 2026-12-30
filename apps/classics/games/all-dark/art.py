"""Draws the pictures of All Dark: blender/run games/all-dark/art.py [brass/* cover …] [--draft]

Glass lamps in brass sockets on dark walnut, and the windows of a brick house at
night. Every lamp is drawn once in each state, from the same place to the pixel:
the page lays the states over one another and fades between them. The two lights
differ in shape too, for those who do not see the colours apart."""
import bpy
from cupboard import *
from workshop.nodes import Graph, linear

art = Art(__file__)
AMBER = ('#fff4c9', '#ffc244', '#d2620c')
BLUE = ('#e6fbff', '#58b8f5', '#1c5cc4')


def shining(name, wire):
    """A material that gives light of its own: `wire(g, where)` says what."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    g = Graph(mat.node_tree)
    g.node('ShaderNodeOutputMaterial', {'Surface': wire(g, g.node('ShaderNodeTexCoord', out='Object'))})
    return mat


def light(g, colour, strength):
    return g.node('ShaderNodeEmission', {'Color': colour, 'Strength': strength}, out='Emission')


def even(colour, strength):
    return shining('even', lambda g, _: light(g, colour, strength))


def round_glow(colours, r, strength=1.0):
    """Brightest in the middle, deeper in colour towards the edge."""

    def wire(g, where):
        x, y, _ = g.split(where)
        far = g.length(g.join(x, y, 0.0)) * (1 / r)
        return light(g, g.ramp(far, [(0.0, colours[0]), (0.42, colours[1]), (1.0, colours[2])]), g.smooth(far, 0.1, 1.05, 1.5 * strength, 0.62 * strength))

    return shining('round', wire)


# ---------- glass and brass ----------

def wound(thick, material, turns=4, wide=0.13, r=0.045, high=0.082):
    """A wire wound between two posts: round, since the cover looks at it from the side."""
    steps, sides = turns * 24, 8
    t = np.linspace(-1, 1, steps + 1)
    around = t * turns * math.pi
    path = np.stack([wide * t, r * np.sin(around), high + r * np.cos(around)], 1)
    ahead = np.gradient(path, axis=0)
    ahead /= np.linalg.norm(ahead, axis=1, keepdims=True)
    out = np.cross(ahead, np.stack([0 * t, np.sin(around), np.cos(around)], 1))
    out /= np.linalg.norm(out, axis=1, keepdims=True)
    up = np.cross(out, ahead)
    points = [tuple(path[k] + thick * (math.cos(a) * out[k] + math.sin(a) * up[k])) for k in range(steps + 1) for a in np.arange(sides) * math.tau / sides]
    faces = [(k * sides + a, k * sides + (a + 1) % sides, (k + 1) * sides + (a + 1) % sides, (k + 1) * sides + a) for k in range(steps) for a in range(sides)]
    return solid(points, faces, material)


STAR = star(4, 0.21, 0.05)
WOOD = stained('#4b2f20')
BRASS = brass(0.5)


def lamp(state, blown=False):
    """`blown`: a thin bulb, for looking at from the side, where solid glass would
    bend the wire out of all shape. From above, solid glass spreads the light better."""
    socket = lathe([(0.445, 0), (0.445, 0.035, 0.012), (0.4, 0.06, 0.015), (0.4, 0.11, 0.02), (0.345, 0.125, 0.015), (0.325, 0.08, 0.01), (0.325, 0.03), (0, 0.03)], BRASS, seed=3)
    notches = [place(rounded_box(0.035, 0.07, 0.05, 0.012, BRASS), 0.422 * math.cos(a), 0.422 * math.sin(a), 0.02, turn=math.degrees(a) + 90) for a in np.arange(12) * math.pi / 6]
    posts = [place(disc(0.022, 0.14, BRASS, edge=0.006), x, 0, 0.03) for x in (-0.14, 0.14)]
    if state == 'dark':
        # Little daylight finds its way in under the glass, so the bed has a trace of its own.
        bed, wire, clear = round_glow(('#5d5148', '#40372f', '#1b1613'), 0.33, 0.45), [wound(0.0085, even('#d79a63', 0.6)), *posts], '#c9c2b6'
    elif state == 'amber':
        bed, wire, clear = round_glow(AMBER, 0.31, 1.9 if blown else 1.3), [wound(0.011, even('#fff3cf', 4.0)), *posts], '#ffe6b4'
    else:
        bed, wire, clear = round_glow(BLUE, 0.33), [extrude(STAR, 0.02, even(BLUE[0], 5.0), edge=0.006, z=0.05)], blend(BLUE[0], '#ffffff', 0.4)
    cup = lathe([(0.322, 0.031), (0.322, 0.05), (0, 0.035)], bed)
    outside = [(0.32, 0.055), (0.32, 0.1, 0.03), (0.29, 0.2, 0.09), (0.2, 0.28, 0.1), (0, 0.31)]
    inside = [(0, 0.298), (0.194, 0.268, 0.1), (0.279, 0.193, 0.09), (0.308, 0.098, 0.03), (0.308, 0.055)]
    dome = lathe(outside + (inside if blown else []), glass(clear))
    return [socket, *notches, cup, *wire, dome]


def panel(size=10.0, rim=0.5):
    """One board for every size: its lamps stand on it wherever they like."""
    inner = size - 2 * rim
    wood = plank(inner, inner, WOOD, 0.3, edge=0.03, corner=0.1, strips=5, seed=11)
    corner = size / 2 - rim * 0.55
    screws = [place(disc(rim * 0.22, rim * 0.1, BRASS, edge=0.02), x, y, 0.04) for x in (-corner, corner) for y in (-corner, corner)]
    return [wood, frame(inner, inner, rim, ebony(0.5)), *screws]


# ---------- a house at night ----------

# Not bluer than this: under a warm light it would turn green.
STONE = clay('#68636b')
PAINT = painted('#878fa3')


def bricks():
    """Old bricks by moonlight, laid in courses, no two of one colour."""

    def wire(g, where):
        cloud = g.noise(where, 9, 3)
        wall = g.nodes.new('ShaderNodeTexBrick')
        g.tree.links.new(where.s, wall.inputs['Vector'])
        for name, value in {'Scale': 1.0, 'Mortar Size': 0.018, 'Mortar Smooth': 0.3, 'Bias': 0.0, 'Brick Width': 0.56, 'Row Height': 0.19}.items():
            wall.inputs[name].default_value = value
        for name, value in {'Color1': '#4d3037', 'Color2': '#613b3d', 'Mortar': '#33303b'}.items():
            wall.inputs[name].default_value = (*linear(value), 1)
        colour, mortar = (type(where)(g, wall.outputs[n]) for n in ('Color', 'Fac'))
        return g.surface(colour * (cloud * 0.7 + 0.62), 0.85, normal=g.bump(cloud * 0.25 - mortar, 0.03), shine=0.2)

    return shining('bricks', wire)


def facade(size=10.0, rim=0.5):
    inner = size - 2 * rim
    return [place(rounded_box(inner + 0.1, inner + 0.1, 0.3, 0.02, bricks()), 0, 0, -0.33), frame(inner, inner, rim, STONE)]


def pleats(width, colours, strength, folds):
    """A curtain with a light behind it: bright on each fold, deep between."""

    def wire(g, where):
        x, y, _ = g.split(where)
        fold = g.math('SINE', x * (folds * math.tau / width)) * 0.5 + 0.5
        high = g.smooth(y, -0.36, 0.3)
        return light(g, g.ramp(fold, [(0.0, colours[2]), (0.6, colours[1]), (1.0, colours[0])]), (high * 0.55 + 0.5) * strength)

    return shining('pleats', wire)


def sky_in_glass():
    """A dark pane, and the sky in it as a slanting gleam."""

    def wire(g, where):
        x, y, _ = g.split(where)
        slant = x * 0.7 + y
        gleam = g.smooth(slant, 0.02, 0.08) * (1 - g.smooth(slant, 0.2, 0.26))
        return light(g, g.mix('#0f1424', '#2c3856', gleam * 0.8), 1.0)

    return shining('sky', wire)


def window(state):
    w, h = 0.56, 0.74
    hole = place(rounded_box(w + 0.02, h + 0.02, 0.02, 0.004, slate('#1b1e2b')), 0, 0, 0)
    sides = [place(rounded_box(0.05, h + 0.1, 0.12, 0.012, PAINT), x, 0, 0) for x in (-w / 2 - 0.02, w / 2 + 0.02)]
    ends = [place(rounded_box(w + 0.1, 0.06, 0.125, 0.012, PAINT), 0, y, 0) for y in (-h / 2 - 0.02, h / 2 + 0.02)]
    bars = [place(rounded_box(0.026, h, 0.05, 0.008, PAINT), 0, 0, 0.045), place(rounded_box(w, 0.04, 0.07, 0.01, PAINT), 0, 0.02, 0.045)]
    sill = place(rounded_box(w + 0.2, 0.085, 0.17, 0.02, STONE), 0, -h / 2 - 0.075, 0)
    lintel = slab([(-w / 2 - 0.05, 0), (w / 2 + 0.05, 0), (w / 2 + 0.09, 0.09), (-w / 2 - 0.09, 0.09)], 0.07, STONE, edge=0.015)
    if state == 'dark':
        # Curtains hang there still, behind glass that has only the sky in it.
        room = [place(sheet(w, h, sky_in_glass(), 0, h=0.01), 0, 0, 0.022), *(place(sheet(0.12, h, pleats(0.12, ('#3a4462', '#29314b', '#1a2036'), 0.9, 2.5), 0, h=0.01), x, 0, 0.032) for x in (-0.21, 0.21))]
    elif state == 'amber':
        room = [place(sheet(w, h, round_glow(AMBER, 0.42, 1.1), 0, h=0.01), 0, 0, 0.022), *(place(sheet(0.12, h, pleats(0.12, ('#ffcf78', '#ef9334', '#b85a18'), 0.9, 2.5), 0, h=0.01), x, 0, 0.032) for x in (-0.21, 0.21))]
    else:
        room = [place(sheet(w, h, pleats(w, BLUE, 1.05, 5), 0, h=0.01), 0, 0, 0.022)]
    return [hole, *room, *sides, *ends, *bars, sill, place(lintel, 0, h / 2 + 0.035, 0)]


def night(px=1200):
    """The sky over roofs far off, as numbers: stars, a haze above the town."""
    luck = np.random.default_rng(4)
    y = np.linspace(0, 1, px)[:, None, None]
    top, low = (np.array([int(c[n : n + 2], 16) for n in (1, 3, 5)]) / 255 for c in ('#0c1226', '#263056'))
    sky = np.repeat(top + (low - top) * y**1.6, px, 1)
    spots = np.zeros((px, px))
    across, down = np.meshgrid(np.arange(-4, 5), np.arange(-4, 5))
    for _ in range(420):
        row, col = int(px * 0.86 * luck.random() ** 1.3), int(luck.integers(5, px - 5))
        if 5 < row < px - 5:
            spots[row - 4 : row + 5, col - 4 : col + 5] += luck.random() ** 3 * 0.75 * np.exp(-(across**2 + down**2) / (0.5 + 1.4 * luck.random()))
    sky += spots[..., None] * np.array([0.95, 0.97, 1.0])
    # A little grain, or so slow a change of colour shows in bands.
    sky += luck.normal(0, 0.006, (px, px, 1))
    # Roofs and chimneys, one row behind another.
    x = np.arange(px)
    for base, colour, seed in ((0.86, '#1b2340', 1), (0.93, '#11172b', 2)):
        luck = np.random.default_rng(seed)
        line_, at_ = np.full(px, base * px), 0
        while at_ < px:
            wide = int(luck.integers(110, 220))
            peak, high = at_ + wide / 2, luck.uniform(0.03, 0.07) * px
            here = (x >= at_) & (x < at_ + wide)
            roof = base * px + 26 - high * (1 - np.abs(x - peak) / (wide / 2))
            line_[here] = np.minimum(line_[here], roof[here])
            stack = (x > at_ + wide * 0.66) & (x < at_ + wide * 0.66 + 18)
            line_[stack] = np.minimum(line_[stack], base * px + 26 - high * 1.05)
            at_ += wide
        cover = np.clip(np.arange(px)[:, None] - line_[None], 0, 1)[..., None]
        sky = sky * (1 - cover) + np.array([int(colour[n : n + 2], 16) for n in (1, 3, 5)]) / 255 * cover
    return sky


for s in art.skins(
    brass=dict(
        name='Brass', show=['amber', 'dark'], draw=lamp, board=panel,
        what='A glass lamp in a brass socket',
        colors={'table': '#17100c', 'ink': '#f3e6cf', 'mark': '#ffe2a0', 'last': '#d9a24a', 'good': '#9fd694', 'bad': '#f08c78', 'amber': '#ff9d2e', 'blue': '#3f9cff'},
    ),
    house=dict(
        name='Night House', show=['amber', 'dark'], draw=window, board=facade,
        what='A window with a stone sill',
        colors={'table': '#141a30', 'ink': '#eef0fa', 'mark': '#ffffff', 'last': '#aab6dd', 'good': '#9fdca8', 'bad': '#ff9d92', 'amber': '#ff9c3a', 'blue': '#4aa8ff'},
    ),
):
    for state, about in (('dark', 'without light'), ('amber', 'with a warm light'), ('blue', 'with the other light, told by its shape as well as its colour')):
        s.sprite(state, lambda: s.draw(state), f'{s.what}, {about}. All three are drawn from the same place', px=256, samples=96)
    s.picture('board', s.board, 'Under the lamps, whatever their number; the rim is 1/20 of its width', size=(10, 10), px=1000)
    if s.id == 'house':
        if s.wants('table'):
            save(night(), s.folder / 'table.webp', 84)
        s.file('table', 'Behind everything: the sky and the town', (1200, 1200))


def board_of(rows, blown=False):
    """The brass board in the middle of a game: a sign for each lamp."""
    n = len(rows)
    lamps = {'.': lamp('dark', blown), 'a': lamp('amber', blown)}
    spots = [(at(col, row, n, n), sign) for row, line_ in enumerate(rows) for col, sign in enumerate(line_)]
    # Glass keeps its light to itself here: small lights that the camera does not see throw it on the wood.
    warm = disc(0.08, 0.01, even('#ffa53c', 230.0), edge=0.002)
    spill = [place(warm, x, y, 0.42) for (x, y), sign in spots if sign == 'a']
    for one in spill:
        one.visible_camera = one.visible_glossy = one.visible_transmission = False
    return [*panel(n / 0.9, n / 18), *spill, *(place(part, x, y) for (x, y), sign in spots for part in lamps[sign])]


art.cover(lambda: board_of(['.....', '..a..', '.aaa.', '..a.a', '...aa'], blown=True), table=stained('#2c1b12'), look=(0.1, -0.25, 0), distance=10.2, height=40, turn=-20, fstop=14, power=0.32, dark=0.5)
art.icon(lambda: board_of(['...', '.a.', '...']), table=stained('#2c1b12'), look=(0, 0, 0), distance=4.8, height=62, turn=-14, fstop=16, power=0.4)
