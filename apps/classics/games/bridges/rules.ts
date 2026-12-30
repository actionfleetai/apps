// Bridges, the puzzle from Japan also called hashi: join all islands, each by as
// many bridges as it says. The reasoning is in logic.ts, the making of puzzles
// in make.ts; here is what a player may do.
import { choice, copy, defineGame, div, flag, puzzleGame, refuse, type Puzzle, type Refusal, type Values } from '../../kit/rules/index.ts';
import { LEVEL, remember } from '../../kit/engines/grids/rules.ts';
import { apart, seaOf, solve, step, type Sea, type Step } from './logic.ts';
import { make, type Size } from './make.ts';

const SIZES = {
  '7x7': { cols: 7, rows: 7, islands: 14 },
  '9x9': { cols: 9, rows: 9, islands: 24 },
  '7x10': { cols: 7, rows: 10, islands: 21 },
  '13x13': { cols: 13, rows: 13, islands: 46 },
} satisfies Record<string, Size>;

const options = {
  size: choice<keyof typeof SIZES>('Sea', [['7x7', '7 × 7'], ['9x9', '9 × 9'], ['7x10', '7 × 10'], ['13x13', '13 × 13']], '9x9', '7 × 10 fills a phone held upright.'),
  level: LEVEL,
  check: flag('Check', true, 'A button that marks every bridge which is not in the answer.'),
};
type O = Values<typeof options>;

export interface Board {
  cols: number;
  rows: number;
  check: boolean;
  /** The cell of each island, row by row, and how many bridges it needs. */
  cells: number[];
  needs: number[];
  /** Bridges on each link of `seaOf`: in the answer, and now. */
  answer: number[];
  counts: number[];
  /** Links with too many when the player last asked. */
  found: number[];
  /** For taking back: who it was, then each link that changed and what was on it. */
  past: number[][];
}
/** Why a hint is sure, for the page to show. */
export type Why = Pick<Step, 'islands' | 'no' | 'hard' | 'kind'> & { rule: Step['rule'] | 'wrong' };
export type Action =
  /** So many bridges on this link from now on. `why` comes with a hint. */
  | { do: 'bridge'; link: number; count: number; why?: Why }
  /** Takes every bridge away. */
  | { do: 'clear' }
  | { do: 'check' }
  | { do: 'back' };

/** What a player sees. */
export interface Chart {
  cols: number;
  rows: number;
  check: boolean;
  cells: number[];
  needs: number[];
  /** Two islands with only water between them: the left or upper one first. */
  links: { a: number; b: number; down: boolean }[];
  counts: number[];
  /** Links that a bridge lies across. */
  crossed: number[];
  /** Bridges now on each island. */
  has: number[];
  /** Groups that have all their bridges, and are not joined to the rest. */
  apart: number[][];
  /** Links known to have too many. */
  wrong: number[];
  /** The seats that can take something back. */
  back: number[];
  /** Once it is over for everyone. */
  answer: number[] | null;
}

const hasOf = ({ of }: Sea, counts: number[]): number[] => of.map((links) => links.reduce((all, link) => all + counts[link]!, 0));
const seaFor = ({ cols, cells, needs }: Pick<Board, 'cols' | 'cells' | 'needs'>): Sea => seaOf(cols, cells, needs);
const blocked = (sea: Sea, counts: number[], link: number): boolean => sea.cross[link]!.some((crossed) => counts[crossed]! > 0);

/** Takes back the last change by this seat that can be. False if there is none. */
function takeBack(board: Board, sea: Sea, seat: number): boolean {
  for (;;) {
    const n = board.past.map(([who]) => who).lastIndexOf(seat);
    if (n < 0) return false;
    const [change] = board.past.splice(n, 1) as [number[]];
    let done = false;
    for (let k = 1; k < change.length; k += 2) {
      const [link, was] = [change[k]!, change[k + 1]!];
      // What someone else built there since stays, and so does a bridge of theirs across it.
      const since = board.past.slice(n).some((one) => one.some((other, at) => at % 2 === 1 && other === link));
      if (since || board.counts[link] === was || (was && blocked(sea, board.counts, link))) continue;
      board.counts[link] = was;
      board.found = board.found.filter((one) => one !== link);
      done = true;
    }
    if (done) return true;
  }
}

