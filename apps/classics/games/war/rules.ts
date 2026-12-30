// War. Everyone turns up a card at once and the highest takes them all; a tie
// is a war, fought with more cards. With three in hand each card is chosen, and
// luck becomes a game of nerve.
import { ACE, cardName, choice, defineGame, div, flag, high, isJoker, pack, rank, refuse, take, type Card, type PlayCtx, type Rng, type Values } from '../../kit/rules/index.ts';

const options = {
  battles: choice('Play', [[26, '26 battles'], [52, '52 battles'], [100, '100 battles'], [0, 'To the end']], 26, 'Then the most cards win. To the end: until one player has them all, or for 250 battles.'),
  hand: flag('Three in hand', false, 'You hold three cards and choose which one to play.'),
  down: choice('Face down in a war', [[1, 'One'], [3, 'Three'], [5, 'Five']], 3, 'How many cards each player adds to a war before the one that fights.'),
  rising: flag('Rising stakes', false, 'After every 40 battles each player adds one more card, face down, to every battle. Games to the end finish much sooner.'),
  aces: choice('Aces', [['high', 'High'], ['low', 'Low']], 'high', 'High: an ace beats a king. Low: a two beats an ace.'),
  jokers: flag('Jokers', false, 'Two more cards, which beat all the others.'),
  pack: choice('Pack', [['full', '52 cards'], ['short', '32 cards']], 'full', 'The short pack has sevens to aces, so there are more wars.'),
  turning: choice('Turning', [['tap', 'Each taps'], ['auto', 'By itself'], ['fast', 'Fast']], 'tap', 'By itself, or fast: cards turn up on their own, and only a war waits for a tap.'),
};
export type O = Values<typeof options>;

/** Turn up the top card, or play this one from the hand. */
export interface Move {
  turn?: true;
  card?: Card;
}
/** What a seat put down in one round of a battle. The first round is the battle, the next ones are wars. */
export interface Lay<C = Card> {
  round: number;
  down: C[];
  up: C;
}
export interface End {
  winners: number[];
  reason: string;
  scores: number[];
}
/** What everyone at the table can see. */
interface Open {
  o: O;
  seats: number;
  /** Which battle this is, from 1. */
  battle: number;
  /** 0 for the battle itself, then 1 for each war in it. */
  round: number;
  /** The seats that can still win this battle. */
  fight: number[];
  /** Those of them that have yet to put a card down. */
  wait: number[];
  /** Who won the battle, or -1 while it goes on. */
  won: number;
  /** Nobody in the war had a card left: all take back their own. */
  back: boolean;
  end: End | null;
}
export interface State extends Open {
  /** Face down. Its end is its top, and what is won goes under it. */
  piles: Card[][];
  hands: Card[][];
  lanes: Lay[][];
}
export interface View extends Open {
  /** How many cards each player still to turn lays face down first. */
  down: number;
  /** The last battle, unless it leaves the leaders level. */
  last: number;
  hand: Card[];
  /** Cards each seat has, in its pile and its hand. */
  counts: number[];
  /** Null for a card that is still face down to this seat. */
  lanes: Lay<Card | null>[][];
}

/** Stakes rise after so many battles, and most games to the end are over in about a hundred. */
const STEP = 40;
/** To the end stops here: some games would go round for ever. */
const LONGEST = 250;
/** Battles added while the leaders are level. */
const EXTRA = 10;
const HAND = 3;

