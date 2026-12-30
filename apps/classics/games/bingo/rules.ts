// Bingo: numbers, or pictures, are called one by one, and whoever first has
// the pattern marked on a card wins. Cards, patterns and marks are masks, so
// every kind of card is played by the same few lines.
import { alike, choice, defineGame, div, flag, refuse, type PlayCtx, type Result, type Rng, type Values } from '../../kit/rules/index.ts';
import { everyDie as everyPlace, isKept as has, standing, type Mask } from '../../kit/engines/dice/rules.ts';

const options = {
  kind: choice('Cards', [[75, '75 numbers, 5 × 5'], [90, '90 numbers, 3 × 9'], [30, '30 numbers, 3 × 3'], [36, '36 pictures, 4 × 4']], 75),
  win: choice(
    'What wins',
    [['line', 'A line'], ['two', 'Two lines'], ['corners', 'Four corners'], ['cross', 'An X'], ['full', 'The full card'], ['line-full', 'A line, then the full card'], ['all', 'A line, two lines, then the full card']],
    'line', 'With more than one, the later ones count for more.',
  ),
  cards: choice('Cards each', [[1, '1'], [2, '2'], [4, '4']], 1),
  speed: choice('Calls', [[9000, 'Slow'], [6000, 'Steady'], [3500, 'Quick'], [0, 'When all are ready']], 6000, 'The next call comes sooner when everyone is ready for it.'),
  mark: flag('Marks by itself', false, 'Off: you mark your cards. What you miss you can still mark later.'),
  call: flag('Call bingo yourself', true, 'Off: a finished card is called for you.'),
};
type O = Values<typeof options>;

export type Prize = 'line' | 'two' | 'corners' | 'cross' | 'full';
const PRIZES: Record<O['win'], Prize[]> = { line: ['line'], two: ['two'], corners: ['corners'], cross: ['cross'], full: ['full'], 'line-full': ['line', 'full'], all: ['line', 'two', 'full'] };
export const prizesOf = (o: O): Prize[] => PRIZES[o.win];
export const PRIZE_NAMES: Record<Prize, string> = { line: 'A line', two: 'Two lines', corners: 'Four corners', cross: 'An X', full: 'The full card' };

/** Everyday things, with names short enough to stand under a small picture. */
export const PICTURES = [
  'Teapot', 'Key', 'Kite', 'Lamp', 'Snail', 'Lemon', 'Sock', 'Clock', 'Comb', 'Egg', 'Whale', 'Cheese',
  'Train', 'Mitten', 'Acorn', 'Spoon', 'House', 'Button', 'Carrot', 'Owl', 'Candle', 'Book', 'Cup', 'Cherry',
  'Fox', 'Tent', 'Brush', 'Cloud', 'Bee', 'Basket', 'Rocket', 'Pencil', 'Leaf', 'Bread', 'Shell', 'Anchor',
];

export interface Card {
  /** Row by row. 0 is a blank of a 3 × 9 card, or the free middle of a 5 × 5. */
  nums: number[];
  /** The places marked. The free middle is marked from the start. */
  dabs: Mask;
}
export type Move =
  | { card: number; at: number }
  | { bingo: true }
  /**
   * Ready for the next call, once this many were called. A finger and the clock
   * often cross: nobody is ready for a call they have not seen.
   */
  | { next: number }
  /** Does not have the bingo that somebody called. */
  | { pass: true }
  /** Whether the clock stands still for this seat: calls come only once it is ready. */
  | { wait: boolean }
  /** All play on one device, and the cards go from hand to hand: no clock can know how long that takes. */
  | { byHand: true };
export interface State {
  o: O;
  /** Still to be called, the next first. */
  deck: number[];
  called: number[];
  /** By seat. */
  hands: Card[][];
  ready: number[];
  waits: number[];
  byHand: boolean;
  /** Which of the prizes is played for. */
  prize: number;
  /** Who called it, while the others may still show that they have it too. */
  claims: number[];
  won: { prize: Prize; seats: number[]; calls: number }[];
  scores: number[];
  done: boolean;
}
/** The deck stays hidden, and so do the cards of others until it is over. */
export interface View extends Omit<State, 'deck'> {
  /** How many marks each seat still needs. */
  left: number[];
  /** How many are still to be called. */
  rest: number;
}

const FIRST_CALL = 3500;
/** Whoever has it on the same call shares it, however slow the finger or the line. */
const SHARE = 3000;

// ---------- cards ----------

export const shapeOf = (kind: number): { cols: number; rows: number } => (kind === 75 ? { cols: 5, rows: 5 } : kind === 90 ? { cols: 9, rows: 3 } : kind === 30 ? { cols: 3, rows: 3 } : { cols: 4, rows: 4 });
const MIDDLE = 12;

