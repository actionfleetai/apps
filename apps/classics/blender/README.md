# The workshop

`cupboard.py` has the woods, the stones, the shapes and the light with which a
game's `art.py` draws its pieces, its boards and its cover. Blender does the
work, without a window. Get it once:

```bash
uv venv --python 3.11 ~/.cache/classics-blender && uv pip install --python ~/.cache/classics-blender bpy==4.5.18 pillow numpy --extra-index-url https://download.blender.org/pypi/
```

```bash
blender/run games/chess/art.py
```

`run` holds a lock: one render at a time on one machine. `CLASSICS_PY` is the
Python to use, if it is somewhere else.

## A whole art.py

```python
"""Draws the pictures of Reversi: blender/run games/reversi/art.py"""
from cupboard import *

art = Art(__file__)
FELT = {'table': '#4a6f5e', 'ink': '#f4ead8', 'mark': '#ffe08a', 'last': '#ffc76a', 'good': '#a8e6a0', 'bad': '#ffb3a6'}
CANDY = {'table': '#f6d9c4', 'ink': '#40322b', 'mark': '#2f6f9f', 'last': '#b5532f', 'good': '#2f7a4a', 'bad': '#b3322a'}

for s in art.skins(
    felt=dict(name='Felt', show=['light', 'dark'], colors=FELT,
              light=ivory(), dark=ebony(), wood=walnut(), cloth=felt('#2f6b4c')),
    candy=dict(name='Candy', show=['light', 'dark'], colors=CANDY,
               light=glaze('#f7efe2'), dark=glaze('#c8452f'), wood=painted('#e8b04a'), cloth=felt('#8fc4b4')),
):
    for side in ('light', 'dark'):
        s.sprite(side, disc(0.42, 0.15, s[side], edge=0.06), f'The {side} disc, seen from above')
    s.picture('board', lambda: inlay(tray(8, 8, s.wood, 0.2, 0.4, s.cloth), grid(8, 8), ink('#1c3228')),
              'The 8 × 8 board with a rim 0.4 of a cell wide', size=(8.8, 8.8))


def scene():
    board = inlay(tray(8, 8, walnut(), 0.2, 0.4, felt('#2f6b4c')), grid(8, 8), ink('#1c3228'))
    white, black = (disc(0.42, 0.15, m, edge=0.06) for m in (ivory(), ebony()))
    rows = ['.x.o....', '.xxo.x..', '.oxxxo..', '..oxoxx.', '..xooo..', '.x.oxx..', '....o...', '........']
    return [board] + [place(black if c == 'x' else white, *at(i, j, 8, 8)) for j, row in enumerate(rows) for i, c in enumerate(row) if c != '.']


art.cover(scene, look=(-0.5, 0.3, 0), distance=11, height=30, turn=-24, fstop=7)
art.icon(scene, look=(0, 0.5, 0), distance=5, height=34, turn=-24, fstop=9)
```

That writes `art/felt/light.webp`, `dark.webp`, `board.webp` and `skin.json`, the
same for `candy`, and `art/cover.webp` and `art/icon.webp`. What a skin is given by
name goes into skin.json if it is one of these; the rest is yours, as `s.wood` or
`s['wood']`:

| | |
|---|---|
| `name`, `show` | Its name, and up to four parts that show what it is like |
| `colors` | `table`, `ink`, `mark`, `last`, `good` and `bad`, all six, and your own |
| `by`, `license` | `Actionfleet` and `CC0-1.0`, if left out |
| `from_` | The shared packs it uses, `from_=['cards/classic']`: with the `_`, as `from` is a word of Python |
| `sounds` | As in `kit/web/skin.ts` |

- After the script, name what to draw again: `art.py felt/board`, `art.py 'white-*' cover`.
- `--draft` is quick and rough, to find the composition of a cover.
- `--proof DIR` also puts every part on its skin's `table` colour at 45 and 90
  points to a cell, and then the parts in `show` on its `board`, on light and on dark
  cells. Look at that, not at the files. If the pieces go on points, or on fewer cells
  than fit, say how many: `s.picture('board', …, size=(8.8, 8.8), places=(7, 7))`.
- `--out DIR` writes somewhere else.
- `skin.json` lists the parts whose files are there; those not drawn yet are named as
  it is written. Its `colors` are yours to edit: what is in the file wins over `art.py`.
  A part you made another way stays, or say `s.file('name', 'about')`.
- `quality=` is how much of a picture its file keeps: 86 for a sprite and a cover, 80
  for a board. Every `sprite`, `picture`, `cover` and `icon` takes its own, and
  `Art(__file__, quality=82)` sets it for all but boards. A table of cloth or
  leather is mostly fine grain: 50 to 60 does, and is a third of the size.
- Give a picture as `lambda: …` when it takes long to make: it is not made when it
  is not asked for.

## Measures

