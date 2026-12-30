"""Draws the pictures of Word Tiles: blender/run games/word-tiles/art.py [linen/* cover …] [--draft]

The tiles are blank: the page writes the letters, so that any language fits.
The signs on the board are pictures of their own, so that one board serves
every layout: round for a letter, pointed for a word, with how many times."""
from cupboard import *
from workshop import studio

art = Art(__file__)
RIM = 0.4
SIGNS = {
    'letter-2': 'Under a square whose letter counts twice: round',
    'letter-3': 'Under a square whose letter counts three times: round',
    'word-2': 'Under a square whose word counts twice: pointed',
    'word-3': 'Under a square whose word counts three times: pointed',
}

# The colours of the linen skin, which is on the box too: cloth and numeral.
FELTS = {'letter-2': ('#9dc283', '#1d3a17'), 'letter-3': ('#4b7a4f', '#fbf6e6'), 'word-2': ('#e0a63a', '#4a2f08'), 'word-3': ('#7f2f56', '#fdf3ea')}


def outline_of(kind):
    """Round for a letter; for a word a square on its corner, with soft points."""
    return circle(0.39) if kind.startswith('letter') else rect(0.64, 0.64, 0.07).turn(45)


def stitched(w, corner, count, colour, wide=0.05):
    """A running stitch round a square."""
    path = np.array(rect(w, w, corner, n=24).loops[0])
    path = np.concatenate([path, path[:1]])
    along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    threads = []
    for k in range(count):
        ends = [(k + part) / count * along[-1] for part in (0, 0.16, 0.33, 0.5, 0.66)]
        threads += line([(np.interp(at, along, path[:, 0]), np.interp(at, along, path[:, 1])) for at in ends], wide).loops
    return extrude(Strokes(threads), 0.02, paper(colour), 0.009)


# ---------- linen: a sewn cloth, felt signs and walnut tiles ----------


def ruled_in(thing, n, width, rim, material):
    """The lines of the board let into it: those across a hair above those down, as two
    of the same height would fight where they cross."""
    lines = grid(n, n, width, rim=rim).loops
    return inlay(inlay(thing, Strokes(lines[:n + 1]), material), Strokes(lines[n + 1:]), material)


def finer(thing, times):
    """The same stuff, woven finer: it was cut from a cloth so many times as large."""
    at = thing.data.attributes['at'].data
    where = np.empty(len(at) * 3, 'f')
    at.foreach_get('vector', where)
    at.foreach_set('vector', where * times)
    return thing


def cloth_board(n):
    whole = n + 2 * RIM
    cloth = ruled_in(plank(whole, whole, linen('#ffedc9'), 0.06, edge=0.03, corner=0.18), n, 0.034, 0.05, ink('#a8966f'))
    return [finer(cloth, 3.6), stitched(whole - 0.34, 0.12, round(n * 6.4), '#8f4a63')]


def cloth_sign(kind, colour, ink_):
    patch = slab(outline_of(kind), 0.045, felt(colour), 0.02)
    return inlay(patch, letter(kind[-1], 0.44, 'sans').bolder(0.012), paper(ink_))


# ---------- bakelite: poured resin on lacquer and brass ----------


def lacquer_board(n):
    whole = n + 2 * RIM
    plate = ruled_in(plank(whole, whole, lacquer('#1b2c3d'), 0.1, edge=0.05, corner=0.3), n, 0.03, 0.03, ink('#5d7589'))
    w = whole - 0.36
    return inlay(plate, rect(w, w, 0.2) + rect(w - 0.1, w - 0.1, 0.16), brass(0.1))


def enamel_sign(kind, colour, ink_):
    whole = outline_of(kind)
    return join(slab(whole, 0.03, brass(0.1), 0.015), place(inlay(slab(whole.scale(0.86), 0.03, enamel(colour), 0.012), letter(kind[-1], 0.44, 'sans').bolder(0.012), ink(ink_)), z=0.012))


def holder(wood, line_):
    """What the letters stand on, from above: a long ledge with a lip in front."""
    ledge = rounded_box(8.5, 1.2, 0.2, 0.09, wood)
    lip = place(rounded_box(8.36, 0.13, 0.12, 0.05, wood, seed=2), y=-0.5, z=0.18)
    return [inlay(ledge, rect(8.2, 0.02).move(0, 0.47), line_), lip]


def resin_tile(seed):
    return finer(tile(0.9, 0.9, 0.26, jade('#cf8527'), 0.24, 0.09, seed=seed * 5), 0.6)


def walnut_tile(seed):
    return tile(0.9, 0.9, 0.26, walnut(0.45), 0.12, 0.055, seed=seed * 7 + 1, grain='y')


