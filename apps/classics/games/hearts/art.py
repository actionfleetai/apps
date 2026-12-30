"""Draws the pictures of Hearts: blender/run games/hearts/art.py [garden/* cover …] [--draft]

The cards are shared (kit/art/cards). Its own are the table, a heart that is
whole until hearts are broken, the counters for the two cards that count apart,
and the cover."""
from cupboard import *

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards'
TABLE = 1200


def suit(name, size=1.0):
    return svg(CARDS / 'source/classic' / f'{name}.svg', size, size)


# ---------- the hearts ----------

# The crack, from the notch to the tip.
CRACK = [(0.0, 0.6), (0.03, 0.2), (-0.09, 0.1), (0.07, -0.03), (-0.06, -0.15), (0.03, -0.27), (0.0, -0.6)]


def cushion(material, side=0, high=0.27, seed=0):
    """A heart 0.88 wide, full as a cushion; with a `side`, what is left or right of the crack."""
    rim = suit('hearts', 0.88).loops[0]
    ys, xs = np.array(CRACK)[::-1].T[::-1]

    def field(x, y, z):
        X, Y = np.broadcast_arrays(x[..., 0], y[..., 0])
        deep = -from_outline(X, Y, rim)[..., None]
        f = (np.hypot(np.clip((0.27 - deep) / 0.27, 0, None), np.abs(z) / high) - 1) * 0.2
        if side:
            f = -melt(-f, ((X - np.interp(Y, ys, xs)) * side * 0.8)[..., None], 0.02)
        return np.maximum(f, -z)

    return sculpt(field, ((-0.5, -0.5, -0.02), (0.5, 0.5, 0.32)), 0.01, material, seed)


def broken(material, x=0.0, y=0.0, turn=0.0, scale=1.0, lean=9):
    """The two halves, fallen a little apart."""
    a = math.radians(turn)
    return [place(cushion(material, side, seed=1), x + side * 0.055 * scale * math.cos(a), y + side * 0.055 * scale * math.sin(a), 0, turn=turn - side * lean, scale=scale, vary=0) for side in (-1, 1)]


def counter(name, ground, sign, rim):
    """What marks the queen of spades, or the jack of diamonds, beside whoever took it."""
    body = join(disc(0.4, 0.1, ground, edge=0.02), lathe([(0.38, 0), (0.47, 0, 0.03), (0.47, 0.13, 0.035), (0.39, 0.13, 0.02), (0.385, 0.09)], rim))
    return join(body, extrude(suit(name, 0.56), 0.03, sign, edge=0.008, z=0.095))


# ---------- the tables ----------


def hide(colour, fine=62):
    """Leather with a fine grain. The cupboard's is as coarse as paving beside a card."""
    made = leather(colour)
    for node in made.node_tree.nodes:
        if node.type == 'TEX_VORONOI':
            node.inputs['Scale'].default_value = fine
    return made


def lamp(picture, near=1.08, far=0.7):
    """Light over the middle of the table, less towards its corners."""
    x, y = np.meshgrid(np.linspace(-1, 1, TABLE), np.linspace(-1, 1, TABLE))
    d = np.clip(np.hypot(x + 0.1, y + 0.12) / 1.3, 0, 1)[..., None]
    picture[..., :3] *= near + (far - near) * d * d * (3 - 2 * d)
    return picture


def desk():
    """A writing desk: red leather, with a gold line at its edge. The rest of its border is stamped without gold, for there are words on it."""
    top = plank(12.4, 12.4, hide('#8c3749', 40), 0.2, edge=0, corner=0)
    gilt, blind = painted('#c4924a'), hide('#4e1c29', 40)
    border = [extrude(rect(12 - 2 * a, 12 - 2 * a, r) + rect(12 - 2 * b, 12 - 2 * b, r), 0.004, paint_, edge=0) for a, b, r, paint_ in ((0.07, 0.11, 0.1, gilt), (0.78, 0.82, 0.3, blind))]
    stamp, dot = extrude(suit('hearts', 0.24), 0.004, blind, edge=0), extrude(circle(0.045), 0.004, blind, edge=0)
    row = []
    for turn in range(4):
        a = math.radians(turn * 90)
        for k in range(-9, 10):
            x, y = k * 0.575, 5.5
            row.append(place(stamp if k % 2 == 0 else dot, x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a), 0, turn=turn * 90, vary=0))
    return [top, *border, *row]


