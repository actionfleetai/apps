// Where everything lies on the screen. A card is 1 wide and TALL high, and all
// is counted in that. Plain sums, apart from the drawing, so that the tests can
// see that it always fits.
import type { Card } from '../../rules/index.ts';
import type { Board as Columns } from './building.ts';
import type { Board as Places } from './clearing.ts';
import { CELL, DRAWN, HOME, STOCK, WASTE } from './kind.ts';

export const TALL = 1.4;
/** The most px a card is wide: its picture has twice as many. */
const LARGEST = 124;
/** What a fanned card of the waste shows, and one that is laid out: its whole corner. Then from one row of cards to the next. */
const FAN = 0.32, LAID = 0.78;
const ROW = 1.52;
/** What a card in a column shows if there is room: its corner. Then the least a closed one shows. */
const OPEN = 0.52, CLOSED = 0.2, THIN = 0.07;
/** More columns than this go in two rows where that makes the cards larger. Each row is this high at least. */
const MANY = 10, HALF = 4.4;

type Spot = readonly [x: number, y: number];
export interface Plan {
  /** The whole table, across and down. */
  cols: number;
  rows: number;
  /** By place: the stock, the waste, each cell and foundation, and each place of a layout. */
  at: Map<number, Spot>;
  /** The cards of each column; one spot for an empty column. */
  columns: Spot[][];
  /** How many cards of the waste can be seen beside each other, and how much each shows. */
  waste: { shown: number; step: number };
  /** From each row left in the stock to the next, where it is dealt by the row: so they can be counted. */
  row?: Spot;
}
const upTo = (n: number, from = 0): number[] => Array.from({ length: n }, (_, k) => from + k);

/** What each row in the stock shows of itself, and how many rows there are at the start. */
const ROWS = 0.15;
const rowsOf = ({ how, pack }: Columns): number => (how.draw === 'row' ? Math.ceil((pack.length - how.columns.reduce((sum, [cards]) => sum + cards, 0)) / how.columns.length) : 0);

const fanned = ({ how: { draw } }: { how: { draw: number | 'row' } }): number => (draw === 'row' ? 1 : Math.max(1, Math.min(3, draw)));

/** Where the cards of a column lie, from `top` down: closer together if there are too many for the room. `most` is what an open one shows at the most. */
function fall(x: number, top: number, rows: number, cards: number, closed: number, most = OPEN): Spot[] {
  const room = rows - top - TALL - 0.04;
  const shut = Math.min(closed, Math.max(0, cards - 1));
  const open = Math.max(0, cards - 1 - shut);
  // Too long: first what is closed moves together, then what is open.
  let thin = CLOSED, show = most;
  if (shut * thin + open * show > room) thin = Math.max(THIN, Math.min(CLOSED, (room - open * show) / Math.max(1, shut)));
  if (shut * thin + open * show > room) show = Math.max(0, (room - shut * thin) / Math.max(1, open));
  return upTo(Math.max(1, cards)).map((k): Spot => [x, top + Math.min(k, shut) * thin + Math.max(0, k - shut) * show]);
}

/** Columns from the top of the table down, with all else beside them, four under one another: the stock, the waste and the cells at the left, the foundations at the right. */
function planBeside({ how, columns, closed, home }: Columns, width: number, height: number): Plan {
  const stacks = (places: number[]) => upTo(Math.ceil(places.length / 4)).map((k) => places.slice(k * 4, k * 4 + 4));
  const waste = !!how.draw && how.draw !== 'row';
  const left = stacks([...(how.draw ? [STOCK] : []), ...(waste ? [WASTE] : []), ...upTo(how.cells, CELL)]);
  const right = stacks(upTo(home.length, HOME));
  // What the waste shows needs room beside it, and a little more keeps the columns apart from the rest.
  const fan = waste ? (fanned({ how }) - 1) * FAN : 0;
  const apart = 0.22;
  const n = left.length + columns.length + right.length;
  const more = fan + (left.length ? apart : 0) + apart;
  const px = Math.min(LARGEST, height / (4 * TALL + 0.3), width / (n + (n - 1) * 0.07 + more));
  const cols = width / px, rows = height / px;
  const gap = Math.max(0.07, Math.min(0.28, (cols - n - more) / (n - 1)));
  const from = Math.max(0, (cols - n - (n - 1) * gap - more) / 2);
  const at = new Map<number, Spot>();
  const down = (places: number[], x: number) => places.forEach((place, k) => at.set(place, [x, k * (TALL + 0.09)]));
  left.forEach((places, k) => down(places, from + k * (1 + gap)));
  const first = from + left.length * (1 + gap) + (left.length ? fan + apart : 0);
  right.forEach((places, k) => down(places, first + (columns.length + k) * (1 + gap) + apart));
  return { cols, rows, at, waste: { shown: fanned({ how }), step: FAN }, row: [0, ROWS], columns: columns.map((column, c) => fall(first + c * (1 + gap), 0, rows, column.length, closed[c]!)) };
}

