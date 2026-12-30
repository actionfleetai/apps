// The rules contract: how a stream type is written, and the one runtime that
// applies it in the host, in the browser and in native clients.
// See docs/contract/rules.md.

/** Each may do all that those before it may. */
export const Role = { Guest: 0, Member: 1, Editor: 2, Manager: 3, Owner: 4 } as const;
export type Role = (typeof Role)[keyof typeof Role];

export type MemberKind = 'person' | 'agent' | 'bot' | 'platform';

/** The words for the roles that a record can give someone. */
export type RoleName = 'tester' | 'editor' | 'manager' | 'owner';

/**
 * What a role is worth to rules. A tester is a Member there, for good: rules
 * that have landed know no other number.
 */
export const ROLES: Record<RoleName, Role> = { tester: Role.Member, editor: Role.Editor, manager: Role.Manager, owner: Role.Owner };

export interface MemberRef {
  id: string;
  name: string;
  kind: MemberKind;
}

/** Who may change a record, by Member id. The state of an App's own stream may carry one, as `crew`. */
export type Crew = Record<string, 'editor' | 'manager' | 'owner'>;

export interface Refusal {
  refuse: string;
  message: string;
}

export function refuse(code: string, message: string): Refusal {
  return { refuse: code, message };
}

export interface Effect {
  stream: string;
  name: string;
  args: unknown;
  create?: { type: string; parent: string };
}

export interface Ctx {
  member: MemberRef;
  /** The person an agent or bot belongs to, by id. '' for a person. */
  person: string;
  role: Role;
  /** The line's time, in milliseconds. Never read the clock. */
  now: number;
  /** A 32-bit integer from the line's seed. Never call Math.random. */
  random(): number;
  stream: string;
  /** The stream this one belongs to, or ''. */
  parent: string;
  seq: number;
  /** The stream whose rules emitted this command, or '' when a Member sent it. */
  from: string;
  /** Send a command to another stream once this line is stored. */
  emit(stream: string, name: string, args: unknown, create?: { type: string; parent: string }): void;
  /**
   * Once this line is stored, send `name(args)` to this stream `ms` after
   * `now`, from 'timer'. Setting a key again replaces its timer.
   */
  after(key: string, ms: number, name: string, args?: unknown): void;
  /** Drop the timer set under `key`, if any. */
  cancel(key: string): void;
}

/** Who a private view is for. A guest has id '' and role Guest. */
export interface Viewer {
  id: string;
  role: Role;
  /** Only for the platform's `app`: the numbers of the Versions they may play. */
  plays?: number[];
}

export type TimerOp = { key: string; ms: number; name: string; args: unknown } | { key: string; cancel: true };

/** Timers a stream may hold at once, and the longest wait. */
export const MAX_TIMERS = 16;
export const MAX_WAIT_MS = 30 * 24 * 60 * 60 * 1000;
const TIMER_KEY = /^[a-z0-9-]{1,40}$/;
const TYPE_NAME = /^[a-z][a-z0-9-]{0,30}$/;

export type CommandFn<S> = (state: S, args: any, ctx: Ctx) => void | Refusal;

export interface TypeDef<S> {
  type: string;
  /** One sentence on what this type is, for people and agents. */
  about: string;
  /** One line per command: its arguments and who may send it. */
  help: Record<string, string>;
  authority: 'server' | 'owner';
  /** Who may read: anyone, the Crew, or the Member who owns it. */
  read: 'everyone' | 'crew' | 'owner';
  /** The least role, on the parent, that may create one. */
  create: Role;
  /** 'parent': there is one per parent, named after it. 'any': the creator names it. */
  ids: 'parent' | 'any';
  /** What happens when two devices diverge. Only for authority 'owner'. */
  diverged?: 'ask' | 'first' | 'latest' | 'replay' | 'custom';
  init(): S;
  commands: Record<string, CommandFn<S>>;
  /** The small view shown in lists and prompts. Lists are public: keep secrets out. */
  summary?(state: S): unknown;
  /**
   * What one Member may see. With it, clients get this view and never the
   * state or the lines, so hidden cards stay hidden.
   */
  view?(state: S, viewer: Viewer): unknown;
  /**
   * 'role': nothing in a view hangs on the id, so viewers with the same role
   * who may play the same Versions share one.
   */
  views?: 'role';
  /** Who was added to it, by Member id. Without it, what the state has as `crew`. */
  people?(state: S): Record<string, RoleName> | null;
  /**
   * Move lasting data to this Version's shape. `from` is the Version whose
   * rules decided the stream last. Without it, the state is kept as it is.
   */
  upgrade?(state: any, from: number): S;
}

