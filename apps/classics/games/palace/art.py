"""Draws the pictures of Palace: blender/run games/palace/art.py [velvet/* cover …] [--draft]

The cards are shared (kit/art/cards). Its own are the marks that lie on the
special cards, the bowl where a pile burns, the tables and the cover."""
import math

import bpy

from cupboard import *
from workshop import studio

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards'


# ---------- the marks ----------
# On a phone they are 20 points wide: one colour and one plain sign each.

FLAME = 'M52 4C56 24 82 36 82 64C82 84 67 96 50 96C33 96 18 84 18 64C18 50 27 42 32 32C35 42 39 46 44 46C47 32 43 20 52 4ZM50 58C46 67 39 71 39 79C39 86 44 90 50 90C56 90 61 86 61 79C61 71 54 67 50 58Z'


def arc(r, a, b, squash=1.0, y=0.0, n=40):
    return [(r * math.cos(math.radians(t)), y + squash * r * math.sin(math.radians(t))) for t in np.linspace(a, b, n)]


def signs():
    """What a card does, as strokes and figures that lie on its mark."""
    head = outline([(-0.15, 0), (0.15, 0), (0, 0.2)])
    return {
        'reset': [line(arc(0.24, 75, 380), 0.095), head.turn(12).move(0.235, 0.09)],
        'pass': [line([(-0.21, 0.23), (0.02, 0), (-0.21, -0.23)], 0.1), line([(0.04, 0.23), (0.27, 0), (0.04, -0.23)], 0.1)],
        'under': [line([(0, 0.28), (0, 0.08)], 0.11), outline([(-0.23, 0.03), (0.23, 0.03), (0, -0.22)]), line([(-0.23, -0.29), (0.23, -0.29)], 0.085)],
        'glass': [line(arc(0.36, 28, 152, 1, -0.17), 0.075), line(arc(0.36, 208, 332, 1, 0.17), 0.075), circle(0.105)],
        'burn': [svg(FLAME, 0.5, 0.62)],
    }


GROUNDS = {'reset': '#1f7f56', 'pass': '#7a3f9c', 'under': '#1d5fb4', 'glass': '#0f7f8e', 'burn': '#d1421f'}
ABOUT = {
    'reset': 'any card may follow', 'pass': 'the next player plays another or takes the pile', 'under': 'the next card is as low or lower',
    'glass': 'the card under it still counts', 'burn': 'the pile burns',
}


def badge(rim):
    """Enamel in a thin metal rim."""
    return lambda ground: join(disc(0.44, 0.08, enamel(ground), edge=0.01), lathe([(0.43, 0), (0.49, 0, 0.02), (0.49, 0.1, 0.02), (0.44, 0.1, 0.015), (0.43, 0.07)], rim))


def button(ground):
    """A glazed button, without a rim."""
    return disc(0.48, 0.1, glaze(ground), edge=0.05)


def mark(body, sign, white):
    return join(body, *(extrude(one, 0.03, white, edge=0.008, z=0.085) for one in sign))


# ---------- the bowl ----------


def fire(dark, light, strength):
    """What glows by itself, unevenly."""
    made = bpy.data.materials.new('fire')
    made.use_nodes = True
    nodes, links = made.node_tree.nodes, made.node_tree.links
    nodes.clear()
    noise, ramp, glow, end = (nodes.new(f'ShaderNode{kind}') for kind in ('TexNoise', 'ValToRGB', 'Emission', 'OutputMaterial'))
    noise.inputs['Scale'].default_value = 3.5
    for stop, at_, colour in zip(ramp.color_ramp.elements, (0.35, 0.65), (dark, light)):
        stop.position, stop.color = at_, (*colour, 1)
    glow.inputs['Strength'].default_value = strength
    links.new(noise.outputs['Fac'], ramp.inputs['Fac'])
    links.new(ramp.outputs['Color'], glow.inputs['Color'])
    links.new(glow.outputs['Emission'], end.inputs['Surface'])
    return made


def bowl(metal, coal='#2b2421'):
    """A shallow bowl on a foot, with embers in it."""
    dish = lathe([(0.0, 0.0), (0.2, 0.0, 0.02), (0.22, 0.05), (0.4, 0.17), (0.47, 0.25, 0.012), (0.44, 0.262, 0.012), (0.35, 0.17), (0.18, 0.09), (0.0, 0.075)], metal)
    bed, hot = fire((0.75, 0.05, 0.005), (1.0, 0.36, 0.04), 1.5), fire((0.5, 0.03, 0.004), (1.0, 0.3, 0.03), 1.2)
    things, luck = [dish, place(disc(0.33, 0.03, bed, edge=0.01), z=0.14)], chance(7, 'embers')
    for n in range(42):
        r, a = 0.33 * math.sqrt((n + 0.5) / 42), n * 137.5
        lump = pebble_shape(0.15 + luck.uniform(-0.03, 0.04), 0.11, 0.1, hot if n % 4 == 0 else pebble(coal), seed=n, wobble=0.3)
        things.append(place(lump, r * math.cos(math.radians(a)), r * math.sin(math.radians(a)), 0.15 + luck.uniform(0, 0.05), turn=luck.uniform(0, 360), tilt=luck.uniform(-25, 25)))
    return things


