"""Draws the pictures of the Tower of Hanoi: blender/run games/hanoi/art.py [turned/* cover …] [--draft]

Everything is seen from the front and a little from above, TILT degrees down.
A peg's own part of the board is 4 cells wide, and each disc's picture is as
wide as that whatever its size: so view.tsx stacks them by moving them up one
cell. The middle of the top of a disc, where the peg comes out, is a quarter of
the way down its picture."""
from cupboard import *

art = Art(__file__)

TILT = 14
UP = math.cos(math.radians(TILT))
# So high that a disc on another stands one cell higher in the picture.
HIGH = 1 / UP
BORE, PEG = 0.205, 0.155
RADII = np.linspace(0.62, 1.88, 9)
PAIRS = np.linspace(0.76, 1.88, 4)
SEEN = dict(camera='stand', tilt=TILT, shadow=0)


def turned(r, wood, seed, band=None):
    """A wooden disc from the lathe: a soft edge, a fine groove round it, a well for the peg."""
    h = HIGH
    body = lathe([
        (r - 0.13, 0), (r, 0.1, 0.12), (r, 0.47), (r - 0.032, 0.5), (r, 0.53), (r, h - 0.13, 0.13), (r - 0.13, h, 0.06),
        (BORE + 0.05, h, 0.03), (BORE, h - 0.05, 0.03), (BORE, 0.2),
    ], wood, seed, grain='x', sides=160)
    if not band:
        return body
    return join(body, lathe([(r - 0.05, 0.41), (r + 0.012, 0.41, 0.01), (r + 0.012, 0.59, 0.01), (r - 0.05, 0.59)], band, seed, sides=160))


def fired(r, colour, seed, band=None):
    """A thrown ring, round all over, glazed down to a bare foot."""
    h = HIGH
    body = lathe([
        (r - 0.17, 0.1), (r - 0.05, 0.13, 0.04), (r, 0.4, 0.3), (r - 0.05, h - 0.1, 0.3), (r - 0.36, h, 0.2),
        (BORE + 0.16, h - 0.01, 0.12), (BORE + 0.01, h - 0.1, 0.08), (BORE, 0.3),
    ], colour, seed, sides=160)
    foot = lathe([(r - 0.24, 0), (r - 0.13, 0, 0.03), (r - 0.11, 0.17)], terracotta('#c98f68'), seed, sides=160)
    parts = [body, foot]
    if band:
        parts.append(lathe([(r - 0.1, 0.45), (r + 0.006, 0.45, 0.02), (r + 0.006, 0.61, 0.02), (r - 0.1, 0.61)], band, seed, sides=160))
    return join(*parts)


def rod(metal, high):
    return lathe([(PEG, 0), (PEG, high - 0.42, 0.02), (PEG * 0.72, high - 0.37, 0.02), (PEG * 0.72, high - 0.33, 0.02), (PEG * 1.02, high - 0.24, 0.1), (PEG * 0.9, high - 0.06, 0.1), (0.02, high)], metal, sides=64)


def stand(count, wood, metal, grain='x'):
    """The plank that the pegs stand in, its top at 0."""
    wide = count * 4 + 0.36
    top = place(rounded_box(wide, 4.7, 0.64, 0.1, wood, seed=f'stand{count}', grain=grain), 0, 0, -0.64)
    rings = [place(lathe([(PEG + 0.17, 0), (PEG + 0.17, 0.05, 0.03), (PEG + 0.02, 0.06), (PEG + 0.02, 0)], metal), (n - (count - 1) / 2) * 4, 0, 0) for n in range(count)]
    return [top, *rings]


def draw(s):
    for n, r in enumerate(RADII, 1):
        s.sprite(f'disc-{n}', lambda: s.shape(r, s.colours[n - 1], f'disc{n}'), f'Disc {n} of 9, where 1 is the smallest. {FIT}', size=(4, 2), px=(480, 240), foot=0.5, **SEEN)
    for side in ('light', 'dark'):
        for n, r in enumerate(PAIRS, 1):
            s.sprite(f'{side}-{n}', lambda: s.shape(r, s[side], f'{side}{n}', s.band if side == 'dark' else None), f'For two colours: the {side} disc {n} of 4{", with a band round it" if side == "dark" else ""}. {FIT}', size=(4, 2), px=(480, 240), foot=0.5, **SEEN)
    # Laid on its back, so that the window lights it along its left side: standing, it would only mirror the dark end of the room.
    s.sprite('peg', lambda: place(rod(s.metal, 11), 0, -5.5, 0, tilt=90), 'A peg. The page cuts it off at the foot to the height it needs', size=(1, 11.2), px=(96, 1075), shadow=0)
    for count in (3, 4):
        s.sprite(f'stand-{count}', lambda: stand(count, s.wood, s.metal, s.grain), f'What the {count} pegs stand in, 4 cells for each. The middle of its top is 0.65 of a cell down', size=(count * 4 + 0.5, 1.9), px=(1400 if count == 3 else 1600, round((1400 if count == 3 else 1600) * 1.9 / (count * 4 + 0.5))), foot=1.25, samples=40, **SEEN)


