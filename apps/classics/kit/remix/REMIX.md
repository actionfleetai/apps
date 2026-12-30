# Remixing {{title}}

This Version is everything the game is. Copy the folder, change it, and land
it as an App of your own.

## Without a build

- **Words and variants**: `game.json`. A variant is a name for a set of options;
  add one, take one away, or make another one first.
- **Pictures**: {{skins}}. Each `skin.json` lists every part, what it is and its
  size. Put your own file in its place, under the same name. For a new skin,
  copy the folder and add its name to `skins` in `game.json`; whatever it leaves
  out comes from the first skin.
- **Colours**: `colors` in the same `skin.json`.
- **Sounds**: `art/sounds/`, or `sounds` in a skin of your own.
- **The start screen**: `art/cover.webp` and `art/icon.webp`.

`NOTICES.txt` says whose work is in here. Keep it, and add what you bring.

Open the game with `?lab` at the end of its address to see every part by its
name, and to try your own pictures on it before you change a file.

## With a build

The rules are in `src/games/{{id}}/rules.ts`, what is on the screen in
`view.tsx` and `style.css` beside it, and what they must do in `test.ts`.
`src/kit/` is what all the classics share. It takes Node 22.18 or newer.

```bash
cd src && npm install
```

```bash
npm test && npm start
```

The test holds the rules to games that were played with the old ones. When you
meant to change them: `npm run record`, then test again.

`npm start` builds it, and serves it at http://localhost:8000 to play alone or
on one device. `npm run build` only builds it. Online play needs an App.

## As your own App

In this folder, not in `src/`:

```bash
af app my-{{id}} "My {{title}}"
```

```bash
rm -rf src/node_modules && af land my-{{id}} . --rules rules.js --launch
```
