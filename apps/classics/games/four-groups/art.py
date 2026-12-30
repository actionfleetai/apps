"""Draws the pictures of Four Groups: blender/run games/four-groups/art.py [linen/* cover …] [--draft]

A word is written on a tag by the page, so that any language fits: keep the
middle of a tag plain. A tag is 1.12 × 1 cells in a picture of 1.28 × 1.16. A
`tied` one hangs on a cord: 1.12 × 0.56, with its loop above it, in a picture of
1.28 × 0.92. style.css has the same numbers."""
import numpy as np

from cupboard import *
from workshop import studio

art = Art(__file__)
W, H, LOW, EYE = 1.12, 1.0, 0.56, 0.115


def curve(*points, n=9):
    """A smooth way through the points."""
    p = np.array([points[0], *points, points[-1]], float)
    out = []
    for a, b, c, d in zip(p, p[1:], p[2:], p[3:]):
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3))
    return [*out, p[-1]]


def yarn(points, width, material):
    return extrude(line(points, width), width * 0.8, material, edge=width * 0.38)


def shape(w, h, slant):
    """A tag: two of its corners are cut off, and none is sharp."""
    corners = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2 - slant), (w / 2 - slant, h / 2), (-w / 2 + slant, h / 2), (-w / 2, h / 2 - slant)]
    dots = []
    for before, here, after in zip(corners[-1:] + corners, corners, corners[1:] + corners[:1]):
        a, p, b = (np.array(q, float) for q in (before, here, after))
        start, end = (p + (q - p) / np.linalg.norm(q - p) * 0.06 for q in (a, b))
        dots += [(1 - t) ** 2 * start + 2 * t * (1 - t) * p + t * t * end for t in np.linspace(0, 1, 7)]
    return outline(dots)


def pierced(body, top, eyelet):
    """A tag with its hole, which has a rim of its own."""
    body = cut(body, place(disc(0.04, 1, eyelet, 0), 0, top - EYE, -0.5))
    return join(body, place(extrude(ring(0.066, 0.027), 0.03, eyelet, edge=0.012), 0, top - EYE, top_of(body) - 0.006))


# ---------- what a tag is, in each skin ----------


def wooden(h, seed):
    return pierced(slab(shape(W, h, 0.15), 0.09, maple(), 0.018, seed=seed), h / 2, brass())


def stitched(w, h, thread):
    path = np.array(rect(w - 0.12, h - 0.12, 0.05, n=8).loops[0])
    path = np.concatenate([path, path[:1]])
    along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    count = round(along[-1] / 0.075)
    ends = [[(k + part) / count * along[-1] for part in (0, 0.6)] for k in range(count)]
    return [extrude(line([(np.interp(at, along, path[:, 0]), np.interp(at, along, path[:, 1])) for at in pair], 0.016), 0.012, thread, 0.0) for pair in ends]


def cloth(h, seed):
    # Its grain stands up, so that the weave is square to the table.
    base = tile(W, h, 0.07, linen('#2f4a78'), 0.09, 0.03, seed=seed, grain='z', spin=0)
    button = holes(disc(0.078, 0.045, boxwood(), 0.016, rim=0.015), [(-0.022, 0), (0.022, 0)], 0.011, 0.04, bowl=False, lip=0)
    return join(base, *(place(one, z=0.063) for one in stitched(W, h, paper('#f3ead6'))), place(button, 0, h / 2 - EYE - 0.012, 0.068))


def fired(h, seed):
    blue, lucky = enamel('#2b5796'), chance(seed)
    base = pierced(tile(W, h, 0.12, enamel('#f7f2e6'), 0.17, 0.045, seed=seed), h / 2, blue)
    edge = rect(W - 0.1, h - 0.1, 0.125) + rect(W - 0.134, h - 0.134, 0.11)
    specks = [place(disc(lucky.uniform(0.003, 0.009), 0.004, enamel('#8a6a48'), 0), lucky.uniform(-0.46, 0.46), lucky.uniform(0.09 - h / 2, h / 2 - 0.09), 0.1185) for _ in range(round(46 * h))]
    return join(inlay(base, edge, blue, z=0.12), *specks)


