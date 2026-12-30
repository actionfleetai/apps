# Apps

The source of [Actionfleet](https://actionfleet.ai)'s public Apps.

| Folder | What it holds |
|---|---|
| [apps/classics](apps/classics/README.md) | The classic games: boards, cards, dice, puzzles and words, on one shared kit |
| shared/rules | The rules runtime that Actionfleet's host and every App run on. It is a copy: changes are made in the platform first |

Each App has its own packages: run `npm ci` in its folder. An App may import from
`shared/`, and never from another App.

Pictures, sounds, fonts and word lists have their terms beside them: `license` in each
`skin.json`, `licenses` in a game's `game.json`, and the `LICENSE` files.
