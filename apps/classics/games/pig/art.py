"""Draws the pictures of Pig: blender/run games/pig/art.py"""
from cupboard import *

art = Art(__file__)
STEP = 0.012 if art.ask.draft else 0.008

# The toy pig from its right side, sawn from a board: x to the snout, y up.
TOY = trace(
    'M-.41 .34 C-.46 .54 -.34 .73 -.08 .74 C.04 .745 .1 .73 .16 .7 C.2 .76 .25 .8 .29 .8 C.3 .74 .3 .7 .3 .66 '
    'C.36 .62 .39 .58 .41 .545 L.485 .54 C.515 .54 .515 .39 .485 .385 L.41 .37 C.38 .31 .34 .29 .3 .275 '
    'L.3 .08 L.15 .08 L.145 .235 C.05 .2 -.09 .2 -.17 .235 L-.18 .08 L-.33 .08 L-.34 .255 C-.38 .28 -.4 .31 -.41 .34 Z', 14)[0]

length = lambda *p: np.sqrt(sum(v * v for v in p))


def ball(x, y, z, at, r):
    """Round, or an egg when `r` has three numbers."""
    r = np.broadcast_to(np.array(r, float), 3)
    return (length((x - at[0]) / r[0], (y - at[1]) / r[1], (z - at[2]) / r[2]) - 1) * r.min()


def rod(x, y, z, a, b, r, r2=None):
    """Between two points, round at both ends."""
    a, b = np.array(a, float), np.array(b, float)
    d = b - a
    t = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / (d @ d), 0, 1)
    return length(x - a[0] - t * d[0], y - a[1] - t * d[1], z - a[2] - t * d[2]) - (r + ((r if r2 is None else r2) - r) * t)


def toy(x, y, z):
    """Flat sides and round edges, as wood is."""
    flat = from_outline(x[:, 0, :], z[:, 0, :], TOY)[:, None, :]
    soft = 0.055
    a, b = flat + soft, np.abs(y) - 0.125 + soft
    f = np.minimum(np.maximum(a, b), 0) + length(np.maximum(a, 0), np.maximum(b, 0)) - soft
    # An ear, laid on each side.
    return melt(f, rod(x, np.abs(y), z, (0.19, 0.125, 0.66), (0.115, 0.15, 0.52), 0.062, 0.03), 0.012)


def bank(x, y, z):
    """A round one with a slot for coins, as a potter makes it."""
    side = np.abs(y)
    f = ball(x, y, z, (-0.05, 0, 0.4), (0.37, 0.285, 0.285))
    f = melt(f, ball(x, y, z, (0.24, 0, 0.45), (0.2, 0.195, 0.19)), 0.09)
    f = melt(f, rod(x, y, z, (0.33, 0, 0.42), (0.455, 0, 0.42), 0.085), 0.05)
    f = np.maximum(f, x - 0.485)
    for at in (-0.24, 0.13):
        f = melt(f, rod(x, side, z, (at, 0.125, 0.3), (at, 0.135, 0.08), 0.085, 0.062), 0.05)
    f = np.maximum(f, 0.02 - z)
    f = melt(f, rod(x, side, z, (0.17, 0.1, 0.57), (0.25, 0.165, 0.715), 0.07, 0.022), 0.03)
    for y0 in (0.035, -0.035):
        f = less(f, rod(x, y, z, (0.46, y0, 0.43), (0.52, y0, 0.43), 0.014), 0.01)
    slot = length(np.maximum(np.abs(x + 0.08) - 0.1, 0), y) - 0.016
    return less(f, np.maximum(slot, 0.55 - z), 0.012)


def curl(x, y, z, foot):
    """The tail: a turn and a half of rope."""
    t = np.linspace(0, 1, 22)
    a = t * 8.6 + 0.3
    p = np.stack([foot[0] - 0.02 - t * 0.085, foot[1] + 0.048 * np.sin(a) * np.minimum(1, t * 4), foot[2] + 0.012 + 0.048 * (1 - np.cos(a)) * np.minimum(1, t * 4)], 1)
    f = rod(x, y, z, foot, p[0], 0.02)
    for q, r in zip(p, p[1:]):
        f = np.minimum(f, rod(x, y, z, q, r, 0.019))
    return f