# ---------- the tables ----------


def across(size):
    return np.meshgrid(np.linspace(-1, 1, size), np.linspace(-1, 1, size))


def lamp(picture, near=1.1, far=0.72):
    x, y = across(picture.shape[0])
    d = np.clip(np.hypot(x + 0.06, y + 0.14) / 1.25, 0, 1)[..., None]
    picture[..., :3] *= near + (far - near) * d * d * (3 - 2 * d)
    return picture


def look_down(things, samples=28):
    return studio.shoot(things, (12, 12), (1200, 1200), shadow=0, samples=samples)


def quatrefoil(r):
    """Four round leaves on a square: the outline of a palace window."""
    points = []
    for k in range(4):
        middle = math.radians(90 * k)
        for t in np.linspace(-100, 100, 24):
            a = middle + math.radians(t)
            points.append((r * 0.62 * math.cos(middle) + r * 0.45 * math.cos(a), r * 0.62 * math.sin(middle) + r * 0.45 * math.sin(a)))
    return points


def damask():
    """Velvet with its pattern pressed in: one red on the same red."""
    cloth = plank(12, 12, felt('#571a2a'), 0.2, edge=0, corner=0)
    leaf = quatrefoil(0.62)
    window = join(
        extrude(line([*leaf, leaf[0]], 0.05), 0.004, felt('#652133'), edge=0),
        extrude(svg('M0 -30C10 -14 14 -10 30 0C14 10 10 14 0 30C-10 14 -14 10 -30 0C-14 -10 -10 -14 0 -30Z', 0.62, 0.62), 0.004, felt('#621f30'), edge=0),
    )
    return lamp(look_down([cloth] + [place(window, (i + (j % 2) / 2) * 1.5, j * 0.75, 0.001, vary=0, scale=0.75) for i in range(-5, 6) for j in range(-8, 9)]), 1.05, 0.72)


def lattice():
    """Blue lacquer with a net of eight-pointed stars drawn in thin gold."""
    top = plank(12, 12, lacquer('#182445'), 0.2, edge=0, corner=0)
    points = [((0.62 if k % 2 == 0 else 0.475) * math.cos(math.radians(22.5 * k)), (0.62 if k % 2 == 0 else 0.475) * math.sin(math.radians(22.5 * k))) for k in range(17)]
    gold_ = lacquer('#4a4a55')
    net = join(extrude(line(points, 0.022), 0.003, gold_, edge=0), *(extrude(line([(math.cos(a) * 0.62, math.sin(a) * 0.62), (math.cos(a) * 1.0, math.sin(a) * 1.0)], 0.022), 0.003, gold_, edge=0) for a in (0, math.pi / 2, math.pi, -math.pi / 2)))
    return lamp(look_down([top] + [place(net, 2 * i, 2 * j, 0.001, vary=0) for i in range(-3, 4) for j in range(-3, 4)]), 1.05, 0.75)


def paving():
    """Pale slabs in the sun, a small green-grey tile where four of them meet."""
    ground = plank(12, 12, sandstone('#d9c39a'), 0.2, edge=0, corner=0)
    things, k, c = [ground], 2.4, 0.275
    slab_ = [slab(outline([(-k / 2 + c, -k / 2), (k / 2 - c, -k / 2), (k / 2, -k / 2 + c), (k / 2, k / 2 - c), (k / 2 - c, k / 2), (-k / 2 + c, k / 2), (-k / 2, k / 2 - c), (-k / 2, -k / 2 + c)]).scale(0.985, 0.985), 0.04, sandstone(colour), edge=0.012, seed=n, grain='z') for n, colour in enumerate(('#eedab3', '#f0ddb8', '#ecd7ae'))]
    blue = [tile(0.36, 0.36, 0.04, glaze(colour), corner=0.01, edge=0.012) for colour in ('#c3cdc0', '#cbd2c4')]
    for i in range(-3, 4):
        for j in range(-3, 4):
            things += [place(slab_[(i * 2 + j) % 3], i * k, j * k, 0), place(blue[(i + j) % 2], (i + 0.5) * k, (j + 0.5) * k, 0, turn=45)]
    return lamp(look_down(things, 36), 1.0, 0.94)


TABLE = 'The table under everything, from above. A tall screen shows its middle, a wide one all but its upper and lower edge'

