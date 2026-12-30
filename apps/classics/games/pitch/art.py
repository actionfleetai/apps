"""Draws the pictures of Pitch: blender/run games/pitch/art.py [farmhouse/* cover …] [--draft]

The cards are shared (kit/art/cards). Its own are the table, a counter for each
point of a hand, and what lies before the dealer. The counters are told apart
by their sign alone: up, down, J, the same J the other way round in light and
dark, a star, a plus."""
from PIL import Image, ImageFilter

from cupboard import *
from workshop import studio

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards'

ARROW = [(0, 0.27), (0.26, 0.0), (0.1, 0.0), (0.1, -0.25), (-0.1, -0.25), (-0.1, 0.0), (-0.26, 0.0)]
SIGNS = {
    'high': (lambda: outline(ARROW), 'high, the highest trump: an arrow up'),
    'low': (lambda: outline([(x, -y) for x, y in ARROW]), 'low, the lowest trump: an arrow down'),
    'jack': (lambda: letter('J', 0.46, 'serif').bolder(0.012), 'the jack of trumps: J'),
    'off': (lambda: letter('J', 0.42, 'serif').bolder(0.012) + ring(0.37, 0.03), 'the off jack: J, light and dark the other way round'),
    'joker': (lambda: star(5, 0.31, 0.45), 'a joker: a star'),
    'game': (lambda: outline([(0.09, 0.27), (0.09, 0.09), (0.27, 0.09), (0.27, -0.09), (0.09, -0.09), (0.09, -0.27), (-0.09, -0.27), (-0.09, -0.09), (-0.27, -0.09), (-0.27, 0.09), (-0.09, 0.09), (-0.09, 0.27)]), 'game, the most in card points: a plus'),
}


def horseshoe(metal, h=0.09, seed=0):
    """Open at the top, with its nail holes."""
    def curve(r, lean, end):
        """One edge, from heel to heel: rounder at the toe than at the heels."""
        return [(r * math.sin(t) * (1 - lean * max(0, math.cos(t))), -r * 1.08 * math.cos(t) + 0.02) for t in np.linspace(-end, end, 60)]
    outer, inner = curve(0.44, -0.02, 2.45), curve(0.285, -0.02, 2.36)
    shoe = slab(outline([(x, y) for x, y in outer] + [(x, y) for x, y in inner[::-1]]), h, metal, edge=0.022, foot=0.01, seed=seed)
    nails = [(0.365 * math.sin(a), -0.365 * 1.08 * math.cos(a) + 0.02) for a in (-1.95, -1.5, -1.05, 1.05, 1.5, 1.95)]
    return holes(shoe, nails, r=0.03, deep=0.05, bowl=False, lip=0.008, inside=ink('#1d1a18'))


def button(material, thread):
    """A big button, sewn on with a cross."""
    round_ = holes(disc(0.43, 0.13, material, edge=0.045, rim=0.09, dish=0.04), [(x, y) for x in (-0.1, 0.1) for y in (-0.1, 0.1)], r=0.05, deep=0.06, bowl=False, lip=0.01, inside=ink('#3a1512'))
    return join(round_, extrude(line([(-0.1, -0.1), (0.1, 0.1)], 0.045) + line([(-0.1, 0.1), (0.1, -0.1)], 0.045), 0.03, thread, edge=0.012, z=0.085))


def boards(colour='#6f2c22'):
    """Barn boards under old red paint, with the gaps between them."""
    wood, wide = stained(colour, 0.12), 12 / 7
    gaps = place(plank(12.6, 12.6, ink('#1f0d0a'), 0.2, edge=0, corner=0), z=-0.03)
    one = lambda k: slab(rect(wide * 0.988, 12.6, 0.02), 0.16, wood, edge=0.02, seed=f'board/{k}', grain='y')
    return [gaps] + [place(one(k), (k - 3) * wide, 0, -0.16, vary=0) for k in range(7)]