# Where the second colour of a pig goes: less than 0 inside. Each pattern is on one pig only.
def spots(x, y, z):
    return np.minimum.reduce([length(x - a, z - c) - r for a, c, r in ((-0.29, 0.56, 0.1), (-0.03, 0.62, 0.085), (-0.13, 0.36, 0.075), (0.09, 0.4, 0.06), (0.3, 0.6, 0.06), (0.24, 0.12, 0.06))]) + 0 * y


def dots(x, y, z):
    u, v = (x + z) / 0.155, (x - z) / 0.155
    return np.maximum(length(u - np.round(u), v - np.round(v)) * 0.155 / math.sqrt(2) - 0.029, x - 0.17) + 0 * y


STAR = [(0.17 * (1 if n % 2 else 0.45) * math.sin(n * math.pi / 5), -0.17 * (1 if n % 2 else 0.45) * math.cos(n * math.pi / 5)) for n in range(10)]
PATTERNS = {
    'plain': None,
    'belt': lambda x, y, z: np.abs(x - 0.02 + (z - 0.4) * 0.12) - 0.082 + 0 * y,
    'spots': spots,
    'lines': lambda x, y, z: np.maximum(np.minimum.reduce([np.abs(z - 0.045 * np.cos(x * 5) - c) for c in (0.32, 0.45, 0.58)]) - 0.021, np.maximum(x - 0.1, -0.34 - x)) + 0 * y,
    'dots': dots,
    'star': lambda x, y, z: from_outline(x[:, 0, :] + 0.12, z[:, 0, :] - 0.46, STAR)[:, None, :] + 0 * y,
    'stripes': lambda x, y, z: np.maximum(np.abs((x + 0.07) / 0.15 - np.round((x + 0.07) / 0.15)) * 0.15 - 0.034, x - 0.17) + 0 * y + 0 * z,
    'halves': lambda x, y, z: x + 0.1 - 0.03 * np.sin(z * 14) + 0 * y,
}
BOX = ((-0.56, -0.31, 0.0), (0.54, 0.31, 0.83))
fields = {}


def pig(shape, coat, second, pattern, dark, stand=None):
    """A pig that looks to the right, with its pattern laid on like paint."""
    form, tail, eye = (toy, (-0.41, 0, 0.5), (0.335, 0.125, 0.575)) if shape == 'toy' else (bank, (-0.41, 0, 0.46), (0.345, 0.128, 0.515))
    if shape not in fields:
        axes = [BOX[0][k] + STEP * np.arange(int(np.ceil((BOX[1][k] - BOX[0][k]) / STEP)) + 1) for k in range(3)]
        x, y, z = np.meshgrid(*axes, indexing='ij', sparse=True)
        fields[shape] = np.minimum(form(x, y, z), curl(x, y, z, tail))
    whole = fields[shape]
    up = 0.03 if stand else 0
    parts = [sculpt(lambda x, y, z: whole, BOX, STEP, coat)]
    if PATTERNS[pattern]:
        parts.append(sculpt(lambda x, y, z: np.maximum(whole - 0.005, PATTERNS[pattern](x, y, z)), BOX, STEP, second))
    for side in (-1, 1):
        parts.append(place(sphere(0.024, dark), eye[0], side * eye[1], eye[2] - 0.024 + up, vary=0))
        if shape == 'toy':
            parts.append(place(sphere(0.017, dark), 0.462, side * 0.12, 0.462 - 0.017 + up, vary=0))
    if stand:
        for part in parts[: 2 if PATTERNS[pattern] else 1]:
            part.location.z = up
        parts.append(slab(rect(0.92, 0.42, 0.2), 0.13, stand, edge=0.03))
    return parts


def pig_die(top, front, body, pips, nose, seed=0):
    """Like any die, but the one is a snout."""
    if top != 1:
        return die(top, front, body, pips, 0.84, 0.15, 0.084, 0.205, seed=seed)
    one = engrave(die(1, front, body, pips, 0.84, 0.15, 0.084, 0.205, 0.2, seed), svg('M-10 0 C-10 -8 10 -8 10 0 C10 8 -10 8 -10 0 Z', 0.54, 0.42), 0.03, nose)
    hole = circle(0.05).scale(1, 1.45)
    return inlay(one, hole.move(-0.1) + hole.move(0.1), pips, z=0.812)


