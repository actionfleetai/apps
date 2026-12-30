"""The small things in the cabinet: each function answers one of them, in its
own size. art.py fits them all to their cards."""
from cupboard import *


def tube(points, radius, material, steps=12, sides=20, seed=0):
    """A round bar bent through the points. `radius` is one number, or one for each point."""
    p = np.array(points, float)
    r = np.broadcast_to(np.asarray(radius, float), len(p)).copy()
    # A smooth way through all of them (Catmull and Rom's).
    ends = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]])
    way, wide = [], []
    for k in range(len(p) - 1):
        a, b, c, d = ends[k : k + 4]
        for t in np.linspace(0, 1, steps, endpoint=k == len(p) - 2):
            way.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3))
            wide.append(r[k] + (r[k + 1] - r[k]) * t)
    way = np.array(way)
    ahead = np.gradient(way, axis=0)
    ahead /= np.linalg.norm(ahead, axis=1)[:, None]
    side = np.cross(ahead[0], (0.3, 1, 0.2))
    turn = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    dots = []
    # Round ends: the bar grows thin within its own width.
    way = np.concatenate([[way[0] - ahead[0] * wide[0] * 0.5], way, [way[-1] + ahead[-1] * wide[-1] * 0.5]])
    ahead = np.concatenate([ahead[:1], ahead, ahead[-1:]])
    wide = [wide[0] * 0.55, *wide, wide[-1] * 0.55]
    for at, to, w in zip(way, ahead, wide):
        side = side - to * (side @ to)
        side /= np.linalg.norm(side)
        up = np.cross(to, side)
        dots += [at + (side * math.cos(a) + up * math.sin(a)) * w for a in turn]
    n = len(way)
    faces = [[k * sides + i, k * sides + (i + 1) % sides, (k + 1) * sides + (i + 1) % sides, (k + 1) * sides + i] for k in range(n - 1) for i in range(sides)]
    faces += [list(range(sides))[::-1], list(range((n - 1) * sides, n * sides))]
    return solid(dots, faces, material, seed, smooth=60)


def coloured(thing, others, which):
    """The same thing with more colours: `which(x, y, z)` of a face says which, 0 for its own."""
    for material in others:
        thing.data.materials.append(material)
    for face in thing.data.polygons:
        face.material_index = which(*face.center)
    return thing


def fan(edge, high, material, rows=40, turns=240, start=0.0, end=2 * math.pi, seed=0):
    """A shape seen from above: `edge(a)` is how far it goes each way, `high(u, a)` its height from the middle (u = 0) to there."""
    a = np.linspace(start, end, turns)
    u = np.linspace(0, 1, rows)
    dots = [(w * edge(b) * math.cos(b), w * edge(b) * math.sin(b), high(w, b)) for w in u for b in a]
    faces = [[k * turns + i, (k + 1) * turns + i, (k + 1) * turns + i + 1, k * turns + i + 1] for k in range(rows - 1) for i in range(turns - 1)]
    return solid(dots, faces, material, seed, smooth=70)


def standing(symbol, thick, material, edge=0.02):
    """A flat shape on its edge, facing the front."""
    return place(extrude(symbol, thick, material, edge=edge), 0, thick / 2, 0, tilt=-90, vary=0)


def along(thing, x=0.0, y=0.0, z=0.0):
    """A turned thing on its side, its top to the right."""
    return place(thing, x, y, z, roll=90, vary=0)


def sprig(material, long=0.3, wide=0.09):
    """A small leaf with a fold down its middle, from its stalk to the right."""
    dots, faces, n = [], [], 16
    for k in range(n + 1):
        t = k / n
        w = wide * math.sin(math.pi * t**0.8) ** 0.8
        dots += [(long * t, s * w, 0.05 * math.sin(math.pi * t) + abs(s) * w * 0.35) for s in (-1, -0.5, 0, 0.5, 1)]
    for k in range(n):
        faces += [[k * 5 + i, (k + 1) * 5 + i, (k + 1) * 5 + i + 1, k * 5 + i + 1] for i in range(4)]
    return solid(dots, faces, material, smooth=50)


