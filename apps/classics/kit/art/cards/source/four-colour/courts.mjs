// The courts of the four-colour pack, drawn by code: big plain shapes, no
// outlines, twelve different people. All of one suit wear its colour.
//
// A frame is 196 × 296. Half of it is drawn; the other half is the same, turned
// round. The top left corner is cut out for the index, so heads stand right of
// the middle, at x = 126.
import { readFileSync } from 'node:fs';

const P = (fill, d, more = '') => `<path fill="var(--${fill})" d="${d}" ${more}/>`;
const L = (width, d, color = 'ink') => `<path fill="none" stroke="var(--${color})" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`;
const O = (fill, x, y, r, ry = r) => `<ellipse fill="var(--${fill})" cx="${x}" cy="${y}" rx="${r}" ry="${ry}"/>`;
const at = (x, y, inside, more = '') => `<g transform="translate(${x} ${y}) ${more}">${inside}</g>`;
/** A drawing and its mirror image, about x = 0. */
const both = (inside) => `${inside}<g transform="scale(-1 1)">${inside}</g>`;
const times = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join('');
const HEAD = 126;

// The signs of the suits, from clubs.svg and the rest: about 20 across, round 0, 0.
const SIGN = Object.fromEntries(['clubs', 'diamonds', 'hearts', 'spades'].map((suit) => [suit, readFileSync(new URL(`${suit}.svg`, import.meta.url), 'utf8').replace(/<\/?svg[^>]*>/g, '').trim()]));
const sign = (suit, fill, x, y, size, turn = 0) => `<g color="var(--${fill})" transform="translate(${x} ${y}) rotate(${turn}) scale(${size / 20})">${SIGN[suit]}</g>`;

const PEOPLE = {
  'clubs-king': { skin: 'brown', shade: 'umber', hair: 'coal', lock: 'slate' },
  'clubs-queen': { skin: 'honey', shade: 'amber', hair: 'chestnut', lock: 'rust' },
  'clubs-jack': { skin: 'rose', shade: 'blush', hair: 'ginger', lock: 'rust' },
  'diamonds-king': { skin: 'rose', shade: 'blush', hair: 'silver', lock: 'white' },
  'diamonds-queen': { skin: 'brown', shade: 'umber', hair: 'coal', lock: 'slate' },
  'diamonds-jack': { skin: 'honey', shade: 'amber', hair: 'coal', lock: 'slate' },
  'hearts-king': { skin: 'honey', shade: 'amber', hair: 'chestnut', lock: 'rust' },
  'hearts-queen': { skin: 'rose', shade: 'blush', hair: 'ginger', lock: 'gold' },
  'hearts-jack': { skin: 'brown', shade: 'umber', hair: 'coal', lock: 'slate' },
  'spades-king': { skin: 'rose', shade: 'blush', hair: 'ginger', lock: 'gold' },
  'spades-queen': { skin: 'honey', shade: 'amber', hair: 'coal', lock: 'slate' },
  'spades-jack': { skin: 'rose', shade: 'blush', hair: 'gold', lock: 'honey' },
};

const face = ({ skin, shade }, { brow = 'ink', lashes = false, freckles = false } = {}) =>
  both(O(skin, -29, 4, 6, 7) + O(shade, -29, 4, 2.6, 3.4)) + P(skin, 'M-28-8C-28-40 28-40 28-8V6C28 26 14 38 0 38C-14 38-28 26-28 6z')
  + both(O('pink', -17, 13, 6.5, 4.6) + O('ink', -11.5, 1, 3.4, 4.3) + O('white', -10.4, -0.6, 1.2)
    + L(2.8, 'M-17.5-9.5Q-12-13.5-6.5-10.5', brow)
    + (lashes ? L(2, 'M-14.5-1.5L-18.5-4M-15.5 1.5L-19.5 .5') : '')
    + (freckles ? O(shade, -16, 10, 1.1) + O(shade, -20, 13, 1.1) + O(shade, -14.5, 14.5, 1.1) : ''))
  + P(shade, 'M-1.5-3C-2 3-5 8-5 10.5C-5 14 5 14 5 10.5C5 8 2 3 1.5-3z');
const smile = L(2.8, 'M-8.5 21Q0 28 8.5 21');