def quilt():
    """A patchwork of washed cotton: pale all over, so that words can lie on it."""
    cream, sky, rose, corn = '#f3ecdd', '#d3e0e4', '#eed8cb', '#efe4bf'
    n, one = 27, 12 / 27
    out = [plank(12.6, 12.6, felt('#e6dcc8'), 0.2, edge=0, corner=0)]
    cloths = {colour: rounded_box(one * 1.004, one * 1.004, 0.2, 0.025, felt(colour)) for colour in (cream, sky, rose, corn)}
    for j in range(n):
        for i in range(n):
            # Nine-patches, each of one colour, between plain blocks.
            block = (i // 3 + j // 3) % 2 == 0
            colour = (sky, rose, corn)[(i // 3 + j // 3 * 2) % 3] if block and (i % 3 + j % 3) % 2 == 0 else cream
            out.append(place(cloths[colour], (i - 13) * one, (j - 13) * one, -0.18))
    # Quilted along the seams between the blocks.
    dashes = Strokes([])
    for k in range(1, 9):
        off = (k * 3 - 13.5) * one - 0.07
        for t in np.arange(-6, 6, 0.2):
            dashes += line([(off, t), (off, t + 0.1)], 0.018) + line([(t, off), (t + 0.1, off)], 0.018)
    return [*out, extrude(dashes, 0.006, felt('#c3b59b'), edge=0, z=0.02)]


def calm(shot, soft):
    """What lies behind words: the same thing with less in it to read."""
    picture_ = Image.fromarray((np.clip(shot[..., :3], 0, 1) * 255).astype('uint8'))
    return Image.blend(picture_, picture_.filter(ImageFilter.GaussianBlur(9)), soft)


for s in art.skins(
    farmhouse=dict(
        name='Farmhouse', from_=['cards/classic'], show=['dealer', 'hearts-jack'],
        colors={'table': '#642a23', 'ink': '#fbf1e0', 'mark': '#ffd76a', 'on-mark': '#2a2310', 'last': '#e9b44c', 'good': '#c9ecaa', 'bad': '#ffb9a0', 'clubs': '#23262e', 'diamonds': '#c8322b', 'hearts': '#c8322b', 'spades': '#23262e'},
        light=boxwood(0.25), dark=ebony(0.25), dealer=lambda: horseshoe(steel(0.5)), top=boards, soft=0.45, dealt='a horseshoe',
    ),
    quilt=dict(
        name='Quilt', from_=['cards/four-colour'], show=['dealer', 'spades-jack'],
        colors={'table': '#ece4d4', 'ink': '#26303c', 'mark': '#a8401c', 'on-mark': '#ffffff', 'last': '#c98a1b', 'good': '#17693c', 'bad': '#b3261e', 'clubs': '#17994f', 'diamonds': '#2371dd', 'hearts': '#e23744', 'spades': '#23262e'},
        light=glaze('#fbf5e8'), dark=glaze('#2b5278'), dealer=lambda: button(glaze('#c93a2b'), linen('#fbf5e8')), top=quilt, soft=0.3, dealt='a red button',
    ),
):
    for name, (sign, about) in SIGNS.items():
        ground, line_ = (s.dark, s.light) if (name == 'off') != (s.id == 'quilt') else (s.light, s.dark)
        s.sprite(f'point-{name}', lambda: inlay(disc(0.45, 0.13, ground, edge=0.05, rim=0.055, dish=0.025), sign(), line_, z=0.105), f'The counter for {about}. 1 × 1, seen at 20 to 34 px', px=112)
    s.sprite('dealer', s.dealer, f'Marks who dealt: {s.dealt}, 1 × 1. Seen at 20 px', px=112)
    if s.wants('table'):
        save(calm(studio.shoot(s.top(), (12, 12), (1200, 1200), shadow=0, samples=24), s.soft), s.folder / 'table.webp', 58)
    s.file('table', 'The table from above, behind everything. A phone shows its middle from top to bottom, a wide screen from side to side', (1200, 1200))


# ---------- the pictures of the game ----------


def one(name):
    """A card of a shared pack."""
    return sheet(1.26, 1.76, card(), corner=0.09, h=0.012, face=picture(CARDS / 'classic' / f'{name}.webp'))


def counter(name, x, y, z=0.0, scale=0.8):
    return place(inlay(disc(0.45, 0.13, boxwood(0.25), edge=0.05, rim=0.055, dish=0.025, seed=name), SIGNS[name][0](), ebony(0.25), z=0.105), x, y, z, turn=6, scale=scale)


def scene():
    """The four that count, high, low, jack and game, and the dealer's horseshoe."""
    hand = [('hearts-ace', -1.62, 0.1, 9), ('hearts-2', -0.52, 0.32, 3), ('hearts-jack', 0.6, 0.3, -4), ('hearts-10', 1.7, 0.05, -10)]
    cards = [place(one(name), x, y, n * 0.016, turn=turn, vary=0) for n, (name, x, y, turn) in enumerate(hand)]
    marks = [counter(name, x, y) for name, x, y in (('high', -1.72, -1.3), ('low', -0.58, -1.12), ('jack', 0.58, -1.14), ('game', 1.7, -1.36))]
    pack = [place(one('back'), -1.75 + (n * 7 % 5 - 2) * 0.01, 2.75 + (n * 3 % 4 - 1) * 0.012, n * 0.016, turn=68 + (n * 5 % 4 - 1.5) * 0.8, vary=0) for n in range(16)]
    return [*cards, *marks, *pack, place(horseshoe(steel(0.5)), 1.35, 2.3, 0, turn=-24, scale=1.5)]


art.cover(scene, look=(0, 0.36, 0), distance=12.4, height=48, turn=-7, lens=74, fstop=5.6, focus=(0.3, -0.2, 0.05), table=boards(), samples=48)
art.icon(
    lambda: [place(one('spades-ace'), -0.42, 0.3, 0, turn=13, vary=0), place(one('hearts-jack'), 0.38, 0.22, 0.02, turn=-8, vary=0), place(horseshoe(steel(0.5)), 0.0, -0.8, 0.05, turn=8, scale=1.0)],
    look=(0, -0.03, 0), distance=6.7, height=62, turn=-4, lens=85, fstop=8, table=boards(),
)
