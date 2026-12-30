"""Draws the ponds, the cover and the icon of Go Fish: blender/run games/go-fish/art.py [night/pond cover …] [--draft]

The cards of the first skin come from art.mjs: run that before this, for the
cover shows them. The other two skins use packs from kit/art/cards."""
import tempfile

from PIL import Image

from cupboard import *

art = Art(__file__)
CARDS = Path(__file__).resolve().parent / 'art/lagoon'
W, D = 4.7, 3.3
TEMP = Path(tempfile.mkdtemp())


def rgb(colour):
    return np.array([int(colour[k : k + 2], 16) for k in (1, 3, 5)], float)


def water(name, deep, shallow, light, much=0.8, sky=False):
    """Water from above: darker in the middle, with the net of light that the sun
    draws on the bottom, or with a moon and stars in it."""
    high, wide = 700, round(700 * W / D)
    y, x = np.mgrid[0:high, 0:wide] / 100.0
    luck = np.random.default_rng(7)
    # The edge of a pond is a long round shape: how far each point is from its middle line.
    half = (wide - high) / 200
    away = np.hypot(np.maximum(0, np.abs(x - wide / 200) - half), y - high / 200) / (high / 200)
    away = away + 0.05 * np.sin(x * 2.1 + 1) + 0.05 * np.sin(y * 2.7 + x)
    t = np.clip((away - 0.15) / 0.8, 0, 1)[..., None] ** 1.6
    picture_ = rgb(deep) * (1 - t) + rgb(shallow) * t
    if sky:
        # A moon that the ripples pull apart a little, more at its foot.
        shake = (0.012 + 0.05 * np.clip(y - 1.9, 0, 2)) * np.sin(y * 30 + np.sin(x * 2))
        far = np.hypot(x + shake - 6.9, y - 2.2)
        glow, halo = 1 / (1 + np.exp((far - 0.72) / 0.035)), 0.34 * np.exp(-far / 1.4)
        picture_ += (rgb(light) - picture_) * np.clip(glow * 0.94 + halo, 0, 0.96)[..., None]
        for _ in range(46):
            sx, sy, r = luck.uniform(0.4, wide / 100 - 0.4), luck.uniform(0.4, high / 100 - 0.4), luck.uniform(0.018, 0.045)
            picture_ += (rgb(light) - picture_) * (0.9 * np.exp(-(np.hypot(x - sx, y - sy) / r) ** 2))[..., None]
    else:
        # Where two cells of a net meet there is light: near the border of the two nearest points.
        wx, wy = x + 0.22 * np.sin(y * 2.3) + 0.1 * np.sin(y * 5.1 + x), y + 0.22 * np.sin(x * 2.0 + 2) + 0.1 * np.sin(x * 4.7)
        dots = np.stack(np.meshgrid(np.arange(-1, wide / 100 + 1, 1.05), np.arange(-1, high / 100 + 1, 1.05)), -1).reshape(-1, 2)
        dots = dots + luck.uniform(-0.42, 0.42, dots.shape)
        near = np.sort(np.stack([np.hypot(wx - a, wy - b) for a, b in dots]), 0)[:2]
        net = np.exp(-((near[1] - near[0]) / 0.075)) * (0.55 + 0.45 * np.sin(x * 1.3 + y * 0.9))
        picture_ += (rgb(light) - picture_) * np.clip(net * much, 0, 1)[..., None]
    file = TEMP / f'{name}.png'
    Image.fromarray(np.clip(picture_, 0, 255).astype('uint8')).save(file)
    return sheet(W, D, enamel(deep), corner=D / 2 - 0.01, h=0.04, face=picture(file, coat=0.6))


def round_the_edge(many, out=0.0):
    """Points along the edge of the pond, evenly, with the way each looks out."""
    r, half = D / 2 + out, (W - D) / 2
    whole = 4 * half + 2 * math.pi * r
    for k in range(many):
        s = k / many * whole
        for long, at_ in ((2 * half, 0), (math.pi * r, 1), (2 * half, 2), (math.pi * r, 3)):
            if s < long:
                break
            s -= long
        if at_ in (0, 2):
            way = 1 if at_ == 0 else -1
            yield way * (s - half), way * r, 90 * way
        else:
            a = math.radians(90 if at_ == 1 else 270) - s / r
            yield (half if at_ == 1 else -half) + r * math.cos(a), r * math.sin(a), math.degrees(a)


def pebbles():
    """A ring of round stones from the beach, in two rows, and a shell or two."""
    luck = chance('beach')
    stones = [pebble(c) for c in ('#b9b3a6', '#8f9698', '#d8cbb2', '#a78e78', '#6f7f86', '#cbbfae', '#c49a82')]
    out = []
    for many, away, size in ((27, 0.06, 0.5), (33, 0.3, 0.4)):
        for k, (x, y, a) in enumerate(round_the_edge(many, away)):
            grow = size * luck.uniform(0.86, 1.2)
            shape = pebble_shape(grow * 1.12, grow * luck.uniform(0.74, 0.95), grow * 0.62, stones[int(luck.integers(len(stones)))], seed=f'{many}-{k}')
            out.append(place(shape, x, y, 0, turn=a + 90 + luck.uniform(-24, 24)))
    star = ' '.join(f'{"M" if k == 0 else "L"}{(0.5 if k % 2 == 0 else 0.23) * math.sin(k * math.pi / 5):.3f} {-(0.5 if k % 2 == 0 else 0.23) * math.cos(k * math.pi / 5):.3f}' for k in range(10)) + 'Z'
    out.append(place(extrude(svg(star, 0.5).bolder(0.05), 0.12, clay('#e8794a'), edge=0.055), 1.95, -1.42, 0.24, turn=14))
    return out