export const power = (o: O, card: Card): number => (isJoker(card) ? 15 : o.aces === 'low' && rank(card) === ACE ? 1 : high(card));
const lastBattle = (o: O): number => o.battles || LONGEST;
/** Cards each player lays face down in every battle by now. */
const stakes = (at: Open): number => (at.o.rising ? div(at.battle - 1, STEP) : 0);
/** The same for the round that is on: a war never asks for less than a battle. */
const downs = (at: Open): number => Math.max(stakes(at), at.round ? at.o.down : 0);
/** Whether the battle is decided, and its cards lie there to be looked at. */
const settled = (at: Pick<Open, 'won' | 'back'>): boolean => at.won >= 0 || at.back;
/** Whether the cards of a round lie face up by now. */
const shown = (at: Open, lay: { round: number }): boolean => lay.round < at.round || settled(at);
const held = (at: Pick<State, 'piles' | 'hands'>, seat: number): number => at.piles[seat]!.length + at.hands[seat]!.length;
const cardsOf = (lane: Lay[]): Card[] => lane.flatMap((lay) => [...lay.down, lay.up]);
const facesOf = (o: O) => (one: Card): boolean => isJoker(one) || o.pack === 'full' || rank(one) === ACE || rank(one) >= 6;
const whole = (o: O, rng: Rng): Card[] => pack(rng, { jokers: o.jokers ? 2 : 0, keep: facesOf(o) });

function refill(at: Pick<State, 'o' | 'piles' | 'hands'>, seat: number, slot = 0): void {
  const hand = at.hands[seat]!, pile = at.piles[seat]!;
  // The new card takes the place of the one played, so that the others stay where they are.
  while (at.o.hand && hand.length < HAND && pile.length) hand.splice(Math.min(slot, hand.length), 0, pile.pop()!);
}

function lay(at: State, seat: number, card?: Card): void {
  const pile = at.piles[seat]!, hand = at.hands[seat]!;
  // Short of cards, the last one still fights face up.
  const least = card === undefined ? 1 : 0;
  const down = pile.splice(Math.max(least, pile.length - downs(at))).reverse();
  const slot = card === undefined ? 0 : hand.indexOf(card);
  if (card !== undefined) take(hand, card);
  at.lanes[seat]!.push({ round: at.round, down, up: card ?? pile.pop()! });
  refill(at, seat, slot);
  at.wait = at.wait.filter((one) => one !== seat);
}

/** Every card is down: turn them up and see who has the highest. */
function decide(at: State): void {
  const best = Math.max(...at.fight.map((seat) => power(at.o, at.lanes[seat]!.at(-1)!.up)));
  const top = at.fight.filter((seat) => power(at.o, at.lanes[seat]!.at(-1)!.up) === best);
  at.fight = top;
  if (top.length === 1) at.won = top[0]!;
  else {
    // Whoever has no more cards stays in with the last one turned up.
    at.wait = top.filter((seat) => held(at, seat) > 0);
    if (at.wait.length) at.round++;
    else at.back = true;
  }
  if (settled(at)) at.end = finish(at);
}

function finish(at: State): End | null {
  const pot = at.lanes.map((lane) => cardsOf(lane).length);
  const all = pot.reduce((sum, one) => sum + one, 0);
  const scores = at.lanes.map((_, seat) => held(at, seat) + (at.back ? pot[seat]! : seat === at.won ? all : 0));
  const alive = scores.flatMap((score, seat) => (score ? [seat] : []));
  if (alive.length === 1) return { winners: alive, reason: 'Every card won', scores };
  if (at.battle < lastBattle(at.o)) return null;
  const most = Math.max(...scores);
  const winners = scores.flatMap((score, seat) => (score === most ? [seat] : []));
  if (winners.length === 1) return { winners, reason: `Most cards after ${at.battle} battles`, scores };
  return at.battle < lastBattle(at.o) + EXTRA ? null : { winners: winners.length === at.seats ? [] : winners, reason: `Still level after ${at.battle} battles`, scores };
}

/** The cards on the table go to whoever won them, and the next battle begins. */
function collect(at: State, rng: Rng): void {
  // In a mixed order: picked up in a fixed one, two packs can go round for ever.
  const take = (seat: number, cards: Card[]) => at.piles[seat]!.unshift(...rng.shuffle(cards));
  if (at.back) at.lanes.forEach((lane, seat) => take(seat, cardsOf(lane)));
  else take(at.won, at.lanes.flatMap(cardsOf));
  at.lanes = at.lanes.map(() => []);
  for (let seat = 0; seat < at.seats; seat++) refill(at, seat);
  const alive = at.lanes.flatMap((_, seat) => (held(at, seat) ? [seat] : []));
  Object.assign(at, { battle: at.battle + 1, round: 0, fight: alive, wait: [...alive], won: -1, back: false });
}

