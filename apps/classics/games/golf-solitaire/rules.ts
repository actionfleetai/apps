// Golf: seven columns, and each card that goes onto the waste is one up or one
// down from the card there. What is left counts, and the fewest win. A round is
// 1, 9 or 18 deals on the patience engine, one after another: its holes.
import { choice, puzzleGame, rank, refuse, type Boards, type Card, type Game, type Puzzle, type PuzzleView } from '../../kit/rules/index.ts';
import { CLEARING, clearing, spread, type Board, type Clearing } from '../../kit/engines/patience/clearing.ts';
import type { Step } from '../../kit/engines/patience/kind.ts';
import { deal, puzzleOf, winnable, type Patience } from '../../kit/engines/patience/patience.ts';
import { think } from './bot.ts';
import { known } from './deals.ts';
import { holeOver, inWords, signed, strokes, toPar, total } from './score.ts';

const options = {
  holes: choice('Holes', [[1, '1'], [9, '9'], [18, '18']], 1, 'Each hole is a new deal. The round is all of them together.'),
  king: choice('On a king', [['queen', 'Queens'], ['none', 'Nothing'], ['corner', 'Queens and aces']], 'queen', 'With aces the ranks turn the corner: king and ace go on each other.'),
  layout: choice('Columns', [['seven', '7 of 5'], ['eight', '8 of 6']], 'seven', 'Eight columns take two packs, and more thought.'),
  jokers: choice('Jokers', [[0, 'None'], [2, 'Two']], 0, 'A joker goes on any card, and any card goes on a joker.'),
  winnable,
};
type Options = typeof options;

/** Of two packs only 28 cards go in the stock: with all of them every deal would be cleared. */
const LAYOUTS = { seven: { across: 7, deep: 5, decks: 1, stock: 18 }, eight: { across: 8, deep: 6, decks: 2, stock: 28 } };

export const rules: Patience<Options, Clearing, Board> = {
  kind: CLEARING,
  options,
  how({ king, layout, jokers }) {
    const { across, deep, decks, stock } = LAYOUTS[layout as keyof typeof LAYOUTS];
    const row = Array.from({ length: across }, (_, n) => 2 * n);
    return clearing({ places: spread(Array.from({ length: deep }, () => row)), decks, stock, jokers, kings: king === 'none', wrap: king === 'corner' });
  },
  known: ({ king, layout, jokers }) => known[`${layout}-${king}-${jokers}`],
};

/** One player's round. */
export interface Round {
  /** The deal being played. */
  hole: Board;
  /** The packs of the holes to come, the next one last. */
  ahead: Card[][];
  /** What each finished hole cost. */
  card: number[];
  holes: number;
  /** For each hole. */
  par: number;
}
/** The holes to come are not told. */
export type SeenRound = Omit<Round, 'ahead'>;
/** To the next hole, or the end of the round. */
export type Move = Step | { next: true };
export type Seen = PuzzleView<SeenRound>;

const one = puzzleOf(rules);
/** What a good player leaves on average. */
const PAR = { none: 7, queen: 5, corner: 3 };

const golf: Puzzle<Options, Round, Move, SeenRound> = {
  options,
  check: one.check!,
  make(options, rng) {
    // Of the deals known to be won there are few, and one of them would soon come again in other suits, which change nothing here.
    const deals = new Map<string, Board>();
    while (deals.size < options.holes) {
      const board = deal(rules, options, rng);
      const ranks = board.pack.map(rank).join();
      if (!deals.has(ranks)) deals.set(ranks, board);
    }
    const [hole, ...rest] = deals.values();
    return { hole: hole!, ahead: rest.map((board) => board.pack).reverse(), card: [], holes: options.holes, par: PAR[options.king as keyof typeof PAR] - options.jokers };
  },
  act(round, move, ctx) {
    const { hole, card } = round;
    if (!('next' in move)) {
      if (holeOver(hole)) return refuse('hole', 'This hole is finished.');
      const said = one.act(hole, move, ctx);
      if (!said && holeOver(hole)) ctx.note(strokes(hole) <= round.par ? 'score' : 'thud', { hole: card.length });
      return said;
    }
    if (move.next !== true || !holeOver(hole)) return refuse('next', 'There is still a card to play.');
    card.push(strokes(hole));
    const pack = round.ahead.pop();
    if (!pack) return;
    round.hole = CLEARING.lay(hole.how, pack);
    ctx.note('deal');
  },
  actions: ({ hole, card, holes }) => (card.length === holes ? [] : holeOver(hole) ? [{ next: true }] : CLEARING.steps(hole)),
  state: ({ card, holes }) => (card.length === holes ? 'solved' : null),
  view: ({ ahead: _, ...round }, over) => ({ ...round, hole: one.view(round.hole, over) }),
  /** Cards off the columns in the whole round: whoever races another sees which hole they play. */
  progress({ hole, card, holes }) {
    const of = hole.how.places.length;
    // A hole that is cleared is not finished before the player goes on.
    return { done: card.length === holes ? holes * of : card.length * of + Math.min(of - 1, hole.cards.filter((one) => one === null).length), of: holes * of };
  },
  score: ({ card }) => total(card),
  lower: true,
  next(round, ask) {
    const steps = ask.moves!.filter((move): move is Step => !('next' in move));
    if (!steps.length) return { next: true };
    return ask.level === 3 ? think(round.hole, steps, ask.hint ? undefined : ask.rng) : (one.next(round.hole, { ...ask, moves: steps } as never) as Step);
  },
  say: ({ hole }, move) => ('next' in move ? `Hole: ${signed(strokes(hole))}` : CLEARING.say(hole, move)),
  redeal(round, rng) {
    round.hole = one.redeal!(round.hole, rng);
    for (const pack of round.ahead) rng.shuffle(pack);
    return round;
  },
  daily: { options: { holes: 9 }, best: 'lowest' },
};

const table = puzzleGame(golf);
export const game: Game<any, Boards<Round>, Move, Seen> = {
  ...table,
  over(state) {
    if (state.done.length < (state.shared ? 1 : state.seats)) return null;
    const totals = state.boards.map(({ card }) => total(card));
    const best = Math.min(...totals);
    const { holes, par } = state.boards[0]!;
    const scores = Array.from({ length: state.seats }, (_, seat) => totals[state.shared ? 0 : seat]!);
    // Whoever plays alone, or all on one board, plays against par.
    const winners = scores.flatMap((score, seat) => (state.shared ? best <= holes * par : score === best) ? [seat] : []);
    return { winners, reason: `${state.shared ? (holes === 1 ? inWords(best) : `${signed(best)} for the round`) : `The lowest score is ${signed(best)}`}, ${toPar(best - holes * par)}`, scores };
  },
  // Nobody waits for the computer players once they are behind.
  pace(state, seat, level) {
    if (state.done.length) return 120;
    const holes = state.boards.map(({ card }) => card.length);
    return holes[seat]! < Math.max(...holes) ? 350 : [1900, 1500, 1200][level - 1]!;
  },
};
