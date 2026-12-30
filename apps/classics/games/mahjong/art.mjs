// Draws the 42 faces of each skin: what is cut into a tile, on nothing. The
// tiles themselves, the tables and the cover are art.py's, which needs these.
// The same drawings as in Mahjong Solitaire, but with a small number or letter
// in the corner: a hand has to be read, not only matched.
// Needs Playwright's Chromium and ImageMagick.
//   node games/mahjong/art.mjs [bamboo|bright]
//   node games/mahjong/art.mjs bamboo --large=DIR   four times the size, for the cover
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = join(import.meta.dirname, 'art');
const [only, large] = [process.argv.slice(2).find((one) => !one.startsWith('--')), process.argv.find((one) => one.startsWith('--large='))?.slice(8)];
const font = (name) => readFileSync(join(import.meta.dirname, '../../blender/fonts', `${name}.woff2`)).toString('base64');

const range = (n) => Array.from({ length: n }, (_, k) => k);
const round = (count, draw, from = 0) => range(count).map((k) => `<g transform="rotate(${from + (k * 360) / count})">${draw(k)}</g>`).join('');
const put = (x, y, drawing, scale = 1, turn = 0) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${scale})">${drawing}</g>`;
/** A petal, a leaf: a point at its foot, one at its tip, `wide` across. */
const petal = (long, wide, blunt = 0.55) => `M0 0C${wide} ${-long * 0.3} ${wide * blunt} ${-long * 0.9} 0 ${-long}C${-wide * blunt} ${-long * 0.9} ${-wide} ${-long * 0.3} 0 0Z`;
const sign = (text, x, y, size, colour, face = 'cjk') => `<text x="${x}" y="${y}" font-family="${face}" font-size="${size}" font-weight="700" fill="${colour}" ${face === 'cjk' ? `stroke="${colour}" stroke-width="1.8" stroke-linejoin="round"` : ''} text-anchor="middle" dominant-baseline="central">${text}</text>`;

// Where so many things go on a face 100 × 136.
const SPOTS = {
  2: [[50, 38], [50, 98]], 3: [[24, 27], [50, 68], [76, 109]], 4: [[28, 37], [72, 37], [28, 99], [72, 99]],
  5: [[25, 29], [75, 29], [50, 68], [25, 107], [75, 107]], 6: [[29, 27], [71, 27], [29, 71], [71, 71], [29, 110], [71, 110]],
  7: [[22, 21], [50, 33], [78, 45], [30, 79], [70, 79], [30, 114], [70, 114]], 8: [20, 52, 84, 116].flatMap((y) => [[30, y], [70, y]]),
  9: [24, 68, 112].flatMap((y) => [[20, y], [50, y], [80, y]]),
};

// ---------- bamboo: cut into bone and painted ----------

const [RED, GREEN, BLUE, INK, BONE] = ['#bf2f26', '#23754a', '#214f8f', '#20262e', '#f6ecd6'];
const dot = (r, colour) => `<circle r="${r}" fill="${colour}"/><circle r="${r * 0.68}" fill="none" stroke="${BONE}" stroke-width="${r * 0.15}"/><circle r="${r * 0.2}" fill="${BONE}"/>`;
const wheel = `<circle r="41" fill="${GREEN}"/><circle r="35.500" fill="none" stroke="${BONE}" stroke-width="3"/>${round(12, () => `<circle cy="-28" r="4" fill="${BONE}"/>`)}
  <circle r="21.500" fill="${BONE}"/><circle r="18.500" fill="${RED}"/>${round(8, () => `<path d="${petal(16, 5)}" fill="${BONE}"/>`)}<circle r="4.500" fill="${RED}"/>`;