/** Columns, with all else in one row above them, or in two where the cells would make the cards too small. `beside` puts it beside them where the room is wide: for long columns. `laid` lays the waste out in a row of its own, so that the cards under the last one can be read. `roomy` shows more of each card in a column where the screen is high. */
export function planColumns(board: Columns, width: number, height: number, beside = false, laid = false, roomy = false): Plan {
  if (beside && width > height * 1.1) return planBeside(board, width, height);
  const { how, columns, closed } = board;
  const n = columns.length;
  const least = n > 8 ? 0.05 : 0.09;
  const left = how.draw === 'row' ? [STOCK] : how.draw ? [STOCK, WASTE] : [];
  const cells = upTo(how.cells, CELL);
  const home = upTo(board.home.length, HOME);
  const fan = left.length > 1 ? (fanned(board) - 1) * FAN : Math.max(0, rowsOf(board) - 1) * ROWS;

  const across = (slots: number, more: number, gap: number) => slots + more + (slots - 1) * gap;
  const size = (tops: number[][][], half = false) =>
    Math.min(LARGEST, height / (tops.length * ROW + (half ? 2 * HALF : 3.7)), width / Math.max(across(half ? Math.ceil(n / 2) : n, 0, least), ...tops.map((row, r) => across(row.flat().length, r ? 0 : fan, 0.04))));
  const one = [[[...left, ...cells], home]], two = [[left, home], [cells, []]], three = [[home, []], [[...left, ...cells], []]];
  // On a phone on its side the height is worth more than to see all of the waste.
  if (laid && size(three) < 0.9 * size(one)) return planColumns(board, width, height, true);
  const tops = laid ? three : cells.length && size(two) > size(one) ? two : one;
  const half = n > MANY && size(tops, true) > 1.15 * size(tops);
  const px = size(tops, half);
  const cols = width / px, rows = height / px;
  /** Columns beside each other. */
  const abreast = half ? Math.ceil(n / 2) : n;
  const gap = Math.max(least, Math.min(0.28, (cols - abreast) / (abreast - 1)));
  const span = across(abreast, 0, gap);
  const from = Math.max(0, (cols - span) / 2);

  const at = new Map<number, Spot>();
  tops.forEach(([first, last], r) => {
    const slots = first!.length + last!.length;
    const more = r || laid ? 0 : fan;
    // Under one another with the columns, or closer if there are too many.
    const wide = Math.max(span, across(slots, more, 0.04));
    const step = Math.min(1 + gap, (wide - 1 - more) / Math.max(1, slots - 1));
    // Foundations in a row of their own lie in the middle.
    const start = Math.max(0, from - (wide - span) / 2) + (laid && !r ? (wide - 1 - (slots - 1) * step) / 2 : 0);
    first!.forEach((place, k) => at.set(place, [start + k * step + (place >= CELL && place < WASTE && left.length ? more : 0), r * ROW]));
    last!.forEach((place, k) => at.set(place, [start + wide - 1 - (last!.length - 1 - k) * step, r * ROW]));
  });

  const top = tops.length * ROW + 0.04;
  // As much as leaves room for the longest column there is likely to be.
  const most = roomy ? Math.max(OPEN, Math.min(0.7, (rows - top - TALL) / 13)) : OPEN;
  const fell = (some: Card[][], first: number, y: number, bottom: number) => some.map((column, c) => fall(from + c * (1 + gap), y, bottom, column.length, closed[first + c]!, most));
  /** What a row of columns needs below its first cards. */
  const needs = (some: Card[][]) => Math.max(...some.map((column) => (column.length - 1) * OPEN));
  // Two rows of columns share the room, but one that needs more gets what the other leaves.
  const room = rows - top - 2 * TALL - 0.2;
  const upper = columns.slice(0, abreast), lower = columns.slice(abreast);
  const [low, high] = half ? [needs(upper), room - needs(lower)] : [0, 0];
  const second = top + TALL + 0.16 + (low > high ? room / 2 : Math.max(low, Math.min(high, room / 2)));
  return {
    cols, rows, at, row: [ROWS, 0],
    waste: laid ? { shown: 1 + Math.floor((from + span - 1 - at.get(WASTE)![0] + 0.001) / LAID), step: LAID } : { shown: fanned({ how }), step: FAN },
    columns: [...fell(upper, 0, top, half ? second - 0.08 : rows), ...fell(lower, abreast, second, rows)],
  };
}