def petal(material, seed):
    """One petal, wider than long, curled up at its rim."""
    luck = chance('petal', seed)
    w, d, curl, twist = luck.uniform(0.3, 0.42), luck.uniform(0.3, 0.38), luck.uniform(0.08, 0.2), luck.uniform(-0.5, 0.5)
    rings, round_ = 9, 40
    points = [(0, 0, 0.02)]
    for r in np.linspace(0, 1, rings + 1)[1:]:
        for a in np.linspace(0, 2 * math.pi, round_, endpoint=False):
            # Narrow where it grew, and a small notch opposite.
            wide = w * (0.62 + 0.38 * math.sin(a)) if math.sin(a) < 0 else w
            notch = 1 - 0.1 * math.exp(-(((a - math.pi / 2) / 0.24) ** 2))
            x, y = r * math.cos(a) * wide, r * math.sin(a) * d * notch
            points.append((x, y, 0.02 + curl * r**2.4 * (0.55 + 0.45 * math.sin(a + twist)) + 0.012 * r * math.sin(5 * a + w * 90)))
    faces = [[0, 1 + k, 1 + (k + 1) % round_] for k in range(round_)]
    for ring_ in range(rings - 1):
        i = 1 + ring_ * round_
        faces += [[i + k, i + round_ + k, i + round_ + (k + 1) % round_, i + (k + 1) % round_] for k in range(round_)]
    return solid(points, faces, material, seed=seed, smooth=80)


def leaf(material, seed):
    side = [(math.sin(math.pi * t) ** 0.8 * 0.2 * (1 + 0.07 * (k % 2)), t * 0.72) for k, t in enumerate(np.linspace(0, 1, 17))]
    shape = outline(side + [(-x, y) for x, y in side[-2:0:-1]])
    return engrave(slab(shape, 0.02, material, edge=0.006, seed=seed), line([(0, 0.06), (0, 0.66)], 0.014), 0.006, ink('#3f5a34'))


def spray(x, y, turn, long, seed):
    """A thorny stem, with leaves by threes."""
    green, out = stained('#7d9a68'), []
    a, luck = math.radians(turn), chance('spray', seed)
    path = [(x + math.cos(a) * t * long - math.sin(a) * 0.35 * math.sin(t * 2.6), y + math.sin(a) * t * long + math.cos(a) * 0.35 * math.sin(t * 2.6)) for t in np.linspace(0, 1, 40)]
    out.append(extrude(line(path, 0.09), 0.09, green, edge=0.04))
    thorn = lathe([(0.05, 0), (0.02, 0.09), (0.0, 0.17)], painted('#b2574c'))
    for n, k in enumerate(range(4, 38, 6)):
        (px, py), (qx, qy) = path[k], path[k + 1]
        way, side = math.degrees(math.atan2(qy - py, qx - px)), 1 if n % 2 else -1
        out.append(place(thorn, px, py, 0.05, turn=way + 90 * side - 90, tilt=80))
        if n % 2 == 0:
            out += [place(leaf(painted('#93b07c'), f'{seed}/{k}/{b}'), px, py, 0.05 + 0.012 * abs(b), turn=way - 90 + side * (52 + b * 58) + luck.uniform(-8, 8), tilt=-4, scale=0.86) for b in (-1, 0, 1)]
    return out


def rose(x, y, colours):
    """A rose from above: petals in rounds, the inner ones upright."""
    out = []
    for round_, (many, far, tilt, scale) in enumerate(((7, 0.36, 12, 1.25), (6, 0.27, 28, 1.1), (5, 0.18, 46, 0.9), (4, 0.1, 62, 0.65), (3, 0.04, 74, 0.45))):
        for k in range(many):
            turn = k * 360 / many + round_ * 37
            a = math.radians(turn + 90)
            out.append(place(petal(colours[(k + round_) % len(colours)], f'rose/{round_}/{k}'), x + far * math.cos(a), y + far * math.sin(a), 0.08 + round_ * 0.055, turn=turn, tilt=-tilt, scale=scale))
    return out


