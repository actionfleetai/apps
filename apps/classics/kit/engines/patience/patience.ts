// Makes a game for the table out of a kind of patience and the values of one
// game: the deal, what the player may see, giving up, hints, the computer
// player, races, and deals that are known to be won. README.md says how.
import { cardOf, flag, HEARTS, puzzleGame, refuse, rngOver, seededBy, SPADES } from '../../rules/index.ts';
import type { Boards, Card, Game, Option, Puzzle, PuzzleView, Rng, Specs, Values } from '../../rules/index.ts';
import { draws, isCell, isHome, type Ground, type Kind, type Pack, type Step } from './kind.ts';
import { ahead, hope, markOf, solve } from './search.ts';

export type Move = Step | { give: true };
export type Seen<B> = PuzzleView<B>;

/** One game. */
export interface Patience<O extends Specs, H extends Pack, B extends Ground<H>> {
  kind: Kind<H, B>;
  options: O;
  /** The options as the kind's own values. */
  how(options: Values<O>): H;
  check?(options: Values<O>): string | null;
  /** What this game does with the cards once they are dealt, before play begins. Changes the board. */
  dealt?(board: B, options: Values<O>): void;
  /** With the option `winnable`: which deals are known to be won with these options, as winnable.mjs writes it. */
  known?(options: Values<O>): string | undefined;
  /** Points, where they decide a race. Without them the first to win does, or else the most cards home. */
  points?(board: B): number;
  /** The fewest points are best. */
  lower?: boolean;
  /** No card of it is ever face down. */
  open?: boolean;
  /** The better computer players deal the cards they cannot see at random, a few times, and look for a way through each: for games with a stock that is gone through once or twice, where a wrong draw costs the game. */
  guesses?: boolean;
  /** The medium computer player goes by the kind's `plan` too, and looks at this many boards; the hard one does so even with every card known, if it finds no way to win. */
  plans?: number;
  /** The hard computer player tries every step in a few such deals, and takes the one that leads furthest: for a stock that is gone through once under few steps to choose from. */
  weighs?(options: Values<O>): boolean;
  daily?: Puzzle<O, B, Move, B>['daily'];
}

/** The option for deals that can be won. Name it `winnable`. */
export const winnable: Option<boolean> = flag('Can be won', false, 'Only deals that are known to have a way to win.');

/** After this many steps that nothing came of, all that is left is to take back or to give up: so it always ends. */
const IDLE = 160;
/** Boards a hint, or a hard computer player, looks at: about 60 ms. */
const LOOKS = 8000;
/** The same by level for a game without any card face down, where most deals can be won: a medium player has to look ahead too, or it is stuck after ten steps. */
const OPEN = [0, 200, 16_000];
/** Boards a hard computer player looks at where cards are face down. */
const RUNS = 1500;

// ---------- the deal ----------

/** The cards in order, before they are shuffled. */
export function cardsOf({ decks, suits, jokers }: Pack): Card[] {
  const kinds = suits === 1 ? [SPADES] : suits === 2 ? [HEARTS, SPADES] : [0, 1, 2, 3];
  const cards: Card[] = [];
  for (let copy = 0; copy < (decks * 4) / kinds.length; copy++) for (const suit of kinds) for (let rank = 0; rank < 13; rank++) cards.push(cardOf(suit, rank, copy));
  for (let n = 0; n < jokers; n++) cards.push(52 + n);
  return cards;
}
/** Deal number `n`: always the same. */
export const numbered = (how: Pack, n: number): Card[] => rngOver(seededBy(`deal ${n}`)).shuffle(cardsOf(how));

/** One of the known deals. `known` has a bit for each number, four to a letter. Suits change places, so that each number is eight deals. */
function knownDeal(how: Pack, known: string, rng: Rng): Card[] {
  const all = known.length * 4;
  let n = rng.below(all);
  while (!((parseInt(known[n >> 2]!, 16) >> (n & 3)) & 1)) n = (n + 1) % all;
  const way = how.suits === 4 ? rng.below(8) : 0;
  return numbered(how, n).map((card) => {
    const face = card & 63;
    if (face >= 52) return card;
    let suit = (face / 13) | 0;
    // Black for black, red for red, then black for red: what fits still fits.
    if (suit % 3 === 0 ? way & 1 : way & 2) suit = 3 - suit;
    if (way & 4) suit ^= 1;
    return cardOf(suit, face % 13, card >> 6);
  });
}

