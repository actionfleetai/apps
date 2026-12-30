// One game of each preset, kept beside the game as record.json: two
// letters for each move, made of the move and of what every seat saw after it,
// and how it ended. A test plays a game twice with the same rules, so only this
// tells that a change to them changes games that were played before it.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { alike, copy, seatsOf, type Result } from '../rules/game.ts';
import { defaults, isRefusal, settle, type Value } from '../rules/options.ts';
import { rngOver, seeded, type Rng } from '../rules/random.ts';
import type { GameInfo } from '../web/info.ts';
import { start, TestTable, type AnyGame } from './trial.ts';

interface Played {
  /** Which of the games it is. Left out in a file: SEED. */
  seed?: number;
  seats: number;
  moves: string;
  end: Result | null;
}
export interface Recorded {
  /** By preset; null for one that random games cannot play. */
  presets: Record<string, (Played & { options: Record<string, Value> }) | null>;
  /** The puzzle of a day long ago. */
  day?: { edition: number; puzzle: string };
}
type AnyMove = ((view: any, rng: Rng, seat: number) => unknown) | undefined;

/** Longer games are recorded this far. */
const MOST = 240;
const SEED = 2026;
/** The longest of this many is kept: a short one ends before the rarer rules come into play. */
const TRIES = 12;

/** The same text for the same value, whatever the order of its parts. */
const text = (value: unknown): string => JSON.stringify(value, (_, one) => (one && typeof one === 'object' && !Array.isArray(one) ? Object.fromEntries(Object.entries(one).sort(([a], [b]) => (a < b ? -1 : 1))) : one)) ?? '';
const digest = (value: unknown): string => createHash('sha256').update(text(value)).digest('hex');

function play(game: AnyGame, options: Record<string, Value>, seats: number, anyMove: AnyMove, seed = SEED): Played {
  const one = start(game, options, { seats, seed });
  const luck = rngOver(seeded(seed, 1, 2, 3));
  let mark = digest(one.view(null));
  let moves = '';
  for (let n = 0; n < MOST && !one.over; n++) {
    let line: unknown = 'wait';
    if (!one.turn.length) one.wait(one.wakes - one.now);
    else {
      const seat = luck.pick(one.turn);
      // In an order that does not depend on how the game lists them.
      const list = game.moves(one.state, seat)?.map((move) => ({ move, as: text(move) })).sort((a, b) => (a.as < b.as ? -1 : 1));
      const move = list ? luck.pick(list).move : anyMove!(one.view(seat), luck, seat);
      const before = copy(one.state);
      const said = game.play(one.state, seat, copy(move), one.ctx());
      one.state = said ? before : copy(one.state);
      one.now += 700;
      line = [seat, move, !said];
    }
    mark = digest([mark, line, one.view(null), ...Array.from({ length: seats }, (_, seat) => one.view(seat))]);
    moves += mark.slice(0, 2);
  }
  return { seed, seats, moves, end: one.over && copy(one.over) };
}

function longest(game: AnyGame, options: Record<string, Value>, seats: number, anyMove: AnyMove): Played {
  let best = play(game, options, seats, anyMove);
  for (let n = 1; n < TRIES && best.moves.length < MOST * 2; n++) {
    const next = play(game, options, seats, anyMove, SEED + n);
    if (next.moves.length > best.moves.length) best = next;
  }
  return best;
}

function dayOf(game: AnyGame): Recorded['day'] {
  if (!game.daily) return undefined;
  const table = new TestTable(game).must(1, 'open', { seats: 1, options: game.daily.options ?? {}, day: '2026-01-01' });
  return { edition: game.daily.edition ?? 1, puzzle: digest(table.view(1).game).slice(0, 16) };
}

export const readRecord = (folder: string): Recorded | null => (existsSync(join(folder, 'record.json')) ? (JSON.parse(readFileSync(join(folder, 'record.json'), 'utf8')) as Recorded) : null);

export function record(game: AnyGame, info: GameInfo, folder: string, skip: Record<string, string> = {}, anyMove: AnyMove): void {
  const presets = info.presets.map(({ id, options: own, seats }) => {
    if (skip[id]) return [id, null];
    const options = { ...defaults(game.options), ...own } as Record<string, Value>;
    return [id, { options, ...longest(game, options, seats ?? Math.max(2, seatsOf(game, options)[0]), anyMove) }];
  });
  const day = dayOf(game);
  const lines = presets.map(([id, one]) => `    ${JSON.stringify(id)}: ${JSON.stringify(one)}`);
  writeFileSync(join(folder, 'record.json'), `{\n  "presets": {\n${lines.join(',\n')}\n  }${day ? `,\n  "day": ${JSON.stringify(day)}` : ''}\n}\n`);
}

/** Fails where a game no longer goes as it was recorded. Gives back the presets that are not recorded yet. */
export function compare(game: AnyGame, info: GameInfo, old: Recorded, anyMove: AnyMove): string[] {
  for (const [id, was] of Object.entries(old.presets)) {
    const preset = info.presets.find((one) => one.id === id);
    assert.ok(preset, `the preset "${id}" is gone, and players' records are kept under its id`);
    if (!was) continue;
    const { options, seed, seats, moves, end } = was;
    const settled = settle(game.options, options);
    assert.ok(!isRefusal(settled), `${id}: ${isRefusal(settled) && settled.message} Tables that are open still have it`);
    const now = { ...defaults(game.options), ...preset.options } as Record<string, Value>;
    for (const [name, value] of Object.entries(options)) assert.equal(now[name], value, `"${id}" now stands for another "${name}", and its records are of the old one: give it an id of its own`);
    const again = play(game, now, seats, anyMove, seed);
    const same = Array.from({ length: MOST }, (_, n) => n).find((n) => again.moves.slice(n * 2, n * 2 + 2) !== moves.slice(n * 2, n * 2 + 2));
    assert.equal(same, undefined, `${id}: from move ${same! + 1} on, the game goes another way than it did`);
    assert.ok(alike(again.end, end), `${id}: it ended with ${text(end)}, and now with ${text(again.end)}`);
  }
  const day = dayOf(game);
  if (old.day && old.day.edition === (day?.edition ?? 0)) assert.equal(day!.puzzle, old.day.puzzle, 'the same day now gives another puzzle, on a board where the old one is solved: raise `daily.edition`');
  return info.presets.filter((one) => old.presets[one.id] === undefined).map((one) => one.id);
}