const CROWN = {
  clubs: P('gold', 'M-28-28L-32-50H32L28-28z') + [-24, 0, 24].map((x) => O('gold', x, -54, 10)).join('') + [-24, 0, 24].map((x) => O('orange', x, -54, 4)).join(''),
  diamonds: P('gold', 'M-28-28L-34-60Q-34-63-31-61L-17-46L-3-66Q0-69 3-66L17-46L31-61Q34-63 34-60L28-28z') + sign('diamonds', 'orange', 0, -50, 13),
  hearts: P('gold', 'M-28-28C-40-46-32-60-20-60C-10-60-3-54 0-46C3-54 10-60 20-60C32-60 40-46 28-28z') + O('gold', 0, -60, 6) + both(sign('hearts', 'orange', -18, -46, 11)),
  spades: P('gold', 'M-28-28V-48L-21-58L-14-48V-54L-7-66L0-54L7-66L14-54V-48L21-58L28-48V-28z') + both(O('orange', -21, -44, 3) + O('orange', -7, -51, 3)),
};
const BEARD = {
  clubs: (h, k) => P(h, 'M-32-6C-34 30-22 52 0 52C22 52 34 30 32-6C28 8 22 14 0 14C-22 14-28 8-32-6z') + both(L(2.4, 'M-24 20Q-21 32-13 38', k)),
  diamonds: (h) => both(O(h, -26, 16, 11) + O(h, -19, 31, 12) + O(h, -7, 42, 12)) + P(h, 'M-32-4C-28 8-22 14 0 14C22 14 28 8 32-4L20 34H-20z'),
  hearts: (h, k) => P(h, 'M-32-6C-34 22-24 40-14 44Q-8 56 0 60Q8 56 14 44C24 40 34 22 32-6C28 8 22 14 0 14C-22 14-28 8-32-6z') + L(2.4, 'M-6 38Q-4 46 0 50M6 38Q4 46 0 50', k),
  spades: (h, k) => P(h, 'M-32-6V34Q-32 40-27 38L-20 34V46Q-20 52-14 49L-7 44V54Q0 62 7 54V44L14 49Q20 52 20 46V34L27 38Q32 40 32 34V-6C28 8 22 14 0 14C-22 14-28 8-32-6z') + both(L(2.4, 'M-23 14V25M-12 32V41', k)),
};
const whiskers = (h) => both(P(h, 'M0 15C-7 10-17 11-22 20C-14 24-5 24 0 19z'));

/** What they wear: a colour and its pattern, over wide round shoulders. */
const CLOTH = {
  clubs: () => times(4, (r) => times(9, (i) => O(r % 2 ? 'clubs' : 'clubs-dark', 16 + i * 26 + (r % 2) * 13, 188 - r * 15, 15))),
  diamonds: () => times(9, (i) => times(5, (r) => P((i + r) % 2 ? 'diamonds-dark' : 'diamonds-light', 'M0-13L11 0L0 13L-11 0z', `transform="translate(${20 + i * 22} ${112 + r * 26})"`))),
  hearts: () => times(5, (r) => times(9, (i) => O('pink', 14 + i * 24 + (r % 2) * 12, 112 + r * 16, 4))),
  spades: () => times(12, (i) => P('spades-light', `M${6 + i * 20} 90h8v140h-8z`)),
};
/** The hem keeps the pattern off the edge, so that the robe has a clean outline. */
const robe = (d, inside, hem) => `<clipPath id="cloth"><path d="${d}"/></clipPath><g clip-path="url(#cloth)">${inside}${hem}</g>`;
const shoulders = (suit, d) => robe(d, P(suit, d) + CLOTH[suit](), L(6, d, suit));
/** A fist round what it holds: that lies over the robe and the cuff, and comes out below the fingers. */
const holding = (who, cuff, held) => P(cuff, 'M-13 10H13L16 30H-16z') + held + P(who.skin, 'M-11-6Q-11-11-6-11H6Q11-11 11-6V11H-11z') + L(2, 'M-10-3H2M-10 3H2', who.shade);
const pole = (fill, top) => P(fill, `M-3 ${top}H3V50H-3z`);