def teapot():
    blue, cream = glaze('#2f6fae'), glaze('#f3ead6')
    body = lathe('M .16 0 L .19 .015 C .36 .07 .43 .24 .39 .37 C .355 .49 .25 .545 .16 .555', blue)
    coloured(body, [cream], lambda x, y, z: int(0.3 < z < 0.37))
    lid = lathe('M .175 .55 C .17 .6 .09 .64 .03 .645', blue)
    return join(
        body, lid, place(sphere(0.052, cream), 0, 0, 0.63),
        tube([(-0.33, 0, 0.17), (-0.45, 0, 0.24), (-0.49, 0, 0.38), (-0.55, 0, 0.5)], [0.1, 0.072, 0.052, 0.046], blue),
        tube([(0.33, 0, 0.46), (0.47, 0, 0.51), (0.57, 0, 0.42), (0.54, 0, 0.27), (0.36, 0, 0.16)], 0.036, blue),
    )


def key():
    metal = brass(0.5)
    parts = [extrude(ring(0.17, 0.066).move(0.17 * math.cos(a), 0.36 + 0.17 * math.sin(a)), 0.075, metal, 0.02) for a in (math.pi / 2, math.pi * 7 / 6, -math.pi / 6)]
    parts += [place(sphere(0.055, metal), 0, 0.36, -0.01), extrude(rect(0.11, 0.86, 0.02).move(0, -0.16), 0.08, metal, 0.03)]
    parts += [extrude(rect(w, 0.05, 0.02).move(0, y), 0.1, metal, 0.02) for w, y in ((0.17, 0.12), (0.15, 0.03), (0.13, -0.57))]
    parts += [extrude(rect(0.2, 0.085).move(0.12, -0.32), 0.05, metal, 0.01, z=0.015), extrude(rect(0.25, 0.085).move(0.14, -0.48), 0.05, metal, 0.01, z=0.015), extrude(rect(0.05, 0.2).move(0.2, -0.4), 0.05, metal, 0.01, z=0.015)]
    return place(join(*parts), turn=-38)


def shell():
    wide = math.radians(74)
    rib = lambda a: math.cos((a - math.pi / 2) / wide * math.pi * 6.5)
    thing = fan(
        lambda a: 0.82 - 0.13 * ((a - math.pi / 2) / wide) ** 2 + 0.018 * rib(a),
        lambda u, a: (0.3 * math.sin(math.pi * min(1, u * 0.82 + 0.18)) + 0.026 * u * rib(a)) * (1 - 0.35 * ((a - math.pi / 2) / wide) ** 4) + 0.02,
        glaze('#f0a08e'), 60, 300, math.pi / 2 - wide, math.pi / 2 + wide,
    )
    far = lambda x, y: math.hypot(x, y)
    coloured(thing, [glaze('#fbdccb'), glaze('#dd6f68')], lambda x, y, z: 2 if 0.31 < far(x, y) < 0.37 or 0.53 < far(x, y) < 0.61 else 1 if 0.37 < far(x, y) < 0.44 or far(x, y) > 0.7 else 0)
    ears = slab(outline([(-0.2, -0.06), (0.2, -0.06), (0.15, 0.13), (-0.15, 0.13)]), 0.08, glaze('#f0a08e'), 0.03)
    return join(thing, ears)


def acorn():
    nut = lathe('M 0 0 C .012 0 .016 .035 .035 .05 C .2 .1 .265 .28 .25 .47 L .1 .5', stained('#b9742f', coat=0.8))
    cap = lathe('M .2 .43 L .275 .425 C .33 .46 .3 .6 .2 .665 C .13 .7 .07 .71 .03 .71', stained('#6b4a2b', coat=0.0), sides=160)
    dots = np.array([v.co for v in cap.data.vertices])
    a, r = np.arctan2(dots[:, 1], dots[:, 0]), np.hypot(dots[:, 0], dots[:, 1])
    bumps = 0.022 * np.cos(a * 16) * np.cos(dots[:, 2] * 75) * np.clip(r / 0.2, 0, 1)
    dots[:, :2] *= (1 + bumps / np.maximum(r, 0.05))[:, None]
    dots[:, 2] += bumps * 0.6
    cap.data.vertices.foreach_set('co', dots.astype('f').ravel())
    return place(join(nut, cap, tube([(0, 0, 0.7), (0.01, 0, 0.78), (0.05, 0, 0.86)], [0.032, 0.026, 0.034], stained('#6b4a2b', coat=0.0))), roll=-58, turn=-14)


