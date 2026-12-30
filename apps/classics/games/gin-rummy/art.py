"""Draws the pictures of Gin Rummy: blender/run games/gin-rummy/art.py [cafe/* cover …] [--draft]

The cards and one of the tables are shared (kit/art). Its own are the pad that
lies beside the piles, on which the page writes your deadwood, two table tops,
and the cover."""
import math

from cupboard import *

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards'


# ---------- the pad ----------


def rules(colour, width=0.009):
    """A thin line under each of the three things that are written on it."""
    return line([(-0.46, 0.27), (0.46, 0.27)], width, round=False) + line([(-0.46, -0.3), (0.46, -0.3)], width, round=False), ink(colour)


def notepad():
    """A block of paper, its top held by a brass clip."""
    block = [place(sheet(1.12, 1.46, paper('#e9dfc6'), corner=0.02, h=0.012), (n * 7 % 5 - 2) * 0.004, 0, n * 0.012, turn=(n * 5 % 7 - 3) * 0.16, vary=n) for n in range(7)]
    top = inlay(sheet(1.12, 1.46, paper('#f8f0da'), corner=0.02, h=0.012), *rules('#8fb0c4'))
    clip = join(rounded_box(0.66, 0.15, 0.07, 0.03, brass(0.15)), place(lathe([(0.04, 0), (0.04, 0.02, 0.01), (0, 0.035)], brass(0.1)), -0.23, 0, 0.065), place(lathe([(0.04, 0), (0.04, 0.02, 0.01), (0, 0.035)], brass(0.1)), 0.23, 0, 0.065))
    return [*block, place(top, 0, 0, 0.084), place(clip, 0, 0.665, 0.09)]


def tablet():
    """Black lacquer with a rim of gold."""
    body = tile(1.16, 1.5, 0.09, lacquer('#161a2b'), corner=0.09, edge=0.03)
    rim = rect(1.06, 1.4, 0.06)
    return inlay(inlay(body, line(rim.loops[0], 0.022, closed=True), gold(0.05)), rules('#000000', 0.008)[0], gold(0.05))


def plate():
    """White enamel on tin, blue at the edge, as from a kitchen."""
    body = tile(1.16, 1.5, 0.08, enamel('#f7f4ea'), corner=0.14, edge=0.035)
    edge = line(rect(1.1, 1.44, 0.11).loops[0], 0.055, closed=True)
    return inlay(inlay(body, edge, enamel('#2d5f94')), rules('#000000', 0.008)[0], ink('#9fb6cc'))


# ---------- the tables ----------


HIDE = '#1f5156'


def hide():
    """A table covered in leather, with a line of gold tooled along its near and its far edge: so close to them that no words lie on it."""
    top = plank(12, 12, leather(HIDE), 0.2, edge=0, corner=0)
    return inlay(top, line([(-6, 5.71), (6, 5.71)], 0.035) + line([(-6, -5.71), (6, -5.71)], 0.035), gold(0.2))


def marble():
    """The top of a café table."""
    return plank(12, 12, marble_white('#c3c8c9'), 0.3, edge=0, corner=0, seed=5)


for s in art.skins(
    club=dict(
        name='Club', from_=['cards/classic'], show=['hearts-queen', 'spades-7'],
        colors={'table': '#1f4c51', 'ink': '#f8f2e4', 'mark': '#ffd76a', 'on-mark': '#2a1a10', 'last': '#e9b44c', 'good': '#b2e6a2', 'bad': '#ffa994', 'pad-ink': '#2a2a33', 'meld': '#58b877'},
        pad=notepad, top=hide, wide=11.6, quality=20,
    ),
    cafe=dict(
        name='Café', from_=['cards/four-colour'], show=['hearts-queen', 'spades-7'],
        colors={'table': '#dfe0dc', 'ink': '#242a2e', 'mark': '#1a5fb4', 'on-mark': '#ffffff', 'last': '#c7811a', 'good': '#1b7443', 'bad': '#b3301d', 'pad-ink': '#1d3557', 'meld': '#1b7443'},
        pad=plate, top=marble, wide=9.5, quality=62,
    ),
    night=dict(
        name='Night', from_=['cards/night', 'tops/night'], show=['hearts-queen', 'spades-7'],
        colors={'table': '#13192c', 'ink': '#f8f2e4', 'mark': '#f0c66b', 'on-mark': '#2b1c0c', 'last': '#d9a64a', 'good': '#a9dfb5', 'bad': '#f7a08f', 'pad-ink': '#f3dfae', 'meld': '#7fcf9a'},
        pad=tablet, top=None,
    ),
):
    s.sprite('pad', s.pad, 'The score pad beside the piles, from above, with a shadow round it. The page writes on it, between its two lines and in color pad-ink: keep it plain', size=(1.32, 1.66), samples=96)
    if s.top:
        s.picture('table', s.top, 'The table from above, behind everything. A phone shows its middle from top to bottom, a wide screen from side to side', size=(s.wide, s.wide), px=1200, quality=s.quality)


