// Twenty-One: every seat plays its own hand against the dealer, who plays by
// rule. Pontoon is the same table with other options: both of the dealer's
// cards face down, five cards as a trick, and ties to the dealer.
import { alike, cardName, choice, copy, defineGame, div, flag, pack, refuse, type Card, type Refusal, type Rng } from '../../kit/rules/index.ts';
import { choose } from './bot.ts';
import { START, STAKES, dealerDraws, forNatural, free, isDone, isNatural, isTrick, mayDouble, mayStand, pip, sumOf, total, type O } from './hand.ts';

export const options = {
  hands: choice('Hands', [[5, '5'], [10, '10'], [20, '20']], 10, 'How many are played before the points are compared.'),
  count: choice('Count', [['points', 'Points'], ['wins', 'Hands won']], 'points', 'Hands won: no stakes, so no doubling, splitting or insurance either.'),
  decks: choice('Packs', [[1, '1'], [2, '2'], [6, '6']], 1, 'How many are shuffled together.'),
  soft: choice('Dealer with a soft 17', [['stand', 'Stands'], ['hit', 'Hits']], 'stand', 'Soft: 17 with an ace that counts 11.'),
  natural: choice('A natural wins', [['one', 'The stake'], ['three', '3 for 2'], ['two', 'Double']], 'three', 'A natural is an ace and a ten, jack, queen or king as the first two cards.'),
  tie: choice('A tie', [['back', 'Costs nothing'], ['dealer', 'Is the dealer’s']], 'back'),
  double: choice('Double', [['off', 'Off'], ['nine', 'On 9 to 11'], ['any', 'Any two cards'], ['buy', 'Buy cards']], 'any', 'Stake as much again for one last card. Buy: as often as you like, and go on after it.'),
  split: choice('Split a pair', [[0, 'Off'], [1, 'Once'], [3, 'Up to 4 hands']], 3, 'Play two cards that count the same as two hands.'),
  insurance: flag('Insurance', false, 'When the dealer shows an ace: half your stake more, won back double if it is a natural.'),
  five: flag('Five-card trick', false, 'Five cards that are not over 21 beat all but a natural, and win double.'),
  least: choice('Stand on', [[0, 'Any count'], [15, '15 or more']], 0),
  hole: choice('Dealer’s cards', [['one', 'One face up'], ['both', 'Both face down']], 'one'),
  words: choice('Words', [['hit', 'Hit and stand'], ['twist', 'Twist and stick']], 'hit'),
};

export type Act = 'hit' | 'stand' | 'double' | 'split';
/** Exactly one of them. `ready` takes the place of a stake where only hands are counted. */
export interface Move {
  stake?: number;
  ready?: true;
  insure?: boolean;
  act?: Act;
}
export type End = 'natural' | 'trick' | 'won' | 'tie' | 'lost' | 'over';
export interface Hand {
  cards: Card[];
  /** What it was dealt for, and what is on it now. */
  base: number;
  stake: number;
  /** A card was taken without putting in more. */
  hit: boolean;
  /** One of a pair that was split: no natural. */
  part: boolean;
  done: boolean;
  /** How it came out, once the dealer has played. */
  end: End | null;
  won: number;
}
export interface Player {
  /** Points; or hands won, where those are counted. */
  score: number;
  lost: number;
  /** The stake for the next hand; 0 where none is needed, null until it is chosen. */
  next: number | null;
  /** Put in against a natural of the dealer's; null until it is chosen. */
  safe: number | null;
  /** Lies on the table until the next deal. */
  hands: Hand[];
  /** What the last deal changed. */
  won: number;
}
/** What everyone at the table can see. */
interface Open {
  o: O;
  seats: Player[];
  /** 'stake' is also the time to look at how the last hand came out. */
  phase: 'stake' | 'insure' | 'play';
  /** The seat to play, and which of its hands. */
  turn: number;
  hand: number;
  /** Hands dealt so far. */
  no: number;
  /** The dealer's cards have been turned over. */
  shown: boolean;
  /** The cards were shuffled for this deal. */
  shuffled: boolean;
}
export interface State extends Open {
  dealer: Card[];
  /** Face down. Its end is its top. */
  shoe: Card[];
  /** Packs opened since the last shuffle, so that no card is there twice. */
  packs: number;
}
export interface View extends Open {
  /** null for a card that lies face down. */
  dealer: (Card | null)[];
  shoe: number;
}