def boat():
    shape = [(0.52 * math.sin(t), 0.17 * math.copysign(abs(math.cos(t)) ** 0.8, math.cos(t))) for t in np.linspace(-math.pi, math.pi, 80, endpoint=False)]
    hull = coloured(slab(outline(shape), 0.24, painted('#c23b2c'), 0.01, foot=0.15, steps=12), [painted('#f6efdf')], lambda x, y, z: int(z > 0.185))
    deck = place(extrude(outline(shape).scale(0.9, 0.8), 0.02, maple(), 0), 0, 0, 0.235)
    sail, jib = clay('#86bfdc'), clay('#f0b83c')
    return place(join(
        hull, deck, place(lathe([(0.022, 0), (0.022, 0.86), (0.012, 0.88)], walnut()), 0.04, 0, 0.23),
        place(standing(outline([(0, 0), (0.45, 0.02), (0.36, 0.26), (0.2, 0.52), (0, 0.74)]), 0.02, sail, 0.004), 0.075, 0, 0.34),
        place(standing(outline([(0, 0), (-0.44, 0.0), (-0.21, 0.27), (0, 0.66)]), 0.02, jib, 0.004), 0.005, -0.01, 0.34),
        tube([(0.06, 0, 0.33), (0.48, 0, 0.34)], 0.014, walnut()),
        place(standing(outline([(0, 0), (0.15, -0.045), (0, -0.09)]), 0.012, painted('#c23b2c'), 0.002), 0.05, 0, 1.1),
    ), turn=14)


def mushroom():
    stem = lathe('M .12 0 C .17 .02 .17 .1 .125 .2 C .1 .3 .1 .4 .12 .5', clay('#f2e6cf'))
    skirt = lathe('M .1 .345 L .19 .3 L .195 .315 L .11 .385', clay('#f7eedb'))
    cap = lathe('M .1 .44 C .25 .42 .38 .4 .43 .4 C .47 .41 .455 .47 .43 .53 C .36 .72 .2 .81 .03 .82', plastic('#cf2f26', coat=0.7))
    coloured(cap, [clay('#f2e6cf')], lambda x, y, z: int(z < 0.425 and math.hypot(x, y) < 0.42))
    dots = []
    for a, up, r in ((-100, 0.5, 0.058), (-62, 0.62, 0.045), (-135, 0.62, 0.05), (-90, 0.74, 0.06), (-30, 0.5, 0.05), (-165, 0.5, 0.045), (20, 0.7, 0.05), (150, 0.73, 0.05), (-72, 0.45, 0.028), (-125, 0.46, 0.03)):
        far = 0.45 * math.sqrt(max(0, 1 - ((up - 0.4) / 0.425) ** 2))
        dots.append(place(sphere(r, clay('#fff6e6')), far * math.cos(math.radians(a)), far * math.sin(math.radians(a)), up - r * 1.2))
    return join(stem, skirt, cap, *dots)


def bell():
    metal = gold(0.3)
    body = lathe('M .33 0 L .4 .005 C .415 .02 .41 .04 .395 .05 C .3 .13 .27 .26 .25 .38 C .235 .47 .17 .53 .05 .545 L .05 .56 L .075 .58 L .05 .6', metal)
    grip = lathe('M .05 .59 C .08 .64 .085 .7 .055 .76 C .045 .8 .06 .83 .075 .87 C .08 .93 .04 .96 0 .96', stained('#8c2f2a', coat=0.8))
    lines = lathe([(0.26, 0.3), (0.283, 0.3, 0.008), (0.279, 0.33, 0.008), (0.25, 0.33)], metal)
    return place(join(body, grip, lines, place(sphere(0.07, brass(0.8)), 0, 0, -0.07)), tilt=8, roll=14)


