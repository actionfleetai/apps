// The crossword game with lettered tiles: lay a word across those on the board
// and count its letters and its squares. What a play scores is in board.ts, and
// the computer player in player.ts.
import { after, choice, defineGame, range, refuse, type PlayCtx, type Refusal, type Result, type Values } from '../../kit/rules/index.ts';
import { dictionary } from '../../kit/words/index.ts';
import { bagOf, bonuses, read, sum, type Laid, type Layout, type Word } from './board.ts';
import { choose } from './player.ts';

const options = {
  size: choice('Board', [[15, '15 × 15'], [11, '11 × 11']], 15, 'The small board has a small bag.'),
  rack: choice('Letters on a rack', [[7, '7'], [8, '8']], 7, 'Laying a full rack in one turn adds 50 points.'),
  layout: choice('Bonus squares', [['classic', 'Classic'], ['open', 'Many'], ['plain', 'None']], 'classic'),
  words: choice('Word check', [['refuse', 'Always'], ['challenge', 'By challenge']], 'refuse', 'Always: only words in the list can be played. By challenge: any letters can, and the next player may challenge them.'),
  blanks: range('Blanks', 0, 2, 2, 'A blank stands for any letter and counts nothing.'),
  goal: choice('Play alone', [[0, 'No'], [250, 'For 250'], [400, 'For 400'], [550, 'For 550'], [700, 'For 700']], 0, 'One player and a goal in points. On the small board 250 is enough.'),
};
export type Options = Values<typeof options>;

export type Move =
  | { do: 'play'; laid: Laid[] }
  /** Puts letters back in the bag and draws as many. A blank is `?`. */
  | { do: 'swap'; letters: string }
  /** Alone, it ends the game. */
  | { do: 'pass' }
  /** Says that a word just laid is not in the list. */
  | { do: 'challenge' }
  /** Lets the last word stand, when nothing else is left to do. */
  | { do: 'accept' };

/** What the last turn did. */
export type Turn =
  | { did: 'play'; seat: number; cells: number[]; words: Word[]; score: number; whole: boolean }
  | { did: 'swap'; seat: number; many: number }
  | { did: 'pass'; seat: number }
  /** `wrong` are the words that are not in the list; none, and the challenger loses the turn. */
  | { did: 'challenge'; seat: number; of: number; words: string[]; wrong: string[]; score: number };

export interface End {
  why: 'out' | 'dry' | 'stop';
  /** Who laid their last letter, or -1. */
  out: number;
  /** The points before the letters that were left. */
  before: number[];
}
export interface State {
  o: Options;
  /** Row by row: '', a small letter, or a capital where a blank stands for it. */
  cells: string[];
  /** Letters by seat, a blank as `?`. */
  racks: string[];
  /** Letters are drawn from its end. */
  bag: string;
  scores: number[];
  turn: number;
  /** Turns in a row that laid no letter. */
  dry: number;
  last: Turn | null;
  /** The last play may still be challenged: the rack and the dry turns to go back to. Its player draws once it stands. */
  open: { rack: string; dry: number } | null;
  end: End | null;
}
export interface View extends Omit<State, 'racks' | 'bag' | 'open'> {
  /** Your letters; '' for someone watching. */
  rack: string;
  /** How many letters each seat has. */
  counts: number[];
  /** How many letters are in the bag. */
  bag: number;
  maySwap: boolean;
  open: boolean;
  /** Whoever is to play can only challenge the last word or let it stand. */
  final: boolean;
  /** Everyone's last letters, once it is over. */
  racks: string[] | null;
}

/** The letters without some of them, or null when they are not all there. */
function without(letters: string, some: Iterable<string>): string | null {
  for (const one of some) {
    if (!letters.includes(one)) return null;
    letters = letters.replace(one, '');
  }
  return letters;
}
/** After this many turns in a row without a word laid it is over: two rounds; alone, three swaps. */
export const dryEnd = (seats: number): number => (seats === 1 ? 3 : 2 * seats);

function fill(state: State, seat: number, ctx: PlayCtx): void {
  const many = Math.min(state.o.rack - state.racks[seat]!.length, state.bag.length);
  if (!many) return;
  state.racks[seat] += state.bag.slice(-many);
  state.bag = state.bag.slice(0, -many);
  ctx.note('draw', { many }, [seat]);
}
/** Whether whoever played last has laid their last letter, and only a challenge can bring it back. */
const isFinal = (state: State): boolean => state.open !== null && state.last?.did === 'play' && !state.racks[state.last.seat] && !state.bag;

/** A swap needs a whole rack in the bag, once whoever laid the last word has drawn. */
const maySwap = (state: State): boolean => {
  const due = state.open && state.last ? state.o.rack - state.racks[state.last.seat]!.length : 0;
  return state.bag.length - due >= state.o.rack;
};

