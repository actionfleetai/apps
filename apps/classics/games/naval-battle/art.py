"""Draws the pictures of Naval Battle: blender/run games/naval-battle/art.py

Two fleets: grey painted models on a deep sea, and folded paper boats in a bath."""
import subprocess
from pathlib import Path

from cupboard import *

art = Art(__file__)

# How each ship is called in rules and view: by its length in squares.
SHIPS = {5: 'The flagship', 4: 'The cruiser', 3: 'The frigate', 2: 'The cutter', 1: 'The launch'}


def water(w, d, material, high, seed, step=0.035, length=1.0):
    """A sheet of water with small waves that run from the upper left. Its middle height is 0."""
    luck = chance('water', seed)
    nx, ny = round(w / step) + 1, round(d / step) + 1
    x, y = np.meshgrid(np.linspace(-w / 2, w / 2, nx), np.linspace(-d / 2, d / 2, ny), indexing='ij')
    z = np.zeros_like(x)
    for k in range(26):
        way, long = luck.normal(-0.7, 0.75), length * luck.uniform(0.35, 1.9)
        turn = 2 * math.pi / long
        bend = 0.25 * np.sin(x * luck.uniform(0.3, 1.1) + y * luck.uniform(0.3, 1.1) + luck.uniform(0, 6))
        z += long * np.sin((x * math.cos(way) + y * math.sin(way) + bend) * turn + luck.uniform(0, 6.3))
    z *= high / z.std()
    k = np.arange(nx * ny).reshape(nx, ny)
    faces = np.stack([k[:-1, :-1], k[1:, :-1], k[1:, 1:], k[:-1, 1:]], -1).reshape(-1, 4)
    return solid(np.stack([x, y, z], -1).reshape(-1, 3), faces, material, seed, smooth=180, name='water')


# ---------- painted models ----------


def hull(long, beam, bow, stern):
    """A hull from above, its bow to the right: `bow` is how long the point is."""
    a, b = -long / 2, long / 2
    side = [(b - bow * t, beam / 2 * math.sin(t * math.pi / 2) ** 0.75) for t in np.linspace(0, 1, 14)]
    back = [(a + stern * (1 - math.sin(t * math.pi / 2)), beam / 2 * (0.62 + 0.38 * math.cos(t * math.pi / 2))) for t in np.linspace(0, 1, 7)]
    upper = side + back
    return outline(upper + [(x, -y) for x, y in reversed(upper[1:])])


def model(length, grey, deck, dark, pale):
    """A painted ship: a hull, a deck a shade lighter, and what stands on it."""
    long, high = length - 0.14, 0.2
    beam = {5: 0.7, 4: 0.6, 3: 0.56, 2: 0.52, 1: 0.44}[length]
    shape = hull(long, beam, min(0.95, long * 0.42), 0.16)
    parts = [slab(shape, high, grey, edge=0.03), place(slab(shape.scale(1 - 0.12 / long, 1 - 0.12 / beam), 0.03, deck, edge=0.01), 0, 0, high - 0.005)]
    top = high + 0.02

    def box(x, w, d, h, material=pale, y=0.0, z=0.0):
        parts.append(place(rounded_box(w, d, h, 0.03, material), x, y, top + z))

    def tower(x, r, h, material=grey, y=0.0, z=0.0):
        parts.append(place(disc(r, h, material, edge=0.02), x, y, top + z))

    def gun(x, way=1, size=1.0):
        tower(x, 0.15 * size, 0.1, pale)
        for y in (-0.055, 0.055):
            parts.append(place(rounded_box(0.3 * size, 0.035, 0.035, 0.015, dark), x + way * 0.23 * size, y * size, top + 0.05))

    def funnel(x, z=0.0):
        tower(x, 0.095, 0.2, grey, z=z)
        tower(x, 0.07, 0.212, dark, z=z)

    if length == 5:
        # A long flat deck, its bridge at the side.
        parts.append(place(extrude(rect(3.5, 0.035, 0.01), 0.012, pale, edge=0), -0.15, -0.05, top))
        for x in (-1.5, -0.9, 0.5, 1.1):
            parts.append(place(extrude(rect(0.035, 0.36), 0.012, pale, edge=0), x, -0.05, top))
        box(-0.25, 0.8, 0.16, 0.16, pale, 0.22)
        box(-0.12, 0.32, 0.13, 0.13, grey, 0.22, 0.15)
        tower(-0.48, 0.06, 0.24, dark, 0.22, 0.05)
        gun(1.75, 1, 0.8)
    elif length == 4:
        gun(1.02)
        gun(-1.32, -1)
        box(0.38, 0.56, 0.36, 0.14)
        box(0.42, 0.3, 0.26, 0.14, grey, z=0.13)
        funnel(-0.12)
        funnel(-0.52)
        box(-0.86, 0.26, 0.28, 0.1)
    elif length == 3:
        gun(0.66, 1, 0.9)
        box(0.12, 0.42, 0.34, 0.14)
        box(0.16, 0.2, 0.24, 0.12, grey, z=0.13)
        funnel(-0.26)
        parts.append(place(extrude(ring(0.19, 0.035), 0.012, pale, edge=0), -0.95, 0, top))
        box(-0.6, 0.2, 0.3, 0.08)
    elif length == 2:
        box(-0.12, 0.46, 0.3, 0.13)
        box(-0.04, 0.2, 0.2, 0.12, grey, z=0.12)
        funnel(-0.52)
        gun(0.36, 1, 0.75)
    else:
        box(-0.08, 0.3, 0.24, 0.12)
        box(-0.05, 0.14, 0.16, 0.08, grey, z=0.11)
    return join(*parts)


