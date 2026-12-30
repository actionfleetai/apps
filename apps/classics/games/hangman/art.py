"""Draws the pictures of Hangman: blender/run games/hangman/art.py [daisy/stage-* cover …] [--draft]

A skin is a small scene on a round stand that comes to its end in eleven
pictures: a flower loses its petals, a snowman melts, the tide takes a
sandcastle. stage-0 is whole, stage-10 is the end; view.tsx spreads the misses of
a game over them, however many there are. A letter lies on a tile, and a place
that is still empty is a bar."""
import bpy

from cupboard import *

art = Art(__file__)
LAST = 10
STAGE = dict(size=(4, 4), px=(460, 460), camera='stand', tilt=30, foot=1.06, samples=72, quality=80)
LETTER = dict(size=(1, 1.2), px=(120, 144), samples=64)


def water(colour, thick=0.5):
    """Water that lets the light through: the glass of the cupboard is dark over anything deep."""
    mat = bpy.data.materials.new('water')
    mat.use_nodes = True
    nodes, wire = mat.node_tree.nodes, mat.node_tree.links.new
    nodes.clear()
    linear = [((c + 0.055) / 1.055) ** 2.4 if c > 0.04045 else c / 12.92 for c in (int(colour[k:k + 2], 16) / 255 for k in (1, 3, 5))]
    wet = nodes.new('ShaderNodeBsdfPrincipled')
    wet.inputs['Base Color'].default_value = (*linear, 1)
    wet.inputs['Roughness'].default_value = 0.08
    clear = nodes.new('ShaderNodeBsdfTransparent')
    clear.inputs['Color'].default_value = (*(0.5 + 0.5 * c for c in linear), 1)
    # Ripples, so that it catches the light.
    noise, bump = nodes.new('ShaderNodeTexNoise'), nodes.new('ShaderNodeBump')
    noise.inputs['Scale'].default_value, noise.inputs['Detail'].default_value = 3.5, 1
    bump.inputs['Strength'].default_value, bump.inputs['Distance'].default_value = 0.35, 0.05
    wire(nodes.new('ShaderNodeNewGeometry').outputs['Position'], noise.inputs['Vector'])
    wire(noise.outputs['Fac'], bump.inputs['Height'])
    wire(bump.outputs['Normal'], wet.inputs['Normal'])
    both, out = nodes.new('ShaderNodeMixShader'), nodes.new('ShaderNodeOutputMaterial')
    both.inputs[0].default_value = thick
    wire(clear.outputs[0], both.inputs[1])
    wire(wet.outputs[0], both.inputs[2])
    wire(both.outputs[0], out.inputs['Surface'])
    return mat


def tube(points, r, material, sides=14, closed=False, seed=0):
    """A round cord along a line; `r` is its thickness, one for all or one for each point."""
    points = np.asarray(points, float)
    n = len(points)
    r = np.broadcast_to(r, n)
    ahead = np.roll(points, -1, 0) - np.roll(points, 1, 0)
    if not closed:
        ahead[0], ahead[-1] = points[1] - points[0], points[-1] - points[-2]
    ahead /= np.linalg.norm(ahead, axis=1)[:, None]
    up = np.array((0.31, 0.17, 0.93))
    side = np.cross(ahead, up)
    side /= np.linalg.norm(side, axis=1)[:, None]
    other = np.cross(ahead, side)
    a = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    skin = points[:, None] + r[:, None, None] * (np.cos(a)[None, :, None] * side[:, None] + np.sin(a)[None, :, None] * other[:, None])
    faces = [(i * sides + k, i * sides + (k + 1) % sides, (i + 1) % n * sides + (k + 1) % sides, (i + 1) % n * sides + k) for i in range(n if closed else n - 1) for k in range(sides)]
    if not closed:
        faces += [tuple(range(sides))[::-1], tuple((n - 1) * sides + k for k in range(sides))]
    return solid(skin.reshape(-1, 3), faces, material, seed=seed, smooth=50)


def bend(a, b, c, n=24):
    """A line from a to c that leans towards b."""
    t = np.linspace(0, 1, n)[:, None]
    return (1 - t) ** 2 * np.array(a, float) + 2 * t * (1 - t) * np.array(b, float) + t * t * np.array(c, float)


