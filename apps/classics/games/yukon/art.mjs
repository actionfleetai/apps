// Draws the flat pictures: the backs of the cards, the signs of the
// foundations and the night sky. art.py photographs the tables and the cover,
// with these backs on its cards: run it after this one.
//   node games/yukon/art.mjs [cabin/back …]
// Needs Playwright's Chromium.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = join(import.meta.dirname, 'art');

// Numbers that look thrown, and are the same every time.
let last = 11;
const some = (from, to) => {
  last = (last * 48271) % 2147483647;
  return from + ((to - from) * last) / 2147483647;
};

// ---------- the back of the cabin's cards: spruce and mountains, the same either way up ----------

const spruce = (x, y, high, colour) => {
  const wide = high * 0.4;
  const tiers = [0, 1, 2, 3].map((n) => {
    const top = y - high + n * high * 0.19, low = top + high * 0.33, half = (wide / 2) * (0.4 + n * 0.2);
    return `M${x} ${top}L${x + half} ${low}Q${x} ${low - high * 0.05} ${x - half} ${low}Z`;
  });
  return `<path fill="${colour}" d="${tiers.join('')}M${x - high * 0.025} ${y - high * 0.12}h${high * 0.05}V${y}h${-high * 0.05}Z"/>`;
};
function cabinBack() {
  const cream = '#f6ecd6', green = '#1f4b3f', dark = '#15362d', gold = '#e0a63c', far = '#5f8f7c', near = '#34705c';
  const view = `<g clip-path="url(#half)">
    <rect x="22" y="22" width="196" height="146" fill="${cream}"/>
    <circle cx="120" cy="86" r="31" fill="${gold}"/>
    ${Array.from({ length: 17 }, (_, n) => `<path d="M120 86L${120 + 200 * Math.cos((n * Math.PI) / 16)} ${86 - 200 * Math.sin((n * Math.PI) / 16)}" stroke="${gold}" stroke-width="2.4" stroke-dasharray="0 39 200" />`).join('')}
    <path fill="${far}" d="M10 150L60 84 82 108 104 78 146 128 178 92 232 150V170H10Z"/>
    <path fill="${cream}" d="M60 84L44 105 55 102 62 109 71 98 78 104ZM104 78L88 100 98 99 106 107 114 96 122 99ZM178 92L163 109 172 108 180 115 188 106 194 109Z"/>
    <path fill="${near}" d="M10 152Q60 122 118 142T232 132V170H10Z"/>
    ${[[34, 164, 62], [58, 170, 46], [206, 164, 66], [182, 170, 48], [84, 172, 34], [156, 172, 36]].map((one) => spruce(...one, dark)).join('')}
  </g>`;
  return `<defs><clipPath id="half"><rect x="22" y="22" width="196" height="146"/></clipPath></defs>
    <rect width="240" height="336" rx="17" fill="${cream}"/>
    <rect x="11" y="11" width="218" height="314" rx="8" fill="${green}"/>
    <rect x="17" y="17" width="206" height="302" rx="4" fill="none" stroke="${gold}" stroke-width="1.8"/>
    ${view}<g transform="rotate(180 120 168)">${view}</g>
    <rect x="11" y="155" width="218" height="26" fill="${green}"/>
    <path d="M22 158H218M22 178H218" stroke="${gold}" stroke-width="1.8"/>
    ${Array.from({ length: 9 }, (_, n) => `<path d="M${40 + n * 20} 161.5l6.5 6.5-6.5 6.5-6.5-6.5z" fill="${n % 2 ? cream : gold}"/>`).join('')}`;
}

// ---------- the back of the winter cards: a mitten's star, stitch by stitch ----------

