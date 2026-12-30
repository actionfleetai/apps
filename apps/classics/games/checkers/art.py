"""Draws the pictures of Checkers: blender/run games/checkers/art.py [cherry/* cover …] [--draft]

Turned discs, seen from above: a man has rings cut into its face, a king a
crown of another wood or enamel let into it. Cherry and maple, black and red enamel, and glass from the sea."""
from cupboard import *

art = Art(__file__)

FRAME = 0.32
# Five points with a ball on each, over a band. Broad, to be read at 38 pixels.
CROWN = 'M -.36 -.22 L -.44 .2 L -.21 .02 L 0 .32 L .21 .02 L .44 .2 L .36 -.22 Z'


def crown(size):
    balls = circle(0.068).move(-0.44, 0.24) + circle(0.075).move(0, 0.36) + circle(0.068).move(0.44, 0.24)
    return (Symbol(trace(CROWN)) + balls).fit(size, size).centre()


def man(body, seed=0):
    """A disc off the lathe: a round shoulder, a deep ring and a small one about a low button."""
    return lathe([
        (0.385, 0), (0.42, 0.035, 0.03), (0.42, 0.145, 0.035), (0.335, 0.165, 0.012), (0.318, 0.128, 0.012), (0.285, 0.128, 0.012), (0.268, 0.155, 0.012),
        (0.165, 0.15, 0.01), (0.152, 0.122, 0.01), (0.128, 0.122, 0.01), (0.115, 0.148, 0.02), (0, 0.158),
    ], body, seed, 'x')


def king(body, metal, seed=0):
    """Thicker, with a flat face: a line of metal at its edge, and the crown."""
    disc_ = lathe([(0.385, 0), (0.43, 0.04, 0.03), (0.43, 0.2, 0.04), (0.36, 0.22, 0.01), (0, 0.22)], body, seed, 'x')
    return engrave(engrave(disc_, ring(0.352, 0.03), 0.012, metal), crown(0.56), 0.014, metal)


for s in art.skins(
    cherry=dict(
        name='Cherry and Maple', show=['light-man', 'dark-king'],
        colors={'table': '#2b2420', 'ink': '#f6ecdc', 'mark': '#ffd873', 'last': '#dd8226', 'good': '#9bd48a', 'bad': '#ef7f6a', 'numbers': '#e6dcc0', 'dark': '#8c3a22', 'light': '#ecd3a4'},
        light=maple(), dark=stained('#86351d'), pale=maple(), deep=stained('#525c4c'), wood=walnut(), line=maple(), metals=(stained('#7a2c18'), maple()),
    ),
    enamel=dict(
        name='Red and Black', show=['light-man', 'dark-king'],
        colors={'table': '#dcd8ce', 'ink': '#24272a', 'mark': '#0a5a9c', 'last': '#ffb21a', 'good': '#2f8a55', 'bad': '#c8402f', 'numbers': '#22282c', 'dark': '#1f2124', 'light': '#d0321f'},
        light=enamel('#d0321f'), dark=enamel('#1d1f22'), pale=enamel('#f1ede2'), deep=enamel('#8d9ba1'), wood=steel(0.1), line=ink('#24272a'), metals=(enamel('#fff1d2'), enamel('#f0b83f')),
    ),
    seaglass=dict(
        name='Sea Glass', show=['light-man', 'dark-king'],
        colors={'table': '#e8dcc6', 'ink': '#2c3a3c', 'mark': '#d9642f', 'last': '#e9a13b', 'good': '#2f8a6a', 'bad': '#c4452f', 'numbers': '#fff8ea', 'dark': '#1f4675', 'light': '#c9ebdd'},
        light=wax('#b5e6d6'), dark=wax('#17497a'), pale=painted('#f2ead8'), deep=stained('#ab8760'), wood=driftwood(), line=None, metals=(stained('#1b4a55'), ivory()),
    ),
):
    for side, metal in zip(('light', 'dark'), s.metals):
        s.sprite(f'{side}-man', lambda: man(s[side], side), f'The {side} man, seen from above')
        s.sprite(f'{side}-king', lambda: king(s[side], metal, side), f'The {side} king: thicker, with a crown let into it')
    for n in (8, 6, 10, 12):
        s.picture(
            'board' if n == 8 else f'board-{n}',
            lambda: chequered(n, n, s.pale, s.deep, frame=s.wood, border=FRAME, line=s.line, line_at=0.05, line_width=0.03, seed=f'board{n}'),
            f'The {n} × {n} board from above, with a frame {FRAME} squares wide. The square at the lower left is dark', size=(n + 2 * FRAME, n + 2 * FRAME), px=1000 if n == 8 else 600 if n == 6 else 900,
        )


def scene():
    """Late in a game: light is about to jump a man and then another, and a king looks on."""
    board = chequered(8, 8, maple(), stained('#525c4c'), frame=walnut(), border=0.6, line=maple(), seed='cover')
    kinds = {
        'l': man(maple(), 'l'), 'd': man(stained('#86351d'), 'd'),
        'L': king(maple(), stained('#7a2c18'), 'L'), 'D': king(stained('#86351d'), maple(), 'D'),
    }
    rows = ['.d...d..', '....d.d.', '.d......', '..l.d...', '.....D..', '..d.l...', '.....l.l', 'l...l...']
    return [board] + [place(kinds[one], *at(col, row, 8, 8), turn=-28 if one == 'D' else (row * 37 + col * 61) % 180) for row, line in enumerate(rows) for col, one in enumerate(line) if one != '.']


art.cover(scene, look=(0.9, 0.1, 0), distance=9.5, height=32, turn=-22, lens=85, fstop=6, focus=(1.5, -0.5, 0.2))
art.icon(lambda: [chequered(8, 8, maple(), stained('#525c4c'), frame=walnut(), border=0.6, line=maple(), seed='cover'), place(king(stained('#86351d'), maple(), 'D'), *at(4, 3, 8, 8), turn=-20)], look=(0.5, 0.5, 0.08), distance=3.4, height=48, turn=-18, lens=85, fstop=9)
