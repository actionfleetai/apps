// The courts of the night pack, drawn by code: flat planes and few lines, each
// face lit from the left as by the moon. The king has the sun behind him, the
// queen the moon, the jack the stars.
//
// A frame is 186 × 290. Half of it is drawn; the other half is the same, turned
// round. The top left corner, 44 × 115, is cut out for the index, so heads
// stand right of the middle, at x = 112.
import { readFileSync } from 'node:fs';

const P = (fill, d, more = '') => `<path fill="var(--${fill})" d="${d}" ${more}/>`;
const L = (width, d, color = 'deep') => `<path fill="none" stroke="var(--${color})" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`;
const O = (fill, x, y, r, more = '') => `<circle fill="var(--${fill})" cx="${x}" cy="${y}" r="${r}" ${more}/>`;
const at = (x, y, inside, more = '') => `<g transform="translate(${x} ${y}) ${more}">${inside}</g>`;
/** A drawing and its mirror image, about x = 0. */
const both = (inside) => `${inside}<g transform="scale(-1 1)">${inside}</g>`;
const times = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join('');
const polar = (r, degrees) => [r * Math.sin((degrees * Math.PI) / 180), -r * Math.cos((degrees * Math.PI) / 180)].map((v) => Math.round(v * 10) / 10);
/** Wedges round 0, 0 from one angle to another; 0 is up. */
const fan = (r, from, to, n, colors) => times(n, (i) => {
  const a = polar(r, from + ((to - from) * i) / n), b = polar(r, from + ((to - from) * (i + 1)) / n);
  return P(colors[i % colors.length], `M0 0L${a}L${b}z`);
});
/** A ring, or part of one. */
const arc = (r, from, to) => `M${polar(r, from)}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${polar(r, to)}`;

// The signs of the suits, from clubs.svg and the rest: about 20 across, round 0, 0.
const SIGN = Object.fromEntries(['clubs', 'diamonds', 'hearts', 'spades'].map((suit) => [suit, readFileSync(new URL(`${suit}.svg`, import.meta.url), 'utf8').replace(/<\/?svg[^>]*>/g, '').trim()]));
const sign = (suit, fill, x, y, size, turn = 0) => `<g color="var(--${fill})" transform="translate(${x} ${y}) rotate(${turn}) scale(${size / 20})">${SIGN[suit]}</g>`;
const star = (fill, x, y, r) => P(fill, `M${x} ${y - r}L${x + r * 0.22} ${y - r * 0.22} ${x + r} ${y} ${x + r * 0.22} ${y + r * 0.22} ${x} ${y + r} ${x - r * 0.22} ${y + r * 0.22} ${x - r} ${y} ${x - r * 0.22} ${y - r * 0.22}z`);

const LOOK = {
  spades: { robe: ['mid', 'steel', 'mid', 'cream'], main: 'mid', other: 'cream', trim: 'gold', hair: 'steel', strand: 'mid' },
  hearts: { robe: ['coral', 'wine', 'coral', 'gold'], main: 'coral', other: 'wine', trim: 'cream', hair: 'gold', strand: 'bronze' },
  diamonds: { robe: ['wine', 'coral', 'wine', 'cream'], main: 'wine', other: 'coral', trim: 'gold', hair: 'bronze', strand: 'gold' },
  clubs: { robe: ['steel', 'mid', 'cream', 'mid'], main: 'steel', other: 'mid', trim: 'gold', hair: 'umber', strand: 'bronze' },
};