def leaf(long, wide, material, cup=0.12, curl=0.1, thick=0.022, blunt=0.62, seed=0):
    """A petal or a leaf, from its stalk at the middle outwards along y."""
    n, m = 26, 13
    u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(-1, 1, m), indexing='ij')
    half = wide / 2 * np.maximum(np.sin(math.pi * np.clip(u, 0.02, 0.985) ** (1 / blunt / 1.25)), 0) ** 0.62
    luck = chance('leaf', seed)
    x = v * half + 0.03 * math.sin(luck.uniform(0, 6)) * np.sin(u * 3)
    z = cup * (x / wide * 2) ** 2 * np.sin(math.pi * u) + curl * u * u + 0.012 * np.sin(v * 7 + luck.uniform(0, 6)) * u * half / half.max()
    rim = thick * np.sqrt(np.clip(1 - v * v, 0, 1)) + 0.001
    top, low = np.stack([x, u * long, z + rim / 2], -1), np.stack([x, u * long, z - rim / 2], -1)
    at = lambda i, j, k: k * n * m + i * m + j
    faces = []
    for i in range(n - 1):
        for j in range(m - 1):
            faces += [(at(i, j, 0), at(i, j + 1, 0), at(i + 1, j + 1, 0), at(i + 1, j, 0))[::-1], (at(i, j, 1), at(i, j + 1, 1), at(i + 1, j + 1, 1), at(i + 1, j, 1))]
    edge = [(i, 0) for i in range(n)] + [(n - 1, j) for j in range(1, m)] + [(i, m - 1) for i in range(n - 2, -1, -1)] + [(0, j) for j in range(m - 2, 0, -1)]
    faces += [(at(*p, 0), at(*q, 0), at(*q, 1), at(*p, 1)) for p, q in zip(edge, edge[1:] + edge[:1])]
    return solid(np.concatenate([top.reshape(-1, 3), low.reshape(-1, 3)]), faces, material, seed=seed, smooth=80)


def ease(t):
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


# ---------- a flower that loses its petals ----------

# Never two neighbours one after the other, so that it looks like chance.
FALLS = [3, 8, 5, 0, 6, 2, 9, 4, 1, 7]
# Where they come to lie on the stand: x, y and which way they point.
LIES = [(1.0, -0.42, 200), (-0.98, -0.5, 40), (0.3, -1.1, 110), (-1.12, 0.2, 75), (1.14, 0.24, 300), (-0.42, -1.06, 335), (0.78, -0.86, 20), (-0.76, -0.86, 150), (0.02, -1.0, 60), (-1.06, -0.12, 200)]


