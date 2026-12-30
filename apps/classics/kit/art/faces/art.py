"""Draws the faces of the computer players: blender/run kit/art/faces/art.py

Eight turned peg dolls, head and shoulders, each painted in a colour of its own.
After the script, name some to draw only those: `face-pip`. `--out DIR` writes
to DIR/faces, `--draft` is quick and rough."""
from PIL import Image, ImageFilter

from cupboard import *
from workshop.materials import _recipe, _wood
from workshop.shapes import _attribute, _points
from workshop.skins import _image
from workshop.studio import shoot

# Blender brings it along, once the cupboard is open.
import bpy
from mathutils import Matrix, Vector

PX = 192
# The middle of every head is the origin, and this is its size: 1 is the picture.
R = 0.25
# The body, from the neck down past the lower edge.
BODY = [(0.335, -0.95), (0.335, -0.42, 0.12), (0.235, -0.262, 0.07), (0.115, -0.225, 0.02), (0.105, -0.15)]


@_recipe
def skin_wood(g, p, light, middle, dark, cheek):
    """Bare wood with a breath of colour rubbed into the cheeks."""
    wood, plain = _wood(g, p, (light, middle, dark), rings=6, late=0.24, wave=0.16, fibre=0.14, cloud=0.2, coat=0.3)
    rouge = g.surface(cheek, 0.45, coat=0.3, coat_rough=0.17, shine=0.42)
    return g.node('ShaderNodeMixShader', {0: g.attribute('blush', out='Fac'), 1: wood, 2: rouge}), plain


MAPLE = ('#f6dfbb', '#eed0a4', '#d5ab78', '#e58c74')
PEAR = ('#eebf93', '#e2a977', '#bd7f50', '#d56f54')
OAK = ('#cf9a68', '#bd8453', '#8f5c36', '#b9583c')
WALNUT = ('#a8714a', '#935d3a', '#673c23', '#a4472f')
DARK, WHITE, CREAM = '#241c1a', '#fbf6ea', '#f3e7cf'


# ---------- shapes on a doll ----------


def ball(x, y, z, r, material, seed=0, squash=(1, 1, 1)):
    thing = sphere(r, material, seed)
    thing.data.transform(Matrix.Translation((x, y, z)) @ Matrix.Diagonal((*squash, 1)) @ Matrix.Translation((0, 0, -r)))
    return thing


def wire(points, r, material, closed=False, seed=0, thin=False):
    """A round thread through the points; `thin` draws its ends out, as a brush does."""
    p = np.array(points, float)
    n, sides = len(p), 16
    way = np.roll(p, -1, 0) - np.roll(p, 1, 0) if closed else np.gradient(p, axis=0)
    way /= np.linalg.norm(way, axis=1)[:, None]
    ref = np.where(np.abs(way[:, 1:2]) > 0.8, (1.0, 0, 0), (0, 1.0, 0))
    u = np.cross(way, ref)
    u /= np.linalg.norm(u, axis=1)[:, None]
    v = np.cross(way, u)
    wide = r * (0.35 + 0.65 * np.sin(np.linspace(0, math.pi, n)) ** 0.6) if thin else np.full(n, r)
    a = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    rows = p[:, None] + wide[:, None, None] * (np.cos(a)[None, :, None] * u[:, None] + np.sin(a)[None, :, None] * v[:, None])
    faces = [[i * sides + k, i * sides + (k + 1) % sides, (i + 1) % n * sides + (k + 1) % sides, (i + 1) % n * sides + k] for i in range(n if closed else n - 1) for k in range(sides)]
    if not closed:
        faces += [list(range(sides))[::-1], list(range((n - 1) * sides, n * sides))]
    return solid(rows.reshape(-1, 3), faces, material, seed, 'x', smooth=60, name='wire')


def arc(x, z, w, h, n=24):
    """Points from left to right, `h` lower in the middle than at the ends."""
    t = np.linspace(-1, 1, n)
    return [(x + w * k, z - h * (1 - k * k)) for k in t]


def on_head(x, z, out=0.0):
    r = R + out
    return (x, -math.sqrt(max(r * r - x * x - z * z, 0)), z)


_side = profile(BODY)[::-1]