def candle():
    dish = lathe([(0.2, 0), (0.24, 0, 0.02), (0.43, 0.09, 0.03), (0.445, 0.12, 0.012), (0.42, 0.125, 0.01), (0.25, 0.04, 0.06), (0.135, 0.04, 0.02), (0.135, 0.17, 0.015), (0.11, 0.17)], enamel('#25705f'))
    stick = lathe([(0.1, 0.05), (0.1, 0.6, 0.03), (0.075, 0.59)], wax('#f4e6c2'))
    drips = [tube([(0.098 * math.cos(a), 0.098 * math.sin(a), 0.585), (0.106 * math.cos(a), 0.106 * math.sin(a), 0.5), (0.104 * math.cos(a), 0.104 * math.sin(a), low)], [0.02, 0.022, 0.03], wax('#f4e6c2')) for a, low in ((-1.9, 0.38), (-1.1, 0.46), (-0.3, 0.33))]
    flame = lathe('M 0 0 C .07 .01 .085 .07 .06 .13 C .045 .18 .015 .22 0 .27', plastic('#ffab1f', coat=0.6))
    heart = lathe('M 0 0 C .035 .01 .04 .05 .028 .08 C .02 .1 .01 .12 0 .13', plastic('#fff0b0'))
    return join(dish, stick, *drips, tube([(0, 0, 0.58), (0, 0, 0.66)], 0.011, ink()), place(flame, 0, 0, 0.635), place(heart, 0, -0.06, 0.65), tube([(0.41, 0, 0.12), (0.52, 0, 0.17), (0.6, 0, 0.12), (0.55, 0, 0.05), (0.4, 0, 0.07)], 0.022, enamel('#25705f')))


def spinner():
    body = lathe('M .012 0 C .03 .02 .04 .05 .07 .09 C .16 .2 .42 .25 .43 .36 C .43 .45 .2 .45 .09 .5 C .05 .53 .045 .6 .045 .72 L .06 .76 C .06 .8 .03 .81 0 .81', painted('#6b4aa0', coat=0.8))
    coloured(body, [painted('#f2bd3c', coat=0.8), painted('#f3ead8', coat=0.8)], lambda x, y, z: 1 if 0.2 < math.hypot(x, y) < 0.28 or z > 0.7 else 2 if 0.345 < math.hypot(x, y) < 0.385 else 0)
    return place(body, roll=20, tilt=-10)


def pear():
    skin = plastic('#a7b833', coat=0.35)
    body = lathe('M .02 .03 C .05 0 .1 0 .16 0 C .34 .02 .4 .18 .35 .32 C .3 .46 .19 .5 .175 .64 C .165 .75 .1 .8 .02 .77', skin, sides=128)
    return join(body, tube([(0, 0, 0.75), (0.02, 0, 0.84), (0.07, 0, 0.93)], [0.02, 0.018, 0.026], walnut()), place(sprig(plastic('#3f7d3a'), 0.36, 0.1), 0.02, -0.02, 0.83, turn=-14, roll=-14))


def cherries():
    red, green = plastic('#b3122a', coat=1.0), plastic('#5c7a2e')
    balls = [place(sphere(0.235, red), -0.27, 0, 0), place(sphere(0.235, red), 0.27, -0.06, 0)]
    stems = [tube([(-0.27, 0, 0.45), (-0.22, 0, 0.66), (0.04, 0.02, 0.96)], [0.016, 0.013, 0.02], green), tube([(0.27, -0.06, 0.45), (0.23, -0.03, 0.7), (0.05, 0.02, 0.96)], [0.016, 0.013, 0.02], green)]
    return join(*balls, *stems, place(sprig(plastic('#3f8a3f'), 0.5, 0.14), 0.05, 0.0, 0.95, turn=-16, roll=12))


def button():
    face = plastic('#ee7a1f', coat=0.6)
    body = disc(0.43, 0.13, face, edge=0.045, rim=0.09, dish=0.05)
    return holes(body, [(x, y) for x in (-0.095, 0.095) for y in (-0.095, 0.095)], 0.052, 0.07, bowl=False, lip=0.012, inside=ink('#4a2008'))


def spool():
    wood, thread = maple(), leather('#e0468f')
    ends = [lathe([(0.24, 0), (0.33, 0, 0.02), (0.33, 0.07, 0.025), (0.2, 0.12, 0.02), (0.1, 0.12)], wood), place(lathe([(0.1, 0), (0.2, 0, 0.02), (0.33, 0.05, 0.025), (0.33, 0.12, 0.02), (0.08, 0.12, 0.01), (0.08, 0.02), (0, 0.02)], wood), 0, 0, 0.66)]
    rows = 24
    wound = [(0.245 + 0.012 * math.cos(2 * math.pi * k / 8), 0.11 + 0.56 * k / (8 * rows)) for k in range(8 * rows + 1)]
    tail = tube([(0.2, -0.17, 0.4), (0.3, -0.2, 0.28), (0.4, -0.24, 0.02), (0.55, -0.12, 0.015), (0.6, 0.1, 0.015)], 0.014, thread)
    return join(*ends, lathe(wound, thread, smooth=80), tail)