def daisy(stage, petal='#ff9080'):
    droop = ease(stage / LAST)
    stand = disc(1.6, 0.14, glaze('#7da7a6'), edge=0.05, rim=0.09, dish=0.05)
    pot = lathe([(0.42, 0), (0.46, 0, 0.03), (0.62, 0.74), (0.7, 0.74, 0.02), (0.73, 0.98, 0.04), (0.64, 0.98, 0.03), (0.61, 0.84), (0, 0.84)], terracotta('#c4714a'))
    soil = stone(0.62, 0.2, cork('#4a3427'), wobble=0.03)
    head = np.array((0.06 + 0.14 * droop, -0.28 - 0.16 * droop, 2.36 - 0.26 * droop))
    green, pale = '#5f8f4e', '#97a05a'
    stem = tube(bend((0, 0, 0.8), (-0.16, 0.12, 1.9), head + (0, 0.1, -0.06)), 0.045, wax(blend(green, pale, droop * 0.5)))
    blade = wax(blend('#6a9c52', '#a3a65c', droop * 0.6))
    leaves = [place(leaf(0.86, 0.42, blade, cup=0.14, curl=-0.22, blunt=0.75, seed=k), x, 0.05, z, turn=turn, tilt=22 - 48 * droop) for k, (x, z, turn) in enumerate([(-0.05, 1.12, 74), (-0.03, 1.36, -68)])]
    face = 48 + 16 * droop
    shades = [petal, shade(petal, 0.08), shade(petal, -0.06)]
    petals = [leaf(0.86, 0.6, clay(shades[k % 3]), cup=0.05, curl=-0.05, blunt=0.8, seed=k) for k in range(LAST)]
    gone = FALLS[:stage]
    # Each lies with one side over the next, all the way round.
    crown = [place(petals[k], 0.16 * -math.sin(math.radians(36 * k)), 0.16 * math.cos(math.radians(36 * k)), 0, turn=36 * k, roll=15) for k in range(LAST) if k not in gone]
    seeds = [sphere(0.03, wax('#f2bb45' if k % 3 else '#d98f2c')) for k in range(6)]
    heart = [place(lathe([(0.2, 0), (0.27, 0.05, 0.03), (0.2, 0.14, 0.06), (0, 0.17)], wax('#e0a035')), z=0)]
    for k in range(90):
        r, a = 0.25 * math.sqrt((k + 0.5) / 90), k * 2.39996
        heart.append(place(seeds[k % 6], r * math.cos(a), r * math.sin(a), 0.13 - 1.1 * r * r))
    cup = place(sphere(0.17, wax('#6a9c52')), z=-0.19)
    bloom = place(join(*crown, *heart, cup), *head, tilt=-face, turn=4)
    # A petal lies by its middle, not by its stalk. The last of them lie on others, and higher, for a cupped petal would show through.
    fallen = [place(petals[k], x + 0.42 * math.sin(math.radians(turn)), y - 0.42 * math.cos(math.radians(turn)), 0.19 + 0.012 * n + (0.07 if n > 6 else 0), turn=turn) for n, (k, (x, y, turn)) in enumerate(zip(gone, LIES))]
    return [stand, place(pot, z=0.14), place(soil, z=0.88), stem, *leaves, bloom, *fallen]


# ---------- a snowman that melts ----------


def round_field(x, y, z, middle, size):
    """How far, about, from an egg: less than 0 inside."""
    a = [(p - m) / s for p, m, s in zip((x, y, z), middle, size)]
    return (np.sqrt(a[0] ** 2 + a[1] ** 2 + a[2] ** 2) - 1) * min(size)


