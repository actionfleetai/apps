"""Draws the pictures of Euchre: blender/run games/euchre/art.py [oak/* cover …] [--draft]

The cards are shared (kit/art/cards). Its own are the table, a square block for
each suit, which lies in the middle and says what is trump, and a round button
that goes from dealer to dealer."""
from cupboard import *
from workshop import studio

art = Art(__file__)
CARDS = Path(__file__).resolve().parents[2] / 'kit/art/cards'
SUITS = ['clubs', 'diamonds', 'hearts', 'spades']


def mark(suit, pack, size=0.46):
    return svg(CARDS / 'source' / pack / f'{suit}.svg', size, size)


def block(suit, look, seed=0):
    """A square block with a face let into it, and the suit raised on that."""
    frame_, face, colours, pack = look
    body = tile(0.88, 0.88, 0.2, frame_, corner=0.15, edge=0.045, seed=seed)
    inside = tile(0.68, 0.68, 0.05, face, corner=0.08, edge=0.012, seed=seed + 7)
    return join(body, place(inside, 0, 0, 0.17, vary=0), extrude(mark(suit, pack), 0.03, enamel(colours[suit in ('diamonds', 'hearts')]), edge=0.01, z=0.216, seed=seed))


def button(body, star_, seed=0):
    """A turned button with a star let into it: whoever has it deals."""
    turned = lathe([(0.36, 0.0, 0.02), (0.44, 0.03, 0.03), (0.44, 0.12, 0.05), (0.34, 0.17, 0.02), (0.31, 0.145, 0.01), (0.0, 0.145)], body, seed, grain='x')
    return join(turned, extrude(star(5, 0.25, 0.46), 0.03, star_, edge=0.01, z=0.138, seed=seed))


def table(material, near, far, seeds=(3,), drawn=0, calm=0.0):
    """A table top under a lamp, of one board for each seed: `near` is how light its middle is, and `far` its corners.
    Cards and words lie on it, so its grain is `drawn` out along the boards, and `calm` takes some of it away."""
    wide = 9.2 / len(seeds)
    boards = [place(plank(wide, 10, material, 0.2, edge=0, corner=0, seed=seed, grain='y'), (n - (len(seeds) - 1) / 2) * wide, 0, vary=0) for n, seed in enumerate(seeds)]
    top = studio.shoot(boards, (9, 9), (1000, 1000), shadow=0, samples=40)
    colour = top[..., :3]
    if drawn:
        padded = np.concatenate([np.zeros((1, 1000, 3)), np.cumsum(np.pad(colour, ((drawn, drawn - 1), (0, 0), (0, 0)), 'reflect'), axis=0)])
        colour[:] = (padded[2 * drawn - 1:] - padded[:1 - 2 * drawn])[:1000] / (2 * drawn - 1)
    colour[:] = colour + (colour.mean(axis=(0, 1)) - colour) * calm
    x, y = np.meshgrid(np.linspace(-1, 1, 1000), np.linspace(-1, 1, 1000))
    d = np.clip(np.hypot(x + 0.08, y + 0.12) / 1.3, 0, 1)[..., None]
    colour *= near + (far - near) * d * d * (3 - 2 * d)
    return top


OAK = (walnut(), ivory(), ('#1d1c20', '#c0282b'), 'classic')
TAVERN = (steel(0.5), enamel('#1b2750'), ('#f7ecd4', '#f47a5c'), 'night')

for s in art.skins(
    oak=dict(
        name='Oak Table', from_=['cards/classic'], show=['trump-hearts', 'hearts-jack'],
        colors={'table': '#c79f68', 'ink': '#26190d', 'mark': '#143f78', 'on-mark': '#ffffff', 'last': '#e9b44c', 'good': '#0c5a34', 'bad': '#96231d', 'on-bad': '#ffffff'},
        top=lambda: table(oak(), 1.06, 0.84, seeds=(3, 11, 6, 20), drawn=22, calm=0.25), look=OAK, dealer=(enamel('#1f5746'), brass(0.2)), quality=62,
    ),
    tavern=dict(
        name='Tavern', from_=['cards/night'], show=['trump-spades', 'hearts-jack'],
        colors={'table': '#6e3524', 'ink': '#fbeedb', 'mark': '#ffd27a', 'on-mark': '#2b1408', 'last': '#e0a04a', 'good': '#b9e0a0', 'bad': '#ffb09a', 'on-bad': '#2b0f0c'},
        top=lambda: table(leather('#7a3b28'), 1.2, 0.62, calm=0.5), look=TAVERN, dealer=(ivory(), enamel('#1b2750')), quality=68,
    ),
):
    if s.wants('table'):
        save(s.top(), s.folder / 'table.webp', s.quality)
    s.file('table', 'The table under everything. It fills the screen, and only its middle is seen on a phone', (1000, 1000))
    for n, suit in enumerate(SUITS):
        s.sprite(f'trump-{suit}', lambda: block(suit, s.look, seed=n), f'The block for {suit}, square, seen from above. It lies in the middle of the table when {suit} are trump, and is what you tap to choose them', px=192)
    s.sprite('dealer', lambda: button(*s.dealer), 'The dealer’s button, round. It lies beside the name of whoever dealt', px=128)


# ---------- the pictures of the game ----------


def one(name):
    """A card of the shared pack."""
    return sheet(1.26, 1.76, card(), corner=0.09, h=0.012, face=picture(CARDS / 'classic' / f'{name}.webp'))


def lie(name, x, y, turn, z=0.0):
    return place(one(name), x, y, z, turn=turn, vary=0)


def scene():
    """Hearts are trump: both red jacks, right and left bower, take the ace. Two fives keep the score, as they always have."""
    pack_ = [lie('back', 2.55 + (n * 7 % 5) * 0.007, 2.5 + (n * 3 % 4) * 0.007, 14 + (n * 5 % 3) * 0.8, n * 0.02) for n in range(4)]
    return [
        lie('hearts-ace', -0.95, 1.05, 24), lie('spades-9', 1.15, 1.25, -21, 0.014),
        lie('diamonds-jack', -0.62, -0.42, 9, 0.03), lie('hearts-jack', 0.62, -0.55, -7, 0.046),
        *pack_,
        place(block('hearts', OAK), -2.05, -0.3, 0, turn=16, vary=0),
        place(button(enamel('#1f5746'), brass(0.2)), 2.1, 0.2, 0, turn=-12, vary=0),
        lie('spades-5', -2.6, 2.75, 12), lie('hearts-5', -2.35, 2.35, 34, 0.014),
    ]


art.cover(scene, look=(-0.05, 0.62, 0.05), distance=12.2, height=50, turn=-7, lens=78, fstop=5, focus=(0.2, -0.3, 0.05), table=oak())
# Small, only one thing can be read: the right bower, and the block of its suit.
art.icon(
    lambda: [lie('diamonds-jack', -0.42, 0.42, 17), lie('hearts-jack', 0.28, 0.3, -9, 0.016), place(block('hearts', OAK), -0.42, -0.62, 0.03, turn=12, scale=1.2, vary=0)],
    look=(0, 0.08, 0), distance=6.1, height=64, turn=-4, lens=85, fstop=8, table=oak(),
)