/** A new board. `number` asks for one deal. */
export function deal<O extends Specs, H extends Pack, B extends Ground<H>>(game: Patience<O, H, B>, options: Values<O>, rng: Rng, number?: number): B {
  const { kind } = game;
  const how = game.how(options);
  const known = (options as { winnable?: boolean }).winnable ? game.known?.(options) : undefined;
  const board = kind.lay(how, number !== undefined ? numbered(how, number) : known ? knownDeal(how, known, rng) : rng.shuffle(cardsOf(how)));
  game.dealt?.(board, options);
  board.best = kind.gain(board);
  board.been = [markOf(kind, hide(kind, board))];
  return board;
}

// ---------- what a player may know ----------

/** Each card face down becomes `~id`, which is below zero, and the pack no longer says which card that is. */
export function hide<H extends Pack, B extends Ground<H>>(kind: Kind<H, B>, board: B): B {
  const pack = [...board.pack];
  const seen = kind.veil(board, (card) => {
    const id = board.pack.indexOf(card);
    pack[id] = -1;
    return ~id;
  });
  return { ...seen, pack };
}

/** The board that a player sees, with the cards that are not known dealt at random. */
function guess<H extends Pack, B extends Ground<H>>(kind: Kind<H, B>, seen: B, rng: Rng): B {
  const known = new Set(seen.pack);
  const rest = rng.shuffle(cardsOf(seen.how).filter((card) => !known.has(card)));
  const pack = seen.pack.map((card) => (card < 0 ? rest.pop()! : card));
  return { ...kind.veil(seen, (id) => (id < 0 ? pack[~id]! : id)), pack };
}
/** What most ways through begin with, for a few guesses at the cards that are not known. It never leads back to where it was. */
function foresee<H extends Pack, B extends Ground<H>>(kind: Kind<H, B>, seen: B, steps: Step[], times: number, rng: Rng): Step | null {
  const votes = steps.map((step): number => (draws(step) || !seen.been.includes(markOf(kind, kind.after(seen, step))) ? 0 : -99));
  for (let n = 0; n < times; n++) {
    const { won, path } = solve(kind, guess(kind, seen, rng), LOOKS / 4);
    const first = path[0] && steps.findIndex((step) => same(step, path[0]!));
    if (first !== undefined && first >= 0) votes[first]! += won ? 3 : 1;
  }
  const most = Math.max(...votes);
  return most > 0 ? steps[votes.indexOf(most)]! : null;
}

/** Boards in all, and for one step in one deal; the most deals; and what a way to win is worth, against what `cost` says of a table. */
const TRY = { all: 7000, each: 400, deals: 12, won: 1000 };
/** The step after which a search gets furthest, over some guesses at the cards that are not known. It never leads back to where it was. */
function furthest<H extends Pack, B extends Ground<H>>(kind: Kind<H, B>, seen: B, steps: Step[], rng: Rng): Step | null {
  const some = steps.filter((step) => draws(step) || (!isHome(step.from) && !seen.been.includes(markOf(kind, kind.after(seen, step)))));
  if (some.length < 2) return some[0] ?? null;
  const worth = some.map(() => 0);
  for (let deals = 0, left = TRY.all; deals < TRY.deals && left > 0; deals++) {
    const board = guess(kind, seen, rng);
    some.forEach((step, k) => {
      const next = kind.after(board, step);
      const { won, path, spent } = solve(kind, next, TRY.each);
      left -= spent;
      worth[k]! += won ? TRY.won : -kind.cost(path.reduce((on, one) => kind.after(on, one), next));
    });
  }
  return some[worth.indexOf(Math.max(...worth))]!;
}

// ---------- the game ----------

const same = (a: Step, b: Step): boolean => a.from === b.from && a.to === b.to && a.n === b.n;