/** A face from the front: 38 wide, from -24 to 28 about 0, 0. */
function front({ width = 19, brow = 0, lips } = {}) {
  const w = width;
  return P('skin', `M${-w}-26V4C${-w} 17-8 28 0 28H1V-26z`) + P('tan', `M${w}-26V4C${w} 17 8 28 0 28V-26z`)
    // One line makes the left brow and the nose.
    + L(1.7, `M-15 ${-7 - brow}C-11-12-6-12-3-8L-4 9H2`) + L(1.7, `M15 ${-7 - brow}C11-12 7-12 4-9`)
    + both(P('white', 'M-14.5-2C-11-6-6-6-4-1.5C-7 1-11 1-14.5-2z') + O('deep', -9, -2.4, 2.3) + L(1.5, 'M-15.5-1.5C-11.5-6.5-6-6.5-3.6-2'))
    + (lips ? P(lips, 'M-6 16.5C-4 14-1.5 14 0 15.3C1.5 14 4 14 6 16.5C3 20.5-3 20.5-6 16.5z') + L(0.9, 'M-6 16.5C-2 17.3 2 17.3 6 16.5') : L(1.5, 'M-5 17C-2 18 2 18 5 17'));
}
/** A face from the side, looking left. */
const side = P('skin', 'M8-26H-13C-15-18-13-13-14.5-9L-21 4L-15.5 6.5L-17 10.5L-14.5 12.5L-16.5 15.5L-14 18C-15 24-11 27-5 26.5L10 22z')
  + P('tan', 'M10-26H0C-3-12-2 10-7 26.5L10 22z')
  + L(1.7, 'M-14-10C-10-13-6-13-3-10') + P('white', 'M-13.5-2.5L-4-5.5L-5.5 0z') + O('deep', -10, -2.6, 2.1) + L(1.6, 'M-14-2.5L-3-6') + L(1.4, 'M-14.5 12.5L-8 13M-15-9L-21 4L-15.5 6.5');

/** A hand holding something upright at 0, 0. */
const hand = (cuff) => P(cuff, 'M-12 8L-9 22H11L13 6z') + P('skin', 'M-9-7C-9-9 8-10 9-7V9H-9z') + P('tan', 'M4-9C8-9.5 9-8 9-7V9H4z') + L(1.2, 'M-9-2.5H3M-9 2H3M-9 6H3') + L(1.4, 'M-12 8L13 6');
const rod = (fill, top, width = 5) => P(fill, `M${-width / 2} ${top}h${width}V60h${-width}z`);

const CROWN = {
  spades: P('gold', 'M-21-22L-27-46L-15.5-34L-10-52L0-36L10-52L15.5-34L27-46L21-22z') + both(O('cream', -27, -47, 2.6) + O('cream', -10, -53, 2.6)) + sign('spades', 'deep', 0, -33, 11),
  hearts: P('wine', 'M-20-24C-20-46-8-46 0-46C8-46 20-46 20-24z') + both(P('gold', 'M-21-22C-30-46-8-52 0-46V-40C-8-43-19-40-15-22z')) + P('gold', 'M-4-46H4V-22H-4z') + sign('hearts', 'coral', 0, -51, 13),
  diamonds: P('gold', 'M-21-22V-34H-14V-42H-7V-50H7V-42H14V-34H21V-22z') + sign('diamonds', 'coral', 0, -37, 16) + both(sign('diamonds', 'deep', -15, -30, 6)),
  clubs: P('gold', 'M-21-22L-24-38H24L21-22z') + both(O('gold', -21, -42, 6.5)) + O('gold', 0, -46, 8) + both(O('gold', -10.5, -40, 5.5)) + sign('clubs', 'deep', 0, -44, 11),
};
const band = (fill, gem) => P(fill, 'M-22-27H22L21-19H-21z') + times(5, (i) => sign('diamonds', gem, -16 + i * 8, -23, 5));

const BEARD = {
  // Long and pointed, in flutes.
  spades: (h, s) => P(h, 'M-20 2C-21 28-9 48 0 60C9 48 21 28 20 2C14 11 8 12 0 12C-8 12-14 11-20 2z') + both(L(1.4, 'M-14 14C-13 28-7 40-2 50M-8 16C-7 28-4 36-1.5 42', s)),
  // Short and round, in curls.
  hearts: (h, s) => both(O(h, -18, 10, 6.5) + O(h, -15, 20, 7) + O(h, -8, 28, 7.5)) + O(h, 0, 32, 7.5) + P(h, 'M-19 6C-14 11-8 12 0 12C8 12 14 11 19 6V20H-19z') + both(L(1.3, 'M-21 10a3 3 0 1 1 3 3M-18 21a3.5 3.5 0 1 1 4 3M-10 30a3.5 3.5 0 1 1 5 1', s)),
  // Cut square, in steps.
  clubs: (h, s) => P(h, 'M-20 0V30L-12 44L-4 32H4L12 44L20 30V0C14 11 8 12 0 12C-8 12-14 11-20 0z') + both(L(1.4, 'M-15 12V30L-12 38M-9.5 14V32M-4 15V28', s)),
};
const moustache = (h) => both(P(h, 'M0 11.5C-5 8.5-13 10-18 17C-11 19-3 19 0 15z')) + L(1.3, 'M-4.5 19H4.5');

