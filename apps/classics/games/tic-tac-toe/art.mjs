// Draws every picture of this game: chalk on a slate, and twigs and pebbles on
// sand. Needs Playwright's Chromium and ImageMagick.
//   node games/tic-tac-toe/art.mjs
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = join(import.meta.dirname, 'art');

// Numbers that look thrown, and are the same every time.
let last = 7;
const some = (from, to) => {
  last = (last * 48271) % 2147483647;
  return from + ((to - from) * last) / 2147483647;
};
const TAU = Math.PI * 2;
/** A closed round line through points that are not quite on the circle. */
function blob(x, y, wide, high, rough, points = 9) {
  const at = Array.from({ length: points }, (_, n) => {
    const r = 1 + some(-rough, rough);
    return [x + Math.cos((n / points) * TAU) * wide * r, y + Math.sin((n / points) * TAU) * high * r];
  });
  const mid = (n) => [0, 1].map((k) => (at[n % points][k] + at[(n + 1) % points][k]) / 2);
  return `M${mid(points - 1)}${at.map((one, n) => `Q${one} ${mid(n)}`).join('')}Z`;
}

const DEFS = `
  <filter id="chalk" x="-10%" y="-10%" width="120%" height="120%">
    <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="3" seed="4" result="wave"/>
    <feDisplacementMap in="SourceGraphic" in2="wave" scale="7" result="edge"/>
    <feTurbulence type="fractalNoise" baseFrequency="0.34 0.22" numOctaves="4" seed="9"/>
    <feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 4.2 0 0 -1.05" result="grain"/>
    <feComposite in="edge" in2="grain" operator="in"/>
  </filter>
  <filter id="soft"><feGaussianBlur stdDeviation="26"/></filter>
  <filter id="shade" x="-20%" y="-20%" width="150%" height="150%"><feDropShadow dx="4" dy="6" stdDeviation="4" flood-color="#3a2a12" flood-opacity="0.5"/></filter>
  <filter id="bark" x="-10%" y="-10%" width="120%" height="120%">
    <feTurbulence type="fractalNoise" baseFrequency="0.03 0.25" numOctaves="3" seed="3" result="lines"/>
    <feColorMatrix in="lines" values="0 0 0 0 0.13  0 0 0 0 0.07  0 0 0 0 0.02  1.500 0 0 0 -0.52"/>
    <feComposite in2="SourceGraphic" operator="in" result="dark"/>
    <feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="dark"/></feMerge>
  </filter>
  <filter id="slate" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.0035 0.005" numOctaves="7" seed="11"/>
    <feColorMatrix values="0 0 0 0 0.75  0 0 0 0 0.85  0 0 0 0 0.8  0 0.34 0 0 -0.12"/>
  </filter>
  <filter id="sand" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="2" seed="5"/>
    <feColorMatrix values="0 0 0 0 0.35  0 0 0 0 0.24  0 0 0 0 0.1  0 0.9 0 0 -0.38"/>
  </filter>
  <linearGradient id="twig" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b98a58"/><stop offset="0.45" stop-color="#8a5c33"/><stop offset="1" stop-color="#4f3118"/></linearGradient>
  ${['#f3eee4 #cfc6b6 #8f8574', '#c8d0d4 #93a0a8 #5b666e', '#e2cfc0 #b79a86 #7a5f4e', '#aeb7b0 #7a857e #485049'].map((three, n) => {
    const [light, body, dark] = three.split(' ');
    return `<radialGradient id="stone${n}" cx="0.36" cy="0.3" r="0.8"><stop offset="0" stop-color="${light}"/><stop offset="0.5" stop-color="${body}"/><stop offset="1" stop-color="${dark}"/></radialGradient>`;
  }).join('')}`;

const chalk = {
  cross: () => `<g filter="url(#chalk)" stroke="#ffb866" stroke-width="25" stroke-linecap="round" fill="none"><path d="M54 57C100 98 150 150 203 200"/><path d="M200 52C152 104 104 150 55 203"/></g>`,
  nought: () => `<g filter="url(#chalk)" stroke="#9ad0ff" stroke-width="24" stroke-linecap="round" fill="none"><path d="M140 51C88 42 48 82 50 132 52 182 90 212 136 206 184 200 212 164 206 116 201 78 170 50 126 54"/></g>`,
};
const twig = (turn, stub) => `<g transform="rotate(${turn} 128 128)" filter="url(#shade)"><g filter="url(#bark)" fill="url(#twig)">
  <path d="M${stub} 122l14-25c3-5 11-2 9 4l-7 26z"/>
  <path d="M22 121C60 112 96 121 130 116s70-7 104 1c7 2 7 18 0 20-34 5-70-2-104 2s-72 5-108-1c-8-2-8-15 0-17z"/></g></g>`;