def balloon():
    silk = [painted(c) for c in ('#1f8a94', '#f6ecd8', '#ee8a3a')]
    bag = lathe('M .09 .34 C .13 .42 .4 .56 .42 .82 C .43 1.04 .24 1.2 .02 1.21', silk[0], sides=144)
    coloured(bag, silk[1:], lambda x, y, z: (int((math.atan2(y, x) / (2 * math.pi) + 1) * 12 + 0.5) % 4 + 1) % 4 % 3)
    basket = coloured(lathe([(0.09, 0), (0.105, 0, 0.02), (0.12, 0.15, 0.01), (0.1, 0.16)], cork('#a8743c')), [leather('#5b3420')], lambda x, y, z: int(z > 0.12))
    ropes = [tube([(0.105 * math.cos(a), 0.105 * math.sin(a), 0.14), (0.095 * math.cos(a), 0.095 * math.sin(a), 0.36)], 0.007, ink('#4b3524'), 3, 8) for a in np.arange(6) * math.pi / 3 + 0.2]
    return join(bag, basket, *ropes)


def cactus():
    pot = lathe([(0.17, 0), (0.2, 0, 0.02), (0.255, 0.24, 0), (0.29, 0.24, 0.015), (0.3, 0.33, 0.015), (0.26, 0.33, 0.01), (0.25, 0.29), (0, 0.29)], terracotta('#c06a3e'))
    green = plastic('#4c8f4a')

    def ribbed(thing, much=0.09, n=9):
        """Pressed into ribs round its own middle."""
        dots = np.array([v.co for v in thing.data.vertices])
        dots[:, :2] *= (1 + much * np.cos(np.arctan2(dots[:, 1], dots[:, 0]) * n))[:, None]
        thing.data.vertices.foreach_set('co', dots.astype('f').ravel())
        return thing

    body = ribbed(lathe('M .13 0 C .19 .1 .2 .36 .17 .5 C .14 .6 .06 .63 0 .63', green, sides=144, smooth=70))
    bud = ribbed(lathe('M .05 0 C .1 .03 .11 .16 .09 .22 C .07 .27 .03 .28 0 .28', green, sides=144, smooth=70), 0.08, 8)
    petals = [place(sprig(plastic('#ef6f9a'), 0.13, 0.045), 0, 0, 0.9, turn=a, roll=-35) for a in range(0, 360, 45)]
    return join(
        pot, place(body, 0, 0, 0.27), tube([(-0.12, 0, 0.5), (-0.28, 0, 0.5), (-0.33, 0, 0.6)], 0.055, green), place(bud, -0.33, 0, 0.56),
        tube([(0.12, 0, 0.42), (0.27, 0, 0.42), (0.31, 0, 0.5)], 0.05, green), place(bud, 0.31, 0, 0.47, scale=0.85), *petals, place(sphere(0.035, plastic('#f7cf4a')), 0, 0, 0.9),
    )


def umbrella():
    ribs = 8
    # The cloth hangs a little between its ribs.
    slack = lambda a: 0.5 - 0.5 * math.cos(a * ribs)
    silk = painted('#7b4bb0')
    top = fan(lambda a: 0.52 * (1 - 0.1 * slack(a)), lambda u, a: 0.92 - 0.3 * u**2.1 - 0.02 * u * slack(a), silk, 30, 193)
    coloured(top, [painted('#e9d9f2')], lambda x, y, z: int((math.atan2(y, x) / (2 * math.pi) + 1) * ribs) % 2)
    pole = tube([(0, 0, 1.0), (0, 0, 0.5), (0, 0, 0.12)], [0.012, 0.014, 0.016], steel())
    hook = tube([(0, 0, 0.16), (0, 0, 0.0), (0.05, 0, -0.08), (0.13, 0, -0.07), (0.16, 0, 0.0)], 0.03, walnut(coat=0.8))
    return place(join(top, pole, hook), roll=-24, tilt=16)