**1 is a cell.** A piece 0.8 wide fills 0.8 of its square, on the board and in the
cover too. Angles are in degrees. x goes to the right, y up the board, z up from
the table. A shape stands on z = 0 at x = y = 0. A board has its top at z = 0, so
pieces need no height. `at(col, row, cols, rows)` is the middle of a cell.

- `camera='top'` looks straight down: boards, tiles, discs, cards, dice.
- `camera='stand'` looks across, `STAND` = 34° down: chessmen and pawns. The middle
  of the foot is `foot` (0.33) cells above the lower edge, so give a tall piece
  `size=(1, 1.6)` and put it with `size: [1, 1.6], dy: -0.6` in the view.

The light comes from the top left in both, and shadows fall to the lower right.
They are soft, stay in the picture, and are right on any ground.

## The shelves

![Every material](samples/materials.webp)

A material is a function: `walnut()`, `glaze('#c8452f')`. `materials()` has them all
by name. Colours are what you see: a `#c8452f` enamel looks `#c8452f`.

![As wide as a board](samples/boards.webp)

A material that is fine on a pawn may be too loud under one. On a board, look at the
whole of it, with pieces. Marble has long veins that run one way: a few across a board, and
closer together in a small piece. Another `seed=` puts them elsewhere.

Two lights are only in the parts of a skin, not in a cover, where the room does it: a flat
top of metal is lit as if it rose to its middle, and what lies under glass is a bright card.
So a marble looks the same on a board as alone.

| | |
|---|---|
| Woods | `maple` `boxwood` `cherry` `walnut` `oak` `pine` `ebony` `(coat=…)`, `driftwood()`, `stained(colour)` with the grain showing, `painted(colour)` |
| Stones | `marble_white(vein)` `marble_black(vein)` `slate(colour)` `jade(colour)` `sandstone(colour)` `granite(colour)` `pebble(colour)` |
| Fired, blown, poured | `glaze(colour, speckle=0)` `enamel(colour)` `glass(colour, rough=0)` `terracotta(colour)` `clay(colour)` `plastic(colour)` `rubber(colour)` `wax(colour)` `ivory(colour)` `lacquer(colour)` |
| Metals | `brass(worn)` `gold(worn)` `copper(worn)` `steel(worn)`. For two sides take `steel` against `gold` or `copper`: `brass` and `gold` are too near on a phone |
| Cloth, hide, paper | `felt(colour)` `linen(colour, threads=30)` `leather(colour)` `paper(colour)` `card(colour)` `cork(colour)` |
| Lines and letters | `ink(colour)`, and `picture(file)` for a drawing on a `sheet` |

`shade(colour, by)` is lighter or darker, `blend(a, b, t)` between two.

Every shape takes `seed=`, a number or a word: another piece of the same wood.
`grain='x'`, `'y'` or `'z'` is the way it runs. Parts of a skin and copies made with
`place` differ by themselves.

## Shapes

![Shapes](samples/things.webp)

| Turned | |
|---|---|
| `lathe(points, material)` | From a profile: `(r, z)` from the foot to the top, `(r, z, round)` for a round corner, or the `d` of an SVG path. One that ends where it began makes a ring |
| `disc(r, h, material, edge, rim, dish)` | A counter; `rim` is raised, `dish` deep |
| `coin(r, h, material, rim, reeded)` | `reeded` is how many ribs its side has. From above it stays round |
| `sphere(r, material)` | It stands on z = 0 as all shapes do: its middle is at z = r. To have the middle at height `z`, `place(sphere(r), z=z - r)` |
| `stone(r, h, material)`, `pebble_shape(w, d, h, material)` | |
| `figure(points, material, add=[…], cut_out=[…])` | A turned piece with parts joined on and hollows cut out |
| `chessman(kind, material, r=, h=)` | `CHESSMEN`: pawn, rook, knight, bishop, queen, king |

A pawn of your own, and one of two parts:

```python
FOOT = [(0.3, 0), (0.31, 0.03, 0.02), (0.31, 0.09, 0.035), (0.265, 0.13, 0.015), (0.25, 0.16, 0.015)]
SWEEP = [(0.2, 0.2, 0.06), (0.125, 0.33, 0.18), (0.095, 0.5, 0.2)]
COLLAR = [(0.1, 0.555, 0.02), (0.185, 0.575, 0.012), (0.185, 0.605, 0.012), (0.115, 0.625, 0.01)]
HEAD = [(0.17 * math.cos(a), 0.75 + 0.17 * math.sin(a)) for a in np.linspace(-0.8, math.pi / 2, 24)]
pawn_ = lathe([*FOOT, *SWEEP, *COLLAR, *HEAD], maple())

body = lathe([*FOOT, *SWEEP, *COLLAR, (0.1, 0.64)], painted('#2f6f9f'))
peg = join(body, place(sphere(0.17, painted('#e8b04a')), z=0.58))
```

They are the first two in the third row of the picture. A large `round`, as in `SWEEP`,
makes a curve of two straight lines. A long straight cone looks cut with a knife: give it
points on the way, each with a large `round`. A ball needs a collar to sit on.