for s in art.skins(
    velvet=dict(
        name='Velvet', from_=['cards/classic'], show=['mark-burn', 'hearts-10'],
        colors={'table': '#4d1726', 'ink': '#fbf1e2', 'mark': '#ffd36a', 'on-mark': '#33160f', 'last': '#e9b44c', 'good': '#c4e59a', 'bad': '#ff9d86'},
        table=damask, body=badge(brass(0.15)), white=enamel('#fffaf0'), bowl=lambda: bowl(brass(0.3)),
    ),
    night=dict(
        name='Night', from_=['cards/night'], show=['mark-reset', 'spades-2'],
        colors={'table': '#182342', 'ink': '#eef0fa', 'mark': '#f0c66b', 'on-mark': '#2b1c0c', 'last': '#d9a64a', 'good': '#a9dfb5', 'bad': '#f5938a'},
        table=lattice, body=badge(steel(0.1)), white=enamel('#fffaf0'), bowl=lambda: bowl(steel(0.4), '#20222c'),
    ),
    courtyard=dict(
        name='Courtyard', from_=['cards/four-colour'], show=['mark-under', 'clubs-7'],
        colors={'table': '#e2cda6', 'ink': '#2c2418', 'mark': '#a3321c', 'on-mark': '#fff6e8', 'last': '#b8741a', 'good': '#1d6e40', 'bad': '#a82a22'},
        table=paving, body=button, white=glaze('#fff8ea'), bowl=lambda: bowl(terracotta('#b8623c')),
    ),
):
    if s.wants('table'):
        save(s.table(), s.folder / 'table.webp', 62)
    s.file('table', TABLE, (1200, 1200))
    for name, sign in signs().items():
        s.sprite(f'mark-{name}', lambda: mark(s.body(GROUNDS[name]), sign, s.white), f'Lies on a card that does something special: {ABOUT[name]}', px=96, shadow=0.6)
    s.sprite('bowl', s.bowl, 'Where a pile goes that burns: a bowl of embers', px=192)


# ---------- the pictures of the game ----------


def one(name):
    """A card of the shared pack, printed on both sides."""
    front, back = (sheet(1.26, 1.76, card(), corner=0.09, h=0.008, face=picture(CARDS / 'classic' / f'{side}.webp')) for side in (name, 'back'))
    return join(place(front, z=0.008), place(back, z=0.008, tilt=180))


LEAN = 21
HIGH, HALF = 1.76 * math.cos(math.radians(LEAN)), 1.76 * math.sin(math.radians(LEAN))


def pair(left, right, x, z):
    """Two cards that lean on each other."""
    up = z + HIGH / 2
    return [place(one(left), x - HALF / 2, 0, up, turn=-90, tilt=LEAN - 90, vary=0), place(one(right), x + HALF / 2, 0, up, turn=90, tilt=LEAN - 90, vary=0)]


WALLS = [('spades-king', 'hearts-7'), ('diamonds-4', 'clubs-4'), ('clubs-9', 'spades-9'), ('diamonds-queen', 'diamonds-6'), ('clubs-jack', 'hearts-3'), ('hearts-king', 'clubs-8')]


def house(walls=WALLS, floors=3):
    """A palace of cards, from the ground up."""
    step, floor = 1.42, HIGH + 0.02
    things, n = [], 0
    for level, many in enumerate(range(floors, 0, -1)):
        for k in range(many):
            x = (k - (many - 1) / 2) * step
            things += pair(*walls[n], x, level * (floor + 0.03))
            n += 1
        for k in range(many - 1):
            things.append(place(one('back'), (k - (many - 2) / 2) * step, 0, floor + level * (floor + 0.03), turn=90, vary=0))
    return things


def row(x, y, cards, turn=0):
    """Cards face up on others face down, as everyone has them."""
    c, s_ = math.cos(math.radians(turn)), math.sin(math.radians(turn))
    out = []
    for n, name in enumerate(cards):
        u = (n - (len(cards) - 1) / 2) * 1.36
        out += [place(one('back'), x + u * c, y + u * s_, 0.01, turn=turn, vary=0), place(one(name), x + u * c + 0.26 * s_, y + u * s_ - 0.26 * c, 0.04, turn=turn + (n - 1) * 1.5, vary=0)]
    return out


def table():
    burning = [place(one_, one_.location.x * 1.9 + 2.55, one_.location.y * 1.9 - 1.9, one_.location.z * 1.9, one_.rotation_euler.z * 57.3, scale=1.9) for one_ in bowl(brass(0.25))]
    return [*house(), *row(-0.55, -2.2, ['spades-2', 'hearts-10', 'diamonds-ace'], turn=-5), *burning]


art.cover(table, look=(0.15, -0.75, 2.0), distance=21.5, height=19, turn=-27, light=22, lens=80, fstop=7, focus=(-0.6, -0.6, 1.8), power=1.12, table=felt('#6a1f33'))
# Small, only one thing can be read: a palace of two floors, seen from nearer the front.
art.icon(
    lambda: house([('hearts-ace', 'hearts-7'), ('spades-ace', 'clubs-4'), ('hearts-king', 'clubs-8')], 2),
    look=(0, 0, 1.62), distance=9.4, height=17, turn=-30, light=22, lens=85, fstop=9, table=felt('#6a1f33'),
)
