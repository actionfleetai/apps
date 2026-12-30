"""Draws the backgammon pictures: blender/run games/backgammon/art.py [club/* cover …] [--draft]

An old case of walnut and leather with checkers of bone and ebony, and a bright
one of felt and painted wood. Each board is drawn twice, as it lies on a wide
screen and turned for a phone, to the measures in layout.ts."""
from types import SimpleNamespace

from cupboard import *

art = Art(__file__)

WIDE = dict(tall=False, long=15, deep=12.5, rim=0.45, bar=0.9, tray=13.55, tray_wide=1.0, point=4.9)
TALL = dict(tall=True, long=14.4, deep=9.5, rim=0.3, bar=0.8, tray=13.25, tray_wide=0.85, point=3.95)


def case(s, tall, long, deep, rim, bar, tray, tray_wide, point):
    """The open case from above. Its walls stand up, and the points are let into the floor."""
    def spot(along, across):
        """From the corner of layout.ts to the middle of the picture, y up."""
        return (across - deep / 2, long / 2 - along) if tall else (along - long / 2, deep / 2 - across)

    def box(a0, a1, b0, b1, z0, z1, material, round, seed):
        x, y = spot((a0 + a1) / 2, (b0 + b1) / 2)
        w, d = (b1 - b0, a1 - a0) if tall else (a1 - a0, b1 - b0)
        return place(rounded_box(w, d, z1 - z0, round, material, seed=seed, grain='x' if w > d else 'y'), x, y, z0, vary=0)

    # Made larger and then set down smaller, so that the grain of the hide is finer than a checker.
    fine = 2.6
    floor = plank(*(fine * side for side in ((deep, long) if tall else (long, deep))), s.floor, h=0.2, edge=0, corner=0)
    for n in range(24):
        far = n < 12
        col = n % 12
        at = rim + col + (bar if col > 5 else 0) + 0.5
        foot, tip = (rim, rim + point) if far else (deep - rim, deep - rim - point)
        ends = [(at - 0.46, foot), (at + 0.46, foot), (at, tip)]
        which = s.one if (col + far) % 2 else s.two
        floor = inlay(floor, outline([(fine * x, fine * y) for x, y in (spot(*end) for end in ends)]), which, z=0, seed=n)
    floor = place(floor, 0, 0, 0, scale=1 / fine, vary=0)
    if s.stitch:
        stitches = []
        for a0, a1 in ((rim, rim + 6), (rim + 6 + bar, rim + 12 + bar)):
            for k in range(int((a1 - a0 - 0.3) / 0.2)):
                p, q = spot(a0 + 0.2 + k * 0.2, deep / 2), spot(a0 + 0.31 + k * 0.2, deep / 2)
                stitches.append(place(extrude(line([p, q], 0.035), 0.014, s.stitch, edge=0.005), 0, 0, 0, vary=0))
        floor = join(floor, *stitches)
    high = 0.42
    ends = tray + tray_wide
    walls = [
        box(0, rim, 0, deep, -0.1, high, s.wood, 0.07, 'left'), box(ends, long, 0, deep, -0.1, high, s.wood, 0.07, 'far end'),
        *(box(a, b, c, d, -0.1, high, s.wood, 0.05, f'{a}{c}') for a, b in ((rim, rim + 6), (rim + 6 + bar, ends)) for c, d in ((0, rim), (deep - rim, deep))),
        # The two halves meet in the middle of the bar, where the case folds.
        box(rim + 6, rim + 6 + bar / 2, 0, deep, -0.1, high, s.wood, 0.07, 'fold-a'), box(rim + 6 + bar / 2, rim + 6 + bar, 0, deep, -0.1, high, s.wood, 0.07, 'fold-b'),
        box(rim + 12 + bar, tray, 0, deep, -0.1, high * 0.8, s.wood, 0.04, 'wall'), box(tray, ends, deep / 2 - 0.09, deep / 2 + 0.09, -0.1, high * 0.7, s.wood, 0.04, 'middle'),
    ]
    hinges = []
    for across in (deep * 0.27, deep * 0.73):
        x, y = spot(rim + 6 + bar / 2, across)
        leaf = rounded_box(*((1.1, bar * 0.62) if tall else (bar * 0.62, 1.1)), 0.03, 0.014, s.metal)
        pin = place(rounded_box(*((1.1, 0.1) if tall else (0.1, 1.1)), 0.07, 0.034, s.metal), 0, 0, 0.01, vary=0)
        hinges.append(place(join(leaf, pin), x, y, high - 0.005, vary=0))
    return join(floor, *walls, *hinges)


def counter(material, seed=0):
    return disc(0.455, 0.17, material, edge=0.045, rim=0.1, dish=0.035, seed=seed)