def trough(wood, fruit, leaf):
    """What the pigs run for."""
    box = [place(rounded_box(0.8, 0.05, 0.3, 0.02, wood), 0, y, 0.12, tilt=t) for y, t in ((-0.2, -14), (0.2, 14))]
    ends = [place(rounded_box(0.06, 0.52, 0.42, 0.02, wood), x) for x in (-0.38, 0.38)]
    heap = [place(sphere(0.115, fruit), x, y, z) for x, y, z in ((-0.24, -0.08, 0.28), (-0.02, -0.1, 0.3), (0.21, -0.08, 0.28), (-0.13, 0.05, 0.4), (0.1, 0.04, 0.41), (-0.25, 0.12, 0.28), (0.24, 0.12, 0.28))]
    return [*box, *ends, rounded_box(0.7, 0.4, 0.22, 0.02, wood), *heap, place(slab(svg('M0 0 C2 4 6 5 10 0 C6 -3 2 -3 0 0 Z', 0.16), 0.02, leaf, edge=0.008), 0.18, 0.02, 0.63, turn=30, roll=-20)]


def coins(metal):
    """What fills a bank."""
    money = coin(0.23, 0.07, metal, rim=0.03)
    return [place(money, x + 0.012 * math.sin(n * 2.6), y + 0.012 * math.cos(n * 3.1), n * 0.072, turn=n * 50) for x, y, many in ((-0.24, 0.12, 6), (0.18, 0.12, 4), (-0.02, -0.18, 2)) for n in range(many)]


def boards(*colours):
    """A table top of painted boards, no two quite alike."""
    return [place(plank(8.4, 1.19, painted(c), seed=n), 0, (n - 3) * 1.2) for n, c in enumerate(colours)]


PIGS = {
    'toy': [('plain', '#ee9fa0', '#ee9fa0'), ('belt', '#38343a', '#f3e9d8'), ('spots', '#f4ead8', '#3a3134'), ('lines', '#bf5a2c', '#f6dcae'), ('dots', '#3f74b0', '#f4ecdc'), ('star', '#efb93c', '#b23a2c'), ('stripes', '#2f9c94', '#f7efdc'), ('halves', '#8a5a9e', '#f1d9e0')],
    'bank': [('plain', '#f2b3ad', '#f2b3ad'), ('belt', '#26345c', '#f5f1e6'), ('spots', '#f7f2e6', '#2c57a4'), ('lines', '#c4552f', '#fbe3bd'), ('dots', '#5b97c9', '#fbf6ea'), ('star', '#f0bd45', '#a8372b'), ('stripes', '#3f9a80', '#f8f2e2'), ('halves', '#7d5796', '#f4dfe4')],
}
SAY = {'plain': 'one colour', 'belt': 'a light belt', 'spots': 'dark spots', 'lines': 'lines along it', 'dots': 'small dots', 'star': 'a star', 'stripes': 'stripes across', 'halves': 'two halves'}

# sounds.py makes them. The other skin has them from here.
SOUNDS = {**{f'rise-{n}': {'file': f'rise-{n}.mp3', 'about': f'A safe roll, step {n} of 6: higher as there is more to lose'} for n in range(1, 7)}, 'oink': {'file': 'oink.mp3', 'about': 'A one was rolled: two short grunts'}}

