// Tests every game gets. A game's own test.ts calls `testGame` and then adds
// what is special to it: `node --test games/<id>/test.ts`.
//
// FULL=1 plays many more games, as before a Version lands. `--record`, after the
// file, plays one game of each preset and keeps what came of it: record.ts.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { test } from 'node:test';
import { copy, seatsOf } from '../rules/game.ts';
import { defaults, isRefusal, settle, type Value } from '../rules/options.ts';
import { rngOver, seeded, seededBy, type Rng } from '../rules/random.ts';
import type { GameInfo } from '../web/info.ts';
import { staysHidden } from './hidden.ts';
import { follow, partOf } from './imports.ts';
import { compare, readRecord, record } from './record.ts';
import { busy, JUNK, start, TestTable, type AnyGame } from './trial.ts';

export { start, TestTable, Trial } from './trial.ts';
export const FULL = !!process.env.FULL;

// ---------- what every game must do ----------

export interface Trials {
  /** Games played at random for each preset and number of seats. */
  games?: number;
  /** A game played at random is over within this many moves. */
  longest?: number;
  /** For games whose moves are too many to list: some move, legal or not, for a random player. */
  anyMove?(view: any, rng: Rng, seat: number): unknown;
  /** A hard computer player beats a random one this many times in ten; null when chance decides. */
  beats?: number | null;
  /** Presets left out of the random games, with the reason. */
  skip?: Record<string, string>;
  /** Longest a computer player may think, in ms on this machine. */
  think?: number;
  /** How many sets of options are drawn at random and played, besides the presets: 6. */
  mixes?: number;
}

const frozen = (value: unknown) => JSON.stringify(value);
/** Whole numbers only, nothing that JSON loses: what a state must be. */
function plain(value: unknown, path = 'state'): void {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return;
  if (typeof value === 'number') return assert.ok(Number.isSafeInteger(value) && !Object.is(value, -0), `${path} is ${Object.is(value, -0) ? '-0' : value}: whole numbers only`);
  if (Array.isArray(value)) {
    for (let n = 0; n < value.length; n++) {
      assert.ok(n in value && value[n] !== undefined, `${path}[${n}] is empty: JSON makes it null`);
      plain(value[n], `${path}[${n}]`);
    }
    return;
  }
  assert.equal(typeof value, 'object', `${path} is a ${typeof value}`);
  assert.ok(Object.getPrototypeOf(value) === Object.prototype, `${path} is not a plain object`);
  for (const [name, one] of Object.entries(value as object)) if (one !== undefined) plain(one, `${path}.${name}`);
}

