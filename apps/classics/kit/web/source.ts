// A table, wherever it is: on this device, run by the rules in a worker, or
// online, run by the same rules on the host. The page draws both the same way.
import type { Client, Stream } from './client.ts';
import { Desk, type Answer, type Kept } from '../rules/desk.ts';
import type { About, Asked } from '../rules/index.ts';
import type { TableView } from '../rules/table.ts';
import { load, save } from './af.ts';

/** The rules on their own thread. */
export class Rules {
  private worker: Worker;
  private waiting = new Map<number, { resolve(text: string): void; reject(error: Error): void }>();
  private count = 0;

  constructor(url = 'worker.js') {
    // The page's address is a Track's; its files are the Version's, by <base>.
    this.worker = new Worker(new URL(url, document.baseURI));
    this.worker.onmessage = ({ data }: MessageEvent<{ id: number; answer: string; error?: string }>) => {
      const one = this.waiting.get(data.id);
      this.waiting.delete(data.id);
      if (data.error !== undefined) one?.reject(new Error(data.error));
      else one?.resolve(data.answer);
    };
    this.worker.onerror = (event) => {
      for (const one of this.waiting.values()) one.reject(new Error(event.message || 'The rules did not load.'));
      this.waiting.clear();
    };
  }
  call(text: string, call = '__af_call'): Promise<string> {
    return new Promise((resolve, reject) => {
      const id = ++this.count;
      this.waiting.set(id, { resolve, reject });
      this.worker.postMessage({ id, call, text });
    });
  }
  async ask<T>(asked: Asked): Promise<T> {
    return JSON.parse(await this.call(JSON.stringify(asked), '__classics')) as T;
  }
  about(options?: Record<string, unknown>, seats?: number): Promise<About> {
    return this.ask<About>({ ask: 'about', ...(options && { options }), ...(seats && { seats }) });
  }
}

export interface Source {
  readonly id: string;
  readonly online: boolean;
  /** What you see, or null until it is known. */
  view: TableView | null;
  /** On one device, when the turn has just gone to someone else: the same moment as whoever moved sees it. */
  readonly after?: TableView | null;
  /** Online: the host has no such table. */
  missing: boolean;
  /** A command is on its way. */
  busy: boolean;
  /** There is no connection to the host. What is sent waits, and goes when there is one. */
  readonly offline: boolean;
  /** Everyone at the table now, by Member id; empty on this device. */
  here: string[];
  /** The time by whoever keeps this table's clock. */
  now(): number;
  send(name: string, args?: unknown): Promise<Answer>;
  watch(listener: () => void): () => void;
  close(): void;
}

const ME = { id: 'here', name: 'You', kind: 'person' as const };

/** A table on this device. It is saved after every change, and goes on where it was. */
export class HereTable implements Source {
  readonly online = false;
  readonly offline = false;
  missing = false;
  busy = false;
  here: string[] = [];
  view: TableView | null = null;
  after: TableView | null = null;
  readonly id: string;
  private desk: Desk;
  private rules: Rules;
  private key: string;
  private listeners = new Set<() => void>();
  private timer = 0;
  private line: Promise<unknown> = Promise.resolve();
  private closed = false;

