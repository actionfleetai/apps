// Everything a game's rules import: `import { … } from '../../kit/rules/index.ts'`.
import { createRuntime, expose, type Runtime } from '@actionfleet/rules';
import { seatsOf, undoOf, type Game, type Undo } from './game.ts';
import { defaults, isRefusal, settle, type Specs } from './options.ts';
import { rngOver, seededBy } from './random.ts';
import { board, me } from './records.ts';
import { tableType } from './table.ts';

export { div, refuse, type Refusal } from '@actionfleet/rules';
export * from './cards.ts';
export * from './game.ts';
export * from './grid.ts';
export * from './options.ts';
export * from './puzzle.ts';
export * from './random.ts';
export * from './search.ts';

/** What the page asks of a game before there is a table. */
export interface About {
  /** The options, as the page draws them. */
  specs: Specs;
  /** Fewest and most seats with these options. */
  seats: readonly [number, number];
  /** Why these options do not go together, or null. */
  wrong: string | null;
  sides: number[] | null;
  clock: boolean;
  draws: boolean;
  hidden: boolean;
  undo: Undo;
  daily: Game['daily'] | null;
  /** One person can play it alone, without a computer player. */
  alone: boolean;
}
export type Asked = { ask: 'about'; options?: Record<string, unknown>; seats?: number } | { ask: 'hint'; view: unknown; seat: number; options: Record<string, unknown>; moves: unknown[] | null };

/** The game's stream types, for the host, the page and the tests. */
export function serve(game: Game<any, any, any, any>): Runtime {
  const runtime = createRuntime([tableType(game), me, board]);
  expose(runtime);
  // The host never calls this. The page's worker does.
  Object.assign(globalThis, {
    __classics(asked: string): string {
      const q = JSON.parse(asked) as Asked;
      if (q.ask === 'hint') {
        return JSON.stringify(game.bot(q.view, { seat: q.seat, level: 3, options: q.options as never, moves: q.moves, rng: rngOver(seededBy(JSON.stringify(q.view))), hint: true }) ?? null);
      }
      const settled = settle(game.options, q.options);
      const options = isRefusal(settled) ? defaults(game.options) : settled;
      const seats = seatsOf(game, options as never);
      const about: About = {
        specs: game.options, seats, wrong: isRefusal(settled) ? settled.message : (game.check?.(options) ?? null),
        sides: game.sides?.(options, Math.max(seats[0], Math.min(seats[1], q.seats ?? seats[0]))) ?? null,
        clock: game.clock === true, draws: game.draws === true, hidden: game.hidden === true, undo: undoOf(game, options as never), daily: game.daily ?? null, alone: seats[0] === 1,
      };
      return JSON.stringify(about);
    },
  });
  return runtime;
}
