# Classics

The classic games, each an App of its own that anyone can play, reskin and
remix. They share one kit, so that a game is a small folder: its rules, its
view, its words and its pictures.

| Folder | What is in it |
|---|---|
| `games/<id>/` | One game. [MAKING.md](MAKING.md) says how one is made |
| `kit/rules/` | The table every game is played at: seats, clocks, undo, computer players, records |
| `kit/web/` | The page: start screen, boards, cards, dice, letters, results |
| `kit/engines/<name>/` | What the games of one family share, such as patience: rules, view and tests |
| `kit/art/` | Packs that games share: decks, dice, table tops, sounds, faces |
| `kit/words/` | Dictionaries and lists for the word games |
| `kit/test/` | The tests every game gets |
| `kit/remix/` | What goes into each Version so that it can be remixed |
| `blender/` | The workshop that draws the pictures |
| `tools/` | Build, serve, look, play online on this machine, land |
| `unfinished.txt` | The games that are still being made |

The same `rules.js` runs on the host, for a game online, and in the page, for
one on this device. There is no second copy of any rule.

The page around the games uses the Actionfleet design's own tokens, all in
`kit/web/tokens.css`. Nothing of a game's skin is there, and nothing of the
page is in a skin.

## Play and change them

It takes Node 22.18 or newer.

```bash
npm ci
```

`npm start` serves every game at an address it prints, to play alone, against
the computer or on one device:

```bash
npm start
```

```bash
npm run types && npm run test:finished
```

`npm test` runs the tests of the unfinished games too, and a few of those fail.
Two tools need more than this repository: `tools/look.mjs` needs Playwright, and
playing online on your own machine (`tools/online.mjs`, `tools/up.mjs`) needs a
checkout of the platform, which is not public.

## Finished: 78

All Dark, Anagrams, Backgammon, Bingo, Block Fit, Bridges, Bump Home, Calcudoku, Casino, Checkers, Chess, Code Breaker, Crate Pusher, Crazy Eights, Cryptogram, Dominoes, Dots and Boxes, Euchre, Fences, Fifteen, Flag Dash, Flood, Four Groups, Fox and Geese, Futoshiki, Go Fish, Hangman, Hearts, Hex, Hold’em, Jigsaw, Kakuro, Letter Grid, Liar’s Dice, Light Up, Ludo, Mahjong, Mahjong Solitaire, Mancala, Memory Match, Minesweeper, Mini Crossword, Naval Battle, Nim, Nonogram, Number Link, Number Match, Old Maid, Peg Solitaire, Pig, Pipes, Powers of Two, Rock Paper Scissors, Same Colours, Scopa, Senet, Seven Letters, Shikaku, Shogi, Shut the Box, Sliding Blocks, Snakes and Ladders, Snap, Speed, Star Battle, Sudoku, Ten Thousand, The Royal Game of Ur, Tic-Tac-Toe, Tigers and Goats, Tower of Hanoi, Twenty-One, War, Word Guess, Word Ladder, Word Search, Xiangqi, Yacht.

## Still being made: 38

They have rules, a view and tests, and they are not ready to be played by others.
Take a game out of `unfinished.txt` when it is done.

Canasta, Card Golf, Cheat, Chinese Checkers, Cribbage, Dou Dizhu, Durak, Five in a Row, Forty Thieves, Four in a Row, FreeCell, Ghost, Gin Rummy, Go, Golf Solitaire, Kings in the Corner, Klondike, Nine Men’s Morris, Oh Well, Okey, Palace, Pinochle, Pitch, President, Pyramid, Reversi, Rummy, Sixteen Soldiers, Spades, Spider Solitaire, Tafl, Thirty-One, Tock, TriPeaks, Twenty-Nine, Whist, Word Tiles, Yukon.

Oh Well is in `games/oh-hell/`: rename the folder and its `id` to `oh-well` before
it is landed for the first time, because the address of an App stays for good.
