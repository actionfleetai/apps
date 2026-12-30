"""Draws the pictures of Peg Solitaire: blender/run games/peg-solitaire/art.py

One picture of the bare board does for every board: the page lays the holes on
it, each a small picture whose rim melts into the board. HALF, FIELD, GROOVE and
TRACK are the measures of planOf in view.tsx."""
import functools
import operator

from cupboard import *
from workshop.materials import _recipe
from workshop.skins import save
from workshop.studio import shoot

HALF, FIELD, GROOVE, TRACK = 4.6, 0.805, 0.9, 0.145
KINDS = 6
art = Art(__file__)


@_recipe
def swirl(g, p, colour, ribbon, thin='#fdf8ec'):
    """Glass with ribbons of another colour folded into it, as in a handmade marble."""
    fold = g.noise(p * (1.5, 1.5, 1.5), 1, 1.5, colour=True) - (0.5, 0.5, 0.5)
    x, y, z = g.split(p + fold * (0.55, 0.55, 0.55))
    band = g.math('SINE', (x * 0.7 + z) * 13.0 + y * 3.0) * 0.5 + 0.5
    cloud = g.noise(p, 3, 2)
    body = g.mix(shade(colour, -0.3), shade(colour, 0.12), g.smooth(cloud, 0.3, 0.7))
    body = g.mix(body, ribbon, g.smooth(band, 0.66, 0.84))
    body = g.mix(body, thin, g.smooth(band, 0.93, 0.98) * 0.9)
    return g.surface(body, 0.35, coat=1.0, coat_rough=0.02, shine=0.4), colour


MARBLES = [
    swirl('#2f62a8', '#a9c9e6'), swirl('#e9e2d0', '#c4472f', '#2f5f8f'), swirl('#d9952b', '#f6d58a'),
    swirl('#2f8a7c', '#bfe0cf'), swirl('#a83a2e', '#f0c2a0'), swirl('#dfe6e2', '#4b8a5a', '#c9a03a'),
]


@_recipe
def split_slate(g, p, colour):
    """Slate as it splits: long low steps one way, a fine grain, and hardly a cloud, so that the pegs are what is seen."""
    bend = g.noise(p, 0.5, 2, colour=True) * 0.5
    steps = g.noise((p + bend) * (0.7, 3.2, 1), 1.1, 6, 0.66)
    grain = g.noise(p, 70, 2)
    tone = g.mix(shade(colour, -0.13), shade(colour, 0.1), g.smooth(steps * 0.6 + grain * 0.4, 0.3, 0.7))
    return g.surface(tone, 0.6, normal=g.bump(steps * 1.4 + grain * 0.16, 0.014), shine=0.4), colour


@_recipe
def cloth(g, p, colour):
    """Felt that lies far below: only its nap, for clouds as big as a peg would hide the pegs."""
    nap = g.noise(p, 17, 3, 0.75)
    tone = g.mix(shade(colour, -0.12), shade(colour, 0.12), g.smooth(nap, 0.3, 0.7))
    return g.surface(tone, 0.95, normal=g.bump(nap, 0.008), sheen=0.3, sheen_rough=0.45, sheen_tint=shade(colour, 0.45), shine=0.1), colour


# Which piece of the glass shows a ribbon well, and not a spot like an eye.
FACES = [0, 1, 0, 23, 4, 6]


def marble(k, seed=None):
    return sphere(0.4, MARBLES[k % KINDS], seed=f'{k % KINDS}/{FACES[k % KINDS] if seed is None else seed}')


def brass_peg(k, seed=0):
    """A turned pin: its foot goes down the hole, a collar rests on the board, and a round head stands clear of it."""
    worn = [0.2, 0.55, 0.35, 0.7, 0.28, 0.48][k % KINDS]
    head = [(0.29 * math.sin(a), 0.46 - 0.27 * math.cos(a)) for a in np.linspace(math.radians(38), math.pi, 22)]
    points = [(0.12, 0), (0.37, 0, 0.02), (0.38, 0.05, 0.03), (0.35, 0.09, 0.03), (0.19, 0.12, 0.04), *head]
    return lathe(points, brass(worn), seed=f'{k}/{seed}')


def bowl(wood, half=HALF, holes_at=()):
    """Turned from one piece: a flat field, a groove for the marbles that are off, and a round lip."""
    r, w = GROOVE * half, TRACK * half * 0.54
    cup = [(r + w * math.cos(a), -0.8 * w * math.sin(a)) for a in np.linspace(math.pi, 0, 15)]
    edge = [(half - 0.32, -0.62), (half - 0.05, -0.4, 0.2), (half - 0.01, -0.1, 0.1), (r + w + 0.05, 0.06, 0.05)]
    whole = lathe([*edge, *[(x, z + 0.02) for x, z in reversed(cup)], (r - w - 0.06, 0, 0.03), (0, 0)], wood, seed='bowl', grain='y', sides=256)
    return holes(whole, holes_at, 0.41, 0.2, lip=0.03) if holes_at else whole


