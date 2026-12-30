"""Draws the pictures of Ghost: blender/run games/ghost/art.py [velvet/* cover …] [--draft]

A blank tile (the page writes the letter over it), the place for the next one,
a ghost with two faces, and what they lie on. All seen from above."""
from cupboard import *
from workshop import studio

art = Art(__file__)


# ---------- the ghost ----------


def cloth(wide=0.0):
    """Its outline: a round head, sides that fall outwards, a hem in waves with its tail to the right."""
    r = 0.36 + wide
    head = [(r * math.cos(t), 0.2 + r * math.sin(t)) for t in np.linspace(math.pi, 0, 40)]
    low = -0.52 - wide
    right = [(r + 0.1 * t ** 2.2, 0.2 + (low - 0.2) * t) for t in np.linspace(0.05, 1, 24)]
    left = [(-x + 0.05 * (0.2 - y), y) for x, y in reversed(right)]
    a, b = right[-1][0], left[0][0]
    hem = [(a + (b - a) * t, low - 0.085 * math.sin(5 * math.pi * t) * (1.2 - 0.4 * t)) for t in np.linspace(0, 1, 64)[1:-1]]
    return outline(soften(np.array(head + right + hem + left)))


def soften(points, n=240, by=5):
    """The same outline without sharp corners: a rounded edge would crease there."""
    ring = np.concatenate([points, points[:1]])
    along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(ring, axis=0), axis=1))])
    even = np.linspace(0, along[-1], n, endpoint=False)
    points = np.stack([np.interp(even, along, ring[:, k]) for k in (0, 1)], 1)
    for _ in range(by):
        points = (np.roll(points, 1, 0) + 2 * points + np.roll(points, -1, 0)) / 4
    return points


def oval(w, h):
    return circle(0.5).scale(w, h)


def arm(side, up):
    """A sleeve that stands out over the edge."""
    return oval(0.24, 0.125).turn(side * (58 if up else -32)).move(side * (0.36 if up else 0.385), 0.09 if up else -0.06)


def ghost(s, boo=False):
    """Layers, each on the last, so that each throws a little shadow."""
    thick, edge = s.thick, s.thick * 0.42
    top = 2 * thick
    parts = [
        slab(cloth(0.045), thick, s.lining, edge),
        place(slab(cloth(), thick, s.white, edge), z=thick),
        *(place(slab(arm(side, boo), thick, s.white, edge), z=top) for side in (-1, 1)),
        *(place(slab(oval(0.1, 0.07).move(side * 0.215, 0.185), thick * 0.3, s.blush, 0.004), z=top) for side in (-1, 1)),
    ]
    eye = oval(0.095, 0.135) if boo else oval(0.08, 0.115)
    for side in (-1, 1):
        parts.append(place(slab(eye.move(side * 0.125, 0.29), thick * 0.4, s.dark, 0.005), z=top))
        parts.append(place(slab(circle(0.018).move(side * 0.125 - 0.014, 0.325), 0.006, s.white, 0.002), z=top + thick * 0.4))
    if boo:
        parts.append(place(slab(oval(0.12, 0.15).move(0, 0.12), thick * 0.4, s.dark, 0.005), z=top))
    else:
        smile = line([(0.065 * math.sin(t), 0.2 - 0.05 * math.cos(t)) for t in np.linspace(-1.15, 1.15, 24)], 0.02)
        parts.append(place(extrude(smile, thick * 0.4, s.dark, 0.004), z=top))
    return join(*parts)


# ---------- the letters ----------


def blank(s):
    return tile(0.92, 0.92, s.high, s.tile, s.corner, s.edge)


def place_for_one(s):
    """Stitches or chalk: four dashes to a side."""
    side = [rect(0.13, 0.032, 0.015).move(x, 0.43) for x in (-0.285, -0.095, 0.095, 0.285)]
    dashes = [one.turn(90 * k) for k in range(4) for one in side]
    whole = dashes[0]
    for one in dashes[1:]:
        whole = whole + one
    return extrude(whole, 0.012, s.thread, 0.005)


def boards(colour):
    """A porch floor under many coats of paint: no two boards quite alike. They run
    up the screen, and their gaps are soft, so that no line goes through the words."""
    tones = (0.035, -0.04, 0.0, 0.05, -0.02, 0.03, -0.045)
    floor = [plank(13, 1.86, painted(shade(colour, by)), 0.3, edge=0, corner=0, seed=n) for n, by in enumerate(tones)]
    return [plank(14, 14, painted(shade(colour, -0.14)), 0.1, edge=0, corner=0), *(place(one, (n - 3) * 1.876, 0, 0.012, turn=90) for n, one in enumerate(floor))]


