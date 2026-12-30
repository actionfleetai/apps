"""Draws the pictures of Calcudoku: blender/run games/calcudoku/art.py [marquetry/* cover …] [--draft]

Cages have any shape, so the view cuts them, out of four sheets as wide as the
board: `cage-1` to `cage-4`. It lays them on `board`, whose rim is 3 in a hundred
of its width, and writes the results on them. The digits stand on top."""
from cupboard import *
from workshop import studio
from workshop.skins import save

art = Art(__file__, quality=80)
EDGE = 0.03
WIDE = 8 / (1 - 2 * EDGE)
SKY, SAGE, ROSE, CORN = '#b9cbe2', '#b5ccac', '#eeb9a6', '#f1d694'


def veneers():
    """Pale woods and two stained ones, as cabinet makers use them, their grain this way and that."""
    return (maple(), 'x'), (stained('#dba560'), 'y'), (stained('#aebdb2'), 'x'), (stained('#d4967a'), 'y')


def felts():
    return tuple((felt(colour), 'x') for colour in (CORN, SAGE, SKY, ROSE))


def lacquered(digit):
    return extrude(letter(digit, 0.5, 'serif').bolder(0.012), 0.07, lacquer('#1b1411'), 0.018, seed=digit)


def cut_out(digit):
    return extrude(letter(digit, 0.5, 'sans').bolder(0.02), 0.08, felt('#2c3566'), 0.03, seed=digit)


SKINS = dict(
    marquetry=dict(
        name='Marquetry', view=14, calm=0.9, show=['own-4', 'own-7'], digits=lacquered, sheets=veneers, desk=lambda: plank(15, 15, felt('#33443f'), 0.2, 0, 0, seed=2),
        board=lambda: plank(WIDE, WIDE, ebony(), 0.3, 0.08, 0.1, seed=3),
        colors={'table': '#33443f', 'ink': '#f6efe0', 'mark': '#f2c25c', 'last': '#d9a94f', 'good': '#7fc08c', 'bad': '#c8291a', 'board': '#fff6e4', 'line': '#3b261a55', 'digit': '#24170f', 'own': '#1b1411', 'note': '#3d281b',
                'chosen': '#0d6f79', 'near': '#fffbee3d', 'same': '#0d6f791f', 'key': '#e2bd86', 'key-ink': '#2a1a10', 'rim': '#fff3d64d', 'thread': '#0000', 'shade': '#0008'},
    ),
    patchwork=dict(
        name='Patchwork', view=8, calm=0.4, show=['own-4', 'own-7'], digits=cut_out, sheets=felts, desk=lambda: plank(15, 15, linen('#cbbfa8'), 0.2, 0, 0, seed=2, grain='z', spin=0),
        board=lambda: plank(WIDE, WIDE, linen('#7f89a3'), 0.08, 0.03, 0.12, seed=5, grain='z', spin=0),
        colors={'table': '#cbbfa8', 'ink': '#2b2a38', 'mark': '#7a3f12', 'last': '#a3672c', 'good': '#2f8a5f', 'bad': '#c4201f', 'board': '#fffaf0', 'line': '#2c356633', 'digit': '#232a50', 'own': '#2c3566', 'note': '#2c3566',
                'chosen': '#b03a63', 'near': '#ffffff3d', 'same': '#b03a631c', 'key': '#f6eedd', 'key-ink': '#2c3566', 'rim': '#0000', 'thread': '#fffaf0', 'shade': '#1c20408c'},
    ),
)

