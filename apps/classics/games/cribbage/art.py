"""Draws the pictures of Cribbage: blender/run games/cribbage/art.py [walnut/* cover …] [--draft]

The cards and the table tops are shared (kit/art). Its own are the boards, one for
each length and number of players, the pegs, and the cover."""
import math

from PIL import Image
from cupboard import *

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards'

# ---------- the board: the same measures as in track.ts, 1 from hole to hole ----------

STREET, ROUND = 20, 25
LEAD, RIM = 0.6, 0.95
PITCH = {2: 0.84, 3: 0.78}


def along(n):
    return n + n // 5 * 0.5


LONG = along(STREET - 1)


def apart(lanes):
    return 3 if lanes == 3 else 2.4


def offset(lane, lanes):
    return (lane - (lanes - 1) / 2) * PITCH[lanes]


def board_of(to, lanes):
    top = RIM - offset(0, lanes)
    left = LEAD + apart(lanes) / 2 + top
    return LONG + 2 * left, (4 if to == 121 else 2) * apart(lanes) + 2 * top, left, top


def spot(x, y, to, lanes):
    """From the first hole of the first street, y downwards, to the middle of the board, y upwards."""
    width, height, left, top = board_of(to, lanes)
    return left + x - width / 2, height / 2 - top - y


def hole_at(hole, lane, to, lanes):
    first = 0 if to == 121 else 10
    street, n = divmod(max(hole, 1) - 1 + first, ROUND)
    right = street % 2 == 0
    across = offset(lane, lanes) * (1 if right else -1)
    y = street * apart(lanes)
    if hole == to:
        x, y = LONG + 1.6, (4 if to == 121 else 2) * apart(lanes)
    elif hole < 1:
        x, y = along(first) - 1.25 + hole * 0.85, y + across
    elif n < STREET:
        x, y = along(n) if right else LONG - along(n), y + across
    else:
        turn, radius = (n - STREET + 0.5) / (ROUND - STREET) * math.pi, apart(lanes) / 2 - across
        out = LEAD + radius * math.sin(turn)
        x, y = LONG + out if right else -out, y + apart(lanes) / 2 - radius * math.cos(turn)
    return spot(x, y, to, lanes)


def way(to, lanes):
    """The middle of the track, from before the start to the last hole."""
    points = [spot(along(0 if to == 121 else 10) - 2.1, 0, to, lanes)]
    rows = 5 if to == 121 else 3
    for street in range(rows):
        y, right = street * apart(lanes), street % 2 == 0
        points.append(spot(LONG if right else 0, y, to, lanes))
        if street == rows - 1:
            break
        for k in range(25):
            turn = k / 24 * math.pi
            out = LEAD + apart(lanes) / 2 * math.sin(turn)
            points.append(spot(LONG + out if right else -out, y + apart(lanes) / 2 * (1 - math.cos(turn)), to, lanes))
    return points[:-1] + [spot(LONG + 1.6, (rows - 1) * apart(lanes), to, lanes)]


def crossing(after, to, lanes):
    """A line over the track between a hole and the next."""
    (ax, ay), (bx, by) = hole_at(after, 0, to, lanes), hole_at(after + 1, 0, to, lanes)
    x, middle = (ax + bx) / 2, (hole_at(after, 0, to, lanes)[1] + hole_at(after, lanes - 1, to, lanes)[1]) / 2
    reach = PITCH[lanes] * lanes / 2 + 0.08
    return line([(x, middle - reach), (x, middle + reach)], 0.13, round=False)


def track(to, lanes, broad):
    """Its outline, round at both ends."""
    points = np.array(way(to, lanes))
    along_it = np.gradient(points, axis=0)
    along_it /= np.linalg.norm(along_it, axis=1)[:, None]
    aside = np.stack([-along_it[:, 1], along_it[:, 0]], 1) * broad / 2

    def end(k, sign):
        return [points[k] + sign * (aside[k] * math.cos(t) + along_it[k] * broad / 2 * math.sin(t)) for t in np.linspace(0, math.pi, 25)[1:-1]]

    return outline([*(points + aside), *end(-1, 1), *(points - aside)[::-1], *end(0, -1)])