def on_edge(material, thick, seed=0):
    """A checker standing in the tray, from above."""
    return place(counter(material, seed), 0, -thick / 2, 0.455, tilt=90, vary=0)


SKINS = dict(
    club=dict(
        name='Club', from_=['dice/ivory'], show=['light', 'dark'], colors={'table': '#1e2925', 'ink': '#f3e8d6', 'mark': '#ffd15c', 'last': '#8fd8cc', 'good': '#9ad08a', 'bad': '#f08a70', 'light': '#f1e4c8', 'dark': '#2a1d16', 'cube': '#efe2c6', 'cube-ink': '#4a1f16', 'number': '#ecdcc0'},
        light=ivory('#f3e8cf'), dark=ebony(), wood=walnut(), floor=leather('#bb8055'), one=leather('#ecd0a0'), two=leather('#56897a'), stitch=linen('#d9c69c'), metal=brass(),
        die=ivory('#efe2c6'), pips=ink('#2a1a14'), cube=ivory('#efe2c6'),
    ),
    felt=dict(
        name='Felt', from_=['dice/crimson'], show=['light', 'dark'], colors={'table': '#e9e2d3', 'ink': '#26313a', 'mark': '#ffb300', 'last': '#6b3fa0', 'good': '#2f8a57', 'bad': '#d63a2f', 'light': '#fff6e4', 'dark': '#17445c', 'cube': '#6b4a8f', 'cube-ink': '#ffffff', 'number': '#5a4326'},
        light=glaze('#fbf3e2'), dark=glaze('#1f5f7f'), wood=maple(), floor=felt('#9ccabb'), one=felt('#f0c25a'), two=felt('#ea8262'), stitch=None, metal=steel(),
        cube=plastic('#6b4a8f'),
    ),
)

for s in art.skins(**SKINS):
    # Felt is all grain, and needs less care in the file than a checker's edge. Leather goes blotchy with too little.
    art.quality = 72 if s.stitch is None else 88
    s.picture('board', lambda: case(s, **WIDE), 'The open board, 15 × 12.5 cells: points a cell wide, the bar, the trays at the right', size=(15, 12.5), px=1200)
    s.picture('board-tall', lambda: case(s, **TALL), 'The same board turned for a phone, 9.5 × 14.4 cells, the trays at the bottom', size=(9.5, 14.4), px=1100)
    art.quality = 86
    for side in ('light', 'dark'):
        s.sprite(side, lambda: counter(s[side]), f'A {side} checker, from above', px=160)
        s.sprite(f'{side}-edge', lambda: on_edge(s[side], 0.17), f'A {side} checker on its edge in the tray', size=(1, 0.4), px=160)
    s.sprite('cube', lambda: rounded_box(0.76, 0.76, 0.76, 0.12, s.cube), 'The doubling cube without its number, which the page writes on it', px=144)


def scene():
    """Half way through a game: light has a wall of five, dark waits on the bar's far side."""
    s = SimpleNamespace(**SKINS['club'])
    things = [case(s, **WIDE)]

    def at(col, far, count, side):
        x = -7.5 + 0.45 + col + (0.9 if col > 5 else 0) + 0.5
        for n in range(count):
            y = (6.25 - 0.45 - 0.5 - n * 0.94) * (1 if far else -1)
            things.append(place(counter(s.light if side == 'light' else s.dark, f'{col}{far}{n}'), x, y, 0, turn=37 * n + 11 * col))

    for one in ((4, False, 3, 'light'), (5, False, 2, 'light'), (6, False, 4, 'light'), (7, False, 2, 'light'), (8, False, 2, 'light'), (0, False, 2, 'dark'), (11, False, 2, 'dark'),
                (5, True, 4, 'dark'), (4, True, 2, 'dark'), (0, True, 4, 'dark'), (6, True, 3, 'dark'), (7, True, 1, 'dark'), (9, True, 1, 'light'), (11, True, 1, 'light')):
        at(*one)
    things.append(place(die(6, 2, s.die, s.pips, size=0.78), 3.1, -0.5, 0, turn=24))
    things.append(place(die(5, 1, s.die, s.pips, size=0.78), 4.5, 0.35, 0, turn=-31))
    double = engrave(rounded_box(0.86, 0.86, 0.86, 0.12, s.cube), letter('2', 0.62, 'serif').centre(), 0.03, ink('#4a1f16'))
    things.append(place(double, -0.6, -0.1, 0.42, turn=9))
    return things


art.cover(scene, look=(1.6, -1.1, 0), distance=19, height=38, turn=-22, fstop=9, focus=(2.4, -2.2, 0), table=slate('#2c3a35'))
art.icon(scene, look=(1.9, -2.3, 0), distance=11.5, height=48, turn=-20, fstop=11, table=slate('#2c3a35'))