FIT = 'It stands in the middle of its picture, half a cell above the lower edge, one cell high'
HONEY = ['#f3d08a', '#ecb964', '#e19c47', '#d27e37', '#bf6030', '#a7492d', '#8c392d', '#733031', '#5d2c33']
SEA = ['#e2954a', '#d3dfc6', '#a9cdb9', '#79b3aa', '#4f959d', '#37778e', '#2d5a7c', '#2a4367', '#292f4f']

for s in art.skins(
    turned=dict(
        name='Turned Wood', show=['disc-2', 'disc-6'],
        colors={'table': '#24403a', 'ink': '#f6eedd', 'mark': '#ffd873', 'last': '#e9b44c', 'good': '#9bd48a', 'bad': '#ef8a7a', 'number': '#f1d9b0', 'glow': '#3d6157', 'light': '#efd3a0', 'dark': '#a8372c', **{f'disc-{n}': c for n, c in enumerate(HONEY, 1)}},
        shape=turned, colours=[stained(c) for c in HONEY], light=maple(), dark=stained('#8f2f28'), band=brass(), metal=brass(0), wood=walnut(), grain='x',
    ),
    glazed=dict(
        name='Glazed Rings', show=['disc-3', 'disc-7'],
        colors={'table': '#dccbb6', 'ink': '#2b2a33', 'mark': '#b8431f', 'last': '#f2a261', 'good': '#2f7d57', 'bad': '#b3301f', 'number': '#efe7da', 'glow': '#efe4d4', 'light': '#fbf6ea', 'dark': '#23407a', **{f'disc-{n}': c for n, c in enumerate(SEA, 1)}},
        shape=fired, colours=[glaze(c, 0.35) for c in SEA], light=glaze('#f4eee0', 0.3), dark=glaze('#23407a'), band=glaze('#e8ddc6'), metal=steel(0), wood=slate('#4a4f55'), grain='z',
    ),
):
    draw(s)


# ---------- the pictures of the game ----------


# A cell is 5 cm to the camera: the set would be as big as a bench.
SMALL = 0.36


def scene(pegs, high=6.6):
    """The wooden set with these discs on its pegs, the lowest first."""
    count = len(pegs)
    things = [place(one, one.location.x * SMALL, 0, one.location.z * SMALL, scale=SMALL) for one in stand(count, walnut(), brass(0))]
    for n, discs in enumerate(pegs):
        x = (n - (count - 1) / 2) * 4 * SMALL
        things.append(place(rod(brass(0), high), x, 0, 0, scale=SMALL))
        for k, one in enumerate(discs):
            things.append(place(turned(RADII[one - 1], stained(HONEY[one - 1]), f'cover{one}'), x, 0, k * HIGH * SMALL, turn=one * 47, scale=SMALL))
    # Out of the picture, before it: what the brass mirrors, which would else be as green as the cloth.
    things.append(place(rounded_box(14, 5, 0.02, 0.01, paper('#f3e3c4')), -2.4, -5.9, 0, turn=-24))
    return things


art.cover(lambda: scene([[5, 3, 1], [9, 8, 7, 6], [4, 2]]), look=(0, 0, 0.95), distance=11.2, height=19, turn=-24, lens=80, fstop=3.2, focus=(0, -0.5, 0.9), light=58, power=1.3, key=0.7, dark=0.25, table=felt('#33594f'))
art.icon(lambda: scene([[9, 7, 5, 3, 1]], high=6.2), look=(0, 0, 1.1), distance=5.9, height=17, turn=-20, lens=80, fstop=8, light=58, power=1.35, key=0.7, dark=0.2, table=felt('#33594f'))
