"""Draws the pictures of Crate Pusher: blender/run games/crate-pusher/art.py [depot/* cover …] [--draft]

The camera looks 58 degrees down, so that a cell of the floor is 1 wide and 0.85
high in the picture, and things show a little of their front. Every sprite is
1.5 cells wide and 1.45 high with the middle of its cell 0.62 above the lower
edge: view.tsx lays them over each other row by row."""
import bpy
from mathutils import Matrix

from cupboard import *
from workshop.nodes import linear

art = Art(__file__)
LOOK = dict(camera='stand', tilt=58.2, foot=0.62, size=(1.5, 1.45), px=160)


def glow(colour, power=1.6):
    """Something with a lamp behind it."""
    made = bpy.data.materials.new('glow')
    made.use_nodes = True
    shader = made.node_tree.nodes['Principled BSDF']
    shader.inputs['Base Color'].default_value = (*linear(colour), 1)
    shader.inputs['Emission Color'].default_value = (*linear(colour), 1)
    shader.inputs['Emission Strength'].default_value = power
    return made


def turned(things, turn):
    """Several things turned as one about the middle of the cell."""
    made = []
    for thing in things:
        copy = place(thing)
        copy.matrix_basis = Matrix.Rotation(math.radians(turn), 4, 'Z') @ thing.matrix_basis
        made.append(copy)
    return made


# ---------- the depot: planks, painted blocks, a small truck ----------


def crate(wood, sides, inside, gap=0.012, badge=None):
    """Planks `gap` apart on a core that shows between them, held by a frame. Its
    sides are darker than its lid, so that one behind another still reads as two."""
    w, h, t = 0.77, 0.43, 0.05
    high = (h - 0.035) / 3
    things = [place(rounded_box(w - 0.08, w - 0.08, h - 0.05, 0.02, inside), z=0.02)]
    for k in range(4):
        y = (k - 1.5) * 0.175
        things.append(place(rounded_box(w - 0.04, 0.165 - gap, 0.04, 0.012, wood, seed=k), 0, y, h - 0.045))
    for k in range(3):
        z = 0.03 + k * high
        for side in range(4):
            a = math.radians(side * 90)
            plank_ = rounded_box(w - 0.04, 0.035, high - 0.01 - gap, 0.01, sides, seed=f'{k}{side}')
            things.append(place(plank_, math.sin(a) * (w / 2 - 0.03), -math.cos(a) * (w / 2 - 0.03), z, turn=side * 90))
    # The frame: posts at the corners, and a rim round the top.
    for sx in (-1, 1):
        for sy in (-1, 1):
            things.append(place(rounded_box(0.12, 0.12, h, 0.02, wood, seed=f'{sx}{sy}', grain='z'), sx * (w / 2 - 0.045), sy * (w / 2 - 0.045)))
    for side in range(4):
        a = math.radians(side * 90)
        things.append(place(rounded_box(w - 0.16, 0.11, t, 0.016, wood, seed=f'rim{side}'), math.sin(a) * (w / 2 - 0.04), -math.cos(a) * (w / 2 - 0.04), h - 0.02, turn=side * 90))
    if badge:
        things += badge(h - 0.005)
    return things


def lamp(z):
    return [place(disc(0.31, 0.05, brass(0.1), 0.02), z=z), place(disc(0.255, 0.03, glow('#ffdf70', 1.7), 0.01), z=z + 0.04), place(extrude(star(5, 0.215, 0.48), 0.035, enamel('#a8480f'), 0.004), z=z + 0.06)]


