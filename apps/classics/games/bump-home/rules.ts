// Bump Home: a short race round a ring, on the race engine. Here is only what
// the engine does not know: the slides, and bumps that swap.
import { placeOf, raceGame } from '../../kit/engines/race/rules.ts';
import { defineGame, div } from '../../kit/rules/index.ts';
import { BACK_MS, isTop, options, plan, SLIDE_MS, slideOf, swapTo, type O } from './board.ts';

export type { Move, State } from '../../kit/engines/race/rules.ts';

/** The step a bumped piece goes to, when a rival's came from step `from` of its own way. */
function sentTo(o: O, seats: number, seat: number, step: number, rival: number, from: number): number {
  const course = plan(o, seats);
  return o.bump === 'yard' ? 0 : swapTo(course, seat, step, placeOf(course, rival, from));
}

const race = raceGame({
  options,
  seats: [2, 4],
  plan,
  carry: (at, seat, step) => (at.o.slides && isTop(at.o.ring, placeOf(plan(at.o, at.seats), seat, step)) ? step + slideOf(at.o.ring) : step),
  // How much longer the last move is to be seen than its walk, in ms: a slide, a bump.
  extra: () => 0,
  after(at, went, hits) {
    at.x = (went.carried === undefined ? 0 : SLIDE_MS) + (hits.length ? BACK_MS : 0);
  },
  sent: (at, seat, step, from) => sentTo(at.o, at.seats, seat, step, at.turn, from),
  // A swap costs only the way back to where the rival was, so there is no need to flee from it.
  risk({ o, seats, steps }, seat, step, chance) {
    const course = plan(o, seats);
    const place = placeOf(course, seat, step);
    if (place < 0) return 0;
    const outs = course.dice.faces.filter((n) => course.enter!(n)).length;
    // Back in the yard it also waits, about so many hundredths of a step, for a roll that brings it out.
    const waits = 300 + Math.min(1500, div(2100, outs) - 350);
    let sum = 0;
    for (let rival = 0; rival < seats; rival++) {
      if (rival === seat) continue;
      const there = course.paths[rival]!.indexOf(place) + 1;
      for (const from of new Set(steps[rival])) {
        const often = from ? (chance[there - from] ?? 0) : there === 1 ? div(outs * 1000, 6) : 0;
        const to = sentTo(o, seats, seat, step, rival, from);
        sum += div(often * ((step - to) * 100 + (to ? 0 : waits)), 1000);
      }
    }
    return sum;
  },
});

/** The computer players wait until all of that is over. */
export const game = defineGame({ ...race, pace: (at, seat, level) => race.pace!(at, seat, level) + (at.went ? at.x : 0) });