def on_body(x, z, out=0.0):
    r = np.interp(z, _side[::-1, 1], _side[::-1, 0]) + out
    return (x, -math.sqrt(max(r * r - x * x, 0)), z)


def spot(x, z, w, h, material, on=on_head, lift=0.0015):
    """An oval of paint that follows what it is on."""
    points, faces, turn = [on(x, z, lift)], [], 32
    rings = 5
    for k in range(1, rings + 1):
        points += [on(x + w * k / rings * math.cos(a), z + h * k / rings * math.sin(a), lift) for a in np.linspace(0, 2 * math.pi, turn, endpoint=False)]
    for i in range(turn):
        j = (i + 1) % turn
        faces.append([0, 1 + i, 1 + j])
        faces += [[1 + k * turn + i, 1 + (k + 1) * turn + i, 1 + (k + 1) * turn + j, 1 + k * turn + j] for k in range(rings - 1)]
    return solid(points, faces, material, smooth=80, name='spot')


def painted_line(points, r, material, on=on_head):
    """A brush stroke: a thread sunk by half into the surface."""
    return wire([on(x, z, -0.45 * r) for x, z in points], r, material, thin=True)


def shell(thick, opening, material, low=-0.3, locks=0, groove_=0.006, seed=0, more=None, parted=0.0):
    """Hair, carved: a cap about the head with the face, an egg `opening` = (z, w, h), taken out of its front.
    `locks` is how many strands go round from the crown, `low` where it ends."""
    oz, ow, oh = opening

    def field(x, y, z):
        far = np.sqrt(x * x + y * y + z * z)
        f = far - (R + thick)
        if locks:
            round_ = np.arctan2(x, -(y - 0.02))
            f = f + groove_ * (1 - np.abs(np.sin(round_ * locks / 2 + 5 * z * np.sign(x)))) ** 2 * np.clip((R + thick - z) * 8, 0, 1)
        if parted:
            f = f + parted * np.exp(-(x / 0.012) ** 2) * (y < 0.1)
        if more:
            f = more(f, x, y, z)
        f = less(f, (np.sqrt((x / ow) ** 2 + ((y + 0.28) / 0.26) ** 2 + ((z - oz) / oh) ** 2) - 1) * min(ow, oh), 0.014)
        return less(f, z - low, 0.02) if low > -0.3 else f

    return sculpt(field, ((-0.36, -0.34, -0.5), (0.36, 0.36, 0.36)), 0.0085, material, seed)


def doll(wood, coat_, seed, brows=DARK, eyes=0.0, smile=(0.052, 0.022), brow=(0.034, -0.012), eye=0.026, mouth=DARK):
    """What all of them share: the body, the head and the painted face."""
    head = ball(0, 0, 0, R, skin_wood(*wood), seed)
    co = _points(head.data)
    blush = np.zeros(len(co))
    for side in (-1, 1):
        d = np.hypot(co[:, 0] - side * 0.135, co[:, 2] + 0.062)
        blush = np.maximum(blush, 0.62 * np.clip(1.25 - d / 0.052, 0, 1) ** 1.2 * (co[:, 1] < 0))
    _attribute(head.data, 'blush', 'FLOAT', blush)
    parts = [lathe(BODY, coat_, seed), head, ball(0, -R - 0.004, -0.045, 0.026, skin_wood(*wood), seed + 1, (1, 0.8, 0.9))]
    for side in (-1, 1):
        parts.append(spot(side * 0.082, eyes, eye, eye * 1.28, lacquer(DARK)))
        parts.append(spot(side * 0.082 - 0.008, eyes + 0.011, 0.0075, 0.0085, card('#ffffff'), lift=0.0035))
        if brows:
            w, h = brow
            parts.append(painted_line(arc(side * 0.085, eyes + 0.062, w, h), 0.0085, ink(brows)))
    if smile:
        parts.append(painted_line(arc(0, -0.098, *smile), 0.0075, ink(mouth)))
    return parts


def collar(material, low, thick=0.014):
    """A round collar that lies on the shoulders."""
    z = np.linspace(low, -0.232, 16)
    side = [(np.interp(h, _side[::-1, 1], _side[::-1, 0]) + thick, h) for h in z]
    return lathe([(side[0][0] - 0.03, low - 0.004), (side[0][0] - 0.004, low - 0.008, 0.004), *side], material, 9)