/** The next thing the table does by itself, and when. */
function plan(at: State, ctx: PlayCtx): void {
  const fast = at.o.turning === 'fast';
  if (at.end) return ctx.wake(0);
  // A war is worth a longer look, and so are cards that were at stake.
  if (settled(at)) return ctx.wake(at.round ? (fast ? 1900 : 2700) : (fast ? 800 : 1350) + 120 * stakes(at));
  if (at.o.turning !== 'tap' && !at.round) ctx.wake(fast ? 260 : 500);
}
function reveal(at: State, ctx: PlayCtx): void {
  decide(at);
  ctx.note('flip');
  if (!settled(at)) ctx.note('thud', { war: at.round });
  else if (at.round && at.won >= 0) ctx.note('chime', { seat: at.won });
  plan(at, ctx);
}

// ---------- the computer player, for three in hand ----------

/** What this seat's rivals may hold: cards it cannot see, dealt at random. */
function guess(view: View, seat: number, rng: Rng): Card[][] {
  const seen = new Set([...view.hand, ...view.lanes.flatMap((lane) => lane.flatMap((lay) => [...lay.down, lay.up]))]);
  const unseen = whole(view.o, rng).filter((card) => !seen.has(card));
  return view.fight.filter((one) => one !== seat).map((one) => {
    // Out of cards, they fight on with the one they turned last.
    const last = view.lanes[one]!.at(-1);
    if (!view.wait.includes(one) && last && last.round < view.round) return [last.up!];
    // One who has already sent a card had it in hand beside those left.
    return unseen.splice(0, Math.min(HAND, view.counts[one]! + (view.wait.includes(one) ? 0 : 1)));
  });
}

/**
 * Weighs each card against hands the others may hold. Winning is worth the
 * cards on the table. A strong card spent on little, or lost, is worth
 * something too: it could have won more another time. How much was found by
 * playing thousands of games: thrift wins them, and boldness only the wars.
 */
