"""Draws the pictures of Letter Grid: blender/run games/letter-grid/art.py [beech/* cover …] [--draft]

Blank tiles, seen from above: the page writes the letters over them, so any
language fits. A tile is 0.9 of a cell in a picture of 1.1. Each skin has its
own outline, and the page needs to know nothing of it."""
from workshop import studio

from cupboard import *

art = Art(__file__)
SPRITE = dict(size=1.1, px=176, samples=72)
ABOUT = {
    'tile-1': 'A letter tile, blank: the page writes the letter in its middle',
    'tile-2': 'Another of them, so that not all look the same',
    'tile-3': 'Another of them',
    'tile-4': 'Another of them',
    'tile-back': 'A tile face down, before the time starts',
    'tile-picked': 'A tile in the word that is being made',
    'tile-gold': 'A gold letter, told by its star: a word through it counts double',
    'tile-gold-picked': 'The same, in the word that is being made',
}


def star_on(thing, material, x, y, r=0.12):
    """A small raised star near the rim, clear of the letter."""
    return join(thing, place(extrude(star(5, r), 0.04, material, 0.01), x, y, top_of(thing) - 0.01))


# ---------- beech: turned counters on wool ----------


# How high the letter lies.
FLOOR = 0.155


def turned(material, seed, **more):
    """A counter with a shallow dish, which the letter lies in."""
    return lathe([(0, 0), (0.4, 0, 0.02), (0.45, 0.06, 0.03), (0.45, 0.13, 0.05), (0.4, 0.19, 0.035), (0.35, FLOOR, 0.03), (0, FLOOR)], material, seed=seed, grain='x', **more)


def beech():
    plain = {f'tile-{k + 1}': turned([maple(), boxwood(), maple(), pine()][k], seed) for k, seed in enumerate((3, 8, 14, 5))}
    face = turned(walnut(), 6)
    return {
        **plain,
        'tile-back': inlay(face, ring(0.2, 0.02) + ring(0.27, 0.012), maple(), z=FLOOR),
        'tile-picked': turned(stained('#c4532b'), 4),
        'tile-gold': star_on(turned(stained('#dd9b2c'), 21), enamel('#5a2d12'), 0.27, 0.27),
        'tile-gold-picked': star_on(turned(stained('#c4532b'), 9), enamel('#f7c45c'), 0.27, 0.27),
    }


# ---------- enamel: little signs, screwed on ----------


def sign(face, rim='#1d4a3c'):
    base = tile(0.9, 0.9, 0.1, enamel(rim), 0.17, 0.045)
    plate = place(slab(rect(0.82, 0.82, 0.13), 0.05, enamel(face), 0.045), z=0.07)
    return join(base, plate, *(place(disc(0.034, 0.03, brass(), edge=0.012), x, 0, 0.115) for x in (-0.335, 0.335)))


def enamelled():
    cream, red, yellow = '#f8f2e2', '#cf4327', '#f0b32f'
    return {
        **{f'tile-{k}': sign(tone) for k, tone in zip((1, 2, 3, 4), (cream, '#f6efdc', '#faf5e8', '#f4eedd'))},
        'tile-back': inlay(sign('#2f7560'), circle(0.17) + ring(0.24, 0.018), enamel(cream)),
        'tile-picked': sign(red, '#7d2212'),
        'tile-gold': star_on(sign(yellow), enamel('#1d4a3c'), 0.27, 0.27),
        'tile-gold-picked': star_on(sign(red, '#7d2212'), enamel(yellow), 0.27, 0.27),
    }


# ---------- slate: split stone with the corners off ----------


def cut_stone(material, seed):
    w, c = 0.445, 0.15
    corners = [(-w + c, -w), (w - c, -w), (w, -w + c), (w, w - c), (w - c, w), (-w + c, w), (-w, w - c), (-w, -w + c)]
    return slab(outline(corners), 0.13, material, 0.022, seed=seed)


def slates():
    chalk = paper('#e9e4d4')
    greys = ('#3d4853', '#434c52', '#38444f', '#474f56')
    return {
        **{f'tile-{k + 1}': cut_stone(slate(tone), k + 2) for k, tone in enumerate(greys)},
        'tile-back': inlay(cut_stone(slate('#59646b'), 9), line([(-0.18, -0.18), (0.18, 0.18)], 0.03) + line([(-0.18, 0.18), (0.18, -0.18)], 0.03), chalk),
        'tile-picked': cut_stone(glaze('#1c7466'), 7),
        'tile-gold': star_on(cut_stone(slate('#3d4853'), 11), enamel('#f3bf4a'), 0.27, 0.27),
        'tile-gold-picked': star_on(cut_stone(glaze('#1c7466'), 12), enamel('#f3bf4a'), 0.27, 0.27),
    }


