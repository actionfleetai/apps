# Shared packs

What several games use: pictures and sounds, each pack a folder with its own
`skin.json`. That file lists every part, with its size and what it is.

To use a pack, name its folder in your skin's `from`:

```json
{ "from": ["dice/ivory", "tops/felt-green"] }
```

Its parts are then yours. A part that your skin has under the same name comes
first. `sounds` and `faces` are always there: do not name them.

| `from` | Parts | Drawn by |
| --- | --- | --- |
| `cards/<pack>` | A deck, two jokers, the back and an empty place | `node kit/art/cards/make.mjs` |
| `dice/<pack>` | Six faces, a blank die and a cup | `blender/run kit/art/dice/art.py` |
| `tops/<pack>` | `table`, and the colours that go with it | `blender/run kit/art/tops/art.py` |
| always there | `faces`: the computer players | `blender/run kit/art/faces/art.py` |
| always there | `sounds`: every sound of the kit | `blender/run kit/art/sounds/make.py` |

Run these from `apps/classics`. All packs are CC0-1.0. Most is made here; the
courts and suits of `cards/classic` are Adrian Kennard's, see `cards/LICENSE.md`.

If two packs in `from` have a part or a colour of the same name, the first one
named gives it.

## Cards

| Pack | When to use it |
| --- | --- |
| `cards/classic` | Any card game: the traditional courts, two colours, a blue back |
| `cards/four-colour` | A bright skin, or where suits matter most: clubs are green and diamonds blue |
| `cards/night` | A dark skin: cream and coral on navy, with a little gold |

Each has `<suit>-<rank>`, 240 × 336. Suits are `clubs`, `diamonds`, `hearts` and
`spades`; ranks are `ace`, `2` to `10`, `jack`, `queen` and `king`. Also
`joker-red`, `joker-black`, `back`, and `slot`, a faint groove for an empty place.

## Table tops

One part, `table`, 1600 × 1600: it fills the screen behind the game and may be cut
at any side. Each sets the colours `table`, `ink`, `mark`, `last`, `good` and `bad`,
so a skin on it need not.

| Pack | Text on it | When to use it |
| --- | --- | --- |
| `tops/felt-green` | light | Card games, and dice: the usual card table |
| `tops/felt-blue` | light | Card games, a second skin |
| `tops/felt-wine` | light | Card games in the evening; dark wood |
| `tops/walnut` | light | Board games with light or coloured pieces |
| `tops/slate` | light | Stone and metal pieces; plain modern boards |
| `tops/night` | light | Dark skins, `cards/night`, brass and glass |
| `tops/sea` | light | Ships and islands |
| `tops/chalkboard` | light | Words, numbers and pencil games |
| `tops/oak-pale` | dark | Board games with dark or coloured pieces |
| `tops/linen` | dark | Tiles and dominoes; quiet puzzles |
| `tops/terrazzo-light` | dark | Bright, modern skins |
| `tops/sand` | dark | Stones, shells and the oldest board games |
| `tops/paper` | dark | Pencil puzzles, words and number grids |
| `tops/candy` | dark | The sweet, bright second skin |

To redraw some, name them: `blender/run kit/art/tops/art.py walnut sea`. It says
the contrast of each colour on the picture, and fails if one is too weak.

## Dice

| Pack | Dice | Cup |
| --- | --- | --- |
| `dice/ivory` | Cream resin, black hollow pips | Brown leather, wine red felt |
| `dice/crimson` | Clear red, white pips | Black leather, red felt |
| `dice/walnut` | Polished walnut, maple pips | Chestnut leather, green felt |
| `dice/midnight` | Deep blue glaze, gold enamel pips | Blue leather, olive felt |

| Part | Pixels | What it is |
| --- | --- | --- |
| `die-1` to `die-6` | 192 × 192 | The die with that number on top |
| `die-blank` | 192 × 192 | The die without pips |
| `cup` | 320 × 320 | The cup, standing |

- `<Dice>` finds `die-1` to `die-6` by itself. A die not rolled yet it shows as a
  faint `die-1`. To show the blank one, use `<Part name="die-blank" />`.
- All dice have one pose and one shadow, so any can take the place of another.
  Opposite faces add up to seven.
- The packs set no colours: the game's skin does.
- `ivory` suits any table, `walnut` cloth or a pale one, `crimson` a green or pale one,
  `midnight` a pale one. On a dark blue table `midnight` is hard to see.

To redraw them all, which takes a few minutes, or only some:

```bash
blender/run kit/art/dice/art.py
```

```bash
blender/run kit/art/dice/art.py 'walnut/*' crimson/die-6
```

## Faces

`face-pip`, `face-mabel`, `face-otis`, `face-fern`, `face-hugo`, `face-ivy`,
`face-rufus` and `face-dot`: 192 × 192, round, transparent outside the circle.
The kit shows them beside the names of the computer players. A game can give a
player another face with a part of the same name.

## Sounds

`sounds/skin.json` says what each is and when to use it.

| For | Sounds |
| --- | --- |
| Pieces | `place`, `stone`, `slide`, `capture`, `turn`, `drop`, `thud`, `tap` |
| Cards and dice | `card`, `flip`, `shuffle`, `roll`, `coin` |
| How it goes | `begin`, `good`, `bad`, `alert`, `tick`, `chime`, `win`, `lose`, `even` |
| Now and then | `pop`, `splash` |