/** The star has eight petals: each lies between an upright, or a line across, and a slope. */
const inStar = (x, y) => {
  const [near, far] = [Math.min(x, y), Math.max(x, y)];
  return (near >= 1 && near <= 5 && far - near >= 1 && far - near <= 5) || (near === 0 && far === 9) || (near >= 8 && far <= 9 && near === far);
};
function winterBack() {
  const wool = '#b8323a', deep = '#9c252f', cream = '#fbf3e4';
  const across = 21, w = 216 / across, down = 29, h = 312 / down;
  const star = (c, r) => {
    if (Math.abs(r - 14) <= 10) return inStar(Math.abs(c - 10), Math.abs(r - 14));
    // Above and below it: a row of small lice, and a zigzag.
    const edge = Math.min(r, down - 1 - r);
    return edge === 2 ? c % 2 === 0 : edge === 0 && c % 4 === 2;
  };
  let stitches = '';
  for (let r = 0; r < down; r++) {
    for (let c = 0; c < across; c++) {
      const x = 12 + (c + 0.5) * w, y = 12 + (r + 0.32) * h;
      const leg = (way) => `M${x} ${y + h * 0.86}Q${x + way * w * 0.1} ${y + h * 0.42} ${x + way * w * 0.44} ${y - h * 0.1}`;
      stitches += `<path d="${leg(-1)}${leg(1)}" stroke="${star(c, r) ? cream : wool}"/>`;
    }
  }
  return `<defs><clipPath id="in"><rect x="12" y="12" width="216" height="312" rx="7"/></clipPath></defs>
    <rect width="240" height="336" rx="17" fill="#fffdf8"/><rect x="12" y="12" width="216" height="312" rx="7" fill="${deep}"/>
    <g clip-path="url(#in)" fill="none" stroke-width="${w * 0.47}" stroke-linecap="round">${stitches}</g>
    <rect x="12" y="12" width="216" height="312" rx="7" fill="none" stroke="${deep}" stroke-width="1.5"/>`;
}

// ---------- the signs of the foundations ----------

/** Each in a square of 100. */
const SUITS = {
  spades: 'M50 8C58 29 88 42 88 65A19 19 0 0 1 54 72C54 82 58 87 64 92H36C42 87 46 82 46 72A19 19 0 0 1 12 65C12 42 42 29 50 8Z',
  hearts: 'M50 91C42 76 10 58 10 34A20.5 20.5 0 0 1 50 28A20.5 20.5 0 0 1 90 34C90 58 58 76 50 91Z',
  diamonds: 'M50 7C58 24 70 38 84 50C70 62 58 76 50 93C42 76 30 62 16 50C30 38 42 24 50 7Z',
  clubs: 'M50 8A20 20 0 0 1 66 40A20 20 0 1 1 54 71C54 81 58 87 64 92H36C42 87 46 81 46 71A20 20 0 1 1 34 40A20 20 0 0 1 50 8Z',
};
/** Burnt into the wood: dark, darker at its edge, with a glint where the wood begins again. */
const burnt = (suit) => `<defs><filter id="soot" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.4"/></filter></defs>
  <path d="${SUITS[suit]}" fill="none" stroke="#1c0d04" stroke-opacity="0.55" stroke-width="5" filter="url(#soot)"/>
  <path d="${SUITS[suit]}" transform="translate(0.7 1.1)" fill="none" stroke="#e7b98a" stroke-opacity="0.75" stroke-width="1.6"/>
  <path d="${SUITS[suit]}" fill="#28140a"/>`;
/** Sewn onto the blanket: a piece of felt with a running stitch. */
const sewn = (suit, colour, thread) => `<defs><filter id="lift" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0.8" dy="1.6" stdDeviation="1.1" flood-color="#1d3342" flood-opacity="0.5"/></filter></defs>
  <path d="${SUITS[suit]}" fill="${colour}" filter="url(#lift)"/>
  <path d="${SUITS[suit]}" transform="translate(50 52) scale(0.8) translate(-50 -52)" fill="none" stroke="${thread}" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="5 4.4"/>`;
/** Drawn in light on the sky, as the signs of the stars are. */
const lit = (suit) => `<defs><filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3.2"/></filter></defs>
  <path d="${SUITS[suit]}" fill="#6fe3c0" fill-opacity="0.16" stroke="#6fe3c0" stroke-opacity="0.7" stroke-width="4" filter="url(#glow)"/>
  <path d="${SUITS[suit]}" fill="none" stroke="#d9fff1" stroke-width="3.4" stroke-linejoin="round"/>`;

// ---------- the night sky ----------

