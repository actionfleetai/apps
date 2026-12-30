"""Draws the pictures of Memory Match: blender/run games/memory-match/art.py [cabinet/* …] [--draft]

Small treasures in the round on cards of cream board, and animals of cut paper."""
from cupboard import *
from workshop import studio

from animals import ANIMALS
from treasures import THINGS, acorn, bell, key, mushroom, teapot

art = Art(__file__, quality=82)
SEEN = 222
WIDE, HIGH, ROUND = 1, 1.14, 0.12


# ---------- the cards ----------


def board(material, thick=0.05):
    return tile(WIDE, HIGH, thick, material, corner=ROUND, edge=0.014)


def cream():
    return inlay(board(card('#f9f1e0')), rect(0.93, 1.07, 0.09) + rect(0.918, 1.058, 0.084), ink('#d8c49c'))


def compass():
    """Green cloth with a star printed in gold: metal would be dark when seen from straight above."""
    metal, cloth = ink('#e6bd63'), felt('#1f5f58')
    thing = inlay(board(cloth), rect(0.86, 1.0, 0.075) + rect(0.832, 0.972, 0.06), metal)
    thing = inlay(thing, ring(0.315, 0.016), metal, z=0.05)
    thing = inlay(thing, star(8, 0.27, 0.3).turn(22.5), ink('#6fae9e'), z=0.05)
    thing = inlay(thing, star(4, 0.36, 0.22), metal, z=0.0515)
    for x in (-1, 1):
        for y in (-1, 1):
            thing = inlay(thing, star(4, 0.055, 0.4).move(x * 0.33, y * 0.4), metal, z=0.05)
    return inlay(thing, circle(0.045), cloth, z=0.054)


def white():
    return board(paper('#fffaf0'))


def flower():
    """Coral paper with a flower of cut petals on it."""
    things = [board(paper('#e8604c'))]

    def add(symbol, colour, k):
        things.append(place(extrude(symbol, 0.008, paper(colour), edge=0, seed=k), 0, 0, 0.05 + 0.016 * k, vary=0))

    for n, (long, wide, colour, turn) in enumerate(((0.42, 0.15, '#f58a6c', 0), (0.33, 0.12, '#fbd0a8', 22.5), (0.22, 0.09, '#fff3da', 0))):
        for k in range(8):
            add(petal(long, wide).turn(k * 45 + turn), colour, n + 1 + k * 0.05)
    add(circle(0.075), '#f3b52f', 4.5)
    for x in (-1, 1):
        for y in (-1, 1):
            add(circle(0.04).move(x * 0.37, y * 0.44), '#fbd0a8', 1)
    return things


def petal(long, wide):
    t = np.linspace(0, 1, 24)
    w = wide * np.sin(math.pi * t**1.3) ** 0.8 / 2 + 0.001
    return outline([*zip(w, t * long), *zip(-w[::-1], t[::-1] * long)])


def cards(s, front, back, about):
    size = (WIDE, HIGH)
    s.picture('front', front, 'The side with the picture, without it: the pictures are laid on it', size=size, px=296, samples=48)
    s.picture('back', back, about, size=size, px=296, samples=96)


def table(s, ground, px, light=1):
    """`light` under 1 is a lamp turned down: the words of the page are read on it."""
    if s.wants('table'):
        picture = studio.shoot(ground(), (11, 11), (px, px), shadow=0, samples=40)
        picture[..., :3] *= light
        save(picture, s.folder / 'table.webp', 74)
    s.file('table', 'Behind everything, cut to the shape of the screen', (px, px))


# ---------- the pictures ----------


def fitted(thing, camera, room=0.88, tilt=30):
    """The thing as large as its card allows, and how far its foot is above the lower edge."""
    corners = np.array([thing.matrix_basis @ v.co for v in thing.data.vertices])
    a = math.radians(tilt)
    x, y = corners[:, 0], corners[:, 1] if camera == 'top' else corners[:, 1] * math.sin(a) + corners[:, 2] * math.cos(a)
    grow = room / max(np.ptp(x), np.ptp(y))
    low = corners[:, 2].min() * grow
    middle = (x.max() + x.min()) / 2 * grow, (y.max() + y.min()) / 2 * grow
    thing.scale = (grow,) * 3
    thing.location = (-middle[0], -middle[1] if camera == 'top' else 0, -low)
    return thing, 0.5 - (middle[1] - low * math.cos(a))