/** Plays one game at random, to its end, and checks each step of it. With `bot`, a computer player has a say now and then. */
function playOut(game: AnyGame, options: Record<string, Value>, { seats, seed, longest, anyMove, bot = false }: { seats: number; seed: number; longest: number; anyMove: Trials['anyMove']; bot?: boolean }): void {
  const one = start(game, options, { seats, seed });
  const luck = rngOver(seeded(seed, 2, 3, 4));
  const log: { seat: number; move: unknown; at: number; woke?: boolean }[] = [];
  let n = 0;
  let dull = 0;
  for (; n < longest && !one.over; n++) {
    const turn = one.turn;
    if (!turn.length) {
      assert.ok(one.wakes, `move ${n}: nobody's turn, not over, and no timer set`);
      one.wait(one.wakes - one.now);
      log.push({ seat: -1, move: null, at: one.now, woke: true });
      continue;
    }
    assert.equal(new Set(turn).size, turn.length);
    for (const seat of turn) assert.ok(Number.isInteger(seat) && seat >= 0 && seat < seats, `turn says seat ${seat}`);
    const seat = luck.pick(turn);
    const before = frozen(one.state);
    const moves = game.moves(one.state, seat);
    assert.equal(frozen(one.state), before, 'moves() changed the state');
    const view = one.view(seat);
    one.view(null);
    game.turn(one.state);
    game.over(one.state);
    assert.equal(frozen(one.state), before, 'view(), turn() or over() changed the state');
    plain(JSON.parse(JSON.stringify(view)), 'view');
    if (n % 17 === 3) {
      for (const junk of JUNK) {
        if (moves?.some((move) => frozen(move) === frozen(junk)) || (moves === null && anyMove)) continue;
        const kept = copy(one.state);
        let said: unknown;
        try {
          said = game.play(one.state, seat, copy(junk), one.ctx());
        } catch {
          said = { refuse: 'threw' };
        }
        if (moves) assert.ok(isRefusal(said), `move ${n}: ${frozen(junk)} was taken`);
        one.state = kept;
      }
    }
    let move: unknown;
    if (moves) {
      assert.ok(moves.length > 0, `move ${n}: seat ${seat} is to play and has no move`);
      if (n % 11 === 0) assert.equal(new Set(moves.map(frozen)).size, moves.length, 'the same move is listed twice');
      move = copy(luck.pick(moves));
    } else {
      assert.ok(anyMove, 'moves() lists none: give testGame an anyMove');
      move = anyMove(view, luck, seat);
    }
    const wish = bot && n % 6 === 0 && n < 120 ? game.bot(copy(view), { seat, level: n % 12 ? 2 : 1, options: options as never, moves, rng: luck }) : null;
    move = wish ?? move;
    const kept = copy(one.state);
    const said = game.play(one.state, seat, copy(move), one.ctx());
    if (moves || wish !== null) assert.ok(!said, `move ${n}: ${frozen(move)}, ${wish === null ? 'which is listed' : 'from the computer player'}, was refused: ${said && said.message}`);
    else if (said) {
      one.state = kept;
      if (++dull > longest) assert.fail('no move of anyMove is ever taken');
      continue;
    }
    if (n % 5 === 0) plain(JSON.parse(JSON.stringify(one.state)));
    assert.deepEqual(JSON.parse(JSON.stringify(one.state)), JSON.parse(JSON.stringify(copy(one.state))));
    assert.equal(typeof game.say(kept, seat, move), 'string');
    log.push({ seat, move, at: one.now });
    one.now += 700;
    // The state goes through JSON between any two moves.
    one.state = copy(one.state);
  }
  assert.ok(one.over, `seats ${seats}, seed ${seed}: not over after ${longest} moves`);
  const over = one.over!;
  assert.ok(over.reason, 'a result says why');
  for (const seat of over.winners) assert.ok(Number.isInteger(seat) && seat >= 0 && seat < seats);
  if (over.scores) assert.equal(over.scores.length, seats);
  assert.ok(frozen(one.state).length < 300_000, `the state is ${frozen(one.state).length} characters`);
  // The same seed and moves give the same game: undo depends on it.
  const twin = start(game, options, { seats, seed });
  for (const line of log) {
    twin.now = line.at;
    if (line.woke) {
      twin.wakes = 0;
      game.wake!(twin.state, twin.ctx());
    } else game.play(twin.state, line.seat, copy(line.move), twin.ctx());
  }
  assert.deepEqual(JSON.parse(frozen(twin.state)), JSON.parse(frozen(one.state)), 'played again, it came out differently');
}

