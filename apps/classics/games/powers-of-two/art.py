"""Draws the pictures of Powers of Two: blender/run games/powers-of-two/art.py [workshop/* cover …] [--draft]

`tile-1` to `tile-17` go up in worth; the view picks some of them for each ladder
and writes the number over them. `board` is the bare board with its edge, 4 in a
hundred of its width, and the view lays `well` on it once for each place, so one
picture does for every size of board."""
from cupboard import *
from workshop import studio

art = Art(__file__, quality=84)
EDGE = 0.04
# The board picture in cells, if it held four to a side.
WIDE = 4 / (1 - 2 * EDGE)
PLACES = 17


def octagon(half, off):
    """A square with its corners sawn off."""
    a, b = half, half - off
    return outline([(a, -b), (a, b), (b, a), (-b, a), (-a, b), (-a, -b), (-b, -a), (b, -a)])


# ---------- the workshop: offcuts of everything, each sawn to the same block ----------

STUFF = [
    terracotta(), pine(), maple(), stained('#74261f'), walnut(), sandstone('#cdbda6'), slate('#56636f'), granite(), marble_white(), marble_black(), jade('#4c9470'),
    copper(0.15), brass(0.1), gold(0.05), enamel('#a51c30'), enamel('#1f4fae'), enamel('#14724a'),
]
ABOUT = ['baked clay', 'pine', 'maple', 'red mahogany', 'walnut', 'sandstone', 'slate', 'granite', 'white marble', 'black marble', 'jade', 'copper', 'brass', 'gold', 'red enamel in gold', 'blue enamel in gold', 'green enamel in gold']


def block(n):
    if n < 14:
        return slab(octagon(0.455, 0.15), 0.24, STUFF[n], 0.045, seed=n + 40)
    return inlay(slab(octagon(0.455, 0.15), 0.24, gold(0.05), 0.045, seed=n), octagon(0.365, 0.12), STUFF[n], proud=0.012)


def workshop_well():
    return cut(plank(1.2, 1.2, leather('#24404a'), 0.3, 0, 0), place(slab(octagon(0.47, 0.152), 0.3, None, 0, 0), z=-0.13), inside=leather('#17303a'))


def workshop_board():
    return [plank(4.1, 4.1, leather('#24404a'), 0.2, 0, 0), frame(4, 4, WIDE * EDGE, oak(), high=0.1, round=0.05, seed=3)]


# ---------- the pottery: small dishes, each dipped in a glaze of its own ----------

GLAZES = ['#efe6d6', '#f3dc9a', '#f5c08e', '#f2a48f', '#ec9db0', '#d9a2cf', '#b8a4dd', '#98aee6', '#8cc8ea', '#86d3d0', '#8fd3a6', '#c3d67f', '#e9b53f', '#fbf3e2', '#de5f4e', '#3f62b0', '#7b3f7f']
POTS = ['cream', 'butter', 'apricot', 'peach', 'rose', 'mauve', 'lavender', 'pale blue', 'sky', 'water', 'mint', 'pistachio', 'honey', 'white with a gold rim', 'coral', 'cobalt', 'plum']


def dish(n):
    whole = disc(0.455, 0.2, glaze(GLAZES[n], 0.25 if n % 3 == 0 else 0), edge=0.06, rim=0.075, dish=0.05, seed=n)
    if n != 13:
        return whole
    return [whole, cut(disc(0.459, 0.206, gold(0.05), edge=0.06), place(disc(0.378, 0.6, None, edge=0), z=-0.2))]


def pottery_well():
    return cut(plank(1.2, 1.2, painted('#eceaf0'), 0.3, 0, 0), place(disc(0.48, 0.3, None, edge=0), z=-0.09), inside=painted('#c3c6d6'))


def pottery_board():
    return plank(WIDE, WIDE, painted('#eceaf0'), 0.3, 0.05, 0.3, seed=2)


def calm(picture, keep, much=1.0):
    """The same stuff with less to see in it, and `much` as light, so that what lies on it is read."""
    solid_ = picture[..., 3] > 0.99 if picture.shape[2] == 4 else np.ones(picture.shape[:2], bool)
    middle = picture[..., :3][solid_].mean(0)
    picture[solid_, :3] = np.clip((middle + (picture[solid_, :3] - middle) * keep) * much, 0, 1)
    return picture


def reads(picture):
    """The colour of a number on this tile: its own, as dark or as light as it takes."""
    h, w = picture.shape[:2]
    middle = picture[h // 3 : -h // 3, w // 4 : -w // 4, :3].reshape(-1, 3).mean(0)
    light = lambda c: (np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4) * (0.2126, 0.7152, 0.0722)).sum() + 0.05
    dark, pale = middle * 0.17, 1 - (1 - middle) * 0.07
    best = dark if light(middle) / light(dark) > light(pale) / light(middle) else pale
    return '#' + ''.join(f'{round(v * 255):02x}' for v in best)


def alone(picture, far):
    """Only the hollow and its lip: the board goes on around it."""
    h, w = picture.shape[:2]
    y, x = (np.mgrid[0:h, 0:w] + 0.5) / h - 0.5
    alpha = np.clip((0.497 - far(np.abs(x), np.abs(y))) / 0.014, 0, 1)
    return np.concatenate([picture[..., :3], alpha[..., None]], 2)