/** A stick of bamboo with its joints, `high` tall. */
const stick = (high, colour, w = 7) => {
  const h = high / 2;
  return `<path d="M${-w} ${-h}Q0 ${-h - 4} ${w} ${-h}Q${w * 0.55} ${-h / 2} ${w * 0.75} -3Q${w * 1.25} 0 ${w * 0.75} 3Q${w * 0.55} ${h / 2} ${w} ${h}Q0 ${h + 4} ${-w} ${h}Q${-w * 0.55} ${h / 2} ${-w * 0.75} 3Q${-w * 1.25} 0 ${-w * 0.75} -3Q${-w * 0.55} ${-h / 2} ${-w} ${-h}Z" fill="${colour}"/>
    <path d="M0 ${-h + 5}V-6M0 6V${h - 5}" stroke="${BONE}" stroke-width="${w * 0.3}" stroke-linecap="round"/>`;
};
const sparrow = `<path d="M8 122C30 112 66 112 94 120" stroke="${GREEN}" stroke-width="6" fill="none" stroke-linecap="round"/>${put(82, 117, `<path d="${petal(26, 7)}" fill="${GREEN}"/>`, 1, 38)}${put(20, 117, `<path d="${petal(22, 6)}" fill="${GREEN}"/>`, 1, -40)}
  ${[-62, -44, -26].map((turn, k) => put(38, 84, `<path d="${petal(56 - k * 3, 9, 0.9)}" fill="${k % 2 ? BLUE : GREEN}"/><circle cy="${-44 + k * 3}" r="4.200" fill="${RED}"/>`, 1, turn - 60)).join('')}
  <path d="M34 92C32 66 46 56 56 48C58 34 70 24 80 30C90 36 88 50 82 58C84 84 66 108 48 106C40 105 35 100 34 92Z" fill="${GREEN}"/>
  <path d="M42 86C46 68 60 62 72 66C70 84 58 98 46 98C42 96 41 92 42 86Z" fill="${BLUE}"/><path d="M50 86C54 78 60 74 66 73M50 92C56 88 60 85 64 81" stroke="${BONE}" stroke-width="2.500" fill="none" stroke-linecap="round"/>
  <path d="M86 38L97 42L86 47Z" fill="${RED}"/><path d="M72 29C70 20 74 14 80 12C79 18 82 20 80 29Z" fill="${RED}"/><circle cx="78" cy="40" r="3.600" fill="${BONE}"/><circle cx="78" cy="40" r="1.700" fill="${INK}"/>
  <path d="M52 105V116M62 101V115" stroke="${RED}" stroke-width="3.500" stroke-linecap="round"/>`;
const sticks = {
  1: () => put(5.5, 7, sparrow, 0.92),
  2: () => [36, 100].map((y) => put(50, y, stick(48, GREEN, 9))).join(''),
  3: () => put(50, 36, stick(46, GREEN, 8.5)) + [28, 72].map((x) => put(x, 100, stick(46, GREEN, 8.5))).join(''),
  4: () => SPOTS[4].map(([x, y], n) => put(x, y, stick(46, n % 3 ? BLUE : GREEN, 8.5))).join(''),
  5: () => SPOTS[4].map(([x, y], n) => put(x < 50 ? 21 : 79, y, stick(46, n % 3 ? BLUE : GREEN, 8))).join('') + put(50, 68, stick(46, RED, 8)),
  6: () => [36, 100].flatMap((y) => [20, 50, 80].map((x) => put(x, y, stick(46, y < 50 ? GREEN : BLUE, 8)))).join(''),
  7: () => put(50, 22, stick(27, RED, 7.5)) + [66, 111].flatMap((y) => [20, 50, 80].map((x) => put(x, y, stick(31, x === 50 ? BLUE : GREEN, 7.5)))).join(''),
  8: () => [1, -1].map((way) => [[13, 0], [37, -26], [63, 26], [87, 0]].map(([x, turn]) => put(x, 68 - way * 33, stick(46, way > 0 ? GREEN : BLUE, 7), 1, turn * way)).join('')).join(''),
  9: () => [23, 68, 113].flatMap((y) => [20, 50, 80].map((x) => put(x, y, stick(29, x === 50 ? RED : y === 68 ? BLUE : GREEN, 7)))).join(''),
};
const DOTS = [[], [], [BLUE, GREEN], [BLUE, RED, GREEN], [BLUE, GREEN, GREEN, BLUE], [BLUE, GREEN, RED, GREEN, BLUE], [GREEN, GREEN, RED, RED, RED, RED], [GREEN, GREEN, GREEN, RED, RED, RED, RED], Array(8).fill(BLUE), [...Array(3).fill(BLUE), ...Array(3).fill(RED), ...Array(3).fill(GREEN)]];
const SIZE = [0, 0, 24, 18.5, 20, 17.5, 17, 14, 14.5, 13.5];

