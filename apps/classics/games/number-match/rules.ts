// Take Ten, the pencil-and-paper game: strike out two digits that are equal or
// make ten when only struck digits lie between them, write what is left again
// below when no pair is to be found, and go on until nothing is left. What
// sees what, and the thinking ahead, is in sheet.ts.
import { choice, defineGame, div, flag, puzzleGame, refuse, rngOver, seededBy, type BotAsk, type Boards, type Puzzle, type Refusal, type Values } from '../../kit/rules/index.ts';
import { Lines, plan, rewritten } from './sheet.ts';

const options = {
  start: choice<'classic' | 'random'>('Digits', [['classic', '1 to 19'], ['random', 'Random']], 'classic', 'The numbers 1 to 19 without 10, digit by digit, or four rows by chance.'),
  diagonals: flag('Corner to corner', false, 'Pairs count on a slant, too.'),
  writes: choice('Write again', [[0, 'No limit'], [5, '5 times'], [3, '3 times']], 0, 'How often the digits left may be written once more below.'),
  size: choice('Sheet', [[5, '5 wide'], [7, '7 wide'], [9, '9 wide']], 9),
};
type O = Values<typeof options>;

export interface Sheet {
  cols: number;
  diagonals: boolean;
  /** How often the digits may be written again; 0 is as often as you like. */
  most: number;
  /** Every digit written, in order; a struck one is negative. */
  cells: number[];
  /** Where each writing began, the first at 0. */
  from: number[];
  /** What was struck since the last writing, two by two: a hint goes on with the way it had in mind. */
  since: number[];
  stopped: boolean;
}
export type Action =
  /** Two digits by their places, the one written first as `a`. */
  | { do: 'strike'; a: number; b: number }
  | { do: 'write' }
  /** Nothing goes any more, or nothing worth it: what is left is counted. */
  | { do: 'stop' };

const CLASSIC = [...'123456789111213141516171819'].map(Number);
const ROWS = 4;
/** The sheet is so many rows long. Without an end, someone who strikes without a plan would double it for ever. */
const LONGEST = 50;
/** Every start can be cleared with this many writings, or fewer. */
const ENOUGH = 3;
/** A digit left counts so much, and a writing 1: clearing the sheet comes first, and nobody writes it a hundred times. */
const EACH = 100;
/** Shared out over the digits on its sheet, this many ms make the pace of a computer player that others wait for. */
const HURRY = 15_000;

const open = (cells: readonly number[]): number[] => cells.map((digit) => Math.max(0, digit));
export const leftOn = ({ cells }: Pick<Sheet, 'cells'>): number => cells.reduce((sum, digit) => sum + (digit > 0 ? 1 : 0), 0);
export const written = ({ from }: Pick<Sheet, 'from'>): number => from.length - 1;
/** Why the digits cannot be written again, or null. */
export function noWriting(sheet: Sheet): 'spent' | 'full' | null {
  if (sheet.most && written(sheet) >= sheet.most) return 'spent';
  return sheet.cells.length + leftOn(sheet) > sheet.cols * LONGEST ? 'full' : null;
}
const strikes = ({ cells, cols, diagonals }: Sheet): Action[] => new Lines(open(cells), cols, diagonals).pairs().map(([a, b]) => ({ do: 'strike', a, b }));

