"""Draws the pictures of Tock: blender/run games/tock/art.py

The places of the hollows are those of places.ts: node reads them from there."""
import json
import subprocess

import bpy

from cupboard import *
from workshop.nodes import Graph, linear

art = Art(__file__)
HERE = Path(__file__).resolve().parent

PLACES = '''
import { placeAt, shapeOf } from './places.ts';
const board = (arms) => {
  const at = (place) => placeAt(arms, (seat) => seat, place);
  const four = (from) => Array.from({ length: arms }, (_, seat) => [0, 1, 2, 3].map((k) => at(from + seat * 4 + k)));
  return { rim: shapeOf(arms).rim, ring: Array.from({ length: arms * 18 }, (_, n) => at(n)), home: four(200), yard: four(300) };
};
console.log(JSON.stringify({ 4: board(4), 6: board(6) }));
'''
found = subprocess.run(['node', '--input-type=module', '-e', PLACES], cwd=HERE, capture_output=True, text=True, check=True).stdout
# y goes down on the page and up here.
up = lambda points: [(x, -y) for x, y in points]
BOARDS = {int(arms): {'rim': one['rim'], 'ring': up(one['ring']), 'home': [up(four) for four in one['home']], 'yard': [up(four) for four in one['yard']]} for arms, one in json.loads(found).items()}

# How big a ball is, and how deep it sits in its hollow.
BALL, SUNK = 0.42, 0.2


def arrow(r):
    """Round with the clock, the way everyone goes: a line, and the head at its end."""
    turn = [math.radians(a) for a in range(75, -196, -6)]
    end = turn[-1]
    tip = 0.28 * r + 0.1
    ahead, out = np.array((math.sin(end), -math.cos(end))), np.array((math.cos(end), math.sin(end)))
    return [(r * math.cos(a), r * math.sin(a)) for a in turn], [out * r + ahead * tip, out * (r + tip * 0.62), out * (r - tip * 0.62)]


def from_lines(x, y, points):
    """How far each place is from a line through the points."""
    best = np.full(x.shape, np.inf)
    for (ax, ay), (bx, by) in zip(points, points[1:]):
        dx, dy = bx - ax, by - ay
        t = np.clip(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1)
        best = np.minimum(best, np.hypot(x - ax - t * dx, y - ay - t * dy))
    return best


def board(arms, wood, line, hollow, more=(), step=0.016):
    """A round board: the ring and the way between its hollows. The coloured hollows
    are parts of their own. It is made as a relief, ring by ring from the middle: so
    many cuts as this has are more than cutters bear. `more` are hollows that it has besides the ring."""
    what = BOARDS[arms]
    rim = what['rim']
    r = np.append(np.arange(0.001, rim, step), rim)
    a = np.linspace(0, 2 * math.pi, round(2 * math.pi * rim / step), endpoint=False)
    r_, a_ = np.meshgrid(r, a, indexing='ij')
    x, y = r_ * np.cos(a_), r_ * np.sin(a_)

    way, head = arrow(0.85 if arms == 4 else 1.45)
    cuts = [[*what['ring'], what['ring'][0]], way]
    way_ = np.minimum(np.min([from_lines(x, y, one) for one in cuts], 0) - 0.075, from_outline(x, y, head))
    # Under a collar the board is cut wider, or its wood would show inside.
    far = np.min([np.hypot(x - hx, y - hy) - by for by, points in ((0, what['ring']), (0.07, more)) for hx, hy in points], 0)

    ease = lambda v: np.clip(v, 0, 1) ** 2 * (3 - 2 * np.clip(v, 0, 1))
    wide, deep = 0.31, 0.24
    ball = (wide * wide + deep * deep) / (2 * deep)
    z = -0.035 * ease((0.03 - way_) / 0.06)
    z = np.where(far < wide, np.minimum(z, ball - deep - np.sqrt(np.maximum(ball * ball - far**2, 0))), z)
    # The rims of the hollows and of the board are rubbed round.
    z -= 0.02 * ease(1 - np.abs(far - wide) / 0.05)
    z -= 0.2 - np.sqrt(np.maximum(0.04 - np.maximum(r_ - rim + 0.2, 0) ** 2, 0))

    n, m = x.shape
    row, turn = np.meshgrid(np.arange(n - 1), np.arange(m), indexing='ij')
    corner = lambda i, j: (i * m + j % m).ravel()
    faces = np.stack([corner(row, turn), corner(row + 1, turn), corner(row + 1, turn + 1), corner(row, turn + 1)], 1)
    thing = solid(np.stack([x, y, z], -1).reshape(-1, 3), faces, wood, grain='x')
    for material in (line, hollow):
        thing.data.materials.append(material)
    middle = lambda v: v.ravel()[faces].mean(1)
    kind = np.where(middle(far) < wide + 0.01, 2, np.where(middle(way_) < 0, 1, 0))
    thing.data.polygons.foreach_set('material_index', kind.astype('i'))
    return thing


