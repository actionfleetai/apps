"""Draws every picture of Okey: blender/run games/okey/art.py

The page writes the numbers and the signs on the tiles, so that they are crisp
at any size. The cover has them cut into the tiles, from the same outlines."""
from cupboard import *

art = Art(__file__)

# A tile fills its place but for a hair, and lies in a cell 1 wide and 1.4 high.
WIDE, HIGH, THICK = 0.93, 1.31, 0.26
# The rack is 9 places wide. view.tsx puts the tiles in by these measures.
RACK = (9.6, 3.44)
SIGNS = {
    'black': 'M16 3.2A9 9 0 1 0 20.8 15.2A7.5 7.5 0 1 1 16 3.2Z',
    'red': 'M12 3C14 5 15 7 15.2 9.2C16.6 8.3 18.2 6.6 19 4.8C21.2 9 21 20 12 21C3 20 2.8 9 5 4.8C5.8 6.6 7.4 8.3 8.8 9.2C9 7 10 5 12 3Z',
    'green': 'M20.5 3.5C21.5 13 17 20.5 8.5 19.2L5 22L3.2 20.2L5.6 16.8C2.5 8.5 11 3 20.5 3.5Z',
    'blue': 'M12 2L20 12L12 22L4 12Z',
}


def blank(material, seed=0):
    return tile(WIDE, HIGH, THICK, material, corner=0.11, edge=0.055, seed=seed)


def octagram(r, width):
    """Two squares, one turned by an eighth: the star of many a Turkish tile."""
    half = r / math.sqrt(2)
    square = [(-half, -half), (half, -half), (half, half), (-half, half)]
    turned = [(r * x, r * y) for x, y in ((0, -1), (1, 0), (0, 1), (-1, 0))]
    return line(square, width, closed=True), line(turned, width, closed=True)


def starred(body, paint_):
    """One square after the other: two lines let in at one height leave a black speck where they cross."""
    for square in octagram(0.37, 0.045):
        body = inlay(body, square, paint_)
    return body


def rack(wood):
    """Seen from above: two steps, the further one higher, each with a rail in front."""
    w, d = RACK
    step = d / 2
    parts = []
    for n, (y, high) in enumerate(((step / 2, 0.62), (-step / 2, 0.16))):
        floor = slab(rect(w - 0.04, step + 0.1, 0.1), high, wood, edge=0.05, seed=f'step {n}')
        rail = rounded_box(w - 0.04, 0.2, 0.17, 0.08, wood, seed=f'rail {n}')
        parts += [place(floor, 0, y), place(rail, 0, y - step / 2 + 0.11, high - 0.03)]
    parts.append(place(rounded_box(w - 0.04, 0.12, 0.2, 0.05, wood, seed='back'), 0, d / 2 - 0.08, 0.58))
    return parts