export function defineType<S>(def: TypeDef<S>): TypeDef<S> {
  return def;
}

/** One stored line, as the rules see it. */
export interface Line {
  seq: number;
  member: MemberRef;
  /** The person an agent or bot belonged to when it sent this, or ''. */
  person?: string;
  role: Role;
  at: number;
  /** A decimal string: 64 bits do not fit a number. */
  seed: string;
  id: string;
  name: string;
  args: unknown;
  stream: string;
  parent: string;
  from: string;
}

export type Applied<S> =
  | { ok: true; state: S; effects: Effect[]; timers: TimerOp[] }
  | { ok: false; refusal: string; message: string };

/** Integer division that truncates toward zero. */
export function div(a: number, b: number): number {
  return (a / b) | 0;
}

// sfc32: small, fast, and the same in every engine because it only uses
// 32-bit integer operations.
export function randomFrom(seed: string, seq: number): () => number {
  const big = BigInt(seed);
  let a = Number(big & 0xffffffffn) | 0;
  let b = Number((big >> 32n) & 0xffffffffn) | 0;
  let c = seq | 0;
  let d = 0x9e3779b9 | 0;
  const next = (): number => {
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return t >>> 0;
  };
  for (let i = 0; i < 12; i++) next();
  return next;
}

export interface Manifest {
  type: string;
  about: string;
  help: Record<string, string>;
  authority: string;
  read: string;
  create: Role;
  ids: string;
  diverged: string;
  commands: string[];
  view: boolean;
  /** 'role' when viewers alike share one view. */
  views: 'role' | '';
}

export interface Runtime {
  manifest(): Manifest[];
  has(type: string): boolean;
  init(type: string): unknown;
  /**
   * Apply one line. `state` stays as it was, whatever the answer: a rule may
   * change a record and then refuse. What it became is in the answer.
   */
  apply(type: string, state: unknown, line: Line): Applied<unknown>;
  summary(type: string, state: unknown): unknown;
  /** What each viewer may see, for a type with `view`. */
  views(type: string, state: unknown, viewers: Viewer[]): unknown[];
  /** Who was added to it, or null. */
  people(type: string, state: unknown): Record<string, RoleName> | null;
  /** The host's entry point: JSON in, JSON out. */
  call(input: string): string;
}

/**
 * `facts` are functions the host may ask by name, with arguments and an answer
 * that are plain JSON, so that it never works out by itself what a rule knows.
 */