for s in art.skins(
    linen=dict(
        name='Linen and walnut', show=['tile', 'word-3'], board=cloth_board, sign=cloth_sign, tile=walnut_tile, table=painted('#a9b596', 0.05), strips=5, table_quality=92, holder=(oak(), ink('#7a5c30')), middle=felt('#c2693f'),
        signs=FELTS,
        colors={'table': '#a9b596', 'ink': '#1f2a1c', 'mark': '#f0b83c', 'mark-ink': '#2a1c04', 'last': '#d9663f', 'good': '#1d5a35', 'bad': '#8d2b20', 'letter': '#fbefd6', 'blank': '#ffc56b', 'key': '#f3ecdb', 'key-ink': '#2a2a1e'},
    ),
    bakelite=dict(
        name='Bakelite and brass', show=['tile', 'letter-3'], board=lacquer_board, sign=enamel_sign, tile=resin_tile, table=ebony(), strips=1, table_quality=88, holder=(walnut(0.45), brass(0.1)), middle=brass(0.2),
        signs={'letter-2': ('#2f7f82', '#eefaf6'), 'letter-3': ('#a6e0cf', '#123b3c'), 'word-2': ('#80589f', '#fbf3ff'), 'word-3': ('#f0bfe0', '#4a1c48')},
        colors={'table': '#2a211c', 'ink': '#f3ead8', 'mark': '#ffd27a', 'mark-ink': '#2b1c05', 'last': '#8fe0cf', 'good': '#94dcae', 'bad': '#ff9d85', 'letter': '#2b1303', 'blank': '#7d1024', 'key': '#3e4f5b', 'key-ink': '#f3ead8'},
    ),
):
    for n in (15, 11):
        s.picture(f'board-{n}', lambda n=n: s.board(n), f'The board of {n} × {n} squares, with a rim {RIM} of a square wide', size=(n + 2 * RIM,) * 2, px=1200 if n == 15 else 960, quality=64)
    for k in (1, 2, 3):
        s.sprite(f'tile-{k}' if k > 1 else 'tile', lambda k=k: s.tile(k), 'A blank tile: the page writes the letter on it' if k == 1 else 'Another, so that no two side by side look the same', px=144, samples=64)
    for kind, about in SIGNS.items():
        s.sprite(kind, lambda kind=kind: s.sign(kind, *s.signs[kind]), about, px=128, samples=64, shadow=0.7)
    s.sprite('middle', lambda: slab(star(8, 0.36, 0.62), 0.04, s.middle, 0.015), 'Under the middle square, which the first word goes over', px=128, samples=64, shadow=0.7)
    s.sprite('rack', lambda: holder(*s.holder), 'What your letters stand on, from above: 8.5 × 1.2 tiles, stretched a little to fit', size=(8.7, 1.4), px=(1044, 168), samples=48)
    if s.wants('table'):
        save(studio.shoot(plank(13, 13, s.table, 1, edge=0, corner=0, strips=s.strips), (12, 12), (900, 900), shadow=0, samples=32), s.folder / 'table.webp', s.table_quality)
    s.file('table', 'What lies behind everything, from above. It is cut to the shape of the screen, so keep it even', (900, 900))


# ---------- the box ----------


def uncrossed(loop):
    """The outline without its small knots. The sans font has them in its inner corners,
    and a plate cut along a line that crosses itself gets holes."""
    n = len(loop)
    for k in range(n):
        for far in range(2, min(9, n // 2 + 1)):
            a, b, c, d = (loop[(k + step) % n] for step in (0, 1, far, far + 1))
            ways = np.column_stack([b - a, c - d])
            if abs(np.linalg.det(ways)) < 1e-9:
                continue
            along = np.linalg.solve(ways, c - a)
            if (along > 1e-6).all() and (along < 1 - 1e-6).all():
                return uncrossed(np.array([a + along[0] * (b - a), *[loop[(k + step) % n] for step in range(far + 1, n + 1)]]))
    return loop


def lettered(one, x, y, z=0.0, turn=0.0):
    seed = ord(one) + round(3 * x + 7 * y)
    whole = Symbol([uncrossed(loop) for loop in letter(one, 0.52, 'sans').loops])
    return place(inlay(walnut_tile(seed), whole, boxwood()), x, y, z, turn=turn)


def crossed():
    shake = np.random.default_rng(4)
    laid = [(one, k - 3, 0) for k, one in enumerate('WORDS')] + [(one, 1, 4 - k) for k, one in enumerate('TILE')]
    things = [lettered(one, x + shake.uniform(-0.025, 0.025), y + shake.uniform(-0.025, 0.025), turn=shake.uniform(-2.5, 2.5)) for one, x, y in laid]
    for kind, x, y in (('word-3', -1, 2), ('letter-2', -3, 1), ('letter-3', -2, 3), ('word-2', 2, 1), ('letter-2', 3, 3), ('word-2', -1, -2), ('letter-3', 2, -1), ('letter-2', -4, 2), ('word-3', 3, -2), ('letter-2', -3, -1), ('word-2', -4, 4), ('letter-3', 0, 5)):
        things.append(place(cloth_sign(kind, *FELTS[kind]), x, y))
    return [*cloth_board(15), *things]


art.cover(crossed, table=painted('#a9b596', 0.05), look=(-0.45, 1.45, 0), distance=18.5, height=56, turn=-13, light=40, fstop=5.0, focus=(0.2, 0.2, 0.26), samples=96)


def pair():
    return [lettered('A', 0.36, 0.38, turn=-9), lettered('W', -0.18, -0.2, 0.26, turn=8)]


art.icon(pair, table=felt('#a9b596'), look=(0.08, 0.06, 0.2), distance=4.3, height=70, light=45)