def truck(paint_, dark, driver, coat, cap):
    """A small fork truck, its forks towards you."""
    things = [
        place(rounded_box(0.5, 0.52, 0.2, 0.07, paint_), 0, 0.08, 0.09),
        place(rounded_box(0.48, 0.2, 0.17, 0.06, paint_, seed=2), 0, 0.24, 0.24),
        place(rounded_box(0.32, 0.18, 0.05, 0.02, dark), 0, 0.03, 0.28),
    ]
    for sx in (-1, 1):
        for y in (-0.1, 0.25):
            things.append(lay(disc(0.115, 0.1, dark, 0.03), sx * 0.255, y, 0, turn=90, tilt=90))
        # The mast, and the forks it carries.
        things.append(place(rounded_box(0.05, 0.05, 0.62, 0.015, dark), sx * 0.15, -0.23, 0.04))
        things.append(place(rounded_box(0.075, 0.2, 0.035, 0.012, steel()), sx * 0.13, -0.36, 0.05))
    things += [place(rounded_box(0.38, 0.045, 0.07, 0.015, steel()), 0, -0.265, z) for z in (0.09, 0.27)]
    things.append(place(rounded_box(0.36, 0.05, 0.05, 0.015, dark), 0, -0.23, 0.62))
    # The driver: a peg with a cap.
    things += [
        place(lathe([(0.11, 0, 0.02), (0.13, 0.12, 0.05), (0.07, 0.24, 0.03), (0, 0.25)], coat), 0, 0.05, 0.3),
        place(sphere(0.115, driver), 0, 0.03, 0.49),
        place(lathe([(0.125, 0, 0.01), (0.12, 0.08, 0.05), (0.03, 0.12, 0.02), (0, 0.12)], cap), 0, 0.04, 0.6),
        place(slab(circle(0.085), 0.02, cap, 0.008), 0, -0.07, 0.605),
        *(place(sphere(0.017, dark), sx * 0.043, -0.072, 0.555) for sx in (-1, 1)),
    ]
    return [resized(thing, 1.14) for thing in things]


def plain_crate():
    return crate(pine(), cherry(), clay('#3a2514'))


def lit_crate():
    return crate(maple(), oak(), glow('#ffa61f', 1.7), 0.05, lamp)


def red_truck():
    return truck(enamel('#d9552f'), rubber('#2b2d30'), maple(), enamel('#e9e2d0'), enamel('#f4c542'))


def resized(thing, by):
    copy = place(thing)
    copy.matrix_basis = Matrix.Scale(by, 4) @ thing.matrix_basis
    return copy


def block(seed):
    return lambda s: [inlay(rounded_box(0.985, 0.985, 0.42, 0.045, s.wall, seed=seed), rect(0.8, 0.8, 0.03) + rect(0.765, 0.765, 0.02), ink('#1b3c42'))]


def painted_ring():
    """Paint on the floor: four corners round a spot."""
    corners = None
    for sx in (-1, 1):
        for sy in (-1, 1):
            corner = line([(sx * 0.36, sy * 0.14), (sx * 0.36, sy * 0.36), (sx * 0.14, sy * 0.36)], 0.085)
            corners = corners + corner if corners else corner
    return [extrude(corners, 0.006, paper('#f2b632'), 0), extrude(circle(0.12), 0.006, paper('#f2b632'), 0)]


# ---------- the garden: hedges, pumpkins, a hedgehog ----------


def hedge(seed):
    """A clipped cube of box: small leaves on a dark core."""
    def grow(s):
        luck = chance('hedge', seed)
        greens = [clay(c) for c in ('#3d7238', '#4f873c', '#2f5f33', '#659648')]
        leaves = [slab(outline([(0.062 * math.sin(a) * abs(math.sin(a / 2)) ** 0.4, 0.075 * math.cos(a)) for a in np.linspace(0, 2 * math.pi, 14, endpoint=False)]), 0.012, g, 0.004) for g in greens]
        w, h = 0.94, 0.42
        things = [rounded_box(w - 0.05, w - 0.05, h - 0.03, 0.09, clay('#1d3a1f'))]
        for k in range(520):
            face = luck.choice(5, p=[0.4, 0.27, 0.09, 0.12, 0.12])
            u, v = luck.uniform(-0.5, 0.5, 2)
            x, y, z, tilt, turn = {
                0: (u * w, v * w, h - 0.03, 0, 0), 1: (u * w, -w / 2 + 0.02, (v + 0.5) * h, 70, 0), 2: (u * w, w / 2 - 0.02, (v + 0.5) * h, -70, 0),
                3: (-w / 2 + 0.02, u * w, (v + 0.5) * h, 70, -90), 4: (w / 2 - 0.02, u * w, (v + 0.5) * h, 70, 90),
            }[int(face)]
            edge = max(abs(x), abs(y)) / (w / 2)
            if face == 0:
                z -= 0.05 * max(0, edge - 0.82) / 0.18
            things.append(place(leaves[k % 4], x, y, max(0.02, z), turn=turn + (luck.uniform(0, 360) if face == 0 else luck.uniform(-50, 50)), tilt=-tilt + luck.uniform(-28, 28), roll=luck.uniform(-28, 28)))
        return things
    return grow


