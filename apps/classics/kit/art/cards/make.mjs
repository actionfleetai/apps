// Draws the packs of cards: every picture in classic/, night/ and four-colour/
// from the parts in source/. Needs Playwright's Chromium and ImageMagick.
//
//   node kit/art/cards/make.mjs                         every pack
//   node kit/art/cards/make.mjs night hearts-7 back     some cards of one pack
//
// To change a deck, change one part in source/<pack>/ and run this again:
//
//   pack.json              its colours, and where the index, pips and courts go;
//                          `turned` is the corner that is upside down, and
//                          `by` in `court` credits who drew the courts
//   ranks.svg              A 2 … K and the jokers' corner, each rank 100 high
//   clubs.svg …            the four suits
//   back.svg, spades-ace.svg …
//                          a whole card, 240 × 336; its corners are added
//   hearts-queen.svg …, joker.svg
//                          a court, or both jokers, drawn to fill the frame
//   courts.mjs             draws the courts that have no file of their own
//
// Everything is measured in the pixels of a card, 240 × 336. Parts take their
// colours from pack.json: `var(--red)`, and `currentColor` for the suit's own.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

// `require` also finds a Playwright installed for the whole machine.
const { chromium } = createRequire(import.meta.url)('playwright');

const HERE = import.meta.dirname, W = 240, H = 336;
const SUITS = ['clubs', 'diamonds', 'hearts', 'spades'];
const RANKS = ['ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen', 'king'];
const COURTS = ['jack', 'queen', 'king'];
const PARTS = [...SUITS.flatMap((suit) => RANKS.map((rank) => `${suit}-${rank}`)), 'joker-red', 'joker-black', 'back', 'slot'];
const about = (part, by = '') => {
  if (part === 'back') return 'The back of every card';
  if (part === 'slot') return 'An empty place for a card: a faint groove that shows on any table';
  if (part.startsWith('joker')) return `The ${part.slice(6)} joker`;
  const [suit, rank] = part.split('-');
  return `The ${rank} of ${suit}${by && COURTS.includes(rank) ? `, by ${by}` : ''}`;
};
// Where the pips go: column (-1, 0, 1), and how far down, 0 to 1.
const sides = (...rows) => rows.flatMap((y) => [[-1, y], [1, y]]);
const PIPS = {
  2: [[0, 0], [0, 1]],
  3: [[0, 0], [0, 1 / 2], [0, 1]],
  4: sides(0, 1),
  5: [...sides(0, 1), [0, 1 / 2]],
  6: sides(0, 1 / 2, 1),
  7: [...sides(0, 1 / 2, 1), [0, 1 / 4]],
  8: [...sides(0, 1 / 2, 1), [0, 1 / 4], [0, 3 / 4]],
  9: [...sides(0, 1 / 3, 2 / 3, 1), [0, 1 / 2]],
  10: [...sides(0, 1 / 3, 2 / 3, 1), [0, 1 / 6], [0, 5 / 6]],
};

/** An SVG file as a piece of another drawing: call it with x, y, width and height. */
function piece(text) {
  const [, box, inside] = text.match(/<svg[^>]*viewBox="([^"]*)"[^>]*>([\s\S]*)<\/svg>/);
  return (x, y, w, h) => `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${box}" preserveAspectRatio="none">${inside}</svg>`;
}
async function readPack(id) {
  const dir = join(HERE, 'source', id);
  const text = (name) => readFileSync(join(dir, name), 'utf8');
  const drawn = (part) => (existsSync(join(dir, `${part}.svg`)) ? piece(text(`${part}.svg`)) : null);
  const [, ranks] = text('ranks.svg').match(/<svg[^>]*>([\s\S]*)<\/svg>/);
  const courts = existsSync(join(dir, 'courts.mjs')) ? await import(join(dir, 'courts.mjs')) : null;
  return { ...JSON.parse(text('pack.json')), ranks, drawn, courts, suit: Object.fromEntries(SUITS.map((suit) => [suit, drawn(suit)])) };
}

/** The corner: the rank over its suit. A joker's is one drawing, as tall as both. */
function corner(at, { suit }, name, of) {
  const rank = `<use href="#${name}" transform="translate(${at.x} ${at.top}) scale(${at.rank / 100})" fill="currentColor"/>`;
  return rank + (of ? suit[of](at.x - at.suit / 2, at.top + at.rank + at.gap, at.suit, at.suit) : '');
}
/** The corner, and again upside down: the same, or as `turned` in pack.json says. */
function corners(pack, name, of) {
  const turned = pack.turned ?? pack.index;
  return `${corner(pack.index, pack, name, of)}<g transform="rotate(180 ${W / 2} ${H / 2})">${corner(turned, pack, turned[name] ?? name, of)}</g>`;
}

