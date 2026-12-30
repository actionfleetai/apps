"""Draws the pictures of Nim: blender/run games/nim/art.py"""
from cupboard import *
from PIL import Image

art = Art(__file__)


def sounds(take, topple):
    """From the sounds every game has."""
    return {name: {'file': f'../sounds/{file}.mp3', 'about': about} for name, file, about in (('take', take, 'One is taken from a heap'), ('topple', topple, 'A pin falls over'))}


# The camera looks across the table, lower than usual: so a stack shows its stones.
TILT = 22
HIGH = 0.43


def river(colour):
    return lambda n: pebble_shape(0.95 - 0.03 * (n % 3), 0.82, 0.46, pebble(colour), seed=n * 3 + 1, wobble=0.06)


def standing(colour):
    """A slim stone set on end."""
    def make(n):
        thing = pebble_shape(0.48, 0.42, 1.12, pebble(colour), seed=n * 5 + 2, wobble=0.05)
        # Its foot is in the sand.
        return place(thing, z=-0.05)
    return make


def macaron(colour):
    def make(n):
        shell, r = clay(colour), 0.45
        foot = lathe([(0, 0), (r - 0.18, 0, 0.05), (r - 0.03, 0.06, 0.05), (r, 0.12, 0.02), (r - 0.01, 0.165, 0.02), (0, 0.165)], shell, seed=n)
        lid = lathe([(0, 0.265), (r - 0.01, 0.265, 0.02), (r, 0.305, 0.02), (r - 0.03, 0.365, 0.06), (r - 0.18, 0.43, 0.08), (0, HIGH + 0.01)], shell, seed=n + 9)
        cream = lathe([(0, 0.15), (r - 0.05, 0.15), (r - 0.018, 0.215, 0.04), (r - 0.05, 0.28), (0, 0.28)], glaze('#fffaf0'), seed=n)
        return [foot, cream, lid]
    return make


def skittle(body, band):
    """A pin with a round head and a band about its neck."""
    # A smooth curve through a few points: a turned pin has no corners.
    marks = np.array([(0.13, -0.12), (0.155, 0.02), (0.19, 0.15), (0.21, 0.3), (0.196, 0.45), (0.15, 0.6), (0.106, 0.72), (0.092, 0.81), (0.1, 0.92)])
    t = np.linspace(0, 1, 10, endpoint=False)[:, None]
    belly = [tuple(p) for a, b, c, d in zip(marks, marks[1:], marks[2:], marks[3:])
             for p in 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3)]
    head = [(0.145 * math.cos(a), 0.945 + 0.145 * math.sin(a)) for a in np.linspace(-0.88, math.pi / 2, 30)]

    def make(n):
        return [
            lathe([(0, 0), (0.14, 0), *belly, *head], body(), seed=n, smooth=60),
            lathe([(0, 0.7), (0.1, 0.7), (0.128, 0.735, 0.02), (0.12, 0.785, 0.02), (0.09, 0.8), (0, 0.8)], band(), seed=n),
        ]
    return make


def counter(wood):
    """A thick turned disc: soft edges, a brass wire let in around it, and a brass pin in the middle of its shallow dish."""
    def make(n):
        r, h = 0.46, HIGH
        mid = h / 2
        body = lathe([
            (0, 0), (r - 0.03, 0, 0.03), (r, 0.05, 0.05), (r, mid - 0.04, 0.008), (r - 0.018, mid - 0.034, 0.004), (r - 0.018, mid + 0.034, 0.004), (r, mid + 0.04, 0.008),
            (r, h - 0.05, 0.05), (r - 0.06, h, 0.05), (r - 0.13, h, 0.03), (r - 0.18, h - 0.03, 0.04), (0, h - 0.03),
        ], wood(), seed=n * 7, grain='x', sides=192, smooth=60)
        wire = lathe([(0, mid - 0.034), (r - 0.012, mid - 0.034, 0.012), (r - 0.002, mid, 0.02), (r - 0.012, mid + 0.034, 0.012), (0, mid + 0.034)], brass(0.2), seed=n, sides=192, smooth=60)
        pin = lathe([(0, h - 0.04), (0.075, h - 0.04), (0.068, h - 0.022, 0.012), (0, h - 0.012)], brass(0.1), seed=n)
        return [body, wire, pin]
    return make


def raked(wide=1200):
    """Sand from above, drawn over with a rake: long soft waves, lit from the left."""
    y, x = np.mgrid[0:wide, 0:wide] / wide
    luck = chance('sand')
    cloud = np.zeros((wide, wide))
    for k in range(1, 7):
        a, b, c = luck.uniform(-1, 1, 2) * k * 5, luck.uniform(0, 6.3), 1 / k
        cloud += np.sin(a[0] * x + a[1] * y + b) * c
    # The lines bend round things that are not there.
    way = y + 0.05 * np.sin(x * 5.2 + 0.8) + 0.022 * np.sin(x * 11 + y * 4)
    furrow = np.abs(np.sin(way * math.pi * 26)) ** 0.7
    grain = np.asarray(Image.fromarray((luck.random((wide, wide)) * 255).astype('uint8')).resize((wide, wide))) / 255.0 - 0.5
    light = np.gradient(furrow, axis=0) * 0.55 + grain * 0.055 + cloud * 0.006
    sand = np.array([0xDC, 0xC9, 0xA3]) / 255
    return np.clip(sand * (1 + light[..., None] * (0.9, 1.0, 1.15)), 0, 1)