for s in art.skins(
    workshop=dict(
        name='Workshop', show=['tile-3', 'tile-14'], piece=block, told=ABOUT, well=workshop_well, board=workshop_board, desk=walnut(0.05), quiet=0.45, tamed={1: (0.6,), 5: (0.8,), 7: (0.5, 1.12), 9: (0.7,), 12: (1, 1.12), 13: (1, 1.35)},
        far=lambda x, y: np.maximum(np.maximum(x, y), (x + y - 0.17) / math.sqrt(2) + 0.13),
        colors={'table': '#523624', 'ink': '#f5eee2', 'mark': '#ffc861', 'last': '#d9a25a', 'good': '#a4d38a', 'bad': '#ff8f78'},
    ),
    pottery=dict(
        name='Pottery', show=['tile-5', 'tile-9'], piece=dish, told=POTS, well=pottery_well, board=pottery_board, desk=felt('#b2c6be'), quiet=0.8, tamed={},
        far=np.hypot,
        colors={'table': '#b2c6be', 'ink': '#2a3138', 'mark': '#9a4a12', 'last': '#8a6a3a', 'good': '#1b5432', 'bad': '#8f2417'},
    ),
):
    for n in range(PLACES):
        name = f'tile-{n + 1}'
        if s.wants(name):
            picture = calm(studio.shoot(s.piece(n), (1, 1), (176, 176), vary=f'{s.id}/{name}'), *s.tamed.get(n, (1,)))
            save(picture, s.folder / f'{name}.webp', art.quality)
            s.words['colors'][f'on-{n + 1}'] = reads(picture)
        s.file(name, f'Step {n + 1} of {PLACES} in worth: {s.told[n]}. Its number goes over it, in the colour on-{n + 1}', (176, 176))
    if s.wants('well'):
        save(alone(calm(studio.shoot(s.well(), (1, 1), (176, 176), shadow=0), s.quiet), s.far), s.folder / 'well.webp', art.quality)
    s.file('well', 'One empty place. It is laid on the board as often as there are places', (176, 176))
    if s.wants('board'):
        picture = studio.shoot(s.board(), (WIDE, WIDE), (960, 960), shadow=0, samples=24)
        inside = (slice(round(960 * EDGE) + 5, -round(960 * EDGE) - 5),) * 2
        picture[inside] = calm(picture[inside], s.quiet)
        save(picture, s.folder / 'board.webp', 78)
    s.file('board', 'The bare board for every size: the places begin 4 in a hundred of its width from its edge', (960, 960))
    if s.wants('table'):
        save(calm(studio.shoot(plank(27, 27, s.desk, 1, 0, 0), (26, 26), (1000, 1000), shadow=0, samples=32), 0.4), s.folder / 'table.webp', 50)
    s.file('table', 'What lies behind everything, from above. It is cut to the shape of the screen, so keep it even', (1000, 1000))


# ---------- the start screen ----------

# Which tile is a 2, a 4 and so on.
WORTH = {2: 1, 4: 2, 8: 4, 16: 5, 32: 6, 64: 7, 128: 9, 256: 11, 512: 12, 1024: 13}
PALE = {8, 16, 64, 512}


def numbered(worth):
    text = str(worth)
    sign = letter(text, {1: 0.46, 2: 0.4, 3: 0.28, 4: 0.21}[len(text)], 'sans')
    return inlay(block(WORTH[worth] - 1), sign, enamel('#fff4de') if worth in PALE else ink('#2a1710'))


def scene():
    rows = [[2, 0, 4, 2], [8, 4, 16, 0], [32, 64, 8, 4], [1024, 256, 128, 32]]
    things = [workshop_board()]
    made = {worth: numbered(worth) for worth in WORTH}
    for row, line_ in enumerate(rows):
        for col, worth in enumerate(line_):
            x, y = at(col, row, 4, 4)
            if worth:
                things.append(place(made[worth], x, y, 0.002, turn=chance('scene', row, col).uniform(-2.5, 2.5)))
    things += [place(made[512], 2.95, -1.35, -0.2, turn=17), place(block(13), 3.55, -0.1, -0.2, turn=-24), place(made[2], -2.75, 0.75, -0.2, turn=28), place(block(14), 2.85, 1.0, -0.2, turn=41)]
    return things


art.cover(scene, table=walnut(0.1), look=(-0.2, -0.6, 0), distance=9.4, height=36, turn=-24, fstop=6, focus=(-0.8, -1.3, 0.2), samples=64)


def badge():
    made = [place(numbered(worth), x, y, 0.002) for worth, x, y in ((1024, -0.5, -0.5), (256, 0.5, -0.5), (8, -0.5, 0.5), (64, 0.5, 0.5))]
    return [plank(2.5, 2.5, leather('#24404a'), 0.2, 0.05, 0.2), *made]


art.icon(badge, table=walnut(0.1), look=(0, -0.05, 0.1), distance=6.2, height=62, turn=-12, fstop=12)
