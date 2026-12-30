// Climbing games: lay down more than what lies there, or pass. When nobody
// goes higher the pile is put away, and whoever played last leads anew.
import { cardName, div, refuse, type Card, type Game, type PlayCtx, type Refusal, type Specs, type Values } from '../../rules/index.ts';
import { count, give, groups, isIn, lay as put, nearest, nextIn, shedGame, strength, type Move as Base, type Play, type Shed, type Table } from './game.ts';

export * from './game.ts';

/** Cards that go together. */
export interface Combo {
  cards: Card[];
  /** Plays of one kind climb over each other: "2" for a pair, "run-5", "bomb". */
  kind: string;
  power: number;
}
export type Laid = Combo & Play;
export interface Climb<O = any, Own = any> extends Table<O, Own, Laid> {
  /** Who has passed on what lies there. */
  passed: boolean[];
}
export interface Move extends Base {
  pass?: true;
}

type Given = 'options' | 'check' | 'seats' | 'pack' | 'order' | 'own' | 'steps' | 'begin' | 'over' | 'places' | 'hide' | 'worth' | 'budget' | 'pace';
export interface Climbing<O extends Specs = any, S extends Climb = any, M extends Move = any> extends Pick<Shed<O, S, M>, Given> {
  /** Deals `at.stock`. All of it, one by one, if left out. */
  deal?(at: S, ctx: PlayCtx): void;
  /** Every play in a hand, whatever lies there: each once, with the lowest suits. */
  plays(at: S, hand: Card[]): Combo[];
  /**
   * What any cards are together, or null. Give it when there are more plays than
   * can be listed: then `plays` needs only those worth a thought.
   */
  read?(at: S, cards: Card[]): Combo | null;
  /** Whether a play goes on another. The same kind and more power, if left out. */
  beats?(at: S, play: Combo, top: Combo): boolean;
  /** Why a play may not lead now, or null. */
  leads?(at: S, seat: number, play: Combo): string | null;
  /** Whoever passes is out until the pile is put away. */
  passes?(o: Values<O>): boolean;
  /** What a play does besides: 'clear' ends the pile at once, 'skip' takes the next one's turn. */
  played?(at: S, play: Laid, under: Laid | null, ctx: PlayCtx): 'clear' | 'skip' | void;
  /** The hand is over when the first is out. Otherwise it goes on until one is left. */
  first?: boolean;
  /** Points for the hand. `at.out` has the seats in order; the last with cards too, unless `first`. */
  score(at: S): number[];
  /** The fewest plays that get rid of a hand, as a guess. Its ranks, if left out. */
  turns?(at: S, hand: Card[]): number;
  /** A thumb of the game's own, instead of the one below: for partners, say, or hands that fall apart in many ways. */
  likes?(at: S, seat: number): (move: M) => number;
  /** For a move that is not a play or a pass; null for those. */
  say?(before: S, seat: number, move: M): string | null;
}

/** What has to be beaten, or null when anything may be led. */
export const topOf = (at: Pick<Climb, 'pile' | 'closed'>): Laid | null => (at.closed ? null : at.pile.at(-1)!);
/** The next one who may still play on this pile; `seat` itself if it is the only one, -1 if there is none. */
function follower(at: Climb, seat: number): number {
  for (let k = 1; k <= at.seats; k++) {
    const n = (seat + at.dir * k + at.seats * k) % at.seats;
    if (isIn(at, n) && !at.passed[n]) return n;
  }
  return -1;
}
function close(at: Climb, by: number, ctx: PlayCtx): void {
  at.closed = true;
  at.passed.fill(false);
  at.turn = isIn(at, by) ? by : nextIn(at, by);
  ctx.note('clear', { by });
}

const beats = (g: Climbing, at: Climb, play: Combo, top: Combo): boolean => g.beats?.(at, play, top) ?? (play.kind === top.kind && play.power > top.power);
const fits = (g: Climbing, at: Climb, seat: number, play: Combo): boolean => {
  const top = topOf(at);
  return top ? beats(g, at, play, top) : !g.leads?.(at, seat, play);
};
/** What a seat can lay down now. */
export const plays = (g: Climbing, at: Climb, seat: number): Combo[] => g.plays(at, at.hands[seat]!).filter((play) => fits(g, at, seat, play));

function lay(g: Climbing, at: Climb, seat: number, combo: Combo, ctx: PlayCtx): void {
  const under = topOf(at);
  if (at.closed) at.did.fill('');
  const play: Laid = { by: seat, ...combo };
  give(at, seat, play.cards);
  put(at, play);
  at.did[seat] = '';
  if (!g.passes?.(at.o)) at.passed.fill(false);
  ctx.note('discard', { seat, cards: play.cards });
  const does = g.played?.(at, play, under, ctx);
  if (!at.hands[seat]!.length) {
    at.out.push(seat);
    ctx.note('good', { seat, place: at.out.length });
    const last = at.hands.flatMap((_, n) => (isIn(at, n) ? [n] : []));
    if (g.first || last.length === 1) {
      if (!g.first) at.out.push(...last);
      count(at, g.score(at));
      return ctx.note('score');
    }
  }
  if (does === 'clear') return close(at, seat, ctx);
  let next = follower(at, seat);
  if (does === 'skip' && next >= 0 && next !== seat) {
    at.did[next] = 'skip';
    ctx.note('pop', { seat: next });
    const missed = next;
    next = follower(at, missed);
    if (next === missed) next = seat;
  }
  if (next < 0 || next === seat) close(at, seat, ctx);
  else at.turn = next;
}