/** The column a number belongs to. Pictures belong to none. */
export const columnOf = (kind: number, n: number): number => (kind === 75 ? div(n - 1, 15) : kind === 90 ? Math.min(8, div(n, 10)) : kind === 30 ? div(n - 1, 10) : 0);
const all = (kind: number): number[] => Array.from({ length: kind }, (_, n) => n + 1);
/** What may stand in a column of a card. */
const stock = (kind: number, column: number): number[] => (kind === 36 ? all(kind) : all(kind).filter((n) => columnOf(kind, n) === column));

/** Which places of a 3 × 9 card have a number: five in each row, one to three in each column. */
function ticket(rng: Rng): boolean[] {
  const many: number[] = Array(9).fill(1);
  for (let more = 6; more > 0; ) {
    const column = rng.below(9);
    if (many[column]! < 3) many[column]!++, more--;
  }
  const room = [5, 5, 5];
  const out: boolean[] = Array(27).fill(false);
  // Full columns first, and always into the emptiest rows: so it comes out even.
  for (const column of rng.shuffle(all(9).map((n) => n - 1)).sort((a, b) => many[b]! - many[a]!)) {
    const rows = rng.shuffle([0, 1, 2]).sort((a, b) => room[b]! - room[a]!);
    for (const row of rows.slice(0, many[column])) {
      room[row]!--;
      out[row * 9 + column] = true;
    }
  }
  return out;
}

function deal(kind: number, rng: Rng): Card {
  const { cols, rows } = shapeOf(kind);
  if (kind === 36) return { nums: rng.shuffle(all(36)).slice(0, cols * rows), dabs: 0 };
  const open = kind === 90 ? ticket(rng) : Array.from({ length: cols * rows }, (_, at) => kind !== 75 || at !== MIDDLE);
  const nums: number[] = Array(cols * rows).fill(0);
  for (let column = 0; column < cols; column++) {
    const places = open.flatMap((is, at) => (is && at % cols === column ? [at] : []));
    const drawn = rng.shuffle(stock(kind, column)).slice(0, places.length);
    if (kind === 90) drawn.sort((a, b) => a - b);
    places.forEach((at, n) => (nums[at] = drawn[n]!));
  }
  return { nums, dabs: kind === 75 ? 1 << MIDDLE : 0 };
}

// ---------- patterns ----------

const maskOf = (places: readonly number[]): Mask => places.reduce((mask, at) => mask | (1 << at), 0);
function count(mask: Mask): number {
  let many = 0;
  for (; mask; mask &= mask - 1) many++;
  return many;
}
const pairs = (masks: Mask[]): Mask[] => masks.flatMap((one, n) => masks.slice(n + 1).map((other) => one | other));

const known: Record<string, Mask[]> = {};
/** Every way to have a prize on this card, as the places it takes. */
export function waysOf(kind: number, nums: readonly number[], prize: Prize): Mask[] {
  const { cols, rows } = shapeOf(kind);
  const places = nums.map((_, at) => at);
  if (kind === 90) {
    // Blanks count for nothing, so each card has places of its own.
    const lines = [0, 1, 2].map((row) => places.filter((at) => div(at, cols) === row && nums[at]));
    if (prize === 'line') return lines.map(maskOf);
    if (prize === 'two') return pairs(lines.map(maskOf));
    if (prize === 'corners') return [maskOf([lines[0]![0]!, lines[0]!.at(-1)!, lines[2]![0]!, lines[2]!.at(-1)!])];
    return [maskOf(lines.flat())];
  }
  return (known[`${kind} ${prize}`] ??= (() => {
    const down = places.filter((at) => at % cols === div(at, cols));
    const up = places.filter((at) => at % cols === cols - 1 - div(at, cols));
    const line = [...Array(cols).keys()].flatMap((n) => [places.filter((at) => div(at, cols) === n), places.filter((at) => at % cols === n)]).concat([down, up]).map(maskOf);
    if (prize === 'line') return line;
    if (prize === 'two') return pairs(line);
    if (prize === 'corners') return [maskOf([0, cols - 1, cols * (rows - 1), cols * rows - 1])];
    if (prize === 'cross') return [maskOf([...down, ...up])];
    return [everyPlace(cols * rows)];
  })());
}
/** The way that is nearest to done on a card, and the marks it still needs. */
export function nearest(o: O, card: Card, prize: Prize): { way: Mask; left: number } {
  let best = { way: 0, left: 99 };
  for (const way of waysOf(o.kind, card.nums, prize)) {
    const left = count(way & ~card.dabs);
    if (left < best.left) best = { way, left };
  }
  return best;
}
const prizeNow = (state: Pick<State, 'o' | 'prize'>): Prize => prizesOf(state.o)[Math.min(state.prize, prizesOf(state.o).length - 1)]!;
const leftOf = (state: Pick<State, 'o' | 'prize'>, hand: Card[]): number => Math.min(...hand.map((card) => nearest(state.o, card, prizeNow(state)).left));

