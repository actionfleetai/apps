"""Draws the pictures of Tafl: blender/run games/tafl/art.py [bone/* cover …] [--draft]

Two sets. In the first, carved men: bog oak with shields against bone, and a
king with a crown. In the second, plain bodies: basalt against copper, on stone.
A piece stands taller than its square: its picture is 1 cell wide and 1.3 high,
and view.tsx sets the foot of it in the square."""
import math
from types import SimpleNamespace

import numpy as np
from cupboard import *

art = Art(__file__, quality=82)

STANDS = dict(size=(1, 1.3), camera='stand', foot=0.32, tilt=40, samples=80)
# The frame, in cells: as in view.tsx.
FRAMES = {7: 0.34, 9: 0.36, 11: 0.36}


# ---------- knots ----------

def looped(h, r, n=22):
    """A square with a loop at each corner. `h` is half its side, `r` how wide a loop is."""
    points = []
    for k in range(4):
        # The first step is odd, so that no two lines cross just where a point is. From the middle of the top round the right hand loop to the middle of the right side; then the same a quarter further.
        way = [(x, h) for x in np.linspace(0.013 * h, h + r, n, endpoint=False)]
        way += [(h + r + r * math.sin(a), h + r - r * math.cos(a)) for a in np.linspace(0, 1.5 * math.pi, 2 * n, endpoint=False)]
        way += [(h, y) for y in np.linspace(h + r, 0, n - 3, endpoint=False)]
        turn = np.array([[0, 1], [-1, 0]])
        points += [np.linalg.matrix_power(turn, k) @ np.array(one) for one in way]
    return np.array(points)


def square(h, r=0.045, n=24):
    """A square with round corners, `h` half its side. Two of them, one turned, make a star of eight points."""
    side = [(x, h) for x in np.linspace(r - h, h - r, n, endpoint=False)]
    side += [(h - r + r * math.sin(a), h - r + r * math.cos(a)) for a in np.linspace(0, math.pi / 2, 10, endpoint=False)]
    return np.concatenate([side @ np.linalg.matrix_power(np.array([[0, -1], [1, 0]]), k) for k in range(4)])


def ring(r, n=90):
    return np.array([(r * math.cos(a), r * math.sin(a)) for a in np.linspace(0.01, 2 * math.pi + 0.01, n, endpoint=False)])


def rosette(r, wave, n=220):
    """One line, three times round, with four lobes: small, it still reads as a knot."""
    t = np.linspace(0.013, 6 * math.pi + 0.013, n, endpoint=False)
    far = r + wave * np.cos(4 * t / 3)
    return np.column_stack([far * np.cos(t + math.pi / 4), far * np.sin(t + math.pi / 4)])


TURN = np.array([[1, 1], [-1, 1]]) / math.sqrt(2)


def crossings(p, q, same):
    """Where two closed lines cross, as places along each, counted in points."""
    a, b = p[:, None], np.roll(p, -1, 0)[:, None]
    c, d = q[None], np.roll(q, -1, 0)[None]
    side = lambda u, v, w: (v[..., 0] - u[..., 0]) * (w[..., 1] - u[..., 1]) - (v[..., 1] - u[..., 1]) * (w[..., 0] - u[..., 0])
    s1, s2, s3, s4 = side(c, d, a), side(c, d, b), side(a, b, c), side(a, b, d)
    hit = (s1 * s2 < 0) & (s3 * s4 < 0)
    return [(i + s1[i, j] / (s1[i, j] - s2[i, j]), j + s3[i, j] / (s3[i, j] - s4[i, j])) for i, j in np.argwhere(hit) if not same or i < j]


