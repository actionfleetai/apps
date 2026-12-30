"""Draws the pictures of Shut the Box: blender/run games/shut-the-box/art.py [walnut/* cover …] [--draft]

1 is as wide as a flap. The box is one picture: the page cuts it into its four
corners, its sides and its felt, so that it fits any number of flaps on any screen.
A flap turns about its hinge, which is why the two sides of it are two pictures."""
from cupboard import *
from workshop import studio

art = Art(__file__, quality=84)
TALL = 1.7
WALL = 0.5


def corner(metal, seed=0):
    """A metal fitting round a corner of the box, with its two screws."""
    long, wide = 1.15, WALL + 0.03
    plate = slab(outline([(0, 0), (long, 0), (long, -wide), (wide, -wide), (wide, -long), (0, -long)]), 0.05, metal, edge=0.02, seed=seed)
    screws = [place(disc(0.085, 0.03, metal, edge=0.025), x, y, 0.045) for x, y in ((long - 0.2, -wide / 2), (wide / 2, 0.2 - long))]
    return join(plate, *screws)


def box(s, w=7.0, d=5.0, deep=0.55):
    """The open box from above: 1 wider and deeper than its floor."""
    fitting = corner(s.trim)
    x, y = w / 2 + WALL, d / 2 + WALL
    corners = [place(fitting, a * x, b * y, deep - 0.01, turn=turn) for a, b, turn in ((-1, 1, 0), (1, 1, -90), (1, -1, 180), (-1, -1, 90))]
    return [tray(w, d, s.wood, deep, WALL, s.cloth, corner=0.1, seed=4), *corners]


def leaf(material, seed=0):
    return slab(rect(0.93, TALL - 0.06, 0.09), 0.1, material, 0.035, seed=seed, grain='y')


def strap(metal):
    """The plate that holds a flap to its hinge."""
    plate = slab(rect(0.5, 0.2, 0.04), 0.02, metal, 0.008)
    return join(plate, *(place(disc(0.045, 0.02, metal, edge=0.015), x, 0, 0.015) for x in (-0.15, 0.15)))


def number(s, n):
    """Two digits stand closer and smaller, so that they leave wood on both sides."""
    sign = letter(str(n), 0.86 if n < 10 else s.pair, s.face, space=0.92)
    return sign.move(0, 0.16)


def front(s, n):
    return [engrave(leaf(s.flap, n), number(s, n), 0.03, s.figure), place(strap(s.metal), 0, -0.67, 0.1)]


def back(s):
    return [inlay(leaf(s.back, 40), circle(0.13).move(0, 0.16), s.dot), place(strap(s.metal), 0, -0.67, 0.1)]


def calm(picture, keep=0.75):
    """The same stuff with less to see in it, so that what lies on it is read."""
    middle = picture[..., :3].mean((0, 1))
    return middle + (picture[..., :3] - middle) * keep


def bar(r, long, metal):
    """A round bar along x, its middle at z = 0."""
    return place(lathe([(r, 0, 0.015), (r, long, 0.015)], metal), -long / 2, 0, 0, roll=90)


def hinge(s):
    return [bar(0.055, 3, s.metal), *(bar(0.095, 0.36, s.metal) if x == 0 else place(bar(0.095, 0.17, s.metal), x - 0.085, 0, 0, roll=90) for x in (0, -0.35, 0.35))]


WOOD = dict(
    name='Walnut and brass', show=['flap-7', 'flap-9', 'die-5'],
    face='serif', pair=0.66, wood=walnut(), cloth=felt('#2c6349'), bed=ebony(), metal=brass(0.3), trim=brass(0.3), flap=maple(), figure=ink('#2a1a12'), back=stained('#74452f'), dot=ink('#dba94e'), ivory=ivory(), pips=ink('#221c18'), table=leather('#4a5560'),
    colors={'table': '#39434d', 'ink': '#f6efe0', 'mark': '#ffcf5c', 'last': '#ffcf5c', 'good': '#9bd98f', 'bad': '#ff9c86', 'on-mark': '#2a1c0c', 'cloth-ink': '#fbf6e8', 'wood': '#4a2f20', 'bed': '#1d1512'},
)
LIDO = dict(
    name='Lido', show=['flap-7', 'flap-9', 'die-5'],
    face='sans', pair=0.57, wood=painted('#f4eee0'), cloth=felt('#2f7f8c'), bed=painted('#23566a'), metal=brass(0.15), trim=enamel('#e8553d'), flap=enamel('#ffc83d'), figure=enamel('#17384a'), back=enamel('#4288a0'), dot=enamel('#f4eee0'), ivory=glaze('#e8553d'), pips=enamel('#fff8ea'), table=paper('#cfe4e0'),
    colors={'table': '#cfe4e0', 'ink': '#17384a', 'mark': '#cf3d26', 'last': '#fff3c4', 'good': '#1f7a4c', 'bad': '#c23a22', 'on-mark': '#ffffff', 'cloth-ink': '#ffffff', 'wood': '#f4eee0', 'bed': '#23566a'},
)