def snowman(stage):
    t = stage / LAST
    high = 1 - 0.9 * t ** 1.15
    wide = 1 + 0.18 * math.sin(math.pi * min(1, t * 1.05)) - 0.3 * t ** 3
    lean = 0.34 * ease(t * 1.2)
    balls = []
    foot = 0.0
    for r, sink in ((0.68, 0.14), (0.49, 0.13), (0.385, 0.06)):
        tall = r * high
        middle = foot + tall * (1 - sink)
        balls.append(((lean * middle / 2, 0.0, middle), (r * wide, r * wide, max(0.07, tall))))
        foot = middle + tall * (1 - sink)
    soft = 0.04 + 0.22 * math.sin(math.pi * min(1, t * 1.1)) + 0.03 * t

    def body(x, y, z):
        lumps = 0.014 * np.sin(5.1 * x + 1) * np.sin(4.7 * y + 2) * np.sin(4.3 * z)
        out = round_field(x, y, z, *balls[0])
        for ball in balls[1:]:
            out = melt(out, round_field(x, y, z, *ball), soft)
        return out + lumps

    def along(start, way, far=3.0):
        """Where a line from outside meets the snow."""
        s = np.linspace(0, far, 900)
        p = np.array(start, float) + s[:, None] * np.array(way, float)
        inside = np.flatnonzero(np.maximum(body(p[:, 0], p[:, 1], p[:, 2]), -p[:, 2]) < 0)
        return p[inside[0]] if len(inside) else np.array((start[0], start[1], 0.02))

    front = lambda x, z: along((x, -2.4, z), (0, 1, 0))
    above = lambda x, y: along((x, y, 2.9), (0, 0, -1))
    snow = clay('#f3f7fc')
    man = place(sculpt(body, ((-1.45, -1.3, 0), (1.55, 1.3, 2.75)), 0.026, snow), z=0.14)
    stand = disc(1.6, 0.12, slate('#5b6b7a'), edge=0.04)
    a = np.linspace(0, 2 * math.pi, 120, endpoint=False)
    blob = lambda r, seed: np.stack([(r * (1 + 0.05 * np.sin(3 * a + seed) + 0.035 * np.sin(5 * a + 2 * seed))) * f(a) for f in (np.cos, np.sin)], 1)
    ground = [place(slab(blob(1.43 - 0.62 * t, 1.0), 0.06, snow, edge=0.055, foot=0), z=0.115)]
    if stage:
        ground.append(place(slab(blob(0.92 + 0.52 * ease(t * 1.3), 4.0), 0.045, water('#b9e0f2', 0.55), edge=0.02, foot=0), z=0.121))
    up = np.array((0, 0, 0.14))
    # Dull, for a shine on something so small looks like a hole.
    coal, dress = clay('#25272b'), []
    lump = lambda r, k: pebble_shape(r * 2, r * 1.8, r * 1.5, coal, seed=k)
    head, chest = balls[2], balls[1]
    faces = t < 0.75
    look = lambda x, z: front(head[0][0] + x * wide, head[0][2] + z * high) if faces else above(head[0][0] + x * 1.5, -0.5 + z * 0.8)
    for k, x in enumerate((-0.14, 0.14)):
        dress.append(place(lump(0.05, k), *(look(x, 0.05) + up - (0, 0, 0.03))))
    if t < 0.55:
        for k in range(5):
            x = (k - 2) * 0.075
            dress.append(place(lump(0.028, k + 2), *(look(x, -0.23 + 5 * x * x) + up - (0, 0, 0.02))))
    nose = lathe([(0.075, 0), (0.08, 0.04, 0.03), (0.05, 0.25), (0.012, 0.46, 0.01), (0, 0.47)], wax('#ee8433'))
    dress.append(place(nose, *(look(0, -0.07) + up + (0, 0.04, 0)), tilt=-(88 + 34 * ease(t * 1.4)) if faces else -96, turn=-16 + 26 * t))
    for k in range(3):
        z = chest[0][2] + (0.16 - 0.2 * k) * high
        spot = front(chest[0][0], z) if t < 0.65 else above(chest[0][0] - 0.34 + 0.3 * k, -0.86 + 0.07 * k)
        dress.append(place(lump(0.058, k + 8), *(spot + up - (0, 0, 0.04))))
    # The scarf lies in the neck, and slides down with it.
    neck = (balls[1][0][2] + balls[2][0][2] - 0.02) / 2 + 0.02 * high
    middle = np.array((lean * neck / 2, 0, neck))
    r = 0.34 * wide + 0.24 * t
    ring_ = np.stack([middle[0] + r * np.cos(a), middle[1] + r * np.sin(a), middle[2] + 0.03 * np.sin(2 * a) + 0 * a], 1)
    red = felt('#cf3f3a')
    dress.append(place(tube(ring_, 0.09 - 0.01 * t, red, closed=True), *up))
    start = middle + (0.2, -r * 0.92, 0.02)
    end = front(start[0] + 0.1, max(0.05, neck - 0.62 * high)) if t < 0.8 else np.array((start[0] + 0.42, -1.0, 0.04))
    if t < 0.8:
        end = end - (0, 0.06, 0)
    tail = tube(bend(start, (start + end) / 2 - (0, 0.1, 0), end), 0.085, red)
    dress.append(place(tail, *up))
    # Two arms of twig, that let go in the end.
    twig = driftwood()
    for side in (-1, 1):
        fall = ease(t * 1.5)
        shoulder = np.array((chest[0][0] + side * chest[1][0] * 0.8, -0.05, chest[0][2] + 0.1 * high))
        hand = shoulder + np.array((side * (0.62 - 0.04 * fall), -0.12, 0.46 - 0.86 * fall))
        hand[2] = max(0.05, hand[2])
        if t > 0.7:
            shoulder, hand = np.array((side * 0.72, 0.52 - 0.3 * side, 0.06)), np.array((side * 1.3, 0.1 - 0.26 * side, 0.05))
        mid = (shoulder + hand) / 2 + (0, 0, 0.05)
        way = (hand - shoulder) / np.linalg.norm(hand - shoulder)
        off = np.array((-way[2], 0, way[0])) if t <= 0.7 else np.array((-way[1], way[0], 0))
        dress.append(place(join(tube(bend(shoulder, mid, hand), np.linspace(0.036, 0.022, 24), twig, seed=side + 2), *(tube(bend(hand - way * 0.16, hand, hand + off * 0.13 * s + way * 0.03), 0.017, twig, seed=side + 5) for s in (-1, 1))), *up))
    # A woollen hat with a bobble.
    wool, band = felt('#e3a02f'), felt('#f1e6cf')
    ribs = 26
    rim = tube(np.stack([0.4 * np.cos(a), 0.4 * np.sin(a), 0.02 * np.cos(ribs * a)], 1), 0.085 + 0.012 * np.cos(ribs * a), band, closed=True)
    hat = join(place(lathe([(0.4 * math.cos(b), 0.5 * math.sin(b)) for b in np.linspace(0, math.pi / 2, 40)], wool), z=0), place(rim, z=0.03), place(sphere(0.13, band), z=0.45))
    top = above(head[0][0], 0.0)
    dress.append(place(hat, *(top + up - (0, 0, 0.17 * high + 0.02)), tilt=8, roll=6 + 22 * ease(t), scale=0.88))
    return [stand, *ground, man, *dress]