def lighthouse():
    white, red = painted('#f7f1e4'), painted('#c8372d')
    # A tower turned from one line has long faces: the bands need short ones.
    rows = [(0.25 - 0.095 * (k / 40) ** 0.7, 0.08 + 0.8 * k / 40) for k in range(41)]
    tower = coloured(lathe(rows, white, smooth=60), [red], lambda x, y, z: int((z - 0.08) / 0.16) % 2)
    gallery = lathe([(0.15, 0.87), (0.225, 0.87, 0.01), (0.225, 0.91, 0.01), (0.1, 0.91)], slate('#3b4650'))
    lamp = lathe([(0.115, 0.9), (0.115, 1.06), (0.05, 1.06)], plastic('#ffd04a', coat=1.0))
    bars = [tube([(0.12 * math.cos(a), 0.12 * math.sin(a), 0.9), (0.12 * math.cos(a), 0.12 * math.sin(a), 1.06)], 0.01, slate('#3b4650'), 2, 8) for a in np.arange(8) * math.pi / 4 + 0.2]
    roof = lathe('M .1 1.05 L .16 1.05 C .15 1.12 .08 1.17 .02 1.2', red)
    door = place(standing(outline([(-0.05, 0), (0.05, 0), (0.05, 0.1), (0.03, 0.14), (0, 0.15), (-0.03, 0.14), (-0.05, 0.1)]), 0.05, slate('#3b4650'), 0.008), 0, -0.235, 0.1)
    return join(tower, gallery, lamp, *bars, roof, place(sphere(0.03, slate('#3b4650')), 0, 0, 1.17), pebble_shape(0.86, 0.66, 0.2, pebble('#8d8a80'), seed=4), place(pebble_shape(0.36, 0.3, 0.2, pebble('#77756e'), seed=9), 0.3, -0.18, 0), door)


def anchor():
    iron = enamel('#2c3d50')
    arc = [(0.36 * math.cos(a), 0.03 + 0.4 * math.sin(a) - 0.0) for a in np.linspace(math.radians(200), math.radians(340), 24)]
    parts = [tube([(x, y - 0.03, 0.06) for x, y in arc[::4] + arc[-1:]], [0.03, 0.045, 0.055, 0.062, 0.055, 0.045, 0.03], iron)]
    parts += [tube([(0, 0.34, 0.06), (0, -0.35, 0.06)], [0.04, 0.055], iron), tube([(-0.24, 0.22, 0.06), (0.24, 0.22, 0.06)], 0.038, iron), extrude(ring(0.115, 0.042).move(0, 0.44), 0.07, iron, 0.02, z=0.025)]
    parts += [place(sphere(0.05, iron), x, 0.22, 0.01) for x in (-0.25, 0.25)]
    for side in (-1, 1):
        parts.append(extrude(outline([(side * 0.27, -0.2), (side * 0.47, -0.16), (side * 0.41, 0.09)]), 0.07, iron, 0.02, z=0.025))
    rope = tube([(0.02, 0.36, 0.09), (0.1, 0.44, 0.13), (0.0, 0.56, 0.12), (-0.14, 0.42, 0.1), (-0.2, 0.05, 0.13), (0.02, -0.05, 0.14), (0.2, -0.16, 0.12), (0.12, -0.3, 0.13)], 0.027, linen('#d8b478'))
    return place(join(*parts, rope), turn=14)


def drum():
    blue, metal = painted('#27468a', coat=0.6), gold(0.2)
    side = lathe([(0.36, 0), (0.38, 0.02), (0.38, 0.4), (0.36, 0.42)], blue)
    hoops = [place(lathe([(0.36, 0), (0.41, 0, 0.015), (0.41, 0.065, 0.015), (0.37, 0.065)], painted('#c8372d', coat=0.6)), 0, 0, z) for z in (0, 0.375)]
    n = 9
    cord = [tube([(0.392 * math.cos(a), 0.392 * math.sin(a), low), (0.392 * math.cos(a + math.pi / n / 2), 0.392 * math.sin(a + math.pi / n / 2), 0.22), (0.392 * math.cos(a + math.pi / n), 0.392 * math.sin(a + math.pi / n), 0.44 - low)], 0.013, metal, 5, 10) for k in range(2 * n) for a, low in [(k * math.pi / n, 0.06 if k % 2 else 0.38)]]
    stick = lathe([(0.018, 0), (0.024, 0.52), (0.02, 0.56), (0.045, 0.6, 0.03), (0.045, 0.66, 0.03), (0.01, 0.69)], maple())
    return join(side, *hoops, place(disc(0.372, 0.03, paper('#f8f0dd'), 0.01), 0, 0, 0.417), *cord, place(stick, -0.36, -0.14, 0.475, roll=88, turn=24), place(stick, 0.34, -0.2, 0.515, roll=88, turn=152))