function king(suit) {
  const who = PEOPLE[`${suit}-king`];
  const body = shoulders(suit, 'M96 114C60 118 26 132 8 160V300H230V150C214 128 186 116 156 114z');
  const fur = P('white', 'M88 118C96 150 112 164 126 164C140 164 156 150 164 118L150 108H102z') + [[104, 127], [148, 127], [141, 144]].map(([x, y]) => P('ink', 'M0-4L2.5 4H-2.5z', `transform="translate(${x} ${y})"`)).join('');
  const sceptre = pole('orange', -68) + sign(suit, 'gold', 0, -80, 27);
  const head = both(P(who.hair, 'M0-34H-24C-40-30-38 2-36 10C-34 16-28 14-28 6L0-20z')) + face(who, { brow: who.hair }) + BEARD[suit](who.hair, who.lock) + whiskers(who.hair) + P('hearts-dark', 'M-7 23.5Q0 26 7 23.5Q0 32-7 23.5z') + CROWN[suit] + P(suit, 'M-29-34H29V-25Q0-20-29-25z') + times(5, (i) => O('white', -20 + i * 10, -28.5, 2));
  return body + fur + at(HEAD, 74, head) + at(180, 142, holding(who, 'white', sceptre));
}

const HAIR = {
  clubs: (h, k) => both(O(h, -31, 22, 14) + O(h, -33, 42, 12) + L(2.4, 'M-38 20Q-32 30-24 26M-38 42Q-33 49-26 45', k)) + P(h, 'M-38 20C-46-52 46-52 38 20z'),
  diamonds: (h) => both(O(h, -28, -24, 18) + O(h, -40, -4, 17) + O(h, -40, 18, 16) + O(h, -31, 34, 13)) + O(h, 0, -34, 20),
  hearts: (h, k) => P(h, 'M-37 0C-44-50 44-50 37 0C36 22 48 30 44 52C38 62 22 56 20 44H-20C-22 56-38 62-44 52C-48 30-36 22-37 0z') + both(L(2.4, 'M-36 16Q-40 34-36 48M-30 28Q-32 40-28 50', k)),
  spades: (h) => P(h, 'M-38 44V-6C-38-54 38-54 38-6V44Q38 48 34 48H-34Q-38 48-38 44z'),
};
const FRINGE = {
  clubs: 'M-32 0C-36-52 36-52 32 0C24-22 8-24 0-28C-8-24-24-22-30 0z',
  diamonds: 'M-32-8C-32-48 32-48 32-8C20-22-20-22-30-8z',
  hearts: 'M-32 2C-36-52 36-52 32 2C26-10 14-16-6-28C-12-14-26-10-31 2z',
  spades: 'M-31-2V-28C-20-46 20-46 31-28V-2C31-10 28-13 24-13H-24C-28-13-31-10-31-2z',
};
const FLOWER = {
  clubs: L(4, 'M0 16V-40', 'clubs-dark') + sign('clubs', 'clubs', 0, -50, 32) + O('gold', 0, -50, 4),
  diamonds: L(4, 'M0 16V-40', 'leaf') + times(4, (i) => P('diamonds', 'M0 0C-12-8-9-20 0-23C9-20 12-8 0 0z', `transform="translate(0 -50) rotate(${i * 90 + 45})"`)) + O('gold', 0, -50, 6),
  hearts: L(4, 'M0 16V-40', 'leaf') + P('hearts', 'M-15-62Q-15-66-11-64L-5-59L0-66L5-59L11-64Q15-66 15-62V-52C15-42 8-37 0-37C-8-37-15-42-15-52z') + P('hearts-dark', 'M-15-52C-6-52 0-46 0-37C-8-37-15-42-15-52z'),
  spades: L(4, 'M0 16V-40', 'leaf') + times(7, (i) => P('white', 'M0 0C-6-8-5-16 0-18C5-16 6-8 0 0z', `transform="translate(0 -50) rotate(${(i * 360) / 7})"`)) + O('gold', 0, -50, 6),
};

function queen(suit) {
  const who = PEOPLE[`${suit}-queen`];
  const body = shoulders(suit, 'M104 116C74 118 48 130 34 156V300H222V156C206 130 178 118 148 116z');
  const neck = P(who.shade, 'M114 98H138V122C138 134 114 134 114 122z');
  const collar = P('white', 'M0 40H-8C-26 42-40 46-44 56C-34 72-14 74 0 86C14 74 34 72 44 56C40 46 26 42 8 40z');
  const pendant = O('gold', 0, 56, 7) + sign(suit, `${suit}-dark`, 0, 56, 8);
  const crown = P('gold', 'M-20-34L-25-52Q-25-55-22-53L-12-45L-2-60Q0-62 2-60L12-45L22-53Q25-55 25-52L20-34Q0-41-20-34z') + O('orange', 0, -47, 3.2) + both(O('orange', -12.5, -40.5, 2.2));
  const head = face(who, { brow: who.hair, lashes: true }) + P('hearts', 'M-8 20.5Q-4 17 0 19.5Q4 17 8 20.5Q0 29.5-8 20.5z') + P(who.hair, FRINGE[suit]) + crown + both(O('gold', -30, 17, 3.6) + sign('diamonds', 'gold', -30, 27, 9));
  return at(HEAD, 78, HAIR[suit](who.hair, who.lock)) + body + at(HEAD, 78, collar) + neck + at(HEAD, 78, pendant + head) + at(179, 144, holding(who, 'gold', at(0, 0, FLOWER[suit], 'scale(.9)')));
}