def turned(points, material, seed=0, grain='z', **where):
    return place(lathe(points, material, seed, grain), **where)


# ---------- the eight ----------


def pip():
    """A child in a pointed cap."""
    yellow, white = painted('#f2b01e'), painted(CREAM)
    cap = turned([(0.2, 0), (0.262, 0.0, 0.03), (0.262, 0.03, 0.03), (0.2, 0.15, 0.12), (0.07, 0.31, 0.06), (0.03, 0.345)], yellow, 1, z=0.085, tilt=-3, roll=5)
    band = turned([(0.24, 0), (0.279, 0.0, 0.024), (0.279, 0.075, 0.024), (0.22, 0.075)], white, 2, z=0.07, tilt=-3, roll=5)
    freckles = [spot(s * x, z, 0.0062, 0.0062, ink('#a85a32')) for s in (-1, 1) for x, z in ((0.105, -0.045), (0.135, -0.038), (0.122, -0.068), (0.155, -0.06))]
    hair = shell(0.012, (-0.1, 0.222, 0.215), painted('#c8713a'), low=-0.03, locks=22, seed=4)
    bobble = ball(0.036, -0.02, 0.425, 0.05, white)
    return doll(MAPLE, yellow, 11, brows='#a85a32', smile=(0.066, 0.036), eye=0.028) + [cap, band, bobble, *freckles, hair, collar(white, -0.282)]


def mabel():
    """A grandmother: a silver bun and round spectacles."""
    grey, rose, white, wire_ = painted('#d9d8d6'), painted('#d8607c'), painted(WHITE), gold()
    hair = shell(0.034, (-0.075, 0.205, 0.225), grey, low=-0.13, locks=26, seed=3, parted=0.012)
    bun = shell(-0.135, (-9, 0.1, 0.1), grey, locks=16, groove_=0.008, seed=4)
    bun.data.transform(Matrix.Translation((0, 0.02, 0.345)) @ Matrix.Diagonal((1.08, 1, 0.86, 1)))
    a = np.linspace(0, 2 * math.pi, 48, endpoint=False)
    rims = [wire([(s * 0.086 + 0.062 * math.cos(t), -R - 0.018 + 0.028 * (abs(s * 0.086 + 0.062 * math.cos(t)) / 0.148) ** 2, -0.002 + 0.06 * math.sin(t)) for t in a], 0.0085, wire_, True) for s in (-1, 1)]
    bridge = wire([(x, -R - 0.02, 0.01 + 0.012 * math.cos(x / 0.026 * 1.5)) for x in np.linspace(-0.026, 0.026, 12)], 0.007, wire_)
    arms = [wire([(s * 0.146, -R + 0.012, 0.005), (s * 0.19, -0.19, 0.01), (s * 0.235, -0.1, 0.012)], 0.007, wire_) for s in (-1, 1)]
    ear = [ball(s * 0.235, -0.09, -0.115, 0.022, ivory(), 6) for s in (-1, 1)]
    return doll(MAPLE, rose, 21, brows='#aba6a2', brow=(0.03, -0.01), eye=0.023, mouth='#9c3546') + [hair, bun, *rims, bridge, *arms, collar(white, -0.35), ball(*on_body(0, -0.315, 0.016), 0.026, gold()), *ear]


def beard(material, wide, down, locks, seed, up=0.0, thick=0.045):
    """A full beard, carved in locks, that leaves the lips free."""

    def field(x, y, z):
        a = np.sqrt((x / wide) ** 2 + ((y + 0.045) / (R - 0.01 + thick)) ** 2 + ((z + 0.09) / down) ** 2)
        f = (a - 1) * min(wide, down)
        f = f + 0.009 * (1 - np.abs(np.sin(np.arctan2(x, -(z - 0.12)) * locks))) ** 2
        # Open above, in a line that climbs from the lip to the ears.
        return less(f, (up - 0.1 + 0.95 * np.maximum(np.abs(x) - 0.06, 0)) - z, 0.012)

    return sculpt(field, ((-0.34, -0.36, -0.48), (0.34, 0.06, 0.2)), 0.0085, material, seed)