for s in art.skins(walnut=WOOD, lido=LIDO):
    s.picture('box', lambda: box(s), 'The open box from above, 8 wide and 6 deep. The page cuts it 3/20 of its width from each edge: corners stay, sides and felt stretch', size=(8, 6), px=1000, samples=32)
    s.picture('bed', lambda: plank(9.4, 3.8, s.bed, 0.2, edge=0, corner=0, seed=3), 'What the flaps lie on, stretched to fit', size=(9, 3.4), px=900)
    for n in range(1, 13):
        s.sprite(f'flap-{n}', lambda n=n: front(s, n), f'The flap of {n} while it is open. Its hinge is at the lower edge', size=(1, TALL), px=(150, 255))
    s.sprite('flap-shut', lambda: place(join(*back(s)), 0, 0, 0, turn=180), 'The other side of a flap, seen once it is shut. Its hinge is at the upper edge here', size=(1, TALL), px=(150, 255))
    s.sprite('hinge', lambda: hinge(s), 'The rod and the hinge between the two halves, one for each flap, side by side', size=(1, 0.36), px=(150, 54), shadow=0.8)
    for n in range(1, 7):
        s.sprite(f'die-{n}', lambda n=n: die(n, {1: 2, 6: 2}.get(n, 1), s.ivory, s.pips, size=0.8, spread=0.22, pip=0.085), f'A die that shows {n}', px=160)
    if s.wants('table'):
        save(calm(studio.shoot(plank(23, 23, s.table, 1, edge=0, corner=0), (22, 22), (1000, 1000), shadow=0, samples=24)), s.folder / 'table.webp', 86)
    s.file('table', 'What the box stands on, from above. It is cut to the shape of the screen, so keep it even', (1000, 1000))


# ---------- the start screen ----------

class Stuff(dict):
    __getattr__ = dict.__getitem__


def hinged(things, side=1):
    """A flap whose hinge is at x = y = 0, and which lies behind it, or in front with `side=-1`."""
    return join(place(join(*things), 0, side * (TALL / 2 + 0.05), 0, turn=90 - 90 * side))


def table_of(s, shut, dice, n=9, deep=4.6):
    """A box in the middle of a turn: some flaps stand, some have fallen on their faces."""
    wide = n + 0.24
    y = deep / 2 - 0.75
    things = [box(s, wide, deep, 0.62), place(bar(0.055, wide + 0.4, s.metal), -wide / 2 - 0.2, y, 0.12, roll=90)]
    things.append(place(plank(wide, 0.12, s.wood, 0.1, edge=0.02), 0, y - 1.95, 0.1))
    fallen = hinged(back(s), -1)
    for k in range(n):
        x = k - (n - 1) / 2
        things += [place(bar(0.1, 0.2, s.metal), x + side - 0.1, y, 0.12, roll=90) for side in (-0.32, 0.32)]
        if k + 1 in shut:
            things.append(place(fallen, x, y, 0.06))
        else:
            # None stands quite like the next.
            things.append(place(hinged(front(s, k + 1)), x, y, 0.12, tilt=-(72 + chance('lean', k).uniform(-3, 3))))
    for value, front_, x, back_, turn in dice:
        things.append(place(die(value, front_, s.ivory, s.pips, size=0.8, spread=0.22, pip=0.085), x, back_, 0, turn=turn))
    return things


def scene():
    return table_of(Stuff(WOOD), (2, 5, 8), ((5, 4, 0.8, -1.05, 24), (3, 1, 2.2, -0.75, -17)))


art.cover(scene, table=oak(), look=(0.5, 0.3, 0.45), distance=20, height=38, turn=-17, fstop=9, focus=(1.2, 0.2, 0.6), light=48, power=1.2, samples=64)


def badge():
    return table_of(Stuff(WOOD), (2,), ((5, 4, 0.55, -1.0, 21),), n=3, deep=3.9)


art.icon(badge, table=oak(), look=(0.05, 0.1, 0.6), distance=9.6, height=36, turn=-12, fstop=14, light=48, power=1.6)