def treasures(s):
    for n, (about, make, camera) in enumerate(THINGS, 1):
        thing, foot = fitted(make(), camera) if s.wants(f'picture-{n}') else (None, 0)
        s.sprite(f'picture-{n}', thing, about, px=SEEN, camera=camera, samples=96, **({} if camera == 'top' else dict(foot=foot, tilt=30)))


def layer(colour, symbol, k):
    """A sheet of paper, cut out and laid on `k` others. The first few lie apart: their shadows are the drawing."""
    return place(extrude(symbol.move(-50, 50).scale(0.0098), 0.008, paper(colour), edge=0, seed=k), 0, 0, 0.012 * k + 0.02 * min(k, 3), vary=0)


def animals(s):
    for n, (about, make, colour) in enumerate(ANIMALS, 1):
        s.sprite(f'picture-{n}', lambda: [layer(colour, circle(47).move(50, -50), 0), *[layer(c, symbol, k) for k, (c, symbol) in enumerate(make(), 1)]], about, px=SEEN, samples=64)


for s in art.skins(cabinet=dict(
    name='Cabinet', show=['picture-1', 'picture-6'],
    colors={'table': '#2d1f18', 'ink': '#f8eedb', 'mark': '#ffce5c', 'last': '#e9b44c', 'good': '#a6e08c', 'bad': '#f0907c'},
)):
    treasures(s)
    cards(s, cream, compass, 'The back of every card: green cloth with a golden star')
    table(s, lambda: plank(12, 12, walnut(0.15), 1, strips=4, edge=0.012, corner=0, seed=3), 1000, light=0.6)

for s in art.skins(paper=dict(
    name='Paper Zoo', show=['picture-1', 'picture-18'],
    colors={'table': '#c9dcdc', 'ink': '#2c3440', 'mark': '#b0341f', 'last': '#d9905c', 'good': '#1f7a45', 'bad': '#b3261e'},
)):
    animals(s)
    cards(s, white, flower, 'The back of every card: coral paper with a paper flower')
    table(s, lambda: plank(12, 12, felt('#c9dcdc'), 1, edge=0, corner=0, seed=5), 800)


# ---------- the pictures of the game ----------


def set_out(places, things):
    """Cards on a table, `places` as (x, y, turn, name): '' face down, or with the thing itself standing on its card."""
    down, up = compass(), cream()
    scene = []
    for x, y, turn, name in places:
        scene.append(place(up if name else down, x, y, 0, turn=turn))
        if name:
            make, room, camera = things[name]
            thing, _ = fitted(make(), camera, room)
            scale = thing.scale[0]
            low = min((thing.matrix_basis @ v.co).z for v in thing.data.vertices)
            centre = thing.location
            thing.location = (x + centre.x, y + centre.y - 0.05, 0.052 - low + centre.z)
            thing.scale = (scale,) * 3
            scene.append(thing)
    return scene


THERE = {'acorn': (acorn, 0.74, 'stand'), 'mushroom': (mushroom, 0.72, 'stand'), 'key': (key, 0.84, 'top'), 'teapot': (teapot, 0.8, 'stand'), 'bell': (bell, 0.8, 'stand')}
art.cover(
    lambda: set_out([
        (-1.72, 1.36, 3, ''), (-0.58, 1.33, -2, 'teapot'), (0.56, 1.36, 1, ''), (1.7, 1.33, -3, ''), (2.85, 1.36, 2, ''),
        (-1.7, 0.03, -3, ''), (-0.56, 0.0, 2, 'mushroom'), (0.6, 0.04, -1, ''), (1.74, 0.0, 3, 'mushroom'), (2.88, 0.03, -2, ''),
        (-1.74, -1.3, 2, ''), (-0.6, -1.33, -2, ''), (0.56, -1.3, 2, 'key'), (1.7, -1.33, -2, ''),
    ], THERE),
    look=(0.5, -0.12, 0.2), distance=9.2, height=40, turn=-12, lens=80, fstop=8, focus=(-0.5, -0.1, 0.4), table=walnut(0.15), light=14,
)
art.icon(lambda: set_out([(-1.16, 0.1, 5, ''), (0, 0, -5, 'mushroom'), (1.16, 0.12, -3, '')], THERE), look=(0, 0.1, 0.27), distance=3.3, height=40, turn=-8, lens=80, fstop=11, table=walnut(0.15))
