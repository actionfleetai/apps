"""Draws the pictures of Go: blender/run games/go-game/art.py [kaya/* cover …] [--draft]

Slate and shell on kaya, jade and bone-coloured stones on walnut, and glazed
stones on a painted board. A board is only its wood: view.tsx draws the lines,
so that one picture does for every size."""
import math

from cupboard import *
from workshop.materials import _recipe, _toned, _wood

art = Art(__file__)


@_recipe
def kaya(g, p):
    """Golden wood with narrow, straight, quiet grain, cut so that the lines run up the board."""
    return _wood(g, p, ('#eecb8c', '#deb16c', '#bd8a49'), rings=16, late=0.42, wave=0.1, fibre=0.2, cloud=0.22, coat=0.25, rough=0.5)


@_recipe
def shell(g, p):
    """Clamshell: white, with the fine lines in which it grew."""
    bend = g.noise(p, 0.9, 1, colour=True) * 0.12
    lines = g.noise((p + bend) * (15, 15, 0.35), 1, 1)
    colour = g.mix('#e6dfd0', '#fbf8f0', g.smooth(lines, 0.34, 0.56))
    return g.surface(_toned(g, colour, 0.02), 0.32, inside=0.12, inside_scale=0.05, inside_radius=(1.0, 0.9, 0.75), coat=0.45, coat_rough=0.1), '#f3eee2'


@_recipe
def nachi(g, p):
    """The black slate of go stones: rubbed smooth, with hardly a cloud in it."""
    cloud = g.noise(p, 2.2, 3)
    colour = g.mix('#1b1e21', '#30353a', g.smooth(cloud, 0.3, 0.72))
    return g.surface(_toned(g, colour, 0.08), 0.42, normal=g.bump(g.noise(p, 60, 2), 0.004), shine=0.45), '#25292d'


@_recipe
def nephrite(g, p):
    """Deep green jade, clouded and not streaked, so that it stays calm in a crowd."""
    cloud = g.noise(p + g.noise(p, 1.1, 2, colour=True), 1.5, 3, 0.5)
    colour = g.mix('#236b4a', '#4fa27a', g.smooth(cloud, 0.3, 0.72))
    return g.surface(_toned(g, colour), 0.26, inside=0.35, inside_scale=0.1, inside_radius=(0.5, 1.0, 0.6), coat=0.7, coat_rough=0.08), '#378561'


R, HIGH = 0.475, 0.3
SIDES = {'black': 2, 'white': 3}


def lay_of(n):
    return '' if n == 1 else f'-{n}'


for s in art.skins(
    kaya=dict(
        name='Slate and Shell', show=['black', 'white'],
        colors={'table': '#33413a', 'ink': '#f5efe2', 'mark': '#ffcf5e', 'last': '#e2703a', 'good': '#9bd48a', 'bad': '#d8402c', 'line': '#3a2512', 'black': '#23272b', 'white': '#f7f3e8'},
        black=nachi(), white=shell(), board=kaya(), cut='go',
    ),
    jade=dict(
        name='Jade and Walnut', show=['black', 'white'],
        colors={'table': '#1d2422', 'ink': '#efe6d3', 'mark': '#f0c662', 'last': '#e98a4d', 'good': '#8fd18a', 'bad': '#ff6f5c', 'line': '#e0bd85', 'black': '#1f6a4b', 'white': '#f0e4c8'},
        black=nephrite(), white=ivory('#f1e4c6'), board=walnut(), cut='go4',
    ),
    porcelain=dict(
        name='Porcelain', show=['black', 'white'],
        colors={'table': '#f0e3d0', 'ink': '#2f3a4a', 'mark': '#d9622f', 'last': '#d9622f', 'good': '#3f8f6b', 'bad': '#c8351f', 'line': '#2f5a5c', 'black': '#24437f', 'white': '#fffaf0'},
        black=glaze('#223f7c', speckle=0.0), white=glaze('#f9f3e6', speckle=0.5), board=painted('#a9cdbf'), cut='go',
    ),
):
    for side, many in SIDES.items():
        for n in range(1, many + 1):
            s.sprite(
                f'{side}{lay_of(n)}', lambda: place(stone(R, HIGH, s[side], seed=f'{side}{n}', wobble=0.006), turn=[0, 24, -31][n - 1]),
                f'A {side} stone from above, {2 * R:.2f} of the space between two lines' + ('' if n == 1 else ': another, so that no two beside each other are the same'), samples=96,
            )
    s.picture('board', lambda: plank(10, 10, s.board, 0.5, edge=0.07, corner=0.1, grain='y', seed=s.cut, spin=0.0), 'The wood of the board, edge to edge, for every size: the lines are drawn over it', size=(10, 10), px=1100)