def woven(lines, width, gap=1.75):
    """Closed lines as ribbons that go over and under by turns. Under another a ribbon is cut away, `gap` times as wide as that one."""
    # Each meeting is seen twice, once along each ribbon.
    meets = [[] for _ in lines]
    count = 0
    for i, p in enumerate(lines):
        for j in range(i, len(lines)):
            for u, v in crossings(p, lines[j], i == j):
                meets[i].append((u, count))
                meets[j].append((v, count))
                count += 1
    over, ribbons = {}, []
    for k, p in enumerate(lines):
        row = sorted(meets[k])
        known = next((n for n, (_, one) in enumerate(row) if one in over), None)
        first = True if known is None else not over[row[known][1]] ^ (known % 2 == 1)
        under = []
        for n, (at_, one) in enumerate(row):
            top = first ^ (n % 2 == 1)
            if one not in over:
                over[one] = top
            elif known is None:
                top = not over[one]
            if not top:
                under.append(at_)
        n = len(p)
        far = np.linalg.norm(np.roll(p, -1, 0) - p, axis=1)
        along = np.concatenate([[0], np.cumsum(far)])
        # From one place where it is under to the next.
        cuts = [np.interp(one, np.arange(n + 1), along) for one in under]
        for a, b in zip(cuts, cuts[1:] + [cuts[0] + along[-1]]):
            t = np.linspace(a + width * gap / 2, b - width * gap / 2, max(8, int((b - a) / width * 5))) % along[-1]
            run = np.column_stack([np.interp(t, along, np.append(p[:, axis], p[0, axis])) for axis in (0, 1)])
            way = np.gradient(run, axis=0)
            side = np.column_stack([-way[:, 1], way[:, 0]]) / np.linalg.norm(way, axis=1)[:, None] * width / 2
            ribbons.append(np.concatenate([run + side, (run - side)[::-1]]))
    return Strokes(ribbons)


# ---------- the squares that are only the king's ----------

def plaque(ground, line_, knot, side=0.96):
    """A square let into the board, with a knot on it."""
    thing = inlay(tile(side, side, 0.05, ground, corner=0.03, edge=0.012), rect(side - 0.07, side - 0.07) + rect(side - 0.115, side - 0.115), line_)
    return inlay(thing, knot, line_, z=0.0515)


def corner(s):
    return plaque(s.plate, s.knot, woven([looped(0.14, 0.108), ring(0.3)], 0.05, gap=1.6))


def throne(s):
    return plaque(s.seat, s.star, woven([square(0.275), square(0.275) @ TURN], 0.046, gap=2.8))


def gate(s):
    """Points up, to the edge: view.tsx turns it."""
    leaf = outline([(-0.17, -0.02), (0, 0.17), (0.17, -0.02), (0.17, -0.12), (0, 0.07), (-0.17, -0.12)])
    return extrude(leaf, 0.012, s.line, edge=0.003)


def board(s, n):
    width = FRAMES[n]
    whole = plank(n + 0.02, n + 0.02, s.field, strips=n, seed=f'field{n}b', grain='y')
    whole = inlay(whole, grid(n, n, 0.03, rim=0.045), s.line)
    whole = join(whole, frame(n, n, width, s.frame, line=s.trim, line_at=0.035, line_width=0.022, seed=f'frame{n}'))
    knots = Strokes([])
    for x in (-1, 1):
        for y in (-1, 1):
            far = (n + width) / 2 + 0.02
            knots += woven([rosette(width * 0.24, width * 0.12)], width * 0.066, gap=1.5).move(x * far, y * far)
    return inlay(whole, knots, s.trim, z=0.0)


# ---------- the carved men ----------

def ball(r, z, start=-0.95, n=22):
    return [(r * math.cos(a), z + r * math.sin(a)) for a in np.linspace(start, math.pi / 2, n)]


def cloak(r, neck, high):
    """A foot, and a cloak that falls to it."""
    return [(r * 0.96, 0), (r, 0.03, 0.02), (r, 0.085, 0.03), (r * 0.88, 0.115, 0.012), (r * 0.9, 0.14, 0.02), (r * 0.8, high * 0.6, 0.12), (neck * 1.25, high * 0.93, 0.08), (neck, high, 0.02)]