def nest(material, hollow):
    """A hollow of someone's own: like those of the ring, with a coloured collar let into the board."""
    return place(holes(disc(0.49, 0.28, material, edge=0.02), [(0, 0)], 0.36, 0.24, lip=0.02, inside=hollow), 0, 0, -0.26)


# Each is told by its pattern too, not only by its colour.
PATTERNS = [
    [rect(0.2, 0.9)],
    [line([(0, 0), (0, 0.38)], 0.16).turn(a) for a in (0, 120, 240)],
    [ring(0.3, 0.13)],
    [rect(0.15, 0.9), rect(0.9, 0.15)],
    [rect(0.13, 0.9).move(x, 0) for x in (-0.17, 0.17)],
    [circle(0.17)],
]


def lit(colour):
    """The ribbon in a glass marble. It gives its own light: hardly any gets in to it from outside."""
    material = bpy.data.materials.new('ribbon')
    material.use_nodes = True
    g = Graph(material.node_tree)
    g.node('ShaderNodeOutputMaterial', {'Surface': g.node('ShaderNodeEmission', {'Color': linear(colour), 'Strength': 1.1}, out='Emission')})
    return material


def of_glass(seat, ball, ribbon):
    """Clear all through, with a ribbon inside that the glass makes larger."""
    return [sphere(BALL, glass(ball)), *[place(extrude(one.turn(20).scale(0.64), 0.05, lit(ribbon), edge=0.01), 0, 0, BALL + 0.05) for one in PATTERNS[seat]]]


def of_clay(seat, ball, core):
    """Rolled of two clays: the inner one shows where the pattern is cut."""
    skin = cut(sphere(BALL, clay(ball)), *[extrude(one.turn(20).scale(0.8), 2, edge=0) for one in PATTERNS[seat]])
    return [skin, place(sphere(BALL * 0.95, clay(core)), 0, 0, BALL * 0.05)]


