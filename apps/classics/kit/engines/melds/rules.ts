// Games of draw, make melds and discard: `meldGame` makes a whole game of what
// is special to one. README.md says how. A game's rules import all they need
// from here and from kit/rules.
import { defineGame, type Game, type Specs, type Values } from '../../rules/index.ts';
import { act, dealOut, moves, nameOf, playing, redeal, unlisted, viewOf, type Melds, type Move, type State, type View } from './hand.ts';
import { think } from './mind.ts';

export { laid, leftIn, letGo, pickUp, playedTo, type Acts, type Laid, type Melds, type Move, type Open, type State, type View } from './hand.ts';
export { Look } from './mind.ts';
export { arrange, cardLaw, endsFor, extend, meldsIn, sameCards, standsFor, type Arranged, type Law, type Meld } from './sets.ts';

/** The same move, whatever order its parts come in. */
const same = (a: object, b: object): boolean => {
  const parts = (one: object) => JSON.stringify(Object.entries(one).sort(([x], [y]) => (x < y ? -1 : 1)));
  return parts(a) === parts(b);
};

export function meldGame<O extends Specs, X = Record<string, never>, M = Move>(g: Melds<O, X, M>): Game<O, State<Values<O>, X>, M, View<Values<O>, X>> {
  type S = State<Values<O>, X>;
  const all = g as Melds;
  const legal = (at: S, seat: number) => moves(all, at, seat) as M[];
  return defineGame<O, S, M, View<Values<O>, X>>({
    options: g.options,
    ...(g.check && { check: g.check }),
    seats: g.seats,
    ...(g.sides && { sides: g.sides }),
    setup(o, seats, ctx) {
      const at = { o, seats, sides: g.sides?.(o, seats) ?? Array.from({ length: seats }, (_, n) => n), no: -1, dealer: seats - 2, phase: 'deal', scores: Array(seats).fill(0), sheet: [], own: {} } as unknown as S;
      dealOut(all, at, ctx);
      return at;
    },
    turn: (at) => (at.phase === 'count' ? at.scores.flatMap((_, seat) => (at.ready.includes(seat) || !playing(all, at, seat) ? [] : [seat])) : [at.turn]),
    moves: legal,
    play(at, seat, move, ctx) {
      const wrong = legal(at, seat).some((one) => same(one as object, move as object)) ? null : unlisted(all, at, seat, move as Move);
      if (wrong) return wrong;
      const no = act(all, at, seat, move as Move, ctx);
      if (no) return no;
      dealOut(all, at, ctx);
    },
    over: (at) => (at.phase === 'count' ? g.ends(at) : null),
    view: (at, seat) => viewOf(at, seat) as View<Values<O>, X>,
    bot: (view, ask) => (g.bot && view.phase !== 'count' ? g.bot(view, ask) : (think(all, view, ask.seat, ask.level, (ask.moves ?? []) as Move[], ask.rng) as M)),
    pace: (at, seat, level) => (at.phase === 'count' ? 400 + seat * 60 : at.phase === 'draw' ? 900 : 800 + level * 60),
    say(at, seat, move) {
      const one = move as Move;
      return one.draw ? 'draw'
        : one.take ? `take ${one.take === 1 ? nameOf(all, at.pile.at(-1)!) : `${one.take} cards`}`
        : one.meld ? `lay ${one.meld.map((card) => nameOf(all, card)).join(' ')}`
        : one.add !== undefined ? `add ${nameOf(all, one.add)}`
        : one.throw !== undefined ? `discard ${nameOf(all, one.throw)}`
        : one.go ? '' : one.stop ? 'stop'
        : ((g.steps?.[at.phase] ?? (at.phase === 'draw' ? g.opens : g.acts))?.say(at, seat, move) ?? '');
    },
    undo: 'solo',
    hidden: true,
    redeal: (at, seat, rng) => redeal(at, seat, rng) as S,
  });
}