def carved_attacker(s):
    """A warrior behind his shield, in a pointed helmet."""
    helmet = lathe([(0.15, 0.545), (0.192, 0.545, 0.012), (0.192, 0.595, 0.012), (0.172, 0.605, 0.01), (0.15, 0.71, 0.1), (0.028, 0.855, 0.02), (0, 0.87)], s.iron)
    nose = place(rounded_box(0.05, 0.03, 0.15, 0.012, s.iron), 0, -0.172, 0.44)
    shield = join(
        disc(0.222, 0.045, s.iron, edge=0.015),
        disc(0.188, 0.056, s.shield, edge=0.01),
        lathe([(0.075, 0.04), (0.075, 0.062, 0.01), *[(0.06 * math.cos(a), 0.062 + 0.05 * math.sin(a)) for a in np.linspace(0, math.pi / 2, 10)]], s.trim),
    )
    return join(lathe([*cloak(0.31, 0.115, 0.42), *ball(0.165, 0.52)], s.dark, seed='attacker'), helmet, nose, place(shield, 0.0, -0.21, 0.255, tilt=-68, vary=0))


def carved_defender(s):
    """A man in a round hood, with an axe held before him."""
    body = lathe([*cloak(0.3, 0.12, 0.42), *ball(0.175, 0.53)], s.light, seed='defender')
    hood = lathe([(0.14, 0.555), (0.198, 0.555, 0.014), (0.198, 0.6, 0.014), *[(0.183 * math.cos(a), 0.6 + 0.135 * math.sin(a)) for a in np.linspace(0.1, math.pi / 2, 16)]], s.light, seed='hood')
    head = outline([(0, -0.035), (0.045, -0.035), (0.125, -0.085), (0.145, 0.0), (0.125, 0.085), (0.045, 0.035), (0, 0.035)])
    # It leans on his shoulder: upright it would be a cross.
    axe = [place(extrude(shape, thick, stuff, edge=0.01), 0.02, -0.275, 0.07, tilt=-90, roll=-14, vary=0) for shape, thick, stuff in ((rect(0.042, 0.36, 0.015).move(0, 0.18), 0.045, s.plate), (head.move(0, 0.29), 0.06, s.blade))]
    eyes = [place(sphere(0.02, s.ink), side * 0.062, -0.162, 0.495) for side in (-1, 1)]
    return join(body, hood, *eyes, *axe)


def crown_of(material, r, z, high, points=6, jewel=None):
    """A gold band with points, each with a bead."""
    band = figure(
        [(r * 0.8, z), (r, z, 0.01), (r * 1.2, z + high, 0.008), (r * 1.06, z + high, 0.008), (r * 0.86, z + high * 0.3, 0.01)], material,
        cut_out=[place(sphere(high * 0.42), r * 1.13 * math.sin(a), -r * 1.13 * math.cos(a), z + high * 0.62) for a in (np.arange(points) + 0.5) * 2 * math.pi / points],
    )
    beads = [place(sphere(0.03, material), r * 1.13 * math.sin(a), -r * 1.13 * math.cos(a), z + high - 0.02) for a in np.arange(points) * 2 * math.pi / points]
    stone = [place(sphere(0.028, jewel), 0, -r * 1.02, z + 0.012)] if jewel else []
    return join(band, *beads, *stone)