def moustache(material, wide, high, z, curl, seed):
    """Two locks from the middle of the lip; `curl` lifts their tips."""
    t = np.linspace(0, 1, 22)
    parts = []
    for s in (-1, 1):
        lift = z - high * 0.55 * np.sin(t * math.pi * 0.75) + curl * t**3
        points = [(s * (0.004 + wide * k), -R - 0.012 + 0.55 * (wide * k) ** 2 / R, h) for k, h in zip(t, lift)]
        fat = high * (0.62 + 0.5 * np.sin(t * math.pi * 0.8)) * np.sqrt(np.clip(1.04 - t**2.2, 0, 1))
        path = np.array(points)

        def field(x, y, z, path=path, fat=fat):
            f = np.sqrt((x - path[0, 0]) ** 2 + (y - path[0, 1]) ** 2 + (z - path[0, 2]) ** 2) - fat[0]
            for p, r in zip(path[1:], fat[1:]):
                f = melt(f, np.sqrt((x - p[0]) ** 2 + (y - p[1]) ** 2 + (z - p[2]) ** 2) - r, 0.006)
            return f

        parts.append(sculpt(field, (path.min(0) - 0.06, path.max(0) + 0.06), 0.006, material, seed))
    return parts


def otis():
    """An old sailor: a white beard and a captain's cap."""
    navy, white, dark = painted('#25508f'), painted(WHITE), painted('#1d2c47')
    crown = turned([(0.2, 0), (0.25, 0.0, 0.01), (0.255, 0.06, 0.02), (0.325, 0.135, 0.045), (0.3, 0.185, 0.04), (0, 0.205)], white, 1, z=0.12, tilt=-7)
    band = turned([(0.2, 0), (0.263, 0, 0.012), (0.263, 0.072, 0.012), (0.2, 0.072)], dark, 2, z=0.105, tilt=-7)
    a = np.linspace(-1.15, 1.15, 40)
    peak = [[(k * math.sin(t), -k * math.cos(t), 0.11 - 0.5 * (k - 0.25) * math.cos(t) + h) for t in a] for k, h in ((0.25, 0.0), (0.29, 0), (0.33, 0), (0.345, -0.006), (0.33, -0.014), (0.25, -0.014))]
    n = len(a)
    visor = solid(sum(peak, []), [[r * n + k, r * n + k + 1, (r + 1) * n + k + 1, (r + 1) * n + k] for r in range(5) for k in range(n - 1)], lacquer('#141a26'), smooth=50)
    badge = place(extrude(star(5, 0.046, 0.5), 0.014, gold(), 0.004), 0, -0.266, 0.15, tilt=-83)
    hair = [ball(s * 0.225, 0.0, 0.0, 0.075, white, 3, (0.6, 0.9, 1.4)) for s in (-1, 1)]
    buttons = [ball(*on_body(s * 0.085, z), 0.02, gold()) for s in (-1, 1) for z in (-0.4, -0.47)]
    whole = doll(OAK, navy, 31, brows='#f4eee2', smile=(0.04, 0.016), brow=(0.036, -0.012), eyes=0.005, mouth='#6b2a20')
    return whole + [crown, band, visor, badge, *hair, beard(white, 0.245, 0.27, 7, 5), *moustache(white, 0.105, 0.036, -0.072, 0.0, 6), *buttons]