for s in art.skins(
    river=dict(name='River', foot=0.28, show=['stone-1', 'pin-2'], sounds=sounds('stone', 'thud'),
               colors={'table': '#dcc9a3', 'ink': '#33291c', 'mark': '#b3421f', 'last': '#8a5a2b', 'good': '#4c7a3f', 'bad': '#b23a26', 'hole': '#b89f74', 'less': '#8a3f1c'},
               stones=[river(c) for c in ('#8d9296', '#cfc6b6', '#5f666c', '#b58c70', '#9fa89a', '#7c6f6a')],
               pins=[standing(c) for c in ('#7f878c', '#c9bfae', '#a98770')]),
    macarons=dict(name='Macarons', foot=0.31, show=['stone-1', 'stone-4'], sounds=sounds('pop', 'place'),
                  colors={'table': '#e4ebe6', 'ink': '#3b2b2f', 'mark': '#c2185b', 'last': '#8e6a75', 'good': '#3f8456', 'bad': '#c0392b', 'hole': '#c5d0c9', 'less': '#a3264f'},
                  stones=[macaron(c) for c in ('#ec93a0', '#b3cf92', '#f3cd6d', '#b8a0dc', '#8d5f42', '#f2e3c6')],
                  cloth=marble_white('#ccd6d2'),
                  pins=[skittle(lambda c=c: glaze(c), lambda: glaze('#fff6e4')) for c in ('#ec93a0', '#f3cd6d', '#9ccbb5')]),
    wood=dict(name='Turned Wood', foot=0.36, show=['stone-1', 'stone-3'], sounds=sounds('place', 'capture'),
              colors={'table': '#1f3040', 'ink': '#f3ead6', 'mark': '#ffd76a', 'last': '#d9a75a', 'good': '#8fd18a', 'bad': '#ef8a7a', 'hole': '#0e1822', 'less': '#ffc46b'},
              stones=[counter(m) for m in (walnut, cherry, lambda: stained('#2f8a80'), maple, oak, lambda: stained('#7c3f52'))],
              cloth=felt('#23374a'),
              pins=[skittle(m, brass) for m in (walnut, cherry, maple)]),
):
    # A flat foot shows more of its front edge than a round one. All must end equally low, for the page taps by that.
    for n, make in enumerate(s.stones, 1):
        s.sprite(f'stone-{n}', lambda: make(n), 'One of a heap, from the front and a little above. Its foot is on the lower part of the picture, and the next lies 0.37 of a stone higher', size=(1.2, 1), camera='stand', tilt=TILT, foot=s.foot, shadow=0.6)
    for n, make in enumerate(s.pins, 1):
        s.sprite(f'pin-{n}', lambda: make(n), 'One pin of a row, standing. Its foot is on the lower part of the picture', size=(0.8, 1.4), camera='stand', tilt=TILT, foot=0.24, shadow=0.8, px=150)
    if s.id == 'river':
        s.file('table', 'Raked sand, behind everything', (1200, 1200))
        if s.wants('table'):
            save(raked(), s.folder / 'table.webp', 58)
    else:
        s.picture('table', lambda: plank(9, 9, s.cloth, 0.2, edge=0, corner=0), 'What it all stands on, behind everything', size=(8, 8))


TONES = ['#8d9296', '#cfc6b6', '#5f666c', '#b58c70', '#9fa89a', '#7c6f6a']


def garden(steps=760):
    """The raked sand once more, as ground to stand on."""
    # Fine in the middle, and coarse far off, as far as the camera sees.
    x, y = (np.sign(t) * (np.abs(t) * 9 + np.abs(t) ** 6 * 50) for t in (side.ravel() / steps * 2 - 1 for side in np.mgrid[0:steps, 0:steps]))
    way = y + 0.3 * np.sin(x * 0.55 + 0.8) + 0.1 * np.sin(x * 1.3 + y * 0.3)
    ridge = np.abs(np.sin(way * math.pi * 1.7)) ** 0.7
    # It is pressed flat where the heaps stand.
    flat = np.clip((np.hypot(x * 0.55, y) - 1.0) / 1.2, 0, 1)
    n = np.arange(steps - 1)
    a = (n[:, None] * steps + n).ravel()
    return solid(np.stack([x, y, (ridge - 1) * 0.06 * flat], 1), np.stack([a, a + steps, a + steps + 1, a + 1], 1), sandstone('#dcc6a0'), smooth=80)


def cairn(x, y, size, first):
    up, out = 0.0, []
    for k in range(size):
        wide, high = 1.12 - 0.07 * k, 0.46 - 0.02 * k
        one = pebble_shape(wide, wide * 0.86, high, pebble(TONES[[0, 3, 1, 4, 2, 5][(k + first * 2) % 6]]), seed=first * 10 + k + 1, wobble=0.06)
        out.append(place(one, x + 0.03 * math.sin(k * 2.4 + first), y + 0.03 * math.cos(k * 1.7), up, turn=k * 50))
        up += high * 0.95
    return out


def heaps():
    """Three heaps, and two stones that have just been taken."""
    taken = [place(pebble_shape(0.95, 0.8, 0.42, pebble(tone), seed=seed, wobble=0.06), x, y, turn=30) for x, y, tone, seed in ((0.95, -1.35, TONES[3], 31), (-0.75, -1.5, TONES[2], 34))]
    return [cairn(-1.3, 0.25, 3, 0), cairn(0, 0, 5, 1), cairn(1.3, 0.35, 4, 2), taken]


art.cover(heaps, look=(0, -0.2, 0.86), distance=11.5, height=18, turn=-10, fstop=8, focus=(0, -0.4, 1), table=garden())
art.icon(lambda: cairn(0, 0, 4, 0), look=(0, 0, 0.84), distance=4.9, height=17, turn=-10, fstop=11, table=garden())
