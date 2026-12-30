// Spades: say how many tricks you will take, then take them. Spades are always
// trump. The tricks themselves are the engine's; the bids, the bags, the way
// two players pick their cards and the score are here.
import { choice, div, face, flag, high, isJoker, SPADES, suit, type Card, type Values } from '../../kit/rules/index.ts';
import { bidding, open, plain, playedTo, trickGame, type Look, type Move as Any, type Open, type State as At, type Step, type View as Seen } from '../../kit/engines/tricks/rules.ts';

const options = {
  partners: flag('Partners', true, 'Partners sit across and add up what they bid. Off: everyone for themselves, two to four players.'),
  nil: choice('Nil', [['off', 'None'], ['nil', '100 points'], ['blind', 'Blind too']], 'nil', 'Bid no tricks at all. Blind nil is for 200, before you look at your cards, when you are 100 points behind.'),
  bags: flag('Bags', true, 'Every ten tricks more than you bid cost 100 points.'),
  target: choice('Play to', [[0, 'One hand'], [250, '250 points'], [500, '500 points']], 500, 'After 30 hands the most points win.'),
  jokers: flag('Jokers high', false, 'The two jokers are the highest spades. The twos of clubs and hearts stay out.'),
};
export type O = Values<typeof options>;
export interface Own {
  /** Extra tricks collected so far, by seat; partners have the same. */
  bags: number[];
  /** How many times this hand filled ten bags, by seat. */
  paid: number[];
  /** Who may see their own cards: with blind nil, some choose first. */
  looked: boolean[];
  /** A spade has been played, so that spades may be led. */
  broken: boolean;
  /** Two players: the card that is looked at, or -1. Only whoever picks sees it. */
  offer: Card;
}
export interface Move extends Any {
  /** Look at your cards, instead of bidding blind nil. */
  look?: true;
  /** Two players: keep the card you look at, or take the next one unseen. */
  keep?: boolean;
}
export type State = At<O, Own>;
export type View = Seen<O, Own>;

export const NIL = 0, BLIND = -2;
const isNil = (bid: number | null): boolean => bid === NIL || bid === BLIND;
const isSpade = (card: Card): boolean => isJoker(card) || suit(card) === SPADES;
/** Aces are high, and above them the black joker, then the red one. */
const power = (card: Card): number => (isJoker(card) ? (face(card) === 52 ? 16 : 15) : high(card));
const mates = (at: Open, seat: number): number[] => at.sides.flatMap((side, n) => (side === at.sides[seat] ? [n] : []));
const sum = (seats: number[], of: (seat: number) => number): number => seats.reduce((all, n) => all + of(n), 0);
/** What a side has bid together, nil left out. */
const contract = (at: Open, seat: number): number => sum(mates(at, seat), (n) => Math.max(0, at.bids[n] ?? 0));
/** Tricks its side took, by those who bid nil or by the others. */
const took = (at: Open, seat: number, nil: boolean): number => sum(mates(at, seat), (n) => (isNil(at.bids[n]!) === nil ? at.tricks[n]! : 0));
/** The tricks that count for the bid: those that spoil a nil do not help the partner. */
const made = (at: Open, seat: number): number => took(at, seat, false);
/** Bags of this hand: tricks more than the side bid, and all that spoil a nil. */
const extra = (at: Open, seat: number): number => Math.max(0, made(at, seat) - contract(at, seat)) + took(at, seat, true);
/** One hand is over before its bags can cost much: there they are only points. */
const dear = ({ o }: Open): boolean => o.bags && o.target > 0;

// ---------- two players ----------

const HAND = 13;
/** The next card is looked at, by whoever's turn it is. */
function show(at: State): void {
  at.own.offer = at.hands[at.turn]!.length < HAND ? at.rest.at(-1)! : -1;
  if (at.own.offer >= 0) at.sure.push({ card: at.own.offer, seat: -1, by: at.turn });
}
/**
 * Two are dealt no cards. In turn they look at the top one: keep it and put the
 * next away, or put it away and keep the next. Both have seen half the pack.
 */
const picking: Step<State, Move> = {
  name: 'pick',
  begin(at) {
    if (at.seats !== 2) return;
    at.turn = 1 - at.dealer;
    show(at);
  },
  turn: (at) => (at.own.offer >= 0 ? [at.turn] : []),
  moves: () => [{ keep: true }, { keep: false }],
  play(at, seat, { keep }, ctx) {
    const two = [at.rest.pop()!, at.rest.pop()!];
    const [mine, away] = keep ? two : two.reverse();
    at.hands[seat]!.push(mine!);
    at.rest.unshift(away!);
    at.sure = at.sure.filter((one) => one.card !== at.own.offer);
    at.sure.push({ card: away!, seat: -1, by: seat });
    ctx.note('draw', { seat });
    at.turn = 1 - seat;
    show(at);
  },
  say: (_at, _seat, { keep }) => (keep ? 'Keeps the card' : 'Takes the next'),
  // Better than what comes on average.
  quick: (at) => ({ keep: isSpade(at.own.offer) || power(at.own.offer) >= 12 }),
};

