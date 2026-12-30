// Oh Well: say exactly how many tricks you will take. Each hand has a card
// more than the last, and then one fewer. The tricks themselves are the
// engine's; the river of hands, the bids and the score are here.
import { choice, div, flag, suit, type Card, type Values } from '../../kit/rules/index.ts';
import { bidding, Look, open, playedTo, trickGame, type Move as Any, type State as At, type Tricks, type View as Seen } from '../../kit/engines/tricks/rules.ts';

const options = {
  rounds: choice('Hands', [['both', 'Up and down'], ['up', 'Up only'], ['down', 'Down only']], 'both', 'Up: a card more in each hand. Down: a card fewer.'),
  most: choice('Most cards', [[5, 'Five'], [7, 'Seven'], [10, 'Ten']], 7, 'In the longest hand. Six players have eight at most, and seven have seven.'),
  hook: flag('Dealer’s hook', true, 'The dealer bids last, and may not make the bids add up to the tricks there are.'),
  made: choice('On your bid', [['ten', '10 + tricks'], ['five', '5 + tricks'], ['squares', '10 + tricks × tricks']], 'ten', 'Points for taking exactly as many tricks as you bid.'),
  miss: choice('Off your bid', [['none', 'Nothing'], ['tricks', '1 a trick'], ['minus', '−5 a miss']], 'none', 'One a trick: what you took still counts. Minus five for every trick too many or too few.'),
  trump: choice('Trump', [['turned', 'Turned up'], ['none', 'None']], 'turned', 'A card turned up after the deal says which suit beats the others.'),
};
export type O = Values<typeof options>;
export interface Own {
  /** Cards for each player in every hand of the game, from the first to the last. */
  river: number[];
  /** For each hand that is over, the seats that took what they bid. */
  right: number[][];
}
export type Move = Any;
export type State = At<O, Own>;
export type View = Seen<O, Own>;

/** One card always stays over, to be turned up. */
function river(o: O, seats: number): number[] {
  const up = Array.from({ length: Math.min(o.most, div(51, seats)) }, (_, n) => n + 1);
  const down = [...up].reverse();
  return o.rounds === 'up' ? up : o.rounds === 'down' ? down : [...up, ...down.slice(1)];
}

const all = (at: State): number => at.own.river[at.no]!;
const said = (at: State): number => at.bids.reduce<number>((sum, bid) => sum + (bid ?? 0), 0);
/** The dealer's hook: what the last one to bid may not say, or -1. */
const barred = (at: State): number => (at.o.hook && at.bids.filter((bid) => bid === null).length === 1 ? all(at) - said(at) : -1);

// ---------- the computer player ----------

/** Weights in hundredths, found by playing whole games against others. */
const W = { fear: 65, guard: 25, least: 20, off: 80, top: 85, base: 5, more: 11, deep: 6, crowd: 4, ruff: 20, long: 12, pull: 12, spoil: 20 };
/** How many tricks each card of a hand should take in the end, in hundredths. */
function worths(at: State, seat: number): Map<Card, number> {
  const look = new Look(spec, { ...at, trick: null }, seat);
  const cards = look.hand.length;
  let unseen = 0;
  for (const s of [0, 1, 2, 3]) unseen += look.left(s);
  /** Out of a hundred unseen cards, how many are in somebody's hand. */
  const held = Math.min(100, div((at.seats - 1) * cards * 100, Math.max(1, unseen)));
  const leads = at.phase === 'play' ? at.turn === seat && open(at) === null : (at.dealer + 1) % at.seats === seat;
  const out = new Map<Card, number>();
  for (const card of look.hand) {
    const s = suit(card), trump = s === at.trump;
    const same = look.mine(s).length;
    // Low ones of a long suit draw the high ones out.
    const fear = trump ? Math.max(W.least, W.fear - W.guard * (same - 1)) : W.off;
    // A card that is not trump needs its suit to be led, and nobody without it who has a trump.
    let chance = trump ? 100 : cards === 1 && leads ? 85 : Math.min(W.top, W.base + W.more * cards) - W.deep * (same - 1) - (at.trump < 0 ? 0 : W.crowd * (at.seats - 4));
    for (let k = look.above(card); k > 0; k--) chance = div(chance * (10000 - held * fear), 10000);
    // Any trump can take a trick of another suit.
    out.set(card, Math.max(chance, trump && cards > 1 ? W.ruff + W.long * (same - 1) : 0));
  }
  return out;
}

