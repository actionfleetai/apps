// Draws what is printed and stamped on the cards: the 36 pictures, the ink of
// the dauber, the free middle and the paper. The balls, the tables and the
// cover are made by art.py, which needs these files. Needs Playwright's
// Chromium and ImageMagick.
//   node games/bingo/art.mjs             the parts of every skin
//   node games/bingo/art.mjs --faces=DIR whole cards as pictures, for the cover
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { DRAWINGS, drawing } from './pictures.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = join(import.meta.dirname, 'art');

const SKINS = {
  // Posters in seven inks, printed a little roughly.
  parlour: {
    paper: '#f6ebd3', grain: 0.5, line: 7.5, dab: '#e8437e', letter: '#b3224f', print: '#2b2a3a',
    inks: { ink: '#2b2a3a', red: '#cc4537', yellow: '#eab043', blue: '#4585a3', green: '#64965a', orange: '#dc7d38', brown: '#a56c3b', white: '#fffaf0' },
  },
  // Two inks and their tints, as on an old tide table.
  seaside: {
    paper: '#fbfcf8', grain: 0.22, line: 6.5, dab: '#ff8a5c', letter: '#c2481f', print: '#17405e',
    inks: { ink: '#17405e', red: '#f08a6c', yellow: '#fbd3bd', blue: '#6fa9bf', green: '#a5ccd0', orange: '#f6b196', brown: '#8dbccb', white: '#ffffff' },
  },
};

// Numbers that look thrown, and are the same every time.
const thrower = (seed) => (from, to) => {
  seed = (seed * 48271) % 2147483647;
  return from + ((to - from) * seed) / 2147483647;
};
const TAU = Math.PI * 2;
/** A closed round line through points as far from the middle as `far` says. */
function closed(points, far) {
  const at = Array.from({ length: points }, (_, n) => [128 + Math.cos((n / points) * TAU) * far(n), 128 + Math.sin((n / points) * TAU) * far(n)]);
  const mid = (n) => [0, 1].map((k) => (at[n % points][k] + at[(n + 1) % points][k]) / 2);
  return `M${mid(points - 1)}${at.map((one, n) => `Q${one} ${mid(n)}`).join('')}Z`;
}
/** The dauber of the parlour is a round sponge; that of the seaside a stamp cut as a starfish. */
const SHAPES = {
  parlour: (some) => closed(14, () => some(88, 100)),
  seaside: (some) => {
    const turn = some(0, 1);
    return closed(40, (n) => 76 + 34 * Math.cos(((n / 40) * TAU + turn) * 5) + some(-2, 2));
  },
};
/** Wet ink: thin in the middle, thick where it ran to the edge, with drops beside it. */
function dab(skin, seed) {
  const some = thrower(seed * 7919 + 13);
  const shape = SHAPES[skin](some);
  const { dab: ink } = SKINS[skin];
  const drops = Array.from({ length: 5 }, () => {
    const [turn, far] = [some(0, TAU), some(108, 118)];
    return `<circle cx="${128 + Math.cos(turn) * far}" cy="${128 + Math.sin(turn) * far}" r="${some(1.5, 4.5)}"/>`;
  });
  return `<defs>
    <filter id="wet" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.018" numOctaves="4" seed="${seed}"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 1.900 0 0 0.02"/><feComposite in="SourceGraphic" operator="in"/></filter>
    <filter id="edge" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="3" seed="${seed + 3}"/><feDisplacementMap in="SourceGraphic" scale="9"/></filter>
    <filter id="soft"><feGaussianBlur stdDeviation="5"/></filter><clipPath id="in"><path d="${shape}"/></clipPath></defs>
    <g filter="url(#edge)" fill="${ink}"><path d="${shape}" opacity="0.5"/><g filter="url(#wet)"><path d="${shape}" opacity="0.62"/></g>
    <g clip-path="url(#in)"><path d="${shape}" fill="none" stroke="${ink}" stroke-width="15" opacity="0.6" filter="url(#soft)"/><path d="${shape}" fill="none" stroke="${ink}" stroke-width="5" opacity="0.5"/></g><g opacity="0.7">${drops.join('')}</g></g>`;
}

/** Ink on paper: the edge is not quite straight, and the grain shows through. */
const press = (grain, scale = 2.6) => `<filter id="press" x="-5%" y="-5%" width="110%" height="110%">
  <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="3" seed="4"/><feDisplacementMap in="SourceGraphic" scale="${scale}" result="rough"/>
  <feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="3" seed="8"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 ${-grain * 5} 0 ${1 + grain * 2.55}" result="holes"/>
  <feComposite in="rough" in2="holes" operator="in"/></filter>`;
const paper = ({ paper: colour, grain }, w, h) => `<defs><filter id="pulp" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.16 0.2" numOctaves="4" seed="3" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0.42  0 0 0 0 0.3  0 0 0 0 0.14  0 ${grain * 0.7} 0 0 ${-grain * 0.3}"/></filter></defs>
  <rect width="${w}" height="${h}" fill="${colour}"/><rect width="${w}" height="${h}" filter="url(#pulp)"/>`;
const free = ({ dab: ink, grain }) => {
  const star = Array.from({ length: 16 }, (_, n) => {
    const [turn, far] = [(n / 16) * TAU - TAU / 4, n % 2 ? 62 : 116];
    return `${128 + Math.cos(turn) * far} ${128 + Math.sin(turn) * far}`;
  });
  return `<defs>${press(grain)}</defs><g filter="url(#press)"><path d="M${star.join('L')}Z" fill="${ink}" stroke="${ink}" stroke-width="10" stroke-linejoin="round"/></g>`;
};