/** The numbers a hand has that were called and are not marked yet. */
export const missed = (hand: Card[], called: readonly number[]): { card: number; at: number }[] =>
  hand.flatMap((card, n) => card.nums.flatMap((num, at) => (num && !has(card.dabs, at) && called.includes(num) ? [{ card: n, at }] : [])));

/** How a call is written: "B 12", "47", "Teapot". */
export const nameOf = (kind: number, n: number): string => (kind === 36 ? PICTURES[n - 1]! : kind === 75 ? `${'BINGO'[columnOf(75, n)]} ${n}` : String(n));

// ---------- the course of a game ----------

const seatsIn = (state: State): number[] => state.hands.map((_, seat) => seat);
/** Who still has to say something about this call. */
const thinking = (state: State): number[] => (state.done ? [] : seatsIn(state).filter((seat) => !state.ready.includes(seat) && !state.claims.includes(seat)));
/** The move of a seat that has nothing to do about this call. */
const readyFor = (state: Pick<State, 'claims' | 'called'>): Move => (state.claims.length ? { pass: true } : { next: state.called.length });
const byItself = (o: O) => o.mark && !o.call;

/** When the clock goes on by itself: never while somebody has asked it to wait, nor from hand to hand. */
function clock(state: State, ctx: PlayCtx, ms: number): void {
  ctx.wake(state.byHand || state.waits.length || !state.o.speed ? 0 : ms);
}

function callNext(state: State, ctx: PlayCtx): void {
  const n = state.deck.shift()!;
  state.called.push(n);
  state.ready = [];
  ctx.note(state.o.kind === 36 ? 'flip' : 'stone', { n });
  if (state.o.mark) for (const card of state.hands.flat()) card.dabs |= maskOf(card.nums.flatMap((num, at) => (num === n ? [at] : [])));
  if (!claimAll(state, ctx)) clock(state, ctx, state.deck.length ? state.o.speed : state.o.speed * 2);
}

/** Where bingo calls itself: every seat that has it now. */
function claimAll(state: State, ctx: PlayCtx): boolean {
  if (state.o.call) return false;
  const got = seatsIn(state).filter((seat) => !state.claims.includes(seat) && !leftOf(state, state.hands[seat]!));
  if (!got.length) return false;
  claim(state, got, ctx);
  return true;
}
function claim(state: State, seats: number[], ctx: PlayCtx): void {
  const first = !state.claims.length;
  state.claims.push(...seats);
  ctx.note('score', { seats, prize: prizeNow(state) });
  if (byItself(state.o)) return settle(state, ctx);
  // Whoever was ready has something to look for again.
  if (first) {
    state.ready = [];
    clock(state, ctx, SHARE);
  }
  if (!thinking(state).length) settle(state, ctx);
}

/** The prize goes to whoever claimed it, and the next one is played for. */
function settle(state: State, ctx: PlayCtx): void {
  state.won.push({ prize: prizeNow(state), seats: [...state.claims].sort((a, b) => a - b), calls: state.called.length });
  // Each prize is worth more than all before it: whoever has the last one wins.
  for (const seat of state.claims) state.scores[seat]! += 1 << state.prize;
  state.claims = [];
  state.ready = [];
  state.prize++;
  if (state.prize >= prizesOf(state.o).length) return finish(state, ctx);
  if (!claimAll(state, ctx)) clock(state, ctx, state.o.speed);
}
function finish(state: State, ctx: PlayCtx): void {
  state.done = true;
  ctx.wake(0);
}
/** The time is up, or everyone is ready. */
function goOn(state: State, ctx: PlayCtx): void {
  if (state.claims.length) settle(state, ctx);
  else if (state.deck.length) callNext(state, ctx);
  else finish(state, ctx);
}