def leaf():
    # Out one side, lobe by lobe, and back on the other.
    t = np.linspace(0, 1, 140)
    lobes = np.cos(t * math.pi * 7 + 3.0)
    half = 0.27 * np.sin(math.pi * np.clip(t, 0, 1) ** 0.8) ** 0.6 * (1 + 0.34 * np.sign(lobes) * np.abs(lobes) ** 0.65) + 0.012
    # The lobes lean towards the tip.
    y = -0.42 + 0.92 * t + 0.25 * half * np.sin(math.pi * t)
    shape = outline([*zip(half, y), *zip(-half[::-1], y[::-1])])
    body = slab(shape, 0.035, clay('#dc7420'), 0.008)
    veins = line([(0, -0.6), (0, 0.42)], 0.02)
    for up in (-0.24, -0.03, 0.18):
        for side in (-1, 1):
            veins = veins + line([(0, up - 0.06), (side * 0.2, up + 0.07)], 0.011)
    return place(join(body, extrude(veins, 0.012, clay('#f6c878'), 0, z=0.031), tube([(0, -0.4, 0.02), (0.01, -0.52, 0.03), (0.05, -0.64, 0.04)], [0.016, 0.015, 0.024], leather('#a9541a'))), turn=-32)


def can():
    mint, dark = enamel('#7cc4a4'), enamel('#4d9a7c')
    body = coloured(lathe([(0.24, 0), (0.29, 0, 0.02), (0.29, 0.035), (0.265, 0.42), (0.265, 0.45, 0.01), (0.22, 0.45, 0.01), (0.2, 0.36), (0, 0.36)], mint), [dark], lambda x, y, z: int(z < 0.035 or z > 0.42 and math.hypot(x, y) > 0.2))
    rose = place(lathe([(0.035, 0), (0.1, 0.11, 0.01), (0.1, 0.13, 0.01), (0, 0.145)], dark), -0.495, 0, 0.525, roll=-42)
    return place(join(
        body, tube([(-0.23, 0, 0.1), (-0.36, 0, 0.29), (-0.51, 0, 0.55)], [0.058, 0.042, 0.034], mint), rose, tube([(-0.235, 0, 0.4), (-0.4, 0, 0.36)], 0.014, dark),
        tube([(0.25, 0, 0.08), (0.47, 0, 0.16), (0.48, 0, 0.42), (0.26, 0, 0.66), (0.0, 0, 0.68), (-0.16, 0, 0.44)], 0.028, dark),
    ), turn=12)


def train():
    green, red, black, metal = painted('#2f7a4a', coat=0.7), painted('#c8372d', coat=0.7), painted('#2b2a2c', coat=0.6), gold(0.2)
    wheel = lambda r: lathe([(r, 0), (r, 0.06, 0.012), (r * 0.8, 0.06), (r * 0.72, 0.04), (r * 0.3, 0.04), (r * 0.25, 0.08, 0.01), (0, 0.08)], red)
    parts = [rounded_box(0.94, 0.3, 0.08, 0.02, black)]
    parts = [place(parts[0], 0, 0, 0.17)]
    parts += [along(lathe([(0.16, 0), (0.165, 0, 0.01), (0.165, 0.56, 0.02), (0.1, 0.59), (0.05, 0.6)], green), -0.12 + 0.0, 0, 0.41)]
    parts += [along(lathe([(0.15, 0), (0.172, 0, 0.004), (0.172, 0.03, 0.004), (0.15, 0.03)], metal), x, 0, 0.41) for x in (0.04, 0.26)]
    parts += [place(rounded_box(0.3, 0.36, 0.44, 0.02, green), -0.28, 0, 0.24), place(rounded_box(0.4, 0.46, 0.05, 0.022, red), -0.28, 0, 0.68), place(rounded_box(0.15, 0.4, 0.15, 0.02, paper('#f7e7b8')), -0.28, 0, 0.45)]
    parts += [place(lathe('M .055 0 L .05 .14 C .05 .2 .1 .22 .105 .28 L .08 .29', black), 0.31, 0, 0.55), place(lathe('M .06 0 C .07 .06 .06 .1 0 .11', metal), 0.06, 0, 0.56)]
    parts += [place(wheel(0.135), x, -0.15, 0.135, tilt=-90) for x in (-0.29, 0.02)] + [place(wheel(0.1), x, -0.15, 0.1, tilt=-90) for x in (0.27, 0.45)]
    parts += [place(rounded_box(0.1, 0.34, 0.07, 0.02, red), 0.49, 0, 0.16), place(tube([(-0.29, 0, 0), (0.02, 0, 0)], 0.018, metal), 0, -0.24, 0.135)]
    return place(join(*parts), turn=-20)


