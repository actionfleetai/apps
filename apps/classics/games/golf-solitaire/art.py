"""Draws the pictures of Golf Solitaire: blender/run games/golf-solitaire/art.py [fairway/* cover …] [--draft]

The cards are shared (kit/art/cards). Its own are the ground, mown grass or raked
sand, and the pins of the scorecard. A pin tells how a hole went by how high its
flag flies, so nobody needs the colours: at the top for less than par, half way
for par, at the foot for more."""
from cupboard import *

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards'


# ---------- the ground ----------


def turf(across, deep, colour, lean, seed=0, blades=5200, high=0.07):
    """A square of cut grass, blade by blade. `lean` is which way the mower went: towards the light it is pale, away from it dark."""
    luck = chance('turf', seed)
    n = int(across * deep * blades)
    foot = np.column_stack([luck.uniform(-across / 2, across / 2, n), luck.uniform(-deep / 2, deep / 2, n), np.zeros(n)])
    way = luck.uniform(0, 2 * math.pi, n)
    side = np.column_stack([np.cos(way), np.sin(way), np.zeros(n)]) * luck.uniform(0.009, 0.016, n)[:, None]
    tip = foot + np.column_stack([luck.normal(0, 0.028, n), lean * 0.045 + luck.normal(0, 0.028, n), high * luck.uniform(0.6, 1.0, n)])
    points = np.stack([foot - side, foot + side, tip], 1).reshape(-1, 3)
    return solid(points, np.arange(3 * n).reshape(-1, 3), paper(colour), seed=seed, smooth=5, name='turf')


def fairway(across, deep, colour, stripe=2.0, tile=2.0, light=0.1, dark=-0.16):
    """Stripes from the bottom to the top. Beyond the first two, copies."""
    earth = plank(across, deep, felt(shade(colour, -0.3)), 0.2, edge=0, corner=0)
    kinds = [[turf(stripe, tile, shade(colour, by), lean, seed=f'{lean}/{k}') for k in range(2)] for by, lean in ((light, 1), (dark, -1))]
    out = [place(earth, 0, 0, -0.2)]
    cols, rows = math.ceil(across / stripe / 2), math.ceil(deep / tile / 2)
    for c in range(-cols, cols + 1):
        for r in range(-rows, rows + 1):
            out.append(place(kinds[c % 2][(r + c) % 2], c * stripe, r * tile, 0, vary=0))
    return out


def raked(size, colour, points=620):
    """Sand with the lines of a rake in it, swept round in a long bow."""
    luck = chance('sand')
    ax = np.linspace(-size / 2, size / 2, points)
    x, y = np.meshgrid(ax, ax)
    # From a far centre the lines are nearly straight, and never quite.
    far = np.hypot(x + size * 0.95, y + size * 0.75) + 0.05 * np.sin(x * 1.3 + y * 0.7) + 0.02 * np.sin(y * 3.1 - x * 2.3)
    z = 0.017 * np.sin(far * 2 * math.pi / 0.3) + 0.006 * np.sin(far * 2 * math.pi / 0.1)
    z = z + luck.normal(0, 0.0022, z.shape)
    n = np.arange(points * points).reshape(points, points)
    faces = np.stack([n[:-1, :-1], n[:-1, 1:], n[1:, 1:], n[1:, :-1]], -1).reshape(-1, 4)
    return solid(np.column_stack([x.ravel(), y.ravel(), z.ravel()]), faces, card(colour), smooth=180, name='sand')


# ---------- the pins ----------