def foam(crest, stirred, seed='foam'):
    """What a shot leaves on the water: a low, soft ring of foam, uneven as foam is, on water still pale from it.
    Flat and without a shine, so that it stays quieter than a flame."""
    luck = chance(seed)
    a = np.linspace(0, 2 * math.pi, 240, endpoint=False)

    def wave(*turns):
        """Goes round without a seam, between -1 and 1."""
        return sum(np.sin(n * a + luck.uniform(0, 6.3)) for n in turns) / len(turns)

    def swelling(inner, outer, high, material):
        """A low ring between two edges, which are given as radii for each angle."""
        across = np.linspace(0, 1, 15)[:, None]
        r = inner + (outer - inner) * across
        z = high * np.sin(np.pi * across) * np.ones_like(r)
        k = np.arange(r.size).reshape(r.shape)
        near, far = k[:-1], k[1:]
        faces = np.stack([near, far, np.roll(far, -1, 1), np.roll(near, -1, 1)], -1).reshape(-1, 4)
        return solid(np.stack([r * np.cos(a), r * np.sin(a), z], -1).reshape(-1, 3), faces, material, seed, smooth=180, name='foam')

    middle, half = 0.3 + 0.03 * wave(2, 3), 0.045 + 0.034 * wave(2, 3, 5)
    return [
        swelling(middle - 0.12 + 0.02 * wave(3, 4), middle + 0.12 + 0.02 * wave(3, 5), 0.01, stirred),
        place(swelling(middle - half, middle + half + 0.02 * wave(6, 9), 0.018, crest), 0, 0, 0.012),
    ]


FLAME = 'M50 2C58 20 80 34 84 60C87 82 72 98 50 98C28 98 13 82 16 60C18 47 26 41 30 28C35 35 38 38 40 42C46 30 50 18 50 2Z'


def flame(outer, middle, inner, size=0.86):
    """A flame in three layers, lying flat."""
    return [
        extrude_svg(FLAME, size, 0.1, outer, edge=0.03),
        place(extrude_svg(FLAME, size * 0.66, 0.08, middle, edge=0.03), 0, -size * 0.13, 0.09),
        place(extrude_svg(FLAME, size * 0.36, 0.07, inner, edge=0.025), 0, -size * 0.25, 0.16),
    ]


# ---------- paper boats ----------