# ---------- the pictures of the game ----------


def one(name, x=0.0, y=0.0, z=0.0, turn=0.0):
    """A card of a shared pack."""
    return place(sheet(1.26, 1.76, card(), corner=0.09, h=0.012, face=picture(CARDS / 'classic' / f'{name}.webp')), x, y, z, turn=turn, vary=0)


def fan(names, x, y, turn=0, spread=11, reach=3.6, z=0.0):
    """Cards of one meld, spread by a thumb."""
    out = []
    for n, name in enumerate(names):
        a = math.radians((n - (len(names) - 1) / 2) * spread - turn)
        out.append(one(name, x + reach * math.sin(a), y + reach * (math.cos(a) - 1), z + n * 0.016, -math.degrees(a)))
    return out


def pencil():
    """Six-sided and yellow, sharpened with a knife."""
    wood = lathe([(0.075, 0), (0.075, 2.5), (0.07, 2.52)], painted('#d9a02f'), sides=6, smooth=0)
    tip = place(lathe([(0.07, 0), (0.022, 0.27)], pine(), sides=24), z=2.52)
    lead = place(lathe([(0.022, 0), (0.004, 0.08)], slate('#2a2a2e'), sides=16), z=2.79)
    cap = place(lathe([(0.079, 0), (0.079, 0.2), (0.07, 0.22)], brass(0.2)), z=-0.2)
    return join(wood, tip, lead, cap)


def scored():
    """The pad, with the hands won by each so far in strokes of a pencil."""
    marks = Strokes([])
    for side, many in ((-0.28, 5), (0.26, 3)):
        for n in range(min(many, 4)):
            x = side - 0.13 + n * 0.085
            marks += line([(x, 0.02), (x + 0.02, 0.19)], 0.017)
        if many > 4:
            marks += line([(side - 0.18, 0.05), (side + 0.18, 0.16)], 0.017)
    marks += line([(0, -0.6), (0, 0.42)], 0.01)
    pad = notepad()
    return [*pad, place(extrude(marks, 0.002, ink('#3b3b42'), edge=0), z=0.0975, vary=0)]


def moved(things, x, y, turn, scale=1.0, up=0.0):
    """All of them together, turned about the middle."""
    a = math.radians(turn)
    out = []
    for thing in things:
        u, v, z = thing.location
        out.append(place(thing, x + scale * (u * math.cos(a) - v * math.sin(a)), y + scale * (u * math.sin(a) + v * math.cos(a)), up + z * scale, turn=turn + math.degrees(thing.rotation_euler[2]), scale=scale, vary=0))
    return out


def table():
    """Gin: ten cards in three melds, the pack behind them, and the pad."""
    stock = [one('back', -1.95 + (n * 7 % 5) * 0.007, 2.3 + (n * 3 % 4) * 0.007, n * 0.016, 9 + (n * 5 % 3) * 0.6) for n in range(24)]
    return [
        *stock, one('clubs-king', -0.4, 2.45, 0, -7),
        *fan(['hearts-4', 'hearts-5', 'hearts-6', 'hearts-7'], -1.72, -0.34, turn=9, spread=8),
        *fan(['spades-queen', 'hearts-queen', 'clubs-queen'], 0.32, -0.14, turn=-2, spread=9, z=0.06),
        *fan(['clubs-9', 'diamonds-9', 'spades-9'], 2.22, -0.3, turn=-11, spread=9, z=0.12),
        *moved(scored(), 1.75, 2.4, -9, 1.3), lay(pencil(), 2.95, 2.1, 0, turn=-20),
    ]


def pad_and_aces():
    """What no other game of cards has: the pad, before three aces."""
    return [*fan(['clubs-ace', 'hearts-ace', 'spades-ace'], -0.25, 0.55, turn=0, spread=19, reach=2.4), *moved(scored(), 0.55, -0.5, -10, 1.2, 0.09)]


art.cover(table, look=(0.22, 0.8, 0.05), distance=17.9, height=50, turn=-5, lens=74, fstop=6, focus=(0.4, 0.2, 0.1), light=50, table=leather(HIDE))
art.icon(pad_and_aces, look=(-0.16, 0.16, 0), distance=8.6, height=66, turn=-4, lens=85, fstop=9, table=leather(HIDE))