def carved_king(s):
    """The king: taller and broader, bearded, crowned in gold."""
    body = lathe([*cloak(0.37, 0.15, 0.56), *ball(0.205, 0.7)], s.light, seed='king')
    belt = lathe([(0.2, 0.545), (0.232, 0.545, 0.014), (0.232, 0.59, 0.014), (0.15, 0.59)], s.crown)
    hem = lathe([(0.3, 0.085), (0.378, 0.085, 0.01), (0.378, 0.113, 0.01), (0.3, 0.113)], s.crown)
    # Wide at the jaw, it runs to a point on his chest, in long locks.
    def hair(x, y, z):
        t = np.clip((0.09 - z) / 0.37, 0, 1)
        wide, deep = 0.165 * (1 - t ** 1.35) + 0.014, 0.075 * (1 - 0.55 * t)
        round_ = np.sqrt((x / wide) ** 2 + ((y + 0.1 * t) / deep) ** 2)
        return np.maximum((round_ - 1) * deep + 0.007 * np.cos(x / wide * 11), z - 0.09 - 0.8 * np.maximum(np.abs(x) - 0.05, 0))

    beard = place(sculpt(hair, ((-0.2, -0.2, -0.29), (0.2, 0.12, 0.2)), 0.007, s.hair, 'beard'), 0, -0.165, 0.565)
    nose = place(sphere(0.033, s.light), 0, -0.212, 0.665)
    eyes = [place(sphere(0.023, s.ink), side * 0.075, -0.197, 0.71) for side in (-1, 1)]
    return join(body, belt, hem, beard, nose, *eyes, crown_of(s.crown, 0.185, 0.79, 0.19, jewel=s.shield))


# ---------- the plain bodies ----------

def plain_attacker(s):
    """A standing stone with six sides, cut to a point."""
    stone_ = lathe([(0.29, 0), (0.31, 0.03, 0.01), (0.3, 0.13, 0.01), (0.23, 0.56, 0.02), (0.0, 0.79)], s.dark, seed='attacker', sides=6, smooth=20)
    band = lathe([(0.2, 0.2), (0.305, 0.2, 0.004), (0.293, 0.26, 0.004), (0.2, 0.26)], s.iron, sides=6, smooth=20)
    return join(*(place(one, turn=12, vary=0) for one in (stone_, band)))


def plain_defender(s):
    """A copper dome with a knob, as gaming pieces were."""
    dome = [(0.27 * math.cos(a), 0.17 + 0.36 * math.sin(a)) for a in np.linspace(0.12, 1.36, 20)]
    return lathe([(0.29, 0), (0.31, 0.025, 0.015), (0.31, 0.09, 0.025), (0.26, 0.115, 0.012), (0.262, 0.16, 0.02), *dome, (0.05, 0.545, 0.01), *ball(0.075, 0.6, -0.8)], s.light, seed='defender')


def plain_king(s):
    dome = [(0.3 * math.cos(a), 0.26 + 0.42 * math.sin(a)) for a in np.linspace(0.1, 1.02, 18)]
    body = lathe([(0.36, 0), (0.38, 0.03, 0.015), (0.38, 0.11, 0.03), (0.3, 0.15, 0.02), (0.3, 0.24, 0.02), *dome, (0.13, 0.66, 0.02), (0.12, 0.74, 0.02), (0.17, 0.8, 0.02), (0.17, 0.86, 0.02), (0, 0.87)], s.crown, seed='king')
    girdle = lathe([(0.25, 0.155), (0.322, 0.155, 0.012), (0.322, 0.235, 0.012), (0.25, 0.235)], s.shield)
    return join(body, girdle, crown_of(s.crown, 0.17, 0.83, 0.2), place(sphere(0.085, s.shield), 0, 0, 0.86))


ABOUT = {'attacker': 'An attacker', 'defender': 'A defender', 'king': 'The king, with a crown'}


# They are modelled a little small: this fills the square.
LARGER = {'attacker': 1.13, 'defender': 1.13, 'king': 1.02}