/** The last word stands: whoever laid it draws. */
function settle(state: State, ctx: PlayCtx): void {
  if (!state.open || state.last?.did !== 'play') return;
  state.open = null;
  fill(state, state.last.seat, ctx);
}

/** Whoever goes out gets what the others have left, and the others lose theirs. */
function finish(state: State, why: End['why'], out: number): void {
  state.end = { why, out, before: [...state.scores] };
  let all = 0;
  state.racks.forEach((rack, seat) => {
    state.scores[seat]! -= sum(rack);
    all += sum(rack);
  });
  if (out >= 0) state.scores[out]! += all;
  state.open = null;
}

/** The turn goes on, unless this was the last. */
function next(state: State): void {
  const seats = state.racks.length;
  const out = state.bag || state.open ? -1 : state.racks.findIndex((rack) => !rack);
  if (out >= 0) return finish(state, 'out', out);
  if (state.dry >= dryEnd(seats)) return finish(state, 'dry', -1);
  state.turn = after(state.turn, seats);
}

function lay(state: State, seat: number, laid: unknown, ctx: PlayCtx): void | Refusal {
  const { o, cells } = state;
  if (!Array.isArray(laid) || laid.length > o.rack) return refuse('letters', 'Send the letters you lay.');
  const sent: Laid[] = [];
  for (const one of laid) {
    if (!Number.isInteger(one?.at) || cells[one.at] === undefined || typeof one.letter !== 'string' || !/^[a-z]$/.test(one.letter) || typeof (one.blank ?? false) !== 'boolean') return refuse('letters', 'Send where each letter lies.');
    sent.push({ at: one.at, letter: one.letter, blank: one.blank === true });
  }
  const rack = without(state.racks[seat]!, sent.map((one) => (one.blank ? '?' : one.letter)));
  if (rack === null) return refuse('rack', 'You do not have those letters.');
  const reading = read(cells, o.size, bonuses(o.size, o.layout as Layout), sent, o.rack);
  if (typeof reading === 'string') return refuse('place', reading);
  const { words, score, whole } = reading;
  if (o.words === 'refuse') {
    const wrong = words.filter(({ word }) => !dictionary().isWord(word)).map(({ word }) => `“${word.toUpperCase()}”`);
    if (wrong.length) return refuse('list', `${wrong.join(' and ')} ${wrong.length > 1 ? 'are' : 'is'} not in the word list.`);
  }
  settle(state, ctx);
  if (o.words === 'challenge' && state.racks.length > 1) state.open = { rack: state.racks[seat]!, dry: state.dry };
  for (const { at, letter, blank } of sent) cells[at] = blank ? letter.toUpperCase() : letter;
  state.racks[seat] = rack;
  state.scores[seat]! += score;
  state.dry = 0;
  state.last = { did: 'play', seat, cells: sent.map((one) => one.at).sort((a, b) => a - b), words, score, whole };
  for (const { at } of sent) ctx.note('place', { at });
  if (whole) ctx.note('chime');
  if (!state.open) fill(state, seat, ctx);
  next(state);
}

function swap(state: State, seat: number, letters: unknown, ctx: PlayCtx): void | Refusal {
  if (typeof letters !== 'string' || !letters.length || letters.length > state.o.rack) return refuse('letters', 'Choose the letters to put back.');
  const rack = without(state.racks[seat]!, letters);
  if (rack === null) return refuse('rack', 'You do not have those letters.');
  if (!maySwap(state)) return refuse('bag', `The bag needs ${state.o.rack} letters for a swap.`);
  settle(state, ctx);
  state.racks[seat] = rack;
  // New letters are drawn before the old ones go back.
  fill(state, seat, ctx);
  state.bag = ctx.rng.shuffle([...state.bag, ...letters]).join('');
  state.dry++;
  state.last = { did: 'swap', seat, many: letters.length };
  ctx.note('shuffle');
  next(state);
}

function challenge(state: State, seat: number, ctx: PlayCtx): void | Refusal {
  const { last, open } = state;
  if (!open || last?.did !== 'play') return refuse('challenge', 'There is no word to challenge.');
  const words = last.words.map((one) => one.word);
  const wrong = words.filter((word) => !dictionary().isWord(word));
  const turn: Turn = { did: 'challenge', seat, of: last.seat, words, wrong, score: last.score };
  if (wrong.length) {
    for (const at of last.cells) state.cells[at] = '';
    state.racks[last.seat] = open.rack;
    state.scores[last.seat]! -= last.score;
    state.open = null;
    state.dry = open.dry + 1;
    state.last = turn;
    ctx.note('good');
    // The word is gone and its turn with it. The challenger goes on to play.
    if (state.dry >= dryEnd(state.racks.length)) finish(state, 'dry', -1);
    return;
  }
  settle(state, ctx);
  state.last = turn;
  state.dry++;
  ctx.note('wrong');
  next(state);
}

