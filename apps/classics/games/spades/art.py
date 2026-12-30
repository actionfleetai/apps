"""Draws the pictures of Spades: blender/run games/spades/art.py [blanket/* cover …] [--draft]

The cards are shared (kit/art/cards). Its own are the table, a small tied bag
that counts tricks too many, and a spade in two states: shut away until the
first spade is played, and bright from then on."""
from cupboard import *

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards'
SPADE = CARDS / 'source/classic/spades.svg'


def bag(cloth, cord, seed=0):
    """A full little sack, tied round its neck. The cloth is gathered there, and stands in folds above it."""
    # How wide at each height, and how deep the folds are.
    side = [(0.0, 0.0, 0), (0.24, 0.0, 0), (0.33, 0.04, 0.01), (0.385, 0.13, 0.01), (0.395, 0.24, 0.015), (0.36, 0.36, 0.03), (0.27, 0.47, 0.08), (0.17, 0.545, 0.16), (0.13, 0.585, 0.17), (0.135, 0.62, 0.17),
            (0.18, 0.67, 0.17), (0.225, 0.72, 0.16), (0.24, 0.745, 0.15), (0.215, 0.735, 0.15), (0.14, 0.66, 0.12), (0.0, 0.63, 0)]
    along = np.linspace(0, len(side) - 1, 76)
    r, z, fold = (np.interp(along, range(len(side)), column) for column in zip(*side))
    luck, round_ = chance('bag', seed), 120
    a = np.linspace(0, 2 * math.pi, round_, endpoint=False)
    # Folds are never all alike.
    wave = np.sin(9 * a + luck.uniform(0, 6)) * 0.65 + np.sin(5 * a + luck.uniform(0, 6)) * 0.35
    lean = 1 + 0.025 * np.sin(2 * a + luck.uniform(0, 6))
    rings = [[(R * lean[k] * (1 + f * wave[k]) * math.cos(a[k]), R * lean[k] * (1 + f * wave[k]) * math.sin(a[k]), Z + f * 0.09 * wave[k] * (Z > 0.6)) for k in range(round_)] for R, Z, f in zip(r, z, fold)]
    points = [point for ring_ in rings for point in ring_]
    row = lambda n, k: n * round_ + k % round_
    faces = [[row(n, k), row(n, k + 1), row(n + 1, k + 1), row(n + 1, k)] for n in range(len(rings) - 1) for k in range(round_)]
    body = solid(points, faces, cloth, seed=seed, smooth=80)
    return [body, *(lathe([(0.1, z_), (0.158, z_ + 0.004, 0.015), (0.165, z_ + 0.02, 0.015), (0.158, z_ + 0.036, 0.015), (0.1, z_ + 0.04)], cord, seed) for z_ in (0.555, 0.592))]


def token(body, spade, rim=0.05):
    """A round counter with a spade raised on it."""
    base = disc(0.45, 0.14, body, edge=0.045, rim=rim)
    return join(base, extrude(svg(SPADE, 0.5, 0.5), 0.05, spade, edge=0.018, z=0.1))


# ---------- the tables ----------


def blanket(across=8.4):
    """A thick wool blanket thrown over the table. Its border is so near the edge that no words lie on it."""
    band = lambda a, b, colour: extrude(rect(across - 2 * a, across - 2 * a) + rect(across - 2 * b, across - 2 * b), 0.004, felt(colour), edge=0, grain='z', spin=0)
    return [plank(across, across, felt('#2a4464'), 0.2, edge=0, corner=0, seed=3, grain='z', spin=0), band(0, 0.27, '#7f3a34'), band(0.285, 0.31, '#b98d45')]


def porch(across=8.4):
    """The boards of a porch, whitewashed so that the grain still shows."""
    boards = plank(across, across, stained('#d3dccd', coat=0.05), 0.2, edge=0, corner=0, strips=7, grain='y', seed=5)
    gaps = [extrude(rect(0.022, across).move((k - 3) * across / 7, 0), 0.002, paper('#93a093'), edge=0) for k in np.arange(0.5, 6)]
    return [boards, *gaps]


for s in art.skins(
    blanket=dict(
        name='Blanket', from_=['cards/classic'], show=['spade-open', 'spades-ace'],
        colors={'table': '#22374e', 'ink': '#f8efe0', 'mark': '#ffd76a', 'on-mark': '#2a2310', 'last': '#e9b44c', 'good': '#b9e79c', 'bad': '#ff9f86'},
        top=blanket, bag=lambda: bag(linen('#d9c49a'), leather('#7a3b22')), shut=lambda: token(walnut(), ebony()), open=lambda: token(ebony(), brass(0.1)),
    ),
    porch=dict(
        name='Porch', from_=['cards/four-colour'], show=['spade-open', 'spades-king'],
        colors={'table': '#d5dfd2', 'ink': '#1d2f2c', 'mark': '#a8330f', 'on-mark': '#ffffff', 'last': '#d99a2b', 'good': '#12603a', 'bad': '#a8231c'},
        top=porch, bag=lambda: bag(linen('#b98d57'), painted('#c2452b')), shut=lambda: token(glaze('#b9c4b8'), glaze('#93a196')), open=lambda: token(glaze('#f6f0e2'), glaze('#1f5a78')),
    ),
):
    s.sprite('bag', s.bag, 'A bag, for each trick more than was bid: 1 × 1. It is seen at 21 px', px=96, camera='stand', foot=0.17)
    s.sprite('spade-closed', s.shut, 'A dull spade, 1 × 1: no spade was played yet, so none may be led. It is seen at 34 px', px=128)
    s.sprite('spade-open', s.open, 'The same spade, bright: spades may be led', px=128)
    s.picture('table', s.top, 'The table under everything. A tall screen shows its middle, a wide one all but its upper and lower edge', size=(8, 8), quality=62)


# ---------- the pictures of the game ----------


def one(name):
    """A card of the shared pack."""
    return sheet(1.26, 1.76, card(), corner=0.09, h=0.012, face=picture(CARDS / 'classic' / f'{name}.webp'))


def lie(name, x, y, turn, z=0.0):
    return place(one(name), x, y, z, turn=turn, vary=0)


def sack(x, y, turn, seed, scale=1.0):
    return [place(part, x, y, 0, turn=turn, scale=scale, vary=0) for part in bag(linen('#d9c49a'), leather('#7a3b22'), seed=seed)]


def scene():
    """The ace of spades takes a trick of hearts, and two bags stand by to say that it was one too many."""
    return [
        *blanket(16),
        lie('hearts-king', -0.75, 1.15, 14), lie('hearts-10', 0.72, 1.2, -12, 0.014), lie('hearts-4', -1.35, -0.05, 38, 0.028),
        lie('spades-ace', 0.12, -0.3, -5, 0.045),
        *sack(2.15, 1.35, 10, 1, 1.25), *sack(1.75, 0.25, 40, 2, 1.1),
        place(token(ebony(), brass(0.1)), -1.75, -1.05, 0.02, turn=12, scale=1.05),
    ]


art.cover(scene, look=(0.05, 0.42, 0.1), distance=11.4, height=44, turn=-8, lens=76, fstop=5, focus=(0.1, -0.3, 0.05), power=1.12)
art.icon(
    lambda: [*blanket(16), lie('hearts-king', -0.42, 0.35, 17), lie('spades-ace', 0.22, 0.2, -8, 0.016), *sack(-0.62, -0.62, 10, 1, 0.95)],
    look=(-0.02, 0.05, 0.1), distance=6.2, height=56, turn=-5, lens=85, fstop=8,
)