/** For a game that does more with it, such as several deals in a row. `patience` is this, made ready for the table. */
export function puzzleOf<O extends Specs, H extends Pack, B extends Ground<H>>(game: Patience<O, H, B>): Puzzle<O, B, Move, B> {
  const { kind } = game;
  const actions = (board: B): Move[] => {
    if (board.gave || kind.won(board)) return [];
    if (board.idle >= IDLE) return [{ give: true }];
    const steps = kind.steps(board);
    // With more to do than this it is not worth the time to ask. To put a card aside does nothing by itself.
    const few = steps.filter(({ from, to }) => !isHome(from) && !isCell(to)).length <= 8;
    return few && !hope(kind, board) ? [...steps, { give: true }] : steps;
  };
  return {
    options: game.options,
    check: (options) => game.check?.(options) ?? ((options as { winnable?: boolean }).winnable && !game.known?.(options) ? 'No deals are known that can be won with these rules. Leave out “Can be won”.' : null),
    make: (options, rng) => deal(game, options, rng),
    act(board, move, ctx) {
      if ('give' in move) {
        if (move.give !== true || !actions(board).some((one) => 'give' in one)) return refuse('give', 'There is still something to try.');
        board.gave = true;
        return;
      }
      if (board.idle >= IDLE || !kind.steps(board).some((one) => same(one, move))) return refuse('step', 'That does not go there.');
      const next = kind.after(board, move, ctx.note);
      Object.assign(board, next, kind.finish?.(next, ctx.note));
      const gain = kind.gain(board);
      const mark = markOf(kind, hide(kind, board));
      if (gain > board.best) Object.assign(board, { best: gain, idle: 0, been: [mark] });
      else {
        board.idle++;
        if (!board.been.includes(mark)) board.been = [...board.been, mark];
      }
    },
    actions,
    state: (board) => (kind.won(board) ? 'solved' : board.gave ? 'stuck' : null),
    view: (board, over) => (over ? board : hide(kind, board)),
    progress: kind.done,
    score: game.points ?? ((board) => kind.done(board).done),
    ...(game.lower && { lower: true }),
    next(seen, { level, moves, rng, options }) {
      const steps = moves!.filter((move): move is Step => !('give' in move));
      if (steps.length < moves!.length) return { give: true };
      if (level < 3 && rng.chance(1, level === 1 ? 3 : 10)) return rng.pick(steps);
      // Where only the stock is hidden and going through it costs nothing, it is looked at first. A row that is dealt cannot be put back.
      const unseen = seen.pack.filter((card) => card < 0).length;
      const { passes, draw } = seen.how as { passes?: number; draw?: number | 'row' };
      if (level === 3 && unseen && unseen === seen.stock.length && passes === 0 && draw !== 'row') return steps.find(draws) ?? steps[0]!;
      // Nothing is hidden, so there is a way to look for.
      const far = game.open ? OPEN[level - 1]! : level === 3 ? LOOKS : 0;
      if (far && !seen.pack.includes(-1)) {
        const { won, path } = solve(kind, seen, far);
        const first = path[0] ?? steps[0]!;
        const step = won || !game.plans ? null : kind.plan?.(seen, RUNS);
        if (step) return step;
        if (!won || !draws(first) || seen.idle < 8) return first;
        // Each time it may find another way that begins by drawing on, and so never play a card: one that can be played now, and still wins, goes first.
        return steps.find((step) => {
          const next = kind.after(seen, step);
          return !draws(step) && kind.gain(next) > seen.best && solve(kind, next, LOOKS / 4).won;
        }) ?? first;
      }
      const looks = level === 3 ? RUNS : level === 2 ? game.plans : 0;
      if (looks) {
        const step = kind.plan?.(seen, looks);
        if (step) return step;
      }
      if (level === 3 && game.weighs?.(options)) {
        const step = furthest(kind, seen, steps, rng);
        if (step) return step;
      }
      if (game.guesses && level > 1 && seen.idle < 60) {
        const step = foresee(kind, seen, steps, level === 3 ? 4 : 1, rng);
        if (step) return step;
      }
      if (level === 3 && (seen.idle > 24 || !steps.some(draws))) {
        const step = ahead(kind, seen, 80);
        if (step) return step;
      }
      // The best that does not lead back to where it was.
      return steps.find((step) => draws(step) || !seen.been.includes(markOf(kind, kind.after(seen, step)))) ?? steps[0]!;
    },
    // Where points decide, nobody has to wait long for the rest once one has finished.
    pace: (_board, level, _seat, hurry) => (game.points && hurry ? 400 : [3000, 2000, 1200][level - 1]!),
    say: (before, move) => ('give' in move ? 'Gave up' : kind.say(before, move)),
    stuck: 'No moves left',
    // For the tests: the cards face down change places with one another.
    ...(!game.open && {
      redeal(board: B, rng: Rng) {
        const ids: number[] = [];
        kind.veil(board, (card) => (ids.push(board.pack.indexOf(card)), card));
        const pack = [...board.pack];
        rng.shuffle([...ids]).forEach((id, n) => (pack[ids[n]!] = board.pack[id]!));
        return { ...kind.veil(board, (card) => pack[board.pack.indexOf(card)]!), pack };
      },
    }),
    ...(game.daily && { daily: game.daily }),
  };
}

/** The game for the table. */
export function patience<O extends Specs, H extends Pack, B extends Ground<H>>(rules: Patience<O, H, B>): Game<any, Boards<B>, Move, Seen<B>> {
  const game = puzzleGame(puzzleOf(rules));
  if (rules.points) return game;
  return {
    ...game,
    // Whoever wins first has won the race: nobody can do better.
    over: (state) => (state.shared || !state.done.length ? game.over(state) : { winners: [state.done[0]!], reason: rules.kind.end, scores: state.boards.map((board) => rules.kind.done(board).done) }),
  };
}