/** What a hand should take: its own cards, and what the bids of the others leave over. */
function expected(at: State, seat: number): number {
  const own = [...worths(at, seat).values()].reduce((sum, one) => sum + one, 0);
  const waiting = at.bids.filter((bid) => bid === null).length;
  const left = Math.max(0, all(at) - said(at)) * 100;
  return own + div((div(left, waiting) - own) * W.pull, 100);
}
function quick(at: State, seat: number): number {
  const want = expected(at, seat);
  const bid = Math.max(0, Math.min(all(at), div(want + 50, 100)));
  if (bid !== barred(at)) return bid;
  return bid === 0 || (want > bid * 100 && bid < all(at)) ? bid + 1 : bid - 1;
}

/** Plays to have as many tricks in the end as it bid: each card is weighed by how far off that leaves it. */
function likes(look: Look, at: State): (card: Card) => number {
  const { seat } = look;
  const left = look.hand.length;
  const need = (n: number) => at.bids[n]! - at.tricks[n]!;
  const lost = (n: number) => need(n) < 0 || need(n) > left;
  const later = worths(at, seat);
  const sum = [...later.values()].reduce((all, one) => all + one, 0);
  const off = (want: number, rest: number) => Math.abs(want * 100 - rest);
  // Whoever else may still be right: some want this trick, and some do not.
  const rivals = look.by >= 0 && !look.after.length ? [look.by] : at.bids.flatMap((_, n) => (n === seat ? [] : [n]));
  const spoils = rivals.reduce((all, n) => all + (lost(n) ? 0 : need(n) > 0 ? 1 : -1), 0);
  const own = !lost(seat) || at.o.miss === 'minus' ? 100 : 0;
  const greedy = lost(seat) && at.o.miss === 'tricks' ? 100 : 0;
  return (card) => {
    const chance = look.takes(card);
    const rest = sum - later.get(card)!;
    const right = div(chance * off(need(seat) - 1, rest) + (100 - chance) * off(need(seat), rest), 100);
    return div((chance - 50) * (greedy + spoils * W.spoil) - right * own, 100);
  };
}

const spec: Tricks<typeof options, Own> = {
  options,
  seats: [3, 7],
  pack: () => Array.from({ length: 52 }, (_, card) => card),
  each: (at) => river(at.o, at.seats)[at.no]!,
  dealt(at) {
    at.own = { river: river(at.o, at.seats), right: at.own.right ?? [] };
    if (at.o.trump === 'none') return;
    at.turned = at.rest.at(-1)!;
    at.trump = suit(at.turned);
    at.sure.push({ card: at.turned, seat: -1, by: -1 });
  },
  steps: [
    bidding<State>({
      rounds: 'once',
      bids: (at) => Array.from({ length: all(at) + 1 }, (_, bid) => bid).filter((bid) => bid !== barred(at)),
      quick,
      tries(at, seat) {
        const about = quick(at, seat);
        return Array.from({ length: all(at) + 1 }, (_, bid) => bid).filter((bid) => bid !== barred(at) && Math.abs(bid - about) < 3);
      },
    }),
  ],
  played(at, _seat, ctx) {
    const { won } = at.trick!;
    if (won >= 0 && at.tricks[won] === at.bids[won]! + 1) ctx.note('bust', { seat: won }, [won]); // Bad news for one is good news for the others.
  },
  score(at) {
    const { made, miss } = at.o;
    at.own.right.push(at.tricks.flatMap((took, seat) => (took === at.bids[seat] ? [seat] : [])));
    return at.tricks.map((took, seat) => {
      const bid = at.bids[seat]!;
      if (took === bid) return made === 'squares' ? 10 + bid * bid : (made === 'ten' ? 10 : 5) + bid;
      return miss === 'tricks' ? took : miss === 'minus' ? -5 * Math.abs(took - bid) : 0;
    });
  },
  ends: (at) => playedTo(at, { hands: at.own.river.length }),
  likes,
};
const made = trickGame(spec);
export const game: typeof made = {
  ...made,
  // At Easy the bids are a guess too: the cards alone, badly played, still make too many of them.
  bot(view, ask) {
    const move = made.bot(view, ask);
    const near = ask.level === 1 && move?.bid !== undefined && ask.rng.chance(1, 2) ? ask.moves!.filter((one) => Math.abs(one.bid! - move.bid!) === 1) : [];
    return near.length ? ask.rng.pick(near) : move;
  },
};