# ---------- a sandcastle and the tide ----------

# x, y, thickness, height, and when it gives way: the nearest to the sea first.
TOWERS = [(-0.62, -0.42, 0.27, 1.02, 0.12), (0.62, -0.42, 0.27, 1.02, 0.3), (0.62, 0.62, 0.27, 1.16, 0.62), (-0.62, 0.62, 0.27, 1.16, 0.5), (0.0, 0.16, 0.4, 1.86, 0.72)]


def beach(x, y):
    """How high the sand lies: up towards the back, with a rise under the castle."""
    return 0.3 + 0.1 * y + 0.12 * np.exp(-(x * x + (y - 0.1) ** 2) / 0.9) + 0.012 * np.sin(4 * x + 1) * np.sin(3.4 * y)


def sandcastle(stage):
    t = stage / LAST
    sea = 0.25 + 0.37 * t
    state = [(x, y, r, h, 0.83 * ease((t - when) / 0.28)) for x, y, r, h, when in TOWERS]

    def sand(x, y, z):
        shape = np.broadcast(x, y, z).shape
        far = np.hypot(x, y)
        ground = np.maximum((z - beach(x, y)) * 0.96, far - 1.56)
        out = np.broadcast_to(ground, shape)
        grain = 0.006 * np.sin(23 * x + 9 * z) * np.sin(19 * y - 7 * z)
        for (x0, y0, r0, h0, d0), (x1, y1, r1, h1, d1) in zip(state[:4], state[1:4] + state[:1]):
            # A wall stands as long as the towers at its ends.
            d = max(d0, d1)
            along = np.abs(x - (x0 + x1) / 2) - abs(x1 - x0) / 2, np.abs(y - (y0 + y1) / 2) - abs(y1 - y0) / 2
            teeth = 0.07 * (1 - d) * np.sign(np.sin(15.7 * ((x - x0) if abs(x1 - x0) > 0.1 else (y - y0)) + 1.2))
            wall = np.maximum(np.maximum(along[0], along[1]) - 0.1 - 0.1 * d, z - (0.3 + 0.52 * (1 - d) + teeth))
            out = melt(out, wall, 0.02 + 0.16 * d)
        for x0, y0, r0, h0, d in state:
            away = np.hypot(x - x0, y - y0)
            a = np.arctan2(y - y0, x - x0)
            teeth = 0.13 * (1 - ease(d * 3)) * np.where(away > r0 * 0.55, np.sign(np.sin(a * (5 if r0 < 0.3 else 7))), -1.0)
            top = 0.34 + (h0 - 0.34) * (1 - 0.94 * d) + teeth * 0.5
            # What has given way is a mound.
            top = top - d * (top - 0.3) * (away / (r0 * 1.7)) ** 2
            body = away - r0 * (1.1 - 0.12 * z / h0) * (1 + 0.55 * d)
            # A ledge below the battlements.
            ledge = np.maximum(np.maximum(away - r0 * 1.16, z - top), top - 0.2 - z) if d < 0.25 else body + 9
            out = melt(out, np.minimum(np.maximum(body, z - top) + 0.03 * d * np.sin(7 * x + 5 * y), ledge), 0.018 + 0.2 * d)
        d = state[4][4]
        if d < 0.5:
            # Windows in the keep, and its door.
            for wx, wz, ww, wh in ((0.0, 1.42, 0.055, 0.1), (-0.17, 1.05, 0.045, 0.09), (0.17, 1.05, 0.045, 0.09)):
                hole = np.maximum(np.maximum(np.sqrt((x - wx) ** 2 + np.maximum(z - wz * (1 - 0.3 * d), 0) ** 2) - ww, wz * (1 - 0.3 * d) - wh - z), y - (-0.12))
                out = less(out, hole, 0.01)
        if max(state[0][4], state[1][4]) < 0.5:
            gate = np.maximum(np.maximum(np.sqrt(x ** 2 + np.maximum(z - 0.56, 0) ** 2) - 0.13, y + 0.3), 0.36 - z)
            out = less(out, gate, 0.01)
        return out + grain

    body = sculpt(sand, ((-1.6, -1.6, 0), (1.6, 1.6, 2.05)), 0.02, sandstone('#dfb878'), smooth=40)
    stand = disc(1.66, 0.12, stained('#f3ede0'), edge=0.04)
    tide = lathe([(1.6, 0.0), (1.6, sea, 0.03), (0, sea)], water('#62d3e0', 0.45))

    def foam(x, y, z):
        near = np.abs(beach(x, y) - sea - 0.004 * np.sin(17 * x) * np.sin(13 * y)) / 0.13 - 0.05
        return np.maximum(np.maximum(near * 0.5, np.abs(z - sea) - 0.014), np.hypot(x, y) - 1.55)

    out = [stand, place(body, z=0.12), place(tide, z=0.12)]
    if stage < 7:
        out.append(place(sculpt(foam, ((-1.6, -1.6, sea - 0.05), (1.6, 1.6, sea + 0.05)), 0.016, clay('#fbfdfd')), z=0.12))
    # The flag on the keep, and in the end afloat.
    d = state[4][4]
    pole = tube([(0, 0, 0), (0, 0, 0.62)], 0.018, boxwood())
    cloth = slab(outline([(0, 0), (0.42, 0.13), (0, 0.27)]), 0.02, felt('#e2553f'), edge=0.008)
    flag = join(pole, place(cloth, 0.012, 0.01, 0.34, tilt=-90))
    if stage < LAST:
        out.append(place(flag, 0, 0.16, 0.12 + 0.34 + 1.5 * (1 - 0.94 * d) - 0.16, roll=24 * d))
    else:
        out.append(place(flag, 0.1, -0.6, 0.12 + sea + 0.01, roll=80, tilt=8, turn=-24))
    # A bucket on the beach, that the sea lifts.
    tin = enamel('#2f6fb0')
    pail = lathe([(0.15, 0), (0.17, 0, 0.02), (0.235, 0.36), (0.255, 0.36, 0.012), (0.255, 0.4, 0.012), (0.215, 0.4), (0.15, 0.04), (0, 0.04)], tin)
    grip = tube([(0.24 * math.cos(b), -0.2 * math.sin(b), 0.36 + 0.06 * math.sin(b)) for b in np.linspace(0, math.pi, 20)], 0.014, steel())
    afloat = ease((sea - 0.3) / 0.2)
    out.append(place(join(pail, grip), 1.12 - 0.04 * afloat, -0.3 - 0.3 * afloat, 0.12 + max(float(beach(1.12, -0.3)), sea - 0.1), roll=18 * afloat, tilt=-6 * afloat, turn=-20 + 40 * afloat))
    shell = join(*(place(leaf(0.24, 0.1, clay('#f4d9cc'), cup=-0.03, curl=0.04, seed=k), turn=(k - 2) * 24) for k in range(5)))
    if sea < 0.42:
        out.append(place(shell, -1.02, -0.62 + 0.1, 0.12 + float(beach(-1.02, -0.4)) + 0.03, turn=30, tilt=6))
    return out