// ---------- the computer player ----------

/** Tricks a hand should take, in tenths. */
function strength(at: State, hand: Card[]): number {
  const trumps = hand.filter(isSpade).map(power);
  // With fewer players there are more cards that nobody holds.
  const few = (4 - at.seats) * 6;
  // Jokers, when there are any, are the two best spades: the rest move down.
  const top = at.o.jokers ? 16 : 14;
  let tenths = trumps.reduce((much, one) => much + (one === top ? 10 : one === top - 1 ? 9 : one === top - 2 ? (trumps.length > 2 ? 7 : 3) : one === top - 3 && trumps.length > 3 ? 4 : 0), 0) + Math.max(0, trumps.length - 3) * 7;
  for (const s of [0, 1, 2]) {
    const cards = hand.filter((card) => !isSpade(card) && suit(card) === s).map(power);
    if (cards.includes(14)) tenths += cards.length > 5 ? 7 : 9;
    if (cards.includes(13)) tenths += Math.min(9, (cards.length < 2 ? 2 : cards.length > 5 ? 4 : 6) + few);
    if (cards.includes(12) && cards.length > 2) tenths += (cards.length > 5 ? 0 : 2) + few;
    if (cards.length < 2 && trumps.length > 1) tenths += cards.length ? 4 : 7;
  }
  return tenths;
}
/** The bid that a hand is worth by itself. A little bold: a bag more costs less than ten points not bid. */
const fair = (at: State, hand: Card[]): number => Math.max(1, div(strength(at, hand) + 8, 10));
/** How likely a hand is to be made to take a trick: 0 is safe. */
function risk(hand: Card[]): number {
  let much = 0;
  for (const s of [0, 1, 2, 3]) {
    const cards = hand.filter((card) => (isSpade(card) ? SPADES : suit(card)) === s).map(power).sort((a, b) => a - b);
    if (s === SPADES) much += cards.reduce((so, one) => so + Math.max(0, one - 8) * 2, 0) + Math.max(0, cards.length - 3) * 5;
    else cards.slice(0, 4).forEach((one, k) => (much += Math.max(0, one - 5 - k * 3)));
  }
  return much;
}

function likes(look: Look, at: State): (card: Card) => number {
  const { seat } = look;
  const nil = (n: number) => isNil(at.bids[n]!) && !at.tricks[n];
  if (nil(seat)) return (card) => plain(look, card, -100);
  const partner = mates(at, seat).find((n) => n !== seat);
  const need = contract(at, seat) - made(at, seat);
  // Play over a partner who bid nil.
  if (partner !== undefined && nil(partner)) return (card) => look.takes(card) * 2 + (look.after.includes(partner) || look.by === partner ? look.power(card) * 4 : 0) - look.keep(card);
  // Once that nil is lost, a trick of theirs is only a bag, and yours is still needed.
  if (partner !== undefined && isNil(at.bids[partner]!) && need > 0) return (card) => look.takes(card) * 2 - look.keep(card);
  const left = look.hand.length;
  // Once the bid is made, more tricks are only bags, unless they break the others.
  const short = at.sides.some((side, n) => side !== at.sides[seat] && contract(at, n) - made(at, n) >= Math.max(1, left - 2));
  // Whoever lost a nil leaves the tricks to the partner.
  const wish = need > 0 && !isNil(at.bids[seat]!) ? 100 : short ? 70 : dear(at) ? -40 : 30;
  // A nil on the other side is worth more than any trick: play low before them, and leave them a trick they are winning.
  const prey = at.sides.flatMap((side, n) => (side !== at.sides[seat] && nil(n) ? [n] : []));
  const caught = prey.includes(look.by);
  if (caught || prey.some((n) => look.after.includes(n))) return (card) => plain(look, card, Math.min(wish, 40)) - look.power(card) * 5 - (caught ? look.takes(card) * 3 : 0);
  return (card) => plain(look, card, wish);
}

