"""Draws the pictures of Crazy Eights: blender/run games/crazy-eights/art.py [baize/* cover …] [--draft]

The cards and the baize are shared (kit/art/cards, kit/art/tops). Its own are the
four suit markers, which lie on a wild card to say what it stands for, the checked
cloth of the picnic, and the cover."""
import math

import numpy as np
from PIL import Image

from cupboard import *
from workshop.skins import save

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards'
SUITS = ['clubs', 'diamonds', 'hearts', 'spades']
# The ground and the suit of a marker, for the pack on the cover too.
LOOKS = {'clubs': ('#f6f0df', '#1d1c20'), 'diamonds': ('#f6f0df', '#c0282b'), 'hearts': ('#f6f0df', '#c0282b'), 'spades': ('#f6f0df', '#1d1c20')}


def shape(suit, pack):
    return svg(CARDS / 'source' / pack / f'{suit}.svg', 0.5, 0.5)


def badge(mark, ground, colour, seed=0):
    """A brass rim round an enamel ground, with the mark raised on it in another enamel."""
    face = disc(0.375, 0.1, enamel(ground), edge=0.01, seed=seed)
    rim = lathe([(0.36, 0.0), (0.455, 0.0, 0.03), (0.455, 0.125, 0.035), (0.375, 0.125, 0.02), (0.365, 0.09)], brass(0.2), seed)
    return join(face, rim, extrude(mark, 0.05, enamel(colour), edge=0.014, z=0.085, seed=seed))


def counter(mark, ground, colour, seed=0):
    """A fat wooden counter from a toy box, painted, with the mark let into it."""
    body = disc(0.455, 0.17, painted(ground), edge=0.07, rim=0.05, dish=0.02, seed=seed)
    return join(body, extrude(mark, 0.04, painted(colour), edge=0.013, z=0.132, seed=seed))


