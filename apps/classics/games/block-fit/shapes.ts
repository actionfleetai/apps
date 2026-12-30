// The shapes, where they fit, and what a clear is worth. The rules, the computer
// player and the page all use this: it is how the page shows what a shape would
// clear before it is let go.
import { gridOf } from '../../kit/rules/index.ts';

export interface Form {
  name: string;
  rows: string[];
  /** How often it comes, against the others. */
  often: number;
}
/** Our own set, from one square to five. */
export const FORMS: Record<string, Form> = {
  dot: { name: 'Dot', rows: ['#'], often: 2 },
  pair: { name: 'Pair', rows: ['##'], often: 3 },
  bar3: { name: 'Bar of three', rows: ['###'], often: 4 },
  corner: { name: 'Corner', rows: ['#.', '##'], often: 4 },
  bar4: { name: 'Bar of four', rows: ['####'], often: 3 },
  square: { name: 'Square', rows: ['##', '##'], often: 4 },
  tee: { name: 'Tee', rows: ['###', '.#.'], often: 3 },
  hook: { name: 'Hook', rows: ['#..', '###'], often: 2 },
  crook: { name: 'Crook', rows: ['..#', '###'], often: 2 },
  zig: { name: 'Zig', rows: ['##.', '.##'], often: 1 },
  zag: { name: 'Zag', rows: ['.##', '##.'], often: 1 },
  bar5: { name: 'Bar of five', rows: ['#####'], often: 2 },
  angle: { name: 'Angle', rows: ['#..', '#..', '###'], often: 2 },
  cup: { name: 'Cup', rows: ['#.#', '###'], often: 1 },
  cross: { name: 'Cross', rows: ['.#.', '###', '.#.'], often: 1 },
  steps: { name: 'Steps', rows: ['#..', '##.', '.##'], often: 1 },
  mitten: { name: 'Mitten', rows: ['##.', '###'], often: 1 },
  glove: { name: 'Glove', rows: ['.##', '###'], often: 1 },
};

/** A form as it lies: turned some quarters to the right. */
export interface Shape {
  /** Its squares, across and down from its top left corner. */
  squares: (readonly [number, number])[];
  wide: number;
  high: number;
  /** The same row by row, a bit for each square, the left one lowest. */
  bits: number[];
}
const shapeOf = (rows: string[]): Shape => ({
  squares: rows.flatMap((row, y) => [...row].flatMap((sign, x) => (sign === '#' ? [[x, y] as const] : []))),
  wide: rows[0]!.length,
  high: rows.length,
  bits: rows.map((row) => [...row].reduce((sum, sign, x) => sum | (sign === '#' ? 1 << x : 0), 0)),
});
const turned = (rows: string[]): string[] => [...rows[0]!].map((_, x) => rows.map((row) => row[x]!).reverse().join(''));

/** Every way each form can lie, by quarters; those that look the same are left out. */
export const TURNS: Record<string, Shape[]> = Object.fromEntries(
  Object.entries(FORMS).map(([form, { rows }]) => {
    const ways = [rows];
    for (let next = turned(rows); ways.length < 4 && next.join() !== rows.join(); next = turned(next)) ways.push(next);
    return [form, ways.map(shapeOf)];
  }),
);

/** A board as numbers, row by row, a bit for each square that is taken. */
export type Bits = number[];
export const bitsOf = (cells: number[], size: number): Bits => Array.from({ length: size }, (_, y) => cells.slice(y * size, y * size + size).reduce((sum, cell, x) => sum | (cell ? 1 << x : 0), 0));

export function fits(board: Bits, { bits, wide, high }: Shape, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x + wide > board.length || y + high > board.length) return false;
  for (let k = 0; k < high; k++) if (board[y + k]! & (bits[k]! << x)) return false;
  return true;
}
/** Every place for its top left corner. */
export function placesFor(board: Bits, shape: Shape): number[] {
  const places = [];
  for (let y = 0; y + shape.high <= board.length; y++) for (let x = 0; x + shape.wide <= board.length; x++) if (fits(board, shape, x, y)) places.push(y * board.length + x);
  return places;
}
export function fitsSomewhere(board: Bits, shape: Shape): boolean {
  for (let y = 0; y + shape.high <= board.length; y++) for (let x = 0; x + shape.wide <= board.length; x++) if (fits(board, shape, x, y)) return true;
  return false;
}
export const lay = (board: Bits, shape: Shape, at: number): Bits => {
  const x = at % board.length, y = (at - x) / board.length;
  return board.map((row, n) => (n >= y && n < y + shape.high ? row | (shape.bits[n - y]! << x) : row));
};

/** Takes away every full row, column and, if they count, 3 × 3 square, all at once. Gives how many there were. */
export function sweep(board: Bits, squares: boolean): number {
  const size = board.length;
  const whole = (1 << size) - 1;
  const gone: number[] = Array(size).fill(0);
  let count = 0;
  let down = whole;
  for (let y = 0; y < size; y++) {
    down &= board[y]!;
    if (board[y] === whole) {
      gone[y] = whole;
      count++;
    }
  }
  if (squares) {
    for (let y = 0; y < size; y += 3) {
      const three = board[y]! & board[y + 1]! & board[y + 2]!;
      for (let box = 7; box < whole; box <<= 3) {
        if ((three & box) !== box) continue;
        for (let k = 0; k < 3; k++) gone[y + k]! |= box;
        count++;
      }
    }
  }
  for (let left = down; left; left &= left - 1) count++;
  if (count) for (let y = 0; y < size; y++) board[y]! &= ~(gone[y]! | down);
  return count;
}

/** 10 for one clear, 30 for two at once, 60 for three; 10 more for each clear in a row before it; and 50 for a bare board. */
export const clearPoints = (areas: number, run: number, bare: boolean): number => (areas ? 5 * areas * (areas + 1) + 10 * (run - 1) + (bare ? 50 : 0) : 0);

/** The squares of every full row, column and 3 × 3 square. */
export function fullAreas(board: Bits, squares: boolean): number[][] {
  const size = board.length;
  const { at } = gridOf(size);
  const each = Array.from({ length: size }, (_, n) => n);
  const areas = [...each.map((y) => each.map((x) => at(x, y))), ...each.map((x) => each.map((y) => at(x, y)))];
  if (squares) areas.push(...each.map((box) => each.map((n) => at((box % 3) * 3 + (n % 3), (box - (box % 3)) + (n - (n % 3)) / 3))));
  return areas.filter((area) => area.every((cell) => board[(cell - (cell % size)) / size]! & (1 << cell % size)));
}