  /** `key` is where it is saved. */
  constructor(rules: Rules, key: string, id: string, kept?: Kept & { savedAt: number }) {
    this.rules = rules;
    this.key = key;
    this.id = id;
    this.desk = new Desk(id, kept);
    if (kept) void this.wake(kept.savedAt);
  }
  /** The table saved under `key`, if there is one. */
  static saved(rules: Rules, key: string): HereTable | null {
    const kept = load<(Kept & { savedAt: number }) | null>(key, null);
    return kept?.state ? new HereTable(rules, key, kept.id, kept) : null;
  }
  now(): number {
    return Date.now();
  }
  watch(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  close(): void {
    this.closed = true;
    clearTimeout(this.timer);
    this.listeners.clear();
  }
  /** Forget it: the game is over and has been left. */
  forget(): void {
    this.close();
    save(this.key, null);
  }
  send(name: string, args: unknown = {}): Promise<Answer> {
    return this.turn(() => this.apply(name, args, Date.now()));
  }
  /** The time since it was saved does not count: stop the clock then, and start it now. */
  private wake(savedAt: number): Promise<unknown> {
    return this.turn(async () => {
      await this.look();
      if (this.view?.may.pause && !this.view.paused) {
        await this.apply('pause', {}, savedAt);
        await this.apply('resume', {}, Date.now());
      }
      this.changed();
    });
  }
  /** One thing at a time, in order. */
  private turn<T>(work: () => Promise<T>): Promise<T> {
    const next = this.line.then(work);
    this.line = next.catch(() => {});
    return next;
  }
  private async apply(name: string, args: unknown, now: number, from = ''): Promise<Answer> {
    this.busy = true;
    try {
      const said = this.desk.take(await this.rules.call(this.desk.ask(name, args, ME, 2, now, from)), now);
      if (said.ok) await this.look();
      return said;
    } catch (error) {
      return { ok: false, refusal: 'broken', message: `The rules stopped: ${error instanceof Error ? error.message : error}` };
    } finally {
      this.busy = false;
      this.changed();
    }
  }
  private async look(): Promise<void> {
    const before = this.view;
    const view = Desk.seen<TableView>(await this.rules.call(this.desk.look(ME.id)));
    const moved = before?.phase === 'play' && view.phase === 'play' && before.round === view.round && before.seat !== view.seat && view.last?.seat === before.seat;
    this.after = moved ? { ...Desk.seen<TableView>(await this.rules.call(this.desk.look(ME.id, before.seat!))), seats: view.seats } : null;
    this.view = view;
  }
  private changed(): void {
    if (this.closed) return;
    this.keep();
    clearTimeout(this.timer);
    const due = this.desk.next();
    if (due) {
      this.timer = window.setTimeout(() => {
        void this.turn(async () => {
          if (this.closed || !this.desk.timers.includes(due)) return;
          this.desk.off(due);
          await this.apply(due.name, due.args, Math.max(Date.now(), due.at), 'timer');
        });
      }, Math.min(2 ** 30, Math.max(0, due.at - Date.now())));
    }
    for (const listener of [...this.listeners]) listener();
  }
  /** Save it as it is now. */
  keep(): void {
    const kept = this.desk.kept();
    if (kept && !this.closed) save(this.key, { ...kept, savedAt: Date.now() });
  }
}

/** A table on the host. */
export class OnlineTable implements Source {
  readonly online = true;
  busy = false;
  readonly id: string;
  private client: Client;
  private stream: Stream<TableView>;
  private listeners = new Set<() => void>();
  private stop: () => void;
  private create: { type: string; parent: string };

  constructor(client: Client, type: string, app: string, id: string) {
    this.client = client;
    this.id = id;
    this.create = { type, parent: `app/${app}` };
    this.stream = client.open<TableView>(`${type}/${id}`);
    this.stop = this.stream.subscribe(() => this.changed());
  }
  get view(): TableView | null {
    return this.stream.state;
  }
  get missing(): boolean {
    return this.stream.opened && this.stream.missing;
  }
  get offline(): boolean {
    return !this.client.connected;
  }
  get here(): string[] {
    return this.stream.presence.map((one) => one.member.id);
  }
  now(): number {
    return Date.now() + this.client.clockOffset;
  }
  async send(name: string, args: unknown = {}): Promise<Answer> {
    this.busy = true;
    this.changed();
    try {
      const said = await this.client.command(this.stream.id, name, args, name === 'open' ? this.create : undefined);
      return said.ok ? { ok: true } : { ok: false, refusal: said.refusal, message: said.message || 'That did not work.' };
    } finally {
      this.busy = false;
      this.changed();
    }
  }
  watch(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  close(): void {
    this.stop();
    this.listeners.clear();
    this.stream.close();
  }
  private changed(): void {
    for (const listener of [...this.listeners]) listener();
  }
}