/** Shoulders, wide as a hill, in wedges that spread from the neck. */
const robe = (id, colors, d) => `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})"><g transform="translate(112 66)">${fan(150, 95, 265, 17, colors)}</g></g>`;

function king(suit) {
  const { robe: colors, trim, hair, strand, main } = LOOK[suit];
  const sun = at(112, 62, times(24, (i) => { const a = polar(49, i * 15 - 3), b = polar(i % 2 ? 56 : 66, i * 15), c = polar(49, i * 15 + 3); return P('gold', `M${a}L${b}L${c}z`); }) + O('mid', 0, 0, 47) + `<circle r="46" fill="none" stroke="var(--gold)" stroke-width="2"/>` + `<circle r="41" fill="none" stroke="var(--steel)" stroke-width="1" stroke-dasharray="1 4"/>`);
  const chest = P('deep', 'M99 104H125L121 190H103z') + P(trim, 'M99 104H102L106 190H103zM125 104H122L118 190H121z') + [126, 146].map((y) => sign(suit, main === 'mid' ? 'cream' : main, 112, y, 13)).join('');
  const collar = at(112, 72, `<path d="${arc(41, 118, 242)}" fill="none" stroke="var(--deep)" stroke-width="15"/><path d="${arc(41, 118, 242)}" fill="none" stroke="var(--${trim})" stroke-width="12"/>` + times(9, (i) => { const [x, y] = polar(41, 124 + i * 14); return sign('diamonds', 'deep', x, y, 6, 124 + i * 14); }));
  const body = robe('robe', colors, 'M94 88C70 100 34 106 14 130C4 142 0 150-4 176V240H200V112C178 102 150 98 130 88z');
  const locks = both(P(hair, 'M-19-22C-27-14-27 2-25 12C-31 14-31 25-23 25C-15 25-15 14-18 8z') + L(1.3, 'M-22-10C-23 0-23 10-21 18', strand));
  const profile = suit === 'diamonds';
  const head = profile
    ? P(hair, 'M-4-24H16C25-10 24 10 30 22C24 32 12 28 8 20z') + L(1.3, 'M14-18C19-4 17 10 22 22M9-16C13-4 12 10 15 20', strand) + side
      + P(hair, 'M8-4C6 8-2 12-9 10.5C-14 8-19 10-21 16C-17 17-14 16-14 18C-16 26-13 38-22 46C-4 48 10 38 13 16z') + L(1.3, 'M-9 22C-9 30-10 36-14 41M-3 20C-2 30-4 36-8 41M4 14C5 26 2 34-1 38', strand) + L(1.2, 'M-14 17L-8 17')
    : locks + front({ brow: suit === 'spades' ? 1 : 0 }) + BEARD[suit](hair, strand) + moustache(hair);
  const hold = {
    spades: P('steel', 'M-4.5 40V-88L0-98L4.5-88V40z') + P('cream', 'M-4.5 40V-88L0-98V40z') + P('gold', 'M-15-16H15V-10H-15z') + O('gold', -15, -13, 4) + O('gold', 15, -13, 4),
    hearts: rod('gold', -70) + O('wine', 0, -78, 13) + `<circle cy="-78" r="13" fill="none" stroke="var(--gold)" stroke-width="2.5"/>` + sign('hearts', 'coral', 0, -77, 15) + P('gold', 'M-7-62H7L4-54H-4z'),
    diamonds: rod('bronze', -92) + P('cream', 'M-2-86C-14-92-22-84-24-72C-24-62-14-54-2-60z') + P('steel', 'M-2-79C-12-82-17-79-24-72C-17-67-12-64-2-67z') + P('gold', 'M-5-90H6V-56H-5zM6-80L15-73L6-66z'),
    clubs: rod('gold', -62) + sign('clubs', 'cream', 0, -74, 30) + P('gold', 'M-8-59H8L5-51H-5z'),
  }[suit];
  return sun + body + P('tan', 'M100 84H124V116H100z') + chest + collar + at(112, 64, head + CROWN[suit] + band(suit === 'hearts' ? 'cream' : 'coral', 'deep'), profile ? '' : '') + at(164, 128, hold + hand(trim));
}