for s in art.skins(
    maple=dict(
        name='Maple', show=['marble-0', 'marble-1', 'marble-2', 'marble-3'], from_=['cards/classic'],
        colors={'table': '#22333b', 'ink': '#f4ecdd', 'mark': '#ffe07a', 'on-mark': '#2b2412', 'last': '#5a2f1a', 'lit': '#ffffff', 'lit-edge': '#3a1d0c', 'good': '#a5dc9a', 'bad': '#f39a82'},
        wood=maple(), line=ink('#6d4526'), hollow=clay('#4a2a17'), marble=of_glass,
        marbles=[('#d4141f', '#ffffff'), ('#1b5bd0', '#ffffff'), ('#ffb52e', '#8a3410'), ('#27a65c', '#fffbd0'), ('#f4f8f8', '#c2387d'), ('#7d4cc4', '#ffe07a')],
        nest=enamel, nests=['#a92a2c', '#2a529f', '#dd9a28', '#2f7f4e', '#ece6da', '#61438f']),
    harbour=dict(
        name='Harbour', show=['marble-1', 'marble-0', 'marble-4', 'marble-2'], from_=['cards/four-colour'],
        colors={'table': '#bfd6d8', 'ink': '#17313d', 'mark': '#f0620f', 'on-mark': '#ffffff', 'last': '#17313d', 'lit': '#ff7a1f', 'lit-edge': '#17313d', 'good': '#1d7a45', 'bad': '#b3311f'},
        wood=painted('#f2eee3'), line=ink('#4d8791'), hollow=clay('#22505d'), marble=of_clay,
        marbles=[('#c9402f', '#fff4e4'), ('#234f86', '#fff4e4'), ('#e8aa33', '#6b2f12'), ('#3c8a57', '#fff3c4'), ('#f2ece0', '#b23a6c'), ('#5b4482', '#f5cf5e')],
        nest=glaze, nests=['#c9402f', '#234f86', '#e8aa33', '#3c8a57', '#d9a9bb', '#5b4482']),
):
    for seat in range(6):
        s.sprite(f'marble-{seat}', lambda seat=seat: s.marble(seat, *s.marbles[seat]), f'A marble of player {seat + 1}, seen from above. Its pattern tells it apart as well as its colour', px=128, samples=64)
        s.sprite(f'nest-{seat}', lambda seat=seat: nest(s.nest(s.nests[seat]), s.hollow), f'A hollow of player {seat + 1}: at home, in the yard, and round the start', px=112, shadow=0.3)
    for arms in (4, 6):
        wide = BOARDS[arms]['rim'] * 2
        s.picture(f'board-{arms}', lambda arms=arms: board(arms, s.wood, s.line, s.hollow), f'The round board for {"up to four" if arms == 4 else "five or six"}, {wide} hollows wide', size=(wide, wide), px=1000)


def scene():
    """In the middle of a game, seen over the shoulder of the red player."""
    wood, hollow = maple(), clay('#4a2a17')
    glasses = [('#d4141f', '#ffffff'), ('#1b5bd0', '#ffffff'), ('#ffb52e', '#8a3410'), ('#27a65c', '#fffbd0')]
    collars = ['#a92a2c', '#2a529f', '#dd9a28', '#2f7f4e']
    what = BOARDS[4]
    rim = what['rim']
    places = [[*what['home'][seat], *what['yard'][seat], what['ring'][seat * 18 + 2]] for seat in range(4)]
    things = [board(4, wood, ink('#6d4526'), hollow, [one for four in places for one in four], 0.014), lathe([(rim - 0.2, -0.75), (rim, -0.55, 0.15), (rim, -0.2), (rim - 0.25, -0.2), (rim - 0.25, -0.35)], wood, grain='x', sides=256)]
    balls = [join(*of_glass(seat, *glasses[seat])) for seat in range(4)]
    for seat in range(4):
        collar = nest(enamel(collars[seat]), hollow)
        things += [place(collar, x, y, collar.location.z) for x, y in places[seat]]
    stand = [(0, what['ring'][2]), (0, what['home'][0][3]), (0, what['yard'][0][3]), (0, what['yard'][0][1]), (1, what['ring'][68]), (1, what['ring'][27]), (1, what['yard'][1][0]), (1, what['yard'][1][1]), (1, what['yard'][1][3]),
             (2, what['ring'][8]), (2, what['ring'][64]), (2, what['home'][2][3]), (3, what['ring'][5]), (3, what['ring'][44]), (3, what['yard'][3][0]), (3, what['yard'][3][2]), (3, what['yard'][3][3])]
    things += [place(balls[seat], x, y, -SUNK, turn=71 * k) for k, (seat, (x, y)) in enumerate(stand)]
    cards = HERE.parent.parent / 'kit/art/cards/classic'
    for k, (name, x, y, turn) in enumerate((('hearts-7', 3.3, -11.0, -8), ('spades-ace', 5.7, -10.4, -21))):
        things.append(place(sheet(3.1, 4.34, card(), corner=0.18, h=0.02, face=picture(cards / f'{name}.webp')), x, y, -0.75 + 0.09 * k, turn))
    return things


art.cover(scene, look=(1.5, -5.6, 0), distance=23, height=38, turn=-8, fstop=9, focus=(-1, -7.5, 0.4), table=linen('#4d6670'))
art.icon(scene, look=(-2.3, -6.3, 0.2), distance=7.2, height=44, turn=-10, fstop=14, table=linen('#4d6670'))