const bridges: Puzzle<typeof options, Board, Action, Chart> = {
  options,

  make({ size, level, check }: O, rng) {
    const { cells, needs, answer } = make(SIZES[size], level, rng);
    return { cols: SIZES[size].cols, rows: SIZES[size].rows, check, cells, needs, answer, counts: answer.map(() => 0), found: [], past: [] };
  },

  act(board, action, ctx, seat = 0): void | Refusal {
    const { counts, answer } = board;
    const sea = seaFor(board);
    if (action.do === 'back') return takeBack(board, sea, seat) ? ctx.note('undo') : refuse('back', 'There is nothing of yours to take back.');
    if (action.do === 'check') {
      if (!board.check) return refuse('check', 'There is no check in this one.');
      board.found = counts.flatMap((count, link) => (count > answer[link]! ? [link] : []));
      return ctx.note(board.found.length ? 'wrong' : 'right');
    }
    if (action.do === 'clear') {
      const change = counts.flatMap((count, link) => (count ? [link, count] : []));
      if (!change.length) return refuse('clear', 'There is no bridge yet.');
      remember(board.past, [seat, ...change]);
      counts.fill(0);
      board.found = [];
      return ctx.note('fade');
    }
    if (action.do !== 'bridge') return refuse('action', 'That is not something to do here.');
    const { link, count } = action;
    if (!Number.isInteger(link) || !sea.links[link]) return refuse('link', 'Those two islands do not face each other.');
    if (count !== 0 && count !== 1 && count !== 2) return refuse('count', 'Two bridges at most join the same islands.');
    if (count === counts[link]) return refuse('same', 'It is like that already.');
    if (count && blocked(sea, counts, link)) return refuse('cross', 'Bridges cannot cross.');
    const more = count > counts[link]!;
    const before = hasOf(sea, counts);
    remember(board.past, [seat, link, counts[link]!]);
    counts[link] = count;
    board.found = board.found.filter((one) => one !== link);
    const after = hasOf(sea, counts);
    const { a, b } = sea.links[link]!;
    const ends = [a, b];
    ctx.note(more ? 'place' : 'fade', { link });
    const full = ends.filter((island) => after[island] === sea.needs[island]);
    if (full.length) ctx.note('full', { islands: full });
    if (more && ends.some((island) => after[island]! > sea.needs[island]! && before[island]! <= sea.needs[island]!)) ctx.note('wrong');
  },
  // Building and taking away can go on for ever: there is no list of what gets anywhere.
  actions: () => null,

  /** By the rules, not by the answer: they come to the same. */
  state(board) {
    const sea = seaFor(board);
    return hasOf(sea, board.counts).every((has, island) => has === sea.needs[island]) && !apart(sea, board.counts).length ? 'solved' : null;
  },

  view(board, over = false) {
    const { cols, rows, check, cells, needs, counts, answer, found, past } = board;
    const sea = seaFor(board);
    return {
      cols, rows, check, cells, needs, links: sea.links, counts,
      crossed: sea.links.flatMap((_, link) => (blocked(sea, counts, link) ? [link] : [])),
      has: hasOf(sea, counts), apart: apart(sea, counts), wrong: found,
      back: [...new Set(past.map(([seat]) => seat!))].filter((seat) => takeBack(copy(board), sea, seat)).sort(), answer: over ? answer : null,
    };
  },
  progress(board) {
    const has = hasOf(seaFor(board), board.counts);
    return { done: has.filter((one, island) => one === board.needs[island]).length, of: has.length };
  },

  /** Reasons as a player does, a mistake first. `why` says what there was to see. */
  next(chart) {
    const { counts } = chart;
    const sea = seaFor(chart);
    const answer = solve(sea, 3).lo;
    const slip = counts.findIndex((count, link) => count > answer[link]!);
    if (slip >= 0) return { do: 'bridge', link: slip, count: answer[slip]!, why: { rule: 'wrong', islands: [], no: [], hard: 1 } };
    const found = step(sea, counts);
    if (!found) return null;
    const { link, count, ...why } = found;
    return { do: 'bridge', link, count, why };
  },
  /** Some bridges jump out and some take a while: by what there is to see, never quite the same. */
  pace(board, level) {
    const { counts, answer } = board;
    const found = counts.some((count, link) => count > answer[link]!) ? null : step(seaFor(board), counts);
    const seconds = [12, 7, 4][level - 1]!;
    const percent = [100, 220, 380][(found?.hard ?? 1) - 1]!;
    const built = counts.reduce((all, count) => all + count, 0);
    return div(seconds * percent * (60 + ((built * 37 + (found?.link ?? 0) * 11) % 81)), 10);
  },

  say(before, action) {
    if (action.do === 'back') return 'took one back';
    if (action.do === 'clear') return 'cleared all';
    if (action.do === 'check') return 'checked';
    const { a, b } = seaFor(before).links[action.link]!;
    return `${before.needs[a]} to ${before.needs[b]}: ${['cleared', 'one bridge', 'two bridges'][action.count]}`;
  },
  // The board takes back by itself: in a race too, and with others only what is yours.
  undo: false,
  daily: { options: { check: false }, best: 'fastest' },
};

export const game = defineGame(puzzleGame(bridges));