const HAIR = {
  spades: (h, s) => P(h, 'M0-30C-26-30-27-8-27 8C-27 34-34 44-40 52H40C34 44 27 34 27 8C27-8 26-30 0-30z') + both(L(1.3, 'M-22-8C-23 16-25 34-32 50M-24-14C-25 20-28 36-37 50M-19 26C-20 36-23 44-26 50', s)),
  hearts: (h, s) => both(O(h, -20, -14, 11) + O(h, -26, 0, 10) + O(h, -24, 14, 11) + O(h, -29, 28, 10) + O(h, -23, 40, 9)) + P(h, 'M-20-28H20V20H-20z') + both(L(1.3, 'M-28-14a8 8 0 0 1 11-6M-33 0a8 8 0 0 1 8-7M-32 15a8 8 0 0 1 9-8M-36 28a7 7 0 0 1 9-6', s)),
  diamonds: (h, s) => P(h, 'M-27 22V-8C-27-24-16-31 0-31C16-31 27-24 27-8V22H17V-4H-17V22z') + both(L(1.3, 'M-24 20V-8C-24-20-16-27-6-28M-20.5 20V-6', s)),
  clubs: (h, s) => both(O(h, -25, 2, 11) + `<path d="M-32 2a7 7 0 1 1 7 7a4 4 0 1 1 2-6" fill="none" stroke="var(--${s})" stroke-width="1.5"/>`) + P(h, 'M-20 4C-24-18-16-31 0-31C16-31 24-18 20 4z') + both(L(1.3, 'M-20-4C-19-18-12-26-2-28M-21-10C-18-20-14-24-8-27', s)),
};
const PARTING = {
  spades: 'M0-27C-10-26-18-18-19 4C-22-6-22-28 0-30C22-28 22-6 19 4C18-18 10-26 0-27z',
  hearts: 'M-3-28C-6-18-14-13-20-4C-24-20-14-31 0-31C14-31 24-20 20-4C10-10 0-16-3-28z',
  diamonds: 'M-19-2V-22C-14-32 14-32 19-22V-2L17-12H-17z',
  clubs: 'M0-24C-8-22-16-14-18-2C-24-18-14-31 0-31C14-31 24-18 18-2C16-14 8-22 0-24z',
};
const FLOWER = {
  spades: both(P('cream', 'M0 6C-8 2-14-8-13-18C-7-15-2-8 0 6z')) + P('white', 'M0 6C-6-4-6-16 0-24C6-16 6-4 0 6z') + L(1.2, 'M0 2V-14', 'gold'),
  hearts: O('wine', 0, -8, 13) + P('coral', 'M-12-8a12 12 0 0 1 24-2C6-2-4-1-12-8z') + P('coral', 'M-9-1C-3 5 6 4 11-3C6 0-3 2-9-1z') + L(1.5, 'M-4-9a4 4 0 1 1 6 3a8 8 0 0 1-9-6', 'wine'),
  diamonds: times(8, (i) => P(i % 2 ? 'coral' : 'cream', 'M0 0L-4-9L0-16L4-9z', `transform="translate(0 -8) rotate(${i * 45})"`)) + O('gold', 0, -8, 4),
  clubs: sign('clubs', 'steel', 0, -9, 34) + sign('clubs', 'cream', 0, -9.5, 23),
};