function sky() {
  const curtain = (y, high, colour, strong, shift) => {
    let rays = '';
    for (let x = -40; x < 1240; x += 9) {
      const top = y + Math.sin(x / 190 + shift) * 90 + Math.sin(x / 71 + shift * 2) * 26;
      const reach = high * (0.55 + 0.45 * Math.abs(Math.sin(x / 130 + shift)) + some(-0.12, 0.12));
      rays += `<rect x="${x}" y="${top - reach}" width="13" height="${reach * 1.22}" fill="url(#${colour})" opacity="${strong * some(0.62, 1)}"/>`;
    }
    return `<g filter="url(#veil)">${rays}</g>`;
  };
  const fade = (id, from, to) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${to}" stop-opacity="0"/><stop offset="0.45" stop-color="${to}" stop-opacity="0.4"/><stop offset="0.82" stop-color="${from}"/><stop offset="1" stop-color="${from}" stop-opacity="0"/></linearGradient>`;
  const ridge = (y, rough, colour) => {
    let line = `M0 1200V${y}`;
    for (let x = 0; x <= 1200; x += 40) line += `L${x} ${y + Math.sin(x / 170 + y) * rough + some(-rough, rough) * 0.35}`;
    return `<path d="${line}V1200Z" fill="${colour}"/>`;
  };
  const stars = Array.from({ length: 150 }, () => `<circle cx="${some(0, 1200)}" cy="${some(0, 1000)}" r="${some(0.6, 1.7)}" fill="#eaf4ff" opacity="${some(0.25, 0.8)}"/>`).join('');
  return `<defs>${fade('green', '#3fbf8c', '#2a8f86')}${fade('violet', '#4a9a9a', '#6a4fa0')}
    <linearGradient id="night" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1424"/><stop offset="0.7" stop-color="#123040"/><stop offset="1" stop-color="#143a45"/></linearGradient>
    <filter id="veil" x="0" y="0" width="100%" height="100%"><feGaussianBlur stdDeviation="9 16"/></filter></defs>
    <rect width="1200" height="1200" fill="url(#night)"/>${stars}
    ${curtain(420, 330, 'violet', 0.3, 0.4)}${curtain(640, 380, 'green', 0.34, 2.1)}${curtain(900, 260, 'green', 0.2, 4.2)}
    ${ridge(1030, 34, '#0d212c')}${ridge(1105, 22, '#091720')}`;
}

const FELT = { clubs: ['#1d8a4d', '#d9f2e2'], diamonds: ['#2468c8', '#dbe8fb'], hearts: ['#cf3140', '#fbdfe1'], spades: ['#26303a', '#d5dde4'] };
const CARD = [240, 336, '0 0 240 336'], SIGN = [128, 128, '0 0 100 100'];
const PICTURES = {
  'cabin/back': [...CARD, cabinBack],
  'winter/back': [...CARD, winterBack],
  ...Object.fromEntries(Object.keys(SUITS).flatMap((suit) => [
    [`cabin/home-${suit}`, [...SIGN, () => burnt(suit)]],
    [`winter/home-${suit}`, [...SIGN, () => sewn(suit, ...FELT[suit])]],
    [`aurora/home-${suit}`, [...SIGN, () => lit(suit)]],
  ])),
  'aurora/table': [1200, 1200, '0 0 1200 1200', sky],
};

const asked = process.argv.slice(2);
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  for (const [name, [width, height, box, draw]] of Object.entries(PICTURES)) {
    if (asked.length && !asked.includes(name)) continue;
    await page.setViewportSize({ width, height });
    await page.setContent(`<style>*{margin:0}svg{display:block}</style><svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${box}">${draw()}</svg>`);
    const png = (await page.screenshot({ omitBackground: true })).toString('base64');
    // The browser saves it: the soft night sky shows every block of a rougher file.
    const saved = await page.evaluate(async ([png, quality]) => {
      const image = Object.assign(new Image(), { src: `data:image/png;base64,${png}` });
      await image.decode();
      const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
      canvas.getContext('2d').drawImage(image, 0, 0);
      return canvas.toDataURL('image/webp', quality).split(',')[1];
    }, [png, name.endsWith('table') ? 0.96 : 0.88]);
    const file = join(HERE, `${name}.webp`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, Buffer.from(saved, 'base64'));
  }
} finally {
  await browser.close();
}
