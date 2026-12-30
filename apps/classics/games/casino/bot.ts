// The computer player. It judges a move by the points in the cards it wins and
// in those it leaves for others; the hard one also plays it out, on deals that
// fit what it can see.
import { ACE, div, pack, rank, SPADES, suit, type BotAsk, type Card, type Rng } from '../../kit/rules/index.ts';
import { counts, holds, movesOf, type Move, type Pile } from './sums.ts';
import { BIG, count, LITTLE, put, sideOf, type State, type View } from './rules.ts';

/** What a card is worth in hundredths of a point: its own, and its share of most cards and most spades. */
const worth = (card: Card): number => 12 + (suit(card) === SPADES ? 14 : 0) + (card === BIG ? 200 : card === LITTLE || rank(card) === ACE ? 100 : 0);
const pileWorth = (pile: Pile): number => pile.cards.reduce((all, card) => all + worth(card), 0);

/** The whole table as it may be, from what one seat sees. */
export function guess(view: View, seat: number, rng: Rng): State {
  const { hand, left, stock, ...open } = view;
  const seen = new Set([...hand, ...view.taken.flat(), ...view.table.flatMap((pile) => pile.cards)]);
  const unseen = pack(rng, { keep: (one) => !seen.has(one) });
  const hands = left.map((_, n) => (n === seat ? [...hand] : ([] as Card[])));
  // Whoever has a build on the table holds the card that takes it.
  for (const pile of view.table) {
    if (!pile.sets || pile.by === seat || holds(hands[pile.by]!, pile.value, view.o.faces)) continue;
    const k = unseen.findIndex((card) => counts(card, view.o.faces).includes(pile.value));
    if (k >= 0) hands[pile.by]!.push(...unseen.splice(k, 1));
  }
  hands.forEach((cards, n) => {
    while (cards.length < left[n]!) cards.push(unseen.pop()!);
  });
  return JSON.parse(JSON.stringify({ ...open, hands, stock: unseen })) as State;
}

/** How good a move looks, in hundredths of a point. */
function liking(at: Pick<State, 'o' | 'table' | 'seats' | 'turn'>, hand: readonly Card[], move: Move): number {
  const { table, o } = at;
  const own = worth(move.card!);
  if (move.take) {
    const won = table.filter((pile) => move.take!.includes(pile.at));
    const sweep = o.sweeps && won.length === table.length ? 100 : 0;
    return own + won.reduce((all, pile) => all + pileWorth(pile), 0) + sweep;
  }
  const side = sideOf(at, at.turn);
  const mine = (seat: number) => seat >= 0 && sideOf(at, seat) === side;
  if (move.build) {
    const used = table.filter((pile) => move.with!.includes(pile.at));
    const all = own + used.reduce((sum, pile) => sum + pileWorth(pile), 0);
    // The other cards of that value can take it before you do. What was theirs already is won back.
    const ours = hand.filter((card) => counts(card, o.faces).includes(move.build!)).length;
    const back = used.reduce((sum, pile) => sum + (pile.sets && !mine(pile.by) ? pileWorth(pile) : 0), 0);
    return div(all * (ours > 1 ? 70 : 55), 100) + div(back, 2) - (at.seats > 2 ? 10 : 0);
  }
  // Laid down, it is there for the next: less so when you hold its pair.
  const pair = hand.some((card) => card !== move.card && rank(card) === rank(move.card!));
  const like = table.some((pile) => !pile.sets && rank(pile.cards[0]!) === rank(move.card!));
  // An empty table, or one with a single card on it, is a sweep for the next.
  const bare = o.sweeps && table.length === 0 ? 8 : 0;
  return -div(own * (pair ? 40 : 75), 100) - (like ? 12 : 0) - bare;
}

function likeliest(at: State, hand: readonly Card[], moves: readonly Move[], rng: Rng, noise: number): Move {
  let best = moves[0]!, top = -Infinity;
  for (const move of moves) {
    const much = liking(at, hand, move) + rng.below(noise);
    if (much > top) [best, top] = [move, much];
  }
  return best;
}

/** How far ahead a side is, in hundredths of a point: the real points once all is played. */
function ahead(at: State, side: number): number {
  const each = at.end ? at.end.map((line) => line.points * 100 + line.cards) : at.taken.map((cards, n) => cards.reduce((all, card) => all + worth(card), 0) + (at.o.sweeps ? at.sweeps[n]! * 100 : 0));
  const others = each.filter((_, n) => n !== side);
  return each[side]! - div(others.reduce((all, one) => all + one, 0), others.length);
}
const quiet = () => {};

/** Plays the likeliest moves out on the same deals, until these hands are played. */
function weigh(view: View, seat: number, moves: readonly Move[], rng: Rng): Move {
  let field = moves.map((move) => ({ move, liking: liking(view, view.hand, move), total: 0 })).sort((a, b) => b.liking - a.liking).slice(0, 9);
  const side = sideOf(view, seat);
  let steps = 2600;
  for (let round = 1; field.length > 1 && steps > 0; round++) {
    const deal = guess(view, seat, rng);
    for (const one of field) {
      const at: State = { ...deal, hands: deal.hands.map((hand) => [...hand]), taken: deal.taken.map((cards) => [...cards]), sweeps: [...deal.sweeps], stock: [...deal.stock] };
      let turn = seat;
      let left = view.left.reduce((all, n) => all + n, 0);
      put(at, turn, one.move, quiet);
      while (--left > 0) {
        turn = (turn + 1) % at.seats;
        put(at, turn, likeliest(at, at.hands[turn]!, movesOf(at, at.hands[turn]!, turn, 4, pileWorth), rng, 8), quiet);
        // With more on the table, there is more to look through.
        steps -= 1 + div(at.table.length, 5);
      }
      // Before the last cards, what still lies there is for the next deal of hands.
      one.total += ahead(at, side);
    }
    // The weakest drops out, to look longer at the others.
    if (round % 12 === 0) field = field.sort((a, b) => b.total - a.total).slice(0, -1);
  }
  return field.sort((a, b) => b.total - a.total)[0]!.move;
}

export function choose(view: View, { seat, level, rng }: Pick<BotAsk<any, Move>, 'seat' | 'level' | 'rng'>): Move {
  const moves = movesOf(view, view.hand, seat, 40, pileWorth);
  if (moves.length === 1) return moves[0]!;
  if (level === 1) {
    // It sees pairs, and a sum now and then, and does not mind what it leaves.
    const easy = moves.filter((move) => move.take?.length === 1);
    return rng.chance(1, 2) && easy.length ? rng.pick(easy) : rng.pick(moves);
  }
  if (level === 2) return likeliest(view as unknown as State, view.hand, moves, rng, 45);
  return weigh(view, seat, moves, rng);
}