def hung(tag, h, string):
    """A tag with the loop that it hangs by, over a cord 0.17 above it."""
    top = h / 2 - EYE
    loop = curve((-0.012, top), (-0.05, top + 0.15), (-0.03, top + 0.28), (0.03, top + 0.28), (0.05, top + 0.15), (0.012, top))
    return join(tag, place(yarn(loop, 0.032, string), z=0.1))


# ---------- cords, bows and beads ----------


def cord(colour, turns=12):
    """A piece of cord that goes on where it ends: the page repeats it."""
    strand = pebble_shape(0.15, 0.062, 0.075, paper(colour), wobble=0)
    return [place(strand, (k - turns / 2 - 0.5) * 0.05, turn=48) for k in range(turns + 2)]


def bow(material):
    wool = lambda *points: yarn(curve(*points), 0.055, material)
    return join(
        wool((0, 0), (-0.13, 0.12), (-0.26, 0.07), (-0.21, -0.03), (0, 0)), wool((0, 0), (0.13, 0.12), (0.26, 0.07), (0.21, -0.03), (0, 0)),
        wool((0, 0), (-0.06, -0.09), (-0.15, -0.15)), wool((0, 0), (0.07, -0.08), (0.13, -0.17)), place(sphere(0.045, material), z=-0.005),
    )


KINDS = ['first', 'second', 'third', 'fourth']
SKINS = dict(
    workshop=dict(
        name='Workshop', show=['tag-1', 'bow'], tag=wooden, string=paper('#d8c5a0'), table=walnut(0.1), planks=4, grain='x', span=6, wide=1200, fine=74,
        cords=['#c8472b', '#2f9a9a', '#f0e4c8', '#dfa22f'], plain='#94887a', wool='#d5402b',
        colors={'table': '#3a261b', 'ink': '#f6ecdb', 'mark': '#f2b84b', 'mark-ink': '#2b1b10', 'last': '#8a6a4a', 'good': '#9ad0a0', 'bad': '#f39a80', 'tag-ink': '#2e1c10', 'button': '#33211a'},
    ),
    linen=dict(
        name='Linen', show=['tag-1', 'bow'], tag=cloth, string=paper('#c8a878'), table=painted('#dcded6', 0.1), planks=5, grain='x', span=6, wide=1200, fine=92,
        cords=['#b8323a', '#2f7a58', '#c98a1c', '#4a3a78'], plain='#a7a294', wool='#d9483b',
        colors={'table': '#dcded6', 'ink': '#1f2c42', 'mark': '#c23b2e', 'mark-ink': '#ffffff', 'last': '#a9b0b4', 'good': '#1f6a45', 'bad': '#a3281c', 'tag-ink': '#fbf4e4', 'button': '#f4f4ef'},
    ),
    pottery=dict(
        name='Pottery', show=['tag-1', 'bow'], tag=fired, string=leather('#8a5230'), table=linen('#2d5a57'), planks=1, grain='z', span=8.7, wide=900, fine=66,
        cords=['#f0785a', '#f3cf6a', '#8fd0c4', '#f1ece0'], plain='#7f9894', wool='#ef6a4a',
        colors={'table': '#28504d', 'ink': '#f4f1e6', 'mark': '#ff9a7a', 'mark-ink': '#33140a', 'last': '#5f8a85', 'good': '#a9dcae', 'bad': '#ffb09c', 'tag-ink': '#1d3a68', 'button': '#3d6a66'},
    ),
)