def brushed(picture):
    """Felt into velvet: its tufts laid flat, and wide soft bands where a hand has stroked the pile."""
    h, w = picture.shape[:2]
    y, x = np.mgrid[0:h, 0:w] / max(h, w)
    mean = picture[..., :3].mean((0, 1))
    across = x * 0.8 + y * 0.6
    stroke = np.sin(9 * across + 2.1 * np.sin(4.4 * y - 2.6 * x + 1)) * 0.6 + np.sin(17 * across - 3 * np.sin(3.1 * x + 1.7 * y)) * 0.4
    picture[..., :3] = np.clip((mean + (picture[..., :3] - mean) * 0.55) * (1 + 0.1 * stroke[..., None]), 0, 1)
    return picture


for s in art.skins(
    velvet=dict(
        name='Velvet', show=['ghost', 'tile'], quality=84, table=felt('#33203f'), under=lambda s: plank(19, 19, s.table, 1, edge=0, corner=0), wide=18, finish=brushed,
        tile=paper('#f2e6cb'), high=0.12, corner=0.13, edge=0.03, thread=paper('#cdb6d8'),
        white=paper('#fbf8f1'), lining=paper('#b9a6cf'), blush=paper('#eda0a0'), dark=paper('#2a1c35'), thick=0.045,
        colors={'table': '#33203f', 'ink': '#f6eefa', 'mark': '#f4c66a', 'mark-ink': '#2c1b36', 'last': '#d8a24a', 'good': '#9ad6ae', 'bad': '#f2948f',
                'tile-ink': '#33203f', 'key': '#52395f', 'key-ink': '#fbf5ff', 'stamp': '#f2e6cb', 'stamp-ink': '#33203f'},
    ),
    porch=dict(
        name='Porch', show=['ghost', 'tile'], quality=90, under=lambda s: boards('#bcd3d2'), wide=12, finish=lambda picture: picture,
        tile=glaze('#cf5a24'), high=0.2, corner=0.24, edge=0.075, thread=painted('#5d8a8d'),
        white=glaze('#fbf7ee'), lining=glaze('#e9dcc4'), blush=glaze('#f0a596'), dark=glaze('#2b2c33'), thick=0.075,
        colors={'table': '#b7cfce', 'ink': '#1f2f36', 'mark': '#1d6a70', 'mark-ink': '#ffffff', 'last': '#1d6a70', 'good': '#17694b', 'bad': '#a32a1b',
                'tile-ink': '#fffaf0', 'key': '#f8fbfa', 'key-ink': '#1f2f36', 'stamp': '#b84a18', 'stamp-ink': '#fffaf0'},
    ),
):
    s.sprite('tile', lambda: blank(s), 'A blank letter tile: the page writes the letter on it. 0.92 of the picture, with its shadow', size=1.12, px=172, samples=72)
    s.sprite('slot', lambda: place_for_one(s), 'Where the next letter goes, as large as a tile', size=1.12, px=172, shadow=0.4, samples=48)
    s.sprite('ghost', lambda: ghost(s), 'The ghost, calm: it looks on while letters are added, and stands beside players who are out', size=(1.2, 1.4), px=256, samples=72)
    s.sprite('ghost-boo', lambda: ghost(s, True), 'The same ghost with its mouth open: a round is over', size=(1.2, 1.4), px=256, samples=72)
    if art.wants(f'{s.id}/table'):
        save(s.finish(studio.shoot(s.under(s), (s.wide, s.wide), (1400, 1400), shadow=0, samples=40)), s.folder / 'table.webp', s.quality)
    s.file('table', 'What everything lies on, from above. It is cut to the shape of the screen, so keep it even', (1400, 1400))
    if s.id == 'velvet':
        first = s


# ---------- the start screen ----------


def lettered(one, s):
    return inlay(blank(s), letter(one, 0.56, 'serif'), ink('#33203f'))


def scene():
    row = [place(lettered(one, first), (k - 1.72) * 1.04, -0.95 + (0.03, -0.04, 0.02, -0.03)[k], turn=(3, -4, 2, -3)[k]) for k, one in enumerate('GHOS')]
    # The next one is on its way, and the ghost would rather it were not.
    coming = place(lettered('T', first), 2.36, -0.6, 0.0, turn=-17)
    return [*row, coming, place(ghost(first, True), 0.12, 1.06, 0.0, turn=5, scale=2.15)]


art.cover(scene, table=felt('#33203f'), look=(0.37, 0.3, 0), distance=19.4, height=62, turn=-8, light=30, fstop=6, samples=80)
art.icon(lambda: [place(ghost(first), 0, 0, turn=4, scale=1.5)], table=felt('#33203f'), look=(0, -0.02, 0), distance=5.2, height=74, light=30)
