"""Draws the pictures of Liar's Dice: blender/run games/liars-dice/art.py [saddle/* cover …] [--draft]

A cup for each player, in two looks: stitched leather, and glazed earthenware.
They stand upside down, as they do over the dice."""
from cupboard import *

art = Art(__file__)


def around(thing, count, r, z, lean=0.0):
    """Copies of a small thing round a cup, facing out."""
    return [place(thing, r * math.cos(a), r * math.sin(a), z, turn=math.degrees(a) + 90, tilt=lean) for a in (2 * math.pi * k / count for k in range(count))]


FINE = 2.4


def turned(points, material, seed):
    """A lathe made large and then shrunk, for a finer grain of the hide."""
    big = lathe([tuple(FINE * one for one in point) for point in points], material, seed)
    return place(big, scale=1 / FINE)


def leather_cup(colour, seed=0):
    """Thick hide with a rolled band at the mouth and at the closed end, sewn on with waxed thread."""
    hide, band = leather(colour), leather(shade(colour, -0.28))
    wall = turned([
        (0, 0.98), (0.3, 0.98, 0.05), (0.4, 0.02), (0.42, 0.0, 0.015), (0.462, 0.0, 0.03), (0.462, 0.14, 0.02), (0.44, 0.15),
        (0.374, 0.9), (0.39, 0.91, 0.01), (0.383, 1.03, 0.035), (0.345, 1.04, 0.02), (0.33, 1.005, 0.02), (0, 1.0),
    ], hide, seed)
    # One piece with the lining, so that the mouth stays open: a lathe closes whatever does not end inside.
    foot = turned([(0, 0.95), (0.28, 0.95, 0.04), (0.385, 0.03), (0.4, -0.003, 0.01), (0.473, -0.003, 0.02), (0.462, 0.142, 0.02), (0.42, 0.142), (0.31, 0.965), (0, 0.97)], band, seed)
    head = turned([(0.37, 0.915), (0.397, 0.915, 0.015), (0.391, 1.032, 0.03), (0.34, 1.047, 0.02), (0.335, 1.0)], band, seed + 1)
    thread = rounded_box(0.052, 0.014, 0.014, 0.006, linen('#ead9b4'))
    return [wall, foot, head, *around(thread, 34, 0.472, 0.108), *around(thread, 28, 0.399, 0.94)]


def glazed_cup(colour, seed=0):
    """A thrown beaker: glazed, with the bare clay left at the lip, and the rings of the potter's fingers."""
    glazing, clay_ = glaze(colour, 0.25), terracotta('#c98e66')
    # Three soft rings, and a belly.
    side = [(0.405 + 0.05 * math.sin(math.pi * min(1, (z + 0.1) / 0.95)) + 0.006 * math.sin(z * 34), z) for z in np.linspace(0.1, 0.82, 40)]
    body = lathe([(0, 0.9), (0.33, 0.9, 0.06), (0.385, 0.05), (0.41, 0.05), *side, (0.4, 0.95, 0.09), (0.3, 0.965, 0.03), (0.285, 0.945, 0.01), (0, 0.94)], glazing, seed)
    lip = lathe([(0.37, 0.0), (0.42, 0.0, 0.02), (0.437, 0.1), (0.4, 0.11)], clay_, seed)
    foot = lathe([(0.225, 0.93), (0.292, 0.93), (0.285, 1.0, 0.02), (0.235, 1.0, 0.02), (0.225, 0.95)], clay_, seed + 1)
    return [body, lip, foot]


COLOURS = ['a light tan', 'red', 'blue', 'green', 'yellow', 'grey']
for s in art.skins(
    saddle=dict(
        name='Saddle Leather', show=['cup-1', 'die-5'],
        colors={'table': '#2c1f18', 'ink': '#f7ecd9', 'felt': '#140c08', 'mark': '#f3c766', 'on-mark': '#2a1a0c', 'last': '#e0a04c', 'good': '#a9d98c', 'bad': '#f08d74', 'on-bad': '#2c0f0a'},
        cup=leather_cup, hues=['#b9763f', '#93302b', '#3b6285', '#54764a', '#d0a03f', '#a39a8e'],
        ground=lambda: plank(15, 15, stained('#372316'), strips=8, seed=11), bone=ivory('#f3ead3'), pips=ink('#2a1d17'),
    ),
    orchard=dict(
        name='Orchard', show=['cup-2', 'die-6'],
        colors={'table': '#e6dcc6', 'ink': '#2d2a26', 'felt': '#c3b595', 'mark': '#1d6670', 'on-mark': '#ffffff', 'last': '#9a5c10', 'good': '#2c6b2f', 'bad': '#a8301f', 'on-bad': '#ffffff'},
        cup=glazed_cup, hues=['#f0a35a', '#cf4636', '#5b86b5', '#7ba05b', '#eccb58', '#7d6a8f'],
        ground=lambda: plank(15, 15, stained('#e2d8c2'), strips=8, seed=3), bone=glaze('#1f6a73'), pips=glaze('#fbf3df'),
    ),
):
    for n, hue in enumerate(s.hues):
        s.sprite(f'cup-{n + 1}', lambda: s.cup(hue, seed=n * 5), f'The cup of player {n + 1}, upside down: {COLOURS[n]}', size=(1.2, 1.5), px=150, camera='stand', foot=0.36)
    for face in range(1, 7):
        s.sprite(f'die-{face}', lambda: die(face, 2 if face in (1, 6) else 1, s.bone, s.pips, size=0.86, round=0.16, pip=0.088, spread=0.19, seed=face), f'A die that shows {face}', px=112)
    s.picture('table', s.ground, 'The table top, behind everything. It fills the screen, whatever its shape', size=(14, 14), px=1000, quality=90)


def standing(colour, x, y, turn=25, seed=0):
    return place(join(*leather_cup(colour, seed)), x, y, turn=turn)


def dice(*spots):
    """Bone dice, half as wide as they are in the game: (top, front, x, y, turn)."""
    bone, pips = ivory('#f6edd8'), ink('#2a1d17')
    return [place(die(top, front, bone, pips, seed=k), x, y, scale=0.5, turn=turn) for k, (top, front, x, y, turn) in enumerate(spots)]


def scene():
    """A cup has just been lifted off five dice. Three are fours, and one is a wild one."""
    return [
        *dice((4, 1, -0.62, 0.0, 20), (1, 4, 0.0, -0.12, -24), (4, 5, -0.18, 0.5, 48), (4, 6, 0.38, 0.4, 12), (6, 2, -0.42, -0.62, 62)),
        lay(join(*leather_cup('#a8332d', 5)), 1.14, 0.42, turn=-62),
        standing('#4a7ba3', -1.02, 1.32, seed=10), standing('#c98548', 0.18, 1.9, turn=60),
    ]


def close():
    """One cup, and two dice before it."""
    return [standing('#a8332d', 0.1, 0.45, seed=5), *dice((4, 1, -0.32, -0.42, 22), (1, 4, 0.3, -0.36, -20))]


art.cover(scene, look=(0.28, 0.55, 0.34), distance=8.1, height=29, turn=-10, fstop=9, focus=(-0.1, 0.1, 0.2), power=1.25, key=0.65, dark=0.25)
art.icon(close, look=(0.02, 0.1, 0.42), distance=4.5, height=30, turn=-8, fstop=14, power=1.3, key=0.65, dark=0.2)