function weigh(view: View, seat: number, deals: number, thrift: number, rng: Rng): Card {
  const { o, hand, lanes } = view;
  const pot = lanes.reduce((sum, lane) => sum + lane.reduce((all, lay) => all + lay.down.length + 1, 0), 0) + view.fight.length * (view.down + 1);
  const own = hand.map((card) => ({ card, power: power(o, card), total: 0 }));
  for (let k = 0; k < deals; k++) {
    // One in three rivals plays any card, the rest the highest they hold.
    const rivals = Math.max(...guess(view, seat, rng).map((cards) => Math.max(...(rng.chance(1, 3) ? [rng.pick(cards)] : cards).map((card) => power(o, card)))));
    for (const one of own) {
      const at = one.power - rivals;
      one.total += at > 0 ? 100 * pot : at === 0 ? 50 * pot : 0;
    }
  }
  const worth = (one: (typeof own)[number]) => div(one.total, deals) - one.power * thrift;
  return own.reduce((best, one) => (worth(one) > worth(best) ? one : best)).card;
}
export const game = defineGame<typeof options, State, Move, View>({
  options,
  check: (o) => (o.hand && o.turning !== 'tap' ? 'With three in hand each player chooses a card, so cards cannot turn by themselves.' : null),
  seats: [2, 4],
  setup(o, seats, ctx) {
    const cards = whole(o, ctx.rng);
    // Cards that do not go round evenly are put aside.
    const each = div(cards.length, seats);
    const all = Array.from({ length: seats }, (_, seat) => seat);
    const at: State = {
      o, seats, battle: 1, round: 0, fight: all, wait: [...all], won: -1, back: false, end: null,
      piles: all.map((seat) => cards.slice(seat * each, (seat + 1) * each)), hands: all.map(() => []), lanes: all.map(() => []),
    };
    for (const seat of all) refill(at, seat);
    ctx.note('deal');
    plan(at, ctx);
    return at;
  },
  turn: (at) => (at.end || settled(at) || (at.o.turning !== 'tap' && !at.round) ? [] : at.wait),
  moves: (at, seat) => (at.o.hand ? at.hands[seat]!.map((card) => ({ card })) : [{ turn: true }]),
  play(at, seat, move, ctx) {
    if (at.o.hand ? move.turn !== undefined || !at.hands[seat]!.includes(move.card!) : move.turn !== true || move.card !== undefined) {
      return refuse('move', at.o.hand ? 'Choose a card from your hand.' : 'Turn up your top card.');
    }
    lay(at, seat, move.card);
    ctx.note('play', { seat });
    if (!at.wait.length) reveal(at, ctx);
  },
  wake(at, ctx) {
    if (settled(at)) {
      ctx.note('take', { seat: at.won });
      collect(at, ctx.rng);
      return plan(at, ctx);
    }
    for (const seat of [...at.wait]) lay(at, seat);
    ctx.note('play');
    reveal(at, ctx);
  },
  over: (at) => at.end,
  view(at, seat) {
    const { piles, hands, lanes, ...open } = at;
    return {
      ...open,
      down: downs(at),
      last: lastBattle(at.o),
      hand: seat === null ? [] : hands[seat]!,
      counts: piles.map((_, one) => held(at, one)),
      lanes: lanes.map((lane, one) => lane.map((lay) => ({
        round: lay.round,
        // What was at stake is turned over once the war is won.
        down: settled(at) ? lay.down : lay.down.map(() => null),
        up: shown(at, lay) || (at.o.hand && one === seat) ? lay.up : null,
      }))),
    };
  },
  bot(view, { seat, level, rng, moves }) {
    if (!view.o.hand || view.hand.length <= 1) return moves![0]!;
    if (level === 1) return rng.pick(moves!);
    return { card: weigh(view, seat, level === 2 ? 3 : 120, level === 2 ? 28 : 50, rng) };
  },
  // Not all at the same moment, and never so slow that a tap has to wait.
  pace: (at, seat) => (at.o.hand ? 800 : 330) + ((at.battle * 37 + at.round * 53 + seat * 211) % 400) + (at.round ? 700 : 0),
  say(before, seat, move) {
    if (before.wait.length > 1) return '';
    // Only the last card down shows them all.
    const at: State = JSON.parse(JSON.stringify(before));
    lay(at, seat, move.card);
    decide(at);
    const card = (one: number) => cardName(at.lanes[one]!.at(-1)!.up);
    if (at.won < 0) return at.back ? 'All take back' : `War: ${at.fight.map(card).join(' ')}`;
    // It may be another seat's card that won, so the words do not lean on whose move it was.
    const other = at.lanes.findIndex((lane, one) => one !== at.won && lane.length);
    const pot = at.lanes.flatMap(cardsOf).length;
    return pot === 2 ? `${card(at.won)} beats ${card(other)}` : `${card(at.won)} takes ${pot}`;
  },
  // A card once seen cannot be unseen, and in this game it is all there is.
  undo: 'never',
  // Not marked `hidden`: that would have the page ask to pass a shared device on
  // before every card, and in most variants nobody knows more than the others.
  // With three in hand the view asks for it itself.
  redeal(at, seat, rng) {
    const open = (lay: Lay, one: number) => shown(at, lay) || (at.o.hand && one === seat);
    const spots: { list: Card[]; n: number }[] = [];
    const hide = (list: Card[]) => list.forEach((_, n) => spots.push({ list, n }));
    at.piles.forEach(hide);
    at.hands.forEach((hand, one) => one !== seat && hide(hand));
    const ups = at.lanes.flatMap((lane, one) => lane.filter((lay) => !open(lay, one)));
    const upCards = ups.map((lay) => lay.up);
    hide(upCards);
    if (!settled(at)) for (const lay of at.lanes.flat()) hide(lay.down);
    const cards = rng.shuffle(spots.map(({ list, n }) => list[n]!));
    spots.forEach(({ list, n }, k) => (list[n] = cards[k]!));
    ups.forEach((lay, n) => (lay.up = upCards[n]!));
    return at;
  },
});