const CAP = {
  clubs: P('clubs', 'M-32-22C-36-56-2-62 12-56C26-52 40-60 46-50C44-36 36-30 32-22z') + P('clubs-dark', 'M-33-27Q0-36 33-27V-17Q0-26-33-17z'),
  diamonds: P('diamonds', 'M-36-24C-44-58 44-58 36-24z') + P('diamonds-light', 'M-12-30C-14-44-8-50 0-50C8-50 14-44 12-30z') + P('diamonds-dark', 'M-33-28Q0-38 33-28V-18Q0-28-33-18z') + sign('diamonds', 'gold', 0, -30, 14),
  hearts: P('hearts', 'M-32-24V-50Q-32-55-27-55H27Q32-55 32-50V-24z') + P('hearts-dark', 'M-33-30Q0-38 33-30V-18Q0-26-33-18z') + sign('hearts', 'gold', 0, -45, 13),
  spades: P('spades', 'M-40-30C-38-54-8-60 8-56C28-54 40-42 36-24C10-30-10-28-32-20C-38-20-41-24-40-30z') + P('hearts', 'M-33-26Q0-36 33-26V-17Q0-27-33-17z'),
};
const FEATHER = {
  clubs: P('gold', 'M22-26C26-52 44-66 60-64C64-48 50-28 22-26z') + L(2.6, 'M24-28Q42-40 56-60', 'orange'),
  diamonds: P('gold', 'M24-30C34-62 62-64 62-44C62-34 54-32 50-36C48-46 38-42 24-30z'),
  hearts: P('gold', 'M20-28C22-58 36-72 50-72C58-56 46-34 20-28z') + L(2.6, 'M23-32Q34-52 47-67', 'orange'),
  spades: P('hearts', 'M20-28C30-60 60-66 64-48C66-36 56-32 52-38C48-46 36-42 20-28z'),
};
const LOCKS = {
  clubs: (h) => both(O(h, -31, -4, 9) + O(h, -33, 10, 8)),
  diamonds: (h) => both(P(h, 'M-26-28C-42-24-40 14-38 26C-36 34-24 34-22 26z')),
  hearts: (h) => both(O(h, -28, -14, 10) + O(h, -31, -3, 8)),
  spades: (h, k) => both(P(h, 'M-26-28C-42-20-40 8-42 22C-44 36-24 38-22 26z') + L(2.4, 'M-34 0Q-34 16-36 26', k)),
};
const CARRY = {
  clubs: P('chestnut', 'M-4-46H4L6 40H-6z') + P('gold', 'M0-84C16-66 17-46 0-44C-17-46-16-66 0-84z') + P('hearts', 'M0-68C8-58 9-48 0-47C-9-48-8-58 0-68z'),
  // A kite.
  diamonds: L(2, 'M0 18V-34') + P('diamonds', 'M0-90L14-64L0-34L-14-64z') + P('gold', 'M0-90V-64H-14z') + P('white', 'M0-34V-64H14z') + P('orange', 'M-7-30L7-20V-30L-7-20z'),
  // A trumpet.
  hearts: P('gold', 'M-3 17V-32C-3-50-6-60-14-70H14C6-60 3-50 3-32V17z') + O('orange', 0, -70, 14, 4) + P('orange', 'M-5-34H5V-29H-5zM-5 14H5V19H-5z'),
  spades: pole('orange', -50) + P('slate', 'M0-74L10-50L0-40L-10-50z') + P('silver', 'M0-74V-40L-10-50z'),
};

