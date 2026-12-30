"""Draws the pictures of Futoshiki: blender/run games/futoshiki/art.py [slate/* cover …] [--draft]

A digit is a tile that lies in a well of the board: `given-3` belongs to the
puzzle, `own-3` is the player's. In Skyscrapers it is a tower of as many floors.
`board` is bare, so that one picture does for every size; the view lays the
wells and the signs on it."""
import numpy as np

from cupboard import *
from workshop import studio

art = Art(__file__, quality=82)
PX = 144
MOST = 7
WAYS = dict(right=0, up=90, left=180, down=270)
CHEVRON = line([(-0.07, 0.165), (0.07, 0), (-0.07, -0.165)], 0.1)
# How a tower is looked at: steep enough to read its roof, and to count its floors.
TILT = 58
FLOOR = 0.105


def tile_of(s, kind, digit, sign=None):
    made = tile(0.86, 0.86, 0.17, s[kind], 0.12, 0.045, seed=f'{kind}{digit}')
    return engrave(made, sign or letter(digit, 0.56, s.face), 0.022, s[f'{kind}_ink'])


def tower(s, kind, digit):
    floors = [place(tile(0.72, 0.64, FLOOR - 0.012, s[kind], 0.07, 0.018, seed=f'{kind}{digit}'), z=k * FLOOR) for k in range(digit - 1)]
    roof = engrave(tile(0.72, 0.64, FLOOR, s[kind], 0.07, 0.018, seed=f'{kind}{digit}'), letter(digit, 0.48, s.face), 0.02, s[f'{kind}_ink'])
    # A darker core shows as a line between two floors.
    core = tile(0.66, 0.58, digit * FLOOR - 0.045, s[f'{kind}_core'], 0.05, 0)
    return [core, *floors, place(roof, z=(digit - 1) * FLOOR)]


def well(s):
    """Only the hollow: the board round it is cut off, for the well lies on another part of the board."""
    picture = studio.shoot(engrave(plank(2, 2, s.wood, 0.3, 0, 0, seed=3), rect(0.92, 0.92, 0.14), 0.07, s.floor), (1, 1), (PX, PX), shadow=0)
    y, x = (np.mgrid[0:PX, 0:PX] + 0.5) / PX - 0.5
    corner = np.maximum(np.maximum(abs(x), abs(y)) - (0.468 - 0.15), 0)
    far = np.where(np.minimum(abs(x), abs(y)) > 0.318, np.hypot(abs(x) - 0.318, abs(y) - 0.318), corner) - 0.15
    alpha = np.clip(0.5 - far * PX, 0, 1)
    return np.concatenate([picture[..., :3], alpha[..., None]], 2)


def calm(picture, keep):
    """The same stuff with less to see in it, so that what lies on it is read."""
    middle = picture[..., :3].mean((0, 1))
    return middle + (picture[..., :3] - middle) * keep


SKINS = dict(
    porcelain=dict(
        name='Cherry and porcelain', show=['given-4', 'own-2'], face='serif', grain=0.8, wood=cherry(), floor=walnut(0.1), desk=felt('#c4cec8'), sign=glaze('#f6efdf'),
        given=glaze('#26477c'), given_ink=enamel('#fdf8ea'), given_core=ink('#14284a'), own=glaze('#f7f1e3'), own_ink=enamel('#24508f'), own_core=ink('#a8997c'),
        colors={'table': '#c4cec8', 'ink': '#2a2b30', 'mark': '#a5431c', 'last': '#b98a4a', 'good': '#2f7a55', 'bad': '#c8281a', 'board': '#4a2a1c', 'line': '#0000', 'digit': '#fdf8ea', 'own': '#24508f', 'note': '#f8e6cc', 'chosen': '#ffb52e', 'near': '#ffd08a24', 'same': '#0000', 'key': '#a9b1ae', 'key-ink': '#22252b', 'edge': '#fff3dc'},
    ),
    slate=dict(
        name='Slate and marble', show=['given-4', 'own-2'], face='sans', grain=0.45, wood=slate('#434d55'), floor=slate('#262d33'), desk=felt('#1f3a35'), sign=enamel('#f5c451'),
        given=marble_white('#a9adb2'), given_ink=enamel('#1b1f23'), given_core=ink('#6c7075'), own=glaze('#28604e'), own_ink=enamel('#fffbea'), own_core=ink('#173b2b'),
        colors={'table': '#1f3732', 'ink': '#f1f1e8', 'mark': '#e8c15a', 'last': '#d9b25a', 'good': '#7ccf9a', 'bad': '#ff6a55', 'board': '#252c32', 'line': '#0000', 'digit': '#1b1f23', 'own': '#fffbea', 'note': '#dbe4e6', 'chosen': '#f0b93f', 'near': '#f0c56026', 'same': '#0000', 'key': '#35504a', 'key-ink': '#f1f1e8', 'edge': '#f3d58c'},
    ),
)