function queen(suit) {
  const { robe: colors, main, other, trim, hair, strand } = LOOK[suit];
  // The moon, open to the right.
  const moon = P('gold', 'M130 10A52 52 0 1 0 164 78A44 44 0 1 1 130 10z') + L(1, 'M106 14A46 46 0 0 0 100 104', 'bronze');
  const body = robe('gown', colors, 'M100 96C84 104 66 106 56 122C44 142 34 168 30 240H200V150C172 128 160 108 124 96z');
  const puff = (x, y, turn) => at(x, y, `<clipPath id="puff${x}"><ellipse rx="24" ry="19"/></clipPath><g clip-path="url(#puff${x})">${P(main, 'M-30-30H30V30H-30z')}${times(5, (i) => P(i % 2 ? trim : other, `M${-22 + i * 10}-30h4.5v60h-4.5z`))}</g><ellipse rx="24" ry="19" fill="none" stroke="var(--deep)" stroke-width="2"/>`, `rotate(${turn})`);
  const neck = P('skin', 'M102 84H113V112L92 101z') + P('tan', 'M122 84H112V112L132 101z') + P('skin', 'M88 101C96 98 128 98 136 101L112 136z') + P('tan', 'M112 97C124 97 132 99 136 101L112 136z');
  const lace = L(5, 'M85 101L112 139L139 101', trim) + L(1.2, 'M85 101L112 139L139 101') + times(4, (i) => O(trim, 97.5 + i * 9.7, 103.5 + (i === 1 || i === 2 ? 3 : 0), 2)) + sign(suit, suit === 'spades' || suit === 'clubs' ? 'deep' : 'wine', 112, 117, 12);
  const head = front({ width: 17, brow: -1, lips: 'coral' }) + P(hair, PARTING[suit]);
  const tiara = P('gold', 'M-19-24C-10-30 10-30 19-24L21-33L11-31L8-41L3-34L0-46L-3-34L-8-41L-11-31L-21-33z') + O('cream', 0, -46, 2.4) + both(O('cream', -8, -41, 1.8)) + sign(suit, main === 'mid' || main === 'steel' ? 'deep' : 'wine', 0, -30.5, 7);
  const drops = both(O('gold', -19, 13, 2.2) + sign('diamonds', 'gold', -19, 20, 8));
  const stem = L(2.6, 'M0 0C-2-20 2-34 0-50', 'leaf') + P('leaf', 'M0-22C6-32 14-34 18-32C14-24 8-20 0-22zM-1-34C-6-42-12-43-16-41C-12-34-7-32-1-34z');
  return moon + at(112, 66, HAIR[suit](hair, strand)) + body + puff(60, 122, -30) + puff(168, 150, 24) + neck + lace + at(112, 66, head + tiara + drops) + at(157, 124, stem + at(0, -52, FLOWER[suit], 'scale(1.05)') + hand(trim));
}

