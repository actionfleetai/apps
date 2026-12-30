"""Draws the pictures of Five in a Row: blender/run games/gomoku/art.py [linen/* cover …] [--draft]

Two sets of stones. Glazed buttons for a stitched linen cloth: the dark ones have
four holes, the light ones two. And enamel medals for a board of night-blue
leather: a silver moon on the dark ones, a gold sun on the light ones. The board
has no lines: the page draws them, for boards of any size."""
import tempfile

from PIL import Image, ImageFilter

from cupboard import *

art = Art(__file__)


def button(material, thread, holes, seed=0):
    """A fired button: a round rim, a hollow, and thread through its holes."""
    body = lathe([(0.3, 0), (0.42, 0.045, 0.03), (0.445, 0.1, 0.035), (0.4, 0.155, 0.04), (0.315, 0.125, 0.05), (0.24, 0.1, 0.05), (0, 0.095)], material, seed)
    spots = [(-0.1, 0), (0.1, 0)] if holes == 2 else [(-0.095, -0.095), (0.095, 0.095), (0.095, -0.095), (-0.095, 0.095)]
    body = cut(body, join(*[place(disc(0.05, 0.4, material, edge=0), x, y, -0.1) for x, y in spots]), inside=ink('#1d1a1a'))
    stitches = [spots] if holes == 2 else [spots[:2], spots[2:]]
    return join(body, *[place(strand(math.dist(a, b), thread), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.075, turn=math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))) for a, b in stitches])


def strand(long, thread):
    return rounded_box(long + 0.05, 0.06, 0.055, 0.026, thread)


def medal(metal, colour, sign, seed=0):
    """Enamel in a metal rim, with a sign of the same metal in it."""
    rim = lathe([(0.41, 0), (0.44, 0.03, 0.02), (0.44, 0.12, 0.03), (0.385, 0.14, 0.02), (0.37, 0.09, 0.01), (0, 0.085)], metal, seed)
    field = lathe([(0.374, 0.08), (0.372, 0.108, 0.01), (0, 0.118)], colour, seed)
    return join(rim, field, place(extrude(sign, 0.045, metal, edge=0.014), 0, 0, 0.1))


def moon():
    """The outline between two circles: outside one, inside the other."""
    r, q, off = 0.235, 0.2, 0.115
    x = (r * r - q * q + off * off) / (2 * off)
    a, b = math.acos(x / r), math.acos((x - off) / q)
    outer = [(r * math.cos(t), r * math.sin(t)) for t in np.linspace(a, 2 * math.pi - a, 48)]
    inner = [(off + q * math.cos(t), q * math.sin(t)) for t in np.linspace(2 * math.pi - b, b, 40)]
    return outline(outer + inner[1:-1]).turn(-32).centre()


def sun():
    return star(8, 0.27, 0.52)


def cloth(s):
    """A square of leather. Drawn a third as large as it is, so that its grain is not mere noise from this far."""
    return rounded_box(5.2, 5.2, 0.04, 0.017, s.ground)


def calm(file, by=0.75):
    """Takes most of the grain out of a ground: at full strength it is louder than the lines on it."""
    image = Image.open(file).convert('RGBa')
    soft = np.asarray(image.filter(ImageFilter.GaussianBlur(9)), dtype=float)
    own = np.asarray(image, dtype=float)
    # Beyond the edge there is nothing, and that must not darken it.
    soft = soft[..., :3] / np.maximum(soft[..., 3:], 1) * own[..., 3:]
    mixed = np.dstack([own[..., :3] * (1 - by) + soft * by, own[..., 3]])
    save(Image.fromarray(mixed.clip(0, 255).astype('uint8'), 'RGBa').convert('RGBA'), file)


def weave(colour, px=1040, thread=5.2, seed=3):
    """Linen seen from above, thread by thread: from this far the cupboard's own is a
    blur. No two threads are as thick or as light, so no pattern shows when it is made smaller."""
    rng = np.random.default_rng(seed)

    def threads():
        """For each point across: which thread it is on, and how high its back is there."""
        edges = np.cumsum(np.clip(rng.normal(thread, thread * 0.17, int(px / thread * 1.4)), thread * 0.6, thread * 1.5))
        n = np.searchsorted(edges, np.arange(px) + 0.5)
        start = np.concatenate([[0], edges])[n]
        return n, np.sin(math.pi * np.clip((np.arange(px) + 0.5 - start) / (edges[n] - start), 0, 1)) ** 0.7

    def slubs(count):
        """How light each thread is along its way: slowly thicker and thinner."""
        spots = rng.normal(0, 1, (count, 22)) + rng.normal(0, 0.8, (count, 1))
        way = np.linspace(0, 20.999, px)
        k, t = way.astype(int), way % 1
        t = t * t * (3 - 2 * t)
        return spots[:, k] * (1 - t) + spots[:, k + 1] * t

    (i, up), (j, across) = threads(), threads()
    warp, weft = slubs(i.max() + 1)[i].T, slubs(j.max() + 1)[j]
    over = ((i[None, :] + j[:, None]) % 2)[..., None]
    back = np.where(over[..., 0], up[None, :], across[:, None])
    light = 0.8 + 0.2 * back + 0.026 * np.where(over[..., 0], warp, weft) + 0.012 * over[..., 0]
    # The window is at the top left, and the edge is folded under.
    y, x = np.mgrid[0:px, 0:px] / px
    light *= 1.05 - 0.07 * (x + y) / 2
    edge = np.minimum(np.minimum(x, 1 - x), np.minimum(y, 1 - y)) * px
    light *= 1 - 0.16 * np.exp(-edge / 3) + 0.05 * np.exp(-((edge - 9) / 3) ** 2) - 0.07 * np.exp(-((edge - 17) / 1.6) ** 2)
    rgb = np.array([int(colour[k:k + 2], 16) for k in (1, 3, 5)]) / 255
    # In the dips the cloth is warmer, not only darker.
    return np.clip(light[..., None] ** np.array([0.92, 1.0, 1.12]) * rgb, 0, 1)