# ---------- drawing them ----------

for s in art.skins(
    beech=dict(
        name='Turned wood', show=['tile-1', 'tile-picked'], tiles=beech, table=felt('#27474a'), strips=1, quality=78,
        colors={'table': '#234044', 'ink': '#f5ecdc', 'mark': '#f2b65f', 'last': '#7fa6a0', 'good': '#9bd6a4', 'bad': '#f59a80', 'way': '#ffd28a', 'letter': '#3a2112', 'picked': '#fff4e2', 'golden': '#3a2112'},
    ),
    enamel=dict(
        name='Enamel', show=['tile-1', 'tile-picked'], tiles=enamelled, table=painted('#aec6cc'), strips=3, quality=82,
        colors={'table': '#a9c1c7', 'ink': '#17332c', 'mark': '#14523f', 'last': '#7d9ba0', 'good': '#155035', 'bad': '#8c2310', 'way': '#ffcf4d', 'letter': '#1d4a3c', 'picked': '#fff8ea', 'golden': '#17332c'},
    ),
    slate=dict(
        name='Slate', show=['tile-2', 'tile-picked'], tiles=slates, table=felt('#d9c8a6'), strips=1, quality=78,
        colors={'table': '#d3bf9b', 'ink': '#2a2118', 'mark': '#0d5c50', 'last': '#ab9468', 'good': '#1d5230', 'bad': '#8a2413', 'way': '#f3d27a', 'letter': '#f1ecdd', 'picked': '#fffaf0', 'golden': '#f6d27a'},
    ),
):
    tiles = s.tiles()
    for kind, thing in tiles.items():
        s.sprite(kind, thing, ABOUT[kind], **SPRITE)
    if art.wants(f'{s.id}/table'):
        save(studio.shoot(plank(10, 10, s.table, 1, edge=0, corner=0, strips=s.strips, seed=4), (9, 9), (1000, 1000), shadow=0, samples=64), s.folder / 'table.webp', s.quality)
    s.file('table', 'What lies behind everything, from above. It is cut to the shape of the screen, so keep it even', (1000, 1000))


# ---------- the start screen ----------

ROWS = ['TIWEL', 'AROBP', 'EDSTA', 'GLKIM']
WORD = [(2, 0), (2, 1), (1, 1), (1, 2), (2, 2)]


def lettered(thing, one, colour):
    return inlay(thing, letter(one, 0.44, 'sans'), ink(colour), z=FLOOR)


def scene():
    shake = chance('cover')
    woods = [maple(), boxwood(), pine()]
    out = []
    for row, line_ in enumerate(ROWS):
        for col, one in enumerate(line_):
            picked = (col, row) in WORD
            thing = turned(stained('#c4532b') if picked else woods[(col * 3 + row) % 3], col + row * 5)
            x, y = col - 2 + shake.uniform(-0.02, 0.02), 1.5 - row + shake.uniform(-0.02, 0.02)
            out.append(place(lettered(thing, one, '#fff4e2' if picked else '#3a2112'), x, y, 0.1 if picked else 0, turn=shake.uniform(-5, 5)))
    return out


art.cover(scene, table=felt('#27474a'), look=(0.08, 0.05, 0), distance=12.8, height=54, turn=-14, light=40, fstop=5, samples=96)


def badge():
    """Three joined of four: the whole game, and it fills the square."""
    red = stained('#c4532b')
    return [
        place(lettered(turned(red, 4), 'W', '#fff4e2'), -0.49, 0.49, 0.1, turn=-5),
        place(lettered(turned(red, 9), 'O', '#fff4e2'), 0.49, 0.49, 0.1, turn=4),
        place(lettered(turned(red, 12), 'N', '#fff4e2'), -0.49, -0.49, 0.1, turn=3),
        place(lettered(turned(maple(), 3), 'E', '#3a2112'), 0.49, -0.49, 0, turn=-4),
    ]


art.icon(badge, table=felt('#27474a'), look=(0, 0, 0.1), distance=4.9, height=72, light=40)