# ---------- drawing them ----------

for s in art.skins(
    daisy=dict(
        name='Flower', show=['stage-0', 'stage-6'], scene=daisy, about='A flower in a pot', table=paper('#ecdfcc'), fine=90,
        tile=glaze('#fdfaf1'), bar=cherry(),
        colors={'table': '#e6dccb', 'ink': '#3a2c26', 'mark': '#a8432f', 'mark-ink': '#fffaf2', 'last': '#d8a79a', 'good': '#3f6b36', 'bad': '#a8432f', 'tile-ink': '#3a2c26', 'key': '#fffaf0', 'key-ink': '#3a2c26', 'right': '#4d7a41', 'right-ink': '#fffdf5', 'pip': '#d9604f'},
    ),
    snowman=dict(
        name='Snowman', show=['stage-0', 'stage-6'], scene=snowman, about='A snowman on a stone', table=felt('#2b4259'), fine=60,
        tile=wax('#eef5fb'), bar=glass('#cfe6f2', 0.2),
        colors={'table': '#243a50', 'ink': '#f1f6fa', 'mark': '#f0b549', 'mark-ink': '#2a1f10', 'last': '#5d7f9c', 'good': '#9ad6a8', 'bad': '#f39a83', 'tile-ink': '#20364b', 'key': '#40607c', 'key-ink': '#f4f9fd', 'right': '#f0b549', 'right-ink': '#2a1f10', 'pip': '#e9f3fb'},
    ),
    sandcastle=dict(
        name='Sandcastle', show=['stage-0', 'stage-6'], scene=sandcastle, about='A sandcastle on a small beach', table=painted('#b9dfe3'), fine=92,
        tile=boxwood(), bar=driftwood(),
        colors={'table': '#a9d2d8', 'ink': '#173c48', 'mark': '#b8402c', 'mark-ink': '#fff8ec', 'last': '#7fb6bf', 'good': '#1c6249', 'bad': '#98301f', 'tile-ink': '#4a2c12', 'key': '#f2fafa', 'key-ink': '#173c48', 'right': '#1f6f86', 'right-ink': '#ffffff', 'pip': '#1f6f86'},
    ),
):
    for stage in range(LAST + 1):
        s.sprite(f'stage-{stage}', lambda: s.scene(stage), f'{s.about}, {"whole" if not stage else "at its end" if stage == LAST else f"step {stage} of {LAST} to its end"}. All stages lie on each other to the point', **STAGE)
    s.sprite('tile', lambda: tile(0.92, 1.12, 0.16, s.tile, corner=0.12, edge=0.045), 'What a letter lies on: the page writes it. Long words make it narrower, so keep the middle plain', **LETTER)
    s.sprite('blank', lambda: place(rounded_box(0.86, 0.12, 0.08, 0.03, s.bar), y=-0.47), 'The place of a letter that is not found', **LETTER)
    s.picture('table', lambda: plank(8, 8, s.table, 1, edge=0, corner=0), 'What lies behind everything, from above. It is cut to the shape of the screen, so keep it even', size=(7.6, 7.6), px=800, quality=s.fine)


# ---------- the start screen ----------


def cover():
    """A word half found, before a flower that has lost three petals. There is room all round, because a wide screen shows only the middle of it and a phone only a band."""
    row = []
    for k, one in enumerate('PET_L'):
        blank = one == '_'
        thing = rounded_box(0.86, 0.12, 0.08, 0.03, cherry()) if blank else inlay(tile(0.92, 1.12, 0.16, glaze('#fdfaf1'), corner=0.12, edge=0.045, seed=k), letter(one, 0.62, 'serif'), ink('#3a2c26'))
        row.append(place(thing, (k - 2) * 0.77 - 0.26, -2.25 + 0.03 * (k % 2) - 0.29 * blank, 0, turn=(3, -2, 2, 0, -3)[k], scale=0.72))
    return [*daisy(3), *row]


art.cover(cover, table=paper('#eadfca'), look=(-0.1, -0.6, 0.98), distance=19.6, power=1.12, height=23, turn=-10, light=48, fstop=9, focus=(0, -0.4, 2.2), samples=72)
art.icon(lambda: daisy(1), table=paper('#eadfca'), power=1.12, look=(0.05, -0.2, 2.0), distance=5.9, height=30, turn=-6, light=48, fstop=9)
