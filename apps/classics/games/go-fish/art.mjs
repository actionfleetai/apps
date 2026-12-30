// Draws the sea deck, art/lagoon/*.webp: node games/go-fish/art.mjs [hearts-7 back …]
// Its ranks and suits are the shapes in kit/art/cards/source; the animals are in
// creatures.mjs. Needs Playwright's Chromium and ImageMagick. art.py draws the
// ponds, the cover and the icon, and writes the rest of each skin.json.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { CREATURES } from './creatures.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const SOURCE = join(import.meta.dirname, '../../kit/art/cards/source/four-colour'), OUT = join(import.meta.dirname, 'art/lagoon');
const W = 240, H = 336;
const RANKS = ['ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen', 'king'];
const INKS = { clubs: '#1b8a4e', diamonds: '#1f6fd6', hearts: '#e0384a', spades: '#23273a' };
const PAPER = '#fffdf6', EDGE = '#c9c2b2';
const text = (file) => readFileSync(join(SOURCE, file), 'utf8');
const ranks = text('ranks.svg').match(/<svg[^>]*>([\s\S]*)<\/svg>/)[1];
const signs = Object.fromEntries(Object.keys(INKS).map((suit) => {
  const [, box, inside] = text(`${suit}.svg`).match(/viewBox="([^"]*)"[^>]*>([\s\S]*)<\/svg>/);
  return [suit, `<svg x="14" y="90" width="44" height="44" viewBox="${box}">${inside}</svg>`];
}));

/** The picture's edge: round corners, and a corner kept white for the rank and the suit. */
const PANEL = 'M84 9H216Q231 9 231 24V312Q231 327 216 327H24Q9 327 9 312V154Q9 142 21 142H58Q72 142 72 128V21Q72 9 84 9Z';
const light = (color, by) => `color-mix(in srgb, ${color}, ${by > 0 ? 'white' : 'black'} ${Math.abs(by)}%)`;
function sea(n, water) {
  const bubble = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${light(water, 45)}" stroke-width="3"/>`;
  const weed = (x, high, way) => `<path d="M${x} 334q${way * 12} -${high * 0.25} 0 -${high * 0.5}t0 -${high * 0.5}" fill="none" stroke="${light(water, -26)}" stroke-width="9" stroke-linecap="round"/>`;
  const floor = `<path d="M0 ${312 - (n % 3) * 4}Q60 ${290 + (n % 4) * 5} 124 306T240 ${298 + (n % 3) * 5}V336H0Z" fill="${light(water, -13)}"/>`;
  return `<rect width="${W}" height="${H}" fill="${water}"/>
    <path d="M150 0L96 336H30L120 0ZM214 0L206 336H150L188 0Z" fill="${light(water, 14)}"/>
    ${n % 2 ? `${weed(28, 74, 1)}${weed(46, 48, -1)}${weed(214, 56, 1)}` : `${weed(212, 78, -1)}${weed(196, 46, 1)}${weed(26, 50, -1)}`}${floor}
    ${n % 2 ? `${bubble(94, 44, 7)}${bubble(106, 72, 4.5)}` : `${bubble(98, 34, 5)}${bubble(90, 62, 7.5)}`}`;
}
function back() {
  const fish = (x, y, way, color) => `<g transform="translate(${x} ${y}) scale(${way} 1)"><path d="M-19 0C-10 -13 10 -13 19 0C10 13 -10 13 -19 0ZM-15 0L-29 -10Q-25 0 -29 10Z" fill="${color}"/><circle cx="9" cy="-3" r="2.4" fill="#0c4650"/></g>`;
  const rows = Array.from({ length: 9 }, (_, row) => Array.from({ length: 5 }, (_, k) => fish(k * 62 - 14 + (row % 2) * 31, 24 + row * 36, row % 2 ? -1 : 1, (k + row * 2) % 5 === 2 ? '#ff8a66' : ['#8fd8d2', '#4fb3b5'][row % 2])).join('')).join('');
  return `<clipPath id="panel"><rect x="23" y="23" width="194" height="290" rx="6"/></clipPath><rect x="10" y="10" width="220" height="316" rx="12" fill="#187a85"/><g clip-path="url(#panel)"><rect width="${W}" height="${H}" fill="#12626d"/>${rows}</g><rect x="22" y="22" width="196" height="292" rx="7" fill="none" stroke="#d9f2ec" stroke-width="3"/>`;
}
function face(part) {
  if (part === 'back') return back();
  const [suit, rank] = part.split('-'), n = RANKS.indexOf(rank);
  return `<clipPath id="panel"><path d="${PANEL}"/></clipPath><g clip-path="url(#panel)">${sea(n, CREATURES[n].water)}${CREATURES[n].draw()}</g>
    <use href="#${rank}" transform="translate(37 15) scale(.69)" fill="${INKS[suit]}"/><g color="${INKS[suit]}">${signs[suit]}</g>`;
}
const card = (part) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${ranks}<clipPath id="card"><rect width="${W}" height="${H}" rx="16"/></clipPath></defs>
  <g clip-path="url(#card)"><rect width="${W}" height="${H}" fill="${PAPER}"/>${face(part)}</g><rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="15" fill="none" stroke="${EDGE}" stroke-width="2"/></svg>`;

const all = [...Object.keys(INKS).flatMap((suit) => RANKS.map((rank) => `${suit}-${rank}`)), 'back'];
const some = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H } });
for (const part of some.length ? some : all) {
  await page.setContent(`<style>*{margin:0}svg{display:block}body{background:${EDGE}}</style>${card(part)}`);
  // Flat colours and clean lines: without loss, few colours make a small file. The round corners are cut after that, or they would lose their softness.
  const made = execFileSync('convert', [
    'png:-', '+dither', '-colors', '56', '(', '-size', `${W}x${H}`, 'xc:black', '-fill', 'white', '-draw', `roundrectangle 0,0,${W - 1},${H - 1},16,16`, ')',
    '-alpha', 'off', '-compose', 'CopyOpacity', '-composite', '-define', 'webp:lossless=true', '-define', 'webp:method=6', 'webp:-',
  ], { input: await page.screenshot() });
  writeFileSync(join(OUT, `${part}.webp`), made);
}
await browser.close();

const file = join(OUT, 'skin.json');
const skin = JSON.parse(readFileSync(file, 'utf8'));
for (const part of all) {
  const [suit, rank] = part.split('-');
  skin.parts[part] = { file: `${part}.webp`, about: part === 'back' ? 'The back of every card' : `The ${rank} of ${suit}, with this sea animal: ${CREATURES[RANKS.indexOf(rank)].name}. The rank and the suit stand top left`, size: [W, H] };
}
const parts = Object.entries(skin.parts).map(([name, part]) => `    ${JSON.stringify(name)}: ${JSON.stringify(part)}`).join(',\n');
writeFileSync(file, JSON.stringify({ ...skin, parts: 0 }, null, 2).replace('"parts": 0', () => `"parts": {\n${parts}\n  }`) + '\n');