def pumpkin_field(r=0.4, h=0.5):
    """Ribs all round, and a dip at the top and the foot."""
    def field(x, y, z):
        a, far = np.arctan2(y, x), np.hypot(x, y)
        rib = 0.955 + 0.075 * np.abs(np.cos(a * 5)) ** 0.55
        dip = 0.09 * np.exp(-((far / 0.13) ** 2))
        up = (z - h / 2) / (h / 2 + 0.001)
        top = np.where(up > 0, h / 2 - dip, h / 2 - dip * 0.4)
        return (np.sqrt((far / (r * rib)) ** 2.3 + np.abs((z - h / 2) / top) ** 2.3) - 1) * 0.17
    return field


def pumpkin(skin, home=False):
    body = sculpt(pumpkin_field(), ((-0.46, -0.46, -0.02), (0.46, 0.46, 0.56)), 0.012, skin)
    stalk = place(lathe([(0.055, 0, 0.01), (0.035, 0.07, 0.03), (0.042, 0.14, 0.01), (0, 0.14)], clay('#6d7a3a')), 0.01, 0, 0.4, roll=12, tilt=6)
    if not home:
        leaf = lambda x, y, turn: place(slab(outline([(0.12 * math.sin(a) * (1 + 0.22 * math.cos(3 * a)), 0.13 * math.cos(a) * (1 + 0.16 * math.cos(4 * a))) for a in np.linspace(0, 2 * math.pi, 40, endpoint=False)]), 0.014, glaze('#4f8a3c'), 0.005), x, y, 0.47, turn=turn, tilt=16)
        return [body, stalk, leaf(-0.13, -0.05, 60)]
    # A friendly face, cut into the upper front where the camera sees it, with a light inside.
    smile = [(0.215 * math.cos(a), 0.17 * math.sin(a) + 0.05) for a in np.linspace(math.radians(205), math.radians(335), 15)]
    marks = [circle(0.058).move(-0.125, 0.085), circle(0.058).move(0.125, 0.085), outline([(-0.035, 0), (0.035, 0), (0, 0.055)]), line(smile, 0.06)]
    light = glow('#ffd95e', 2.6)
    cutters = [place(extrude(one, 0.3, None, 0), 0, -0.2, 0.33, tilt=-42) for one in marks]
    hollow = cut(body, *cutters, inside=light)
    return [hollow, stalk]


