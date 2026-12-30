// Draws the Italian pack of Scopa, forty cards and their back, and the little
// signs of the suits of every skin: node games/scopa/art.mjs [diamonds-7 back …]
// Needs Playwright's Chromium and ImageMagick. The broom, the tables and the
// cover are in art.py.
//
// Everything is measured in the pixels of a card, 240 × 336. Each suit has one
// colour, and one drawing that is used at every size: SIGNS. A court is a
// figure in an arched window, drawn once and turned about the middle.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = import.meta.dirname, W = 240, H = 336;

const PAPER = '#fbf3e2', INK = '#2b2422', GOLD = '#e3a02c', STRAW = '#f3cd78', RED = '#c4392b', BLUE = '#2a5d8f', GREEN = '#3f7f4c', CREAM = '#fff8ea', BROWN = '#8a5530';
/** The kit names a card by its French suit. Coins are the diamonds, cups the hearts, swords the spades, and clubs are clubs. */
const SUITS = {
  diamonds: { name: 'coins', ink: '#a5630c', main: '#cf8a1d', deep: '#8f560c', pale: '#fae6b6' },
  hearts: { name: 'cups', ink: '#b93326', main: RED, deep: '#8c2219', pale: '#f8d9cc' },
  spades: { name: 'swords', ink: '#24527f', main: BLUE, deep: '#183b60', pale: '#d5e3ee' },
  clubs: { name: 'clubs', ink: '#2f6b3c', main: GREEN, deep: '#235230', pale: '#dbe9cf' },
};
const COURTS = { jack: 8, queen: 9, king: 10 };
const RANKS = ['ace', '2', '3', '4', '5', '6', '7', 'jack', 'queen', 'king'];

const P = (fill, d, more = '') => `<path fill="${fill}" d="${d}" ${more}/>`;
const L = (color, width, d, more = '') => `<path fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" d="${d}" ${more}/>`;
const O = (fill, x, y, r, ry = r, more = '') => `<ellipse fill="${fill}" cx="${x}" cy="${y}" rx="${r}" ry="${ry}" ${more}/>`;
const at = (x, y, inside, { turn = 0, size = 1, flip = false } = {}) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${flip ? -size : size} ${size})">${inside}</g>`;
const round = (n, draw) => Array.from({ length: n }, (_, i) => `<g transform="rotate(${(i * 360) / n})">${draw}</g>`).join('');

/** Each about 100 high, round 0, 0. */
const SIGNS = {
  diamonds: O('#b9741a', 0, 0, 48) + O(GOLD, 0, 0, 43.5) + O('#b9741a', 0, 0, 34) + O(STRAW, 0, 0, 31) + round(8, P(RED, 'M0-29C7-20 7-12 0-6C-7-12-7-20 0-29z')) + O(GOLD, 0, 0, 9) + O('#b9741a', 0, 0, 4) + round(24, O('#b9741a', 0, -38.7, 1.9)),
  hearts:
    P(RED, 'M-37-42H37C38-10 25 11 7 15L5 28H-5L-7 15C-25 11-38-10-37-42z') + P('#e2604a', 'M-30-33C-29-10-20 4-9 8C-16-3-19-18-19-33z')
    + P(GOLD, 'M-41-49H41Q43-38 36-35H-36Q-43-38-41-49z') + O(GOLD, 0, 21, 11, 6.5) + P(GOLD, 'M-6 27H6C9 36 27 37 28 48H-28C-27 37-9 36-6 27z') + P('#b9741a', 'M-28 48H28L27 43H-27z')
    + at(8, -12, round(5, O(STRAW, 0, -7.5, 4.6, 6)) + O('#b9741a', 0, 0, 3.6)),
  spades:
    P('#7da7c9', 'M0-50L9-36V21H-9V-36z') + P(BLUE, 'M0-50L9-36V21H0z') + P(GOLD, 'M-27 17Q0 26 27 17Q33 16 32 23Q30 30 22 28Q0 33-22 28Q-30 30-32 23Q-33 16-27 17z') + P(RED, 'M-5 30H5V41H-5z') + L(CREAM, 1.6, 'M-5 34L5 32M-5 38.500L5 36.5') + O(GOLD, 0, 45, 7.5, 6),
  // A cudgel, knotted and cut from a branch that still has its leaves.
  clubs:
    P(GREEN, 'M10 2Q20-20 41-19Q41 2 13 11z') + L('#235230', 1.8, 'M12 6Q24-5 36-14') + P('#5c9a5f', 'M-9 24Q-17 5-37 7Q-34 26-10 31z') + L('#235230', 1.8, 'M-10 28Q-20 19-32 11')
    + P('#6d4023', 'M-7 50L-10 14Q-24-14-19-37Q-15-50 0-50Q15-50 19-37Q24-14 10 14L7 50Q0 53-7 50z') + P('#a5693a', 'M-7 50L-10 14Q-24-14-19-37Q-15-50-2-50Q12-22 1 51Q-4 52-7 50z')
    + O('#6d4023', -8, -29, 5, 6.5) + O('#d9a566', -8, -29, 2.5, 3.6) + O('#4d2b16', 11, -14, 3.6, 5) + O('#6d4023', -3, 2, 3.6, 5) + O('#d9a566', -3, 2, 1.6, 2.6) + P(GOLD, 'M-9.5 24L9 22V29L-8.8 31z'),
};
const sign = (suit, x, y, size, turn = 0) => at(x, y, SIGNS[suit], { size: size / 100, turn });