const sum = (list: number[]): number => list.reduce((all, one) => all + one, 0);
const plays = (at: Open, seat: number): boolean => at.o.count === 'wins' || at.seats[seat]!.score >= STAKES[0]!;
const waiting = (at: State): number[] =>
  at.phase === 'play' ? [at.turn]
  : at.seats.flatMap((one, seat) => ((at.phase === 'stake' ? plays(at, seat) && one.next === null : one.hands.length && one.safe === null) ? [seat] : []));

function legal(at: State, seat: number): Move[] {
  const { o } = at;
  const player = at.seats[seat]!;
  if (at.phase === 'stake') return o.count === 'wins' ? [{ ready: true }] : STAKES.filter((stake) => stake <= player.score).map((stake) => ({ stake }));
  if (at.phase === 'insure') return [{ insure: false }, { insure: true }];
  const hand = player.hands[at.hand]!;
  const { cards, base } = hand;
  const more = o.count === 'points' && free(player) >= base;
  const moves: Move[] = [];
  if (mayStand(o, sumOf(cards))) moves.push({ act: 'stand' });
  moves.push({ act: 'hit' });
  if (more && mayDouble(o, sumOf(cards), hand.hit)) moves.push({ act: 'double' });
  if (more && cards.length === 2 && pip(cards[0]!) === pip(cards[1]!) && player.hands.length <= o.split) moves.push({ act: 'split' });
  return moves;
}

function why(at: State, seat: number, move: Move): Refusal {
  if (at.phase === 'stake') return at.o.count === 'points' && move.stake !== undefined ? refuse('stake', STAKES.includes(move.stake) ? 'You do not have that many points.' : 'Choose one of the stakes.') : refuse('move', 'The next hand is not dealt yet.');
  if (at.phase === 'insure') return refuse('move', 'Say first whether you want insurance.');
  const player = at.seats[seat]!;
  if (move.act === 'stand') return refuse('stand', `You need ${at.o.least} or more for that.`);
  if (move.act === 'double' || move.act === 'split') return refuse(move.act, free(player) < player.hands[at.hand]!.base ? 'You do not have the points for that.' : move.act === 'split' ? 'You cannot split this hand.' : 'You cannot put in more on this hand.');
  return refuse('move', 'That is not a move.');
}

type Tell = (kind: string, data?: unknown) => void;

function draw(at: State, rng: Rng): Card {
  // The cards ran out in the middle of a hand: another pack is opened.
  if (!at.shoe.length) at.shoe = pack(rng).map((card) => at.packs * 64 + card), at.packs++;
  return at.shoe.pop()!;
}

function dealOut(at: State, rng: Rng, tell: Tell): void {
  const { o } = at;
  const seats = at.seats.filter((one) => one.next !== null);
  at.shuffled = at.shoe.length < Math.max(6 * (seats.length + 1), 13 * o.decks);
  if (at.shuffled) {
    at.shoe = pack(rng, { decks: o.decks });
    at.packs = o.decks;
  }
  Object.assign(at, { no: at.no + 1, dealer: [], shown: false, turn: 0, hand: 0 });
  for (const one of at.seats) {
    const stake = one.next ?? 0;
    one.hands = one.next === null ? [] : [{ cards: [], base: stake, stake, hit: false, part: false, done: false, end: null, won: 0 }];
    Object.assign(one, { next: null, safe: null, won: 0 });
  }
  for (let round = 0; round < 2; round++) {
    for (const one of seats) one.hands[0]!.cards.push(draw(at, rng));
    at.dealer.push(draw(at, rng));
  }
  tell('deal', { shuffled: at.shuffled });
  for (const one of seats) {
    // Whoever has not half a stake to spare is not asked.
    if (free(one) < div(one.hands[0]!.stake, 2)) one.safe = 0;
  }
  if (o.insurance && o.count === 'points' && o.hole === 'one' && pip(at.dealer[0]!) === 1 && seats.some((one) => one.safe === null)) at.phase = 'insure';
  else look(at, rng, tell);
}