/** The page adds how long it took to a goal that was reached. */
const alone = (score: number, goal: number, scores: number[], up = false): Result =>
  score >= goal ? { winners: [0], reason: `Goal of ${goal} reached with ${score} points`, scores } : { winners: [], reason: `${up ? 'Time is up: ' : ''}${score} points, and the goal was ${goal}`, scores };

export const game = defineGame<typeof options, State, Move, View>({
  options,
  check: (o) => (o.goal && o.words === 'challenge' ? 'Alone there is nobody to challenge your words.' : null),
  seats: (o) => (o.goal ? [1, 1] : [2, 4]),
  hidden: true,
  setup(o, seats, ctx) {
    const state: State = {
      o, cells: Array<string>(o.size * o.size).fill(''), racks: Array<string>(seats).fill(''), bag: ctx.rng.shuffle([...bagOf(o.size, o.blanks)]).join(''),
      scores: Array<number>(seats).fill(0), turn: 0, dry: 0, last: null, open: null, end: null,
    };
    for (let seat = 0; seat < seats; seat++) fill(state, seat, ctx);
    return state;
  },
  turn: (state) => (state.end ? [] : [state.turn]),
  // Far too many, and a list would tell which words there are.
  moves: () => null,
  play(state, seat, move, ctx) {
    if (move.do === 'challenge') return challenge(state, seat, ctx);
    if (move.do === 'accept') {
      if (!isFinal(state)) return refuse('accept', 'There is nothing to accept.');
      settle(state, ctx);
      return next(state);
    }
    if (isFinal(state)) return refuse('final', 'Challenge the last word, or accept it.');
    if (move.do === 'play') return lay(state, seat, move.laid, ctx);
    if (move.do === 'swap') return swap(state, seat, move.letters, ctx);
    if (move.do !== 'pass') return refuse('move', 'Lay a word, swap letters or pass.');
    settle(state, ctx);
    state.dry++;
    state.last = { did: 'pass', seat };
    ctx.note('pass');
    if (state.racks.length === 1) return finish(state, 'stop', -1);
    next(state);
  },
  over({ end, scores, o }) {
    if (!end) return null;
    if (scores.length === 1) return alone(scores[0]!, o.goal, scores);
    const why = end.why === 'out' ? 'All letters are laid' : 'Two rounds without a new word';
    const best = Math.max(...scores);
    const level = scores.flatMap((score, seat) => (score === best ? [seat] : []));
    if (level.length === 1) return { winners: level, reason: why, scores };
    // Level at the end: whoever had more before the letters that were left.
    const most = Math.max(...level.map((seat) => end.before[seat]!));
    const winners = level.filter((seat) => end.before[seat] === most);
    return winners.length === scores.length ? { winners: [], reason: `${why}, and the points are level`, scores } : { winners, reason: `${why}. Level on points, and ahead before the last letters`, scores };
  },
  timeUp: (state) => (state.racks.length === 1 ? alone(state.scores[0]!, state.o.goal, state.scores, true) : null),
  view(state, seat, ended) {
    const { racks, bag, open, ...rest } = state;
    return { ...rest, rack: seat === null ? '' : racks[seat]!, counts: racks.map((rack) => rack.length), bag: bag.length, maySwap: maySwap(state), open: open !== null, final: isFinal(state), racks: state.end || ended ? racks : null };
  },
  redeal(state, seat, rng) {
    const { racks, open, last } = state;
    // Letters laid in a play that may still be challenged lie on the board: only what is left is dealt again.
    const unseen = rng.shuffle([...racks.filter((_, n) => n !== seat).join(''), ...state.bag]);
    const dealt = racks.map((rack, n) => (n === seat ? rack : unseen.splice(0, rack.length).join('')));
    const laid = open && last?.did === 'play' ? last.cells.map((at) => (/[A-Z]/.test(state.cells[at]!) ? '?' : state.cells[at]!)).join('') : '';
    return { ...state, racks: dealt, bag: unseen.join(''), open: open && last?.did === 'play' && last.seat !== seat ? { ...open, rack: laid + dealt[last.seat]! } : open };
  },
  bot: choose,
  pace: (state, _, level) => (state.last === null ? 1400 : 1700) + 250 * level + (state.last?.did === 'play' ? 90 * state.last.cells.length : 0),
  say(before, _, move) {
    if (move.do === 'play') {
      const reading = read(before.cells, before.o.size, bonuses(before.o.size, before.o.layout as Layout), move.laid, before.o.rack);
      return typeof reading === 'string' ? '' : `${reading.words[0]!.word.toUpperCase()} ${reading.score}`;
    }
    if (move.do === 'swap') return `Swapped ${move.letters.length}`;
    return { pass: 'Passed', challenge: 'Challenged', accept: 'Accepted' }[move.do];
  },
  // Taking a word back would show the letters drawn after it.
  undo: 'never',
  clock: true,
  daily: { options: { size: 11, goal: 250 }, best: 'highest' },
});
