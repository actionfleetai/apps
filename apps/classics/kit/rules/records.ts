// What stays after a game: a Member's own record (`me`, which works offline
// and follows them to every device) and a day's board (`board`).
import { defineType, refuse, Role } from '@actionfleet/rules';
import type { Daily } from './game.ts';

export interface Tally {
  played: number;
  won: number;
  lost: number;
  /** Wins in a row, now and at best. */
  row: number;
  bestRow: number;
  /** The best time of a win, in ms, or 0. */
  fastest: number;
  /** The best score, or null. */
  best: number | null;
}
export interface Me {
  /** By the id of the variant's preset in game.json; 'own' for rules of their own, 'day' for the puzzles of the day. */
  tallies: Record<string, Tally>;
  /** Days whose puzzle was finished: how long it took, in ms. The newest 100. */
  days: Record<string, number>;
  /** Games already counted, the newest 50: one is never counted twice. */
  seen: string[];
}

export const noTally = (): Tally => ({ played: 0, won: 0, lost: 0, row: 0, bestRow: 0, fastest: 0, best: null });
const whole = (n: unknown): n is number => Number.isInteger(n);

export const me = defineType<Me>({
  type: 'me',
  about: "A Member's own record in this game: games played, wins and best results. Only they can read it.",
  help: {
    count: "{ game, variant, result: 'won'|'lost'|'drawn', ms?, score?, lower?, day? } The Member. Count a finished game once, by its id. `lower` when a lower score is better.",
  },
  authority: 'owner',
  read: 'owner',
  create: Role.Member,
  ids: 'any',
  diverged: 'first',
  init: () => ({ tallies: {}, days: {}, seen: [] }),
  commands: {
    count(state, args) {
      const game = String(args.game ?? '').slice(0, 80);
      const variant = String(args.variant ?? '').slice(0, 60);
      if (!game || !variant) return refuse('what', 'Say which game.');
      if (state.seen.includes(game)) return refuse('seen', 'That game is counted already.');
      if (!['won', 'lost', 'drawn'].includes(args.result)) return refuse('result', 'A game is won, lost or drawn.');
      state.seen = [...state.seen, game].slice(-50);
      if (!Object.hasOwn(state.tallies, variant) && Object.keys(state.tallies).length >= 60) return refuse('many', 'Too many variants.');
      const tally = (state.tallies[variant] ??= noTally());
      tally.played++;
      if (args.result === 'won') {
        tally.won++;
        tally.row++;
        tally.bestRow = Math.max(tally.bestRow, tally.row);
        if (whole(args.ms) && args.ms > 0) tally.fastest = tally.fastest ? Math.min(tally.fastest, args.ms) : args.ms;
      } else {
        if (args.result === 'lost') tally.lost++;
        tally.row = 0;
      }
      // Fewer is better only for whoever got there: a puzzle given up after two moves is nobody's best.
      if (whole(args.score) && !(args.lower && args.result === 'lost')) tally.best = tally.best === null ? args.score : args.lower ? Math.min(tally.best, args.score) : Math.max(tally.best, args.score);
      if (typeof args.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(args.day) && (args.result === 'won' || (whole(args.score) && !args.lower))) {
        state.days[args.day] ??= whole(args.ms) ? args.ms : 0;
        for (const old of Object.keys(state.days).sort().slice(0, -100)) delete state.days[old];
      }
    },
  },
});

export interface Row {
  who: string;
  name: string;
  ms: number;
  score: number;
}
export interface Board {
  best: 'fastest' | 'highest' | 'lowest';
  rows: Row[];
  /** Everyone who finished, those below the rows too. */
  count: number;
}
const MOST_ROWS = 200;
/** The id of a day's board. */
export const dayBoard = (day: string, daily: Pick<Daily<any>, 'edition'> | undefined): string => `day-${day}${(daily?.edition ?? 1) > 1 ? `-${daily!.edition}` : ''}`;

export const board = defineType<Board>({
  type: 'board',
  about: "A day's puzzle: who did it, best first.",
  help: { post: 'A table only, when its puzzle of the day is done.' },
  authority: 'server',
  read: 'everyone',
  create: Role.Member,
  ids: 'any',
  init: () => ({ best: 'fastest', rows: [], count: 0 }),
  commands: {
    post(state, args, ctx) {
      const table = `${ctx.stream.slice(0, ctx.stream.indexOf('.'))}.table/`;
      if (!ctx.from.startsWith(table)) return refuse('from', 'Results come from the tables.');
      const row: Row = { who: String(args.who), name: String(args.name).slice(0, 40), ms: args.ms | 0, score: args.score | 0 };
      if (state.rows.some((one) => one.who === row.who)) return;
      state.best = args.best;
      state.count++;
      state.rows.push(row);
      const points = (one: Row) => (state.best === 'highest' ? -one.score : state.best === 'lowest' ? one.score : one.ms);
      state.rows.sort((a, b) => points(a) - points(b) || a.ms - b.ms);
      state.rows.length = Math.min(state.rows.length, MOST_ROWS);
    },
  },
  summary: (state) => ({ count: state.count }),
  view: (state) => state,
});
