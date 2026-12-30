// The computer player: it wants a board that stays open, smooth and without
// pits, and Hard also wants lines nearly full, since clears at once and in a row
// are what counts most. It looks as far as the shapes that are in sight.
import type { Rng } from '../../kit/rules/index.ts';
import type { Action, Tray } from './rules.ts';
import { bitsOf, clearPoints, fitsSomewhere, lay, placesFor, sweep, TURNS, type Bits, type Shape } from './shapes.ts';

const COUNT = Array.from({ length: 1024 }, (_, n) => [...n.toString(2)].filter((bit) => bit === '1').length);
/** The shapes that are hardest to place: a board with no room for them is close to its end. */
const HARD: readonly (readonly [Shape, number])[] = [
  ...TURNS.bar5!.map((one) => [one, 52] as const), ...TURNS.angle!.map((one) => [one, 24] as const), [TURNS.cross![0]!, 28], [TURNS.square![0]!, 80], ...TURNS.bar4!.map((one) => [one, 60] as const),
];

/** `near`: what each square of a line that lacks four or fewer is worth. */
function worth(board: Bits, largest: number, near: number): number {
  const size = board.length;
  const whole = (1 << size) - 1;
  let sum = 0;
  const line = (taken: number) => (taken > size - 5 ? near * (taken - size + 5) : 0);
  for (let y = 0; y < size; y++) {
    const row = board[y]!;
    const up = y ? board[y - 1]! : whole;
    const down = y + 1 < size ? board[y + 1]! : whole;
    const left = ((row << 1) | 1) & whole;
    const right = (row >> 1) | (1 << (size - 1));
    const free = ~row & whole;
    sum += 2 * COUNT[free]! + line(COUNT[row]!) + line(board.reduce((taken, one) => taken + ((one >> y) & 1), 0));
    // Edges between what is taken and what is free.
    sum -= 4 * (COUNT[free & left]! + COUNT[free & right]! + COUNT[free & up]! + COUNT[free & down]!);
    sum -= 12 * COUNT[free & ((left & right & (up | down)) | (up & down & (left | right)))]!;
  }
  for (const [shape, cost] of HARD) if (shape.squares.length <= largest && !fitsSomewhere(board, shape)) sum -= cost;
  return sum;
}

interface Line {
  board: Bits;
  /** Which are still to be placed, as places in the list of shapes. */
  left: number[];
  first: Action | null;
  points: number;
  run: number;
  worth: number;
}

export function think(tray: Tray, level: 1 | 2 | 3, rng: Rng): Action | null {
  const { squares, turning, largest } = tray.o;
  const pieces = [...tray.offer, tray.next];
  const slots = pieces.flatMap((piece, slot) => (piece && slot < tray.offer.length ? [slot] : []));
  const noise = [60, 36, 0][level - 1]!;
  // Only Hard leaves lines nearly full for later; less so where it sees fewer shapes to fill them.
  const near = level < 3 ? 0 : tray.o.offer === 1 ? 3 : 6;
  const on = (line: Line, slot: number): Line[] => {
    const piece = pieces[slot]!;
    const ways = turning ? TURNS[piece.form]!.map((_, turn) => turn) : [piece.turn];
    return ways.flatMap((turn) => {
      const shape = TURNS[piece.form]![turn]!;
      return placesFor(line.board, shape).map((at) => {
        const board = lay(line.board, shape, at);
        const areas = sweep(board, squares);
        const run = areas ? line.run + 1 : 0;
        const points = line.points + clearPoints(areas, run, !board.some(Boolean));
        return { board, left: line.left.filter((one) => one !== slot), first: line.first ?? { slot, at, ...(turning && { turn }) }, points, run, worth: points + 20 * run + worth(board, largest, near) + (noise ? rng.below(noise) : 0) };
      });
    });
  };
  let lines: Line[] = [{ board: bitsOf(tray.cells, tray.o.size), left: slots, first: null, points: 0, run: tray.run, worth: 0 }];
  // Easy thinks of one shape at a time, and now and then puts it just anywhere.
  if (level === 1 && rng.chance(1, 4)) return rng.pick(slots.flatMap((slot) => on(lines[0]!, slot))).first;
  const deep = level === 1 ? 1 : slots.length + (tray.next ? 1 : 0);
  const wide = level === 2 ? 2 : 30;
  let first: Action | null = null;
  for (let n = 0; n < deep; n++) {
    // The next one only comes on offer once this one is gone.
    const found = lines.flatMap((line) => (line.left.length ? line.left : tray.next ? [tray.offer.length] : []).flatMap((slot) => on(line, slot)));
    if (!found.length) break;
    const seen = new Set<string>();
    lines = found.sort((a, b) => b.worth - a.worth).filter(({ board, left }) => {
      const same = `${board.join()}/${left.join()}`;
      return !seen.has(same) && seen.size < wide && !!seen.add(same);
    });
    first = lines[0]!.first;
  }
  return first;
}