def board(wood, inlaid, edging, to, lanes):
    """The plank is drilled first, and what is let into it leaves the holes open:
    cut through all of it at once, the bends come out torn."""
    width, height, *_ = board_of(to, lanes)
    small = [hole_at(n, lane, to, lanes) for n in range(-1, to) for lane in range(lanes)]
    home = hole_at(to, 0, to, lanes)
    thing = plank(width, height, wood, h=0.8, edge=0.12, corner=0.55, seed=to + lanes)
    z = top_of(thing)
    thing = holes(thing, small + [home], r=0.175, deep=0.4, bowl=False, lip=0.01, inside=ink('#1b120c'))
    broad = PITCH[lanes] * lanes + 0.1
    top = track(to, lanes, broad)
    for x, y in small + [home]:
        top += circle(0.17, 32).move(x, y)
    thing = inlay(thing, track(to, lanes, broad + 0.16) + track(to, lanes, broad), edging, seed=2, z=z)
    thing = inlay(thing, top, inlaid, seed=3, z=z)
    for after in (60, 90) if to == 121 else (30,):
        thing = inlay(thing, crossing(after, to, lanes), edging, seed=4, z=z, proud=0.004)
    return inlay(thing, ring(0.52, 0.11).move(*home), edging, seed=5, z=z, proud=0.004)


# ---------- the pegs: three heads, so that they are told apart without their colour ----------

PEGS = [
    ('a round knob', [(0.15, 0), (0.12, 0.2), (0.12, 0.26), (0.24, 0.36, 0.05), (0.3, 0.52, 0.12), (0.24, 0.7, 0.12), (0, 0.76)]),
    ('a flat head with a waist', [(0.13, 0), (0.13, 0.24), (0.31, 0.3, 0.03), (0.31, 0.42, 0.04), (0.17, 0.5, 0.05), (0.17, 0.56, 0.04), (0.29, 0.64, 0.03), (0.29, 0.76, 0.04), (0, 0.76)]),
    ('a pointed head', [(0.13, 0), (0.13, 0.24), (0.32, 0.3, 0.04), (0.32, 0.4, 0.04), (0.1, 0.84, 0.05), (0, 0.88)]),
]


def peg(n, material):
    return lathe(PEGS[n][1], material, seed=n)


def brighter(file, shine):
    """Polished metal mirrors a dark room, and a peg is only 19 pixels wide on a phone: it is lifted off the wood."""
    *colour, alpha = Image.open(file).convert('RGBA').split()
    lifted = [band.point([round(255 * (v / 255) ** shine) for v in range(256)]) for band in colour]
    Image.merge('RGBA', [*lifted, alpha]).save(file, quality=92, method=6)