/** The dealer looks at the cards first: a natural ends the hand before anyone plays. */
function look(at: State, rng: Rng, tell: Tell): void {
  at.phase = 'play';
  if (isNatural(at.dealer)) return settle(at, rng, tell);
  for (const { hands } of at.seats) for (const hand of hands) hand.done = isNatural(hand.cards);
  if (at.seats.some(({ hands }) => hands[0]?.done)) tell('chime');
  onward(at, rng, tell);
}

/** To the next hand that is still to be played, or to the dealer. */
function onward(at: State, rng: Rng, tell: Tell): void {
  for (let seat = at.turn; seat < at.seats.length; seat++) {
    const hand = at.seats[seat]!.hands.findIndex((one) => !one.done);
    if (hand < 0) continue;
    Object.assign(at, { turn: seat, hand });
    return;
  }
  settle(at, rng, tell);
}

const beats = (hand: Hand): boolean => isNatural(hand.cards) && !hand.part;

function settle(at: State, rng: Rng, tell: Tell): void {
  const { o, dealer } = at;
  const natural = isNatural(dealer);
  const inPlay = (hand: Hand) => total(sumOf(hand.cards)) <= 21 && !beats(hand);
  // With every hand over 21 or a natural there is nothing left to draw for.
  if (!natural && at.seats.some(({ hands }) => hands.some(inPlay))) while (dealerDraws(o, sumOf(dealer))) dealer.push(draw(at, rng));
  at.shown = true;
  // Hands in order: 30 a natural, 22 a five-card trick, 0 over.
  const rate = (cards: Card[], first: boolean) => {
    const all = sumOf(cards);
    return first && isNatural(cards) ? 30 : isTrick(o, all) ? 22 : total(all) > 21 ? 0 : total(all);
  };
  const theirs = rate(dealer, true);
  for (const one of at.seats) {
    if (!one.hands.length) continue;
    for (const hand of one.hands) {
      const mine = rate(hand.cards, !hand.part);
      if (!mine) hand.end = 'over';
      else if (mine > theirs) hand.end = mine === 30 ? 'natural' : mine === 22 ? 'trick' : 'won';
      else hand.end = mine === theirs && o.tie === 'back' ? 'tie' : 'lost';
      const { stake } = hand;
      hand.won = { natural: forNatural(o, stake), trick: 2 * stake, won: stake, tie: 0, lost: 0 - stake, over: 0 - stake }[hand.end];
      hand.done = true;
      if (o.count === 'wins' && mine > theirs) hand.won = 1;
    }
    one.won = sum(one.hands.map((hand) => hand.won)) + (one.safe ? (natural ? 2 * one.safe : 0 - one.safe) : 0);
    one.score += one.won;
    if (one.hands.some(({ end }) => end === 'lost' || end === 'over')) one.lost++;
  }
  at.phase = 'stake';
  tell('dealer', { cards: dealer.length });
}

function put(at: State, seat: number, act: Act, rng: Rng, tell: Tell): void {
  const { o } = at;
  const player = at.seats[seat]!;
  const hand = player.hands[at.hand]!;
  const card = (to: Hand) => {
    to.cards.push(draw(at, rng));
    tell('draw', { seat });
  };
  if (act === 'stand') {
    hand.done = true;
    tell('pass', { seat });
  } else if (act === 'split') {
    const other: Hand = { ...hand, cards: [hand.cards.pop()!], part: true };
    hand.part = true;
    player.hands.splice(at.hand + 1, 0, other);
    tell('slide', { seat });
    for (const one of [hand, other]) {
      card(one);
      // A split ace gets one card and no more.
      one.done = pip(one.cards[0]!) === 1 || isDone(o, sumOf(one.cards));
    }
  } else {
    if (act === 'double') {
      hand.stake += hand.base;
      tell('stone', { seat });
    } else hand.hit = true;
    card(hand);
    hand.done = isDone(o, sumOf(hand.cards)) || (act === 'double' && o.double !== 'buy');
    if (total(sumOf(hand.cards)) > 21) tell('bust', { seat });
  }
  if (hand.done) onward(at, rng, tell);
}

