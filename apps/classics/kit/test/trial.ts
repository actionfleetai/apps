// A game played by a test: its rules alone (`start`), or at a whole table with
// its clock (`TestTable`).
import assert from 'node:assert/strict';
import { Role, type MemberRef } from '@actionfleet/rules';
import { Desk, type Answer } from '../rules/desk.ts';
import { copy, seatsOf, type Game, type PlayCtx, type Result } from '../rules/game.ts';
import { serve } from '../rules/index.ts';
import { isRefusal, settle, type Value } from '../rules/options.ts';
import { rngOver, seeded, type RngState } from '../rules/random.ts';
import type { TableView } from '../rules/table.ts';

export type AnyGame = Game<any, any, any, any>;

// ---------- one game by hand ----------

/** Processor time this process has used, in ms. A clock on the wall would also count whatever else the machine does. */
export const busy = (): number => {
  const { user, system } = process.cpuUsage();
  return (user + system) / 1000;
};

/** A game without a table, for tests of its rules. */
export class Trial<S, M> {
  game: Game<any, S, M, any>;
  options: Record<string, Value>;
  seats: number;
  now = 1_000_000;
  /** When the game's own timer is due, or 0. */
  wakes = 0;
  /** What `ctx.note` said, all of it. */
  notes: { kind: string; data?: unknown; only?: number[] }[] = [];
  state: S;
  private rng: RngState;

  constructor(game: Game<any, S, M, any>, options: Record<string, Value>, seats: number | undefined, seed: number) {
    const settled = settle(game.options, options);
    assert.ok(!isRefusal(settled), JSON.stringify(settled));
    assert.equal(game.check?.(settled) ?? null, null);
    const [least, most] = seatsOf(game, settled);
    this.game = game;
    this.options = settled as Record<string, Value>;
    this.seats = seats ?? Math.max(least, Math.min(2, most));
    this.rng = seeded(seed, seed * 7 + 1, seed * 13 + 5, seed * 31 + 9);
    this.state = game.setup(settled as never, this.seats, this.ctx());
  }
  ctx(): PlayCtx {
    return {
      rng: rngOver(this.rng),
      now: this.now,
      note: (kind, data, only) => void this.notes.push({ kind, ...(data !== undefined && { data }), ...(only && { only }) }),
      wake: (ms) => void (this.wakes = ms > 0 ? this.now + ms : 0),
    };
  }
  get over(): Result | null {
    return this.game.over(this.state);
  }
  get turn(): number[] {
    return this.over ? [] : this.game.turn(this.state);
  }
  /** The legal moves of whoever is to play. */
  moves(seat = this.turn[0]!): M[] {
    return this.game.moves(this.state, seat) ?? [];
  }
  /** Plays a move that must be taken. */
  play(move: M, seat = this.turn[0]!): this {
    const said = this.game.play(this.state, seat, move, this.ctx());
    assert.ok(!said, `${JSON.stringify(move)} was refused: ${said && said.message}`);
    return this;
  }
  /** Tries a move that must be refused; gives back why. */
  refused(move: M, seat = this.turn[0]!): string {
    const kept = copy(this.state);
    let said: unknown;
    try {
      said = this.game.play(this.state, seat, move, this.ctx());
    } catch (error) {
      said = { refuse: 'threw', message: String(error) };
    }
    this.state = kept;
    assert.ok(isRefusal(said), `${JSON.stringify(move)} was taken, and should not be`);
    return said.message;
  }
  /** Lets time pass; the game's timer goes off if it is due. */
  wait(ms: number): this {
    this.now += ms;
    if (this.wakes && this.wakes <= this.now) {
      this.wakes = 0;
      this.game.wake?.(this.state, this.ctx());
    }
    return this;
  }
  view(seat: number | null): any {
    return this.game.view ? this.game.view(this.state, seat) : this.state;
  }
}
/** `const at = start(game, { size: 5 }); at.play({ at: 3 }); at.over` */
export const start = <S, M>(game: Game<any, S, M, any>, options: Record<string, Value> = {}, { seats, seed = 1 }: { seats?: number; seed?: number } = {}): Trial<S, M> => new Trial(game, options, seats, seed);

/** Moves of no game. */
export const JUNK: unknown[] = [0, -1, 1e9, 1.5, '', 'x', true, [], {}, [[]], { from: -1, to: -1 }, { from: 1e9, to: 1e9 }, { to: '__proto__' }, { card: 'x' }, { cards: [0, 0] }, { cards: null }, { word: 5 }, { cell: -5, value: 99 }, { type: 'none' }, { kind: 'none' }, { at: 1.5 }];

// ---------- a table by hand ----------

const person = (n: number): MemberRef => ({ id: `m_${n}`, name: `Player ${n}`, kind: 'person' });

/** A table on the same rules as the host's, with a clock that tests move. */
export class TestTable {
  desk = new Desk('test.table/one');
  now = 1_800_000_000_000;
  slowest = 0;
  private count = 0;
  private call: (request: string) => string;

  constructor(game: AnyGame) {
    serve(game);
    this.call = (globalThis as unknown as { __af_call: (request: string) => string }).__af_call;
  }
  private ask(request: string): string {
    const from = busy();
    const answer = this.call(request);
    this.slowest = Math.max(this.slowest, busy() - from);
    return answer;
  }
  private seed(): string {
    return String((BigInt(++this.count) * 0x9e3779b97f4a7c15n) & 0xffffffffffffffffn);
  }
  send(who: number, name: string, args: unknown = {}): Answer {
    return this.desk.take(this.ask(this.desk.ask(name, args, person(who), Role.Member, this.now, '', this.seed())), this.now);
  }
  /** Sends a command that must be taken. */
  must(who: number, name: string, args: unknown = {}): this {
    const said = this.send(who, name, args);
    assert.ok(said.ok, `${name} was refused: ${JSON.stringify(said)}`);
    return this;
  }
  view(who: number): TableView {
    return Desk.seen<TableView>(this.ask(this.desk.look(person(who).id)));
  }
  /** What lists of tables show of it, to everyone. */
  summary(): { phase: string; taken: number; seats: number; listed: boolean } {
    return this.desk.summary as ReturnType<TestTable['summary']>;
  }
  /** The next timer goes off, whenever that is. False when none is set. */
  tick(): boolean {
    const due = this.desk.next();
    if (!due) return false;
    this.now = Math.max(this.now, due.at);
    this.desk.off(due);
    const said = this.desk.take(this.ask(this.desk.ask(due.name, due.args, person(0), Role.Member, this.now, 'timer', this.seed())), this.now);
    assert.ok(said.ok, `the timer ${due.name} was refused: ${JSON.stringify(said)}`);
    return true;
  }
}
