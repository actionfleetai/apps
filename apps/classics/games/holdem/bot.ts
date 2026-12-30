// The computer players. The easy one goes by a few rules of thumb that a
// beginner can read. The others deal the cards they cannot see many times over,
// give everyone hands that fit how they have bet, and look what folding,
// calling and each size of raise would bring if the rest were checked down.
// None puts in many points without a hand for it, or knows more than its seat
// does: all it is given is `Seen`.
import { div, type Card, type Rng } from '../../kit/rules/index.ts';
import { inPack, kindOf, score, startWorth, TWO_PAIR, worth, type Kind } from './hands.ts';
import type { Move, Seen } from './rules.ts';

interface Mind {
  /** Hands it may weigh for one move. */
  hands: number;
  /** How much it believes in the bets of others, in percent. */
  trust: number;
  /** How far its guess may be off, in thousandths of the pot. */
  noise: number;
  /** How often it thinks others give up, in percent of what would be right. */
  scare: number;
  /** What it pays too much to see the next card, in percent of the pot. */
  loose: number;
  /** What it dislikes about raising, in percent of the raise. */
  shy: number;
  /** What it fears to lose its last points: this many percent of all it has when it puts in all, a quarter of that for half. */
  careful: number;
  /** Hands it plays before the flop, from which place in a hundred up: to call the blind, one raise, or more; and how much better one must be to raise. */
  calls: readonly [number, number, number];
  raises: number;
  /** One time in so many it raises with a hand that is not good enough. */
  bluffs: number;
  /** The largest bet it thinks of, in percent of the pot. */
  brave: number;
}
/** Medium and hard. */
const MINDS: readonly [Mind, Mind] = [
  { hands: 2500, trust: 45, noise: 130, scare: 75, loose: 4, shy: 5, careful: 10, calls: [36, 56, 84], raises: 4, bluffs: 25, brave: 120 },
  { hands: 9000, trust: 100, noise: 25, scare: 92, loose: 0, shy: 2, careful: 6, calls: [46, 66, 90], raises: 0, bluffs: 12, brave: 150 },
];
/** The place in a hundred from which a hand is good enough to raise the blinds, by how many others are in. */
const OPENS = [0, 25, 50, 62, 70, 75];
/** The same for staying in: for the blind, one raise, or more. */
const STAYS = [36, 62, 86];

/** What a hand is worth now, only to compare it with others at the same table. Four of a suit before the last card count as a pair. */
function promise(hole: readonly Card[], board: readonly Card[], cards: Kind): number {
  if (!board.length) return startWorth(hole);
  const now = worth(hole, board, cards);
  if (board.length === 5 || now >> 26) return now;
  const suits = [0, 0, 0, 0];
  for (const card of board) suits[(card / 13) | 0]!++;
  for (const card of hole) suits[(card / 13) | 0]!++;
  return suits.includes(4) ? (1 << 26) | now : now;
}

/** How often, in percent, someone has bet a great deal before this hand: what they do all the time says little about their cards. */
function habit({ bold, hand, raised }: Seen, others: number[]): number {
  return Math.max(0, ...others.map((seat) => (raised[seat] ? div(100 * (bold[seat]! - 1), hand + 1) : 0)));
}

/**
 * How good a hand has to be, as a place in a hundred, to have `share` percent
 * of its points in the pot. A pot grows fast from bet to bet, so without this
 * a fair pair ends up playing for everything. With few points, one cannot wait
 * for such a hand: `deep` is how many big blinds are at stake.
 */
function needs(share: number, times: number, early: boolean, deep: number): number {
  const need = share > 66 ? (early ? 98 : 97) : share > 33 ? (early ? 96 : 91) : times > 2 && !early ? 93 : 0;
  return need - Math.max(0, div(3 * (30 - deep), 2));
}

interface Look {
  /** Places in a hundred this hand is better than. */
  mine: number;
  /** Two pair or better, and not only by what lies on the table for all. */
  made: boolean;
  others: number;
  pot: number;
}
/** The easy one: calls with most hands, raises only with a really good one, and then little. It never bluffs. */
function calm(view: Seen, { mine, made, others, pot }: Look, raises: number[], rng: Rng): Move {
  const { board, big, times } = view;
  const { call } = view.ask!;
  const duel = others === 1;
  // Of the sizes on offer, a small one: at most about half the pot.
  const small = raises.filter((to) => to <= Math.max(3 * big, div(pot, 2))).at(-1) ?? raises[0];
  if (small !== undefined) {
    const eager = board.length ? made && mine >= [70, 90, 97][Math.min(2, times)]! : mine >= [90, 90, 98][Math.min(2, times)]! - (duel ? 10 : 0);
    // Its good hands stay a little less sure to guess.
    if (eager && rng.chance(3, 4)) return { do: 'raise', to: times > (board.length ? 0 : 1) ? raises[0]! : small };
  }
  if (!call) return { do: 'check' };
  // Before the flop it is curious; after it, it wants a pair or a chance, and more so for more.
  const least = board.length ? 25 + Math.min(45, div(90 * call, pot)) : [14, 34, 72][Math.min(3, times) - 1]!;
  return mine >= least - (duel ? 14 : 0) - (call * 6 <= pot ? 15 : 0) ? { do: 'call' } : { do: 'fold' };
}