for s in art.skins(
    coffeehouse=dict(
        name='Coffeehouse', show=['false-joker', 'back'], from_=['tops/felt-wine'],
        colors={'table': '#6b2433', 'ink': '#f8efe2', 'mark': '#ffd27a', 'on-mark': '#33200a', 'last': '#e9b44c', 'good': '#b4e39a', 'bad': '#ffa694', 'black': '#25211f', 'red': '#b3201f', 'green': '#1d6b3c', 'blue': '#1f4f9c', 'whole': '#a4e285'},
        body=ivory('#f3ead4'), line=brass(0.2), star=ink('#9a6a2a'), wood=walnut(),
    ),
    terrace=dict(
        name='Terrace', show=['false-joker', 'back'],
        colors={'table': '#d8ccb4', 'ink': '#2a2621', 'mark': '#a8480f', 'on-mark': '#fff6ea', 'last': '#b9772a', 'good': '#23683a', 'bad': '#a3291b', 'black': '#f4efe6', 'red': '#ff9a86', 'green': '#8fdc9b', 'blue': '#8cc4ff', 'whole': '#1d7a40'},
        body=glaze('#26313d'), line=ink('#e6b450'), star=ink('#e6b450'), wood=maple(),
    ),
):
    s.sprite('tile', lambda: blank(s.body), 'A tile from above; the page writes its number and sign on it', size=(1, 1.4))
    s.sprite('joker', lambda: inlay(blank(s.body, 1), rect(WIDE - 0.13, HIGH - 0.13, 0.07) + rect(WIDE - 0.25, HIGH - 0.25, 0.03), s.line), 'A tile that is a joker in this hand: with a metal line round it', size=(1, 1.4))
    s.sprite('false-joker', lambda: starred(blank(s.body, 2), s.star), 'A false joker: a star with room for a number', size=(1, 1.4))
    s.sprite('back', lambda: engrave(blank(s.body, 3), sum(octagram(0.27, 0.05), line([(0, 0), (0.001, 0)], 0.12)), 0.03), 'A tile from behind', size=(1, 1.4))
    s.picture('rack', lambda: rack(s.wood), 'The rack from above: two rows of 9 places, each 1 × 1.4', size=RACK)
    if s.id == 'terrace':
        s.picture('table', lambda: plank(8.4, 8.4, paper('#d8ccb4'), edge=0, corner=0), 'Behind everything: sand-coloured cotton, edge to edge', size=(8, 8), quality=60)


# ---------- the cover ----------

INKS = {'black': '#25211f', 'red': '#b3201f', 'green': '#1d6b3c', 'blue': '#1f4f9c'}


def marked(number, colour):
    """A tile with its number and its sign cut in and painted."""
    body, paint_ = blank(ivory('#f3ead4'), f'{number} {colour}'), ink(INKS[colour])
    body = engrave(body, letter(number, 0.5, 'sans').bolder(0.012).move(0, 0.2), 0.02, paint_)
    return engrave(body, svg(SIGNS[colour], 0.3).move(0, -0.36), 0.02, paint_)


def scene():
    """A rack from the player's side: tiles leaning on two steps, and three on the cloth."""
    wood, lean = walnut(), 68
    rows = [
        (0.75, 1.0, [(5, 'red'), (6, 'red'), (7, 'red'), (8, 'red'), None, (11, 'black'), (11, 'green'), (11, 'blue')]),
        (-0.15, 0.2, [(12, 'blue'), (13, 'blue'), (1, 'blue'), None, (4, 'green'), (4, 'black'), None, (9, 'red')]),
    ]
    things = [
        place(rounded_box(9.6, 1.0, 1.0, 0.06, wood, seed='far'), 0, 1.1),
        place(rounded_box(9.6, 1.0, 0.2, 0.06, wood, seed='near'), 0, 0.2),
        place(rounded_box(9.6, 0.16, 1.75, 0.06, wood, seed='wall'), 0, 1.65),
        place(rounded_box(9.6, 0.12, 0.14, 0.05, wood, seed='lip'), 0, 0.64, 0.97),
        place(rounded_box(9.6, 0.12, 0.14, 0.05, wood, seed='sill'), 0, -0.27, 0.17),
    ]
    for y, z, row in rows:
        for n, one in enumerate(row):
            if one:
                things.append(lay(marked(*one), (n - 3.5) * 0.98, y + 0.32, z, tilt=-lean))
    things += [place(marked(7, 'blue'), -1.7, -1.9, turn=9), place(marked(10, 'green'), 2.3, -2.2, turn=-16)]
    things.append(place(inlay(marked(8, 'blue'), rect(WIDE - 0.13, HIGH - 0.13, 0.07) + rect(WIDE - 0.21, HIGH - 0.21, 0.04), brass(0.2)), 0.1, -1.95, turn=-6))
    return things


CLOTH = felt('#6e2833')
art.cover(scene, table=CLOTH, look=(-0.1, -0.05, 0.6), distance=18.6, height=33, turn=-10, light=48, fstop=9, focus=(0, 0.2, 0.8))
art.icon(scene, table=CLOTH, look=(0.1, -1.95, 0.15), distance=4.4, height=58, turn=-10, light=30, fstop=11)