def fern():
    """A gardener: a straw hat and two red plaits."""
    straw, green, red = painted('#ecc876'), painted('#3f8f4f'), painted('#b4512a')
    brim = turned([(0.1, 0.0), (0.43, 0.0, 0.012), (0.43, 0.022, 0.012), (0.24, 0.045, 0.03), (0.225, 0.17, 0.07), (0.12, 0.215, 0.06), (0, 0.205)], straw, 1, 'x', z=0.13, tilt=-9, roll=-3)
    rings = [turned([(r - 0.004, 0), (r, 0.0045), (r + 0.004, 0)], painted('#c99a45'), 2, z=0.13 + h, tilt=-9, roll=-3) for r, h in ((0.4, 0.024), (0.36, 0.028), (0.32, 0.033), (0.28, 0.038))]
    ribbon = turned([(0.2, 0.04), (0.247, 0.04, 0.008), (0.24, 0.1, 0.008), (0.2, 0.1)], green, 3, z=0.13, tilt=-9, roll=-3)
    hair = shell(0.028, (-0.09, 0.2, 0.215), red, low=-0.1, locks=22, seed=4, parted=0.012)
    plaits = []
    for s in (-1, 1):
        for k in range(5):
            plaits.append(place(ball(0, 0, 0, 0.056 - 0.003 * k, red, k, (1, 0.85, 0.72)), s * (0.252 + 0.006 * k), -0.13 - 0.024 * k, -0.12 - 0.058 * k, roll=(22 if k % 2 else -22) * s))
        plaits.append(ball(s * 0.284, -0.25, -0.405, 0.04, green, 7, (1, 0.9, 0.55)))
        plaits.append(ball(s * 0.288, -0.255, -0.455, 0.042, red, 8, (0.85, 0.8, 1.1)))
    return doll(PEAR, green, 41, brows='#96421f', smile=(0.058, 0.028)) + [hair, brim, *rings, ribbon, *plaits, collar(painted(CREAM), -0.278)]


def hugo():
    """A gentleman: a bowler hat, a great moustache and a bow tie."""
    black, wine, white, coat = painted('#2f2b2c'), painted('#a52a3a'), painted(WHITE), painted('#6d6358')
    dome = [(0.225 * math.cos(t) ** 0.75, 0.05 + 0.2 * math.sin(t)) for t in np.linspace(0, math.pi / 2, 24)]
    hat = turned([(0.18, 0.005), (0.32, 0.03, 0.01), (0.335, 0.055, 0.008), (0.31, 0.045, 0.01), (0.23, 0.02, 0.01), *dome], black, 1, z=0.12, tilt=-4, roll=-4)
    band = turned([(0.2, 0.025), (0.236, 0.025, 0.006), (0.236, 0.075, 0.006), (0.2, 0.075)], wine, 2, z=0.12, tilt=-4, roll=-4)
    sides = [ball(s * 0.225, -0.01, 0.03, 0.06, black, 3, (0.55, 0.9, 1.5)) for s in (-1, 1)]
    front = [spot(0, -0.42, 0.085, 0.2, white, on_body, 0.004)]
    tie = [turned([(0.018, 0), (0.05, 0.05, 0.03), (0.062, 0.105, 0.02), (0.0, 0.115)], wine, 4, x=0, y=-0.215, z=-0.3, roll=90 * s) for s in (-1, 1)]
    return doll(PEAR, coat, 51, brows='#2f2b2c', smile=None, brow=(0.04, -0.016), eyes=0.012) + [hat, band, *sides, *moustache(black, 0.15, 0.036, -0.088, 0.075, 5), *front, *tie, ball(0, -0.235, -0.3, 0.03, wine)]


def ivy():
    """A black bob with a straight fringe, and a leaf in it."""
    black, violet = lacquer('#231d27'), painted('#7a52a8')

    def bob(f, x, y, z):
        # Below the ears it hangs straight, and turns in a little at the ends.
        wide = np.sqrt((x / 1.04) ** 2 + (y - 0.01) ** 2) - (R + 0.045 - 0.6 * np.maximum(-z - 0.17, 0))
        long_ = np.maximum(wide, np.maximum(z, -0.25 - z))
        return melt(f, long_, 0.02)

    def field(x, y, z):
        f = np.sqrt((x / 1.04) ** 2 + (y - 0.01) ** 2 + z * z) - (R + 0.045)
        f = bob(f, x, y, z)
        round_ = np.arctan2(x, -y)
        f = f + 0.005 * (1 - np.abs(np.sin(round_ * 13))) ** 3
        # The window for the face: a straight fringe above, straight sides.
        q = np.maximum(np.maximum(np.abs(x) - 0.185, z - 0.075), y + 0.02)
        f = less(f, q, 0.018)
        return less(f, np.sqrt(x * x + y * y + z * z) - (R - 0.02), 0.004)

    hair = sculpt(field, ((-0.34, -0.34, -0.32), (0.34, 0.34, 0.34)), 0.0085, black, 3)
    leaf = svg('M0 -10 C2 -6 9 -7 10 -2 C7 -1 7 1 8 4 C5 3 3 5 0 11 C-3 5 -5 3 -8 4 C-7 1 -7 -1 -10 -2 C-9 -7 -2 -6 0 -10 Z', 0.2)
    pin = place(extrude(leaf, 0.022, enamel('#5fae57'), 0.008), 0.175, -0.215, 0.165, tilt=-62, roll=0, turn=38)
    vein = place(extrude(line([(0, -0.07), (0, 0.06)], 0.009), 0.012, painted('#d5ecc0'), 0.003, z=0.018), 0.175, -0.215, 0.165, tilt=-62, turn=38)
    neck = turned([(0, 0), (0.2, 0.0, 0.03), (0.19, 0.075, 0.03), (0, 0.075)], violet, 9, z=-0.29)
    return doll(MAPLE, violet, 61, brows=None, smile=(0.045, 0.02), eye=0.027, mouth='#a03048') + [hair, pin, vein, neck]