def hedgehog():
    """Its nose towards you."""
    quill, tip, fur, dark = clay('#6b4a33'), clay('#d9bd92'), clay('#e8cfa6'), enamel('#1d1714')
    luck = chance('hedgehog')
    egg = lambda x, y, z: (np.sqrt((x / 0.27) ** 2 + ((y - 0.07) / 0.31) ** 2 + ((z - 0.2) / 0.25) ** 2) - 1) * 0.26
    snout = lambda x, y, z: melt((np.sqrt((x / 0.17) ** 2 + ((y + 0.2) / 0.17) ** 2 + ((z - 0.17) / 0.155) ** 2) - 1) * 0.16, (np.sqrt((x / 0.07) ** 2 + ((y + 0.36) / 0.1) ** 2 + ((z - 0.135) / 0.065) ** 2) - 1) * 0.075, 0.06)
    things = [
        sculpt(lambda x, y, z: np.maximum(egg(x, y, z), -z), ((-0.32, -0.3, -0.02), (0.32, 0.42, 0.5)), 0.014, clay('#4c3424')),
        sculpt(snout, ((-0.2, -0.5, -0.01), (0.2, 0.0, 0.36)), 0.01, fur),
        place(sphere(0.042, dark), 0, -0.46, 0.115),
    ]
    for sx in (-1, 1):
        things += [place(sphere(0.03, dark), sx * 0.09, -0.315, 0.225), place(sphere(0.055, fur), sx * 0.145, -0.17, 0.27), place(sphere(0.06, fur), sx * 0.13, -0.2, 0)]
    spike, end = lathe([(0.024, 0), (0.017, 0.085), (0, 0.13)], quill, sides=8), lathe([(0.012, 0.085), (0, 0.135)], tip, sides=8)
    count = 330
    for k in range(count):
        z = 1 - (k + 0.5) / count * 1.12
        a, r = k * 2.39996, math.sqrt(max(0, 1 - z * z))
        x, y = r * math.cos(a), r * math.sin(a)
        if y < -0.5 - 0.35 * z:
            continue
        way = np.array([x / 0.27, y / 0.31 + 0.6, z / 0.25])
        way /= np.linalg.norm(way)
        lean, round_ = math.degrees(math.acos(np.clip(way[2], -1, 1))), math.degrees(math.atan2(way[1], way[0]))
        spot = (x * 0.25, 0.07 + y * 0.29, 0.2 + z * 0.23)
        size = luck.uniform(0.9, 1.15)
        things += [place(one, *spot, turn=round_ - 90, tilt=lean, scale=size) for one in (spike, end)]
    return [resized(thing, 1.1) for thing in things]


def bed():
    """A round bed of straw to lie in."""
    luck = chance('straw')
    things = [place(disc(0.4, 0.02, clay('#7a5836'), 0.015))]
    straws = [clay(c) for c in ('#ecca6c', '#d9ae4a', '#f5dd92')]
    for k in range(230):
        a, r = luck.uniform(0, 2 * math.pi), 0.335 + luck.normal(0, 0.034)
        straw = rounded_box(luck.uniform(0.16, 0.3), 0.017, 0.014, 0.006, straws[k % 3])
        things.append(place(straw, r * math.cos(a), r * math.sin(a), 0.02 + luck.uniform(0, 0.045), turn=math.degrees(a) + 90 + luck.uniform(-24, 24), roll=luck.uniform(-6, 6)))
    return things


# ---------- drawing them ----------


def paving(s):
    """Four cells by four of the floor, each a slab, to be laid again and again."""
    luck = chance('paving', s.id)
    things = [place(rounded_box(8, 8, 0.1, 0.01, s.joint), z=-0.1)]
    for col in range(-1, 5):
        for row in range(-1, 5):
            # The slabs past the edge are those of the other side, so that the picture joins on.
            k = (col % 4) * 4 + row % 4
            light = s.slabs[(col + row) % 2]
            things.append(place(rounded_box(0.965, 0.965, 0.06, 0.02, light, seed=f'slab{k}'), col - 1.5, 1.5 - row, 0, vary=float(chance('slab', k).uniform(-1, 1))))
    return things


