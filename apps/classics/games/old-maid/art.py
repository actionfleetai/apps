"""Draws the pictures of Old Maid: blender/run games/old-maid/art.py [parlour/* cover …] [--draft]

The cards are shared (kit/art/cards). Its own are the tray that the pairs are
laid in, two table cloths, the brooch that marks the odd card (a sock without its partner), and
the cover."""
import math

from cupboard import *

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards'

SOCK = 'M7.4 2 H15.2 V11.2 C15.2 12.7 15.9 13.6 17.1 14.3 L20.4 16.2 C23.4 18 22.5 22.3 18.9 22.3 H14.6 C13 22.3 11.7 21.9 10.5 20.9 L8.9 19.5 C7.9 18.6 7.4 17.5 7.4 16.2 Z'


def sock(wool, trim, base=0.0, size=0.6, coat=enamel):
    """The sock, with a cuff, two stripes and a toe in another colour."""
    body = svg(SOCK, size)
    u = size / 20.3
    band = lambda y, high, wide=8.6: rect(wide * u, high * u, 0.4 * u).move(-3.4 * u, (12.15 - y) * u)
    toe = circle(2.9 * u).move(4.9 * u, -6.95 * u)
    return join(
        extrude(body, 0.05, coat(wool), edge=0.014, z=base),
        extrude(band(3.2, 3.2, 9.2), 0.07, coat(trim), edge=0.014, z=base),
        extrude(band(7.6, 1.5, 7.9), 0.058, coat(trim), edge=0.008, z=base),
        extrude(band(10.4, 1.5, 7.9), 0.058, coat(trim), edge=0.008, z=base),
        extrude(toe, 0.058, coat(trim), edge=0.012, z=base),
    )


def brooch(ground, wool, trim, metal, coat=enamel):
    face = disc(0.385, 0.1, coat(ground), edge=0.01)
    rim = lathe([(0.37, 0.0), (0.47, 0.0, 0.03), (0.47, 0.13, 0.035), (0.385, 0.13, 0.02), (0.375, 0.09)], metal)
    return join(face, rim, sock(wool, trim, 0.09, 0.54, coat))


def cloth(ground, mark, colour):
    """A table cloth with a small mark strewn over it, hardly to be seen: words are read on it."""
    marks = [mark.move(0.8 * i + 0.4 * (j % 2), 0.7 * j) for j in range(-6, 7) for i in range(-6, 6)]
    return inlay(sheet(9, 9, ground, corner=0), sum(marks[1:], marks[0]), colour)


for s in art.skins(
    parlour=dict(
        name='Parlour', from_=['cards/classic', 'tops/felt-wine'], show=['odd', 'spades-queen'],
        colors={'table': '#6f2735', 'ink': '#fbf0dd', 'mark': '#ffd27a', 'on-mark': '#2c1a0c', 'last': '#e9b44c', 'good': '#c5e6a0', 'bad': '#ffa48c'},
        wood=walnut(), lining=felt('#2f5a4a'), brooch=lambda: brooch('#f4ead2', '#b92f36', '#234a78', brass(0.2)), top=None,
    ),
    night=dict(
        name='Night', from_=['cards/night'], show=['odd', 'spades-queen'],
        colors={'table': '#1d4a4c', 'ink': '#f7ecd4', 'mark': '#f2c96c', 'on-mark': '#241a08', 'last': '#d9a64a', 'good': '#b9e0a8', 'bad': '#ff9d85'},
        wood=ebony(), lining=felt('#5d2c49'), brooch=lambda: brooch('#1b2750', '#f47a5c', '#f7ecd4', brass(0.35)),
        top=lambda: cloth(painted('#1d4a4c'), star(4, 0.13, 0.055), painted('#3d7776')),
    ),
    toybox=dict(
        name='Toy Box', from_=['cards/four-colour'], show=['odd', 'hearts-queen'],
        colors={'table': '#bfe0d6', 'ink': '#1f2e33', 'mark': '#c22f55', 'on-mark': '#ffffff', 'last': '#d99a2b', 'good': '#176a3c', 'bad': '#b02a26'},
        wood=painted('#e5484d'), lining=painted('#fff3d9'), brooch=lambda: brooch('#ffffff', '#2272e4', '#ffc93c', painted('#ffc93c'), painted),
        top=lambda: cloth(painted('#bfe0d6'), circle(0.12), painted('#cfeae2')),
    ),
):
    s.sprite('odd', s.brooch, 'The marker for the odd card: a round brooch with a single sock on it. It lies on a corner of the card', px=160)
    s.sprite('tray', lambda: tray(3.0, 2.05, s.wood, 0.22, 0.17, s.lining, corner=0.3), 'The tray that pairs are laid in, seen from above, lined with cloth', size=(3.6, 2.65), px=150, samples=40, quality=80)
    if s.top:
        s.picture('table', s.top, 'The table under everything. Words are read on it, so keep it calm. A tall screen shows its middle', size=(8, 8), px=1000, quality=88)


# ---------- the pictures of the game ----------


def one(name):
    """A card of a shared pack."""
    return sheet(1.26, 1.76, card(), corner=0.09, h=0.012, face=picture(CARDS / 'classic' / f'{name}.webp'))


def fan(names, x, y, spread, reach, z=0.0, gap=None):
    """Cards turned about a point below them. `gap` is one that somebody pulls out."""
    out = []
    for n, name in enumerate(names):
        a = (n - (len(names) - 1) / 2) * spread
        r = reach + (0.62 if n == gap else 0)
        out.append(place(one(name), x + r * math.sin(math.radians(a)), y + r * math.cos(math.radians(a)) - reach, z + n * 0.016, turn=-a, vary=0))
    return out


CLOTH = felt('#6a2936')


def table():
    """A fan of backs, one of them pulled out; and the queen that nobody wants, with her brooch."""
    return [
        *fan(['back'] * 7, -0.1, 1.75, 10, 4.4, gap=4),
        place(one('diamonds-7'), -2.15, -0.75, 0, turn=12, vary=0), place(one('spades-7'), -1.5, -0.88, 0.016, turn=-4, vary=0),
        place(one('spades-queen'), 0.55, -0.85, 0, turn=-7, vary=0),
        place(brooch('#f4ead2', '#b92f36', '#234a78', brass(0.2)), 1.12, -1.55, 0.02, turn=-8, scale=0.92, vary=0),
    ]


art.cover(table, look=(-0.15, 0.4, 0.1), distance=13.4, height=54, turn=-5, lens=78, fstop=5.6, focus=(0.5, -0.8, 0.1), table=CLOTH)
art.icon(
    lambda: [*fan(['back', 'spades-queen', 'back'], 0, 0.55, 24, 2.4), place(brooch('#f4ead2', '#b92f36', '#234a78', brass(0.2)), 0.36, -0.5, 0.06, scale=1.35, vary=0)],
    look=(0, 0.1, 0), distance=6.4, height=66, turn=-4, lens=85, fstop=8, table=CLOTH,
)
