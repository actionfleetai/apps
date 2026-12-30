// Race games with dice on a track: `raceGame` makes a whole game of what is
// special to one. README.md says how. A game's rules import what they need
// from here and from kit/rules.
import { defineGame, refuse, type Game, type Specs, type Values } from '../../rules/index.ts';
import { act, legal, overOf, planOf, reach, thrown, type Race } from './course.ts';
import { think } from './mind.ts';
import { cast, handOf, homeOf, TUMBLE_MS, walkMs, type Move, type State } from './track.ts';

export { planOf, standing, type Race } from './course.ts';
export { danger } from './mind.ts';
export * from './track.ts';

export function raceGame<O extends Specs, X = null>(race: Race<O, X>): Game<O, State<Values<O>, X>, Move> {
  return defineGame<O, State<Values<O>, X>, Move>({
    options: race.options,
    ...(race.check && { check: race.check }),
    seats: race.seats,
    ...(race.sides && { sides: race.sides }),
    setup(o, seats, ctx) {
      const plan = race.plan(o, seats);
      const none = Array<number>(seats).fill(0);
      return {
        o, seats, sides: race.sides?.(o, seats) ?? none.map((_, n) => n),
        steps: none.map((_, seat) => plan.begin?.(seat) ?? Array<number>(plan.pieces).fill(0)),
        turn: 0, rolling: true, again: false, run: 0, faces: Array<number>(plan.dice.count).fill(plan.dice.faces[plan.dice.faces.length - 1]!), by: -1, rolls: 0,
        left: [], extra: [], took: [...none], went: 0, count: 0, x: race.extra?.(o, seats, ctx) ?? (null as X),
      };
    },
    turn: (at) => [at.turn],
    moves: (at) => legal(race, at),
    play(at, _seat, move, ctx) {
      const found = legal(race, at).find((one) => one.roll === move.roll && one.pass === move.pass && one.piece === move.piece && one.by === move.by && one.to === move.to);
      if (!found) return at.rolling ? refuse('roll', 'Roll first.') : refuse('move', 'That piece cannot go there.');
      const note = (kind: string, data?: unknown) => ctx.note(kind, data);
      if (found.roll) thrown(race, at, cast(planOf(race, at).dice, ctx.rng), note);
      else act(race, at, found, note);
    },
    over: (at) => overOf(race, at),
    bot: (at, { level, rng }) => think(race, at, level, rng),
    // Long enough to see the throw, and the piece arrive.
    pace: (at) => (at.rolling ? (at.went ? walkMs(at.went) + 350 : at.rolls ? TUMBLE_MS + 500 : 700) : at.went ? walkMs(at.went) + 300 : TUMBLE_MS + 400),
    say(at, _seat, move) {
      if (move.roll) return '';
      if (move.pass) return 'No move';
      const plan = planOf(race, at);
      const hand = handOf(plan, at);
      const { end, hits } = reach(race, at, hand, move.piece!, move.by!)!;
      const by = `${move.by! > 0 ? '+' : ''}${move.by}`;
      return end === homeOf(plan, hand) ? `${by} home` : at.steps[hand]![move.piece!] === 0 ? `${by} in` : `${by}${hits.length ? ' ✕' : ''}`;
    },
    undo: 'solo',
  });
}