for s in art.skins(**SKINS):
    if s.wants('table'):
        picture = studio.shoot(plank(27, 27, s.desk, 1, edge=0, corner=0), (26, 26), (900, 900), shadow=0, samples=24)
        save(calm(picture, 0.7), s.folder / 'table.webp', 50)
    s.file('table', 'What lies behind everything, from above. It is cut to the shape of the screen, so keep it even', (900, 900))
    if s.wants('board'):
        picture = studio.shoot(plank(8, 8, s.wood, 0.4, 0.07, 0.24, seed=4), (8, 8), (960, 960), shadow=0, samples=32)
        save(np.concatenate([calm(picture, s.grain), picture[..., 3:]], 2), s.folder / 'board.webp', 74)
    s.file('board', 'The bare board, for every size of puzzle: the view lays the wells and the signs on it', (960, 960))
    if s.wants('well'):
        save(well(s), s.folder / 'well.webp', art.quality)
    s.file('well', 'A well for one digit, and nothing round it', (PX, PX))
    for way, turn in WAYS.items():
        s.sprite(f'sign-{way}', extrude(CHEVRON.turn(turn), 0.05, s.sign, 0.02), f'The sign between two cells when the smaller digit is {dict(right="to the right", left="to the left", up="above", down="below")[way]}', size=(0.44, 0.44), px=220, shadow=0.8)
    for digit in range(1, MOST + 1):
        for kind, whose in (('given', 'as the puzzle gives it'), ('own', "of the player's; it is on the key of the pad too")):
            s.sprite(f'{kind}-{digit}', lambda: tile_of(s, kind, digit), f'The digit {digit} {whose}', px=PX, shadow=0.9)
            s.sprite(f'{kind}-tower-{digit}', lambda: tower(s, kind, digit), f'For Skyscrapers: a tower of {digit} floor{"s" * (digit > 1)}, {whose}', px=PX, camera='stand', tilt=TILT, foot=0.335, shadow=0.75)


# ---------- the start screen ----------

# Part of a puzzle: capitals are the player's, A a 1. Between them the signs, as they lie.
ROWS = ['3<E D 2>A', '    ^    ', '1 C<5 D B', '^       ^', '. 1 B<C 4', '  ^   v  ', 'D .<C . 5', '    v    ', '. 4>. E C']
PITCH = 1.34


def laid(s, rows):
    """A board with its tiles and signs, 1.34 cells from one to the next."""
    n = (len(rows) + 1) // 2
    wide = n * PITCH - 0.34
    def spot(col, row):
        return (col - (n - 1)) * PITCH / 2, ((n - 1) - row) * PITCH / 2

    cells = [(col, row) for row in range(0, 2 * n, 2) for col in range(0, 2 * n, 2)]
    board = plank(wide + 0.7, wide + 0.7, s.wood, 0.42, 0.07, 0.24, seed=4)
    # Each well by itself: one cutter with all of them would be of many parts.
    for col, row in cells:
        board = engrave(board, rect(0.92, 0.92, 0.14), 0.07, s.floor, *spot(col, row))
    things = [board]
    for row, line_ in enumerate(rows):
        for col, mark in enumerate(line_):
            x, y = spot(col, row)
            luck = chance('laid', row, col)
            if mark in '<>^v':
                # As it is written, "less than" points at the lesser.
                turn = {'<': 180, '>': 0, '^': 90, 'v': 270}[mark]
                things.append(place(extrude(CHEVRON.turn(turn), 0.05, s.sign, 0.02), x, y, 0))
            elif mark not in ' .':
                own = 'ABCDEFG'.find(mark) + 1
                things.append(place(tile_of(s, 'own' if own else 'given', own or int(mark)), x, y, -0.065, turn=luck.uniform(-1.8, 1.8)))
    return things


class Stuff(dict):
    __getattr__ = dict.__getitem__


CHERRY = Stuff(SKINS['porcelain'])


def scene():
    loose = [place(tile_of(CHERRY, 'own', digit), x, y, -0.42, turn=turn) for digit, x, y, turn in ((3, 4.55, -0.3, 17), (5, 4.4, -1.75, -12), (2, -0.9, -4.45, 9))]
    return [*laid(CHERRY, ROWS), *loose]


art.cover(scene, table=felt('#c4cec8'), look=(0.35, -0.3, 0), distance=20.5, height=50, turn=-17, light=48, fstop=5, samples=64)
art.icon(lambda: laid(CHERRY, ['1<C', '^  ', '4>B']), table=felt('#c4cec8'), look=(0, -0.03, 0), distance=7.1, height=74, turn=0, fstop=12)