def garden_table():
    """A stone table under a rose: petals have come down on it."""
    stone_ = plank(12.4, 12.4, sandstone('#e8dfd0'), 0.2, edge=0, corner=0, seed=5, grain='z')
    luck, out = chance('petals', 7), [stone_]
    pinks = [painted(c) for c in ('#e58f98', '#eda9ab', '#dd7a86', '#f3c3bf')]
    # Thick at the rims, hardly one where the cards are, and none under the title and the buttons of a phone.
    spots = [(0.7, 5.55), (2.75, 4.45), (-2.85, -4.4), (0.1, -5.5), (1.7, -5.35), (2.4, -4.7), (-3.9, 0.9), (-5.4, 3.4), (-4.5, -0.7), (-4.7, -2.6), (5.2, 3.1), (4.9, -1.9), (5.35, 0.6), (4.2, -3.2), (-4.0, 2.7), (3.9, 3.9), (2.5, -1.4)]
    for n, (x, y) in enumerate(spots):
        out.append(place(petal(pinks[n % 4], n), x + luck.uniform(-0.15, 0.15), y + luck.uniform(-0.15, 0.15), 0, turn=luck.uniform(0, 360), scale=luck.uniform(0.75, 1.05)))
    # The rose is on the left, where no words are.
    return [*out, *spray(-6.4, -0.5, 60, 2.6, 1), *rose(-5.1, 1.9, [painted(c) for c in ('#c9344a', '#d5495a', '#bb2a42')])]


def crescent(r, lit):
    """The moon with `lit` of it in the light, from -1 to 1: on the right when more than 0."""
    n = np.linspace(-math.pi / 2, math.pi / 2, 40)
    side = 1 if lit > 0 else -1
    edge = [(side * r * math.cos(t), r * math.sin(t)) for t in n]
    inner = 1 - 2 * abs(lit)
    return outline(edge + [(side * inner * r * math.cos(t), r * math.sin(t)) for t in n[::-1][1:-1]])


def moon_table():
    """Blue-stained boards with the month let into them: eight moons round a ring."""
    top = plank(12.4, 12.4, stained('#46557a', coat=0.12), 0.2, edge=0, corner=0, strips=7, grain='y', seed=3)
    pale, dark = painted('#5b6c97'), painted('#3a4767')
    flat = lambda one, wood, x=0, y=0, z=0: place(extrude(one, 0.003, wood, edge=0), x, y, z, vary=0)
    out = [top, *(flat(ring(r, 0.035), pale) for r in (1.72, 2.72, 5.6))]
    for k in range(8):
        a = math.radians(90 - k * 45)
        x, y = 2.22 * math.cos(a), 2.22 * math.sin(a)
        out.append(flat(circle(0.34), dark, x, y))
        lit = (0, 0.25, 0.5, 0.75, 1, -0.75, -0.5, -0.25)[k]
        if lit == 1:
            out.append(flat(circle(0.34), pale, x, y, 0.001))
        elif lit:
            out.append(flat(crescent(0.34, lit), pale, x, y, 0.001))
    luck = chance('stars', 2)
    for k in range(26):
        a, r = k * 2.4, 3.25 + 2.1 * ((k * 0.618) % 1)
        out.append(flat(star(4, luck.uniform(0.06, 0.15), 0.3), pale, r * math.cos(a), r * math.sin(a)))
    return out