function pips({ pips: at, suit }, rank, of) {
  return PIPS[rank].map(([column, down]) => {
    // On whole pixels, so that all pips are the same ones: sharper, and a smaller file.
    const x = (at.middle ?? W / 2) + column * at.across, y = Math.round(at.top + Math.min(down, 1 - down) * (H - 2 * at.top));
    const pip = suit[of](-at.size / 2, -at.size / 2, at.size, at.size);
    return `<g transform="translate(${x} ${down > 1 / 2 ? H - y : y})${down > 1 / 2 ? ' rotate(180)' : ''}">${pip}</g>`;
  }).join('');
}

/** A shape with straight sides and round corners. */
function outline(points, round) {
  return `${points.map(([x, y], i) => {
    const near = ([toX, toY]) => {
      const part = round / Math.hypot(toX - x, toY - y);
      return `${x + (toX - x) * part} ${y + (toY - y) * part}`;
    };
    return `${i ? 'L' : 'M'}${near(points.at(i - 1))}Q${x} ${y} ${near(points[(i + 1) % points.length])}`;
  }).join('')}z`;
}
/** A court in its frame, with two corners cut out for the index. */
function court(pack, part) {
  const { x, y, notch: [nx, ny], turned: [tx, ty] = [nx, ny], line, width, fill, round = 0 } = { ...pack.court, ...pack.court[part] };
  const frame = outline([[nx, y], [W - x, y], [W - x, H - ty], [W - tx, H - ty], [W - tx, H - y], [x, H - y], [x, ny], [nx, ny]], round);
  const drawing = pack.drawn(part) ?? piece(pack.courts.court(...part.split('-')));
  return `<clipPath id="frame"><path d="${frame}"/></clipPath>
    <g clip-path="url(#frame)"><path fill="${fill}" d="${frame}"/>${drawing(x, y, W - 2 * x, H - 2 * y)}</g>
    <path fill="none" stroke="${line}" stroke-width="${width}" d="${frame}"/>`;
}

function face(pack, part) {
  if (part === 'back') return pack.drawn('back')(0, 0, W, H);
  if (part.startsWith('joker')) return court(pack, 'joker') + corners(pack, 'joker');
  const [of, rank] = part.split('-');
  if (COURTS.includes(rank)) return court(pack, part) + corners(pack, rank, of);
  if (rank !== 'ace') return pips(pack, rank, of) + corners(pack, rank, of);
  const { ace: size, middle = W / 2 } = pack.pips;
  const ace = pack.drawn(part)?.(0, 0, W, H) ?? pack.suit[of](middle - size / 2, (H - size) / 2, size, size);
  return ace + corners(pack, rank, of);
}

/**
 * A whole card, with an edge that shows where it lies on another and on a dark
 * table: one colour, as shading would show as steps in so few colours. Without
 * `part`, the paper and its edge.
 */
function card(pack, part) {
  const { edge, slot, round } = pack.card;
  const box = (inset, more) => `<rect x="${inset}" y="${inset}" width="${W - 2 * inset}" height="${H - 2 * inset}" rx="${round - inset}" ${more}/>`;
  const svg = (inside, color = 'none') => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" color="${color}">${inside}</svg>`;
  if (part === 'slot') {
    // A groove: its dark side shows on a pale table, its lit side on a dark one.
    const [lit, dark] = slot;
    return svg(box(4, `fill="${dark}" fill-opacity=".07"`) + box(4, `transform="translate(1 1)" fill="none" stroke="${lit}" stroke-opacity=".6" stroke-width="2.5"`)
      + box(4, `transform="translate(-1 -1)" fill="none" stroke="${dark}" stroke-opacity=".36" stroke-width="2.5"`));
  }
  const [of, kind] = part?.split('-') ?? [];
  return svg(`<defs>
      ${pack.ranks}
      <clipPath id="card">${box(0, '')}</clipPath>
    </defs>
    <g clip-path="url(#card)"><rect width="${W}" height="${H}" fill="var(--paper)"/>${part ? face(pack, part) : ''}</g>
    ${box(1, `fill="none" stroke="${edge}" stroke-width="2"`)}`, pack.suits[of === 'joker' ? kind : of]);
}

/** A picture as a list of colours, one whole number a pixel. */
const pixels = (png) => new Uint32Array(Uint8Array.from(execFileSync('convert', ['png:-', '-depth', '8', 'rgba:-'], { input: png })).buffer);
const channels = (color) => [color & 255, (color >> 8) & 255, (color >> 16) & 255, color >>> 24];
const apart = (a, b) => a.reduce((sum, v, i) => sum + [2, 4, 3, 4][i] * (v - b[i]) ** 2, 0);