for s in art.skins(
    linen=dict(
        name='Buttons on Linen', show=['dark', 'light'],
        colors={'table': '#2f4a4a', 'ink': '#f3ecdd', 'line': '#6b5a44', 'mark': '#d9572f', 'last': '#d9572f', 'good': '#d9572f', 'bad': '#b3301c'},
        dark=lambda: button(glaze('#22365f', speckle=0.3), linen('#e8dcc0'), 4), light=lambda: button(glaze('#f8f1e0', speckle=0.15), linen('#c8502f'), 2),
    ),
    night=dict(
        name='Sun and Moon', show=['light', 'dark'],
        colors={'table': '#171a2b', 'ink': '#efe6d2', 'line': '#c79f52', 'mark': '#7fd0c8', 'last': '#7fd0c8', 'good': '#7fd0c8', 'bad': '#ef7d66'},
        dark=lambda: medal(steel(0.1), enamel('#742a5e'), moon()), light=lambda: medal(gold(0.1), enamel('#f1ead8'), sun()),
        ground=leather('#2c3f6b'),
    ),
):
    for side in ('dark', 'light'):
        s.sprite(side, s[side], f'The {side} stone from above, 0.88 of the picture wide', samples=96)
    about = 'The ground, for boards of any size: the page draws the lines, and leaves 0.9 of a cell free around them'
    if s.id == 'linen':
        if s.wants('board'):
            save(weave('#d8c6a0'), s.folder / 'board.webp', 62)
        s.file('board', about, (1040, 1040))
    else:
        s.picture('board', lambda: cloth(s), about, size=(5.23, 5.23), px=1100, quality=95)
        if s.wants('board'):
            calm(s.folder / 'board.webp')


# ---------- the pictures of the game ----------

DARK = button(glaze('#22365f', speckle=0.3), linen('#e8dcc0'), 4)
LIGHT = button(glaze('#f8f1e0', speckle=0.15), linen('#c8502f'), 2)


def sewn(size, thread):
    """The lines of a board as stitches that lie on the cloth, two from point to point."""
    stitch = rounded_box(0.4, 0.06, 0.06, 0.029, thread)
    half = (size - 1) / 2
    steps = np.arange(-half, half + 0.1, 0.5)
    out = []
    for n in range(size):
        for step in steps:
            wobble = (n * 7 + round(step * 2) * 5) % 5 - 2
            out += [place(stitch, step, n - half, -0.02, turn=wobble), place(stitch, n - half, step, -0.02, turn=90 + wobble)]
    return out


def scene(rows, size=15):
    """The middle of a game on linen: x is dark, o light."""
    file = Path(tempfile.gettempdir()) / 'gomoku-linen.png'
    Image.fromarray((weave('#d9ccb4', 3000, 9) * 255).astype('uint8')).save(file)
    ground = place(sheet(size + 0.8, size + 0.8, linen('#d8c6a0'), corner=0.05, face=picture(file, 0)), 0, 0, -0.02)
    things = [ground, *sewn(size, linen('#75603f'))]
    for row, line_ in enumerate(rows):
        for col, one in enumerate(line_):
            if one != '.':
                x, y = at(col, row, len(line_), len(rows))
                things.append(place(DARK if one == 'x' else LIGHT, x, y, 0, turn=(row * 41 + col * 67) % 180))
    return things


GAME = [
    '...........',
    '...o...x...',
    '....o.oox..',
    '...x.xox...',
    '....oxxo...',
    '...o.xxo...',
    '...oxox....',
    '..x..o.....',
    '...........',
]
art.cover(lambda: scene(GAME), look=(0.1, 0.2, 0), distance=12.5, height=36, turn=-24, lens=85, fstop=5.6, focus=(0, -0.4, 0.1), table=stained('#2f4a4a'))
art.icon(lambda: scene(['.....', '..x..', '.xo..', '.....', '.....']), look=(-0.35, 0.55, 0), distance=4.3, height=48, turn=-20, lens=85, fstop=8, focus=(-0.3, 0.3, 0.1), table=stained('#2f4a4a'))
