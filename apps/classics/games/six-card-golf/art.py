"""Draws the pictures of Card Golf: blender/run games/six-card-golf/art.py [fairway/* cover …] [--draft]

The cards are shared (kit/art/cards). Its own are the flag of the hole, the
marker that lies on cards that cancel each other, the tables, and the cover."""
from cupboard import *

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards'


def pennant(cloth, high, z=0.0, wide=0.64, lean=90):
    """A small flag that stands out from its stick, turned a little to the light. The more it leans back, the more light it has."""
    shape = outline([(0, -0.21), (wide, -0.012), (wide, 0.012), (0, 0.21)])
    return [place(slab(shape, 0.014, cloth, edge=0.004), 0.02, 0, z + high - 0.21, turn=-12, tilt=lean, vary=0)]


def stick(material, high, r=0.026):
    return lathe([(0, 0), (r, 0), (r, high), (r * 1.7, high + 0.02, 0.01), (r * 1.7, high + 0.07, 0.02), (0, high + 0.09)], material)


def green(cloth, rim):
    """A round putting green with a cup in it."""
    return [join(holes(disc(0.46, 0.07, cloth, edge=0.03), [(0, 0)], 0.09, 0.05), lathe([(0.085, 0.045), (0.105, 0.045), (0.105, 0.077, 0.005), (0.085, 0.077)], rim))]


def castle(sand):
    """What a bucket leaves on the beach."""
    parts = [lathe([(0, 0), (0.42, 0, 0.02), (0.33, 0.4, 0.02), (0.27, 0.42), (0.27, 0.36), (0, 0.36)], sand)]
    for k in range(7):
        a = math.radians(360 / 7 * k + 12)
        parts.append(place(rounded_box(0.13, 0.1, 0.13, 0.02, sand), 0.295 * math.cos(a), 0.295 * math.sin(a), 0.39, turn=360 / 7 * k + 102))
    return parts


def marker(metal, face, dark):
    """The coin that marks where a ball lay: here it says that these cards count nothing. Bright in its middle, for bare metal is dull seen from above."""
    middle = inlay(disc(0.365, 0.05, enamel(face), edge=0.01), letter('0', 0.5, 'sans').bolder(0.022), ink(dark))
    return join(coin(0.44, 0.1, metal, rim=0.06), place(middle, 0, 0, 0.055, vary=0))


def shell(colour, dark):
    return inlay(disc(0.44, 0.14, glaze(colour), edge=0.06), letter('0', 0.44, 'sans').bolder(0.02), ink(dark))


def mown(light, dark, wide=2.1, fine=1.0):
    """Grass cut to and fro: the same cloth, brushed one way and then the other. `fine` makes its nap smaller."""
    many = round(13.65 / wide)
    return [place(plank(wide / fine, 30 / fine, felt(light if k % 2 else dark), 0.2 / fine, edge=0, corner=0, seed=3), (k - many) * wide * math.cos(math.radians(24)), (k - many) * wide * math.sin(math.radians(24)), 0, turn=24, scale=fine, vary=0) for k in range(2 * many + 1)]


def boards(woods, wide=1.45):
    """A table of long boards, each from another tree."""
    return [place(plank(wide - 0.03, 14, woods[k % len(woods)], 0.2, edge=0.02, corner=0, seed=k + 4, grain='y'), (k - 4) * wide, 0, 0, vary=0) for k in range(9)]


for s in art.skins(
    fairway=dict(
        name='Fairway', from_=['cards/classic'], show=['flag', 'hearts-queen', 'back'],
        colors={'table': '#2a6145', 'ink': '#f8f4e6', 'mark': '#ffd76a', 'on-mark': '#2a2310', 'last': '#f0b64c', 'good': '#c2efa6', 'bad': '#ffb09c', 'face': '#fdf8ea', 'black': '#1e1d22', 'red': '#bd2a2c'},
        flag=lambda: [*green(felt('#4f9a5b'), painted('#f6f1e4')), place(stick(painted('#f8f4e8'), 1.12), 0, 0, 0.03), *pennant(painted('#ff6448'), 1.12, lean=112)],
        marker=lambda: marker(brass(0.05), '#fff6dc', '#2b2016'), top=lambda: mown('#317250', '#265d42', 1.05, 0.4),
    ),
    clubhouse=dict(
        name='Clubhouse', from_=['cards/night'], show=['flag', 'spades-king', 'back'],
        colors={'table': '#43291f', 'ink': '#f8ecd9', 'mark': '#f2c96e', 'on-mark': '#2b1c0c', 'last': '#e0a94c', 'good': '#c3e2a4', 'bad': '#ffa58c', 'face': '#1a2446', 'black': '#f7ecd4', 'red': '#ff8a6c'},
        flag=lambda: [*green(felt('#3d7a5c'), gold()), place(stick(brass(0.1), 1.12), 0, 0, 0.03), *pennant(painted('#ffffff'), 1.12, lean=112)],
        marker=lambda: marker(gold(), '#fff1cf', '#1a2446'), top=lambda: boards([stained('#50301f'), stained('#4a2c1d'), stained('#553423')]),
    ),
    seaside=dict(
        name='Seaside', from_=['cards/four-colour'], show=['flag', 'diamonds-king', 'back'],
        colors={'table': '#ecd9b2', 'ink': '#2b2620', 'mark': '#1763c4', 'on-mark': '#ffffff', 'last': '#c26a10', 'good': '#1c6e3d', 'bad': '#b3261e', 'face': '#fffefa', 'black': '#25242c', 'red': '#d92c39'},
        flag=lambda: [*castle(sandstone('#dcb877')), place(stick(painted('#f8f4e8'), 1.0), 0, 0, 0.2), *pennant(painted('#4c9bff'), 1.0, z=0.2, lean=112)],
        marker=lambda: shell('#ffffff', '#2272e4'), top=lambda: boards([stained('#ecdab6'), stained('#e8d4ad'), stained('#efdfbf')]),
    ),
):
    s.sprite('flag', lambda: s.flag(), 'The flag of the hole, seen from across. It stands between the two piles', size=(1.3, 1.6), px=150, camera='stand', foot=0.36, middle=(0.12, 0))
    s.sprite('marker', lambda: s.marker(), 'The marker on cards that cancel each other: they count 0. It is seen as small as 18 points', px=112)
    s.picture('table', lambda: s.top(), 'What the cards lie on: fills the screen behind the game, lit from the top left', size=(11.6, 11.6), px=1200, quality=66)