// ---------- the people ----------

const WHO = {
  'diamonds-king': { skin: '#f0c39c', blush: '#e29b7c', hair: '#d9d3c8', brow: '#a9a195' },
  'hearts-king': { skin: '#b9794c', blush: '#a05f3a', hair: '#2f2623', brow: '#1f1816' },
  'spades-king': { skin: '#eab88f', blush: '#d98f6e', hair: '#6b3f22', brow: '#4b2a15' },
  'clubs-king': { skin: '#f0c39c', blush: '#e29b7c', hair: '#b4562a', brow: '#873c1b' },
  'diamonds-queen': { skin: '#b9794c', blush: '#a05f3a', hair: '#2f2623', brow: '#1f1816', horse: '#f3ead8', mane: '#c9b795' },
  'hearts-queen': { skin: '#f0c39c', blush: '#e29b7c', hair: '#6b3f22', brow: '#4b2a15', horse: '#9b5a30', mane: '#4d2a17' },
  'spades-queen': { skin: '#f0c39c', blush: '#e29b7c', hair: '#d9a441', brow: '#9c6c1f', horse: '#5a5560', mane: '#2f2b33' },
  'clubs-queen': { skin: '#7d4d30', blush: '#683c24', hair: '#231b19', brow: '#15100f', horse: '#d9a35a', mane: '#f6e7c4' },
  'diamonds-jack': { skin: '#f0c39c', blush: '#e29b7c', hair: '#b4562a', brow: '#873c1b' },
  'hearts-jack': { skin: '#eab88f', blush: '#d98f6e', hair: '#2f2623', brow: '#1f1816' },
  'spades-jack': { skin: '#7d4d30', blush: '#683c24', hair: '#231b19', brow: '#15100f' },
  'clubs-jack': { skin: '#f0c39c', blush: '#e29b7c', hair: '#d9a441', brow: '#9c6c1f' },
};
/** A face round 0, 0, about 40 high, looking at you. */
const face = ({ skin, blush, brow }) =>
  P(blush, 'M-7 12H7V29H-7z') + P(skin, 'M-16-14Q0-22 16-14Q18 6 10 15Q0 23-10 15Q-18 6-16-14z') + O(blush, -10, 6, 4, 3) + O(blush, 10, 6, 4, 3)
  + O(INK, -6.5, -1, 2, 2.5) + O(INK, 6.5, -1, 2, 2.5) + L(brow, 2, 'M-10.5-7Q-7-9.5-3.5-7M3.5-7Q7-9.5 10.5-7') + L(blush, 2, 'M0-1V5.500H2.5') + L('#9c3a2c', 2, 'M-4 11Q0 13.5 4 11');

/** Shoulders and breast, down to the belt that hides the turn. */
const robe = (fill) => P(fill, 'M-60 90V66Q-56 40-30 33L-10 27H10L30 33Q56 40 60 66V90z');
/** An arm that holds the sign of the suit up beside the head. */
const held = (suit, who, sleeve, x) => sign(suit, x, 10, 40, 5) + P(sleeve, `M${x - 14} 90Q${x - 12} 60 ${x - 9} 42H${x + 11}Q${x + 14} 62 ${x + 19} 90z`) + P(GOLD, `M${x - 10} 40H${x + 12}V46H${x - 11}z`) + O(who.skin, x + 1, 33, 8.5, 7.5) + L(who.blush, 1.5, `M${x - 4} 31H${x + 6}M${x - 4} 35H${x + 6}`);