function pass(at: Climb, seat: number, ctx: PlayCtx): void {
  const { by } = topOf(at)!;
  at.passed[seat] = true;
  at.did[seat] = 'pass';
  ctx.note('pass', { seat });
  const next = follower(at, seat);
  if (next < 0 || next === by) close(at, by, ctx);
  else at.turn = next;
}

/**
 * The thumb of climbing games: low cards first, whole sets rather than broken
 * ones, and strong cards only when somebody is about to go out, or you are.
 */
function likes(g: Climbing, at: Climb, seat: number): (move: Move) => number {
  const hand = at.hands[seat]!;
  const left = (cards: Card[]) => g.turns?.(at, cards) ?? groups(cards, (card) => g.order(at, card)).length;
  const now = left(hand), near = nearest(at, seat), top = topOf(at);
  const share = strength(at, seat, (card) => g.order(at, card));
  const ours = top !== null && at.sides[top.by] === at.sides[seat];
  return (move) => {
    if (!move.cards) return move.pass ? 0 : -100;
    const play = g.read?.(at, move.cards) ?? g.plays(at, move.cards).find((one) => one.cards.length === move.cards!.length)!;
    const rest = hand.filter((card) => !play.cards.includes(card));
    if (!rest.length) return 1000;
    const strong = share(play.power);
    const broken = left(rest) - now + 1;
    // Nearly done: the strong play first, to lead what is left.
    if (now <= 2 && strong >= 95 && !broken) return 500;
    const much = 40 - 35 * broken + 3 * play.cards.length;
    // Leading: low, but not what somebody could go out on, and gladly more cards than they have.
    if (!top) return much + (near === play.cards.length ? strong - 60 : near < play.cards.length ? 30 : 20 - strong);
    if (ours) return much - 30 - strong;
    const dear = near <= 2 ? 10 : near <= 4 || now <= 3 ? 35 : 65;
    return much - div(strong * dear, 100);
  };
}

export function climbingGame<O extends Specs, S extends Climb<Values<O>>, M extends Move = Move>(g: Climbing<O, S, M>): Game<O, S, M, any> {
  const listed = (at: S, seat: number) => [...plays(g, at, seat).map((play) => ({ cards: play.cards })), ...(at.closed ? [] : [{ pass: true }])] as M[];
  return shedGame<O, S, M>({
    ...g,
    deal(at, ctx) {
      at.passed = at.hands.map(() => false);
      if (g.deal) return g.deal(at, ctx);
      for (let seat = at.no % at.seats; at.stock.length; seat = (seat + 1) % at.seats) at.hands[seat]!.push(at.stock.pop()!);
    },
    moves: (at, seat) => (g.read ? null : listed(at, seat)),
    tries: listed,
    play(at, seat, move, ctx): void | Refusal {
      if (move.pass) {
        if (at.closed) return refuse('lead', 'You lead: play something.');
        return pass(at, seat, ctx);
      }
      const { cards } = move;
      if (!Array.isArray(cards) || !cards.length || new Set(cards).size < cards.length || !cards.every((card) => at.hands[seat]!.includes(card))) return refuse('cards', 'Choose cards from your hand.');
      const play = g.read ? g.read(at, cards) : plays(g, at, seat).find((one) => one.cards.length === cards.length && one.cards.every((card) => cards.includes(card)));
      if (!play) return refuse('cards', 'Those cards do not go together.');
      const top = topOf(at), no = top ? !beats(g, at, play, top) && 'That does not beat what lies there.' : g.leads?.(at, seat, play);
      if (no) return refuse('low', no);
      lay(g, at, seat, play, ctx);
    },
    why(at, seat, move) {
      if (move.pass) return 'You lead: play something.';
      if (!Array.isArray(move.cards)) return '';
      if (!move.cards.every((card) => at.hands[seat]!.includes(card))) return 'That card is not in your hand.';
      const top = topOf(at);
      const play = g.plays(at, move.cards).find((one) => one.cards.length === move.cards!.length);
      if (!play) return 'Those cards do not go together.';
      return top ? 'That does not beat what lies there.' : (g.leads?.(at, seat, play) ?? '');
    },
    say(before, seat, move) {
      return g.say?.(before, seat, move) ?? (move.pass ? 'Passes' : move.cards!.map(cardName).join(' '));
    },
    likes: (at, seat) => g.likes?.(at, seat) ?? likes(g, at, seat),
  });
}
