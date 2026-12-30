// Memory Match: all cards lie face down. Turn two; a pair is yours, and you go
// again. The options say how many cards, how many alike, whether all may be
// looked at first, and whether cards change places.
import { after, choice, defineGame, flag, refuse, rngOver, seeded, type Result, type Values } from '../../kit/rules/index.ts';

/** How many different pictures a skin has. */
export const PICTURES = 24;

const options = {
  sets: choice('Pictures', [[6, '6'], [8, '8'], [10, '10'], [12, '12'], [15, '15'], [18, '18'], [24, '24']], 12, 'How many different pictures are on the table.'),
  match: choice('Alike', [[2, 'Pairs'], [3, 'Threes']], 2, 'How many cards you turn, and how many of them must be alike.'),
  again: flag('Go again', true, 'Whoever finds a match has another turn.'),
  look: choice('Look first', [[0, 'No'], [3, '3 s'], [6, '6 s'], [10, '10 s']], 0, 'All cards lie face up for a moment, then turn over.'),
  move: flag('Cards move', false, 'After each miss, two other cards change places. Watch them.'),
};
type O = Values<typeof options>;

export interface State {
  o: O;
  seats: number;
  turn: number;
  /** Which picture is at each place, from 1. */
  faces: number[];
  /** Which card is at each place: its number is where it was dealt. */
  cards: number[];
  /** Who took the card at each place, or -1 while it is on the table. */
  by: number[];
  /** Places turned up in this turn, the first first. */
  open: number[];
  /** The turn before: its cards are seen until the next card is turned. */
  shown: { at: number[]; hit: boolean; seat: number } | null;
  /** The two places whose cards have just changed with each other. */
  swap: number[] | null;
  /** All cards lie face up, before the first turn. */
  looking: boolean;
  won: number[];
  /** Turns each seat has finished. */
  turns: number[];
  /** Turns in a row that found nothing. */
  dull: number;

  // What a computer player may remember: only what everyone at the table saw.
  /** Cards turned up so far. */
  clock: number;
  /** By place, the `clock` when its card was last seen: 0 for never, 1 for only in the first look. */
  seen: number[];
  /** By card, the `clock` when it last changed places, or 0. */
  slid: number[];
  /** Makes what they forget differ from game to game. */
  salt: number;
}
/**
 * Turn the card at a place. A computer player sends `recall` instead: what it
 * sees has no trace of the cards that were turned down again, so that no page
 * can show them. The rules remember for it, as well as its level does.
 */
export type Move = { at: number } | { recall: number };

export interface View {
  /** The picture at each place that can be seen now; null for a card face down. */
  faces: (number | null)[];
  cards: number[];
  by: number[];
  open: number[];
  shown: State['shown'];
  swap: number[] | null;
  looking: boolean;
  won: number[];
  turns: number[];
  match: number;
  sets: number;
}

const COUNT = ['', '', 'pair', 'three'];
const down = (state: State): number[] => state.by.flatMap((who, at) => (who < 0 && !state.open.includes(at) ? [at] : []));
/** After so many turns without a match nobody is trying any more. */
const patience = (state: State): number => state.faces.length * 10;
const done = (state: State): boolean => state.by.every((who) => who >= 0) || state.dull >= patience(state);
/** The places whose cards nobody can see now. */
const dark = (state: State): number[] => (state.looking || done(state) ? [] : down(state).filter((at) => !state.shown?.at.includes(at)));

// ---------- the computer players ----------

/** Of 100 cards, how many a level still knows when so many more have been turned since. */
const KEEPS = [
  [[2, 85], [6, 45], [14, 20], [Infinity, 5]],
  [[4, 95], [12, 75], [30, 50], [Infinity, 30]],
  [[Infinity, 100]],
] as const;
/** The same for a card seen only in the first look, when there were many at once. */
const GLIMPSED = [8, 30, 55];

/** The place a computer player turns. The same state always gives the same one. */
function recall(state: State, seat: number, level: number): number {
  const { o, faces, cards, seen, slid, clock, salt, open } = state;
  const can = down(state);
  const rng = rngOver(seeded(salt, clock, seat, level));
  const known = new Map<number, number[]>();
  const strange: number[] = [];
  for (const at of can) {
    // What is forgotten stays forgotten until it is seen again.
    const luck = rngOver(seeded(salt, cards[at]!, seat + 1, seen[at]!)).below(100);
    const late = clock - seen[at]! + (level < 3 && slid[cards[at]!]! > seen[at]! ? 14 : 0);
    const keeps = !seen[at] ? 0 : seen[at] === 1 ? GLIMPSED[level - 1]! : KEEPS[level - 1]!.find(([age]) => late <= age)![1];
    if (luck < keeps) known.set(faces[at]!, [...(known.get(faces[at]!) ?? []), at]);
    else strange.push(at);
  }
  const old = [...known.values()].flat();
  const face = open.length ? faces[open[0]!]! : 0;
  if (!open.length) {
    const whole = [...known.values()].filter((all) => all.length === o.match);
    if (whole.length) return rng.pick(rng.pick(whole));
  } else if (open.every((at) => faces[at] === face)) {
    const mate = known.get(face);
    if (mate) return rng.pick(mate);
    // A new card may be the mate, but it also tells the others something. With
    // a pair to go and the counts right, an old card keeps the turn for later.
    const left = can.length + open.length;
    if (level === 3 && state.seats > 1 && o.match === 2 && old.length && (left / 2 + old.length + 1) % 2 === 0) return rng.pick(old);
  } else if (level === 3 && state.seats > 1 && old.length) return rng.pick(old);
  return rng.pick(strange.length ? strange : can);
}