def draw(s):
    for kind, make in s.men.items():
        s.sprite(kind, lambda: place(make(s), scale=LARGER[kind], vary=0), f'{ABOUT[kind]}. Its foot is on the lower part of the picture; nothing else is in it', **STANDS)
    s.sprite('corner', lambda: corner(s), 'A square where the king gets out: a knot, edge to edge, from above', shadow=0)
    s.sprite('throne', lambda: throne(s), 'The square in the middle: a larger knot, edge to edge, from above', shadow=0)
    s.sprite('gate', lambda: gate(s), 'On each square of the edge where that is the way out: an arrow that points up', shadow=0, px=96)
    for n, px in ((7, 760), (9, 860), (11, 960)):
        s.picture(f'board-{n}', lambda: board(s, n), f'The {n} × {n} board from above, with a frame {FRAMES[n]} squares wide', size=(n + 2 * FRAMES[n], n + 2 * FRAMES[n]), px=px)


SETS = dict(
    bone=dict(
        name='Bone and Bog Oak', show=['king', 'attacker'],
        colors={'table': '#2b2a26', 'ink': '#f3ead9', 'mark': '#ffd873', 'last': '#f2c14e', 'good': '#9bd48a', 'bad': '#e4573f', 'names': '#e6d2ab'},
        men=dict(attacker=carved_attacker, defender=carved_defender, king=carved_king),
        light=ivory(), hair=ivory('#9c5128'), dark=ebony(), iron=lacquer('#454b52'), blade=steel(), shield=painted('#b23a2a'), crown=gold(), ink=ink('#2a211b'),
        field=stained('#a8794a'), line=ink('#4a2f1b'), frame=walnut(), trim=maple(), plate=walnut(), knot=ivory(), seat=stained('#7c2a20'), star=ink('#eab94f'),
    ),
    copper=dict(
        name='Copper and Basalt', show=['king', 'defender'],
        colors={'table': '#cfd3cf', 'ink': '#23292c', 'mark': '#a8511a', 'last': '#d99a3a', 'good': '#3f8a55', 'bad': '#c8402f', 'names': '#d8cfb8'},
        men=dict(attacker=plain_attacker, defender=plain_defender, king=plain_king),
        light=copper(), dark=slate('#2c3338'), iron=steel(), shield=enamel('#1f6f78'), crown=gold(), ink=ink(),
        field=clay('#cbbfa4'), line=ink('#6e604a'), frame=slate('#4a545a'), trim=ink('#c9a052'), plate=slate('#4a545a'), knot=ink('#dcb566'), seat=enamel('#1f6f78'), star=ink('#efcf82'),
    ),
)

for s in art.skins(**SETS):
    draw(s)


# ---------- the pictures of the game ----------

def scene(rows):
    """The first set on a small board, in the middle of a game."""
    s = SimpleNamespace(**SETS['bone'])
    n = len(rows)
    men = {'a': carved_attacker(s), 'd': carved_defender(s), 'k': carved_king(s)}
    things = [board(s, n), place(throne(s), 0, 0, -0.045)]
    things += [place(corner(s), x * (n - 1) / 2, y * (n - 1) / 2, -0.045, vary=0) for x in (-1, 1) for y in (-1, 1)]
    for row, line_ in enumerate(rows):
        for col, one in enumerate(line_):
            if one in men:
                # Nothing stands quite straight.
                things.append(place(men[one], *at(col, row, n, n), 0, turn=(row * 7 + col * 13) % 19 - 9, scale=1.1))
    return things


# The king has broken out towards the corner, and the attackers run to shut the way.
BREAKOUT = ['...a...', '....a..', '.a...k.', '..d.d..', 'a..d..a', '.d.....', '...a...']
CLOTH = felt('#31423f')
art.cover(lambda: scene(BREAKOUT), look=(1.25, 0.55, 0.45), distance=11.5, height=30, turn=-22, lens=85, fstop=6.3, focus=(2, 0.8, 0.6), table=CLOTH)
art.icon(lambda: scene([*BREAKOUT[:3], '.......', '.......', '.......', '.......']), look=(2.16, 1.0, 0.66), distance=3.9, height=20, turn=-14, lens=85, fstop=6.3, focus=(2, 0.75, 0.7), table=CLOTH)