// Whole cards for the cover, made as the page makes them.
const NUMBERS = [[7, 19, 41, 52, 66], [12, 30, 33, 47, 71], [3, 22, 0, 58, 63], [15, 26, 38, 49, 75], [9, 17, 44, 60, 68]];
function face(skin, marked, cells = NUMBERS) {
  const s = SKINS[skin];
  const at = (n) => 60 + n * 176;
  const mark = (x, y, seed) => `<svg x="${at(x) + 4}" y="${at(y) + 180}" width="168" height="168" viewBox="0 0 256 256" style="mix-blend-mode:multiply">${dab(skin, seed).replaceAll('id="', `id="k${seed}`).replaceAll('url(#', `url(#k${seed}`)}</svg>`;
  const text = 'text-anchor="middle" font-family="Printed" font-weight="700"';
  const words = [...'BINGO'].map((one, x) => `<text x="${at(x) + 88}" y="182" ${text} font-size="150" fill="${s.letter}">${one}</text>`).join('');
  const nums = cells.flatMap((line, y) => line.map((n, x) => (n ? `<text x="${at(x) + 88}" y="${at(y) + 297}" ${text} font-size="92" fill="${s.print}">${n}</text>` : `<svg x="${at(x) + 18}" y="${at(y) + 194}" width="140" height="140" viewBox="0 0 256 256">${free(s).replaceAll('press', 'press0')}</svg>`))).join('');
  const lines = Array.from({ length: 6 }, (_, n) => `M${at(n)} 240V1120M60 ${at(n) + 180}H940`).join('');
  return `${paper(s, 1000, 1180)}${words}<path d="${lines}" stroke="${s.print}" stroke-width="5" fill="none" opacity="0.7"/>${nums}${marked.map(([x, y], n) => mark(x, y, n + 1)).join('')}`;
}
function pictureFace(skin, names, marked) {
  const s = SKINS[skin];
  const cells = names.map((name, n) => `<g transform="translate(${50 + (n % 4) * 225} ${50 + Math.floor(n / 4) * 270})"><rect width="225" height="270" fill="none" stroke="${s.print}" stroke-width="5" opacity="0.7"/><g transform="translate(22 14) scale(0.9)">${drawing(name, s.inks, s.line)}</g><text x="112" y="244" text-anchor="middle" font-family="Printed" font-weight="600" font-size="38" fill="${s.print}">${name}</text></g>`).join('');
  const marks = marked.map((n) => `<svg x="${50 + (n % 4) * 225 + 12}" y="${50 + Math.floor(n / 4) * 270 + 10}" width="200" height="200" viewBox="0 0 256 256" style="mix-blend-mode:multiply">${dab(skin, n + 20).replaceAll('id="', `id="k${n}`).replaceAll('url(#', `url(#k${n}`)}</svg>`).join('');
  return `${paper(s, 1000, 1180)}${cells}${marks}`;
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const font = execFileSync('base64', ['-w0', join(import.meta.dirname, '../../blender/fonts/sans.woff2')]).toString();
  await page.setContent(`<style>@font-face{font-family:Printed;src:url(data:font/woff2;base64,${font});font-weight:100 900}*{margin:0}svg{display:block}</style><div id="on"></div>`);
  const shoot = async (w, h, inside, box = `0 0 ${w} ${h}`) => {
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(async (svg) => {
      document.querySelector('#on').innerHTML = svg;
      await document.fonts.load('700 20px Printed');
    }, `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${box}">${inside}</svg>`);
    return page.screenshot({ omitBackground: true });
  };
  const webp = (file, png, quality) => writeFileSync(file, execFileSync('convert', ['png:-', '-quality', String(quality), '-define', 'webp:method=6', '-define', 'webp:alpha-quality=70', 'webp:-'], { input: png }));
  const faces = process.argv.find((one) => one.startsWith('--faces='))?.slice(8);
  if (faces) {
    mkdirSync(faces, { recursive: true });
    writeFileSync(join(faces, 'numbers.png'), await shoot(1000, 1180, face('parlour', [[0, 0], [1, 1], [3, 3], [2, 1], [4, 0], [0, 3]])));
    writeFileSync(join(faces, 'more.png'), await shoot(1000, 1180, face('parlour', [[1, 0], [3, 2], [4, 4]], [[4, 28, 35, 51, 73], [11, 16, 40, 46, 61], [2, 25, 0, 57, 70], [14, 21, 32, 59, 64], [8, 29, 43, 54, 74]])));
    writeFileSync(join(faces, 'pictures.png'), await shoot(1000, 1180, pictureFace('parlour', ['Teapot', 'Whale', 'Kite', 'Lemon', 'Fox', 'Clock', 'Snail', 'Train', 'Cherry', 'Owl', 'Key', 'Rocket', 'Mitten', 'Bee', 'House', 'Shell'], [1, 5, 11, 12])));
  } else {
    for (const [skin, s] of Object.entries(SKINS)) {
      mkdirSync(join(HERE, skin), { recursive: true });
      const put = async (name, size, inside, quality = 74, box = undefined) => webp(join(HERE, skin, `${name}.webp`), await shoot(size, size, inside, box), quality);
      for (const name of Object.keys(DRAWINGS)) await put(`picture-${name.toLowerCase()}`, 176, `<defs>${press(s.grain)}</defs><g filter="url(#press)">${drawing(name, s.inks, s.line)}</g>`, 70, '0 0 200 200');
      for (const n of [1, 2, 3]) await put(`dab-${n}`, 144, dab(skin, n), 70, '0 0 256 256');
      await put('free', 128, free(s), 74, '0 0 256 256');
      await put('paper', 512, paper(s, 512, 512), 60);
    }
  }
} finally {
  await browser.close();
}
