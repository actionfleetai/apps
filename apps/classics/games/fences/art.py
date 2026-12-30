"""Draws the pictures of Fences: blender/run games/fences/art.py [garden/* cover …] [--draft]

`board` is the bare ground with its edge, 5.5 in a hundred of its width all
round; one picture does for every square size, and `board-tall` for 7 × 10. On
it the view lays the posts, the lines from post to post, the numbers and the
crosses, each from straight above."""
from cupboard import *
from workshop import studio

art = Art(__file__, quality=84)
EDGE = 0.055
WIDE = 7 / (1 - 2 * EDGE)
RIM = WIDE * EDGE


# ---------- the garden ----------

LAWN = ('#8fb465', '#7da556')
LEAVES = ('#3f7040', '#4c8047', '#5d9150', '#34603a')


def grass(w, d, colour, seed, blades=520, tall=0.075):
    """A patch of lawn, w × d: so many blades to a cell, each its own way."""
    luck = chance('grass', seed)
    n = round(w * d * blades)
    foot = np.column_stack([luck.uniform(-w / 2, w / 2, n), luck.uniform(-d / 2, d / 2, n), np.zeros(n)])
    turn, lean = luck.uniform(0, 2 * math.pi, n), luck.uniform(0.2, 0.9, n) * tall
    side = np.column_stack([np.cos(turn), np.sin(turn), np.zeros(n)]) * 0.011
    tip = foot + np.column_stack([-np.sin(turn) * lean, np.cos(turn) * lean, luck.uniform(0.6, 1, n) * tall])
    points = np.stack([foot - side, foot + side, tip], 1).reshape(-1, 3)
    return solid(points, np.arange(3 * n).reshape(-1, 3), felt(colour), seed=seed, smooth=0, name='grass')