def pennant(long, high, material, tail=0.0, wave=0.05, seed=0):
    """A flag in a light wind, flying to the right from x = 0, its middle at z = 0. `tail` cuts a notch in its end."""
    n, m = 40, 12
    points = []
    for t in (-0.008, 0.008):
        for k in range(n + 1):
            for j in range(m + 1):
                u, v = k / n, j / m * 2 - 1
                x = long * u * (1 - tail * (1 - abs(v)) * u)
                points.append((x, wave * math.sin(u * 5.4 + 0.4) * u ** 0.6 + t, v * high / 2 * (1 - u * (0.35 if tail else 0.86)) - 0.05 * u * u))
    at_ = lambda t, k, j: t * (n + 1) * (m + 1) + k * (m + 1) + j
    faces = [[at_(t, k, j), at_(t, k + 1, j), at_(t, k + 1, j + 1), at_(t, k, j + 1)][:: 1 if not t else -1] for t in (0, 1) for k in range(n) for j in range(m)]
    rim = [(k, 0) for k in range(n)] + [(n, j) for j in range(m)] + [(k, m) for k in range(n, 0, -1)] + [(0, j) for j in range(m, 0, -1)]
    faces += [[at_(1, *a), at_(1, *b), at_(0, *b), at_(0, *a)] for a, b in zip(rim, rim[1:] + rim[:1])]
    return solid(points, faces, material, seed=seed, smooth=60, name='pennant')


def pin(pole, flag, up, x=0.0, y=0.0, tall=1.0, thick=0.036, knob=None, **more):
    """A pole with its flag; `up` is how high the flag's middle is."""
    r = thick
    rod = lathe([(r, 0), (r, tall - 0.02), (r * 0.6, tall, 0.01), (0, tall)], pole)
    cloth = pennant(material=flag, **{'long': 0.62, 'high': 0.46, **more})
    return [place(rod, x, y), place(sphere(r * 1.6, knob or pole), x, y, tall - r), place(cloth, x + r * 0.6, y, up)]


def cup(rim, dark):
    """A hole with nobody at it yet."""
    return [extrude(ring(0.3, 0.075), 0.05, rim, edge=0.02), disc(0.25, 0.012, dark, edge=0)]


def ball(x, y, r=0.24):
    """A white ball with its dimples, 0.24 of a card's width to its middle."""
    n, m = 240, 480
    a, b = np.meshgrid(np.linspace(0.001, math.pi - 0.001, n), np.linspace(0, 2 * math.pi, m, endpoint=False), indexing='ij')
    way = np.stack([np.sin(a) * np.cos(b), np.sin(a) * np.sin(b), np.cos(a)], -1).reshape(-1, 3)
    k = np.arange(300) + 0.5
    up, round_ = np.arccos(1 - 2 * k / 300), math.pi * (1 + 5 ** 0.5) * k
    dimples = np.stack([np.sin(up) * np.cos(round_), np.sin(up) * np.sin(round_), np.cos(up)], -1)
    near = np.arccos(np.clip((way @ dimples.T).max(1), -1, 1)) / 0.095
    out = way * (r * (1 - 0.03 * np.clip(1 - near ** 2, 0, 1)))[:, None]
    i = np.arange(n * m).reshape(n, m)
    faces = np.stack([i[:-1], i[1:], np.roll(i[1:], -1, 1), np.roll(i[:-1], -1, 1)], -1).reshape(-1, 4)
    return place(solid(out, faces, glaze('#fbfaf5'), smooth=180, name='ball'), x, y, r + 0.03, turn=20, tilt=25)


def lie(name, x, y, k=0, turn=0.0):
    """A card on the grass, `k` cards up."""
    return place(sheet(1.6, 2.24, card(), 0.1, 0.02, face=picture(CARDS / f'classic/{name}.webp')), x, y, 0.075 + k * 0.026, turn=turn)


def green(x, y):
    """The hole with its flag, on a striped fairway."""
    ground = fairway(28, 34, '#76bb5c', stripe=2.6, light=0.06, dark=-0.04)
    hole = [place(thing, x, y, 0.075) for thing in (disc(0.36, 0.012, ink('#0e0c09'), edge=0), extrude(ring(0.4, 0.05), 0.03, painted('#f6f3ea'), edge=0.012))]
    return [ground, hole, pin(painted('#f6f3ea'), painted('#ff4a30'), 2.1, x=x, y=y, tall=2.7, thick=0.05, knob=painted('#d5392b'), long=1.22, high=0.88, tail=0.3, wave=0.12)]