for s in art.skins(
    walnut=dict(
        name='Walnut and Brass', from_=['cards/classic', 'tops/felt-blue'], show=['peg-0', 'hearts-5', 'peg-1'],
        colors={'table': '#264e77', 'ink': '#f8f2e4', 'mark': '#ffd76a', 'on-mark': '#2a2310', 'last': '#e9b44c', 'good': '#a6e09a', 'bad': '#ffa08f'},
        wood=walnut(), track=cherry(), edging=maple(), cloth=None, pegs=[gold(0.15), steel(0.1), glaze('#1f7f63')], shine=0.62,
    ),
    lake=dict(
        name='Lake House', from_=['cards/four-colour'], show=['peg-0', 'diamonds-5', 'peg-1'],
        colors={'table': '#e7dcc6', 'ink': '#24303a', 'mark': '#1767a8', 'on-mark': '#ffffff', 'last': '#d99a2b', 'good': '#1d7045', 'bad': '#b93328'},
        wood=painted('#f3efe4'), track=painted('#4f8aa6'), edging=painted('#24465a'), cloth=felt('#e4d8c0'), pegs=[painted('#d8432f'), painted('#f7f3e8'), painted('#f0b432')], shine=1,
    ),
):
    if s.cloth:
        s.picture('table', lambda: sheet(12, 12, s.cloth, corner=0, h=0.02), 'A cream felt: fills the screen behind the game', size=(9, 9), px=1000, quality=70)
    for to in (121, 61):
        for lanes in (2, 3):
            width, height, *_ = board_of(to, lanes)
            s.picture(f'board-{to}-{lanes}', lambda: board(s.wood, s.track, s.edging, to, lanes), f'The board to {to} with {lanes} lanes, edge to edge. Its holes are where track.ts puts them', size=(width, height), px=1160)
    for n, (head, _) in enumerate(PEGS):
        s.sprite(f'peg-{n}', lambda: peg(n, s.pegs[n]), f'A peg of player {n + 1}, with {head}, standing in its hole', size=(1, 1.3), px=74, camera='stand')
        if s.shine != 1 and s.wants(f'peg-{n}'):
            brighter(s.folder / f'peg-{n}.webp', s.shine)


# ---------- the cover ----------

def one(name, x, y, z=0.0, turn=0.0):
    """A card of a shared pack."""
    return place(sheet(1.26, 1.76, card(), corner=0.09, h=0.012, face=picture(CARDS / 'classic' / f'{name}.webp')), x, y, z, turn=turn, vary=0)


def fan(names, x, y, turn=0, spread=13, reach=3.4):
    out = []
    for n, name in enumerate(names):
        a = math.radians((n - (len(names) - 1) / 2) * spread - turn)
        out.append(one(name, x + reach * math.sin(a), y + reach * (math.cos(a) - 1), n * 0.016, -math.degrees(a)))
    return out


def pegged(x, y, turn, scale, stands):
    """The board with its pegs in it: `stands` has player, hole."""
    wood = board(walnut(), cherry(), brass(0.2), 61, 2)
    a, out = math.radians(turn), [place(wood, x, y, 0.8 * scale, turn=turn, scale=scale, vary=0)]
    metal = [brass(0.15), steel(0.1)]
    for lane, hole in stands:
        u, v = hole_at(hole, lane, 61, 2)
        out.append(place(peg(lane, metal[lane]), x + scale * (u * math.cos(a) - v * math.sin(a)), y + scale * (u * math.sin(a) + v * math.cos(a)), 0.8 * scale, scale=scale, vary=0))
    return out


def table():
    """The best hand there is: three fives and the jack, and the fourth five turned up."""
    pack = [one('back', 2.15 + (n * 7 % 5) * 0.007, -0.95 + (n * 3 % 4) * 0.007, n * 0.014, -8 + (n * 5 % 3) * 0.6) for n in range(22)]
    return [
        *pegged(0.1, 1.55, 6, 0.255, [(0, 34), (0, 43), (1, 27), (1, 38)]),
        *fan(['clubs-jack', 'hearts-5', 'spades-5', 'diamonds-5'], -0.95, -0.95, turn=4),
        *pack, one('clubs-5', 2.16, -0.94, 0.32, -8),
    ]


art.cover(table, look=(0.05, 0.42, 0.05), distance=15.6, height=52, turn=-4, lens=74, fstop=7, focus=(0, 0.3, 0.1), table=felt('#264e77'))
# Small, only the pegs and the holes can be read.
art.icon(lambda: pegged(0, 0, 0, 1, [(0, 43), (1, 41)]), look=(hole_at(42, 0, 61, 2)[0], hole_at(42, 0, 61, 2)[1] - 0.4, 1.1), distance=6.6, height=46, turn=-14, lens=85, fstop=8, table=felt('#264e77'))