const bids = bidding<State>({
  rounds: 'once',
  bids: (at, seat) => [...(at.o.nil === 'off' ? [] : [NIL]), ...at.hands[seat]!.map((_, n) => n + 1)],
  words: (bid) => (bid === NIL ? 'nil' : bid === BLIND ? 'blind nil' : String(bid)),
  quick(at, seat) {
    const hand = at.hands[seat]!;
    // Without a partner nobody covers a nil, and three have seventeen cards each: too many.
    const dare = at.o.partners ? 3 : at.seats === 3 ? 0 : 1;
    return at.o.nil !== 'off' && risk(hand) < dare ? NIL : fair(at, hand);
  },
  tries(at, seat) {
    const hand = at.hands[seat]!;
    const about = fair(at, hand);
    return [...(at.o.nil !== 'off' && risk(hand) < 12 ? [NIL] : []), about, about + 1, ...(about > 1 ? [about - 1] : [])];
  },
});

export const game = trickGame<typeof options, Own, Move>({
  options,
  check: (o) => (o.nil === 'blind' && !o.target ? 'Blind nil is for whoever is behind, and in one hand nobody is.' : null),
  seats: (o) => (o.partners ? [4, 4] : [2, 4]),
  sides: (o, seats) => Array.from({ length: seats }, (_, n) => (o.partners ? n % 2 : n)),
  // Fifty-two cards, or fifty-one for three: the twos of clubs, hearts and diamonds make room, in that order.
  pack: (o, seats) => {
    const out = [1, 27, 14].slice(0, (o.jokers ? 2 : 0) + (seats === 3 ? 1 : 0));
    return Array.from({ length: o.jokers ? 54 : 52 }, (_, card) => card).filter((card) => !out.includes(card));
  },
  each: (at) => (at.seats === 2 ? 0 : at.seats === 3 ? 17 : HAND),
  dealt(at) {
    const { o, scores } = at;
    const best = Math.max(...scores);
    at.trump = SPADES;
    at.own = {
      bags: at.own.bags ?? scores.map(() => 0), paid: scores.map(() => 0), broken: false, offer: -1,
      looked: scores.map((score) => o.nil !== 'blind' || at.seats === 2 || best - score < 100),
    };
  },
  steps: [picking, {
    ...bids,
    moves: (at, seat) => (at.own.looked[seat] ? bids.moves(at, seat) : [{ look: true }, { bid: BLIND }]),
    play(at, seat, move, ctx) {
      if (!move.look) return bids.play(at, seat, move, ctx);
      at.own.looked[seat] = true;
      ctx.note('flip', { seat });
    },
    say: (at, seat, move) => (move.look ? '' : bids.say(at, seat, move)),
    quick: (at, seat, rng) => (at.own.looked[seat] ? bids.quick(at, seat, rng) : { look: true }),
    tries: (at, seat, rng) => (at.own.looked[seat] ? bids.tries!(at, seat, rng) : [{ look: true }, { bid: BLIND }]),
  }],
  suit: (_at, card) => (isJoker(card) ? SPADES : suit(card)),
  power: (_at, card) => power(card),
  limit: (at, _seat, cards) => (open(at) || at.own.broken ? cards : cards.filter((card) => !isSpade(card))),
  reason: () => 'No spade may be led before one was played.',
  played(at, _seat, ctx) {
    const { cards, won } = at.trick!;
    if (!at.own.broken && isSpade(cards.at(-1)!)) {
      at.own.broken = true;
      ctx.note('alert', { broken: true });
    }
    if (won >= 0 && isNil(at.bids[won]!) && at.tricks[won] === 1) ctx.note('bust', { seat: won });
  },
  hide(view, at, seat) {
    if (seat !== at.turn) view.own.offer = -1;
    // Whoever bids blind nil sees their cards once they have.
    if (seat !== null && !at.own.looked[seat] && at.bids[seat] === null && at.phase === 'bid') view.hand = [];
  },
  suppose(at) {
    if (at.phase !== 'pick') return;
    if (at.own.offer < 0) at.own.offer = at.rest.at(-1)!;
    else at.rest.push(at.rest.splice(at.rest.indexOf(at.own.offer), 1)[0]!);
  },
  score(at) {
    return at.sides.map((_, seat) => {
      const want = contract(at, seat), over = extra(at, seat);
      let points = (made(at, seat) >= want ? 10 : -10) * want + over;
      for (const n of mates(at, seat)) if (isNil(at.bids[n]!)) points += (at.bids[n] === BLIND ? 200 : 100) * (at.tricks[n] ? -1 : 1);
      const bags = at.own.bags[seat]! + over;
      if (!at.o.bags) return points;
      at.own.paid[seat] = div(bags, 10);
      at.own.bags[seat] = bags % 10;
      return points - 100 * div(bags, 10);
    });
  },
  ends: (at) => playedTo(at, { to: at.o.target }),
  likes,
  // Each bag is a tenth of a hundred points to pay later.
  worth: (at) => at.sheet.at(-1)!.map((points, seat) => points - (dear(at) && !at.own.paid[seat] ? 9 * extra(at, seat) : 0)),
});
