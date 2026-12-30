"""Draws the pictures of Word Guess: blender/run games/word-guess/art.py [enamel/* cover …] [--draft]

Five blank tiles for each skin: the page writes the letter over them, so that
any language fits. Square is in its place, round is elsewhere in the word, flat
is not in it. A tile is 1 cell in a picture of 1.2, and view.tsx may pull it
wider at its middle: keep the middle plain."""
import numpy as np
from PIL import Image, ImageDraw

from cupboard import *
from workshop import studio

art = Art(__file__)
BLANK = dict(size=1.2, px=160, samples=72)
ABOUT = {
    'empty': 'Where a letter will go: a shallow place in the table',
    'typed': 'A letter that is typed and not yet sent',
    'right': 'A letter in its place: a square tile',
    'near': 'A letter that is elsewhere in the word: a round tile, told by its shape',
    'none': 'A letter that is not in the word: flat, plain and easy to look past',
}


def within(shape, width):
    """A line of even width just inside a square with round corners, or a circle."""
    w, corner = shape
    return rect(w, w, corner) + rect(w - 2 * width, w - 2 * width, corner - width)


# ---------- enamel: plates like the numbers on old houses ----------


def plate(colour, line, round_=False):
    base = disc(0.5, 0.12, enamel(colour), 0.06) if round_ else tile(1, 1, 0.12, enamel(colour), 0.14, 0.06)
    return inlay(base, within((0.85, 0.425 if round_ else 0.095), 0.022), enamel(line))


def enamel_tiles():
    return {
        'typed': plate('#fdfcf7', '#27487c'),
        'right': plate('#1a4b9c', '#f6f3ea'),
        'near': plate('#d14a26', '#f6f3ea', True),
        'none': tile(1, 1, 0.04, paper('#cdc3ae'), 0.14, 0.012, grain='z'),
    }


# ---------- press: wooden letters on a printer's iron table ----------


def press_tiles():
    return {
        'typed': tile(1, 1, 0.3, maple(), 0.05, 0.02, seed=3),
        'right': tile(1, 1, 0.3, stained('#26709c'), 0.05, 0.02, seed=9),
        'near': inlay(disc(0.5, 0.3, stained('#ba4c28'), 0.03, seed=5), ring(0.43, 0.02), ink('#6a2412')),
        'none': tile(1, 1, 0.05, stained('#4b4038'), 0.05, 0.015, seed=6),
    }


# ---------- biscuit: icing, on a checked tablecloth ----------


def biscuit(shape, icing, top, seed):
    return join(slab(shape, 0.2, clay('#dba864'), 0.06, seed=seed), place(slab(top, 0.1, enamel(icing), 0.055), z=0.14))


def biscuit_tiles():
    square, top = rect(1, 1, 0.2), rect(0.84, 0.84, 0.16)
    return {
        'typed': biscuit(square, '#fffaf0', top, 1),
        'right': biscuit(square, '#5648a8', top, 2),
        'near': biscuit(circle(0.5), '#d9446a', circle(0.42), 3),
        'none': slab(square, 0.1, clay('#c08c55'), 0.04, seed=4),
    }


# ---------- the places for the letters ----------


def sunk(material, corner, deep=0.09):
    """A shallow place in the table: only what is inside it, so that it lies on any table."""
    block = cut(slab(rect(3, 3), 0.4, material, 0, grain='z'), place(slab(rect(1, 1, corner), 1, material, 0, grain='z'), z=0.4 - deep))
    picture = studio.shoot(block, (1.2, 1.2), (192, 192), shadow=0, samples=72)
    mask = Image.new('L', (768, 768))
    ImageDraw.Draw(mask).rounded_rectangle((64, 64, 703, 703), corner * 640, fill=255)
    picture[..., 3] = np.asarray(mask.resize((192, 192), Image.LANCZOS)) / 255
    return picture


def stitches(count=28):
    """A square sewn on the cloth."""
    path = np.array(rect(0.9, 0.9, 0.17, n=24).loops[0])
    path = np.concatenate([path, path[:1]])
    along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    threads = []
    for k in range(count):
        ends = [(k + part) / count * along[-1] for part in (0, 0.62)]
        threads += line([(np.interp(at, along, path[:, 0]), np.interp(at, along, path[:, 1])) for at in ends], 0.034).loops
    return extrude(Strokes(threads), 0.02, paper('#fbf8ef'), 0.009)


def checked(picture, stripes, much):
    """The cloth with stripes woven both ways: lightest where two light ones cross.
    Its threads are made faint, for they flicker behind the letters."""
    n = picture.shape[0]
    plain = picture[..., :3].mean((0, 1))
    light = np.arange(n) * stripes * 2 // n % 2
    checks = 1 + much * (light[:, None] + light[None, :] - 1)
    picture[..., :3] = np.clip((plain + 0.25 * (picture[..., :3] - plain)) * checks[..., None], 0, 1)
    return picture


# ---------- drawing them ----------