const leaves = (y = 104) => `<g fill="${GREEN}">${put(50, y, `<path d="${petal(40, 11)}"/>`, 1, 72)}${put(50, y, `<path d="${petal(40, 11)}"/>`, 1, -72)}</g>`;
const stem = `<path d="M50 60C52 84 48 100 50 126" stroke="${GREEN}" stroke-width="5" fill="none" stroke-linecap="round"/>`;
const blooms = [
  // Plum: five round petals. Orchid: three narrow and a lip. Chrysanthemum: a sun of them. Lotus: a cup.
  () => stem + leaves(112) + put(50, 50, `${round(5, () => '<ellipse cy="-22" rx="16" ry="18" fill="#d9557c"/>')}<circle r="12" fill="#f3c14b"/>${round(5, () => `<circle cy="-18" r="2.600" fill="${BONE}"/>`, 36)}<circle r="4.500" fill="${RED}"/>`),
  () => stem + leaves(116) + put(50, 58, `${[0, 125, -125].map((turn) => `<path d="${petal(48, 14)}" fill="#7d4ea3" transform="rotate(${turn})"/>`).join('')}${[62, -62].map((turn) => `<path d="${petal(40, 22, 0.9)}" fill="#a573c4" transform="rotate(${turn})"/>`).join('')}<path d="M-9 0C-16 22 -8 30 0 30C8 30 16 22 9 0Z" fill="#e2a02d"/><circle r="6" fill="${RED}"/>`),
  () => stem + leaves(116) + put(50, 52, `${round(14, () => `<path d="${petal(45, 7.5, 0.9)}" fill="#d9861f"/>`)}${round(10, () => `<path d="${petal(28, 6, 0.9)}" fill="#f3b93f"/>`, 13)}<circle r="8" fill="${RED}"/>`),
  () => `<ellipse cx="50" cy="112" rx="42" ry="11" fill="${GREEN}"/><path d="M50 112L16 107M50 112L84 107M50 112V121" stroke="${BONE}" stroke-width="2"/>${put(50, 100, `${[62, -62, 38, -38].map((turn, k) => `<path d="${petal(k < 2 ? 50 : 64, 15)}" fill="${k < 2 ? '#d77a9d' : '#c5517f'}" transform="rotate(${turn})"/>`).join('')}${[17, -17].map((turn) => `<path d="${petal(74, 15)}" fill="#e39ab4" transform="rotate(${turn})"/>`).join('')}<path d="${petal(66, 17)}" fill="#c5517f"/>`)}`,
];
const ROUNDEL = [
  // Spring, summer, autumn, winter: a shoot, the sun over water, a maple leaf, snow.
  `<path d="M0 26C-2 8 0 0 0 -4" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/>${put(0, 2, `<path d="${petal(30, 13)}" fill="#fff"/>`, 1, 48)}${put(0, 8, `<path d="${petal(26, 11)}" fill="#fff"/>`, 1, -56)}`,
  `<circle cy="-4" r="11" fill="#fff"/>${round(8, () => '<path d="M0 -17V-25" stroke="#fff" stroke-width="4.500" stroke-linecap="round" transform="translate(0 0)"/>').replace(/^/, '<g transform="translate(0 -4)">')}</g>`,
  `<g fill="#fff">${[0, 58, -58, 112, -112].map((turn, k) => put(0, 6, `<path d="${petal(k ? 25 - (k > 2 ? 6 : 0) : 32, 9)}"/>`, 1, turn)).join('')}</g><path d="M0 6V27" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`,
  `<g stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none">${round(6, () => '<path d="M0 0V-26M-6 -23L0 -16L6 -23"/>')}</g>`,
];
const SKY = ['#3d8a4f', '#c8452f', '#c27a1b', '#2f6aa3'];

const plainBamboo = (face) => {
  const n = (face % 9) + 1;
  if (face < 9) return n === 1 ? put(50, 68, wheel) : SPOTS[n].map(([x, y], k) => put(x, y, dot(SIZE[n], DOTS[n][k]))).join('');
  if (face < 18) return sticks[n]();
  if (face < 27) return sign('一二三四五六七八九'[n - 1], 50, 37, 62, INK) + sign('萬', 50, 98, 64, RED);
  if (face < 31) return sign('東南西北'[face - 27], 50, 68, 92, BLUE);
  if (face === 31) return sign('中', 50, 68, 100, RED);
  if (face === 32) return sign('發', 50, 68, 92, GREEN);
  if (face === 33) return `<g fill="none" stroke="${BLUE}"><rect x="13" y="15" width="74" height="106" rx="7" stroke-width="7"/><rect x="26" y="28" width="48" height="80" rx="3" stroke-width="3"/></g>`;
  if (face < 38) return blooms[face - 34]();
  return put(50, 46, `<circle r="39" fill="${SKY[face - 38]}"/><circle r="34" fill="none" stroke="${BONE}" stroke-width="2"/>${ROUNDEL[face - 38]}`) + sign('春夏秋冬'[face - 38], 50, 109, 42, SKY[face - 38]);
};

