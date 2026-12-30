// Draws the cards of both skins, 240 × 336, as WebP. The tables, the signs of
// the foundations, the cover and skin.json are made by art.py, which needs
// these cards: run this one first.
//   node games/forty-thieves/art.mjs [lamplight] [hearts-7 back …]
// Needs Playwright's Chromium and ImageMagick.
//
// Ten columns on a phone make a card 34 px wide, and of most only the top edge
// shows. So rank and suit stand there beside each other, twice as large as
// usual, and a court shows one large half. The ranks, suits and courts are the
// sources of the shared packs (kit/art/cards/source); all else is drawn here.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = import.meta.dirname, W = 240, H = 336;
const PACKS = join(HERE, '../../kit/art/cards/source');
const SUITS = ['clubs', 'diamonds', 'hearts', 'spades'];
const RANKS = ['ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen', 'king'];
const COURTS = ['jack', 'queen', 'king'];
const times = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join('');

/** Two squares, one turned on the other: the star of old tiles. */
const star = (x, y, r, fill, more = '') => `<path fill="${fill}" ${more} transform="translate(${x} ${y})" d="${times(16, (i) => {
  const far = i % 2 ? r * 0.765 : r, turn = (i * Math.PI) / 8;
  return `${i ? 'L' : 'M'}${(Math.sin(turn) * far).toFixed(1)} ${(-Math.cos(turn) * far).toFixed(1)}`;
})}Z"/>`;

const SKINS = {
  lamplight: {
    pack: 'classic', round: 14, sign: 106, edge: '#a98d5c', line: '#1f2f5c',
    colors: { paper: '#fbf3df', red: '#b8261f', black: '#211b20', gold: '#d79a2b', blue: '#1f5a66', white: '#fffaf0' },
    ink: { clubs: '#211b20', diamonds: '#b8261f', hearts: '#b8261f', spades: '#211b20' },
    ground: { clubs: '#f3e4c0', diamonds: '#f3e4c0', hearts: '#f3e4c0', spades: '#f3e4c0' },
    slot: ['#e8bd6a', '#1c0508'],
    // A rug: a border, and a lattice with a star in every other field.
    back: () => `<rect width="${W}" height="${H}" fill="#fbf3df"/><clipPath id="field"><rect x="14" y="14" width="212" height="308" rx="6"/></clipPath>
      <g clip-path="url(#field)"><rect width="${W}" height="${H}" fill="#17505c"/>
      ${times(7, (row) => times(5, (col) => star(28 + col * 46, 30 + row * 46, 21, (row + col) % 2 ? '#e0a63c' : '#0f3d48') + star(28 + col * 46, 30 + row * 46, 9, (row + col) % 2 ? '#17505c' : '#e9dcbc')))}</g>
      <rect x="18" y="18" width="204" height="300" rx="4" fill="none" stroke="#fbf3df" stroke-width="3"/>`,
  },
  courtyard: {
    pack: 'four-colour', round: 16, sign: 92, edge: '#7f9aa3', line: 'none',
    ink: { clubs: '#14804a', diamonds: '#1c63cf', hearts: '#d92a3c', spades: '#23242e' },
    ground: { clubs: '#d5efdc', diamonds: '#d9e8fd', hearts: '#fde0da', spades: '#e4e1ec' },
    slot: ['#ffffff', '#1d4a52'],
    // Glazed tiles, four to the width.
    back: () => `<rect width="${W}" height="${H}" fill="#fffefb"/><clipPath id="field"><rect x="14" y="14" width="212" height="308" rx="8"/></clipPath>
      <g clip-path="url(#field)"><rect width="${W}" height="${H}" fill="#e8653a"/>
      ${times(6, (row) => times(4, (col) => `<g transform="translate(${40.5 + col * 53} ${39.5 + row * 51.5})">${star(0, 0, 25, '#fff6e2')}${star(0, 0, 14, '#1f7f8c')}<circle r="5" fill="#ffc83d"/></g>`))}</g>`,
  },
};

const inside = (text) => text.match(/<svg[^>]*>([\s\S]*)<\/svg>/)[1];
const boxOf = (text) => text.match(/viewBox="([^"]*)"/)[1];
/** A drawing in a frame, cut off where it does not fit: the top is kept. */
const framed = (text, x, y, w, h, fit = 'xMidYMid meet') => `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${boxOf(text)}" preserveAspectRatio="${fit}">${inside(text)}</svg>`;

async function readSkin(id) {
  const skin = SKINS[id], dir = join(PACKS, skin.pack);
  const text = (name) => readFileSync(join(dir, `${name}.svg`), 'utf8');
  const { court } = skin.pack === 'classic' ? { court: (suit, rank) => text(`${suit}-${rank}`) } : await import(join(dir, 'courts.mjs'));
  const { colors } = JSON.parse(readFileSync(join(dir, 'pack.json'), 'utf8'));
  return { ...skin, colors: { ...colors, line: '#1f2f5c', suit: 'currentColor', ...skin.colors }, ranks: inside(text('ranks')), suits: Object.fromEntries(SUITS.map((suit) => [suit, text(suit)])), court };
}