export function createRuntime(defs: TypeDef<any>[], facts: Record<string, (...args: any[]) => unknown> = {}): Runtime {
  const types = new Map<string, TypeDef<any>>();
  for (const def of defs) {
    if (!TYPE_NAME.test(def.type)) throw new Error(`type name ${def.type} must match ${TYPE_NAME}`);
    if (types.has(def.type)) throw new Error(`type ${def.type} is defined twice`);
    types.set(def.type, def);
  }
  const get = (type: string): TypeDef<any> => {
    const def = types.get(type);
    if (!def) throw new Error(`unknown type ${type}`);
    return def;
  };

  /** Decides a line on this very state, which is spoilt if it is refused. */
  const decide = (type: string, state: unknown, line: Line): Applied<unknown> => {
    const def = get(type);
    // The platform moves a stream to a new Version's rules with this line.
    if (line.name === UPGRADE && line.member.kind === 'platform') {
      const from = Number((line.args as { from?: number } | null)?.from ?? 0);
      return { ok: true, state: def.upgrade ? def.upgrade(state, from) : state, effects: [], timers: [] };
    }
    const command = Object.hasOwn(def.commands, line.name) ? def.commands[line.name] : undefined;
    if (!command) return { ok: false, refusal: 'unknown', message: `A ${type} has no command "${line.name}".` };
    const effects: Effect[] = [];
    const timers: TimerOp[] = [];
    const timerKey = (key: string): string => {
      if (!TIMER_KEY.test(key)) throw new Error(`timer key ${key} must match ${TIMER_KEY}`);
      return key;
    };
    const ctx: Ctx = {
      member: line.member,
      person: line.person ?? '',
      role: line.role,
      now: line.at,
      random: randomFrom(line.seed, line.seq),
      stream: line.stream,
      parent: line.parent,
      seq: line.seq,
      from: line.from,
      emit(stream, name, args, create) {
        effects.push(create ? { stream, name, args, create } : { stream, name, args });
      },
      after(key, ms, name, args) {
        if (!Number.isInteger(ms) || ms < 0 || ms > MAX_WAIT_MS) throw new Error(`a timer waits 0 to ${MAX_WAIT_MS} ms`);
        timers.push({ key: timerKey(key), ms, name, args: args ?? {} });
      },
      cancel(key) {
        timers.push({ key: timerKey(key), cancel: true });
      },
    };
    const refusal = command(state, line.args ?? {}, ctx);
    if (refusal) return { ok: false, refusal: refusal.refuse, message: refusal.message };
    return { ok: true, state, effects, timers };
  };

  // Copied as the host does between two lines.
  const apply = (type: string, state: unknown, line: Line): Applied<unknown> => decide(type, JSON.parse(JSON.stringify(state)), line);

  const views = (type: string, state: unknown, viewers: Viewer[]): unknown[] => {
    const def = get(type);
    if (!def.view) throw new Error(`a ${type} has no view`);
    if (def.views !== 'role') return viewers.map((viewer) => def.view!(state, viewer) ?? null);
    const shared = new Map<string, unknown>();
    return viewers.map(({ role, plays }) => {
      const key = `${role}:${plays?.join() ?? ''}`;
      if (!shared.has(key)) shared.set(key, def.view!(state, { id: '', role, ...(plays && { plays }) }) ?? null);
      return shared.get(key);
    });
  };

  const people = (type: string, state: unknown): Record<string, RoleName> | null => {
    const def = get(type);
    return (def.people ? def.people(state) : (state as { crew?: Crew }).crew) ?? null;
  };

  const summary = (type: string, state: unknown): unknown => {
    const def = get(type);
    return def.summary ? def.summary(state) : null;
  };

  const manifest = (): Manifest[] =>
    [...types.values()].map((def) => ({
      type: def.type,
      about: def.about,
      help: def.help,
      authority: def.authority,
      read: def.read,
      create: def.create,
      ids: def.ids,
      diverged: def.diverged ?? 'ask',
      commands: Object.keys(def.commands),
      view: typeof def.view === 'function',
      views: def.views ?? '',
    }));

  const call = (input: string): string => {
    const request = JSON.parse(input) as
      | { op: 'manifest' }
      | { op: 'views'; type: string; state: string; viewers: Viewer[] }
      | { op: 'fact'; name: string; args: unknown[] }
      | { op: 'apply'; type: string; state: string | null; line: Line };
    if (request.op === 'manifest') return JSON.stringify(manifest());
    if (request.op === 'views') {
      const seen = views(request.type, JSON.parse(request.state), request.viewers);
      return JSON.stringify({ views: seen.map((view) => JSON.stringify(view)) });
    }
    if (request.op === 'fact') {
      const fact = Object.hasOwn(facts, request.name) ? facts[request.name] : undefined;
      if (!fact) throw new Error(`no fact "${request.name}"`);
      return JSON.stringify({ answer: fact(...request.args) ?? null });
    }
    // A null state means the stream is being created by this line.
    const before = request.state === null ? get(request.type).init() : JSON.parse(request.state);
    // Read from JSON for this line alone, so there is nobody to spoil it for.
    const applied = decide(request.type, before, request.line);
    if (!applied.ok) return JSON.stringify(applied);
    const { state } = applied;
    return JSON.stringify({
      ok: true,
      state: JSON.stringify(state),
      summary: summary(request.type, state),
      // `crew` for good: the bundles of Apps that have landed answer with it.
      crew: people(request.type, state),
      effects: applied.effects,
      timers: applied.timers,
    });
  };

  return { manifest, has: (type) => types.has(type), init: (type) => get(type).init(), apply, summary, views, people, call };
}

/** The command name of the platform's line that moves a stream to new rules. */
export const UPGRADE = '_upgrade';

/** Make a runtime the host's entry point. A rules bundle calls this once. */
export function expose(runtime: Runtime): void {
  (globalThis as { __af_call?: (input: string) => string }).__af_call = runtime.call;
}
