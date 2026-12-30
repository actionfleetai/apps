"""Draws the pictures of Dominoes: blender/run games/dominoes/art.py"""
from cupboard import *

art = Art(__file__)

# A half is one cell, so a tile is two. The page puts the pips on, so that a
# skin needs one blank tile and one pip, and not 55 tiles.
SEEN = (1.3, 2.3)
WIDE, LONG = 0.95, 1.95
STEP, PIP = 0.262, 0.108


def level(thing):
    """Its flat top shaded flat: after cutting, the light would show the seams between its facets."""
    for polygon in thing.data.polygons:
        if polygon.normal.z > 0.9999:
            polygon.use_smooth = False
    return thing


def bone(face, under, bar, pin, wide=False, seed=0):
    """A blank tile: two layers held by a pin, with a bar across its middle."""
    w, d = (LONG, WIDE) if wide else (WIDE, LONG)
    top = place(tile(w, d, 0.2, face, corner=0.13, edge=0.05, seed=seed, grain='x' if wide else 'y'), z=0.13)
    foot = tile(w, d, 0.14, under, corner=0.13, edge=0.03, seed=seed, grain='x' if wide else 'y')
    at_top = join(foot, top)
    cross = [(0, -0.36), (0, 0.36)] if wide else [(-0.36, 0), (0.36, 0)]
    whole = engrave(at_top, line(cross, 0.035), 0.018, bar)
    if pin:
        whole = join(whole, place(sphere(0.062, pin), z=top_of(at_top) - 0.085))
    return level(whole)


def back(face, under, mark):
    """The other side: a lozenge let into it."""
    whole = join(tile(WIDE, LONG, 0.14, face, corner=0.13, edge=0.03, grain='y'), place(tile(WIDE, LONG, 0.2, under, corner=0.13, edge=0.05, grain='y'), z=0.13))
    diamond = lambda k: outline([(0, 0.62 * k), (0.27 * k, 0), (0, -0.62 * k), (-0.27 * k, 0)])
    whole = inlay(whole, diamond(1), mark)
    whole = inlay(whole, diamond(0.78), under, z=top_of(whole) + 0.0005)
    return inlay(whole, diamond(0.4), mark, z=top_of(whole) + 0.0005)


def pip(material):
    """A drilled hollow, filled with colour: it fills its picture."""
    return holes(disc(0.49, 0.4, material, edge=0.02), [(0, 0)], r=0.44, deep=0.2, inside=material)


def draw(s):
    size = '. A margin of 0.15 of a half all round is for its shadow'
    s.sprite('tile', lambda: bone(s.face, s.under, s.bar, s.pin), 'A blank tile, upright; the page adds the pips' + size, SEEN, px=(208, 368))
    s.sprite('tile-wide', lambda: bone(s.face, s.under, s.bar, s.pin, wide=True), 'The same tile lying on its side, in the same light' + size, SEEN[::-1], px=(368, 208))
    s.sprite('back', lambda: back(s.face, s.under, s.mark), 'A tile face down' + size, SEEN, px=(104, 184))
    s.sprite('pip', lambda: pip(s.pip), 'One pip, edge to edge. A skin can also have pip-1 to pip-9, for pips of the halves with that number', px=(64, 64), shadow=0)
    for n, colour in enumerate(s.stuff.get('pips', ()), 1):
        s.sprite(f'pip-{n}', lambda: pip(enamel(colour)), f'A pip on the halves with {n}', px=(64, 64), shadow=0)
    s.picture('table', lambda: s.top(), 'The table under everything, cut to the shape of the screen', size=(s.span, s.span), px=1100)


for s in art.skins(
    ivory=dict(
        name='Ivory', show=['tile', 'back'],
        colors={'table': '#24483a', 'ink': '#f6efe0', 'mark': '#ffd06a', 'on-mark': '#33260c', 'last': '#f08a4b', 'good': '#a5dc9f', 'bad': '#f0998a'},
        face=ivory(), under=ebony(), bar=ink('#2a2019'), pin=brass(), mark=brass(), pip=ink('#231b17'), top=lambda: plank(41, 41, felt('#2c5846'), edge=0), span=34,
    ),
    ebony=dict(
        name='Ebony', show=['tile', 'back'],
        colors={'table': '#dcb98a', 'ink': '#2b1c10', 'mark': '#0f7c74', 'on-mark': '#ffffff', 'last': '#c25a12', 'good': '#1f5c2e', 'bad': '#a32c1c'},
        face=ebony(), under=cherry(), bar=brass(), pin=brass(), mark=maple(), pip=ivory(), top=lambda: plank(13, 13, maple(), strips=5, edge=0), span=12,
    ),
    sherbet=dict(
        name='Sherbet', show=['tile', 'pip-5'],
        colors={'table': '#bfe0d8', 'ink': '#24383c', 'mark': '#d3446a', 'on-mark': '#ffffff', 'last': '#ef8a3a', 'good': '#1d6b48', 'bad': '#b8322c'},
        face=glaze('#fff6e6'), under=glaze('#f08a6c'), bar=enamel('#f08a6c'), pin=None, mark=enamel('#fff6e6'), pip=enamel('#3b5560'), top=lambda: plank(13, 13, painted('#bfe0d8'), strips=5, edge=0), span=12,
        pips=['#d8402f', '#2c74b8', '#2d8c57', '#8b4fae', '#dd7a1c', '#24485f', '#c93d7f', '#7d5631', '#128079'],
    ),
):
    draw(s)


# ---------- the pictures of the game ----------


def whole(a, b, seed=0):
    """A tile with its pips drilled, `a` above."""
    blank = bone(ivory(), ebony(), ink('#2a2019'), brass(), seed=seed)
    # Three in a row run along the tile: a die has them so too.
    where = [(x * STEP, y * STEP + side * 0.5) for side, n in ((1, a), (-1, b)) for x, y in PIPS[n]]
    return level(holes(blank, where, PIP, 0.05, inside=ink('#231b17'))) if where else blank


def scene():
    run = [((6, 6), 0, 0, 0), ((6, 4), 1.55, 0, 90), ((4, 1), 3.6, 0.03, 90), ((1, 1), 5.15, 0, 0), ((5, 6), -1.55, -0.03, 90), ((5, 5), -3.12, 0, 0), ((2, 5), -4.66, 0.02, 90), ((2, 3), -5.7, -1.1, 0)]
    things = [place(whole(a, b, seed=f'{a}{b}'), x, y, 0, turn=turn + (n * 5) % 3 - 1) for n, ((a, b), x, y, turn) in enumerate(run)]
    # Two more, not yet played.
    things += [place(whole(3, 6, seed='loose'), 0.8, -2.5, 0, turn=62), place(whole(0, 4, seed='other'), -2.4, -2.6, 0, turn=-24)]
    return things


art.icon(lambda: [place(whole(5, 3, seed='icon'), 0, 0, 0, turn=-28)], look=(0, 0, 0.15), distance=4.6, height=56, turn=-8, lens=80, fstop=11, table=felt('#2c5846'))
art.cover(scene, look=(0.2, -0.75, 0.2), distance=11.5, height=33, turn=-22, lens=80, fstop=5, focus=(0, -0.3, 0.33), table=felt('#2c5846'))
