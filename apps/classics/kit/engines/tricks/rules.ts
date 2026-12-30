// Trick-taking card games: `trickGame` makes a whole game of what is special
// to one. README.md says how. A game's rules import all they need from here
// and from kit/rules.
import { cardName, defineGame, type Game, type Specs, type Values } from '../../rules/index.ts';
import { act, dealOut, moves, stepNow, viewOf, why, type Move, type State, type Tricks, type View } from './hand.ts';
import { redeal, think } from './mind.ts';

export { beats, nextIn, open, PASS, playedTo, settle, unbroken, type Duty, type Move, type Open, type State, type Step, type Sure, type Trick, type Tricks, type View } from './hand.ts';
export { Look, plain } from './mind.ts';
export { bidding, passing } from './steps.ts';

/** The same move, whatever order its parts come in. */
const same = (a: object, b: object): boolean => {
  const parts = (one: object) => JSON.stringify(Object.entries(one).sort(([x], [y]) => (x < y ? -1 : 1)));
  return parts(a) === parts(b);
};

export function trickGame<O extends Specs, X = Record<string, never>, M extends Move = Move>(g: Tricks<O, X, M>): Game<O, State<Values<O>, X>, M, View<Values<O>, X>> {
  const legal = (at: State, seat: number) => moves(g as Tricks, at, seat) as M[] | null;
  const all = g as unknown as Tricks;
  return defineGame<O, State<Values<O>, X>, M, View<Values<O>, X>>({
    options: g.options,
    ...(g.check && { check: g.check }),
    seats: g.seats,
    ...(g.sides && { sides: g.sides }),
    setup(o, seats, ctx) {
      const at = { o, seats, sides: g.sides?.(o, seats) ?? Array.from({ length: seats }, (_, n) => n), no: -1, dealer: seats - 2, phase: 'deal', scores: Array(seats).fill(0), sheet: [], own: {} } as unknown as State<Values<O>, X>;
      dealOut(all, at, ctx);
      return at;
    },
    turn: (at) => (at.phase === 'count' ? at.scores.flatMap((_, seat) => (at.ready.includes(seat) ? [] : [seat])) : (stepNow(all, at)?.turn(at) ?? [at.turn])),
    moves: legal,
    play(at, seat, move, ctx) {
      const list = legal(at, seat);
      if (list && !list.some((one) => same(one, move))) return why(all, at, seat, move);
      const no = act(all, at, seat, move, ctx);
      if (no) return no;
      dealOut(all, at, ctx);
    },
    over: (at) => (at.phase === 'count' ? g.ends(at) : null),
    view: (at, seat) => viewOf(all, at, seat) as View<Values<O>, X>,
    bot: (view, { seat, level, rng }) => think(all, view, seat, level, rng) as M,
    // A trick that is taken stays in sight for a moment before the next card.
    pace: (at, seat) => (at.phase === 'count' ? 400 + seat * 60 : at.phase !== 'play' ? 900 + seat * 130 : at.trick && at.trick.won >= 0 ? 1900 : at.trick ? 750 : 1300),
    say: (at, seat, move) => stepNow(all, at)?.say(at, seat, move) ?? (move.card !== undefined ? cardName(move.card) : move.go ? '' : (g.aside?.say(at, seat, move) ?? '')),
    undo: 'solo',
    hidden: true,
    redeal: (at, seat, rng) => redeal(all, at, seat, rng) as State<Values<O>, X>,
  });
}