/** Which of only `most` colours to use for each one in `list`. The paper and the flat colours stay exactly as they are. */
function fewer(list, most, paper) {
  const count = new Map();
  for (const color of list) count.set(color, (count.get(color) ?? 0) + 1);
  const all = [...count].map(([color, n]) => ({ color, n, at: channels(color) }));
  if (all.length <= most) return new Map(all.map(({ color }) => [color, color]));
  const flat = all.filter((one) => one.color !== paper && one.n > 300).sort((a, b) => b.n - a.n).slice(0, most / 2);
  const kept = [channels(paper), ...flat.map(({ at }) => at)];
  const join = (at, k) => {
    for (const one of all) {
      const far = apart(one.at, at);
      if (!k || far < one.far) Object.assign(one, { far, k });
    }
  };
  kept.forEach(join);
  // Start from what is common and unlike the rest, then move each to the middle of those that use it.
  for (let k = kept.length; k < most; k++) {
    kept.push(all.reduce((a, b) => (b.far * b.n > a.far * a.n ? b : a)).at);
    join(kept[k], k);
  }
  for (let round = 0; round < 12; round++) {
    for (let k = flat.length + 1; k < most; k++) {
      const users = all.filter((one) => one.k === k), n = users.reduce((sum, one) => sum + one.n, 0);
      if (n) kept[k] = kept[k].map((_, i) => Math.round(users.reduce((sum, one) => sum + one.at[i] * one.n, 0) / n));
    }
    kept.forEach(join);
  }
  const whole = kept.map((at) => new Uint32Array(Uint8Array.from(at).buffer)[0]);
  return new Map(all.map(({ color, k }) => [color, whole[k]]));
}
/** WebP without loss: for flat colours and fine lines it is smaller than the usual kind, and cleaner. */
const webp = (list) => execFileSync('convert', ['-size', `${W}x${H}`, '-depth', '8', 'rgba:-', '-quality', '100', '-define', 'webp:lossless=true', '-define', 'webp:method=6', 'webp:-'], { input: Buffer.from(list.buffer) });

/**
 * One card as a file. Its paper and edge are those of `blank`, pixel for pixel,
 * so that cards side by side in a hand match. Only what is drawn on it loses
 * colours: 16 are plenty for one ink, and a court gets as many as fit in ROOM
 * bytes. A game loads the whole deck, which should stay under 300 KB.
 */
const ROOM = 12_500, FEWEST = 16;
function file(list, blank, part) {
  const paper = blank[W * (H / 2) + W / 2], edge = fewer(blank, 12, paper);
  const drawn = list.filter((color, i) => color !== blank[i]);
  const oneInk = /-(\d+|ace)$/.test(part) && part !== 'spades-ace';
  for (const most of oneInk ? [FEWEST] : [64, 48, 40, 32, 28, 24, 20, FEWEST]) {
    const ink = fewer(drawn, most, paper);
    const made = webp(list.map((color, i) => (color === blank[i] ? edge : ink).get(color)));
    if (made.length <= ROOM || most === FEWEST) return made;
  }
}

const [only, ...some] = process.argv.slice(2);
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  for (const id of only ? [only] : ['classic', 'night', 'four-colour']) {
    const pack = await readPack(id), out = join(HERE, id);
    mkdirSync(out, { recursive: true });
    let total = 0;
    for (const part of PARTS) {
      const to = join(out, `${part}.webp`);
      if (!some.length || some.includes(part)) {
        // A part may have colours of its own: the black joker is the red one in greys.
        const colors = Object.entries({ ...pack.colors, ...pack[part] }).map(([name, color]) => `--${name}:${color}`).join(';');
        const draw = async (what) => {
          await page.setContent(`<style>*{margin:0}svg{display:block}body{${colors}}</style>${card(pack, what)}`);
          return pixels(await page.screenshot({ omitBackground: true }));
        };
        writeFileSync(to, part === 'slot' ? webp(await draw(part)) : file(await draw(part), await draw(), part));
      }
      if (existsSync(to)) total += statSync(to).size;
    }
    const { name, by, license, show } = pack;
    const words = JSON.stringify({ name, by, license, show }, null, 2).slice(0, -2);
    const parts = PARTS.map((part) => `    "${part}": { "file": "${part}.webp", "about": "${about(part, pack.court.by)}", "size": [${W}, ${H}] }`);
    writeFileSync(join(out, 'skin.json'), `${words},\n  "parts": {\n${parts.join(',\n')}\n  }\n}\n`);
    console.log(`${id}: ${PARTS.length} pictures, ${Math.round(total / 1024)} KB`);
  }
} finally {
  await browser.close();
}