def slab_of(stone_, half=HALF, holes_at=()):
    """A square of slate with a round groove."""
    whole = tile(2 * half - 0.02, 2 * half - 0.02, 0.6, stone_, corner=0.42, edge=0.07, seed='slab', grain='z')
    whole = place(whole, 0, 0, -0.6)
    whole = engrave(whole, ring((GROOVE + TRACK * 0.48) * half, TRACK * half * 0.96), 0.12, split_slate('#333d46'))
    return holes(whole, holes_at, 0.17, 0.3, bowl=False, lip=0.05) if holes_at else whole


def round_cut(s, name, thing, about, r, also=()):
    """A piece of the board with a hole in it, cut out along a soft circle; `also` the dots let in at these places."""
    px = 192
    s.file(name, about, (px, px))
    s.cells[name] = (1, 1)
    if not s.wants(name):
        return
    picture = shoot(thing(), (1, 1), (px, px), shadow=0, samples=96, vary=f'{s.id}/hole')
    y, x = np.mgrid[0:px, 0:px]
    far = np.hypot(x - (px - 1) / 2, y - (px - 1) / 2) / px
    seen = np.clip((r - far) / 0.022 + 0.5, 0, 1)
    for a, b in also:
        off = np.hypot(x - (px - 1) / 2 - a * px, y - (px - 1) / 2 - b * px) / px
        seen = np.maximum(seen, np.clip((DOT - off) / 0.012, 0, 1))
    save(np.dstack([picture[..., :3], seen]), s.folder / f'{name}.webp', 90)


def patch(material, grain='y'):
    return plank(1.6, 1.6, material, 0.9, seed='bowl', grain=grain)


# Dots at its corners: a ring is what the page draws round every peg that can jump, and it would hide one in the wood.
CORNERS, DOT = [(x, y) for x in (-0.39, 0.39) for y in (-0.39, 0.39)], 0.07
dots = functools.reduce(operator.add, [circle(DOT).move(x, y) for x, y in CORNERS])
for s in art.skins(
    marbles=dict(name='Marbles', show=['peg-1', 'peg-3'], wood=walnut(), cloth=cloth('#23443a'), kind='marble', peg=marble, board=bowl,
                 well=lambda: holes(patch(walnut()), [(0, 0)], 0.41, 0.3, lip=0.03), mark=boxwood(), cut=0.465,
                 colors={'table': '#23443a', 'ink': '#f6efdf', 'can': '#f3dca6', 'mark': '#ffe08a', 'last': '#f1c27a', 'good': '#a6dc94', 'bad': '#f0907c'}),
    slate=dict(name='Brass and Slate', show=['peg-1', 'peg-4'], wood=split_slate('#55616b'), cloth=cloth('#d3c6ae'), kind='brass peg', peg=brass_peg, board=slab_of,
               well=lambda: holes(patch(split_slate('#55616b'), 'z'), [(0, 0)], 0.17, 0.5, bowl=False, lip=0.05), mark=ivory('#fbf3dd'), cut=0.25,
               colors={'table': '#d3c6ae', 'ink': '#2a2f33', 'can': '#9fd3d6', 'mark': '#8fe9e6', 'last': '#dfe7ea', 'good': '#2f6b3a', 'bad': '#a3301f'}),
):
    for k in range(KINDS):
        s.sprite(f'peg-{k + 1}', lambda: s.peg(k), f'A {s.kind}, one of {KINDS} that differ only for the eye')
    round_cut(s, 'hole', s.well, 'A hole, cut out of the board to lay on it anywhere', s.cut)
    round_cut(s, 'goal', lambda: inlay(s.well(), dots, s.mark, z=0), 'The hole where the last one has to stand: with four dots let in round it', s.cut, CORNERS)
    s.picture('board', lambda: s.board(s.wood), 'The board without its holes, edge to edge, with the groove for what is off', size=(2 * HALF, 2 * HALF), px=1000)
    s.picture('table', lambda: plank(12, 12, s.cloth, 0.2), 'Behind everything: a cloth', size=(9, 9), px=700)

PLACES = [(x, y) for y in range(3, -4, -1) for x in range(-3, 4) if abs(x) < 2 or abs(y) < 2]


def scene():
    """The middle of a game: a few holes free, some marbles in the groove."""
    free = {(0, 0), (1, 0), (0, -1), (-1, -2), (1, -1), (2, 0), (0, 1)}
    chosen = chance('marbles')
    things = [bowl(walnut(), holes_at=PLACES)]
    things += [place(marble(int(chosen.integers(KINDS)), n), x, y, -0.19, turn=n * 47) for n, (x, y) in enumerate(PLACES) if (x, y) not in free]
    r = GROOVE * HALF
    for n in range(7):
        a = math.radians(-128 + n * 11.5)
        things.append(place(marble(n * 5 + 2, f'off{n}'), r * math.cos(a), r * math.sin(a), -0.26, turn=n * 80))
    return things


art.cover(scene, look=(0.1, -0.5, 0), distance=14.5, height=36, turn=-18, lens=70, fstop=7, focus=(0, -1, 0.3), table=walnut(0.15))


def last_one():
    """What it is all about: one marble left."""
    return [bowl(walnut(), holes_at=PLACES), place(marble(0, 11), 0, 0, -0.19)]


art.icon(last_one, look=(0, 0.05, 0.1), distance=3.7, height=52, turn=-14, lens=80, fstop=12, light=20, power=1.15, dark=0.25)