def cloth(ground, check, px=1200, checks=13, thread=3):
    """Checked cotton, as it is woven: coloured threads and plain ones, both ways, over and under."""
    rng = np.random.default_rng(8)
    rgb = [np.array([int(c[n:n + 2], 16) / 255 for n in (1, 3, 5)]) for c in (ground, check)]
    at = np.arange(px)
    dyed = (at * checks * 2 // px % 2)[:, None]
    # No two threads took the dye alike.
    warp, weft = (rgb[0] + (rgb[1] - rgb[0]) * dyed * (0.92 + 0.16 * rng.random(px // thread + 1)[at // thread, None]) - 0.03 * rng.random(px // thread + 1)[at // thread, None] for _ in range(2))
    over = ((at[:, None] // thread + at // thread) % 2)[..., None]
    woven = np.where(over, warp[None, :], weft[:, None])
    y, x = np.mgrid[0:1:px * 1j, 0:1:px * 1j]
    light = 1.04 - 0.16 * np.clip(np.hypot(x - 0.3, y - 0.25), 0, 1) ** 1.5
    # From where the players sit a thread is hardly seen.
    even = np.asarray(Image.fromarray((np.clip(woven, 0, 1) * 255).astype('uint8')).resize((px // 3, px // 3), Image.BOX).resize((px, px), Image.BICUBIC)) / 255
    return (woven * 0.12 + even * 0.88) * light[..., None]


for s in art.skins(
    baize=dict(
        name='Green Baize', from_=['cards/classic', 'tops/felt-green'], show=['suit-hearts', 'spades-8'],
        colors={'table': '#256045', 'ink': '#f6f1e3', 'mark': '#ffd76a', 'on-mark': '#2a2310', 'last': '#e9b44c', 'good': '#b5e59a', 'bad': '#f0705a', 'on-bad': '#2a0f0a'},
        marker=badge, pack='classic', looks=LOOKS,
    ),
    midnight=dict(
        name='Midnight', from_=['cards/night', 'tops/felt-wine'], show=['suit-spades', 'hearts-8'],
        colors={'table': '#6f2735', 'ink': '#f8ecd9', 'mark': '#f0c66b', 'on-mark': '#2b1c0c', 'last': '#d9a64a', 'good': '#b9dba2', 'bad': '#f5846a', 'on-bad': '#2b0f0c'},
        marker=badge, pack='night', looks={'clubs': ('#1b2750', '#f7ecd4'), 'diamonds': ('#1b2750', '#f47a5c'), 'hearts': ('#1b2750', '#f47a5c'), 'spades': ('#1b2750', '#f7ecd4')},
    ),
    picnic=dict(
        name='Picnic', from_=['cards/four-colour'], show=['suit-clubs', 'diamonds-8'],
        colors={'table': '#eddcc0', 'ink': '#2c2620', 'mark': '#1f6fd0', 'on-mark': '#ffffff', 'last': '#d99a2b', 'good': '#1d7a45', 'bad': '#c8352f', 'on-bad': '#ffffff'},
        marker=counter, cloth=('#f6ead3', '#e8ad93'), pack='four-colour', looks={'clubs': ('#1f9d57', '#ffffff'), 'diamonds': ('#2272e4', '#ffffff'), 'hearts': ('#e4323f', '#ffffff'), 'spades': ('#25242c', '#ffffff')},
    ),
):
    for n, suit in enumerate(SUITS):
        s.sprite(f'suit-{suit}', lambda: s.marker(shape(suit, s.pack), *s.looks[suit], seed=n), f'The marker for {suit}: a round counter with the suit on it. It lies on a wild card, and says which suit to follow', px=160)
    if 'cloth' in s.stuff:
        s.file('table', 'A checked picnic cloth: fills the screen behind the game, lit from the top left', (1200, 1200))
        if s.wants('table'):
            save(cloth(*s.cloth), s.folder / 'table.webp', 60)


# ---------- the pictures of the game ----------


def one(name):
    """A card of a shared pack."""
    return sheet(1.26, 1.76, card(), corner=0.09, h=0.012, face=picture(CARDS / 'classic' / f'{name}.webp'))


def fan(cards, x, y, spread, reach=3.4, turn=0, z=0.0):
    """Cards as they lie when a hand puts them down: turned about a point below them."""
    out = []
    for n, name in enumerate(cards):
        a = (n - (len(cards) - 1) / 2) * spread - turn
        out.append(place(one(name), x + reach * math.sin(math.radians(a)), y + reach * (math.cos(math.radians(a)) - 1), z + n * 0.016, turn=-a, vary=0))
    return out


def stock(x, y, many, turn):
    return [place(one('back'), x + (n * 7 % 5) * 0.007, y + (n * 3 % 4) * 0.007, n * 0.02, turn=turn + (n * 5 % 3) * 0.6, vary=0) for n in range(many)]


def marker(suit, x, y, turn=0):
    return place(badge(shape(suit, 'classic'), *LOOKS[suit]), x, y, 0, turn=turn, vary=0)


def table():
    """Four eights on the baize, the markers they ask for, and the pack behind them."""
    return [
        *stock(-1.75, 2.35, 26, 12),
        *fan(['clubs-8', 'diamonds-8', 'spades-8', 'hearts-8'], 0, 0, 17, turn=3),
        marker('hearts', 0.35, 1.95, turn=-8), marker('spades', 1.42, 2.1, turn=10), marker('diamonds', 0.95, 2.95, turn=14), marker('clubs', 2.05, 2.98, turn=-12),
    ]


# The window is well to the front: from behind it shines on the cards, and their print goes grey.
art.cover(table, look=(-0.1, 0.7, 0.1), distance=13.5, height=52, turn=-6, lens=78, fstop=5, focus=(0.3, 0.2, 0.1), light=52, table=felt('#23523f'))
# Small, only one thing can be read: an eight, on a marker as big as a card.
art.icon(
    lambda: [*fan(['clubs-ace', 'hearts-queen', 'spades-king'], 0, 0.62, 27, reach=2.2), place(badge(letter('8', 0.5), *LOOKS['hearts']), 0, -0.42, 0.06, scale=1.75, vary=0)],
    look=(0, 0.02, 0), distance=6.4, height=66, turn=-4, lens=85, fstop=8, light=52, table=felt('#23523f'),
)
