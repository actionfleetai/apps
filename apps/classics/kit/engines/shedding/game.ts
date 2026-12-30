// Makes a whole game for the kit's table out of what a game says of itself.
// climbing.ts and beating.ts go through here; a game that is neither, but
// still gets rid of cards, may use it as it is.
import { defineGame, type Game, type Specs, type Values } from '../../rules/index.ts';
import { think } from './mind.ts';
import { guess, movesOf, open, send, turnOf, viewOf, type Move, type Shed, type Table, type View } from './table.ts';

export * from './table.ts';
export { nearest, standing, strength } from './mind.ts';

export function shedGame<O extends Specs, S extends Table<Values<O>>, M extends Move>(g: Shed<O, S, M>): Game<O, S, M, View<S>> {
  return defineGame<O, S, M, View<S>>({
    options: g.options,
    ...(g.check && { check: g.check }),
    seats: g.seats,
    setup: (o, seats, ctx) => open(g, o, seats, ctx) as S,
    turn: (at) => turnOf(g, at),
    moves: (at, seat) => movesOf(g, at, seat) as M[] | null,
    play: (at, seat, move, ctx) => send(g, at, seat, move, ctx),
    over: (at) => g.over(at),
    view: (at, seat, ended) => viewOf(g, at, seat, ended) as View<S>,
    ...(g.wake && { wake: g.wake }),
    bot: g.bot ?? ((view, ask) => think(g, view as View, ask) as M | null),
    pace: (at, seat, level) => (at.phase === 'count' ? 8000 : (g.pace?.(at, seat, level) ?? 1000)),
    say: (before, seat, move) => (before.phase === 'count' ? 'Deals again' : g.say(before, seat, move)),
    undo: g.undo ?? 'solo',
    hidden: true,
    redeal(at, seat, rng) {
      const other = guess<S>(g, viewOf(g, at, seat) as View<S>, rng);
      other.known = at.known.filter((one) => one.by === -1 || one.by === seat);
      return other;
    },
  });
}