def scene():
    """A column of cards on the grass, in order down to the ace, beside the hole."""
    column = [lie(name, -1.4 + 0.06 * k, 1.75 - 0.72 * k, k, 9 + turn) for k, (name, turn) in enumerate((('clubs-5', 0), ('hearts-4', 1.6), ('spades-3', -1), ('diamonds-2', 1), ('spades-ace', -0.6)))]
    return [column, green(1.15, 0.55), ball(0.9, -0.95)]


def small_scene():
    return [lie('hearts-ace', -0.45, -0.2, turn=10), green(0.75, 0.95), ball(1.0, -0.75, 0.3)]


STANDS = dict(camera='stand', size=(1, 1), foot=0.12, px=112)
PINS = dict(now=('pin-now', 'The hole being played: a flag with a notch, at the top of its pin, 1 × 1. Its foot is at the lower edge. It is seen at 24 to 34 px', 0.74),
            under=('pin-under', 'A hole in less than par: a pennant at the top of its pin, 1 × 1', 0.76),
            level=('pin-par', 'A hole in par: a pennant half way up its pin, 1 × 1', 0.5),
            over=('pin-over', 'A hole in more than par: a pennant at the foot of its pin, 1 × 1', 0.24))

if __name__ == '__main__':
    for s in art.skins(
        fairway=dict(
            name='Fairway', from_=['cards/classic'], show=['pin-now', 'hearts-queen', 'back'],
            colors={'table': '#2f5f27', 'ink': '#f6f5e6', 'sign': '#f7f1e0', 'on-sign': '#23301f', 'mark': '#ffd76a', 'last': '#e9b44c', 'good': '#d3f0a4', 'bad': '#ffc2ae'},
            pole=painted('#f6f3ea'), knob=painted('#d5392b'), rim=painted('#f6f3ea'),
            flags=dict(now='#d5392b', under='#f4bd2f', level='#ffffff', over='#3d6fb0'),
            top=lambda: fairway(18, 18, '#6fb455', stripe=2.9), wide=15,
        ),
        bunker=dict(
            name='Bunker', from_=['cards/four-colour'], show=['pin-now', 'spades-ace', 'back'],
            colors={'table': '#e8d8b0', 'ink': '#33271a', 'sign': '#3b3b3a', 'on-sign': '#fbf3e2', 'mark': '#b3341f', 'last': '#c2702a', 'good': '#2d6638', 'bad': '#a32a1c'},
            pole=cherry(0.2), knob=brass(0.1), rim=cherry(0.2),
            flags=dict(now='#c93a24', under='#e2951d', level='#2f7f86', over='#5a4c6e'),
            top=lambda: raked(8.2, '#e9d6b0'), wide=8,
        ),
    ):
        for how, (name, about, up) in PINS.items():
            more = dict(tail=0.34, high=0.5, long=0.68) if how == 'now' else {}
            s.sprite(name, lambda: pin(s.pole, felt(s.flags[how]), up, x=-0.27, knob=s.knob, **more), about, **STANDS)
        s.sprite('cup', lambda: cup(s.rim, ink('#17130f')), 'A hole still to come: a cup in the ground, 1 × 1', **STANDS)
        s.picture('table', s.top, 'The ground under everything, from above. A tall screen shows its middle, a wide one all but its upper and lower edge', size=(s.wide, s.wide), px=900, quality=50)
    art.cover(scene, look=(0.0, 0.2, 0.7), distance=16, height=36, turn=-6, light=42, fstop=9, focus=(-0.5, -0.8, 0.1), power=1.0, quality=80)
    art.icon(small_scene, look=(0.5, 0.3, 0.9), distance=9.3, height=34, turn=-6, light=42, fstop=12, focus=(0.4, 0, 0.4), power=1.05)