const PLUME = {
  spades: ['cream', 'steel'], hearts: ['cream', 'gold'], diamonds: ['coral', 'wine'], clubs: ['leaf', 'gold'],
};
function jack(suit) {
  const { main, other, trim, hair, strand } = LOOK[suit];
  const stars = [[60, 22, 7], [78, 46, 4], [54, 74, 4], [66, 100, 3], [86, 14, 3], [176, 104, 3]].map(([x, y, r]) => star(r > 5 ? 'gold' : 'steel', x, y, r)).join('');
  const d = 'M94 96C72 102 50 106 38 124C28 140 20 160 16 240H200V140C184 114 156 104 130 96z';
  const body = `<clipPath id="coat"><path d="${d}"/></clipPath><g clip-path="url(#coat)">${P(main, 'M0 80H112V240H0z')}${P(other, 'M112 80H200V240H112z')}`
    + times(5, (i) => P(trim, `M${30 + i * 15} 240L${64 + i * 8} 90h3.5L${36 + i * 15} 240z`)) + times(5, (i) => P(main, `M${190 - i * 15} 240L${160 - i * 8} 90h-3.5L${184 - i * 15} 240z`)) + '</g>'
    + P('deep', 'M106 100H118V200H106z') + times(4, (i) => O('gold', 112, 124 + i * 11, 3));
  const ruff = at(112, 90, fan(30, 100, 260, 10, ['white', 'cream']) + times(10, (i) => { const [x, y] = polar(30, 108 + i * 16); return O(i % 2 ? 'cream' : 'white', x, y, 4.4); }) + L(1, times(9, (i) => `M${polar(12, 116 + i * 16)}L${polar(29, 116 + i * 16)}`), 'steel'));
  const [feather, quill] = PLUME[suit];
  // It ends above what the hand holds, with sky between them.
  const plume = P(feather, 'M10-34C20-58 44-62 60-52C70-46 72-34 64-27C60-38 40-42 14-28z') + L(1.5, 'M12-31C30-48 54-50 65-34M26-42L28-52M36-46L40-57M46-47L53-56M56-43L66-48', quill);
  const cap = {
    spades: P(main, 'M-20-20C-26-40-4-48 14-44C32-40 32-24 24-18z') + P('gold', 'M-21-24L25-22V-15L-20-17z'),
    hearts: P(main, 'M-22-22L-12-46C2-40 14-42 26-50L26-18z') + P('cream', 'M-24-25C-8-22 12-20 28-24V-15C10-12-8-14-23-17z') + sign('hearts', 'wine', 4, -32, 11),
    diamonds: P(main, 'M-25-20C-28-38-14-50 0-50C14-50 28-38 25-20z') + both(P(other, 'M-24-26C-12-24-6-34-3-49C-14-48-25-40-24-26z')) + P('gold', 'M-26-24C-10-30 10-30 26-24L24-15C10-21-10-21-24-15z') + sign('diamonds', 'cream', 0, -28, 12),
    clubs: P(main, 'M-24-19C-26-36-12-48 4-50C20-52 24-62 36-58C32-40 30-30 24-19z') + P('gold', 'M-26-20C-10-27 10-27 26-20L25-13C10-19-10-19-25-13z') + sign('clubs', 'cream', -9, -31, 11),
  }[suit];
  const sideways = suit === 'spades' || suit === 'hearts';
  const curls = P(hair, 'M-2-20H18C26-10 24 6 28 14C32 24 22 31 15 26C10 30 4 26 5 20C0 6 4-6-2-20z') + L(1.3, 'M16-14C20-2 18 10 22 20M10-14C14-2 11 10 14 22M20 21a4 4 0 1 0 5-4', strand);
  const locks = both(P(hair, 'M-15-22C-27-18-26 0-27 10C-32 14-30 27-22 26C-14 26-15 16-17 8z') + L(1.3, 'M-21-12C-23 0-23 8-22 14M-26 18a4 4 0 1 0 5-3', strand));
  const head = sideways ? side + curls : locks + front({ width: 18, lips: 'coral', brow: 1 }) + P(hair, 'M-19-6C-16-14-8-18 0-19C8-18 16-14 19-6V-24H-19z');
  const neck = P('tan', 'M102 80H122V100H102z');
  const hold = {
    spades: rod('bronze', -60) + P('steel', 'M0-86L6-68L2.5-58H-2.5L-6-68z') + P('cream', 'M0-86V-58H-2.5L-6-68z') + P('steel', 'M2-54L8-52C12-56 14-58 18-59C21-49 21-41 18-31C14-32 12-34 8-38L2-36z') + P('cream', 'M18-59C21-49 21-41 18-31L15.5-32C18-41 18-49 15.5-58z') + P('steel', 'M-2-51L-13-45L-2-39z') + P('gold', 'M-4.5-58H4.5V-54H-4.5zM-4.5-36H4.5V-32H-4.5z'),
    hearts: P('gold', 'M-4 60V-32C-4-48 4-52 6-62L13-60C13-48 4-44 4-30V60z') + P('bronze', 'M2-60L16-56L19-66L4-71z'),
    diamonds: rod('gold', -40, 4) + P('gold', 'M-11-40H11V-44H-11zM-9-66H9L0-76z') + P('cream', 'M-8-44H8V-66H-8z') + sign('diamonds', 'coral', 0, -55, 14),
    clubs: rod('bronze', -44, 4) + sign('clubs', 'leaf', 0, -56, 26),
  }[suit];
  return stars + (suit === 'clubs' ? '' : at(112, 66, plume)) + neck + body + ruff + at(112, 66, head + cap) + (suit === 'clubs' ? at(112, 66, P('leaf', 'M16-26C26-50 46-54 58-46C52-30 36-20 16-26z') + L(1.4, 'M16-26C30-36 44-42 56-45', 'gold')) : '') + at(162, 128, hold + hand(trim));
}