export function testGame(game: AnyGame, url: string, trials: Trials = {}): void {
  const here = dirname(new URL(url).pathname);
  // In a built Version it is beside src/, with the art.
  const top = existsSync(join(here, 'game.json')) ? here : join(here, '../../..');
  const info = JSON.parse(readFileSync(join(top, 'game.json'), 'utf8')) as GameInfo;
  const games = trials.games ?? (FULL ? 40 : 4);
  const longest = trials.longest ?? 3000;
  const mostMs = trials.think ?? 400;

  const again = `node ${relative(process.cwd(), join(here, 'test.ts'))} --record`;
  if (process.argv.includes('--record')) {
    record(game, info, here, trials.skip, trials.anyMove);
    console.log(`Recorded: ${relative(process.cwd(), join(here, 'record.json'))}. Commit it with the game.`);
    process.exit(0);
  }

  test(`${info.id}: game.json fits the rules`, () => {
    for (const name of ['id', 'title', 'about'] as const) assert.ok(info[name], `game.json has no ${name}`);
    assert.ok(info.about.length <= 120, 'about is one short line');
    assert.ok(info.how.length >= 2, 'say how to play, in steps');
    assert.ok(info.skins.length >= 2, 'at least two skins');
    assert.ok(info.presets.length >= 1, 'at least one preset');
    assert.equal(new Set(info.presets.map((one) => one.id)).size, info.presets.length, 'two presets share an id');
    for (const preset of info.presets) {
      const options = settle(game.options, preset.options ?? {});
      assert.ok(!isRefusal(options), `${preset.id}: ${JSON.stringify(options)}`);
      assert.equal(game.check?.(options) ?? null, null, preset.id);
      const [least, most] = seatsOf(game, options);
      if (preset.seats !== undefined) assert.ok(preset.seats >= least && preset.seats <= most, `${preset.id} has ${preset.seats} seats`);
      if (preset.clock) assert.ok(game.clock, `${preset.id} has a clock, and the game says it has none`);
    }
    for (const spec of Object.values(game.options) as { default: unknown; choices: { value: unknown }[]; label: string }[]) {
      assert.ok(spec.choices.some((one) => one.value === spec.default), `${spec.label}: its default is not one of its choices`);
    }
  });

  test(`${info.id}: game.json says what it is made of`, () => {
    const parts = new Set(follow([join(here, 'rules.ts')], { types: false }).map(partOf));
    assert.deepEqual([...parts].filter((part) => part.startsWith('kit/engines/')), info.engine ? [`kit/engines/${info.engine}`] : [], '"engine" names the one that rules.ts imports');
    assert.ok(!parts.has('kit/web'), 'rules.ts leads to kit/web, which cannot run on the host');
    for (const { file, license, from } of info.licenses ?? []) {
      assert.ok(existsSync(join(top, file)) || existsSync(join(here, file)), `licenses: there is no ${file}`);
      assert.ok(license && from, `licenses: ${file} needs its license and where it is from`);
    }
  });

  for (const preset of info.presets) {
    if (trials.skip?.[preset.id]) continue;
    const options = { ...defaults(game.options), ...preset.options } as Record<string, Value>;
    const [least, most] = seatsOf(game, options);
    const counts = [...new Set([least, preset.seats ?? least, Math.min(most, 3), most])];

    test(`${info.id}/${preset.id}: random games end, replay and stay plain`, () => {
      for (const seats of counts) {
        for (let k = 0; k < (seats === counts[0] ? games : Math.ceil(games / 2)); k++) {
          playOut(game, options, { seats, seed: seats * 1000 + k + 1, longest, anyMove: trials.anyMove });
        }
      }
    });

    test(`${info.id}/${preset.id}: a table of computer players plays to the end, fast enough`, () => {
      const seats = preset.seats ?? Math.max(least, Math.min(2, most));
      for (const level of FULL ? [1, 2, 3] : [2]) {
        const table = new TestTable(game);
        // Someone sits down, gives up their seat's play to nobody: they play at random.
        const opened = table.send(1, 'open', { name: preset.name, options, clock: null, seats, bots: level });
        assert.ok(opened.ok, JSON.stringify(opened));
        const luck = rngOver(seeded(level, 5, 6, 7));
        let n = 0;
        for (; n < longest * 2; n++) {
          const view = table.view(1);
          if (view.phase === 'over') break;
          if (view.yourTurn) {
            const move = view.moves ? luck.pick(view.moves) : trials.anyMove!(view.game, luck, view.seat!);
            const said = table.send(1, 'move', { move });
            if (view.moves) assert.ok(said.ok, JSON.stringify(said));
            else if (!said.ok) table.tick();
          } else assert.ok(table.tick(), 'nobody can play, and no timer is set');
        }
        const view = table.view(1);
        assert.equal(view.phase, 'over', `not over after ${n} steps at level ${level}`);
        assert.ok(table.slowest < mostMs * 2, `a call took ${Math.round(table.slowest)} ms`);
        assert.ok((table.desk.state?.length ?? 0) < 700_000, 'the table is too big to keep');
      }
    });
  }

  const specs = Object.entries(game.options) as [string, { choices: { value: Value }[] }][];
  if (specs.length && trials.mixes !== 0) {
    test(`${info.id}: options mixed by hand play to the end, or say why they do not go together`, () => {
      const luck = rngOver(seededBy(`mixes of ${info.id}`));
      const most = (trials.mixes ?? 6) * (FULL ? 5 : 1);
      for (let k = 0, played = 0; k < most * 10 && played < most; k++) {
        const options = Object.fromEntries(specs.map(([name, { choices }]) => [name, luck.pick(choices).value]));
        const wrong = game.check?.(options) ?? null;
        if (wrong !== null) {
          assert.ok(typeof wrong === 'string' && wrong.length > 5, `${frozen(options)}: check() gives no reason`);
          continue;
        }
        played++;
        const [fewest, many] = seatsOf(game, options);
        const seats = fewest + luck.below(Math.min(many, fewest + 3) - fewest + 1);
        try {
          playOut(game, options, { seats, seed: 5000 + k, longest, anyMove: trials.anyMove, bot: true });
        } catch (error) {
          (error as Error).message = `${seats} seats, ${frozen(options)}: ${(error as Error).message}`;
          throw error;
        }
      }
    });
  }

  const kept = readRecord(here);
  test(`${info.id}: games that were recorded still go as they did`, { skip: kept ? false : `there are none. Once the game is done: ${again}` }, (t) => {
    try {
      const fresh = compare(game, info, kept!, trials.anyMove);
      if (fresh.length) t.diagnostic(`not recorded yet: ${fresh.join(', ')}. ${again}`);
    } catch (error) {
      (error as Error).message += `\nIf that is meant, or nobody has played this game yet: ${again}`;
      throw error;
    }
  });

  test(`${info.id}: computer players make legal moves in time`, () => {
    let slowest = 0;
    for (const preset of info.presets) {
      const options = { ...defaults(game.options), ...preset.options } as Record<string, Value>;
      const [least, most] = seatsOf(game, options);
      for (const level of [1, 2, 3] as const) {
        const seats = preset.seats ?? Math.max(least, Math.min(2, most));
        const one = start(game, options, { seats, seed: level * 11 });
        const mind = rngOver(seeded(level, 8, 9, 10));
        let idle = 0;
        for (let n = 0; n < (FULL ? 120 : 24) && !one.over; n++) {
          if (!one.turn.length) {
            one.wait(one.wakes - one.now);
            continue;
          }
          const seat = mind.pick(one.turn);
          const moves = game.moves(one.state, seat);
          const view = copy(one.view(seat));
          const from = busy();
          const move = game.bot(view, { seat, level, options: options as never, moves, rng: mind });
          slowest = Math.max(slowest, busy() - from);
          if (move === null) {
            assert.ok(++idle < 400, `${preset.id}: the computer player never plays`);
            if (one.wakes) one.wait(one.wakes - one.now);
            continue;
          }
          const said = game.play(one.state, seat, copy(move), one.ctx());
          assert.ok(!said, `${preset.id}, level ${level}: the computer player's ${JSON.stringify(move)} was refused: ${said && said.message}`);
        }
      }
    }
    assert.ok(slowest < mostMs, `a computer player thought for ${Math.round(slowest)} ms; the host stops it at 500`);
  });

  if (game.hidden) {
    test(`${info.id}: nobody sees what is hidden`, () => {
      for (const preset of info.presets) {
        const options = { ...defaults(game.options), ...preset.options } as Record<string, Value>;
        const [least, most] = seatsOf(game, options);
        const seats = preset.seats ?? Math.max(2, least, Math.min(2, most));
        // Two deals that look the same to someone must give them the same view: shuffle, and views must not carry the state.
        const one = start(game, options, { seats, seed: 5 });
        assert.ok(game.view, 'hidden needs a view');
        const watching = frozen(one.view(null));
        const views = Array.from({ length: seats }, (_, seat) => frozen(one.view(seat)));
        assert.ok(new Set([...views, watching]).size > 1, `${preset.id}: every seat sees the same, so nothing is hidden`);
        assert.notEqual(watching, frozen(one.state), `${preset.id}: someone watching sees the whole state`);
      }
    });
  }
  if (game.hidden || game.redeal) {
    test(`${info.id}: what is hidden stays hidden through a whole game`, { skip: game.redeal ? false : 'the game has no `redeal`' }, () => {
      for (const preset of info.presets) {
        if (trials.skip?.[preset.id]) continue;
        const options = { ...defaults(game.options), ...preset.options } as Record<string, Value>;
        const seats = preset.seats ?? Math.max(2, seatsOf(game, options)[0]);
        try {
          let dealt = 0;
          // One game is enough for most. A preset that can be over in a throw gets more of them.
          for (let seed = 1; seed <= (FULL ? 10 : 1) || (!dealt && seed <= 20); seed++) dealt += staysHidden(game, options, { seats, seed, longest: Math.min(longest, FULL ? longest : 500), anyMove: trials.anyMove });
          assert.ok(dealt, 'redeal never dealt anything again');
        } catch (error) {
          (error as Error).message = `${preset.id}: ${(error as Error).message}`;
          throw error;
        }
      }
    });
  }

  if (trials.beats !== null && seatsOf(game, { ...defaults(game.options), ...info.presets[0]!.options })[1] > 1 && !('way' in game.options)) {
    test(`${info.id}: the hard computer player beats a random one`, () => {
      const preset = info.presets[0]!;
      const options = { ...defaults(game.options), ...preset.options } as Record<string, Value>;
      const seats = preset.seats ?? Math.max(2, seatsOf(game, options)[0]);
      const rounds = FULL ? 20 : 6;
      const sides = game.sides?.(options as never, seats) ?? Array.from({ length: seats }, (_, n) => n);
      const enough = Math.ceil(((trials.beats ?? 8) * rounds * 2) / 10);
      let points = 0;
      let played = 0;
      // No more games than it takes to know: some computer players think for long.
      for (let k = 0; k < rounds && points < enough && points + 2 * (rounds - k) >= enough; k++) {
        played++;
        const one = start(game, options, { seats, seed: 900 + k });
        const mind = rngOver(seeded(k, 21, 22, 23));
        const smart = k % seats;
        for (let n = 0; n < longest && !one.over; n++) {
          if (!one.turn.length) {
            one.wait(one.wakes - one.now);
            continue;
          }
          const seat = mind.pick(one.turn);
          const moves = game.moves(one.state, seat);
          const view = copy(one.view(seat));
          const move = sides[seat] === sides[smart] ? game.bot(view, { seat, level: 3, options: options as never, moves, rng: mind }) : moves ? mind.pick(moves) : trials.anyMove!(view, mind, seat);
          if (move === null) {
            if (one.wakes) one.wait(one.wakes - one.now);
            continue;
          }
          const kept = copy(one.state);
          if (game.play(one.state, seat, copy(move), one.ctx())) one.state = kept;
        }
        const winners = one.over?.winners ?? [];
        if (winners.includes(smart)) points += 2;
        else if (!winners.length) points += 1;
      }
      assert.ok(points >= enough, `it won ${points / 2} of ${played}, and needs ${enough / 2} of ${rounds}`);
    });
  }
}