function face(skin, part) {
  const [suit, rank] = part.split('-');
  const sign = (x, y, size) => framed(skin.suits[suit], x - size / 2, y - size / 2, size, size);
  const corner = `<use href="#${rank}" transform="translate(${rank === '10' ? 59 : 54} ${rank === 'queen' ? 13 : 17}) scale(${rank === '10' || rank === 'queen' ? 0.98 : 1.04})" fill="currentColor"/>${sign(144, 70, skin.sign)}`;
  if (rank === 'ace') return `${corner}${sign(120, 226, 208)}${star(120, suit === 'diamonds' ? 226 : suit === 'hearts' ? 218 : 234, 25, 'var(--paper)')}${star(120, suit === 'diamonds' ? 226 : suit === 'hearts' ? 218 : 234, 14, 'var(--gold)')}`;
  if (!COURTS.includes(rank)) return corner + sign(120, 228, 172);
  // The upper half of the court, which is all of one person.
  const x = 14, y = 134, w = W - 2 * x, h = H - y - 12;
  return `${corner}<clipPath id="frame"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${skin.round / 2}"/></clipPath>
    <g clip-path="url(#frame)"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${skin.ground[suit]}"/>${framed(skin.court(suit, rank), x, y, w, h, 'xMidYMin slice')}</g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${skin.round / 2}" fill="none" stroke="${skin.line}" stroke-width="2"/>`;
}
/** An empty place, on any table: a groove, dark on one side and lit on the other. */
function slot({ slot: [lit, dark], round }) {
  const box = (more) => `<rect x="5" y="5" width="${W - 10}" height="${H - 10}" rx="${round - 4}" ${more}/>`;
  return `<style>*{margin:0}svg{display:block}</style><svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    ${box(`fill="${dark}" fill-opacity=".14"`)}${box(`transform="translate(1.5 1.5)" fill="none" stroke="${lit}" stroke-opacity=".55" stroke-width="4"`)}
    ${box(`transform="translate(-1 -1)" fill="none" stroke="${dark}" stroke-opacity=".4" stroke-width="3"`)}</svg>`;
}
function card(skin, part) {
  const box = (inset, more) => `<rect x="${inset}" y="${inset}" width="${W - 2 * inset}" height="${H - 2 * inset}" rx="${skin.round - inset}" ${more}/>`;
  const colors = Object.entries(skin.colors).map(([name, color]) => `--${name}:${color}`).join(';');
  return `<style>*{margin:0}svg{display:block}body{${colors}}</style>
    <svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" color="${skin.ink[part.split('-')[0]] ?? 'none'}">
    <defs>${skin.ranks}<clipPath id="card">${box(0, '')}</clipPath></defs>
    <g clip-path="url(#card)"><rect width="${W}" height="${H}" fill="var(--paper)"/>${part === 'back' ? skin.back() : face(skin, part)}</g>
    ${box(1.5, `fill="none" stroke="${skin.edge}" stroke-width="3"`)}</svg>`;
}

const asked = process.argv.slice(2);
const parts = [...SUITS.flatMap((suit) => RANKS.map((rank) => `${suit}-${rank}`)), 'back', 'slot'];
const some = parts.filter((part) => asked.includes(part));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  for (const id of Object.keys(SKINS)) {
    if (asked.some((one) => one in SKINS) && !asked.includes(id)) continue;
    const skin = await readSkin(id), out = join(HERE, 'art', id);
    mkdirSync(out, { recursive: true });
    let total = 0;
    for (const part of some.length ? some : parts) {
      await page.setContent(part === 'slot' ? slot(skin) : card(skin, part));
      const drawn = await page.screenshot({ omitBackground: true });
      // Few colours and nothing lost is smaller than the usual kind here, and cleaner. The corners keep their soft edge.
      const court = COURTS.some((rank) => part.endsWith(rank));
      const fewer = part === 'slot' ? [] : ['(', '+clone', '-alpha', 'extract', ')', '(', '-clone', '0', '-background', skin.colors.paper, '-alpha', 'remove', '-dither', 'None', '-colors', court ? '40' : part === 'back' ? '20' : '14', ')', '-delete', '0', '+swap', '-alpha', 'off', '-compose', 'CopyOpacity', '-composite'];
      const made = execFileSync('convert', ['png:-', ...fewer, '-quality', '100', '-define', 'webp:lossless=true', '-define', 'webp:method=6', 'webp:-'], { input: drawn });
      writeFileSync(join(out, `${part}.webp`), made);
      total += statSync(join(out, `${part}.webp`)).size;
    }
    console.log(`${id}: ${Math.round(total / 1024)} KB`);
  }
} finally {
  await browser.close();
}