for s in art.skins(
    enamel=dict(
        name='Enamel', show=['tile-right', 'tile-near'], tiles=enamel_tiles, table=paper('#ece4d3'), checks=0, corner=0.14,
        colors={'table': '#e2dac6', 'ink': '#22303c', 'mark': '#1a4b9c', 'mark-ink': '#ffffff', 'last': '#c9bfa8', 'good': '#17694b', 'bad': '#b03a24', 'tile-ink': '#1d2b3a', 'right': '#1a4b9c', 'right-ink': '#fffdf6', 'near': '#cc4824', 'near-ink': '#fffdf6', 'none-ink': '#564d3e', 'key': '#fbf8f1', 'key-ink': '#22303c'},
    ),
    press=dict(
        name='Wooden type', show=['tile-typed', 'tile-near'], tiles=press_tiles, table=painted('#333c43'), checks=0, corner=0.05,
        colors={'table': '#2d3132', 'ink': '#f3eadb', 'mark': '#efc98e', 'mark-ink': '#2a1f14', 'last': '#5d6a72', 'good': '#8fcfae', 'bad': '#ef8a6a', 'tile-ink': '#2a1a10', 'right': '#28739f', 'right-ink': '#fff8ea', 'near': '#bb4e2a', 'near-ink': '#fff8ea', 'none-ink': '#cfc1b0', 'key': '#4a5157', 'key-ink': '#f6eee0'},
    ),
    biscuit=dict(
        name='Biscuits', show=['tile-right', 'tile-near'], tiles=biscuit_tiles, table=linen('#bcdadd'), checks=0.055, corner=None,
        colors={'table': '#9bb3b4', 'ink': '#27333c', 'mark': '#5648a8', 'mark-ink': '#ffffff', 'last': '#7f9ea1', 'good': '#0f5742', 'bad': '#8c1f3f', 'tile-ink': '#3a2a4a', 'right': '#5648a8', 'right-ink': '#fffaf0', 'near': '#c93a62', 'near-ink': '#fffaf0', 'none-ink': '#4f2e0e', 'key': '#f6fafa', 'key-ink': '#27333c'},
    ),
):
    tiles = s.tiles()
    if s.corner is None:
        s.sprite('tile-empty', stitches, ABOUT['empty'], **BLANK)
    else:
        if art.wants(f'{s.id}/tile-empty'):
            save(sunk(s.table, s.corner), s.folder / 'tile-empty.webp')
        s.file('tile-empty', ABOUT['empty'], (192, 192))
    for kind, thing in tiles.items():
        s.sprite(f'tile-{kind}', thing, ABOUT[kind], **BLANK, shadow=0.6 if kind == 'none' else 1.0)
    if art.wants(f'{s.id}/table'):
        # Along the grain, paper and cloth come out in streaks.
        picture = studio.shoot(plank(13, 13, s.table, 1, edge=0, corner=0, grain='z'), (12, 12), (900, 900), shadow=0, samples=48)
        save(checked(picture, 8, s.checks) if s.checks else picture, s.folder / 'table.webp')
    s.file('table', 'What lies behind everything, from above. It is cut to the shape of the screen, so keep it even', (900, 900))


# ---------- the start screen ----------


def uncrossed(loop):
    """The outline without its small knots. The sans font has them in its inner corners,
    and a plate cut along a line that crosses itself gets holes."""
    n = len(loop)
    for k in range(n):
        for far in range(2, min(9, n // 2 + 1)):
            a, b, c, d = (loop[(k + step) % n] for step in (0, 1, far, far + 1))
            ways = np.column_stack([b - a, c - d])
            if abs(np.linalg.det(ways)) < 1e-9:
                continue
            along = np.linalg.solve(ways, c - a)
            if (along > 1e-6).all() and (along < 1 - 1e-6).all():
                rest = [loop[(k + step) % n] for step in range(far + 1, n + 1)]
                return uncrossed(np.array([a + along[0] * (b - a), *rest]))
    return loop


def capital(one):
    return Symbol([uncrossed(loop) for loop in letter(one, 0.5, 'sans').loops])


def lettered(word, answer, tiles, y):
    """One guess, laid out by hand: no two tiles quite straight."""
    shake = np.random.default_rng(sum(map(ord, word)))
    faces = {'none': ink('#6f6656'), 'near': enamel('#f6f3ea'), 'right': enamel('#f6f3ea')}
    row = []
    for k, one in enumerate(word):
        kind = 'right' if answer[k] == one else 'near' if one in answer else 'none'
        thing = inlay(tiles[kind], capital(one), faces[kind])
        row.append(place(thing, (k - 2) * 1.13 + shake.uniform(-0.03, 0.03), y + shake.uniform(-0.03, 0.03), turn=shake.uniform(-4, 4)))
    return row


def scene():
    tiles = enamel_tiles()
    # No letter comes twice in a guess, so one look at the word marks it.
    rows = [tile for n, word in enumerate(('HOUSE', 'STEAL', 'LEAPT', 'PLATE')) for tile in lettered(word, 'PLATE', tiles, (1.5 - n) * 1.15)]
    spare = [('M', -4.3, 1.75, 14), ('B', -4.05, -1.5, -11), ('N', 4.35, 1.2, -16), ('R', 4.45, -1.35, 9), ('I', -1.2, 3.1, 20), ('C', 1.5, -2.95, -8)]
    return rows + [place(inlay(tiles['typed'], capital(one), ink('#1d2b3a')), x, y, turn=turn) for one, x, y, turn in spare]


wall = [plank(96, 96, paper('#ece4d3'), 1, edge=0, corner=0, grain='z')]
# The middle two thirds are all that a wide start screen shows.
art.cover(scene, table=wall, look=(0.05, 0, 0), distance=22.5, height=62, turn=-7, light=45, fstop=5.6, samples=96)


def badge():
    tiles = enamel_tiles()
    return [place(inlay(tiles['near'], capital('G'), enamel('#f6f3ea')), 0.42, 0.42, turn=-8), place(inlay(tiles['right'], capital('W'), enamel('#f6f3ea')), -0.2, -0.2, 0.125, turn=8)]


art.icon(badge, table=wall, look=(0.1, 0.08, 0.1), distance=4.4, height=72, light=45)