const FIGURES = {
  king(suit, who, { main, deep }) {
    const beard = P(who.hair, 'M-17-4Q-19 14-9 27Q0 37 9 27Q19 14 17-4Q12 7 6 7Q0 4-6 7Q-12 7-17-4z') + L('#9c3a2c', 2.2, 'M-3.5 12.500H3.5');
    const crown = P(GOLD, 'M-20-14L-24-37L-12-27L0-42L12-27L24-37L20-14Q0-20-20-14z') + P('#b9741a', 'M-20-14L-20.8-19Q0-25 20.8-19L20-14Q0-20-20-14z') + O(RED, 0, -26, 3.4) + O(CREAM, -24, -38, 3) + O(CREAM, 24, -38, 3) + O(CREAM, 0, -43, 3.4);
    const ermine = P(CREAM, 'M-44 40Q-20 22 0 24Q20 22 44 40L36 52Q18 42 0 44Q-18 42-36 52z') + [[-30, 41], [-15, 35], [15, 35], [30, 41]].map(([x, y]) => P(INK, `M${x} ${y - 4}l2.2 6h-4.400z`)).join('');
    return robe(main) + P(deep, 'M-13 40H13V90H-13z') + P(GOLD, 'M-16 40H-12V90H-16zM12 40H16V90H12z') + ermine + P(who.hair, 'M-18-16Q-24 4-17 16H17Q24 4 18-16z') + face(who) + beard + crown
      + held(suit, who, deep, 42);
  },
  queen(suit, who, { main, deep }) {
    // The knight sits behind the head of the horse.
    const hat = P(deep, 'M-25-10Q0-22 25-10Q22-15 18-17Q17-37 0-37Q-17-37-18-17Q-22-15-25-10z') + P(GOLD, 'M-18.5-16Q0-23 18.5-16L18-21Q0-28-18-21z') + P(CREAM, 'M10-24Q16-52 40-46Q33-42 34-36Q25-37 23-29Q17-29 14-21z') + L('#d8ccb4', 1.6, 'M14-24Q21-39 34-43');
    const horse = P(who.horse, 'M-60 90V62Q-52 38-36 28L-37 14L-26 23Q-12 27-5 42L7 60Q10 68 3 73Q-5 77-12 71L-23 65Q-24 78-18 90z')
      + P(who.mane, 'M-37 14L-34 27Q-52 38-60 60V46Q-54 30-42 22z') + P(who.mane, 'M-34 19Q-22 22-21 33Q-29 30-34 25z')
      + O(INK, -15, 44, 2.8, 3.2) + O(INK, 1, 66, 1.7, 2.2) + L(RED, 3.2, 'M-24 66Q-16 56-3 50M-24 66L-29 34M-24 66Q-34 76-48 78') + O(GOLD, -24, 66, 3.6);
    return at(-4, 0, robe(main) + P(GOLD, 'M-15 30Q0 44 15 30L19 35Q0 54-19 35z') + P(who.hair, 'M-18-14Q-22 8-15 15H15Q22 8 18-14z') + face(who) + hat) + horse + held(suit, who, deep, 43);
  },
  jack(suit, who, { main, deep }) {
    const cap = P(main, 'M-21-12Q-31-28-14-35Q8-43 23-29Q31-20 20-12Q0-20-21-12z') + P(deep, 'M-21-12Q0-22 20-12L20-17Q0-26-21-17z') + P(GOLD, 'M14-20Q24-46 43-41Q39-33 32-32Q30-23 17-17z') + L('#b9741a', 1.6, 'M17-20Q26-34 38-38');
    const ruff = [-24, -14.5, -5, 5, 14.5, 24].map((x, i) => O(i % 2 ? CREAM : '#efe3cb', x, 30 + Math.abs(x) / 9, 8.5, 7.5)).join('');
    return robe(CREAM) + P(main, 'M-60 90V66Q-56 40-30 33L-8 27L-20 90zM60 90V66Q56 40 30 33L8 27L20 90z') + [44, 56, 68].map((y) => O(GOLD, 0, y, 3)).join('') + L(deep, 3, 'M-34 42L-40 90M34 42L40 90')
      + P(who.hair, 'M-20-14Q-28 6-19 17Q-12 21-11 12H11Q12 21 19 17Q28 6 20-14z') + face(who) + ruff + cap + held(suit, who, deep, 42);
  },
};