export const game = defineGame<typeof options, State, Move, View>({
  options,
  check: (o) => (o.kind === 90 && o.win === 'cross' ? 'An X needs a square card.' : null),
  seats: [2, 8],
  hidden: true,
  setup(o, seats, ctx) {
    const state: State = {
      o, deck: ctx.rng.shuffle(all(o.kind)), called: [],
      hands: Array.from({ length: seats }, () => Array.from({ length: o.cards }, () => deal(o.kind, ctx.rng))),
      ready: [], waits: [], byHand: false, prize: 0, claims: [], won: [], scores: Array(seats).fill(0), done: false,
    };
    clock(state, ctx, FIRST_CALL);
    return state;
  },
  turn: thinking,
  moves: (state, seat) => [
    ...missed(state.hands[seat]!, state.called),
    ...(state.o.call && !leftOf(state, state.hands[seat]!) ? [{ bingo: true } as const] : []),
    readyFor(state),
    ...(state.byHand ? [] : [{ wait: !state.waits.includes(seat) }, { byHand: true } as const]),
  ],
  play(state, seat, move, ctx) {
    const hand = state.hands[seat]!;
    if ('next' in move || 'pass' in move) {
      if (!alike(move, readyFor(state))) return refuse('next', state.claims.length ? 'A bingo came first. Look whether you have it too.' : 'Another call came first. Look at it, then go on.');
      state.ready.push(seat);
      if (!thinking(state).length) goOn(state, ctx);
      return;
    }
    if ('byHand' in move) {
      if (move.byHand !== true || state.byHand) return refuse('wait', 'The cards go from hand to hand already.');
      state.byHand = true;
      state.waits = [];
      return ctx.wake(0);
    }
    if ('wait' in move) {
      if (state.byHand) return refuse('wait', 'There is no clock to wait.');
      const waits = state.waits.includes(seat);
      if (typeof move.wait !== 'boolean' || move.wait === waits) return refuse('wait', waits ? 'The calls wait for you already.' : 'The calls do not wait for you.');
      state.waits = move.wait ? [...state.waits, seat] : state.waits.filter((one) => one !== seat);
      return clock(state, ctx, state.claims.length ? SHARE : state.o.speed);
    }
    if ('bingo' in move) {
      if (move.bingo !== true || !state.o.call) return refuse('bingo', 'Bingo is called for you.');
      if (leftOf(state, hand)) return refuse('bingo', 'Not yet. Mark the whole pattern first.');
      return claim(state, [seat], ctx);
    }
    const card = Number.isInteger(move.card) ? hand[move.card] : undefined;
    const num = Number.isInteger(move.at) ? card?.nums[move.at] : undefined;
    if (!card || !num) return refuse('place', 'There is nothing to mark there.');
    if (has(card.dabs, move.at)) return refuse('place', 'That is marked already.');
    if (!state.called.includes(num)) return refuse('called', `${nameOf(state.o.kind, num)} has not been called.`);
    card.dabs |= 1 << move.at;
    // What someone marks on a hidden card is for nobody else to hear.
    ctx.note('mark', { card: move.card, at: move.at }, [seat]);
    if (!state.o.call && !leftOf(state, hand)) claim(state, [seat], ctx);
  },
  wake: goOn,
  over(state): Result | null {
    if (!state.done) return null;
    const last = state.won.at(-1);
    if (state.prize < prizesOf(state.o).length) return last ? standing(state.scores, 'Everything was called') : { winners: [], reason: 'Everything was called, and nobody called bingo' };
    const reason = `${PRIZE_NAMES[last!.prize]} on call ${last!.calls}`;
    return prizesOf(state.o).length > 1 ? standing(state.scores, reason) : { winners: last!.seats, reason };
  },
  view(state, seat) {
    const { deck, ...seen } = state;
    return { ...seen, hands: state.hands.map((hand, n) => (state.done || n === seat ? hand : [])), left: state.hands.map((hand) => leftOf(state, hand)), rest: deck.length };
  },
  redeal(state, seat, rng) {
    const { o, called } = state;
    const { cols } = shapeOf(o.kind);
    rng.shuffle(state.deck);
    state.hands.forEach((hand, n) => {
      if (n === seat) return;
      for (const card of hand) {
        const used: number[] = [];
        const draw = (marked: boolean) =>
          card.nums.forEach((num, at) => {
            if (!num || has(card.dabs, at) !== marked) return;
            const fits = stock(o.kind, at % cols).filter((one) => !used.includes(one) && (marked ? called.includes(one) : !o.mark || !called.includes(one)));
            used.push((card.nums[at] = rng.pick(fits)));
          });
        draw(true);
        draw(false);
      }
    });
    return state;
  },

  bot(view, { seat, level, rng }) {
    // A seat it took over from someone the calls waited for. That is always at level 2, and a hint always at 3.
    if (view.waits.includes(seat) && level < 3) return { wait: false };
    const hand = view.hands[seat]!;
    if (view.o.call && !leftOf(view, hand)) return level === 1 && rng.chance(1, 3) ? readyFor(view) : { bingo: true };
    const open = missed(hand, view.called);
    // It overlooks a number now and then, and finds it on a later look.
    if (!open.length || rng.chance([30, 10, 0][level - 1]!, 100)) return readyFor(view);
    return open.at(-1)!;
  },
  pace(state, seat, level) {
    const own = [1700, 1200, 800][level - 1]!;
    // Nobody marks at the same moment as somebody else.
    return own + ((seat * 370 + state.called.length * 530) % own);
  },
  say: (state, _seat, move) => ('bingo' in move ? PRIZE_NAMES[prizeNow(state)] : ''),
  undo: 'never',
});