export const game = defineGame<typeof options, State, Move, View>({
  options,
  check: (o) => (o.insurance && o.hole === 'both' ? 'Insurance goes by the dealer’s ace, so one of the dealer’s cards has to lie face up.' : null),
  seats: [1, 5],
  setup(o, seats) {
    const start = o.count === 'points' ? START : 0;
    return {
      o, phase: 'stake', turn: 0, hand: 0, no: 0, shown: false, shuffled: false, dealer: [], shoe: [], packs: 0,
      seats: Array.from({ length: seats }, () => ({ score: start, lost: 0, next: null, safe: null, hands: [], won: 0 })),
    };
  },
  turn: waiting,
  moves: legal,
  play(at, seat, move, ctx) {
    if (!legal(at, seat).some((one) => alike(one, move))) return why(at, seat, move);
    const player = at.seats[seat]!;
    if (at.phase === 'play') return put(at, seat, move.act!, ctx.rng, ctx.note);
    if (at.phase === 'stake') {
      player.next = move.stake ?? 0;
      ctx.note(move.stake ? 'stone' : 'tap', { seat });
      if (!waiting(at).length) dealOut(at, ctx.rng, ctx.note);
      return;
    }
    player.safe = move.insure ? div(player.hands[0]!.stake, 2) : 0;
    ctx.note(move.insure ? 'stone' : 'tap', { seat });
    if (!waiting(at).length) look(at, ctx.rng, ctx.note);
  },
  over(at) {
    if (at.phase !== 'stake' || !at.no) return null;
    const { o, seats } = at;
    const scores = seats.map((one) => one.score);
    const alone = seats.length === 1;
    const able = scores.filter((_, seat) => plays(at, seat)).length;
    const ended = at.no >= o.hands;
    // The last one who can stake has more than all the others.
    if (!ended && able > (alone ? 0 : 1)) return null;
    // With nothing at all nobody wins.
    const best = alone ? (o.count === 'wins' ? seats[0]!.lost : START) + 1 : Math.max(1, ...scores);
    const reason = ended ? `${{ 5: 'Five', 10: 'Ten', 20: 'Twenty' }[o.hands]} hands played` : alone ? 'Too few points to play on' : able ? 'Nobody else has the points to play on' : 'Nobody has the points to play on';
    return { winners: scores.flatMap((score, seat) => (score >= best ? [seat] : [])), reason, scores };
  },
  view(at) {
    const { shoe, packs, dealer, ...open } = at;
    return { ...open, dealer: dealer.map((card, n) => (at.shown || (n === 0 && at.o.hole === 'one') ? card : null)), shoe: shoe.length };
  },
  bot: (view, { seat, level, moves, rng }) => choose(view, seat, level, moves!, rng),
  // The page turns the dealer's cards one by one; then everyone wants a look at how it came out.
  pace: (at) => (at.phase === 'stake' ? (at.no ? 1500 + 480 * at.dealer.length : 500) : at.phase === 'insure' ? 900 : 1050),
  say(before, seat, move) {
    if (move.ready) return '';
    if (move.stake) return `Stakes ${move.stake}`;
    if (move.insure !== undefined) return move.insure ? 'Takes insurance' : '';
    const twist = before.o.words === 'twist';
    if (move.act === 'stand') return `${twist ? 'Sticks' : 'Stands'} on ${total(sumOf(before.seats[seat]!.hands[before.hand]!.cards))}`;
    if (move.act === 'split') return 'Splits';
    const card = before.shoe.at(-1);
    const did = move.act === 'hit' ? (twist ? 'Twists' : 'Hits') : before.o.double === 'buy' ? 'Buys' : 'Doubles';
    return card === undefined ? did : `${did}: ${cardName(card)}`;
  },
  // A card once seen would tell what to do.
  undo: 'never',
  redeal(at, _seat, rng) {
    if (at.shown || !at.dealer.length) {
      rng.shuffle(at.shoe);
      return at;
    }
    const shows = at.o.hole === 'one' ? 1 : 0;
    const from = copy(at.dealer).slice(shows).concat(at.shoe);
    do {
      rng.shuffle(from);
      at.dealer = [...at.dealer.slice(0, shows), ...from.slice(0, 2 - shows)];
      // Once anyone plays, everyone knows that the dealer has no natural.
    } while (at.phase === 'play' && isNatural(at.dealer));
    at.shoe = from.slice(2 - shows);
    return at;
  },
});