/** A layout that is narrow at its top, as a pyramid is, with all else in the corners there: the stock and the waste at the left, what was taken and the cells at the right. */
function planCorners({ how, cells }: Places, width: number, height: number): Plan {
  const xs = how.places.map((place) => place.x);
  const low = Math.min(...xs);
  const deep = Math.max(...how.places.map((place) => place.y));
  const gap = 0.08;
  const span = ((Math.max(...xs) - low) / 2) * (1 + gap) + 1;
  const left = [STOCK, ...(how.hold ? [DRAWN] : []), WASTE], right = [...(how.take === 'pairs' ? [HOME] : []), ...upTo(cells.length, CELL)];
  for (let px = Math.min(LARGEST, height / (deep * 0.34 + TALL + 0.04), width / span); ; px *= 0.96) {
    const cols = width / px, rows = height / px;
    const step = deep ? Math.min(0.9, (rows - TALL - 0.04) / deep) : 0;
    const top = (rows - deep * step - TALL) / 2;
    const at = new Map<number, Spot>(how.places.map(({ x, y }, place) => [place, [(cols - span) / 2 + ((x - low) / 2) * (1 + gap), top + y * step]]));
    const clear = ([x, y]: Spot) => [...at.values()].every(([u, v]) => Math.abs(x - u) >= 1.06 || Math.abs(y - v) >= TALL + 0.06);
    // Not further from the layout than they need, on a very wide screen.
    const edge = Math.max(0, (cols - span) / 2 - 2.36);
    const spots = [0, 1, 2].flatMap((row) => [0, 1, 2].map((k): Spot => [edge + k * 1.12, top + row * (TALL + 0.1)]));
    const lay = (places: number[], where: (spot: Spot) => Spot) => places.every((place) => {
      const spot = spots.map(where).find((one) => one[1] + TALL <= rows && clear(one));
      return !!spot && at.set(place, spot);
    });
    if (lay(left, (spot) => spot) && lay(right, ([x, y]) => [cols - 1 - x, y])) return { cols, rows, at, columns: [], waste: { shown: 1, step: FAN } };
  }
}

/** A layout to clear, with the stock, the waste, the cells and what was taken in a row below it. `corners` puts them in the corners above it where the room is wide. */
export function planPlaces({ how, cells, ...rest }: Places, width: number, height: number, corners = false): Plan {
  if (corners && width > height) return planCorners({ how, cells, ...rest }, width, height);
  const xs = how.places.map((place) => place.x);
  const low = Math.min(...xs);
  const wide = (Math.max(...xs) - low) / 2;
  const deep = Math.max(...how.places.map((place) => place.y));
  // Ten cards beside each other on a phone lie a little over one another: larger corners are worth more than a gap.
  const gap = wide > 8 && width / (wide * 1.08 + 1) < 48 ? -0.1 : 0.08;
  const below = [STOCK, ...(how.hold ? [DRAWN] : []), WASTE, ...upTo(cells.length, CELL), ...(how.take === 'pairs' ? [HOME] : [])];
  const row = below.length + (below.length - 1) * 0.2;
  const px = Math.min(LARGEST, height / (deep * 0.34 + TALL + ROW + 0.1), width / Math.max(wide * (1 + gap) + 1, row));
  const cols = width / px, rows = height / px;
  const span = wide * (1 + gap) + 1;
  const step = deep ? Math.min(0.9, (rows - TALL - ROW - 0.1) / deep) : 0;
  const between = Math.min(0.5, rows - deep * step - 2 * TALL - 0.02);
  const top = Math.max(0, (rows - deep * step - 2 * TALL - between) / 2);
  const at = new Map<number, Spot>();
  how.places.forEach(({ x, y }, place) => at.set(place, [(cols - span) / 2 + ((x - low) / 2) * (1 + gap), top + y * step]));
  below.forEach((place, k) => at.set(place, [(cols - row) / 2 + k * 1.2, top + deep * step + TALL + between]));
  return { cols, rows, at, columns: [], waste: { shown: 1, step: FAN } };
}