def whole(more):
    """The outline of the pond, so much larger. Many points, or its ends have corners."""
    return rect(W + more, D + more, (D + more) / 2 - 0.001, n=60)


def tub():
    """A wash tub of pine, with a copper hoop round it."""
    wood, hoop = pine(), copper(0.2)
    out = [extrude(whole(0.7) + whole(0.44), 0.4, hoop, edge=0.05), extrude(whole(0.46) + whole(-0.06), 0.5, wood, edge=0.05)]
    # The staves: dark joints across the rim.
    for x, y, a in round_the_edge(44, 0.1):
        out.append(place(rounded_box(0.3, 0.014, 0.01, 0.002, ink('#5b3d22')), x, y, 0.496, turn=a))
    for x in (-1, 1):
        out.append(place(rounded_box(0.34, 1.05, 0.56, 0.08, wood, grain='y'), x * (W / 2 + 0.24), 0, 0))
    return out


def bowl():
    """A long bowl, glazed dark blue, with a line of brass on its rim."""
    return [extrude(whole(0.62) + whole(-0.06), 0.4, glaze('#26305e', 0.25), edge=0.13), extrude(whole(0.4) + whole(0.3), 0.03, brass(0.1), edge=0.01, z=0.392)]


for s in art.skins(
    lagoon=dict(
        name='Lagoon', from_=['tops/sand'], show=['hearts-3', 'clubs-8'],
        colors={'table': '#d7c19b', 'ink': '#2a221b', 'mark': '#0b5680', 'last': '#b8480c', 'good': '#1b5f37', 'bad': '#a61c1a', 'paper': '#fffdf6', 'paper-ink': '#23273a'},
        rim=pebbles, water=lambda: water('lagoon', '#1b8fa0', '#7fd6cb', '#effff4'),
    ),
    harbour=dict(
        name='Harbour', from_=['cards/classic', 'tops/slate'], show=['spades-7', 'pond'],
        colors={'table': '#434950', 'ink': '#f8f2e4', 'mark': '#ffcf5c', 'last': '#e9b44c', 'good': '#b2e29a', 'bad': '#ffa08f', 'paper': '#fbf6ea', 'paper-ink': '#1d1c20'},
        rim=tub, water=lambda: water('harbour', '#255f63', '#4d938b', '#d5efdc', 0.5),
    ),
    night=dict(
        name='Moonlight', from_=['cards/night', 'tops/night'], show=['hearts-7', 'pond'],
        colors={'table': '#13192c', 'ink': '#f8f2e4', 'mark': '#f2c969', 'last': '#d9a64a', 'good': '#bfe0a8', 'bad': '#f79078', 'paper': '#1b2750', 'paper-ink': '#f7ecd4'},
        rim=bowl, water=lambda: water('night', '#235a78', '#4a93ac', '#fff1c9', sky=True),
    ),
):
    s.sprite('pond', lambda: [*s.rim(), place(s.water(), 0, 0, 0.1)], 'The pond that cards are fished from, seen from above: a long round one. The cards that are left lie on the water', size=(5.8, 4.4), px=112, samples=48, quality=80)


# ---------- the pictures of the game ----------


def one(name):
    """A card of the sea deck."""
    return sheet(1.26, 1.76, card(), corner=0.09, h=0.012, face=picture(CARDS / f'{name}.webp'))


def fan(cards, x, y, spread, reach=3.6, turn=0.0, z=0.0):
    """Cards as they lie when a hand puts them down: turned about a point below them."""
    out = []
    for n, name in enumerate(cards):
        a = (n - (len(cards) - 1) / 2) * spread - turn
        out.append(place(one(name), x + reach * math.sin(math.radians(a)), y + reach * (math.cos(math.radians(a)) - 1), z + n * 0.016, turn=-a, vary=0))
    return out


def beach():
    """The pond in the sand, with cards on the water, and a hand laid down before it."""
    drift = [(-1.35, 0.35, 24), (-0.5, -0.35, -38), (0.1, 0.62, 8), (0.95, -0.2, 62), (1.55, 0.5, -20), (-1.6, -0.5, 80)]
    scale = lambda things: [place(thing, thing.location.x, thing.location.y + 2.35, thing.location.z, turn=math.degrees(thing.rotation_euler.z), vary=0) for thing in things]
    pond = scale([*pebbles(), place(water('cover', '#1b8fa0', '#7fd6cb', '#effff4'), 0, 0, 0.1)])
    on = [place(one('back'), x, y + 2.35, 0.15 + n * 0.014, turn=a, scale=0.72, vary=0) for n, (x, y, a) in enumerate(drift)]
    return [*pond, *on, *fan(['clubs-king', 'hearts-10', 'diamonds-3', 'spades-8', 'hearts-queen'], 0.05, -1.05, 16, turn=2)]


art.cover(beach, look=(0, 0.72, 0), distance=15.4, height=52, turn=-7, lens=80, fstop=7, focus=(0, -0.6, 0.1), table=felt('#e3cb9a'), dark=0.2)
# Small, only one thing can be read: the striped fish, big, on the water.
art.icon(
    lambda: [water('icon', '#1b8fa0', '#57c0bd', '#effff4'), place(one('spades-8'), -0.5, 0.12, 0.05, turn=13, vary=0), place(one('diamonds-3'), 0.34, -0.1, 0.07, turn=-9, vary=0)],
    look=(0, 0.02, 0), distance=5.95, height=72, turn=0, lens=85, fstop=11, table=enamel('#1b8fa0'), dark=0.1,
)