function court(suit, rank) {
  const { main, deep, pale } = SUITS[suit];
  const X = 58, T = 18, r = 62;
  const arch = `M${X} ${H - T - r}V${T + r}A${r} ${r} 0 0 1 ${W - X} ${T + r}V${H - T - r}A${r} ${r} 0 0 1 ${X} ${H - T - r}z`;
  // Rays of light behind the head, as on a painted sign.
  const rays = round(20, P(CREAM, 'M0 0L-7-130H7z', 'opacity=".55"'));
  const half = at(120, 88, rays) + at(120, 88, FIGURES[rank](suit, WHO[`${suit}-${rank}`], SUITS[suit]));
  const belt = P(deep, 'M50 157H190V179H50z') + P(GOLD, 'M50 157H190V160H50zM50 176H190V179H50z') + Array.from({ length: 9 }, (_, i) => P(i % 2 ? CREAM : GOLD, `M${120 + (i - 4) * 15} 162l5 6-5 6-5-6z`)).join('');
  return `<defs><clipPath id="arch"><path d="${arch}"/></clipPath><clipPath id="top"><path d="M0 0H240V168H0z"/></clipPath><g id="half" clip-path="url(#top)">${half}</g></defs>
    <g clip-path="url(#arch)">${P(pale, arch)}<use href="#half"/><use href="#half" transform="rotate(180 120 168)"/>${belt}</g>${L(main, 3, arch)}`;
}

// ---------- the cards ----------

const sides = (...rows) => rows.flatMap((y) => [[-1, y], [1, y]]);
/** Column (-1, 0, 1), and how far down, 0 to 1. */
const PIPS = { 2: [[0, 0], [0, 1]], 3: [[0, 0], [0, 0.5], [0, 1]], 4: sides(0, 1), 5: [...sides(0, 1), [0, 0.5]], 6: sides(0, 0.5, 1), 7: [...sides(0, 0.5, 1), [0, 0.25]] };