| Square and flat | |
|---|---|
| `rounded_box(w, d, h, round, material)` | |
| `tile(w, d, h, material, corner, edge)` | |
| `slab(outline, h, material, edge)` | Any outline without holes |
| `sheet(w, d, material, corner, face=, bend=)` | A card; `face=picture('…/queen.webp')` |
| `die(top, front, material, pips)` | From the top it shows `top`, standing also `front` |

| Boards | |
|---|---|
| `chequered(cols, rows, light, dark, frame, border, line=, first=)` | |
| `ruled(cols, rows, material, margin, stars=[…])` | For stones on the points; `points=False` for pieces in the cells |
| `plank(w, d, material, h, strips=)`, `tray(w, d, material, deep, wall, lining)`, `frame(w, d, width, material, line=)` | |
| `inlay(board, grid(cols, rows, width), ink())` | Lines on anything |
| `holes(board, [(x, y), …], r, deep, bowl=, z=)`, `groove(board, points, width, deep)` | Wells, peg holes, tracks |

Lines and holes go on in either order: a line stops at the rim of a hole.
`inlay(holes(board, …), grid(…))` and `holes(inlay(board, grid(…)), …)` are the same
picture. Holes first is a little quicker.

A **symbol** is a flat outline: `letter('A', size, face)`, `svg(path or file, size)`,
`circle(r)`, `ring(r, width)`, `rect(w, h, corner)`, `star(points, r, inner)`,
`outline(points)`, `line(points, width)`. Symbols have `.move(x, y)`, `.turn(a)`,
`.scale(x, y)`, `.fit(w, h)`, `.flip()`, `.centre()`, `.bolder(by)`, and add up with `+`.

| With a symbol | |
|---|---|
| `engrave(thing, symbol, deep, material)` | Cut in, its walls and floor painted with `material`. For letters and signs on pieces |
| `emboss(thing, symbol, high)` | Raised, as if struck |
| `inlay(thing, symbol, material)` | Level: paint, or another wood. For the lines of a board |
| `extrude(symbol, h, material, edge)` | A solid piece; `extrude_svg` from a path |

The first three take `x=` and `y=`, where the symbol goes, and `z=`, the height of the
surface it goes on. Without `z` they find the surface under the symbol: the floor of a dish
or a tray, not its rim. If it lies over several heights, they take the one under most of it;
say `z=` if that is wrong. An engraving that misses the thing is an error.

An engraved line stays a trench, with a lit side and a dark one. On a board in a cover its
ink looks like two colours, one for each way the lines run: use `inlay` there.

`place(thing, x, y, z, turn, tilt, roll, scale)` is a copy somewhere else, and costs
nothing. `lay(thing, x, y, z, turn, tilt)` is one lying down. `join(a, b, …)` makes
one of several, `cut(thing, cutter, …, inside=)` takes one out of another. Both must
be closed all round: `cut` stops with an error when it cannot do it, and says so
when a cutter misses.
`sculpt(field, box)` models what cannot be turned: see `knight` in
`workshop/figures.py`.

The fonts in `fonts/` are `serif`, `sans` and `cjk` (only the signs of xiangqi,
shogi, mahjong, janggi and hanafuda). All are under the OFL. `letter` also takes a
path to another open font.

## A cover

![A cover](samples/cover.webp)

`art.cover(things, …)` is a photograph through a lens, of a table with your things
on it. Compose it as a photographer does, with `--draft` until it is right:

| | |
|---|---|
| `look`, `distance` | The point in the middle, and how far off the camera is, in cells |
| `height`, `turn` | How steep it looks down (20 to 35 is calm), and how far round to the right it stands |
| `lens` | In mm: 85 is calm, 35 is near and wide |
| `fstop`, `focus` | 4 melts all but one piece, 8 is a product shot, 16 keeps the board sharp; `focus` is the point that is sharp |
| `light`, `key`, `power`, `dark` | Where the window is (0 behind left, 60 in front left), how much of the light is its, how light the picture is, how dark the corners |
| `table` | A material (walnut planks, if left out), or things of your own |

Show few things, large, from close by, in the middle of a game. Turn each a little.
Let the nearest or the furthest melt. One of them is the hero: focus on it.

## What makes it good

- Two sides differ in light, not only in colour. Try them at 45 points a cell.
- Both sides show on the `table` too: `ebony` is lost on a dark one.
- What stands on a board differs from both of its squares: `ebony` on `walnut`, not
  `walnut` on `walnut`.
- Real sizes: a disc is 0.8 to 0.88 of its cell, an engraving 0.02 to 0.04 deep, an
  edge 0.02 to 0.06 round. Sharp edges look like a computer's.
- One bright thing on calm ground.

## Time

On four free cores a sprite takes 1 to 2 s, a board of 1200 points 20 to 30 s, a
cover about a minute. `samples=` is there for more care: 64 for a sprite, 20 for a
board, 48 for a cover. Metal, glass and stone gain from more; wood does not.