const place = (state: State, seat: number, move: Move): number => ('recall' in move ? ([1, 2, 3].includes(move.recall) ? recall(state, seat, move.recall) : -1) : move.at);

// ---------- the game ----------

export const game = defineGame<typeof options, State, Move, View>({
  options,
  check: (o) => (o.match === 3 && o.sets > 15 ? 'Threes go up to 15 pictures: more would not fit on the table.' : null),
  seats: [1, 6],
  setup(o, seats, ctx) {
    const pictures = ctx.rng.shuffle(Array.from({ length: PICTURES }, (_, n) => n + 1)).slice(0, o.sets);
    const faces = ctx.rng.shuffle(pictures.flatMap((face) => Array<number>(o.match).fill(face)));
    const all = (value: number) => Array<number>(faces.length).fill(value);
    ctx.note('deal');
    if (o.look) ctx.wake(o.look * 1000);
    return {
      o, seats, turn: 0, faces, cards: faces.map((_, n) => n), by: all(-1), open: [], shown: null, swap: null, looking: o.look > 0,
      won: Array(seats).fill(0), turns: Array(seats).fill(0), dull: 0,
      clock: 1, seen: all(o.look ? 1 : 0), slid: all(0), salt: ctx.rng.next(),
    };
  },
  turn: (state) => (state.looking ? [] : [state.turn]),
  moves: (state) => down(state).map((at) => ({ at })),
  play(state, seat, move, ctx) {
    const at = place(state, seat, move);
    if (!down(state).includes(at)) return refuse('card', state.open.includes(at) ? 'That card is turned up already.' : 'There is no card to turn there.');
    const { o, faces, open } = state;
    state.shown = null;
    state.swap = null;
    open.push(at);
    state.seen[at] = ++state.clock;
    ctx.note('flip', { at });
    if (open.length < o.match) return;

    const hit = open.every((one) => faces[one] === faces[at]);
    state.shown = { at: open, hit, seat };
    state.open = [];
    state.turns[seat]!++;
    state.dull = hit ? 0 : state.dull + 1;
    if (hit) {
      for (const one of open) state.by[one] = seat;
      state.won[seat]!++;
      ctx.note('match', { at: open });
    } else if (o.move && !done(state)) {
      const [a, b] = ctx.rng.shuffle(down(state).filter((one) => !open.includes(one))) as [number, number];
      for (const list of [faces, state.cards, state.seen]) [list[a], list[b]] = [list[b]!, list[a]!];
      state.slid[state.cards[a]!] = state.slid[state.cards[b]!] = state.clock;
      state.swap = [a, b];
      ctx.note('swap', { at: [a, b] });
    }
    if (!hit || !o.again) state.turn = after(seat, state.seats);
  },
  wake(state, ctx) {
    state.looking = false;
    ctx.note('flip');
  },
  over(state): Result | null {
    if (!done(state)) return null;
    const all = state.by.every((who) => who >= 0);
    if (state.seats === 1) return { winners: all ? [0] : [], reason: all ? `${state.turns[0]} turns, everything found` : 'No match for a long time', scores: [state.turns[0]!] };
    const best = Math.max(...state.won);
    const winners = state.won.flatMap((won, seat) => (won === best ? [seat] : []));
    return { winners: winners.length === state.seats ? [] : winners, reason: all ? `All ${COUNT[state.o.match]}s found` : 'No match for a long time', scores: [...state.won] };
  },
  // Nobody knows more than anyone else, so every seat gets the same.
  view(state) {
    const unseen = dark(state);
    return {
      faces: state.faces.map((face, at) => (unseen.includes(at) ? null : face)),
      cards: state.cards, by: state.by, open: state.open, shown: state.shown, swap: state.swap, looking: state.looking, won: state.won, turns: state.turns, match: state.o.match, sets: state.o.sets,
    };
  },
  redeal(state, _, rng) {
    const at = dark(state);
    const faces = rng.shuffle(at.map((one) => state.faces[one]!));
    at.forEach((one, n) => (state.faces[one] = faces[n]!));
    return state;
  },
  bot: (_, { level }) => ({ recall: level }),
  // Long enough for everyone to look at what was turned.
  pace: (state) => (state.open.length ? 1000 : !state.shown ? 1100 : state.shown.hit ? 1700 : state.swap ? 3000 : 2200),
  say(state, seat, move) {
    if (state.open.length + 1 < state.o.match) return '';
    const face = state.faces[place(state, seat, move)];
    return state.open.every((at) => state.faces[at] === face) ? `A ${COUNT[state.o.match]}` : 'No match';
  },
  // A card that was turned has been seen.
  undo: 'never',
  daily: { best: 'lowest' },
});