function ace(suit) {
  const { main, pale } = SUITS[suit];
  // Each ace stands in a wreath, so that it is not taken for a six or a two from afar.
  const wreath = round(20, P(main, 'M0-79Q8-73 0-62Q-8-73 0-79z') + O(GOLD, 9, -80, 2.6));
  return at(120, 168, O(pale, 0, 0, 62) + wreath) + sign(suit, 120, 168, suit === 'diamonds' ? 92 : 104);
}
function pips(suit, rank) {
  const size = { diamonds: 53, hearts: 52, spades: 64, clubs: 58 }[suit];
  return PIPS[rank].map(([column, down]) => sign(suit, 120 + column * 41, 60 + down * 216, size, down > 0.5 ? 180 : 0)).join('');
}
function card(part) {
  const svg = (inside) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs><clipPath id="card"><rect width="${W}" height="${H}" rx="16"/></clipPath></defs><g clip-path="url(#card)">${inside}</g><rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="15" fill="none" stroke="${part === 'back' ? '#6d2118' : '#cdbf9f'}" stroke-width="2"/></svg>`;
  if (part === 'back') return svg(back());
  const [suit, rank] = part.split('-');
  const number = COURTS[rank] ?? (rank === 'ace' ? 1 : rank);
  const index = `<text x="30" y="55" text-anchor="middle" font-size="${number === 10 ? 49 : 56}" letter-spacing="${number === 10 ? -5 : 0}" fill="${SUITS[suit].ink}">${number}</text>${sign(suit, 30, 82, suit === 'diamonds' ? 34 : 38)}`;
  // The seven of coins is worth a point by itself, and has a frame of gold for it, open where the number stands.
  const side = L(GOLD, 3.5, 'M62 10H220Q230 10 230 20V226') + O(GOLD, 62, 10, 4) + O(GOLD, 230, 226, 4);
  const seven = part === 'diamonds-7' ? `${side}<g transform="rotate(180 120 168)">${side}</g>` : '';
  const body = COURTS[rank] ? court(suit, rank) : rank === 'ace' ? ace(suit) : pips(suit, rank);
  return svg(`<rect width="${W}" height="${H}" fill="${PAPER}"/>${seven}${body}${index}<g transform="rotate(180 120 168)">${index}</g>`);
}
/** Glazed tiles: a star and a cross that lock into each other. */
function back() {
  const S = 40;
  const tile = (x, y) => at(x, y, round(4, P(CREAM, 'M0-19L4-9L0-5L-4-9z') + P(STRAW, 'M10-10L12-3.500L6-6L3.5-12z')) + O(CREAM, 0, 0, 3.2));
  const tiles = Array.from({ length: 7 * 9 }, (_, i) => tile(120 + ((i % 7) - 3) * S, 168 + (((i / 7) | 0) - 4) * S)).join('');
  const lines = Array.from({ length: 8 }, (_, i) => L('#d8735a', 1.6, `M${120 + (i - 3.5) * S} 0V336`)).join('') + Array.from({ length: 10 }, (_, i) => L('#d8735a', 1.6, `M0 ${168 + (i - 4.5) * S}H240`)).join('');
  return `<rect width="${W}" height="${H}" fill="${PAPER}"/><clipPath id="in"><rect x="13" y="13" width="214" height="310" rx="8"/></clipPath><g clip-path="url(#in)"><rect width="${W}" height="${H}" fill="#a93a29"/>${lines}${tiles}</g><rect x="13" y="13" width="214" height="310" rx="8" fill="none" stroke="#a93a29" stroke-width="3"/>`;
}
/** The French signs, for the skins with a French pack. */
const FRENCH = {
  coins: 'M0-49Q14-22 37 0Q14 22 0 49Q-14 22-37 0Q-14-22 0-49z',
  cups: 'M0 46C-10 26-45 8-45-18C-45-36-32-45-20-45C-9-45-2-38 0-29C2-38 9-45 20-45C32-45 45-36 45-18C45 8 10 26 0 46z',
  swords: 'M0-48C8-26 43-8 43 14C43 28 33 36 22 36C14 36 8 32 5 26C6 38 10 45 17 48H-17C-10 45-6 38-5 26C-8 32-14 36-22 36C-33 36-43 28-43 14C-43-8-8-26 0-48z',
  clubs: 'M0-48A21 21 0 0 1 17-14A21.500 21.500 0 1 1 5 20C6 34 10 44 18 48H-18C-10 44-6 34-5 20A21.500 21.500 0 1 1-17-14A21 21 0 0 1 0-48z',
};

// ---------- into files ----------

const KNOWN = { jack: 'page', queen: 'knight', king: 'king' };
const wanted = process.argv.slice(2);
const font = readFileSync(join(HERE, '../../blender/fonts/serif.woff2')).toString('base64');
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
  const draw = async (skin, part, svg, width, height, colours) => {
    if (wanted.length && !wanted.includes(part)) return;
    await page.setViewportSize({ width, height });
    await page.setContent(`<style>@font-face{font-family:index;src:url(data:font/woff2;base64,${font})}*{margin:0}svg{display:block}text{font-family:index;font-weight:700}</style>${svg}`);
    await page.evaluate(() => document.fonts.ready);
    const input = await page.screenshot({ omitBackground: true });
    mkdirSync(join(HERE, 'art', skin), { recursive: true });
    writeFileSync(join(HERE, 'art', skin, `${part}.webp`), execFileSync('convert', ['png:-', '-filter', 'Box', '-resize', '50%', '-dither', 'None', '-colors', String(colours), '-define', 'webp:lossless=true', '-define', 'webp:method=6', 'webp:-'], { input }));
  };
  for (const suit of Object.keys(SUITS)) for (const rank of RANKS) await draw('osteria', `${suit}-${rank}`, card(`${suit}-${rank}`), W, H, KNOWN[rank] ? 80 : 40);
  await draw('osteria', 'back', card('back'), W, H, 32);
  const small = (inside) => `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="-50 -50 100 100">${inside}</svg>`;
  for (const [suit, { name }] of Object.entries(SUITS)) await draw('osteria', `sign-${name}`, small(at(0, 0, SIGNS[suit], { size: 0.96 })), 96, 96, 48);
  for (const [skin, colours] of [['club', { coins: '#d8473f', cups: '#c8302c', swords: '#22252b', clubs: '#22252b' }], ['riviera', { coins: '#2272e4', cups: '#e63946', swords: '#22252b', clubs: '#1f9d55' }]]) {
    for (const [name, colour] of Object.entries(colours)) await draw(skin, `sign-${name}`, small(P(colour, FRENCH[name])), 96, 96, 16);
  }
} finally {
  await browser.close();
}