# ---------- the pictures of the game ----------

# A quiet middle game.
GAME = ['.........', '..x..o...', '.xo.o.o..', '..xo.o.x.', '..x.xxo..', '...x.oxx.', '..xo.o...', '...oo....', '.........']


# How thick the board is.
DEEP = 1.3


def bowl(material, colour, x, y):
    """A turned bowl on the table beside the board, full of stones."""
    wall = lathe([(0.85, 0), (0.95, 0.05, 0.03), (1.42, 0.55, 0.4), (1.38, 1.1, 0.2), (1.16, 1.3, 0.05), (1.06, 1.27, 0.04), (1.22, 1.0, 0.2), (1.2, 0.6, 0.3), (0.7, 0.3, 0.1), (0, 0.28)], material, f'bowl{x}')
    luck = chance(f'bowl{x}')
    inside = []
    for layer in range(5):
        for k in range(7):
            a, far = k * math.pi / 3 + layer * 0.5, 0.64 * (k > 0) * (1 - 0.06 * layer)
            z = 0.32 + 0.2 * layer + 0.06 * (k == 0) + luck.uniform(0, 0.05)
            inside.append(place(colour, x + far * math.cos(a), y + far * math.sin(a), z - DEEP, turn=luck.uniform(0, 360), tilt=luck.uniform(-12, 12), roll=luck.uniform(-12, 12)))
    return [place(wall, x, y, -DEEP), *inside]


def scene():
    black, white = stone(R, HIGH, nachi(), seed=1, wobble=0.006), stone(R, HIGH, shell(), seed=2, wobble=0.006)
    board = ruled(9, 9, kaya(), margin=0.8, width=0.028, stars=[(2, 2), (6, 2), (2, 6), (6, 6), (4, 4)], star=0.08, h=DEEP, seed='go', colour=ink('#2a1a0c'), spin=0.0)
    things = [board]
    luck = chance(7)
    for row, line in enumerate(GAME):
        for col, one in enumerate(line):
            if one == '.':
                continue
            x, y = at(col, row, 9, 9)
            things.append(place(black if one == 'x' else white, x + luck.uniform(-0.03, 0.03), y + luck.uniform(-0.03, 0.03), 0, turn=luck.uniform(0, 360)))
    return things + bowl(cherry(), black, 5.4, 5.9) + bowl(cherry(), white, 1.2, 7.2)


art.cover(scene, look=(1.0, 1.4, -0.2), distance=19, height=30, turn=-22, lens=75, fstop=5, focus=(0.6, -0.4, 0.2), table=felt('#46564b'))


def near():
    board = ruled(9, 9, kaya(), margin=0.8, width=0.035, h=DEEP, seed='go', colour=ink('#2a1a0c'), spin=0.0)
    black, white = stone(R, HIGH, nachi(), seed=1, wobble=0.006), stone(R, HIGH, shell(), seed=2, wobble=0.006)
    return [board, place(black, -1, 0, 0, turn=20), place(white, 0, 0, 0), place(black, 0, 1, 0, turn=140), place(black, 1, 0, 0, turn=70), place(white, 0, -1, 0, turn=15)]


art.icon(near, look=(0, 0, 0.1), distance=5.4, height=48, turn=20, lens=85, fstop=9)