for s in art.skins(**SKINS):
    if s.wants('table'):
        cloth = studio.shoot(s.desk(), (s.view, s.view), (1000, 1000), shadow=0, samples=32)[..., :3]
        middle = cloth.mean((0, 1))
        save(middle + (cloth - middle) * s.calm, s.folder / 'table.webp', 55)
    s.file('table', 'What lies behind everything, from above. It is cut to the shape of the screen, so keep it even', (1000, 1000))
    s.picture('board', s.board, 'What the cages lie on: it is seen between them and round them. The cells begin 3 in a hundred of its width from its edge', (WIDE, WIDE), px=800, quality=55)
    for n, (stuff, grain) in enumerate(s.sheets(), 1):
        s.picture(f'cage-{n}', lambda: plank(9, 9, stuff, 0.2, 0, 0, seed=10 + n, grain=grain), 'A sheet as large as the cells of the whole board. A quarter of the cages are cut from it; dark type has to be read on it', px=800, quality=68)
    for digit in range(1, 9):
        s.sprite(f'own-{digit}', lambda: s.digits(digit), f'The digit {digit}, as the player lays it down. It is on the key of the pad too', px=160, shadow=0.9)


# ---------- the start screen ----------

# A puzzle some way on. By letter: the clue of a cage, and the sheet it is cut from.
CUT = ['ABBBC', 'ADBEC', 'AAFEG', 'HHFGG', 'IHFJJ']
CLUES = {'A': ('16+', 0), 'B': ('10+', 3), 'C': ('20×', 2), 'D': ('1', 2), 'E': ('2−', 0), 'F': ('60×', 2), 'G': ('8+', 1), 'H': ('12×', 1), 'I': ('1', 0), 'J': ('1−', 3)}
DIGITS = ['3...4', '41..5', '54.12', '23.5.', '12..3']


def around(cells, inset=0.035, round=0.09):
    """The outline of a cage, as shapes.ts draws it, with y up the board."""
    sides = {}
    for x, y in cells:
        for (dx, dy), start in {(0, -1): (x, y), (1, 0): (x + 1, y), (0, 1): (x + 1, y + 1), (-1, 0): (x, y + 1)}.items():
            if (x + dx, y + dy) not in cells:
                sides[start] = (-dy, dx)
    first = here = min(cells, key=lambda cell: cell[::-1])
    points, was = [], (0, -1)
    while True:
        way = sides[here]
        if way != was:
            x, y = here[0] - (was[1] + way[1]) * inset, here[1] + (was[0] + way[0]) * inset
            a, b = (x - was[0] * round, y - was[1] * round), (x + way[0] * round, y + way[1] * round)
            for t in (0, 0.2, 0.4, 0.6, 0.8, 1):
                points.append(tuple((1 - t) ** 2 * p + 2 * t * (1 - t) * q + t * t * r for p, q, r in zip(a, (x, y), b)))
        here, was = (here[0] + way[0], here[1] + way[1]), way
        if here == first:
            return outline([(x - 2.5, 2.5 - y) for x, y in reversed(points)])


def board():
    things = [plank(5.42, 5.42, ebony(), 0.45, 0.07, 0.1, seed=3)]
    sheets = veneers()
    for name, (clue, n) in CLUES.items():
        cells = [(x, y) for y, row in enumerate(CUT) for x, one in enumerate(row) if one == name]
        x, y = min(cells, key=lambda cell: cell[::-1])
        stuff, grain = sheets[n]
        sign = letter(clue, 0.18, 'sans')
        sign = sign.move(x - 2.5 + 0.11 + 0.066 * len(clue), 2.5 - y - 0.19)
        things.append(inlay(slab(around(cells), 0.07, stuff, 0.018, seed=f'cage {name}', grain=grain), sign, ink('#24170f')))
    for y, row in enumerate(DIGITS):
        for x, digit in enumerate(row):
            if digit != '.':
                things.append(place(lacquered(int(digit)), x - 2 + 0.07, 2 - y - 0.13, 0.071, turn=chance('digit', x, y).uniform(-3, 3), scale=0.94))
    return things


def scene():
    waiting = ((1, 3.3, -1.2, 24), (2, 3.75, -0.1, -14), (5, 3.25, 0.9, 9))
    return board() + [place(lacquered(digit), x, y, -0.45, turn=turn) for digit, x, y, turn in waiting]


art.cover(scene, table=felt('#33443f'), look=(0.45, -0.5, 0), distance=16.6, height=50, turn=-15, fstop=5, samples=96)
art.icon(board, table=felt('#33443f'), look=(-1.02, 0.98, 0), distance=6.3, height=74, turn=0, fstop=11)