def paper_boat(length, material, white):
    """A folded boat from above: two sides that lean out, and a sail between them."""
    long, half = length - 0.16, 0.36
    rim, point, valley = 0.2, 0.34, 0.07
    a, s, tip = long / 2, long / 2 - min(0.62, long * 0.3), min(0.17 * long, 0.5)
    points = [
        (-a, 0, point), (-s, half, rim), (s, half, rim), (a, 0, point), (s, -half, rim), (-s, -half, rim),
        (-s, 0.17, 0), (s, 0.17, 0), (s, -0.17, 0), (-s, -0.17, 0),
        (-a * 0.8, 0, valley), (a * 0.8, 0, valley), (-s, 0.12, valley), (s, 0.12, valley), (s, -0.12, valley), (-s, -0.12, valley),
    ]
    faces = [[0, 1, 6], [0, 6, 9], [0, 9, 5], [1, 2, 7, 6], [2, 3, 7], [3, 8, 7], [3, 4, 8], [4, 5, 9, 8], [6, 7, 8, 9]]
    faces += [[0, 10, 12, 1], [1, 12, 13, 2], [2, 13, 11, 3], [3, 11, 14, 4], [4, 14, 15, 5], [5, 15, 10, 0], [10, 15, 14, 11, 13, 12]]
    body = solid(points, faces, material, seed=length, smooth=8, name='boat')
    parts = [body]
    sails = {5: 3, 4: 2, 3: 2, 2: 1, 1: 1}[length]
    room = 2 * s / sails if sails > 1 else 2 * max(s, tip)
    for k in range(sails):
        x, w = (k - (sails - 1) / 2) * room, room * 0.47
        parts.append(solid(
            [(x - w, 0, valley), (x, 0.15, valley), (x + w, 0, valley), (x, -0.15, valley), (x, 0, 0.62)],
            [[0, 4, 1], [1, 4, 2], [2, 4, 3], [3, 4, 0], [0, 1, 2, 3]], white, seed=length + k, smooth=8, name='sail',
        ))
    return join(*parts)


def bubbles(material):
    """Soap bubbles where a pebble went in."""
    return [place(sphere(r, material), x, y, 0) for x, y, r in ((-0.1, 0.06, 0.19), (0.16, 0.13, 0.13), (0.1, -0.13, 0.15), (-0.14, -0.2, 0.09), (0.27, -0.03, 0.07), (-0.27, 0.22, 0.06), (0.02, 0.29, 0.07))]


def burst(outer, inner):
    """A hit, cut from red paper."""
    return [extrude(star(9, 0.42, 0.62), 0.03, outer, edge=0.004), place(extrude(star(7, 0.21, 0.6).turn(12), 0.03, inner, edge=0.004), 0, 0, 0.06)]


def tiles(material, joint):
    """A bathroom wall: a tile is 2 wide."""
    one = tile(1.95, 1.95, 0.035, material, corner=0.06, edge=0.03)
    return [place(plank(12, 12, joint, 0.2, edge=0, corner=0), 0, 0, 0)] + [place(one, 2 * x - 5, 2 * y - 5, 0) for x in range(6) for y in range(6)]


# Satin, not gloss: a shiny sea is as white as the foam on it.
SEA = lacquer('#1f5a72')
FOAM = clay('#e6f1f2'), clay('#38758b')
greys = dict(grey=painted('#8b979d'), deck=painted('#a9b2b4'), dark=painted('#343c42'), pale=painted('#d3d8d6'))
papers = {5: paper('#e98a4b'), 4: paper('#f2c14e'), 3: paper('#f08a9b'), 2: paper('#a78bd6'), 1: paper('#f7efdc')}


def heard(name, about):
    """One of the sounds every game has."""
    return {'file': f'../sounds/{name}.mp3', 'about': about}


def sinking(file):
    """A ship goes down: the blow, and a great deal of water after it. Both are the kit's own sounds, the splash played slowly."""
    kit = Path(__file__).resolve().parents[2] / 'kit/art/sounds'
    slow = '[1]asetrate=44100*0.62,aresample=44100,lowpass=f=3200,adelay=90:all=1,volume=1.1[water]'
    end = 'amix=inputs=2:duration=longest:normalize=0,alimiter=limit=0.9,areverse,silenceremove=1:0:-50dB,areverse'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', kit / 'thud.mp3', '-i', kit / 'splash.mp3', '-filter_complex', f'{slow};[0][water]{end}', '-ac', '1', '-b:a', '64k', file], check=True)