export function think(view: Seen, me: number, level: 1 | 2 | 3, moves: Move[], rng: Rng): Move {
  const { board, bets, stacks, put, big } = view;
  const { cards } = view.o;
  const hole = view.cards[me] as Card[];
  const many = hole.length;
  const ask = view.ask!;
  const others = stacks.flatMap((_, seat) => (seat !== me && !view.folded[seat] ? [seat] : []));

  // The cards nobody has shown it.
  const pool: Card[] = [];
  const fits = inPack(cards);
  for (let card = 0; card < 52; card++) if (fits(card) && !hole.includes(card) && !board.includes(card)) pool.push(card);
  const draw = (from: number, count: number) => {
    for (let n = from; n < from + count; n++) {
      const k = n + rng.below(pool.length - n);
      const kept = pool[n]!;
      pool[n] = pool[k]!;
      pool[k] = kept;
    }
  };

  // Hands laid out to tell a strong one from a weak one. Before the flop that is quick to say.
  const sample = cards === 'omaha' && board.length ? 80 : 200;
  const scale: number[] = [];
  for (let n = 0; n < sample; n++) {
    draw(0, many);
    scale.push(promise(pool.slice(0, many), board, cards));
  }
  scale.sort((a, b) => a - b);
  /** Better than so many in a hundred. */
  const place = (value: number): number => {
    let low = 0, up = sample;
    while (low < up) {
      const mid = (low + up) >> 1;
      if (scale[mid]! < value) low = mid + 1;
      else up = mid;
    }
    return div(low * 100, sample);
  };
  const pot = put.reduce((all, one) => all + one, 0);
  const value = promise(hole, board, cards);
  const look: Look = { mine: place(value), made: board.length > 0 && kindOf(value, cards === 'short') >= TWO_PAIR && value >> 26 > score(board, cards === 'short') >> 26, others: others.length, pot };
  const wild = habit(view, others);
  // One big bet in five hands is nothing special. Whoever makes them more often is met with less.
  const ease = Math.max(0, Math.min(45, 2 * wild - 40));
  /** What each could lose at most in this hand. */
  const own = put[me]! + stacks[me]!, reach = Math.max(...others.map((seat) => put[seat]! + stacks[seat]!));
  const fit = (to: number, times: number): boolean => look.mine >= needs(div(100 * Math.min(put[me]! - bets[me]! + to, reach), own), times, !board.length, div(Math.min(own, reach), big)) - ease;
  // A small rest is paid to see it through.
  if (ask.call * 5 > pot && !fit(bets[me]! + ask.call, view.times)) return { do: 'fold' };
  let raises = moves.flatMap((move) => (move.do === 'raise' && fit(move.to, view.times + 1) ? [move.to] : []));
  if (level === 1) return calm(view, look, raises, rng);

  const mind = MINDS[level - 2]!;
  // Who raised has a good hand, most of the time; more so where others raised too, and less with only two in.
  const raised = view.raised.reduce((all, one) => all + one, 0);
  const floors = others.map((seat) => {
    const own = view.raised[seat]!;
    const alone = others.length === 1 ? 22 : 0;
    const before = Math.max(0, (own ? Math.min(95, 45 + 17 * own + 6 * (raised - own)) : Math.min(70, 15 * view.called[seat]! + (view.called[seat] ? 8 * raised : 0))) - alone);
    if (!board.length) return div(before * mind.trust, 100);
    // On the table's cards it is the size of the bet that speaks, and all that was paid to get here.
    const now = bets[seat] ? 30 + Math.min(40, div(35 * bets[seat]!, pot - bets[seat]!)) : 0;
    const paid = Math.min(85, div(110 * put[seat]!, put[seat]! + stacks[seat]!));
    return div(Math.max(now, paid, div(2 * before, 3)) * mind.trust, 100);
  });

  // To put in far more than there is to win is only for whoever has little left.
  if (stacks[me]! > 10 * big) raises = raises.filter((to, n) => n === 0 || (to - bets[me]!) * 100 <= mind.brave * (pot + ask.call));
  if (!board.length) {
    // Before the flop hands are played by how good they are to start with.
    const mine = look.mine + (cards === 'holdem' ? 0 : 8);
    const wars = Math.min(2, view.times - 1);
    const duel = others.length === 1;
    const cheap = ask.call * 5 <= pot ? 12 : 0;
    if (ask.call && mine < mind.calls[wars]! - (duel ? 30 : 0) - cheap - div(ease, 2)) return { do: 'fold' };
    const need = (wars ? (wars > 1 ? 97 : 93) - (duel ? 9 : 0) : OPENS[others.length]!) + (wars ? 0 : mind.raises);
    if (mine < need && !(wars < 2 && rng.chance(1, mind.bluffs))) raises = [];
    // The least raise asks nobody anything.
    else if (raises.length > 1) raises = raises.slice(1);
  }
  const choices = [ask.call + bets[me]!, ...raises];
  /** What each choice brought, summed over all trials. Folding is 0. */
  const brought = choices.map(() => 0);
  /** From which place up each of the others would pay for each choice. A bet of the whole pot is right to be folded to by half; before the flop most hands are thrown away. */
  const answers = choices.map((to, c) => others.map((seat) => {
    const asks = Math.min(to, bets[seat]! + stacks[seat]!) - bets[seat]!;
    if (asks <= 0) return 0;
    if (!board.length) return div((STAYS[Math.min(3, view.times + (c ? 1 : 0)) - 1]! - (others.length === 1 ? 25 : 0)) * mind.scare, 100);
    return div(div(100 * asks, pot + to - bets[me]! + asks) * mind.scare, 100) * (view.raised[seat] ? 1 : 2);
  }));

  const values = others.map(() => 0), places = others.map(() => 0);
  const each = 1 + others.length * 2;
  const trials = Math.max(24, div(mind.hands, each * (cards === 'omaha' ? 14 : 1)));
  for (let trial = 0; trial < trials; trial++) {
    let at = 0;
    const theirs: Card[][] = [];
    for (let k = 0; k < others.length; k++) {
      // Now and then anyone bluffs.
      const floor = rng.chance(1, 8) || rng.below(100) < wild ? 0 : floors[k]!;
      // The best of a few will do where nothing better turns up.
      let held: Card[] = [];
      places[k] = -1;
      for (let tries = 0; tries < 12 && places[k]! < floor; tries++) {
        draw(at, many);
        const next = pool.slice(at, at + many);
        const found = place(promise(next, board, cards));
        if (found <= places[k]!) continue;
        places[k] = found;
        held = next;
      }
      theirs.push(held);
      // What was put back is not to be dealt again in this trial.
      for (let n = 0; n < many; n++) {
        const from = pool.indexOf(held[n]!, at + n), kept = pool[at + n]!;
        pool[at + n] = held[n]!;
        pool[from] = kept;
      }
      at += many;
    }
    draw(at, 5 - board.length);
    const table = [...board, ...pool.slice(at, at + 5 - board.length)];
    const mine = worth(hole, table, cards);
    for (let k = 0; k < others.length; k++) values[k] = worth(theirs[k]!, table, cards);
    for (let c = 0; c < choices.length; c++) {
      const to = choices[c]!;
      const all = put[me]! - bets[me]! + to;
      let gain = 0, most = 0, best = mine, share = 1;
      for (let seat = 0; seat < put.length; seat++) if (seat !== me && view.folded[seat]) gain += Math.min(put[seat]!, all);
      for (let k = 0; k < others.length; k++) {
        const seat = others[k]!;
        const stays = places[k]! >= answers[c]![k]!;
        const theirsIn = stays ? put[seat]! + Math.max(0, Math.min(to - bets[seat]!, stacks[seat]!)) : put[seat]!;
        gain += Math.min(theirsIn, all);
        if (!stays) continue;
        most = Math.max(most, theirsIn);
        if (values[k]! > best) {
          best = values[k]!;
          share = 0;
        } else if (values[k] === mine && best === mine) share++;
      }
      const paid = Math.min(all, Math.max(most, put[me]!)) - put[me]!;
      brought[c]! += share ? div(gain + Math.min(all, Math.max(most, put[me]!)), share) - paid : -paid;
    }
  }

  // A raise can itself be raised, and a call has more to come: neither is worth quite what it seems.
  // To put in far more than there is to win only gets an answer from better hands.
  const later = board.length === 5 ? 0 : board.length ? 3 : 5;
  const off = () => div((rng.below(2001) - 1000) * mind.noise * Math.max(pot, 2 * big), 1_000_000);
  // Against a bet, only what wins more than its share is worth a raise, or now and then a bluff.
  const equal = div(100, others.length + 1);
  const wins = div(100 * (div(brought[0]!, trials) + ask.call), Math.max(1, pot + ask.call));
  const strong = !board.length || wins >= equal + (view.times ? 14 + 10 * view.times : 0) || rng.chance(1, mind.bluffs);
  let best = 0, worthMost = 0;
  for (let c = 0; c < (strong ? choices.length : 1); c++) {
    const more = choices[c]! - bets[me]!;
    const risk = div(div(more * more, stacks[me]!) * mind.careful, 100);
    const value = div(brought[c]!, trials) + off() - risk - (c ? div(more * (mind.shy + later) + Math.max(0, more - 2 * pot) * 15, 100) : ask.call ? div(Math.min(more, pot) * later, 100) : 0);
    if (c === 0 || value > worthMost) {
      best = c;
      worthMost = value;
    }
  }
  if (best) return { do: 'raise', to: choices[best]! };
  if (!ask.call) return { do: 'check' };
  return worthMost + Math.min(div(pot * mind.loose, 100), 2 * big) >= 0 ? { do: 'call' } : { do: 'fold' };
}
