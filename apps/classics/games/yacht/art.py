"""Draws the pictures of Yacht: blender/run games/yacht/art.py [parlour/* cover …] [--draft]

Three tables: ivory dice in a cherry tray on green felt, navy dice on a sunny
deck, and jade dice at night. A die is seen from above and a little from the
front. Its front and sides are bare: cut pips there would only be miscounted."""
from cupboard import *

art = Art(__file__, quality=82)

WORDS = ['', 'one', 'two', 'three', 'four', 'five', 'six']
SIDE = 0.66
CELL = 0.8


def face(n, material, pips, seed):
    body = rounded_box(SIDE, SIDE, SIDE, 0.14, material, seed=seed)
    r = 0.108 if n == 1 else 0.078
    # The ball sits high, so that the hollow is shallow and its rim is round.
    drills = [place(sphere(r, seed=1), a * 0.185, b * 0.185, SIDE - r * 0.6) for a, b in PIPS[n]]
    return cut(body, join(*drills), inside=pips)


for s in art.skins(
    parlour=dict(
        name='Parlour', show=['die-5', 'die-6'],
        colors={'table': '#2e1f16', 'ink': '#f8f0e0', 'felt': '#1f4a3a', 'mark': '#f2c14e', 'on-mark': '#2a1a0f', 'last': '#eeb63c', 'good': '#9bd48a', 'bad': '#c9402c',
                'paper': '#f4ead2', 'paper-ink': '#33261b', 'pencil': '#2a5885', 'tray-ink': '#f8f0e0'},
        dice=ivory(), pips=ink('#231a14'), rim=cherry(), cloth=felt('#1f6249'), ground=lambda: plank(15, 15, stained('#40281a'), strips=8, seed='parlour'),
    ),
    harbour=dict(
        name='Harbour', show=['die-3', 'die-4'],
        colors={'table': '#e3e8e2', 'ink': '#1d3145', 'felt': '#c9b48c', 'mark': '#c2432a', 'on-mark': '#ffffff', 'last': '#f0a94a', 'good': '#2f8157', 'bad': '#c23a26',
                'paper': '#fdfcf6', 'paper-ink': '#1d3145', 'pencil': '#b23c22', 'tray-ink': '#33261b'},
        dice=glaze('#1f4e80'), pips=ink('#fbf6e8'), rim=painted('#e0674a'), cloth=felt('#e2cf9f'), ground=lambda: plank(15, 15, stained('#e3e8e2'), strips=8, seed='harbour'),
    ),
    midnight=dict(
        name='Midnight', show=['die-2', 'die-6'],
        colors={'table': '#1a1f2b', 'ink': '#eaf0ee', 'felt': '#11141c', 'mark': '#7fdcb0', 'on-mark': '#10241c', 'last': '#c99d3e', 'good': '#8fe0a8', 'bad': '#f08a78',
                'paper': '#262d3b', 'paper-ink': '#eef1ea', 'pencil': '#8fe0ba', 'tray-ink': '#eaf0ee'},
        dice=jade('#6fc79c'), pips=ink('#10201b'), rim=brass(), cloth=felt('#222a40'), ground=lambda: plank(15, 15, felt('#1d2333'), seed='midnight'),
    ),
):
    for n in range(1, 7):
        s.sprite(f'die-{n}', lambda: face(n, s.dice, s.pips, f'{s.id}{n}'), f'A die that shows {WORDS[n]}, seen from above. It fills most of the picture', size=(CELL, CELL), px=(240, 240), camera='stand', tilt=79, foot=0.35, samples=80)
    s.picture('tray', lambda: tray(5.2, 1.52, s.rim, 0.3, 0.15, s.cloth, corner=0.2, seed=s.id), 'The tray the dice are rolled in, seen from above, with its rim. It is stretched a little to fit', size=(5.5, 1.82), px=1000)
    s.picture('table', s.ground, 'The table under everything, edge to edge. Plain enough to read text on', size=(14, 14), px=1000, quality=58)


# ---------- the pictures of the game ----------


def cup():
    """A leather cup with brass at its rim and its foot, lying where it was put down."""
    hide = lathe([(0, 0), (0.78, 0, 0.05), (0.98, 2.2, 0.05), (0.88, 2.2, 0.05), (0.7, 0.14, 0.05), (0, 0.14)], leather('#8a4b2c'))
    bands = [cut(disc(r + 0.05, 0.13, brass(), edge=0.02), disc(r, 0.5, edge=0)) for r in (0.8, 0.965)]
    return join(hide, *(place(band, z=z) for band, z in zip(bands, (0.08, 1.98))))


def scene():
    """Five sixes, just out of the cup."""
    ivory_, dark = ivory(), ink('#231a14')
    lies = [(-0.75, -0.75, 24, 2), (0.35, -1.0, -14, 3), (1.45, -0.55, 38, 5), (0.02, 0.2, -32, 4), (1.12, 0.52, 9, 2)]
    dice = [place(die(6, front, ivory_, dark, size=0.8, round=0.17, pip=0.075, spread=0.185, seed=f'cover{k}'), x, y, 0, turn=turn) for k, (x, y, turn, front) in enumerate(lies)]
    return dice + [lay(cup(), -1.75, 1.9, turn=-118)]


art.cover(scene, look=(0.0, 0.35, 0.35), distance=12.2, height=33, turn=-14, lens=85, fstop=7, focus=(0.3, -0.8, 0.5), power=1.12, table=felt('#1f6249'))
art.icon(scene, look=(0.33, -0.2, 0.42), distance=8.4, height=42, turn=-14, lens=85, fstop=11, focus=(0.3, -0.6, 0.7), power=1.12, table=felt('#1f6249'))