/** The jester carries a moon, and has stars for bells. */
function joker() {
  const night = [[62, 26, 7], [84, 8, 4], [56, 58, 4], [70, 92, 5], [176, 34, 4], [140, 8, 3], [178, 78, 4]].map(([x, y, r]) => star(r > 5 ? 'gold' : 'steel', x, y, r)).join('');
  const d = 'M94 96C72 102 50 106 38 124C28 140 20 160 16 240H200V140C184 114 156 104 130 96z';
  const body = `<pattern id="checks" width="20" height="30" patternUnits="userSpaceOnUse" patternTransform="translate(102 100)">${P('coral', 'M0 0H20V30H0z')}${P('wine', 'M10 0L20 15L10 30L0 15z')}${O('gold', 10, 15, 2)}</pattern><path fill="url(#checks)" d="${d}"/>`;
  const ruff = at(112, 90, fan(40, 98, 262, 9, ['coral', 'cream', 'gold']) + times(8, (i) => star('gold', ...polar(44, 107 + i * 21), 6)));
  const horn = (fill, dark) => P(fill, 'M0-27C-6-60-48-62-52-22C-52-16-51-12-50-8C-44-22-32-26-24-14L-19-20z') + L(1.4, 'M-4-34C-14-50-36-50-44-28M-8-28C-16-38-28-38-34-26', dark);
  const cap = horn('coral', 'wine') + `<g transform="scale(-1 1)">${horn('steel', 'mid')}</g>` + P('gold', 'M0-52L7-38L0-24L-7-38z') + P('cream', 'M-22-15C-12-29 12-29 22-15L20-8C10-20-10-20-20-8z') + both(star('gold', -50, -3, 8));
  const grin = P('coral', 'M-9 14C-3 17 3 17 9 14C7 23-7 23-9 14z') + L(1.4, 'M-12 12C-10 14-9 14-9 14C-3 17 3 17 9 14L12 12');
  const head = front({ width: 18, brow: 2 }) + P('skin', 'M-8 13H0V22H-8z') + P('tan', 'M0 13H8V22H0z') + grin + both(P('coral', 'M-9.5 2.5L-7 7L-9.5 11.5L-12 7z'));
  const hold = rod('bronze', -44, 4) + P('gold', 'M6-78A17 17 0 1 0 15-52A15 15 0 0 1 6-78z') + star('cream', 9, -64, 6);
  return night + P('tan', 'M102 84H122V104H102z') + body + ruff + at(112, 66, head + cap) + at(162, 130, hold + hand('cream'));
}

const DRAW = { king, queen, jack };
export function court(suit, rank) {
  if (suit === 'joker') return frame(joker(), 'gold', (i) => star(i % 2 ? 'cream' : 'gold', 0, 0, 6));
  const { trim } = LOOK[suit];
  return frame(DRAW[rank](suit), trim, (i) => sign(suit, i % 2 ? 'cream' : trim, 0, 0, 9));
}

/** Both halves, and the sash that hides where they meet. */
function frame(figure, trim, badge) {
  const sash = P('deep', 'M0 106L186 162V184L0 128z') + P(trim, 'M0 108L186 164V168L0 112zM0 122L186 178V182L0 126z')
    + times(9, (i) => (i === 4 ? '' : at(13 + i * 20, 121 + i * 6.02, badge(i), `rotate(${i < 4 ? 17 : 197})`)));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 186 290"><defs><clipPath id="half"><path d="M-10-10H200V177L-10 114z"/></clipPath>
    <g id="court"><g clip-path="url(#half)">${figure}</g></g></defs><use href="#court"/><use href="#court" transform="rotate(180 93 145)"/>${sash}</svg>`;
}