for s in art.skins(
    evening=dict(
        name='Evening', from_=['cards/classic'], show=['heart', 'spades-queen'],
        colors={'table': '#5a2733', 'ink': '#fbf1e2', 'mark': '#ffd76a', 'on-mark': '#2a2310', 'last': '#e9b44c', 'good': '#b5e59a', 'bad': '#ffa58f'},
        heart=lambda: glaze('#d02a2c'), queen=lambda: counter('spades', enamel('#f6efdd'), enamel('#1b1b20'), brass(0.1)), jack=lambda: counter('diamonds', enamel('#f6efdd'), enamel('#c8282a'), brass(0.1)),
        top=desk, light=(1.1, 0.74), quality=62,
    ),
    garden=dict(
        name='Rose Garden', from_=['cards/four-colour'], show=['heart', 'hearts-queen'],
        colors={'table': '#dfd4c1', 'ink': '#33231f', 'mark': '#a3123a', 'on-mark': '#ffffff', 'last': '#c98a1b', 'good': '#1b6b3a', 'bad': '#a8201a', 'on-bad': '#ffffff'},
        heart=lambda: glaze('#e23a4b'), queen=lambda: counter('spades', glaze('#2a2932'), glaze('#ffffff'), glaze('#2a2932')), jack=lambda: counter('diamonds', glaze('#2272e4'), glaze('#ffffff'), glaze('#2272e4')),
        top=garden_table, light=(1.03, 0.9), quality=80,
    ),
    night=dict(
        name='Moonlight', from_=['cards/night'], show=['heart', 'spades-queen'],
        colors={'table': '#42506f', 'ink': '#f4f5fc', 'mark': '#ffd27a', 'on-mark': '#2b1c0c', 'last': '#d9a64a', 'good': '#b4ecbf', 'bad': '#ffb0a4'},
        heart=lambda: glaze('#f4765a'), queen=lambda: counter('spades', enamel('#1b2750'), enamel('#f7ecd4'), gold()), jack=lambda: counter('diamonds', enamel('#1b2750'), enamel('#f4765a'), gold()),
        top=moon_table, light=(1.08, 0.72), quality=84,
    ),
):
    s.sprite('heart', lambda: cushion(s.heart()), 'A whole heart: nobody may lead one yet. It lies in the middle of the table, 40 to 60 px, and beside the names, 18 px', px=128)
    s.sprite('heart-broken', lambda: broken(s.heart()), 'The same heart in two: hearts are broken', px=128)
    s.sprite('queen', s.queen, 'A counter beside whoever took the queen of spades: a spade on a disc', px=72)
    s.sprite('jack', s.jack, 'A counter beside whoever took the jack of diamonds: a diamond on a disc', px=72)
    if s.wants('table'):
        save(lamp(shoot(s.top(), (12, 12), (TABLE, TABLE), shadow=0, samples=40), *s.light), s.folder / 'table.webp', s.quality)
    s.file('table', 'The table from above, behind everything. A phone shows its middle from top to bottom, a wide screen from side to side: keep it calm where the cards are', (TABLE, TABLE))


# ---------- the pictures of the game ----------


def one(name):
    """A card of a shared pack."""
    return sheet(1.26, 1.76, card(), corner=0.09, h=0.012, face=picture(CARDS / 'classic' / f'{name}.webp'))


def fan(cards, x, y, spread, reach, turn=0.0, z=0.0):
    """Cards as they lie when a hand puts them down: turned about a point below them."""
    out = []
    for n, name in enumerate(cards):
        a = (n - (len(cards) - 1) / 2) * spread - turn
        out.append(place(one(name), x + reach * math.sin(math.radians(a)), y + reach * (math.cos(math.radians(a)) - 1), z + n * 0.016, turn=-a, vary=0))
    return out


def scene():
    """The queen of spades has just been thrown on a run of hearts, and a heart is in two."""
    return [
        *fan(['hearts-10', 'hearts-jack', 'hearts-queen', 'hearts-king', 'hearts-ace'], 0.0, 0.95, 14, 3.6),
        place(one('spades-queen'), -0.6, -0.62, 0.1, turn=9, vary=0),
        *broken(glaze('#d02a2c'), 0.98, -1.05, -10, 1.45, lean=11),
    ]


art.cover(scene, look=(0.1, 0.12, 0.1), distance=12.6, height=50, turn=-8, lens=78, fstop=5, focus=(-0.4, -0.6, 0.1), table=hide('#742c3c'))
art.icon(
    lambda: [place(one('spades-queen'), -0.35, 0.3, 0, turn=12, vary=0), place(cushion(glaze('#d02a2c')), 0.28, -0.42, 0.02, turn=-8, scale=1.75, vary=0)],
    look=(0.0, 0.0, 0.1), distance=5.7, height=64, turn=-4, lens=85, fstop=8, table=hide('#742c3c'),
)
