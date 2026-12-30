// Making futoshiki and skyscrapers: a Latin square, and the fewest clues that
// give it away.
import { div, type Rng } from '../../kit/rules/index.ts';
import { across, bit, count, fieldOf, fill, highest, lines, lowest, single, solve, thin, until, type Field, type Hard, type Law } from '../../kit/engines/grids/rules.ts';

export type Kind = 'signs' | 'towers';
export interface Clues {
  size: number;
  /** Two cells side by side: the first holds less than the second. */
  signs: [less: number, more: number][];
  /** How many towers are seen from each side, 0 if it does not say: along the top, the right, the bottom, the left; `size` of each. */
  edges: number[];
}

/** The cells of a line as they are seen from an edge, the nearest first. */
export function sight(size: number, edge: number): number[] {
  const n = edge % size;
  const side = (edge / size) | 0;
  return Array.from({ length: size }, (_, k) => (side === 0 ? k * size + n : side === 1 ? n * size + size - 1 - k : side === 2 ? (size - 1 - k) * size + n : n * size + k));
}

const sign = ([less, more]: readonly [number, number]): Law => ({
  rule: 'sign', hard: 1, cells: [less, more],
  narrow: ([low, high]) => [low! & ((1 << Math.max(0, highest(high!) - 1)) - 1), high! & ~((1 << lowest(low!)) - 1)],
});
type Narrow = Law['narrow'];
/** A whole line at once: first by the digits that stand in it, then by all that its cells can still hold. */
function whole(size: number, cells: number[], rule: string, narrow: Narrow): Law[] {
  const all = (1 << size) - 1;
  return [
    {
      rule, hard: 2, cells,
      narrow(open) {
        const stand = open.reduce((bits, one) => (single(one) ? bits | one : bits), 0);
        return narrow(open.map((bits) => (single(bits) ? bits : all & ~stand))).map((bits, k) => bits & open[k]!);
      },
    },
    { rule, hard: 3, cells, narrow },
  ];
}
/** The signs along a line. */
function ordered(size: number, cells: number[], signs: Clues['signs']): Law[] {
  const ways = cells.map((at, k) => signs.reduce((way, [less, more]) => (more === at && less === cells[k - 1] ? 1 : less === at && more === cells[k - 1] ? -1 : way), 0));
  if (!ways.some(Boolean)) return [];
  return whole(size, cells, 'line', (open) => across(open, () => true, (last, used, digit) => {
    const k = count(used);
    // The digit is only worth keeping in mind if a sign comes next.
    return ways[k]! * (digit - last) < 0 ? -1 : ways[k + 1] ? digit : 0;
  }));
}
/** Towers seen along a line: each that is higher than all before it. */
function seen(size: number, cells: number[], clue: number): Law[] {
  return [
    {
      // The nearest leave room for so many more to rise behind them; one alone is the tallest.
      rule: 'rise', hard: 1, cells,
      narrow: (open) => open.map((bits, k) => bits & (clue === 1 && !k ? bit(size) : (1 << Math.min(size, size - clue + 1 + k)) - 1)),
    },
    ...whole(size, cells, 'towers', (open) => across(open, (_, towers) => towers === clue, (towers, used, digit) => towers + (digit > highest(used) ? 1 : 0))),
  ];
}
/** By size, the square without clues. A maker solves hundreds of puzzles on the same one, so it is built once. */
const SQUARES = Array.from({ length: 8 }, (_, size) => fieldOf(size, size * size, lines(size), []));
export function fieldFor({ size, signs, edges }: Clues): Field {
  const square = SQUARES[size]!;
  const laws = [
    ...signs.map(sign),
    ...(signs.length ? square.areas.flatMap(({ cells }) => ordered(size, cells, signs)) : []),
    ...edges.flatMap((clue, edge) => (clue ? seen(size, sight(size, edge), clue) : [])),
  ];
  return { ...square, laws };
}

export interface Made {
  puzzle: Clues;
  givens: number[];
  answer: number[];
}
type Clue = { at: number } | { sign: Clues['signs'][number] } | { edge: number; towers: number };

function attempt(size: number, kind: Kind, hard: Hard, rng: Rng): Made & { took: Hard } {
  const answer = fill(SQUARES[size]!, Array(size * size).fill(0), rng);
  const cells = answer.map((_, at) => at);
  const read = (clues: Clue[]): Made => {
    const puzzle: Clues = { size, signs: [], edges: kind === 'towers' ? Array(size * 4).fill(0) : [] };
    const givens: number[] = cells.map(() => 0);
    for (const clue of clues) {
      if ('at' in clue) givens[clue.at] = answer[clue.at]!;
      else if ('sign' in clue) puzzle.signs.push(clue.sign);
      else puzzle.edges[clue.edge] = clue.towers;
    }
    return { puzzle, givens, answer };
  };
  const take = (clues: Clue[], by: Hard) => {
    const made = read(clues);
    return { ...made, ...solve(fieldFor(made.puzzle), made.givens, by)! };
  };
  const between = cells
    .flatMap((at) => [...(at % size < size - 1 ? [[at, at + 1]] : []), ...(at + size < cells.length ? [[at, at + size]] : [])] as [number, number][])
    .map(([one, two]): Clue => ({ sign: answer[one]! < answer[two]! ? [one, two] : [two, one] }));
  const round = Array.from({ length: size * 4 }, (_, edge): Clue => {
    const line = sight(size, edge).map((at) => answer[at]!);
    return { edge, towers: line.filter((high, k) => line.slice(0, k).every((one) => one < high)).length };
  });
  // Digits go first: what is left is mostly signs or edges, as it should be. An easy one keeps more.
  let all = [...rng.shuffle(cells.map((at): Clue => ({ at }))), ...rng.shuffle(kind === 'signs' ? between : round)];
  // The most signs take the longest to weigh, so what can go at a glance goes first.
  if (kind === 'signs' && size === 7 && hard === 3) all = thin(all, (clues) => !take(clues, 1).left.length);
  const left = thin(all, (clues) => !take(clues, hard).left.length, hard === 1 ? div(size * size * 6, 10) : 0);
  return { ...read(left), took: take(left, hard).hard };
}
/** By size: so many are made at most until one is just as hard as asked. A small one takes no time. */
const TRIES: Record<number, number> = { 4: 60, 5: 40, 6: 12, 7: 4 };
export function make(size: number, kind: Kind, hard: Hard, rng: Rng): Made {
  const { puzzle, givens, answer } = until(TRIES[size]!, () => attempt(size, kind, hard, rng), (one) => hard - one.took);
  return { puzzle, givens, answer };
}