for s in art.skins(
    meadow=dict(name='Meadow', sounds=SOUNDS, show=['pig-1', 'pig-2'], shape='toy', finish=painted, tilt=16, dark=enamel('#241c1c'), stand=maple(),
                colors={'table': '#26392a', 'ink': '#f8f1e1', 'mark': '#f6b3a8', 'on-mark': '#3a1c1a', 'last': '#e9b44c', 'good': '#c3e59a', 'bad': '#ff9f8b', 'line': '#f8f1e166', 'lane-ink': '#31411f', 'dish-ink': '#f8f1e1'},
                die=(maple(), ebony(), painted('#e07f7c')), goal=lambda: trough(cherry(), glaze('#c8372c'), painted('#6f9a45')),
                lane=lambda: tray(5.6, 0.72, maple(), 0.12, 0.14, painted('#7f9f58'), corner=0.2), dish=lambda: tray(5.4, 2.4, walnut(), 0.24, 0.24, felt('#3f6a48'), corner=0.3),
                top=lambda: boards('#30472f', '#2c422d', '#334a31', '#2f4630', '#2b412b', '#324931', '#2e452e')),
    piggybank=dict(name='Piggy bank', show=['pig-3', 'pig-5'], shape='bank', finish=glaze, tilt=24, dark=glaze('#26262c'), stand=None,
                colors={'table': '#e9e2d2', 'ink': '#25304d', 'mark': '#27488c', 'on-mark': '#f8f4ea', 'last': '#b3722c', 'good': '#22663f', 'bad': '#a83222', 'line': '#27488c55', 'lane-ink': '#25304d', 'dish-ink': '#f8f4ea'},
                die=(glaze('#f8f5ec'), glaze('#24468f'), glaze('#e79c98')), goal=lambda: coins(brass(0.1)),
                lane=lambda: tray(5.6, 0.72, glaze('#f7f3e8'), 0.1, 0.14, glaze('#c3d3df'), corner=0.2), dish=lambda: tray(5.4, 2.4, glaze('#f7f3e8'), 0.24, 0.2, felt('#3a5f9e'), corner=0.3),
                top=lambda: boards('#e9e1cf', '#e4dbc8', '#ece5d5', '#e6decb', '#eae2d1', '#e3dac6', '#e8e0ce')),
):
    for n, (pattern, one, two) in enumerate(PIGS[s.shape], 1):
        s.sprite(f'pig-{n}', lambda: pig(s.shape, s.finish(one), s.finish(two), pattern, s.dark, s.stand), f'The pig of seat {n}, running to the right: {SAY[pattern]}', size=(1.28, 1), px=192, camera='stand', tilt=s.tilt, foot=0.13)
    for n in range(1, 7):
        s.sprite(f'die-{n}', lambda: pig_die(n, 2 if n in (1, 3, 4, 6) else 3, *s.die), f'A die that shows {n}' + (': the one is a snout' if n == 1 else ''), px=192)
    s.sprite('goal', s.goal, 'What waits at the end of each lane', camera='stand', tilt=s.tilt, foot=0.2, px=144)
    s.picture('lane', s.lane, 'A lane: its rim is 26 pixels all round, and what is inside is stretched to fit', size=(6, 1.12), px=600)
    s.picture('dish', s.dish, 'Where the dice are rolled: its rim is 32 pixels all round, and what is inside is stretched to fit', size=(6, 3), px=720)
    s.picture('table', s.top, 'The table under everything: it fills the screen and is cut to fit', size=(8, 8), px=1000, quality=86)


def scene():
    """Three pigs in their lanes, and the die that sends the first of them back."""
    lanes = [place(tray(9, 1.0, maple(), 0.1, 0.14, painted('#7f9f58'), corner=0.2, seed=n), 0.6, n * 1.3, vary=n / 3) for n in range(3)]
    coat = lambda n: (lambda pattern, one, two: pig('toy', painted(one), painted(two), pattern, enamel('#241c1c'), maple()))(*PIGS['toy'][n])
    herd = [moved(part, x, y, t) for n, x, y, t in ((0, 0.5, 0, 0), (2, -0.75, 1.3, 0), (4, 1.1, 2.6, 0)) for part in coat(n)]
    dice = [place(pig_die(1, 2, maple(), ebony(), painted('#e07f7c')), -0.8, -1.3, -0.12, turn=22, scale=0.82), place(pig_die(5, 3, maple(), ebony(), None, 3), 0.75, -1.45, -0.12, turn=-16, scale=0.82)]
    return [*lanes, *herd], dice


def moved(part, x, y, turn):
    """A part of a pig, where the pig has gone."""
    a = math.radians(turn)
    px, py, pz = part.location
    return place(part, x + px * math.cos(a) - py * math.sin(a), y + px * math.sin(a) + py * math.cos(a), pz, turn=turn, vary=0)


art.cover(lambda: sum(scene(), []), look=(0.1, 0.2, 0.25), distance=10.6, height=27, turn=-20, fstop=10, focus=(0.3, -0.3, 0.4), light=48, power=1.3, dark=0.2)
art.icon(lambda: scene()[0], look=(0.5, 0, 0.44), distance=3.5, height=15, turn=-12, fstop=8, light=55, power=1.3, dark=0.15)