def rufus():
    """A big ginger beard above a thick knitted collar."""
    ginger, red, cream = painted('#d9762b'), painted('#b92f2b'), painted(CREAM)

    def quiff(f, x, y, z):
        # Combed over from a parting on his right.
        top = (np.sqrt(((x - 0.04) / 0.2) ** 2 + ((y + 0.06) / 0.2) ** 2 + ((z - 0.19) / 0.12) ** 2) - 1) * 0.12
        comb = np.arctan2(z - 0.1, x + 0.16)
        return melt(f, top + 0.02 * (1 - np.abs(np.sin(comb * 7 + 6 * y))) ** 2, 0.012)

    def roll(x, y, z):
        round_ = np.arctan2(x, -y)
        far = np.sqrt((np.sqrt(x * x + (y * 1.06) ** 2) - 0.2) ** 2 + ((z + 0.292) * 0.95) ** 2)
        return far - 0.07 + 0.009 * (1 - np.abs(np.sin(round_ * 17 + 9 * z)))

    hair = shell(0.03, (-0.1, 0.215, 0.255), ginger, low=-0.02, locks=20, groove_=0.012, seed=3, more=quiff)
    neck = sculpt(roll, ((-0.3, -0.3, -0.4), (0.3, 0.3, -0.18)), 0.007, cream, 4)
    return doll(PEAR, red, 71, brows='#b85c1e', smile=(0.042, 0.018), brow=(0.042, -0.012), eyes=0.015, mouth='#6b2a20') + [hair, beard(ginger, 0.262, 0.305, 8, 5, up=0.012, thick=0.05), *moustache(ginger, 0.12, 0.042, -0.07, 0.012, 6), neck]


def dot():
    """Two round puffs of hair, and dots all over."""
    dark, teal, white = painted('#33241f'), painted('#1f9a98'), painted(WHITE)

    # Without a shine, or a puff of curls is taken for a berry.
    wool = felt('#3a2a24')

    def curls(x, y, z, r, seed):
        luck = chance(seed)
        parts = [ball(x, y, z, r * 0.95, wool, seed)]
        for k in range(320):
            # Shaken out of their rows.
            h = min(1, max(-1, 1 - 2 * (k + 0.5) / 320 + luck.normal(0, 0.07)))
            a = k * 2.39996 + luck.normal(0, 0.3)
            w = math.sqrt(1 - h * h)
            parts.append(ball(x + r * 0.88 * w * math.cos(a), y + r * 0.88 * h, z + r * 0.88 * w * math.sin(a), r * luck.uniform(0.09, 0.2), wool, k))
        return parts

    hair = shell(0.02, (-0.09, 0.205, 0.235), dark, low=-0.06, locks=30, groove_=0.004, seed=3, parted=0.016)
    puffs = [one for s in (-1, 1) for one in curls(s * 0.235, 0.03, 0.225, 0.135, 7 + s)]
    ties = [place(wire([(0.055 * math.cos(t), 0.055 * math.sin(t), 0) for t in np.linspace(0, 2 * math.pi, 40, endpoint=False)], 0.024, teal, True), s * 0.168, -0.03, 0.165, roll=48 * s) for s in (-1, 1)]
    spots = [spot(x, z, 0.024, 0.024, white, on_body, 0.003) for x, z in ((-0.23, -0.37), (-0.115, -0.355), (0.0, -0.365), (0.115, -0.355), (0.23, -0.37), (-0.17, -0.44), (-0.057, -0.445), (0.057, -0.445), (0.17, -0.44))]
    return doll(WALNUT, teal, 81, brows='#33241f', smile=(0.062, 0.034), eye=0.029, mouth='#4a1712') + [hair, *puffs, *ties, *spots, collar(white, -0.27)]


