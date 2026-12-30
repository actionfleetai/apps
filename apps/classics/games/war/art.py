"""Draws the pictures of War: blender/run games/war/art.py [campaign/* cover …] [--draft]

The cards are shared (kit/art/cards). Its own are one of the tables, the crossed swords
that announce a war, the crown that lies on the winning card, and the cover."""
from cupboard import *

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards'

BLADE = outline([(-0.05, -0.18), (-0.05, 0.26), (0, 0.365), (0.05, 0.26), (0.05, -0.18)])
FULLER = rect(0.016, 0.36).move(0, 0.03)
GUARD = rect(0.23, 0.055, 0.026).move(0, -0.195)
GRIP = rect(0.054, 0.12, 0.01).move(0, -0.27)
CROWN = outline([(-0.36, -0.25), (-0.42, 0.2), (-0.2, 0.0), (0, 0.32), (0.2, 0.0), (0.42, 0.2), (0.36, -0.25)])


def sword(turn, z, blade, hilt, grip):
    """A short broad sword lying flat, its point away from us before it is turned."""
    return join(
        extrude((BLADE + FULLER).turn(turn), 0.05, blade, edge=0.014, z=z),
        extrude(FULLER.turn(turn), 0.028, hilt, z=z),
        extrude(GUARD.turn(turn), 0.07, hilt, edge=0.02, z=z),
        extrude(GRIP.turn(turn), 0.055, grip, edge=0.016, z=z),
        extrude(circle(0.043).move(0, -0.335).turn(turn), 0.07, hilt, edge=0.022, z=z),
    )


def swords(ground, rim, blade, hilt, grip):
    """Two of them crossed on a round shield."""
    shield = join(
        disc(0.4, 0.09, ground, edge=0.01),
        lathe([(0.385, 0.0), (0.475, 0.0, 0.03), (0.475, 0.13, 0.04), (0.4, 0.13, 0.025), (0.39, 0.085)], rim),
    )
    return [shield, sword(45, 0.09, blade, hilt, grip), sword(-45, 0.13, blade, hilt, grip)]


def crown(metal, jewel):
    band = rect(0.74, 0.1, 0.03).move(0, -0.2)
    return [
        extrude(CROWN, 0.07, metal, edge=0.022),
        extrude(band, 0.1, metal, edge=0.02),
        *[place(sphere(0.055, metal), x, y, 0.045) for x, y in ((-0.42, 0.22), (0, 0.34), (0.42, 0.22))],
        *[place(stone(0.046, 0.05, jewel), x, -0.2, 0.09) for x in (-0.24, 0, 0.24)],
    ]


for s in art.skins(
    campaign=dict(
        name='Campaign', from_=['cards/classic', 'tops/felt-wine'], show=['war', 'spades-king'],
        colors={'table': '#6f2735', 'ink': '#f8eddc', 'mark': '#ffd27a', 'on-mark': '#33200a', 'last': '#e0a94e', 'good': '#c2e39c', 'bad': '#ffa08a'},
        swords=lambda: swords(enamel('#8f2430'), brass(0.2), steel(0.05), gold(), leather('#3a1d14')),
        crown=lambda: crown(gold(), enamel('#a51f33')),
    ),
    playroom=dict(
        name='Playroom', from_=['cards/four-colour'], wide=6, show=['war', 'hearts-king'],
        colors={'table': '#f0dcb6', 'ink': '#33261c', 'mark': '#1f63c4', 'on-mark': '#ffffff', 'last': '#d99a2b', 'good': '#1c6c3c', 'bad': '#b32a26'},
        top=lambda: plank(7, 7, maple(0.1), edge=0.012, corner=0, strips=5, grain='y'),
        swords=lambda: swords(painted('#f2b52e'), painted('#d8412f'), boxwood(), painted('#2467c9'), painted('#2f9d5a')),
        crown=lambda: crown(painted('#f6bf2f'), painted('#d8412f')),
    ),
    frost=dict(
        name='Frost', from_=['cards/night', 'tops/slate'], show=['war', 'diamonds-king'],
        colors={'table': '#434950', 'ink': '#f1f7f8', 'mark': '#a9e4f5', 'on-mark': '#10262e', 'last': '#9cc3d0', 'good': '#b9ecc0', 'bad': '#ffb3a1'},
        swords=lambda: swords(marble_white(), steel(0.1), steel(0.0), copper(0.2), lacquer('#1d2a45')),
        crown=lambda: crown(steel(0.0), enamel('#3f9fd6')),
    ),
):
    # Campaign and Frost lie on shared tops.
    if 'top' in s.stuff:
        s.picture('table', s.top, 'The table under everything, cut to the shape of the screen: keep it calm and even', size=(s.wide, s.wide), px=1100, quality=66)
    s.sprite('war', s.swords, 'Two crossed swords: a war has broken out', px=256)
    s.sprite('crown', s.crown, 'A crown, seen from above: it lies on the card that won', size=(1, 0.8), px=160)


# ---------- the pictures of the game ----------


def one(name, x, y, turn=0, z=0.0):
    """A card of the classic pack, lying on the table."""
    return place(sheet(1.26, 1.76, card(), corner=0.09, h=0.012, face=picture(CARDS / 'classic' / f'{name}.webp')), x, y, z, turn=turn, vary=0)


def token(x, y, size, turn=0, z=0.03):
    return [place(thing, x, y, z, turn=turn, scale=size, vary=0) for thing in swords(enamel('#8f2430'), brass(0.2), steel(0.05), gold(), leather('#3a1d14'))]


def fan(x, y, way):
    """Three cards face down, on their way to the one that fights."""
    return [one('back', x + 0.3 * n * way, y + 0.04 * n, (6 - 5 * n) * way, 0.016 * n) for n in range(3)]


def table():
    # The duel is in the middle: the start screen cuts the picture high on a
    # large screen and wide on a phone.
    return [
        one('hearts-king', -0.18, 0.98, 7), one('spades-king', 0.18, -1.0, 5),
        *fan(-1.75, 1.0, -1), *fan(1.8, -1.08, 1),
        one('clubs-queen', 1.35, 1.06, -9, 0.02), one('hearts-ace', -1.4, -1.05, 11, 0.02),
        *[place(thing, -1.46, -0.38, 0.04, turn=16, scale=0.72, vary=0) for thing in crown(gold(), enamel('#a51f33'))],
        *token(0, 0.0, 1.35, 6, 0.05),
    ]


art.cover(table, look=(0, 0.02, 0.05), distance=12.9, height=56, turn=-7, lens=78, fstop=7, focus=(0, -0.1, 0.05), table=felt('#5e222b'))
art.icon(
    lambda: [one('spades-king', -0.5, 0.35, 16), one('hearts-king', 0.55, 0.32, -14, 0.02), *token(0, -0.45, 1.9)],
    look=(0, -0.05, 0), distance=6.5, height=68, turn=-3, lens=85, fstop=9, table=felt('#5e222b'),
)