function jack(suit) {
  const who = PEOPLE[`${suit}-jack`];
  const body = shoulders(suit, 'M100 114C66 116 36 130 20 158V300H226V154C208 128 182 116 152 114z');
  const placket = P(`${suit}-dark`, 'M117 130H135V240H117z') + [146, 164].map((y) => O('gold', 126, y, 4)).join('');
  const ruff = both(O('white', -32, 44, 9) + O('white', -22, 51, 9.5) + O('white', -11, 56, 9.5)) + O('white', 0, 57, 10) + P('white', 'M-34 38H34V48L0 60L-34 48z');
  const head = LOCKS[suit](who.hair, who.lock) + face(who, { brow: who.hair, freckles: suit === 'clubs' || suit === 'spades' }) + smile;
  return body + placket + at(HEAD, 74, ruff + FEATHER[suit] + head + CAP[suit]) + at(180, 144, holding(who, 'white', CARRY[suit]));
}

/** The jester has every colour. */
function joker() {
  const who = { skin: 'rose', shade: 'blush', hair: 'gold' };
  const body = robe('M100 114C66 116 36 130 20 158V300H226V154C208 128 182 116 152 114z',
    P('hearts', 'M0 90H126V300H0z') + P('diamonds', 'M126 90H230V300H126z') + times(8, (i) => times(3, (r) => P(i < 4 ? 'orange' : 'clubs', 'M0-13L10.5 0L0 13L-10.5 0z', `transform="translate(${35 + i * 26} ${129 + r * 30})"`))),
    L(6, 'M100 114C66 116 36 130 20 158', 'hearts') + L(6, 'M226 154C208 128 182 116 152 114', 'diamonds'));
  // Red lies on blue and blue on red. The points end clear of the wand and of the sash.
  const ruff = [60, 50, 53, 60, 60].map((long, i) => `<g transform="rotate(${46 - i * 23})">${P(['clubs', 'diamonds', 'gold', 'hearts', 'clubs'][i], `M-14 20H14L0 ${long}z`)}${O('white', 0, long, 5.5)}</g>`).join('');
  const horn = (fill, d2, x, y) => P(fill, d2) + O('white', x, y, 7);
  const cap = horn('clubs', 'M-6-34C-20-60-52-64-58-40C-48-42-36-34-31-18z', -57, -37) + horn('diamonds', 'M6-34C20-60 52-64 58-40C48-42 36-34 31-18z', 57, -37)
    + horn('hearts', 'M-31-18C-30-40-24-62-34-72C-14-72-2-56 2-32z', -36, -70) + horn('spades', 'M31-18C30-40 24-62 34-72C14-72 2-56-2-32z', 36, -70)
    + P('white', 'M-33-28Q0-42 33-28V-16Q0-30-33-16z');
  const head = face(who, { brow: 'orange' }) + both(P('hearts', 'M-17 6L-13 13L-17 20L-21 13z')) + P('hearts-dark', 'M-14 18Q0 24 14 18Q10 33 0 33Q-10 33-14 18z') + P('white', 'M-11 20Q0 25 11 20L10 23Q0 28-10 23z');
  const wand = pole('orange', -50) + P('hearts', 'M0-78L4.2-66.8L15.2-66L6.6-58.5L9.4-47L0-53.2L-9.4-47L-6.6-58.5L-15.2-66L-4.2-66.8z') + O('white', 0, -61.5, 3.2);
  return body + at(HEAD, 82, ruff + head + cap) + at(179, 146, holding(who, 'white', wand));
}

const DRAW = { king, queen, jack };
export function court(suit, rank) {
  if (suit === 'joker') return frame(joker(), 'gold', 'ink', (i) => sign(Object.keys(SIGN)[i % 4], ['clubs', 'diamonds', 'hearts', 'white'][i % 4], 0, 0, 9));
  return frame(DRAW[rank](suit), `${suit}-pale`, `${suit}-dark`, (i) => O(i % 2 ? 'white' : 'gold', 0, 0, 3));
}

/** Both halves, and the sash that hides where they meet. */
function frame(figure, ground, band, badge) {
  const sash = P('white', 'M-10 104L206 172V192L-10 124z') + P(band, 'M-10 108.5L206 176.5V187.5L-10 119.5z')
    + times(9, (i) => (i === 4 ? '' : at(10 + i * 22, 120.3 + i * 6.93, badge(i), `rotate(${i < 4 ? 17.5 : 197.5})`)));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 196 296"><defs><clipPath id="half"><path d="M-10-10H206V182L-10 114z"/></clipPath>
    <g id="court"><g clip-path="url(#half)">${figure}</g></g></defs>${P(ground, 'M0 0H196V296H0z')}<use href="#court"/><use href="#court" transform="rotate(180 98 148)"/>${sash}</svg>`;
}