for s in art.skins(
    depot=dict(
        name='Depot', show=['worker-down', 'crate', 'crate-home'],
        colors={'table': '#22333b', 'ink': '#f3efe4', 'mark': '#ffd34d', 'last': '#5f8f93', 'good': '#9bdc8f', 'bad': '#ff8f6b', 'glow': '#ffc83a', 'plan-floor': '#c9c6ba', 'plan-wall': '#2f6b70', 'plan-crate': '#c47a35'},
        wall=painted('#2f757a'), slabs=[sandstone('#c4c1b6'), sandstone('#bab7ac')], joint=clay('#8d8b83'), table=felt('#2b4049'),
        walls=[block(1), block(2)], spot=painted_ring, load=plain_crate, home=lit_crate, worker=red_truck,
        about=('A wooden crate', 'A crate on its mark: a lamp is lit inside, and a star on its lid', 'The worker in a small fork truck', 'A painted block of wall', 'Yellow paint on the floor where a crate belongs'),
    ),
    garden=dict(
        name='Garden', show=['worker-down', 'crate', 'crate-home'],
        colors={'table': '#33482c', 'ink': '#f8f4e2', 'mark': '#fff27a', 'last': '#8fae74', 'good': '#c5ec8f', 'bad': '#ffb199', 'glow': '#ffb02e', 'plan-floor': '#e2d2ac', 'plan-wall': '#4f8a3c', 'plan-crate': '#e07a22'},
        slabs=[sandstone('#e0cfa6'), sandstone('#d6c398')], joint=clay('#a08d63'), table=felt('#3d5733'),
        walls=[hedge(1), hedge(2)], spot=bed, load=lambda: pumpkin(glaze('#e2751d')), home=lambda: pumpkin(glaze('#f08a24'), True), worker=hedgehog,
        about=('A pumpkin', 'A pumpkin on its straw: it has a face now, and a light inside', 'A hedgehog', 'A clipped hedge', 'A round bed of straw where a pumpkin belongs'),
    ),
):
    load, home, worker, wall, spot = s.about
    s.sprite('crate', s.load, load, **LOOK)
    s.sprite('crate-home', s.home, home, **LOOK)
    for way, turn in (('right', 90), ('down', 0), ('left', -90), ('up', 180)):
        s.sprite(f'worker-{way}', lambda turn=turn: turned(s.worker(), turn), f'{worker}, facing {way}', **LOOK)
    for n, grow in enumerate(s.walls):
        s.sprite(f'wall-{n + 1}', lambda grow=grow: grow(s), f'{wall}: one of two, for cells that nothing can enter', **LOOK)
    s.sprite('mark', s.spot, spot, **LOOK, shadow=0.5)
    s.picture('floor', lambda: paving(s), 'Four cells of the floor by four, 1 wide and 0.85 high each. It is laid again and again', size=(4, 3.4), px=(640, 544), camera='stand', tilt=58.2, foot=1.7, samples=32)
    s.picture('table', lambda: plank(13, 13, s.table, 1, edge=0, corner=0), 'What lies behind everything, from above. It is cut to the shape of the screen, so keep it even', size=(12, 12), px=900, samples=32)


# ---------- the start screen ----------


def moved(things, x, y, turn=0):
    """Several things as one, set down in another cell."""
    made = turned(things, turn)
    for thing in made:
        thing.location.x += x
        thing.location.y += y
    return made


def yard():
    """The floor of the depot, far enough on every side."""
    slabs = [sandstone('#c4c1b6'), sandstone('#bab7ac')]
    things = [place(rounded_box(60, 60, 0.1, 0.01, clay('#8d8b83')), z=-0.1)]
    things += [place(rounded_box(0.965, 0.965, 0.06, 0.02, slabs[(x + y) % 2]), x, y, 0) for x in range(-9, 10) for y in range(-7, 15)]
    return things


def scene():
    wall = painted('#2f757a')
    blocks = [place(rounded_box(0.985, 0.985, 0.8, 0.045, wall, seed=f'{x}{y}'), x, y, 0.06) for x, y in [(x, 3) for x in range(-6, 7)] + [(-3, 2), (-3, 1), (3, 2)]]
    things = blocks + moved(lit_crate(), -1, 1.9) + moved(lit_crate(), 0, 1.9) + moved(plain_crate(), 2, 0.95, 90)
    things += moved(plain_crate(), 0.35, -0.05) + moved(red_truck(), -0.62, -0.05, 90)
    things += moved(painted_ring(), 2, -0.05) + moved(painted_ring(), 1, 1.9)
    for thing in things[len(blocks):]:
        thing.location.z += 0.061
    return things


art.cover(scene, table=yard(), look=(0.35, 0.8, 0.3), distance=9.8, height=36, turn=16, light=30, fstop=7, samples=64)


def badge():
    things = moved(lit_crate(), 0.36, 0) + moved(red_truck(), -0.6, 0, 90)
    for thing in things:
        thing.location.z += 0.061
    return things


art.icon(badge, table=yard(), look=(-0.08, 0, 0.3), distance=4.8, height=38, turn=14, light=30, fstop=11)