for s in art.skins(
    fleet=dict(
        name='Grey Fleet', show=['ship-3', 'hit'], sounds={'sink': {'file': 'sink.mp3', 'about': 'A ship goes down'}},
        colors={'table': '#14212b', 'ink': '#eef3f2', 'line': '#bfe0e6', 'rim': '#0d161d', 'mark': '#ffd45e', 'last': '#ffffff', 'good': '#8fd6a0', 'bad': '#ff8a70', 'shot': '#ffffff'},
        ship=lambda n: model(n, **greys), sea=lambda: water(12, 12, SEA, 0.009, 'sea', length=0.8),
        miss=lambda: foam(*FOAM), hit=lambda: flame(enamel('#d63a1e'), enamel('#ff8f1f'), enamel('#ffe27a')),
        table=lambda: plank(12, 12, stained('#1c3040'), 0.2, edge=0, corner=0, strips=5),
    ),
    paper=dict(
        name='Paper Boats', show=['ship-3', 'miss'], sounds={'thud': heard('pop', 'A shot hits a boat')},
        colors={'table': '#e3ebe8', 'ink': '#17343d', 'line': '#ffffff', 'rim': '#ffffff', 'mark': '#1d3fae', 'last': '#17343d', 'good': '#1f7a4a', 'bad': '#b5321f', 'shot': '#17343d'},
        ship=lambda n: paper_boat(n, papers[n], paper('#fffdf7')), sea=lambda: water(12, 12, enamel('#6cc3c6'), 0.017, 'bath', length=1.5),
        miss=lambda: bubbles(glaze('#fbfeff')), hit=lambda: burst(paper('#d8402b'), paper('#ffd257')),
        table=lambda: tiles(plastic('#eaf1ee'), clay('#dfe7e4')),
    ),
):
    for n, about in SHIPS.items():
        s.sprite(f'ship-{n}', lambda n=n: s.ship(n), f'{about}, {n} square{"s" if n > 1 else ""} long, its bow to the right', size=(n, 1), px=96)
        if n > 1:
            s.sprite(f'ship-{n}-down', lambda n=n: place(s.ship(n), turn=-90), f'{about}, its bow down', size=(1, n), px=96)
    s.sprite('hit', s.hit, 'On a square where a shot hit a ship', px=160)
    s.sprite('miss', s.miss, 'On a square where a shot fell into the water', px=128)
    s.picture('sea', s.sea, 'The water under the squares, edge to edge', size=(12, 12), px=1000)
    s.picture('table', s.table, 'Behind everything', size=(12, 12), px=1000)

if art.wants('sink'):
    sinking(art.home / 'fleet/sink.mp3')


def scene():
    sea = water(16, 16, SEA, 0.012, 'cover')
    lines = [place(extrude(rect(16, 0.022), 0.004, painted('#7fb4c2'), edge=0), 0, y - 8, 0.035) for y in range(17)]
    lines += [place(extrude(rect(0.022, 16), 0.004, painted('#7fb4c2'), edge=0), x - 8, 0, 0.035) for x in range(17)]
    ships = [(4, -0.5, 0.5, 0), (3, 1.5, -1.5, 0), (5, 0.5, 3.5, 0), (2, -3.5, -1.0, 90), (1, 3.5, 1.5, 0), (3, 4.5, 4.5, 90)]
    fire = join(*flame(enamel('#d63a1e'), enamel('#ff8f1f'), enamel('#ffe27a')))
    fires = [place(fire, x, y, 0.62, turn=-28, tilt=-52) for x, y in ((0.55, 0.3), (-0.5, 0.3))]
    drops = [place(part, x + part.location.x, y + part.location.y, 0.04 + part.location.z) for x, y in ((-2.5, 2.5), (2.5, 0.5), (-0.5, -1.5)) for part in foam(*FOAM)]
    return [sea, *lines, *fires, *drops] + [place(model(n, **greys), x, y, 0.02, turn) for n, x, y, turn in ships]


art.cover(scene, look=(0, 0.6, 0.1), distance=15, height=38, turn=-28, fstop=9, light=50, table=[])
art.icon(scene, look=(0.1, 0.5, 0.3), distance=6.4, height=44, turn=-28, fstop=9, light=50, table=[])
