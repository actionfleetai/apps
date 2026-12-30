// Draws the cards of both skins, 240 × 336, as WebP. The tables, the cover and
// skin.json are made by art.py, which needs these cards: run this one first.
//   node games/spider-solitaire/art.mjs [silk] [hearts-7 back …]
// Needs Playwright's Chromium and ImageMagick.
//
// Ten columns on a phone make a card 34 px wide, and all that shows of most
// cards is their top edge. So rank and suit stand there beside each other, as
// large as they go, and below them is one large sign.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = import.meta.dirname, W = 240, H = 336, ROUND = 16;
const font = (name) => readFileSync(join(HERE, '../../blender/fonts', `${name}.woff2`)).toString('base64');

/** Each suit about 1000 high round its middle. */
const SUITS = {
  spades: 'M0 -500C70 -290 430 -130 430 160C430 300 320 380 205 380C130 380 75 345 45 290C50 390 85 450 150 500L-150 500C-85 450 -50 390 -45 290C-75 345 -130 380 -205 380C-320 380 -430 300 -430 160C-430 -130 -70 -290 0 -500Z',
  hearts: 'M0 480C-60 300 -460 80 -460 -200C-460 -360 -350 -460 -225 -460C-120 -460 -40 -400 0 -300C40 -400 120 -460 225 -460C350 -460 460 -360 460 -200C460 80 60 300 0 480Z',
  diamonds: 'M0 -500C70 -330 230 -110 380 0C230 110 70 330 0 500C-70 330 -230 110 -380 0C-230 -110 -70 -330 0 -500Z',
  clubs: 'M0 -480C130 -480 220 -385 220 -270C220 -200 185 -140 135 -95C160 -110 195 -118 235 -118C360 -118 455 -25 455 100C455 225 360 318 240 318C160 318 90 275 48 205C52 370 85 440 150 500L-150 500C-85 440 -52 370 -48 205C-90 275 -160 318 -240 318C-360 318 -455 225 -455 100C-455 -25 -360 -118 -235 -118C-195 -118 -160 -110 -135 -95C-185 -140 -220 -200 -220 -270C-220 -385 -130 -480 0 -480Z',
};
const RANKS = { ace: 'A', 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', jack: 'J', queen: 'Q', king: 'K' };

/** What a court wears, 200 × 100: a cap with a feather, a coronet, a crown. */
const HATS = {
  jack: ({ gold, suit, line }) => `
    <path fill="${gold}" d="M58 66C40 14 104 -22 184 -2C172 2 166 8 160 16C152 14 146 18 142 26C134 24 126 30 122 38C112 36 100 44 92 64Z"/>
    <path fill="none" stroke="${line}" stroke-width="3" stroke-linecap="round" d="M74 60C84 32 112 14 150 6"/>
    <path fill="${suit}" d="M34 98L30 76C-2 62 14 28 62 38C96 26 176 24 194 54C200 72 176 80 158 78L154 98Z"/><path fill="none" stroke="${gold}" stroke-width="6" d="M31 82Q92 74 157 82"/>`,
  queen: ({ gold, suit, paper }) => `
    <path fill="${gold}" d="M24 94L10 44Q36 68 54 36Q76 66 100 22Q124 66 146 36Q164 68 190 44L176 94Z"/>
    ${[[10, 38], [54, 28], [100, 12], [146, 28], [190, 38]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9" fill="${suit}"/>`).join('')}
    ${[52, 100, 148].map((x) => `<circle cx="${x}" cy="80" r="6.5" fill="${paper}"/>`).join('')}`,
  king: ({ gold, suit, paper }) => `
    <path fill="${suit}" d="M34 80C16 20 72 10 100 30C128 10 184 20 166 80Z"/>
    <path fill="${gold}" d="M22 78L10 26L54 56L88 20H112L146 56L190 26L178 78Z"/><path fill="${gold}" d="M94 -8H106V2H118V13H106V26H94V13H82V2H94Z"/>
    <rect fill="${gold}" x="20" y="80" width="160" height="18" rx="5"/>
    ${[52, 100, 148].map((x) => `<path fill="${paper}" d="M${x - 9} 66L${x} 55L${x + 9} 66L${x} 77Z"/>`).join('')}`,
};

/** A cobweb round 0, 0. Its threads hang a little towards the middle, and no two turns are quite alike. */
function web(size, spokes, turns, drops = '') {
  const angle = (n) => ((n % spokes) + 0.22 * Math.sin((n % spokes) * 2.3)) * ((2 * Math.PI) / spokes);
  const at = (n, far) => [Math.cos(angle(n)) * far, Math.sin(angle(n)) * far];
  const ring = (t, n) => size * (0.12 + (0.86 * (t + 1)) / turns) * (1 + 0.035 * Math.sin((n % spokes) * 1.7 + t * 2.1));
  const say = ([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  let lines = '', dew = '';
  for (let n = 0; n < spokes; n++) lines += `M0 0L${say(at(n, size * 1.12))}`;
  for (let t = 0; t < turns; t++) {
    lines += `M${say(at(0, ring(t, 0)))}`;
    for (let n = 0; n < spokes; n++) {
      const [a, b] = [at(n, ring(t, n)), at(n + 1, ring(t, n + 1))];
      lines += `Q${say([((a[0] + b[0]) / 2) * 0.86, ((a[1] + b[1]) / 2) * 0.86])} ${say(b)}`;
      if (drops && (n * 5 + t * 3) % 7 < 2) dew += `<circle cx="${a[0].toFixed(1)}" cy="${a[1].toFixed(1)}" r="${1.8 + ((n + t) % 3) * 0.7}" fill="${drops}" stroke="none"/>`;
    }
  }
  return `<path fill="none" d="${lines}"/>${dew}`;
}
/** Threads wound over and under: arcs in squares that take turns. */
function weave(step) {
  let lines = '';
  for (let y = 0; y < H / step + 1; y++) for (let x = 0; x < W / step + 1; x++) {
    const [px, py] = [x * step, y * step];
    for (let r = step / 4; r < step; r += step / 4) lines += (x + y) % 2 ? `M${px} ${py + r}A${r} ${r} 0 0 0 ${px + r} ${py}` : `M${px + step - r} ${py}A${r} ${r} 0 0 0 ${px + step} ${py + r}`;
  }
  return `<path fill="none" d="${lines}"/>`;
}

const SKINS = {
  dew: {
    font: 'serif', bare: '#fffaf0', weight: 700, high: 104, base: 101,
    paper: () => '#fbf7ec', edge: '#b9ad95', gold: '#d59b32',
    ink: { spades: '#1c2230', hearts: '#c22836', diamonds: '#c22836', clubs: '#1c2230' },
    sign: (path, ink, size) => `<path fill="${ink}" d="${path}"/><g clip-path="url(#sign)" stroke="#fbf7ec" stroke-width="${1.5 * (1000 / size)}" opacity=".5">${web(620, 12, 6)}</g>`,
    back: `<rect width="${W}" height="${H}" fill="#f4ecd9"/><rect x="9" y="9" width="${W - 18}" height="${H - 18}" rx="9" fill="#7d2f3a"/>
      <clipPath id="in"><rect x="15" y="15" width="${W - 30}" height="${H - 30}" rx="5"/></clipPath>
      <g clip-path="url(#in)" stroke="#f0d9c4" stroke-width="1.7" transform="translate(0 0)"><g transform="translate(120 168)">${web(196, 14, 9, '#fff6e6')}</g></g>
      <rect x="15" y="15" width="${W - 30}" height="${H - 30}" rx="5" fill="none" stroke="#e2b9a0" stroke-width="2"/>`,
  },
  silk: {
    font: 'sans', bare: '#4a3520', weight: 700, high: 104, base: 101,
    paper: (suit) => ({ spades: '#2d3a6e', hearts: '#b5303f', diamonds: '#b9741a', clubs: '#23694f' })[suit], edge: '#f3ead8', gold: '#f2c866',
    ink: { spades: '#fbf4e4', hearts: '#fbf4e4', diamonds: '#fbf4e4', clubs: '#fbf4e4' },
    sign: (path, ink) => `<path fill="${ink}" d="${path}"/><g clip-path="url(#sign)" fill="none" stroke="currentColor" stroke-width="3" opacity=".62">${[0.8, 0.62, 0.44, 0.26].map((by) => `<path d="${path}" transform="scale(${by})" vector-effect="non-scaling-stroke"/>`).join('')}</g>`,
    back: `<rect width="${W}" height="${H}" fill="#38343a"/><g stroke="#e9dcc3" stroke-width="2.6" opacity=".85" transform="translate(0 -4)">${weave(48)}</g>
      <rect x="7" y="7" width="${W - 14}" height="${H - 14}" rx="10" fill="none" stroke="#38343a" stroke-width="16"/><rect x="11" y="11" width="${W - 22}" height="${H - 22}" rx="7" fill="none" stroke="#e9dcc3" stroke-width="2.5"/>`,
  },
};

function face(skin, suit, rank) {
  const ink = skin.ink[suit], paper = skin.paper(suit), path = SUITS[suit];
  const small = (x, y, size) => `<path fill="${ink}" d="${path}" transform="translate(${x} ${y}) scale(${size / 1000})"/>`;
  const court = HATS[rank];
  const size = rank === 'ace' ? 188 : court ? 116 : 158;
  const middle = court ? 265 : 224;
  // The serif J hangs to the left and below the line.
  const [left, low, high] = rank === 'jack' && skin.font === 'serif' ? [33, skin.base - 15, 88] : [15, skin.base, skin.high];
  return `<rect width="${W}" height="${H}" fill="${paper}"/>
    <text x="${left}" y="${low}" fill="${ink}" font-size="${high}" ${rank === '10' ? 'textLength="112" lengthAdjust="spacingAndGlyphs"' : ''}>${RANKS[rank]}</text>
    ${small(188, 60, 78)}
    <clipPath id="sign"><path d="${path}"/></clipPath>
    <g transform="translate(120 ${middle}) scale(${size / 1000})">${skin.sign(path, ink, size)}</g>
    ${court ? `<g transform="translate(62 138) scale(.58 .64)">${court({ gold: skin.gold, suit: ink, paper, line: paper })}</g>` : ''}`;
}
/** A groove: its dark side shows on a pale table, its lit side on a dark one. */
const slot = [['#1f1c22', 0.09, 0, 'fill'], ['#fffaf0', 0.55, 1, 'stroke'], ['#1f1c22', 0.36, -1, 'stroke']]
  .map(([color, opacity, by, how]) => `<rect x="${4 + by}" y="${4 + by}" width="${W - 8}" height="${H - 8}" rx="${ROUND - 3}" fill="none" stroke-width="3" ${how}="${color}" ${how}-opacity="${opacity}"/>`).join('');
const home = (line) => `<g stroke="${line}" stroke-width="5" stroke-linecap="round" transform="translate(120 168)">${web(96, 8, 4)}</g>`;

const asked = process.argv.slice(2);
const only = Object.keys(SKINS).filter((id) => asked.includes(id));
const parts = asked.filter((one) => !SKINS[one]);
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  for (const id of only.length ? only : Object.keys(SKINS)) {
    const skin = SKINS[id];
    const out = join(HERE, 'art', id);
    mkdirSync(out, { recursive: true });
    const all = { back: skin.back, slot, home: home(skin.bare), ...Object.fromEntries(Object.keys(SUITS).flatMap((suit) => Object.keys(RANKS).map((rank) => [`${suit}-${rank}`, face(skin, suit, rank)]))) };
    for (const [name, inside] of Object.entries(all)) {
      if (parts.length && !parts.includes(name)) continue;
      const bare = name === 'slot' || name === 'home';
      const card = bare ? inside : `<clipPath id="card"><rect width="${W}" height="${H}" rx="${ROUND}"/></clipPath><g clip-path="url(#card)">${inside}</g><rect x="1.5" y="1.5" width="${W - 3}" height="${H - 3}" rx="${ROUND - 1.5}" fill="none" stroke="${skin.edge}" stroke-width="3"/>`;
      await page.setContent(`<style>@font-face{font-family:rank;src:url(data:font/woff2;base64,${font(skin.font)});font-weight:100 900}*{margin:0}svg{display:block;font-family:rank;font-weight:${skin.weight};color:${bare ? '#000' : skin.paper(name.split('-')[0]) ?? '#000'}}</style><svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${card}</svg>`);
      await page.evaluate(() => document.fonts.ready);
      const png = await page.screenshot({ omitBackground: true });
      execFileSync('convert', ['png:-', '-colors', name === 'back' ? '48' : '40', '-define', 'webp:lossless=true', '-define', 'webp:method=6', join(out, `${name}.webp`)], { input: png });
    }
  }
} finally {
  await browser.close();
}
