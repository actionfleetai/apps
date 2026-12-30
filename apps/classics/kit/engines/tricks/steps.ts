// Steps before play that several games share. A game that needs a little more
// spreads one and changes that part: `{ ...bidding({ … }), moves: … }`.
import { refuse, type Card, type Refusal } from '../../rules/index.ts';
import { PASS, type Move, type State, type Step } from './hand.ts';

/** Everyone who hands cards on chooses at once; then all are handed over together. */
export function passing<S extends State>({ name = 'pass', count, to, quick }: {
  name?: string;
  count(at: S): number;
  /** Who gets a seat's cards, or -1 when it hands none on. */
  to(at: S, seat: number): number;
  quick(at: S, seat: number): Card[];
}): Step<S> {
  const waits = (at: S) => at.hands.flatMap((_, seat) => (at.given.length && to(at, seat) >= 0 && at.given[seat] === null ? [seat] : []));
  const wrong = (at: S, seat: number, give: unknown): Refusal | null => {
    const n = count(at);
    if (!Array.isArray(give) || give.length !== n || new Set(give).size !== n) return refuse('give', `Choose ${n === 1 ? 'one card' : `${n} cards`}.`);
    return give.every((card) => at.hands[seat]!.includes(card)) ? null : refuse('card', 'That card is not in your hand.');
  };
  return {
    name,
    begin: (at) => void (at.given = at.hands.map(() => null)),
    turn: waits,
    // Far too many to list.
    moves: () => null,
    play(at, seat, move, ctx) {
      const no = wrong(at, seat, move.give);
      if (no) return no;
      at.given[seat] = [...move.give!];
      ctx.note('pass', { seat });
      if (waits(at).length) return;
      at.got = at.hands.map(() => []);
      // A card may go back to whoever gave it.
      const moved = at.given.flatMap((cards) => cards ?? []);
      at.sure = at.sure.filter((one) => !moved.includes(one.card));
      at.given.forEach((cards, from) => {
        if (!cards) return;
        const seat = to(at, from);
        at.hands[from] = at.hands[from]!.filter((card) => !cards.includes(card));
        at.got[seat]!.push(...cards);
        at.sure.push(...cards.map((card) => ({ card, seat, by: from })));
      });
      at.got.forEach((cards, seat) => at.hands[seat]!.push(...cards));
    },
    say: () => 'Passes cards',
    quick: (at, seat) => ({ give: quick(at, seat) }),
  };
}

/**
 * Bids, from the seat after the dealer on. 'once': one bid each. 'auction':
 * round and round until all but one have passed, or everyone has.
 */
export function bidding<S extends State>({ name = 'bid', rounds, bids, done, words = String, quick, tries }: {
  name?: string;
  rounds: 'once' | 'auction';
  /** What a seat may bid, PASS too if it may. */
  bids(at: S, seat: number): number[];
  /** All bids are in. `at.maker` bid most, or is -1 when everyone passed: then throw the hand in, or settle who bids. */
  done?(at: S): void;
  /** What a bid is called: "Nil". */
  words?(bid: number, at: S): string;
  quick(at: S, seat: number): number;
  tries?(at: S, seat: number): number[];
}): Step<S> {
  const asked = (at: S, seat: number) => at.hands[seat]!.length > 0 && at.bids[seat] !== PASS && (rounds === 'auction' ? seat !== at.maker : at.bids[seat] === null);
  return {
    name,
    begin: (at) => void (at.turn = after(at, at.dealer)),
    turn: (at) => (asked(at, at.turn) ? [at.turn] : []),
    moves: (at, seat) => bids(at, seat).map((bid) => ({ bid })),
    play(at, seat, { bid }, ctx) {
      if (bid === undefined) return refuse('bid', 'Say what you bid.');
      at.bids[seat] = bid;
      if (bid !== PASS && (at.maker < 0 || bid > at.bids[at.maker]!)) at.maker = seat;
      ctx.note('bid', { seat, bid });
      at.turn = after(at, seat);
      if (!asked(at, at.turn)) done?.(at);
    },
    say: (at, _seat, { bid }) => (bid === PASS ? 'Passes' : `Bids ${words(bid!, at)}`),
    quick: (at, seat) => ({ bid: quick(at, seat) }),
    ...(tries && { tries: (at: S, seat: number) => tries(at, seat).map((bid) => ({ bid })) }),
  };
  /** The next seat that is still asked, or the same one when none is. */
  function after(at: S, seat: number): number {
    for (let k = 1; k <= at.seats; k++) if (asked(at, (seat + k) % at.seats)) return (seat + k) % at.seats;
    return seat;
  }
}
