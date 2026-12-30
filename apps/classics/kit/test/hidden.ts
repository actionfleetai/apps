// Finds what a seat is told that it should not know. All that it cannot see is
// dealt again (`redeal`), and whatever reaches that seat has to stay the same:
// its view, its moves, why a move is refused, what is noted and what is said.
import assert from 'node:assert/strict';
import { alike, copy, type PlayCtx } from '../rules/game.ts';
import { isRefusal, type Value } from '../rules/options.ts';
import { rngOver, seeded, type Rng } from '../rules/random.ts';
import { JUNK, start, type AnyGame } from './trial.ts';

interface Tried {
  /** Why it was refused, or null. */
  no: string | null;
  state: any;
  wakes: number | null;
  notes: { kind: string; data?: unknown; only?: number[] }[];
  said: string;
}

/**
 * Plays one game at random and looks through the eyes of one seat after another.
 * Returns how often something was really dealt again. A short game can end before
 * there is anything to deal; over several games it must not stay at nothing.
 */
export function staysHidden(game: AnyGame, options: Record<string, Value>, { seats, seed = 1, longest = 3000, anyMove }: { seats: number; seed?: number; longest?: number; anyMove?(view: any, rng: Rng, seat: number): unknown }): number {
  const one = start(game, options, { seats, seed });
  const luck = rngOver(seeded(seed, 31, 32, 33));
  const seen = (state: unknown, seat: number | null) => copy(game.view!(state, seat));
  const listed = (state: unknown, seat: number) => game.moves(state, seat)?.map((move) => JSON.stringify(move)).sort() ?? null;
  const tried = (state: unknown, seat: number, move: unknown, turn: number): Tried => {
    const after = copy(state);
    const out: Tried = { no: null, state: after, wakes: null, notes: [], said: '' };
    // The same dice each time: only the deal differs.
    const ctx: PlayCtx = {
      rng: rngOver(seeded(seed, turn, 34, 35)), now: one.now,
      note: (kind, data, only) => void out.notes.push({ kind, data, ...(only && { only }) }),
      wake: (ms) => void (out.wakes = ms > 0 ? one.now + ms : 0),
    };
    try {
      const no = game.play(after, seat, copy(move), ctx);
      if (isRefusal(no)) out.no = `${no.refuse}: ${no.message}`;
      else out.said = game.say(copy(state), seat, copy(move));
    } catch {
      out.no = 'threw';
    }
    return out;
  };
  /** What a seat hears of a move. */
  const heard = ({ notes, said }: Tried, seat: number) => copy({ said, notes: notes.filter((note) => !note.only || note.only.includes(seat)).map(({ kind, data }) => ({ kind, data })) });
  /** A move for a seat, legal or nearly. */
  const some = (state: unknown, seat: number) => {
    const moves = game.moves(state, seat);
    return moves ? luck.pick(moves) : anyMove!(seen(state, seat), luck, seat);
  };
  /** Moves of before and of others. Most of them are wrong, and why must not depend on what is hidden. */
  const tries: unknown[] = [...JUNK];
  let dealt = 0;
  for (let n = 0; n < longest && !one.over; n++) {
    if (!one.turn.length) {
      one.wait(one.wakes - one.now);
      continue;
    }
    const seat = luck.pick(one.turn);
    const who = luck.below(seats);
    const at = `move ${n + 1}, seat ${who}`;
    const other = copy(game.redeal!(copy(one.state), who, luck));
    if (!alike(other, one.state)) dealt++;
    assert.deepEqual(seen(other, who), seen(one.state, who), `${at}: it sees another table after redeal`);
    assert.deepEqual(seen(other, null), seen(one.state, null), `${at}: whoever watches sees what this seat does not`);
    assert.deepEqual(game.turn(other), game.turn(one.state), `${at}: whose turn it is tells what is hidden`);
    if (one.turn.includes(who)) {
      try {
        tries.push(some(other, luck.below(seats)));
      } catch {
        // Not every game can list moves for a seat whose turn it is not.
      }
      assert.deepEqual(listed(other, who), listed(one.state, who), `${at}: its list of moves tells what is hidden`);
      for (let k = 0; k < 4; k++) {
        const move = luck.pick(tries);
        assert.equal(tried(other, who, move, n).no, tried(one.state, who, move, n).no, `${at}: whether ${JSON.stringify(move)} is refused, and why, tells what is hidden`);
      }
    }
    const move = some(one.state, seat);
    const real = tried(one.state, seat, move, n);
    tries.push(move);
    if (tries.length > 60) tries.splice(JUNK.length, 2);
    if (real.no) continue;
    const after = seen(real.state, who);
    /** What looks the same to a seat has to sound the same. */
    const same = (twin: Tried, what: string) => {
      if (!twin.no && alike(seen(twin.state, who), after)) assert.deepEqual(heard(twin, who), heard(real, who), `${at}: ${what}`);
    };
    same(tried(other, seat, move, n), `say() or a note of ${JSON.stringify(move)} tells what is hidden: a note can name who may know, with \`only\``);
    if (who !== seat) {
      const twin = some(one.state, seat);
      same(tried(one.state, seat, twin, n), `say() or a note tells ${JSON.stringify(move)} from ${JSON.stringify(twin)}, which look the same to it`);
    }
    one.state = copy(real.state);
    if (real.wakes !== null) one.wakes = real.wakes;
    one.now += 700;
  }
  return dealt;
}