const take: Puzzle<typeof options, Sheet, Action, Sheet> = {
  options,

  make({ start, diagonals, writes, size }: O, rng) {
    let cells = CLASSIC;
    // By chance, but one that can be cleared: digits that go together come in twos.
    while (start === 'random') {
      cells = [];
      while (cells.length < size * ROWS) {
        const digit = rng.roll(9);
        cells.push(digit, rng.chance(1, 2) ? digit : 10 - digit);
      }
      rng.shuffle(cells);
      if (!plan(cells, size, diagonals, ENOUGH, size * LONGEST, { tries: 160, keep: 10 }, rng).left) break;
    }
    return { cols: size, diagonals, most: writes, cells: [...cells], from: [0], since: [], stopped: false };
  },

  act(sheet, action, ctx): void | Refusal {
    const { cells, cols, diagonals } = sheet;
    if (action.do === 'write') {
      const why = noWriting(sheet);
      if (why) return refuse(why, why === 'spent' ? 'You have written the digits again as often as you may.' : 'There is no room left on the sheet.');
      const from = cells.length;
      sheet.from.push(from);
      sheet.cells = rewritten(cells);
      sheet.since = [];
      return ctx.note('deal', { from });
    }
    if (action.do === 'stop') {
      if (strikes(sheet).length) return refuse('pairs', 'There are still pairs to strike.');
      sheet.stopped = true;
      return ctx.note('mark');
    }
    const { a, b } = action;
    if (action.do !== 'strike' || !strikes(sheet).some((one) => one.do === 'strike' && one.a === a && one.b === b)) return refuse('pair', 'Those two do not go together.');
    cells[a] = -cells[a]!;
    cells[b] = -cells[b]!;
    sheet.since.push(a, b);
    ctx.note('capture', { a, b });
    // On a slant a struck row is still in between, so nothing is made of it.
    const rows = [...new Set([div(a, cols), div(b, cols)])].filter((row) => (row + 1) * cols <= cells.length && cells.slice(row * cols, (row + 1) * cols).every((digit) => digit < 0));
    if (rows.length && !diagonals) ctx.note('score', { rows });
  },
  actions(sheet) {
    const pairs = strikes(sheet);
    return [...pairs, ...(noWriting(sheet) ? [] : [{ do: 'write' } as const]), ...(pairs.length ? [] : [{ do: 'stop' } as const])];
  },
  state: (sheet) => (leftOn(sheet) === 0 ? 'solved' : sheet.stopped ? 'stuck' : null),
  stuck: 'Digits are left',

  view: (sheet) => sheet,
  progress: (sheet) => ({ done: sheet.cells.length - leftOn(sheet), of: sheet.cells.length }),
  score: (sheet) => leftOn(sheet) * EACH + written(sheet),
  lower: true,
  // Every writing counts and none is taken back, so a sheet never comes to less than it has now.
  best: written,

  /**
   * Easy strikes whatever it sees. The others play the sheet out in their heads
   * first: medium a few times and one writing ahead, hard many times and over all
   * the writings to come.
   */
  next(sheet, { level, moves, rng }: BotAsk<typeof options, Action>): Action | null {
    const { cells, cols, diagonals, most } = sheet;
    const all = moves ?? take.actions(sheet)!;
    const pairs = all.filter((one) => one.do === 'strike');
    const mayWrite = !noWriting(sheet);
    if (level < 3) {
      // Where nobody goes on: a sheet that has grown too long, or one that writing again does nothing for.
      const helps = () => leftOn(sheet) <= cols * [4, 6][level - 1]! && new Lines(rewritten(open(cells)), cols, diagonals).pairs().length > 0;
      if (!pairs.length) return mayWrite && helps() ? { do: 'write' } : { do: 'stop' };
      if (level === 1) return rng.pick(pairs);
    }
    if (level === 2) {
      const [a, b] = plan(open(cells), cols, diagonals, mayWrite ? 1 : 0, cols * LONGEST, { tries: 40, keep: 4 }, rng).strikes[0]!;
      return { do: 'strike', a, b };
    }
    const way = (digits: number[]) => {
      const ahead = mayWrite ? Math.min(most ? most - written(sheet) : 6, 6) : 0;
      // The same digits give the same way, so that one hint follows from another.
      return plan(digits, cols, diagonals, ahead, cols * LONGEST, { tries: 1500, keep: 20 }, rngOver(seededBy(digits.join(''))));
    };
    const digits = open(cells);
    let found = way(digits.map((digit, at) => (sheet.since.includes(at) ? -cells[at]! : digit)));
    const done = found.strikes.filter(([a, b]) => !digits[a] && !digits[b]);
    // The player went another way since the last writing: from here, then.
    if (done.length * 2 !== sheet.since.length) found = way(digits);
    const pair = found.strikes.find(([a, b]) => digits[a] && digits[b]);
    return pair ? { do: 'strike', a: pair[0], b: pair[1] } : { do: found.writes ? 'write' : 'stop' };
  },
  pace(sheet, level, _seat, late) {
    const calm = div([4600, 3200, 2200][level - 1]! * (70 + ((leftOn(sheet) * 37) % 61)), 100);
    // Whoever is done waits for those who can still do better, so they hurry: the longer the sheet has grown, the more.
    return late ? Math.min(div(calm, 4), div(HURRY, sheet.cells.length)) : calm;
  },

  say(before, action) {
    if (action.do === 'strike') return `${before.cells[action.a]} and ${before.cells[action.b]}`;
    return action.do === 'write' ? `${leftOn(before)} written again` : 'stopped';
  },
  daily: { options: { start: 'random' }, best: 'lowest' },
};

const base = puzzleGame(take);
export const game = defineGame({
  ...base,
  over(state: Boards<Sheet>) {
    const over = base.over(state);
    if (!over) return over;
    if (!state.shared) {
      if (state.done.length) return over;
      // To the kit nobody has won what nobody solved. Here fewer digits left are still the better score.
      const lowest = Math.min(...over.scores!);
      return { ...over, winners: over.scores!.flatMap((score, seat) => (score === lowest ? [seat] : [])), reason: 'Nobody cleared the sheet, and the lowest score wins' };
    }
    const left = leftOn(state.boards[0]!);
    const wrote = written(state.boards[0]!);
    // The page says it as it is, under "Solved": where a game counts points, it adds no time.
    const cleared = wrote ? `Cleared, written again ${['once', 'twice'][wrote - 1] ?? `${wrote} times`}` : 'Cleared without writing again';
    return { ...over, reason: left ? `${left} ${left === 1 ? 'digit' : 'digits'} left` : cleared };
  },
  // On a sheet of your own, what you strike is your own business.
  say: (before, seat, action) => (before.shared ? base.say(before, seat, action) : ''),
});
