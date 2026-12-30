// A host for one table without a host: it keeps the state, numbers the lines
// and holds the timers, and asks the rules through the same JSON that the
// real host uses. The page runs one on a worker; the tests run one directly.
import type { MemberRef, Role, TimerOp } from '@actionfleet/rules';

export interface Due {
  key: string;
  at: number;
  name: string;
  args: unknown;
}
/** Everything needed to go on later: this is what the page saves. */
export interface Kept {
  id: string;
  state: string;
  seq: number;
  timers: Due[];
}
export type Answer = { ok: true } | { ok: false; refusal: string; message: string };

const seed = (): string => {
  const parts = crypto.getRandomValues(new Uint32Array(2));
  return ((BigInt(parts[0]!) << 32n) | BigInt(parts[1]!)).toString();
};

export class Desk {
  id: string;
  state: string | null = null;
  seq = 0;
  timers: Due[] = [];
  /** Commands the rules sent to other streams, and what lists show. The page has no use for them; the tests do. */
  sent: unknown[] = [];
  summary: unknown = null;

  constructor(id: string, kept?: Kept) {
    this.id = id;
    if (kept) Object.assign(this, { state: kept.state, seq: kept.seq, timers: kept.timers });
  }
  kept(): Kept | null {
    return this.state === null ? null : { id: this.id, state: this.state, seq: this.seq, timers: this.timers };
  }
  /** What to ask the rules for this command. */
  ask(name: string, args: unknown, member: MemberRef, role: Role, now: number, from = '', lineSeed = seed()): string {
    const line = { seq: this.seq + 1, member, role, at: now, seed: lineSeed, id: `${this.seq + 1}`, name, args: args ?? {}, stream: this.id, parent: '', from };
    return JSON.stringify({ op: 'apply', type: 'table', state: this.state, line });
  }
  /** Take what the rules answered. */
  take(answer: string, now: number): Answer {
    const said = JSON.parse(answer) as { ok: boolean; refusal: string; message: string; state: string; summary: unknown; timers: TimerOp[]; effects: unknown[] };
    if (!said.ok) return { ok: false, refusal: said.refusal, message: said.message };
    this.state = said.state;
    this.seq++;
    this.sent.push(...said.effects);
    this.summary = said.summary;
    for (const op of said.timers) {
      this.timers = this.timers.filter((timer) => timer.key !== op.key);
      if (!('cancel' in op)) this.timers.push({ key: op.key, at: now + op.ms, name: op.name, args: op.args });
    }
    return { ok: true };
  }
  /** The next timer to go off, or null. */
  next(): Due | null {
    return this.timers.reduce<Due | null>((first, timer) => (!first || timer.at < first.at ? timer : first), null);
  }
  /** Take a timer that went off out of the list, before asking the rules. */
  off(due: Due): void {
    this.timers = this.timers.filter((timer) => timer !== due);
  }
  /** Ask how it looks to `who`; with `seat`, as if they had that seat alone. */
  look(who: string, seat?: number): string {
    let state = this.state;
    if (seat !== undefined) {
      const table = JSON.parse(state!) as { seats: { who: string }[] };
      for (const [n, one] of table.seats.entries()) if (one.who === who && n !== seat) one.who = `${who}-${n}`;
      state = JSON.stringify(table);
    }
    return JSON.stringify({ op: 'views', type: 'table', state, viewers: [{ id: who, role: 1 }] });
  }
  static seen<V>(answer: string): V {
    return JSON.parse((JSON.parse(answer) as { views: string[] }).views[0]!) as V;
  }
}
