// The Royal Game of Ur. It is all in the plan in board.ts: the paths, the
// rosettes and the dice. The race engine does the rest.
import { raceGame } from '../../kit/engines/race/rules.ts';
import { defineGame } from '../../kit/rules/index.ts';
import { options, plan } from './board.ts';

export type { Move, State } from '../../kit/engines/race/rules.ts';

const race = raceGame({ options, seats: [2, 2], plan, won: 'All pieces off the board' });

export const game = defineGame({
  ...race,
  over(at) {
    const end = race.over(at);
    // Only when it stops at the engine's limit can both be as far: to the engine both win then.
    return end?.winners.length === 2 ? { ...end, winners: [], reason: end.reason.replace('Furthest', 'Level') } : end;
  },
});