// ---------- bright: flat, large, one thing on each ----------

const [CORAL, LEAF, SEA, PLUM, MILK] = ['#e4482f', '#16835c', '#2368b8', '#4a2b58', '#fffaf0'];
const number = (n, colour = MILK, size = 78, y = 70) => sign(n, 50, y, size, colour, 'sans');
/** What each suit is, as a shape: a disc, a leaf, a shield with square shoulders. */
const SUITS = [
  `<circle cx="50" cy="68" r="46" fill="${CORAL}"/>`,
  `<path d="M50 5C84 34 96 58 96 80C96 108 76 131 50 131C24 131 4 108 4 80C4 58 16 34 50 5Z" fill="${LEAF}"/>`,
  `<rect x="6" y="20" width="88" height="96" rx="13" fill="${SEA}"/>`,
];
const panel = (colour) => `<rect x="5" y="5" width="90" height="126" rx="12" fill="${colour}"/>`;
const wind = (turn, letter) => {
  const a = (turn * Math.PI) / 180;
  return put(50 - 8 * Math.sin(a), 68 + 8 * Math.cos(a), `<path d="M0 -62L30 -26H-30Z" fill="${CORAL}" transform="rotate(${turn})"/><circle r="38" fill="${PLUM}"/>${sign(letter, 0, 2, 54, MILK, 'sans')}`);
};
const FLAT = [
  round(5, () => `<circle cy="-24" r="19" fill="${MILK}"/>`) + `<circle r="14" fill="${CORAL}"/>`,
  `${[0, 120, -120].map((turn) => `<path d="${petal(52, 27, 0.9)}" fill="${MILK}" transform="rotate(${turn})"/>`).join('')}<circle r="11" fill="${PLUM}"/>`,
  round(12, () => `<path d="${petal(45, 9, 1.2)}" fill="${MILK}"/>`) + '<circle r="15" fill="#f2a71b"/>',
  put(0, 34, `${[70, -70, 36, -36].map((turn) => `<path d="${petal(64, 17)}" fill="${MILK}" transform="rotate(${turn})"/>`).join('')}<path d="${petal(78, 22)}" fill="#ffc9b8"/>`, 0.8),
];
const YEAR = [
  `<path d="M0 44C-2 20 0 8 0 -2" stroke="${MILK}" stroke-width="9" fill="none" stroke-linecap="round"/>${put(0, 6, `<path d="${petal(48, 24)}" fill="${MILK}"/>`, 1, 42)}${put(0, 18, `<path d="${petal(42, 21)}" fill="${MILK}"/>`, 1, -52)}`,
  `<circle r="21" fill="${MILK}"/>${round(8, () => `<path d="M0 -31V-41" stroke="${MILK}" stroke-width="9" stroke-linecap="round"/>`)}`,
  `<path d="M0 -44L10 -24L25 -31L22 -10L40 -6L26 12L31 24L7 23L5 44H-5L-7 23L-31 24L-26 12L-40 -6L-22 -10L-25 -31L-10 -24Z" fill="${MILK}" stroke="${MILK}" stroke-width="4" stroke-linejoin="round"/>`,
  `<g stroke="${MILK}" stroke-width="7.500" stroke-linecap="round" fill="none">${round(6, () => '<path d="M0 0V-41M-11 -35L0 -24L11 -35"/>')}</g>`,
];
const plainBright = (face) => {
  const n = (face % 9) + 1;
  if (face < 27) return SUITS[Math.floor(face / 9)] + number(n, MILK, 78, face >= 9 && face < 18 ? 80 : 70);
  if (face < 31) return wind([90, 180, 270, 0][face - 27], 'ESWN'[face - 27]);
  if (face === 31) return `<path d="M52 4C58 28 88 44 88 82C88 112 70 132 50 132C30 132 12 114 12 86C12 66 24 56 28 38C36 44 40 50 41 58C50 44 54 26 52 4Z" fill="${CORAL}"/><path d="M52 66C56 80 68 86 68 102C68 114 60 122 50 122C40 122 32 114 32 103C32 92 40 88 42 78C46 82 47 84 48 88C51 82 53 76 52 66Z" fill="#ffc24a"/>`;
  if (face === 32) return [[50, 36], [28, 72], [72, 72]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="25" fill="${LEAF}"/>`).join('') + `<path d="M50 62C50 92 52 110 62 130" stroke="${LEAF}" stroke-width="10" fill="none" stroke-linecap="round"/>`;
  if (face === 33) return `<path d="M50 14L90 68L50 122L10 68Z" fill="none" stroke="${PLUM}" stroke-width="12" stroke-linejoin="round"/>`;
  if (face < 38) return panel('#d9527f') + put(53, 76, FLAT[face - 34], 0.8);
  return panel('#a8690a') + put(53, 78, YEAR[face - 38], 0.8);
};

// ---------- the corner ----------

/** What a beginner reads: 1 to 9, the wind's letter, whose flower it is. Nothing on a dragon. */
const cornerOf = (face) => (face < 27 ? String((face % 9) + 1) : face < 31 ? 'ESWN'[face - 27] : face < 34 ? '' : String(((face - 34) % 4) + 1));
const bamboo = (face) => {
  const corner = cornerOf(face);
  if (!corner) return plainBamboo(face);
  // The drawing moves down and to the right to make room.
  return put(11, 15, plainBamboo(face), 0.9) + sign(corner, 7, 9, 25, face < 27 ? INK : face < 31 ? BLUE : INK, 'sans');
};
const bright = (face) => (face < 34 ? plainBright(face) : plainBright(face) + sign(cornerOf(face), 21, 24, 30, MILK, 'sans'));

const STYLE = `@font-face{font-family:cjk;src:url(data:font/woff2;base64,${font('cjk')})}@font-face{font-family:sans;font-weight:100 900;src:url(data:font/woff2;base64,${font('sans')})}*{margin:0}svg{display:block}`;
// Cut with a chisel: the upper left edge is in the shade, the lower right one catches the light.
const CUT = `<filter id="cut" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">
  <feOffset in="SourceAlpha" dx="1.500" dy="1.700" result="moved"/><feComposite in="SourceAlpha" in2="moved" operator="out" result="rim"/><feGaussianBlur in="rim" stdDeviation="0.600" result="soft"/>
  <feComposite in="soft" in2="SourceAlpha" operator="in" result="inside"/><feColorMatrix in="inside" values="0 0 0 0 0.05 0 0 0 0 0.03 0 0 0 0 0.03 0 0 0 0.6 0" result="dark"/>
  <feOffset in="SourceAlpha" dx="0.900" dy="1.100" result="lower"/><feComposite in="lower" in2="SourceAlpha" operator="out"/><feColorMatrix values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0.75 0" result="light"/>
  <feMerge><feMergeNode in="light"/><feMergeNode in="SourceGraphic"/><feMergeNode in="dark"/></feMerge></filter>`;
const SKINS = { bamboo: (face) => `<g filter="url(#cut)">${bamboo(face)}</g>`, bright };

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 132, height: 180 }, deviceScaleFactor: large ? 4 : 1 });
  for (const [skin, draw] of Object.entries(SKINS)) {
    if (only && only !== skin) continue;
    if (!large) mkdirSync(join(HERE, skin), { recursive: true });
    for (const face of range(42)) {
      // The face is the flat of the tile; its round edge stays bare.
      await page.setContent(`<style>${STYLE}</style><svg xmlns="http://www.w3.org/2000/svg" width="132" height="180" viewBox="-9 -12.240 118 160.480"><defs>${CUT}</defs>${draw(face)}</svg>`);
      await page.evaluate(() => document.fonts.ready);
      const png = await page.screenshot({ omitBackground: true });
      if (large) writeFileSync(join(large, `face-${face + 1}.png`), png);
      else writeFileSync(join(HERE, skin, `face-${face + 1}.webp`), execFileSync('convert', ['png:-', '-quality', '84', '-define', 'webp:method=6', 'webp:-'], { input: png }));
    }
  }
} finally {
  await browser.close();
}