def lawn(w, d, band=1.05, turn=45):
    """Mown in bands, one up and one down, further than w × d on every side."""
    reach = math.hypot(w, d)
    patches = [grass(band, band, colour, k) for k, colour in enumerate((*LAWN, *LAWN))]
    earth = [plank(band, reach + band, felt(shade(colour, -0.12)), 0.1, 0, 0, seed=k) for k, colour in enumerate(LAWN)]
    way = np.array([[math.cos(math.radians(turn)), -math.sin(math.radians(turn))], [math.sin(math.radians(turn)), math.cos(math.radians(turn))]])
    things, n = [], math.ceil(reach / band / 2)
    for col in range(-n, n + 1):
        things.append(place(earth[col % 2], *(way @ (col * band, 0)), 0, turn=turn))
        for row in range(-n, n + 1):
            x, y = way @ (col * band, row * band)
            if abs(x) < w / 2 + band and abs(y) < d / 2 + band:
                things.append(place(patches[col % 2 + 2 * (row % 2)], x, y, 0, turn=turn + 180 * ((row // 2) % 2)))
    return things


def hedge(w, d, thick, high=0.22, leaf=0.062, seed=0):
    """Clipped box along the inside of a w × d edge, for the camera above."""
    luck = chance('hedge', seed)
    leaves = [pebble_shape(leaf * 1.5, leaf, leaf * 0.45, felt(colour), seed=k) for k, colour in enumerate(LEAVES)]
    things = []
    for along, across, x, y in ((w, thick, 0, d / 2 - thick / 2), (w, thick, 0, thick / 2 - d / 2), (thick, d, thick / 2 - w / 2, 0), (thick, d, w / 2 - thick / 2, 0)):
        things.append(place(rounded_box(along, across, high, 0.05, felt(LEAVES[3])), x, y))
        for _ in range(round(along * across / leaf**2 * 2.2)):
            things.append(ruffled(leaves, luck, x + luck.uniform(-along / 2, along / 2), y + luck.uniform(-across / 2, across / 2), high))
    return things


def ruffled(leaves, luck, x, y, z, tilt=0):
    """One leaf of a hedge, a little out of line."""
    return place(leaves[luck.integers(4)], x, y, z + luck.uniform(-0.02, 0.02), turn=luck.uniform(0, 360) if not tilt else 0, tilt=tilt + luck.uniform(-40, 40), roll=luck.uniform(-40, 40))


def fence(material, pickets=5, thick=0.13, w=0.12):
    """One side of a cell, standing from post to post along x: thick pales, so that it is a fence from above too."""
    h = 0.36
    pale = slab(outline([(-w / 2, 0), (w / 2, 0), (w / 2, h - w * 0.55), (0, h), (-w / 2, h - w * 0.55)]), thick, material, 0.02)
    rail = rounded_box(1, 0.05, 0.06, 0.012, material)
    return join(place(rail, 0, 0, 0.08), place(rail, 0, 0, 0.22), *(place(pale, (k + 0.5) / pickets - 0.5, thick / 2, 0, tilt=-90) for k in range(pickets)))


def post(material, r=0.085):
    return lathe([(0, 0), (r, 0), (r, 0.36, 0.01), (r * 1.25, 0.37, 0.01), (r * 1.25, 0.4, 0.01), (r * 0.6, 0.41), (r * 1.05, 0.47), (r * 0.8, 0.55), (0, 0.585)], material)


def flagstone(clue, seed=0):
    luck = chance('flag', clue, seed)
    a = np.linspace(0, 2 * math.pi, 73)[:-1]
    r = 0.34 + sum(luck.uniform(-0.011, 0.011) * np.cos(k * a + luck.uniform(0, 6)) for k in (2, 3, 4, 5))
    return engrave(slab(np.column_stack([np.cos(a) * r, np.sin(a) * r]), 0.09, sandstone('#ece2cc'), 0.035, seed=f'{clue}{seed}'), letter(clue, 0.47, 'sans'), 0.014, ink('#2b2018'))


def twigs():
    """Peeled, so that they stand out from the lawn, and yet are not as bright as the fence."""
    twig = lathe([(0, 0), (0.034, 0.01), (0.039, 0.15), (0.032, 0.34), (0, 0.35)], stained('#c4ae8a'))
    return [lay(twig, 0, 0, 0.02, turn=45), lay(twig, 0, 0, 0.05, turn=-45)]


def daisy(seed=0, r=0.12):
    petal = pebble_shape(r, r * 0.42, 0.02, painted('#fbf8ee'), wobble=0.02)
    things = [place(petal, math.cos(a) * r * 0.62, math.sin(a) * r * 0.62, 0.05, turn=math.degrees(a)) for a in np.linspace(0, 2 * math.pi, 9)[:-1] + seed]
    return [*things, place(sphere(r * 0.34, felt('#f2b632')), z=0.06)]


def daisies(x=0, y=0, turn=0):
    """Three together, about this point."""
    way = math.radians(turn)
    things = []
    for k, (u, v, r) in enumerate(((-0.12, 0.1, 0.13), (0.16, 0.02, 0.105), (-0.03, -0.17, 0.09))):
        u, v = x + u * math.cos(way) - v * math.sin(way), y + u * math.sin(way) + v * math.cos(way)
        things += [place(one, one.location.x + u, one.location.y + v, one.location.z, turn=math.degrees(one.rotation_euler.z)) for one in daisy(k, r)]
    return things


def garden_board(w, d):
    return [*lawn(w, d), *hedge(w, d, RIM * 0.62)]


# ---------- brass on slate ----------


def slate_board(w, d):
    side = RIM * 0.5
    return [plank(w - side, d - side, slate('#39434b'), 0.2, 0, 0, seed=2), frame(w - 2 * side, d - 2 * side, side, oak(), high=0.08, round=0.05, seed=6)]


def wire(turn=0):
    return lay(lathe([(0, 0), (0.06, 0), (0.06, 1), (0, 1)], brass(0.1)), 0, 0, 0.05, tilt=90, turn=90 + turn)


def pin():
    return lathe([(0, 0), (0.1, 0), (0.105, 0.05), (0.08, 0.11), (0.04, 0.135), (0, 0.14)], brass(0.1))


def painted_clue(clue):
    return extrude(letter(clue, 0.56, 'serif'), 0.012, enamel('#f3ead3'), 0.004)


def scratch():
    return [place(extrude(rect(0.27, 0.045, 0.02), 0.006, enamel('#a9b8c0'), 0.001), z=turn / 10_000, turn=turn) for turn in (45, -45)]


def spark():
    return extrude(star(8, 0.25, 0.12), 0.02, brass(0.2), 0.006)


WHITE = painted('#f8f4e8')
ABOUT = {
    'line-across': 'A line from post to post, seen from above, 1.2 × 0.5 cells: the posts are 0.1 from its ends',
    'line-down': 'The same standing up, 0.5 × 1.2 cells: its shadow falls the same way',
    'post': 'A post, where lines meet: 0.4 of a cell',
    'cross': 'Nothing goes here: 0.36 of a cell. Keep it quiet',
    'inside': 'What comes out inside the loop once it is closed',
}

for s in art.skins(
    garden=dict(
        name='Garden', calm=0.8, show=['clue-3', 'line-across'], board=garden_board, line=lambda turn=0: place(fence(WHITE, thick=0.15, w=0.165), turn=turn), post=lambda: post(WHITE), clue=flagstone, cross=twigs, inside=daisies, desk=sandstone('#d9c7a2'),
        colors={'table': '#d3c3a0', 'ink': '#2f2a1c', 'mark': '#ffc61a', 'last': '#e9b44c', 'good': '#4a8238', 'bad': '#d3261a', 'lit': '#ffe27a', 'chosen': '#3b6b35', 'board': '#fdf8ea'},
    ),
    slate=dict(
        name='Brass on slate', calm=0.4, show=['clue-2', 'line-across'], board=slate_board, line=wire, post=pin, clue=painted_clue, cross=scratch, inside=spark, desk=walnut(0.1),
        colors={'table': '#4a3426', 'ink': '#f6efe2', 'mark': '#8fd8ff', 'last': '#e6c07a', 'good': '#9ad58f', 'bad': '#ff6a52', 'lit': '#e0a83c', 'chosen': '#e0b050', 'board': '#2a1d14'},
    ),
):
    if s.wants('table'):
        wide = 14 if s.id == 'slate' else 20
        picture = studio.shoot(plank(wide + 1, wide + 1, s.desk, 1, edge=0, corner=0), (wide, wide), (1000, 1000), shadow=0, samples=24)
        middle = picture[..., :3].mean((0, 1))
        picture[..., :3] = middle + (picture[..., :3] - middle) * 0.4
        save(picture, s.folder / 'table.webp', 45)
    s.file('table', 'What lies behind everything, from above. It is cut to the shape of the screen, so keep it even', (1000, 1000))
    for name, deep, high, about in (('board', WIDE, 1000, 'The bare ground for every square size: the cells begin 5.5 in a hundred of its width from its edge'), ('board-tall', WIDE + 3, 1390, 'The same for 7 × 10 cells, with an edge as wide')):
        if s.wants(name):
            picture = studio.shoot(s.board(WIDE, deep), (WIDE, deep), (1000, high), shadow=0, samples=24)
            rim = round(1000 * EDGE * 0.62) + 6
            ground = picture[rim:-rim, rim:-rim, :3]
            # What lies on it has to be read.
            ground[:] = ground.mean((0, 1)) + (ground - ground.mean((0, 1))) * s.calm
            save(picture, s.folder / f'{name}.webp', 66)
        s.file(name, about, (1000, high))
    s.sprite('line-across', s.line, ABOUT['line-across'], (1.2, 0.5), px=200)
    s.sprite('line-down', lambda: s.line(90), ABOUT['line-down'], (0.5, 1.2), px=200)
    s.sprite('post', s.post, ABOUT['post'], 0.4, px=240)
    for clue in range(4):
        s.sprite(f'clue-{clue}', lambda: s.clue(clue), f'The number {clue}, in the middle of a cell and 0.8 of it wide', 0.8, px=200)
    s.sprite('cross', s.cross, ABOUT['cross'], 0.36, px=240)
    s.sprite('inside', s.inside, ABOUT['inside'], 0.8, px=180)


# ---------- the start screen ----------

# What is fenced in, and the cells whose number shows.
INSIDE = ['..##..', '.###.#', '.#.###', '##.#.#', '.###..']
SHOWN = ['..x..x', 'x..x..', '.xx.x.', 'x..xx.', '.x.x.x']


def garden(inside, shown, blades=900):
    """A corner of the garden with its fence closed, each number true."""
    rows, cols = len(inside), len(inside[0])
    is_in = lambda col, row: 0 <= col < cols and 0 <= row < rows and inside[row][col] == '#'
    side, pole = fence(WHITE), post(WHITE)
    things = [place(pole, col - cols / 2, rows / 2 - row) for col in range(cols + 1) for row in range(rows + 1)]
    for row in range(rows + 1):
        for col in range(cols + 1):
            x, y = col - cols / 2, rows / 2 - row
            if is_in(col, row) != is_in(col, row - 1):
                things.append(place(side, x + 0.5, y))
            if is_in(col, row) != is_in(col - 1, row):
                things.append(place(side, x, y - 0.5, turn=90))
    luck = chance('beds')
    for row in range(rows):
        for col in range(cols):
            x, y = at(col, row, cols, rows)
            count = sum(is_in(col, row) != is_in(col + a, row + b) for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1)))
            if shown[row][col] == 'x':
                things.append(place(flagstone(count, row), x, y, 0.01, turn=luck.uniform(-7, 7)))
            elif is_in(col, row):
                things += daisies(x, y, luck.uniform(0, 360))
    patches = [grass(1, 1, colour, k, blades, 0.1) for k, colour in enumerate((*LAWN, *LAWN))]
    for col in range(-7, 7):
        things.append(place(plank(1, 24, felt(shade(LAWN[col % 2], -0.12)), 0.1, 0, 0, seed=col), col + 0.5, 0))
        for row in range(-6, 8):
            things.append(place(patches[col % 2 + 2 * (row % 2)], col + 0.5, row + 0.5))
    return things


def scene():
    """The garden, and behind it a high hedge that shows its face."""
    luck = chance('back')
    leaves = [pebble_shape(0.15, 0.1, 0.045, felt(colour), seed=k) for k, colour in enumerate(LEAVES)]
    things = garden(INSIDE, SHOWN)
    things.append(place(rounded_box(18, 1, 0.8, 0.1, felt(LEAVES[3])), 0, 3.75))
    for _ in range(3000):
        things.append(ruffled(leaves, luck, luck.uniform(-7, 9), luck.uniform(3.25, 4.25), 0.8))
        things.append(ruffled(leaves, luck, luck.uniform(-7, 9), 3.24 + luck.uniform(-0.02, 0.02), luck.uniform(0.03, 0.8), tilt=-80))
    return things


art.cover(scene, table=[], look=(0.1, -0.1, 0.1), distance=13, height=42, turn=-20, fstop=9, power=1.55, dark=0.2, samples=64)
art.icon(lambda: garden(['...', '.#.', '.#.'], ['...', '.x.', '...']), table=[], look=(0, -0.05, 0.1), distance=3.9, height=58, turn=-16, fstop=12, power=1.5, dark=0.15)