const garden = {
  cross: () => twig(45, 78) + twig(-44, 160),
  nought: () => {
    const stones = Array.from({ length: 9 }, (_, n) => {
      const turn = (n / 9) * TAU + 0.2;
      const [x, y] = [128 + Math.cos(turn) * 74, 128 + Math.sin(turn) * 74];
      return `<g transform="rotate(${(turn * 360) / TAU + 90} ${x} ${y})"><path d="${blob(x, y, some(25, 28), some(19, 23), 0.05)}" fill="url(#stone${[0, 1, 0, 2, 1, 0, 3, 0, 2][n]})"/></g>`;
    });
    return `<g filter="url(#shade)">${stones.join('')}</g>`;
  },
};
const ground = {
  chalk: (wide, high) => `<rect width="${wide}" height="${high}" fill="#22332c"/><rect width="${wide}" height="${high}" filter="url(#slate)"/>
    <g filter="url(#soft)" stroke="#dfe9e2" stroke-opacity="0.055" stroke-width="70" fill="none"><path d="M${wide * 0.1} ${high * 0.3}Q${wide * 0.5} ${high * 0.1} ${wide * 0.9} ${high * 0.34}T${wide * 0.4} ${high * 0.62}"/><path d="M${wide * 0.2} ${high * 0.9}Q${wide * 0.6} ${high * 0.7} ${wide} ${high * 0.86}"/></g>`,
  pebbles: (wide, high) => `<rect width="${wide}" height="${high}" fill="#d3bf9a"/><rect width="${wide}" height="${high}" filter="url(#sand)"/>`,
};

/** A game half played, its middle at x, y. */
function game(x, y, cell, parts, marks, line) {
  const at = (n) => (n - 1.5) * cell;
  const rules = [1, 2].map((n) => `<path d="M${at(n)} ${at(0) + 8}V${at(3) - 8}M${at(0) + 8} ${at(n)}H${at(3) - 8}"/>`).join('');
  const put = [...marks].map((mark, n) => (mark === '.' ? '' : `<g transform="translate(${at(n % 3)} ${at(Math.floor(n / 3))}) scale(${cell / 256})">${parts[mark === 'x' ? 'cross' : 'nought']()}</g>`)).join('');
  return `<g transform="translate(${x} ${y}) rotate(-5)"><g ${line} fill="none" stroke-linecap="round">${rules}</g>${put}</g>`;
}
const stick = (x, y, turn, colour, dark) => `<g transform="translate(${x} ${y}) rotate(${turn})"><rect x="6" y="16" width="190" height="34" rx="12" fill="#0c1613" opacity="0.55" filter="url(#near)"/><rect width="190" height="36" rx="11" fill="${colour}"/><rect y="21" width="190" height="15" rx="8" fill="${dark}" opacity="0.5"/><ellipse cx="184" cy="18" rx="9" ry="17" fill="${dark}"/></g>`;
const near = '<filter id="near"><feGaussianBlur stdDeviation="7"/></filter>';
const LINE = 'stroke="#dde5da" stroke-width="13" filter="url(#chalk)"';

const PICTURES = {
  'chalk/cross': [256, 256, () => chalk.cross()],
  'chalk/nought': [256, 256, () => chalk.nought()],
  'chalk/table': [1200, 1200, () => ground.chalk(1200, 1200)],
  'pebbles/cross': [256, 256, () => garden.cross()],
  'pebbles/nought': [256, 256, () => garden.nought()],
  'pebbles/table': [1200, 1200, () => ground.pebbles(1200, 1200)],
  cover: [1200, 900, () => `${near}${ground.chalk(1200, 900)}${game(600, 450, 214, chalk, 'xo..xo..x', LINE)}${stick(948, 640, -24, '#9ad0ff', '#5b93c4')}${stick(128, 190, 62, '#ffb866', '#c97f34')}`],
  icon: [256, 256, () => `${ground.chalk(256, 256)}<g transform="translate(2 2) scale(0.6)">${chalk.cross()}</g><g transform="translate(100 100) scale(0.6)">${chalk.nought()}</g>`],
};

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  for (const [name, [width, height, draw]] of Object.entries(PICTURES)) {
    await page.setViewportSize({ width, height });
    await page.setContent(`<style>*{margin:0}svg{display:block}</style><svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs>${DEFS}</defs>${draw()}</svg>`);
    const png = await page.screenshot({ omitBackground: true });
    writeFileSync(join(HERE, `${name}.webp`), execFileSync('convert', ['png:-', '-quality', name.endsWith('table') ? '62' : '86', '-define', 'webp:method=6', 'webp:-'], { input: png }));
  }
} finally {
  await browser.close();
}