for s in art.skins(**SKINS):
    for n in range(4):
        s.sprite(f'tag-{n + 1}', lambda: s.tag(H, n), 'A tag for a word, which the page writes on it: keep the middle plain', size=(1.28, 1.16), px=200, samples=72)
    for n in range(2):
        s.sprite(f'tied-{n + 1}', lambda: hung(s.tag(LOW, n + 7), LOW, s.string), 'A tag of a group that is found, hanging on its cord', size=(1.28, 0.92), px=200, samples=72, middle=(0, 0.1))
    for kind, colour in zip([*KINDS, 'missed'], [*s.cords, s.plain]):
        s.sprite(f'cord-{kind}', lambda: cord(colour), 'The cord of a group that was not found' if kind == 'missed' else f'The cord of the {kind} group found. It repeats from left to right', size=(0.6, 0.12), px=240, samples=64, shadow=0)
    s.sprite('bow', lambda: bow(felt(s.wool)), 'On a tag that is picked', size=(0.66, 0.46), px=230)
    s.sprite('bead', lambda: disc(0.34, 0.3, enamel(s.wool), 0.14, dish=0.05), 'One for each mistake that is left', size=1, px=64)
    if art.wants(f'{s.id}/table'):
        save(studio.shoot(plank(s.span + 0.4, s.span + 0.4, s.table, 1, edge=0.03, corner=0, strips=s.planks, grain=s.grain, spin=0 if s.planks == 1 else None, seed=5), (s.span, s.span), (s.wide, s.wide), shadow=0, samples=32), s.folder / 'table.webp', s.fine)
    s.file('table', 'What lies behind everything, from above. It is cut to the shape of the screen, so keep it even', (s.wide, s.wide))


# ---------- the start screen ----------


def written(word, h, seed, size=0.21):
    """A wooden tag with its word burnt in."""
    text = letter(word, size, 'serif')
    left, _, right, _ = text.box
    text = text.scale(min(1, (W - 0.2) / (right - left)))
    return inlay(wooden(h, seed), text.move(0, -0.09), ink('#2e1c10'), z=0.09)


def tied_row(words, colour, y, seed):
    """A group on its cord."""
    row = []
    for n, word in enumerate(words):
        x, turn = (n - 1.5) * 1.24, [2, -3, 1.5, -2][(n + seed) % 4]
        row.append(place(hung(written(word, 0.72, seed + n), 0.72, paper('#d8c5a0')), x, y, turn=turn))
    strand = pebble_shape(0.15, 0.062, 0.075, paper(colour), wobble=0)
    rope = [place(strand, k * 0.05, y + 0.42 + 0.018 * math.sin(k / 6), 0.02, turn=48) for k in range(-110, 130)]
    return row + rope


def loose(word, x, y, turn, seed, picked=False):
    tag = [place(written(word, H, seed), x, y, turn=turn)]
    if not picked:
        return tag
    a = math.radians(turn)
    up = H / 2 - EYE
    return [*tag, place(bow(felt('#d5402b')), x - math.sin(a) * up, y + math.cos(a) * up, 0.12, turn=turn)]


def scene():
    return [
        *tied_row(['Moon', 'Star', 'Comet', 'Sun'], '#2f9a9a', 1.45, 1),
        *loose('Ash', -1.95, -0.1, 7, 11), *loose('Plum', -0.62, 0.02, -5, 12, True), *loose('Robin', 0.72, -0.12, 4, 13), *loose('Oak', 2.05, 0.05, -8, 14),
        *loose('Fig', -1.35, -1.35, -9, 15, True), *loose('Wren', 0.1, -1.4, 5, 16), *loose('Pear', 1.5, -1.3, -4, 17, True),
    ]


art.cover(scene, look=(0.05, 0.1, 0), distance=13.2, height=56, turn=-14, light=20, fstop=5.6, focus=(-0.6, 0.1, 0.1), samples=96)
art.icon(lambda: [*loose('Fig', 0.1, -0.06, -8, 15, True)], look=(0.06, 0.02, 0.05), distance=3.7, height=68, turn=-6, light=30, fstop=11)
