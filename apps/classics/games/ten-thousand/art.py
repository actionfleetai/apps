"""Draws the pictures of Ten Thousand: blender/run games/ten-thousand/art.py"""
from cupboard import *

art = Art(__file__)
SIZE = 0.8

for s in art.skins(
    tavern=dict(name='Tavern', show=['die-1', 'die-6'], colors={'table': '#2a1c14', 'ink': '#f6ecd9', 'felt': '#4a1a1e', 'mark': '#f0b849', 'last': '#e9b44c', 'good': '#a5d48c', 'bad': '#ff9c84'},
                body=ivory('#ecdfc2'), pips=ink('#3a1518'), cloth=felt('#5c2327'), wood=stained('#432c1e', 0.2)),
    harbour=dict(name='Harbour', show=['die-2', 'die-5'], colors={'table': '#e9e2d3', 'ink': '#1d3040', 'felt': '#cdb890', 'mark': '#a83a22', 'on-mark': '#fff6ea', 'last': '#b3722c', 'good': '#2c6a3a', 'bad': '#a02a18'},
                 body=glaze('#1f5f7d', 0.15), pips=enamel('#f6eedc'), cloth=felt('#cfba90'), wood=stained('#ece4d4', 0.15)),
    forge=dict(name='Forge', show=['die-3', 'die-6'], colors={'table': '#23282d', 'ink': '#eef0ee', 'felt': '#2c3f4a', 'mark': '#ff9d5c', 'on-mark': '#2a1408', 'last': '#e9b44c', 'good': '#9ad6a4', 'bad': '#ff9a8c'},
               body=brass(0.25), pips=lacquer('#1a1614'), cloth=felt('#33505e'), wood=stained('#30373d', 0.15)),
):
    for n in range(1, 7):
        s.sprite(f'die-{n}', lambda n=n: die(n, 2 if n in (1, 6) else 1, s.body, s.pips, size=SIZE, round=0.15, pip=0.078, spread=0.175, seed=n), f'A die that shows {n}, from above', size=1, px=224)
    s.picture('tray', lambda: tile(20, 16, 0.1, s.cloth, corner=0), 'What the dice are rolled on: no edges, it is cut to fit', size=(16, 12.5), px=960, quality=70, samples=32)
    s.picture('table', lambda: plank(17, 13, s.wood, strips=6), 'The table top under everything, cut to fit any screen', size=(16, 12), px=1200, quality=60)


def scene():
    bone, wine = ivory('#ecdfc2'), ink('#3a1518')
    # Three ones are 1,000: the throw everyone hopes for.
    lying = [(1, 2, -1.25, -0.25, 16), (1, 3, -0.15, -0.55, -20), (1, 5, 0.85, -0.05, 36), (4, 2, -0.55, 1.15, -34), (6, 3, 0.75, 1.5, 12), (2, 1, 2.2, 0.95, -15)]
    return [tile(30, 30, 0.1, leather('#6a262b'), corner=0), *(
        place(die(top, front, bone, wine, size=SIZE, round=0.15, pip=0.078, spread=0.175, seed=k), x, y, 0, turn) for k, (top, front, x, y, turn) in enumerate(lying))]


art.cover(scene, look=(0.2, 0.25, 0.3), distance=9.6, height=36, turn=-14, fstop=9, focus=(-0.15, -0.6, 0.6), power=1.25)
art.icon(scene, look=(-0.15, -0.3, 0.35), distance=4.4, height=46, turn=-14, fstop=12, power=1.25)