FACES = {
    'pip': (pip, '#f7dc94', 'Pip: a child with freckles, in a yellow pointed cap with a bobble'),
    'mabel': (mabel, '#f2bcc6', 'Mabel: a silver bun, round gold spectacles and a rose dress'),
    'otis': (otis, '#a9c4e6', 'Otis: a white beard, a white captain’s cap and a navy coat'),
    'fern': (fern, '#b9d8a8', 'Fern: a straw hat with a green ribbon, and two red plaits'),
    'hugo': (hugo, '#d9cbb4', 'Hugo: a black bowler hat, a great curled moustache and a wine red bow tie'),
    'ivy': (ivy, '#cdb8e6', 'Ivy: a black bob with a green ivy leaf in it, and a violet jersey'),
    'rufus': (rufus, '#f0b3a2', 'Rufus: ginger hair, a big ginger beard and a red jersey with a thick cream collar'),
    'dot': (dot, '#9fd8d2', 'Dot: two round puffs of dark hair, and a teal dress with white dots'),
}


def lamp():
    """A soft lamp in front, so that a face under a brim is not in the dark."""
    data = bpy.data.lights.new('lamp', 'AREA')
    data.shape, data.size, data.energy, data.color = 'DISK', 2.2, 62, (1.0, 0.95, 0.88)
    one = bpy.data.objects.new('lamp', data)
    # Only its light, not its reflection in every eye.
    one.visible_glossy = False
    way = Vector((-0.35, -1, 0.12)).normalized()
    one.location, one.rotation_mode, one.rotation_quaternion = way * 4, 'QUATERNION', way.to_track_quat('Z', 'Y')
    return one


def medallion(things, ground):
    """The doll before a round, softly lit wall, on which its shadow falls."""
    n = PX * 2
    seen = shoot([*things, lamp()], (1, 1), (n, n), 'stand', shadow=0, samples=64, foot=0.5, tilt=5)
    y, x = np.meshgrid((np.arange(n) + 0.5) / n - 0.5, (np.arange(n) + 0.5) / n - 0.5, indexing='ij')
    lit = np.clip(np.hypot(x + 0.16, y + 0.2) / 0.78, 0, 1)[..., None]
    rgb = lambda colour: np.array([int(colour[k : k + 2], 16) / 255 for k in (1, 3, 5)])
    wall = rgb(shade(ground, 0.3)) * (1 - lit) + rgb(shade(ground, -0.16)) * lit

    def fallen(dx, dy, soft, much):
        mask = Image.fromarray((seen[..., 3] * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(soft * n))
        moved = Image.new('L', (n, n))
        moved.paste(mask, (round(dx * n), round(dy * n)))
        return np.asarray(moved)[..., None] / 255 * much

    for one in (fallen(0.045, 0.05, 0.035, 0.26), fallen(0.012, 0.014, 0.012, 0.16)):
        wall = wall * (1 - one) + wall * rgb(shade(ground, -0.55)) * one
    a = seen[..., 3:]
    round_ = np.clip((0.4965 - np.hypot(x, y)) * n + 0.5, 0, 1)[..., None]
    return _image(np.concatenate([seen[..., :3] * a + wall * (1 - a), round_], 2)).resize((PX, PX), Image.LANCZOS)


art = Art(__file__)
if not art.ask.out:
    art.home = Path(__file__).resolve().parent.parent
for s in art.skins(faces=dict(name='Faces', show=['face-pip', 'face-mabel', 'face-otis', 'face-dot'])):
    for name, (make, ground, about) in FACES.items():
        part = f'face-{name}'
        if s.wants(part):
            save(medallion(make(), ground), s.folder / f'{part}.webp', 88)
        s.file(part, about, (PX, PX))