def birdhouse():
    wall, roof = painted('#f0b93a'), painted('#3a78a8')
    front = outline([(-0.26, 0), (0.26, 0), (0.26, 0.42), (0, 0.68), (-0.26, 0.42)])
    parts = [standing(front, 0.42, wall, 0.012)]
    for side in (-1, 1):
        board = rounded_box(0.47, 0.58, 0.05, 0.012, roof, seed=side + 1)
        parts.append(place(board, side * 0.165, -0.02, 0.555, roll=side * 45))
    parts += [place(lathe([(0.075, 0), (0.115, 0, 0.004), (0.115, 0.03, 0.01), (0.078, 0.03, 0.006)], painted('#f7efdc')), 0, -0.205, 0.38, tilt=-90), place(lathe([(0.074, 0), (0.074, 0.034)], ink('#2b1c10')), 0, -0.205, 0.38, tilt=-90)]
    parts += [place(lathe([(0.022, 0), (0.022, 0.17, 0.01), (0, 0.17)], walnut()), 0, -0.2, 0.2, tilt=-90), place(rounded_box(0.62, 0.54, 0.045, 0.012, painted('#f7efdc')), 0, 0, -0.045)]
    return place(join(*parts), turn=28)


def starfish():
    arms = lambda a: 0.5 + 0.5 * math.cos((a - math.pi / 2) * 5)
    edge = lambda a: 0.2 + 0.31 * arms(a) ** 1.5
    skin = sandstone('#e0563f')
    body = fan(edge, lambda u, a: 0.02 + 0.13 * (1 - u**2.2) ** 0.55 * (0.45 + 0.55 * (1 - u) + 0.25 * arms(a) ** 3), skin, 50, 361)
    dots = []
    for k in range(5):
        a = math.pi / 2 + k * 2 * math.pi / 5
        for n in range(1, 7):
            u = n * 0.072
            dots.append(place(sphere(0.026 - n * 0.0018, clay('#fbdcae')), u * math.cos(a), u * math.sin(a), 0.128 - n * 0.0125))
    return place(join(body, place(sphere(0.034, clay('#fbdcae')), 0, 0, 0.115), *dots), turn=10)


# In this order they are picture-1 to picture-24. 'top' is seen from above, the rest from the front.
THINGS = [
    ('A blue teapot', teapot, 'stand'), ('A brass key', key, 'top'), ('A pink scallop shell', shell, 'top'), ('An acorn', acorn, 'stand'), ('A red sailing boat', boat, 'stand'), ('A red mushroom with white spots', mushroom, 'stand'),
    ('A golden bell', bell, 'stand'), ('A candle', candle, 'stand'), ('A purple spinning top', spinner, 'stand'), ('A green pear', pear, 'stand'), ('Two cherries', cherries, 'stand'), ('An orange button', button, 'top'),
    ('A spool of thread', spool, 'stand'), ('A hot-air balloon', balloon, 'stand'), ('A cactus in a pot', cactus, 'stand'), ('A purple umbrella', umbrella, 'stand'), ('A lighthouse', lighthouse, 'stand'), ('An anchor', anchor, 'top'),
    ('A blue drum', drum, 'stand'), ('An autumn leaf', leaf, 'top'), ('A watering can', can, 'stand'), ('A green engine', train, 'stand'), ('A yellow birdhouse', birdhouse, 'stand'), ('A starfish', starfish, 'top'),
]