# ---------- the pictures of the game ----------


def ball(r=0.33):
    """A golf ball, with its dimples pressed in."""
    thing = sphere(r, glaze('#fbf9f2'))
    co = np.empty(len(thing.data.vertices) * 3, 'f')
    thing.data.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3) - (0, 0, r)
    n = np.arange(150) + 0.5
    up, a = 1 - 2 * n / 150, math.pi * (1 + 5**0.5) * n
    flat = np.sqrt(1 - up * up)
    spots = np.stack([flat * np.cos(a), flat * np.sin(a), up], 1)
    near = np.arccos(np.clip((co / r) @ spots.T, -1, 1)).min(1)
    co *= (1 - 0.035 * np.clip(1 - (near / 0.125) ** 2, 0, 1))[:, None]
    thing.data.vertices.foreach_set('co', (co + (0, 0, r)).astype('f').ravel())
    return thing


def one(name, x, y, z=0.0, turn=0.0):
    """A card of the shared pack."""
    return place(sheet(1.26, 1.76, card(), corner=0.09, h=0.014, face=picture(CARDS / 'classic' / f'{name}.webp')), x, y, z, turn=turn, vary=0)


def pin(x, y, scale):
    """The flag in its cup, as large as it looks best."""
    cloth = painted('#ff5b42')
    whole = [*green(felt('#5aa564'), painted('#f6f1e4')), place(stick(painted('#f8f4e8'), 1.12), 0, 0, 0.03), *pennant(cloth, 1.12, lean=125)]
    out = []
    for part in whole:
        copy = place(part, x + part.location.x * scale, y + part.location.y * scale, part.location.z * scale, scale=scale, vary=0)
        copy.rotation_euler = part.rotation_euler
        out.append(copy)
    return out


def table():
    """Two queens that cancel, a hand half turned up, and the flag behind it."""
    rows = [['hearts-queen', 'back', 'clubs-ace'], ['spades-queen', 'diamonds-king', 'back']]
    tilt = [[1.2, -1.0, 0.8], [-1.4, 0.9, -0.6]]
    return [
        *mown('#2f6c4c', '#26593f'),
        *[one(name, (col - 1) * 1.42, 0.98 - row * 1.96, 0, tilt[row][col]) for row, line in enumerate(rows) for col, name in enumerate(line)],
        place(marker(brass(0.05), '#fff6dc', '#2b2016'), -1.42, 0.0, 0.015, turn=-7, scale=1.05, vary=0),
        *pin(1.0, 3.0, 1.5),
        *[one('back', -1.6 + (n * 7 % 5) * 0.007, 3.3 + (n * 3 % 4) * 0.007, n * 0.02, 9 + (n * 5 % 3) * 0.6) for n in range(24)],
        place(ball(), 2.5, 2.35, 0, turn=20, vary=0),
    ]


art.cover(table, look=(0.1, 1.22, 0.1), distance=16.4, height=48, turn=-7, lens=72, fstop=6, focus=(-0.6, 0.0, 0.1), table=felt('#2a6145'))
# Small, only one thing can be read: a pair of queens, and the flag.
art.icon(
    lambda: [*mown('#2f6c4c', '#26593f'), one('spades-queen', -0.55, -0.1, 0, 9), one('hearts-queen', 0.42, -0.25, 0.02, -8), *pin(-0.1, 1.4, 1.4)],
    look=(0.0, 1.03, 0.05), distance=8.8, height=44, turn=-4, lens=85, fstop=9, table=felt('#2a6145'),
)
