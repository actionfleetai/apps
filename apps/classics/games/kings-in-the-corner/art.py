"""Draws the pictures of Kings in the Corner: blender/run games/kings-in-the-corner/art.py [baize/* cover …] [--draft]

The cards and two of the tables are shared (kit/art). Its own are the four corners,
each a place for a card with a crown in it, the garden table, and the cover."""
import math

from cupboard import *

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards'


def crown_of(material, w, h=0.05, edge=0.012, z=0.0, seed=0):
    """The crown as a flat casting, `w` wide, its middle at 0."""
    def loop(points):
        k = w / 116
        return outline([((x - 58) * k, (45 - y) * k) for x, y in points])

    def curve(a, c, b, n=8):
        return [((1 - t) ** 2 * a[0] + 2 * t * (1 - t) * c[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * c[1] + t * t * b[1]) for t in (k / n for k in range(n + 1))]

    top = [(10, 66), (4, 27), (24, 46), (33, 18), (47, 43), (58, 11), (69, 43), (83, 18), (92, 46), (112, 27), (106, 66)]
    body = loop(top + curve((106, 66), (58, 56), (10, 66))[1:-1])
    band = loop(curve((11, 71), (58, 61), (105, 71)) + curve((104, 82), (58, 72), (12, 82)))
    k = w / 116
    balls = [place(sphere(r * k, material), (x - 58) * k, (45 - y) * k, z + h * 0.5, vary=0) for x, y, r in ((4, 23, 5), (33, 13, 5), (58, 5.5, 6), (83, 13, 5), (112, 23, 5))]
    return join(extrude(body, h, material, edge=edge, z=z, seed=seed), extrude(band, h, material, edge=edge, z=z, seed=seed), *balls)


def frame_line(w, d, width, corner, material, h, edge, z=0.0):
    """A thin rounded frame, as wide as a card."""
    return extrude(rect(w, d, corner) + rect(w - 2 * width, d - 2 * width, corner - width * 0.8), h, material, edge=edge, z=z)


def brass_corner(s):
    """Wire let into the cloth, with a crown pinned in the middle."""
    return join(frame_line(0.96, 1.36, 0.022, 0.08, s.metal, 0.012, 0.004), crown_of(s.metal, 0.52, 0.035, 0.01))


def plate_corner(s):
    """A painted wooden plate, darker than the table, so that nobody takes it for a card, with a yellow crown."""
    return join(tile(0.95, 1.35, 0.03, painted('#6fa48e'), corner=0.08, edge=0.012), crown_of(painted('#ffd45e'), 0.6, 0.05, 0.016, z=0.027))


def boards():
    """The top of a garden table: painted boards that touch, so that words are easy to read over the lines between."""
    return [place(rounded_box(1.29, 12, 0.2, 0.014, painted(shade('#a9cdbb', (n * 5 % 3 - 1) * 0.02)), seed=n, grain='y'), (n - 4) * 1.288, 0, -0.1, vary=0) for n in range(9)]


DARK = {'ink': '#f8f2e4', 'mark': '#ffd76a', 'on-mark': '#2a2310', 'last': '#e9b44c', 'good': '#a6e09a', 'bad': '#ffa08f'}
for s in art.skins(
    baize=dict(name='Card Room', from_=['cards/classic', 'tops/felt-green'], show=['corner', 'hearts-king'], colors={'table': '#256045', **DARK}, metal=brass(0.15), corner=brass_corner),
    garden=dict(
        name='Garden', from_=['cards/classic'], show=['corner', 'clubs-king'],
        colors={'table': '#a9cdbb', 'ink': '#1d3329', 'mark': '#1f5fd0', 'on-mark': '#ffffff', 'last': '#c4611f', 'good': '#176b3c', 'bad': '#a32318'}, corner=plate_corner,
    ),
    lantern=dict(name='Lantern', from_=['cards/night', 'tops/night'], show=['corner', 'spades-king'], colors={'table': '#13192c', **DARK, 'mark': '#ffcf70', 'last': '#e08a4f'}, metal=copper(0.12), corner=brass_corner),
):
    s.sprite('corner', lambda: s.corner(s), 'An empty corner, where a king goes: a place as large as a card, with a crown in it', size=(1, 1.4), px=(200, 280))
    if s.id == 'garden':
        s.picture('table', boards, 'A garden table of painted boards: fills the screen behind the game', size=(9, 9), px=1200, quality=62)


# ---------- the pictures of the game ----------


def one(name):
    """A card of the shared pack, 1 wide."""
    return sheet(1.0, 1.4, card(), corner=0.07, h=0.01, face=picture(CARDS / 'classic' / f'{name}.webp'))


def pile(names, x, y, turn=0, step=0.34):
    """Cards built down, each a little lower than the last, the way the pile looks out from the stock."""
    a = math.radians(turn)
    return [place(one(name), x + n * step * math.sin(a), y - n * step * math.cos(a), n * 0.013, turn=turn + ((n * 7) % 5 - 2) * 0.7, vary=0) for n, name in enumerate(names)]


def stock(x, y, many=20):
    return [place(one('back'), x + (n * 7 % 5) * 0.006, y + (n * 3 % 4) * 0.006, n * 0.016, turn=(n * 5 % 3) * 0.7 - 0.7, vary=0) for n in range(many)]


def table():
    """The cross in the middle of a game, and a king come to the nearest corner."""
    return [
        *stock(0, 0),
        *pile(['diamonds-9', 'spades-8', 'hearts-7'], -0.02, 2.15, 180, step=0.32),
        *pile(['clubs-6', 'hearts-5'], 1.75, 0.0, 90),
        *pile(['diamonds-jack'], -1.75, 0.0, -90),
        *pile(['spades-10'], 0.0, -1.85),
        *pile(['hearts-king'], -1.62, -1.78, -38),
        *pile(['clubs-king', 'hearts-queen', 'spades-jack'], 1.75, 1.85, 135, step=0.4),
        place(crown_of(brass(0.12), 1.0, 0.09, 0.025), 2.0, -1.9, 0, turn=28, vary=0),
    ]


art.cover(table, look=(0.0, -0.22, 0.1), distance=13.8, height=52, turn=-8, lens=78, fstop=7, focus=(-0.6, -1.5, 0.1), table=felt('#23573f'))
# Small, only one thing can be read: a king with a crown on.
art.icon(
    lambda: [*pile(['hearts-king'], 0, -0.2, 8), place(crown_of(gold(0.1), 1.24, 0.12, 0.03), 0.1, 0.62, 0.02, turn=8, vary=0)],
    look=(0.03, 0.02, 0), distance=5.3, height=70, turn=-3, lens=85, fstop=9, table=felt('#23573f'),
)
