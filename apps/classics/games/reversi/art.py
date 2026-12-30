"""Draws the pictures of Reversi: blender/run games/reversi/art.py [lacquer/* cover …] [--draft]

Lacquer: discs with one side of red lacquer and one of ivory, on slate in a walnut frame.
Seaside: glazed discs, deep blue and apricot, on a pale painted board.
Each side has a mark of its own cut in, so that it is not told by colour alone:
a ring on the dark one, a star of petals on the light one."""
from cupboard import *

art = Art(__file__)

FRAME = 0.4
SIZES = (6, 8, 10)


def petals(n, inner, outer, wide):
    """A flower of n drops round the middle."""
    drop = outline([(inner, 0), (inner + (outer - inner) * 0.62, wide), (outer, 0.0), (inner + (outer - inner) * 0.62, -wide)])
    whole = drop
    for k in range(1, n):
        whole = whole + drop.turn(360 * k / n)
    return whole


def face(side, s, under=None):
    """A disc with that side up. Under it the other colour shows as a thin band."""
    r, h = 0.42, 0.15
    other = 'light' if side == 'dark' else 'dark'
    low = disc(r, h * 0.55, s[other], edge=0.045)
    top = disc(r, h * 0.55, s[side], edge=0.05)
    if side == 'dark':
        top = engrave(engrave(top, ring(0.27, 0.035), 0.02, s.dark_cut), circle(0.055), 0.02, s.dark_cut)
    else:
        top = engrave(top, petals(8, 0.09, 0.28, 0.045), 0.02, s.light_cut)
    return join(low, place(top, 0, 0, h * 0.45))


def ruled_over(bed, n, width, material):
    """Lines one way, then the other: as one figure, some of the places where they cross are holes."""
    lines = []
    for k in range(n + 1):
        along = line([(k - n / 2, -n / 2), (k - n / 2, n / 2)], width, round=False)
        lines += [extrude(along, 0.0024, material, edge=0, z=-0.0012), extrude(along.turn(90), 0.0024, material, edge=0, z=-0.0008)]
    return join(bed, *lines)


def board(s, n):
    if s.id == 'lacquer':
        # Slate is split along its layers, so its grain runs up through the board. It is
        # made small and drawn out, for wide, quiet clouds: small ones hide the discs.
        out = 5
        bed = place(plank((n + 0.02) / out, (n + 0.02) / out, s.bed, 0.1 / out, edge=0, corner=0, seed=3, grain='z'), scale=out)
        return join(ruled_over(bed, n, 0.028, s.line), frame(n, n, FRAME, s.rim, line=s.line, line_at=0.05, line_width=0.03, high=0.09, round=0.06, thick=0.12, seed=n))
    return ruled_over(chequered(n, n, s.bed, s.bed2, frame=s.rim, border=FRAME, gap=0, seed=n), n, 0.04, s.line)


def block(s):
    """What stands on a square that nobody can use."""
    cross = line([(-0.17, -0.17), (0.17, 0.17)], 0.07) + line([(-0.17, 0.17), (0.17, -0.17)], 0.07)
    return engrave(rounded_box(0.86, 0.86, 0.2, 0.06, s.block), cross, 0.03, s.dark_cut)


LOOKS = dict(
    lacquer=dict(
        name='Lacquer', show=['dark', 'light'],
        colors={'table': '#211a17', 'ink': '#f6ecdc', 'names': '#e3cda6', 'mark': '#ffcf70', 'last': '#e8b65a', 'good': '#9bd48f', 'bad': '#f08a78', 'on-dark': '#ffe2a8', 'on-light': '#8c2417', 'side-dark': '#8c2015', 'side-light': '#d6c8a8'},
        dark=lacquer('#a3271a'), light=ivory('#f3e8d0'), dark_cut=brass(0.2), light_cut=ink('#a88a5c'),
        bed=slate('#46525b'), line=brass(0.3), rim=walnut(), block=walnut(),
    ),
    seaside=dict(
        name='Seaside', show=['dark', 'light'],
        colors={'table': '#e9dfcf', 'ink': '#25303f', 'names': '#4c6674', 'mark': '#a8321f', 'last': '#ffc65c', 'good': '#2f6b3a', 'bad': '#a32c17', 'on-dark': '#ffe9c4', 'on-light': '#7a2f0c', 'side-dark': '#1c3264', 'side-light': '#d08e34'},
        dark=glaze('#24407c'), light=glaze('#f4b04e', 0.2), dark_cut=glaze('#dfeaf0'), light_cut=ink('#fff3da'),
        bed=painted('#c6dce0'), bed2=painted('#b4ced5'), line=ink('#f7f6ef'), rim=painted('#f4f0e6'), block=driftwood(),
    ),
)

for s in art.skins(**LOOKS):
    for side in ('dark', 'light'):
        s.sprite(side, lambda: face(side, s), f"The {side} side of a disc, seen from above: {'a ring' if side == 'dark' else 'petals'} cut in", samples=96)
    s.sprite('block', lambda: block(s), 'Covers a square where nobody can play')
    for n in SIZES:
        s.picture(f'board-{n}', lambda: board(s, n), f'The {n} × {n} board, with a frame {FRAME} of a square wide', size=(n + 2 * FRAME,) * 2, px=1100)


def scene():
    """The middle of a game, near enough to see the other colour under each disc."""
    s = Skin(art, 'lacquer', LOOKS['lacquer'])
    sides = {'x': face('dark', s), 'o': face('light', s)}
    rows = ['........', '..o.x...', '..xoxo..', '..oxoxx.', '.oxxoo..', '..oxxxo.', '...o..x.', '........']
    things = [board(s, 8)]
    for j, row in enumerate(rows):
        for i, c in enumerate(row):
            if c != '.':
                x, y = at(i, j, 8, 8)
                k = chance('put', i, j)
                things.append(place(sides[c], x + k.uniform(-0.03, 0.03), y + k.uniform(-0.03, 0.03), 0, turn=k.uniform(0, 360)))
    return things


art.cover(scene, look=(0.1, 0, 0), distance=12, height=34, turn=-26, fstop=8)
art.icon(scene, look=(0, 0.5, 0), distance=5, height=40, turn=-24, fstop=9)
