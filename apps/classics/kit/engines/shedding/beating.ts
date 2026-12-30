// Beating games: beat what lies there, or take it up. Hands are filled from the
// stock while there is one, and the last with cards loses.
import { div, type Game, type PlayCtx, type Result, type Specs, type Values } from '../../rules/index.ts';
import { get, isIn, lying, shedGame, standing, type Move, type Shed, type Table } from './game.ts';

export * from './game.ts';

export interface Beating<O extends Specs = any, S extends Table = any, M extends Move = any> extends Omit<Shed<O, S, M>, 'over'> {
  /** All the cards a seat still has to get rid of. Its hand, if left out. */
  left?(at: S, seat: number): number;
  /** Some games would go round for ever: a hand is stopped after this many moves for each seat. 120, if left out. */
  longest?: number;
}

/** Fills hands from the stock up to so many cards, one seat after the other. */
export function refill(at: Table, seats: number[], hold: number, ctx: PlayCtx): void {
  for (const seat of seats) {
    const n = Math.min(hold - at.hands[seat]!.length, at.stock.length);
    if (n <= 0) continue;
    // A card of the stock that everyone knows, such as the one turned up under it, stays known.
    for (const card of at.stock.splice(at.stock.length - n).reverse()) get(at, seat, [card], at.known.find((one) => one.card === card)?.by);
    for (let k = 0; k < n; k++) ctx.note('draw', { seat });
  }
}
/** A seat takes the pile into its hand, and everyone saw what it is. */
export function takeUp(at: Table, seat: number, ctx: PlayCtx): void {
  const cards = lying(at);
  at.pile = [];
  at.closed = true;
  get(at, seat, cards, -1);
  ctx.note('take', { seat, n: cards.length });
}
/** The pile leaves the game: burnt, or beaten. */
export function discard(at: Table, ctx: PlayCtx): void {
  ctx.note('clear', { n: lying(at).length });
  at.closed = true;
}
/** Whoever of these has nothing left is out, in this order. Fill the hands first. */
export function leave(g: Beating, at: Table, seats: number[], ctx: PlayCtx): void {
  for (const seat of seats) {
    if (!isIn(at, seat) || at.stock.length || (g.left?.(at, seat) ?? at.hands[seat]!.length)) continue;
    at.out.push(seat);
    ctx.note('good', { seat, place: at.out.length });
  }
}

function over(g: Beating, at: Table): Result | null {
  const inside = at.hands.flatMap((_, seat) => (isIn(at, seat) ? [seat] : []));
  if (!inside.length) return { winners: [], reason: 'Nobody is left with cards' };
  if (inside.length === 1) return { winners: [...at.out], reason: 'Only one is left with cards' };
  if (at.turns < (g.longest ?? 120) * at.seats) return null;
  const left = at.hands.map((_, seat) => (isIn(at, seat) ? (g.left?.(at, seat) ?? at.hands[seat]!.length) : 0));
  const most = Math.max(...left);
  return { winners: left.flatMap((n, seat) => (n < most ? [seat] : [])), reason: 'It went on too long, and the most cards lose' };
}

export function beatingGame<O extends Specs, S extends Table<Values<O>>, M extends Move = Move>(g: Beating<O, S, M>): Game<O, S, M, any> {
  return shedGame<O, S, M>({
    ...g,
    over: (at) => over(g, at),
    // Not to be the last is what counts; to be out early is a sign of it.
    worth: g.worth ?? ((at) => {
      const end = over(g, at);
      return standing(at, (seat) => g.left?.(at, seat) ?? at.hands[seat]!.length).map((n, seat) => (end ? (end.winners.includes(seat) ? 100 : 0) : 20 + div(n * 6, 10)));
    }),
  });
}
