// The table every game is played at: seats, computer players, clocks, undo,
// draws, giving up and playing again. One stream type, `table`, for every game
// and every way to play it: alone, on one device, or with others.
//
// The host runs these rules for a game played online. The page runs the same
// file, in a worker, for a game on this device alone. There is no other copy.
import { defineType, refuse, Role, type Ctx, type Refusal, type TypeDef } from '@actionfleet/rules';
import { alike, copy, listed, seatsOf, undoOf, type Game, type PlayCtx, type Result } from './game.ts';
import { defaults, isRefusal, settle as settleOptions, type Specs, type Value } from './options.ts';
import { rngOver, seeded, seededBy, type RngState } from './random.ts';
import { dayBoard } from './records.ts';

export type Level = 1 | 2 | 3;
export const LEVELS = ['Easy', 'Medium', 'Hard'] as const;

export interface Clock {
  /** Milliseconds each player starts with. */
  base: number;
  /** Milliseconds added after each move. */
  plus: number;
}
export interface Seat {
  /** The Member sitting here, or '' for nobody or a computer player. */
  who: string;
  name: string;
  /** 1 to 3 for a computer player's level, 0 for a person or an empty seat. */
  bot: number;
  /** Games won at this table. */
  wins: number;
}
export interface Note {
  kind: string;
  data?: unknown;
}
/** What the last move did, for sound and motion. `n` counts up, so none is shown twice. */
export interface Last {
  n: number;
  seat: number;
  notes: (Note & { only?: number[] })[];
}
interface Entry {
  s: number;
  m: unknown;
  /** Milliseconds after the game began. */
  t: number;
  x: string;
  /** It threw dice, or shuffled. */
  r?: 1;
}

export interface Table<S = unknown> {
  v: 1;
  phase: 'new' | 'seating' | 'play' | 'over';
  /** What the variant is called, in the maker's words. Only ever shown. */
  name: string;
  options: Record<string, Value>;
  clock: Clock | null;
  seats: Seat[];
  /** Fewest seats that can start. */
  min: number;
  /** Who opened it. */
  by: string;
  /** Anyone may join, not only whoever has the link. */
  listed: boolean;
  /** In the list of open tables now. It drops out when whoever opened it has been away a while. */
  shown: boolean;
  /** The day this is the puzzle of, or ''. */
  day: string;

  rng: RngState;
  /** The generator as the game began, to play it again for an undo. */
  from: RngState;
  /** The computer players' own, so that what they weigh never changes the dice. It stays as it is for a whole game. */
  mind: RngState;
  /** How often a computer player had nothing to play since the last move. */
  idle: number;
  /** The clock changed the game, so its moves alone no longer lead to it: no undo. */
  fixed: boolean;
  g: S | null;
  /** Moves played in this game. */
  n: number;
  began: number;
  log: Entry[];
  last: Last | null;
  left: number[];
  /** When the player to move was given the move. */
  since: number;
  /** When it was paused, or 0. */
  paused: number;
  /** When the game's own timer is due, or 0. */
  wakes: number;
  /** Computer players with a timer set, and when each of them is due. */
  thinking: number[];
  due: number[];
  /** For each seat, since which move it has been its turn without a break; -1 when it is not. */
  owes: number[];
  result: Result | null;
  offers: { draw: number[]; undo: number[]; again: number[] };
  /** Which game this is at the table, from 1. */
  round: number;
}

export interface SeatView extends Seat {
  you: boolean;
}
/** What one Member sees. */
export interface TableView<V = any, M = any> {
  phase: Table['phase'];
  name: string;
  options: Record<string, Value>;
  clock: Clock | null;
  seats: SeatView[];
  min: number;
  mayStart: boolean;
  /** You opened it. */
  yours: boolean;
  listed: boolean;
  shown: boolean;
  day: string;
  /** The seat this is seen from, or null when watching. On one device: whoever is to play. */
  seat: number | null;
  turn: number[];
  /** Your legal moves; null when they are too many to list, or it is not your turn. */
  moves: M[] | null;
  yourTurn: boolean;
  game: V | null;
  /** Each seat plays on a board of its own now, as in a race. */
  apart: boolean;
  n: number;
  /** The moves so far, in words, with who made them. */
  log: { seat: number; text: string }[];
  last: Last | null;
  left: number[];
  since: number;
  began: number;
  paused: number;
  wakes: number;
  result: Result | null;
  offers: Table['offers'];
  round: number;
  /** What you may do now besides playing. */
  may: { undo: boolean; draw: boolean; resign: boolean; claim: boolean; pause: boolean; again: boolean; sit: boolean };
}

/** The longest a game's moves are kept for undo. */
const MOST_MOVES = 4000;
const MOST_SAID = 400;
/** The longest move there may be, as JSON: it is kept, and sent to everyone. */
const LONGEST_MOVE = 4000;
/** After this long without a move, the others may go on without a player. */
export const IDLE_MS = 3 * 60_000;
/** After this long without a word from whoever opened it, a table is no longer listed: they closed the page. */
export const LIST_MS = 10 * 60_000;
const BOT_NAMES = ['Pip', 'Mabel', 'Otis', 'Fern', 'Hugo', 'Ivy', 'Rufus', 'Dot'];

const levelOf = (value: unknown): Level => (value === 1 || value === 3 ? value : 2);
const empty = (seat: Seat) => !seat.who && !seat.bot;
const seatsHeld = (t: Table, who: string): number[] => (who ? t.seats.flatMap((seat, n) => (seat.who === who ? [n] : [])) : []);
const free = (t: Table): number => t.seats.findIndex(empty);
const people = (t: Table): string[] => [...new Set(t.seats.map((seat) => seat.who).filter(Boolean))];

const fresh = <S>(): Table<S> => ({
  v: 1, phase: 'new', name: '', options: {}, clock: null, seats: [], min: 1, by: '', listed: false, shown: false, day: '',
  rng: [0, 0, 0, 0], from: [0, 0, 0, 0], mind: [0, 0, 0, 0], idle: 0, fixed: false, g: null, n: 0, began: 0, log: [], last: null, left: [], since: 0, paused: 0,
  wakes: 0, thinking: [], due: [], owes: [], result: null, offers: { draw: [], undo: [], again: [] }, round: 0,
});

export function tableType<S>(game: Game<Specs, S>): TypeDef<Table<S>> {
  type T = Table<S>;

  const playCtx = (t: T, now: number, notes: Last['notes']): PlayCtx => ({
    rng: rngOver(t.rng),
    now,
    note(kind, data, only) {
      if (notes.length < 200) notes.push({ kind, ...(data !== undefined && { data }), ...(only && { only }) });
    },
    wake(ms) {
      t.wakes = ms > 0 ? now + Math.trunc(ms) : 0;
    },
  });

  const turnOf = (t: T): number[] => (t.phase === 'play' && t.g !== null && !t.paused ? game.turn(t.g) : []);
  const alone = (t: T) => people(t).length <= 1;
  const undo = (t: T) => undoOf(game, t.options as never);
  const teams = (t: T) => game.sides?.(t.options as never, t.seats.length) ?? t.seats.map((_, n) => n);

  // ---------- timers ----------

  /** Set what the clock must do next. Called after every change to a game. */
  function plan(t: T, ctx: Ctx): void {
    // A table opened under an earlier Version goes on under this one.
    t.due ??= [];
    t.owes ??= [];
    const turn = turnOf(t);
    if (!t.paused) t.owes = t.seats.map((_, n) => (!turn.includes(n) ? -1 : (t.owes[n] ?? -1) < 0 || t.owes[n]! > t.n || t.last?.seat === n ? t.n : t.owes[n]!));
    const seat = turn.length === 1 ? turn[0]! : -1;
    if (t.clock && seat >= 0 && !t.paused) ctx.after('flag', Math.max(0, t.left[seat]! - Math.max(0, ctx.now - t.since)), 'flag', { n: t.n });
    else ctx.cancel('flag');
    if (t.wakes && t.phase === 'play' && !t.paused) ctx.after('wake', Math.max(0, t.wakes - ctx.now), 'wake', {});
    else ctx.cancel('wake');
    const bots = turn.filter((n) => t.seats[n]!.bot);
    for (const n of t.thinking) if (!bots.includes(n)) ctx.cancel(`bot-${n}`);
    for (const n of bots) {
      const wait = Math.max(50, Math.min(60_000, Math.trunc(game.pace?.(t.g!, n, t.seats[n]!.bot) ?? 650)));
      // One that waits already may have less to wait for now, never more.
      if (t.thinking.includes(n) && t.due[n]! <= ctx.now + wait) continue;
      t.due[n] = ctx.now + wait;
      ctx.after(`bot-${n}`, wait, 'think', { seat: n });
    }
    t.thinking = bots;
  }

  function quiet(t: T, ctx: Ctx): void {
    ctx.cancel('flag');
    ctx.cancel('wake');
    for (const n of t.thinking) ctx.cancel(`bot-${n}`);
    t.thinking = [];
    t.wakes = 0;
  }

  // ---------- a game's course ----------

  function begin(t: T, ctx: Ctx): void {
    // Only what differs from the defaults: an option added later leaves the day's puzzle as it is.
    const own = Object.entries(t.options).filter(([name, value]) => value !== game.options[name]!.default);
    t.rng = t.day ? seededBy(`${t.day}:${JSON.stringify(own)}`) : seeded(ctx.random(), ctx.random(), ctx.random(), ctx.random());
    t.from = [...t.rng];
    t.mind = seeded(ctx.random(), ctx.random(), ctx.random(), ctx.random());
    t.idle = 0;
    t.fixed = false;
    if (t.shown) ctx.cancel('list');
    t.shown = false;
    t.phase = 'play';
    t.n = 0;
    t.began = ctx.now;
    t.since = ctx.now;
    t.paused = 0;
    t.wakes = 0;
    t.log = [];
    t.result = null;
    t.offers = { draw: [], undo: [], again: [] };
    t.left = t.clock ? t.seats.map(() => t.clock!.base) : [];
    t.round++;
    const notes: Last['notes'] = [];
    t.g = game.setup(t.options as never, t.seats.length, playCtx(t, ctx.now, notes));
    t.last = { n: (t.last?.n ?? 0) + 1, seat: -1, notes: [{ kind: 'begin' }, ...notes] };
    finishOr(t, ctx);
  }

  function end(t: T, ctx: Ctx, result: Result): void {
    t.phase = 'over';
    t.result = result;
    t.offers = { draw: [], undo: [], again: [] };
    for (const n of result.winners) if (t.seats[n]) t.seats[n]!.wins++;
    quiet(t, ctx);
    if (t.day && ctx.stream.includes('.')) report(t, ctx, result);
  }

  function finishOr(t: T, ctx: Ctx): void {
    const result = game.over(t.g!);
    if (result) end(t, ctx, result);
    else plan(t, ctx);
  }

  /** A day's puzzle, done: its result goes on that day's board. */
  function report(t: T, ctx: Ctx, result: Result): void {
    const seat = t.seats.findIndex((one) => one.who);
    // Where the most points win, every game that came to its end counts. Else only one that was solved.
    if (seat < 0 || !(result.winners.includes(seat) || (game.daily?.best === 'highest' && result.scores))) return;
    const prefix = ctx.stream.slice(0, ctx.stream.indexOf('.'));
    ctx.emit(`${prefix}.board/${dayBoard(t.day, game.daily)}`, 'post', { who: t.seats[seat]!.who, name: t.seats[seat]!.name, ms: ctx.now - t.began, score: result.scores?.[seat] ?? 0, best: game.daily?.best ?? 'fastest' }, { type: `${prefix}.board`, parent: ctx.parent });
  }

  /** Plays one move for a seat. The state is changed only if it is taken. */
  function playOne(t: T, seat: number, sent: unknown, ctx: Ctx, legal = game.moves(t.g!, seat)): void | Refusal {
    // What is kept is the move as the game lists it, not what came with it.
    const known = legal && listed(legal, sent);
    if (!known && JSON.stringify(sent).length > LONGEST_MOVE) return refuse('move', 'That is not a move.');
    const move: unknown = known ? copy(known) : sent;
    const before = copy(t.g!);
    const notes: Last['notes'] = [];
    const wakes = t.wakes;
    const rng = copy(t.rng);
    let said: void | Refusal;
    try {
      said = game.play(t.g!, seat, move, playCtx(t, ctx.now, notes));
    } catch {
      // A move of the wrong shape: the game's own checks did not expect it.
      said = refuse('move', 'That is not a move.');
    }
    if (said) {
      t.g = before;
      t.wakes = wakes;
      t.rng = rng;
      return said;
    }
    let text = '';
    try {
      text = game.say(before, seat, move).slice(0, 120);
    } catch {}
    if (t.clock) {
      // The time added comes with the end of the turn, which may be several moves.
      const on = game.over(t.g!) === null && game.turn(t.g!).includes(seat);
      t.left[seat] = Math.max(0, t.left[seat]! - Math.max(0, ctx.now - t.since)) + (on ? 0 : t.clock.plus);
    }
    t.since = ctx.now;
    t.n++;
    t.idle = 0;
    if (t.log.length < MOST_MOVES) t.log.push({ s: seat, m: move, t: ctx.now - t.began, x: text, ...(alike(rng, t.rng) ? {} : { r: 1 }) });
    t.last = { n: (t.last?.n ?? 0) + 1, seat, notes };
    if (t.seats[seat]!.who) {
      // Playing on says no to a draw that others offer. Your own offer stands while they think.
      if (!t.offers.draw.includes(seat)) t.offers.draw = [];
      t.offers.undo = [];
    }
    t.thinking = t.thinking.filter((n) => n !== seat);
    finishOr(t, ctx);
  }

  /** Plays these moves again from the start. The game as it was before move `keep`, and as it is after them all; null when one no longer goes. */
  function replay(t: T, log: Entry[], keep = log.length): { then: T; now: T } | null {
    const now: T = { ...t, rng: [...t.from], wakes: 0 };
    let then = now;
    now.g = game.setup(t.options as never, t.seats.length, playCtx(now, t.began, []));
    for (const [n, entry] of log.entries()) {
      if (n === keep) then = { ...now, g: copy(now.g), rng: [...now.rng] };
      if (game.play(now.g, entry.s, copy(entry.m), playCtx(now, t.began + entry.t, []))) return null;
    }
    return { then, now };
  }

  /**
   * Takes back move `back` and all after it; where each seat has its own board,
   * that move alone. The moves before are played again, on the same dice and
   * cards, so whoever does the same once more gets the same.
   */
  function rewind(t: T, back: number, ctx: Ctx): void | Refusal {
    const own = game.apart?.(t.g!) === true;
    const log = own ? t.log.filter((_, n) => n !== back) : t.log.slice(0, back);
    let was: T | undefined;
    try {
      const again = replay(t, t.log, back);
      // A Version launched since may have other rules, and the moves lead elsewhere.
      if (again && alike(again.now.g, t.g)) was = own ? replay(t, log)?.now : again.then;
    } catch {}
    if (!was) return refuse('undo', 'The rules have changed since this game began, so its moves stand.');
    if (!own) quiet(t, ctx);
    t.g = was.g;
    t.rng = was.rng;
    t.wakes = was.wakes;
    t.log = log;
    t.n = log.length;
    t.idle = 0;
    t.since = ctx.now;
    t.last = { n: (t.last?.n ?? 0) + 1, seat: -1, notes: [{ kind: 'undo' }] };
    t.offers.undo = [];
    t.offers.draw = [];
    plan(t, ctx);
  }

  /** Which move an undo by one of `seats` takes back: the last of theirs. -1 when there is none, or it stands. */
  function undoTo(t: T, seats: number[]): number {
    if (t.fixed || t.n !== t.log.length) return -1;
    // Where the day's board compares points, everyone has one try. Where it compares times, the clock runs on.
    if (t.day && game.daily?.best !== 'fastest') return -1;
    for (let n = t.log.length - 1; n >= 0; n--) {
      // Dice that fell lie there for the whole table, computer players too. Alone, that harms nobody.
      if (t.log[n]!.r && t.seats.length > 1) return -1;
      if (seats.includes(t.log[n]!.s)) return n;
    }
    return -1;
  }

  const mayUndo = (t: T, seats: number[]): boolean =>
    t.phase === 'play' && !t.paused && seats.length > 0 && undo(t) !== 'never' && (undo(t) === 'ask' || alone(t)) && undoTo(t, seats) >= 0;

  /** The seats of others that `who` is waiting for. None while a clock settles it. */
  function holdUp(t: T, who: string): number[] {
    const turn = turnOf(t);
    if ((t.clock && turn.length === 1) || turn.some((n) => t.seats[n]!.who === who)) return [];
    return turn.filter((n) => t.seats[n]!.who);
  }

  function seated(t: T, ctx: Ctx): number[] | Refusal {
    const seats = seatsHeld(t, ctx.member.id);
    return seats.length ? seats : refuse('seat', 'Only the players can do that.');
  }

  function sitDown(t: T, n: number, ctx: Ctx, name = ctx.member.name): void {
    t.seats[n] = { who: ctx.member.id, name: name.slice(0, 40), bot: 0, wins: 0 };
  }
  function botAt(t: T, n: number, level: Level): void {
    const taken = new Set(t.seats.map((seat) => seat.name));
    const name = t.seats[n]!.bot ? t.seats[n]!.name : (BOT_NAMES.find((one) => !taken.has(one)) ?? `Computer ${n + 1}`);
    t.seats[n] = { who: '', name, bot: level, wins: 0 };
  }

  const say = (t: T, seat: number, kind: string, data?: unknown): void => {
    t.last = { n: (t.last?.n ?? 0) + 1, seat, notes: [{ kind, ...(data !== undefined && { data }) }] };
  };

  /** A person leaves a game that is on. With others left a computer player takes over; if not, they lose. `how` is "gave up". */
  function goOut(t: T, seat: number, ctx: Ctx, how: string): void {
    const { name, wins } = t.seats[seat]!;
    const sides = teams(t);
    if (t.seats.length <= 2 || !t.seats.some((one, n) => n !== seat && one.who)) {
      return end(t, ctx, { winners: t.seats.map((_, n) => n).filter((n) => sides[n] !== sides[seat]), reason: `${name} ${how}` });
    }
    // The clock of someone else who is thinking runs on.
    if (turnOf(t).includes(seat)) t.since = ctx.now;
    botAt(t, seat, 2);
    t.seats[seat]!.wins = wins;
    t.offers = { draw: [], undo: [], again: [] };
    say(t, seat, 'leave', { name });
    plan(t, ctx);
  }

  /** They are gone for good: their seats are free for the next game. */
  function getUp(t: T, seats: number[]): void {
    for (const n of seats) t.seats[n]!.who = '';
    t.offers.again = [];
  }

  /** Another game, once every person here wants one. */
  function perhapsAgain(t: T, ctx: Ctx): void {
    if (t.seats.some((seat, n) => seat.who && !t.offers.again.includes(n))) return;
    for (let n = free(t); n >= 0; n = free(t)) botAt(t, n, 2);
    // Whoever went first goes last. Partners stay partners: every seat moves by one.
    if (t.seats.length > 1) t.seats.push(t.seats.shift()!);
    begin(t, ctx);
  }

  const fromTimer = (ctx: Ctx) => ctx.from === 'timer';

  return defineType<T>({
    type: 'table',
    about: 'One table of this game: its seats, its clock and the game being played. Each Member sees only what their seat may see.',
    help: {
      open: "{ name?, options?, clock?: { base, plus } | null, seats?, bots?: level | [levels], same?, seat?, listed?, day? } Member. Open a table and sit down. `bots` fills the other seats with computer players (1 easy, 2 medium, 3 hard); `same` sits you in all of them, to share one device; `listed` lets anyone join. It starts once every seat is taken.",
      sit: '{ seat? } Member. Take a free seat, or that of a computer player: before the game starts, or once it is over, for the next one.',
      list: '{} Whoever opened a listed table. Keep it in the list: it drops out ten minutes after the last of these.',
      fill: '{ seat?, level? } Whoever opened it. Put a computer player in one free seat, or in all of them.',
      clear: '{ seat } Whoever opened it. Free a seat before the game starts.',
      start: '{} Whoever opened it. Start with the seats taken so far, if that is enough.',
      move: '{ move, n? } The player to move. `move` is one of `moves` in what you read; `n` is the table\'s move count, to refuse a move meant for an earlier position.',
      resign: '{} A player. Give up. With more than two seats a computer player goes on for you.',
      leave: '{} A player. Get up for good. During a game it is as resign.',
      draw: '{} A player. Offer a draw, or agree to one that is offered.',
      undo: '{} A player. Take back your last move, or agree to someone else taking back theirs.',
      decline: '{} A player. Say no to a draw or to taking back a move, or drop your own offer.',
      again: '{} A player. Play again once the game is over; it starts when every person agrees.',
      claim: '{} A player who is waiting. Go on without those who have not moved for three minutes.',
      pause: '{} The only person at a table. Stop the clock and the computer players.',
      resume: '{} The only person at a table. Go on.',
      flag: 'The clock only.',
      think: 'The clock only.',
      wake: 'The clock only.',
      unlist: 'The clock only.',
    },
    authority: 'server',
    read: 'everyone',
    create: Role.Member,
    ids: 'any',
    init: fresh<S>,
    // A table from before the kit had one of these goes on with it empty.
    upgrade: (t) => ({ ...fresh<S>(), ...t }),
    commands: {
      open(t, args, ctx) {
        if (ctx.role < Role.Member) return refuse('role', 'Sign in to play with others.');
        if (t.phase !== 'new') return refuse('open', 'This table is open already.');
        const options = settleOptions(game.options, args.options);
        if (isRefusal(options)) return options;
        const wrong = game.check?.(options);
        if (wrong) return refuse('options', wrong);
        if (args.clock) {
          const { base, plus } = args.clock as Clock;
          if (!game.clock) return refuse('clock', 'This game has no clock.');
          if (!Number.isInteger(base) || base < 1000 || base > 10_800_000) return refuse('clock', 'A clock is one second to three hours.');
          if (!Number.isInteger(plus) || plus < 0 || plus > 600_000) return refuse('clock', 'A clock adds up to ten minutes a move.');
          t.clock = { base, plus };
        }
        const [least, most] = seatsOf(game, options as never);
        const seats = args.seats ?? (args.day ? 1 : Math.max(least, Math.min(most, 2)));
        if (!Number.isInteger(seats) || seats < least || seats > most) return refuse('seats', least === most ? `This game takes ${least}.` : `This game takes ${least} to ${most}.`);
        if (args.day) {
          if (!game.daily) return refuse('day', 'This game has no puzzle of the day.');
          if (!/^\d{4}-\d{2}-\d{2}$/.test(String(args.day))) return refuse('day', 'A day is written 2026-12-25.');
          if (!alike(options, { ...defaults(game.options), ...game.daily.options })) return refuse('day', 'The puzzle of the day is the same for everyone.');
          t.day = String(args.day);
        }
        t.options = options as Record<string, Value>;
        t.name = String(args.name ?? '').slice(0, 60);
        t.min = least;
        t.by = ctx.member.id;
        t.listed = args.listed === true;
        t.shown = t.listed;
        if (t.listed) ctx.after('list', LIST_MS, 'unlist');
        t.phase = 'seating';
        t.seats = Array.from({ length: seats }, () => ({ who: '', name: '', bot: 0, wins: 0 }));
        const mine = args.seat === 'random' ? ctx.random() % seats : Number.isInteger(args.seat) && args.seat >= 0 && args.seat < seats ? args.seat : 0;
        sitDown(t, mine, ctx);
        const rest = t.seats.flatMap((seat, n) => (empty(seat) ? [n] : []));
        if (args.same === true) {
          t.seats[mine]!.name = 'Player ' + (mine + 1);
          for (const n of rest) sitDown(t, n, ctx, `Player ${n + 1}`);
        } else if (Array.isArray(args.bots)) {
          args.bots.slice(0, rest.length).forEach((level: unknown, k: number) => botAt(t, rest[k]!, levelOf(level)));
        } else if (args.bots) {
          for (const n of rest) botAt(t, n, levelOf(args.bots));
        }
        if (free(t) < 0) begin(t, ctx);
      },
      sit(t, args, ctx) {
        if (ctx.role < Role.Member) return refuse('role', 'Sign in to play with others.');
        if (t.phase === 'new') return refuse('phase', 'There is no table here yet.');
        if (t.phase === 'play') return refuse('phase', 'The game has started.');
        if (t.phase === 'over' && (!t.g || t.day)) return refuse('phase', 'This table is closed.');
        if (seatsHeld(t, ctx.member.id).length) return refuse('seated', 'You have a seat already.');
        let n = Number.isInteger(args.seat) ? args.seat : free(t);
        if (n < 0) n = t.seats.findIndex((seat) => seat.bot);
        if (!t.seats[n]) return refuse('full', 'Every seat is taken.');
        if (t.seats[n]!.who) return refuse('taken', 'Someone sits there.');
        sitDown(t, n, ctx);
        if (t.phase === 'over') {
          // Sitting down here is asking for a game.
          t.offers.again.push(n);
          return perhapsAgain(t, ctx);
        }
        if (free(t) < 0) begin(t, ctx);
      },
      list(t, _args, ctx) {
        if (t.phase !== 'seating' || !t.listed || ctx.member.id !== t.by) return refuse('host', 'Only whoever opened the table can list it.');
        t.shown = true;
        ctx.after('list', LIST_MS, 'unlist');
      },
      fill(t, args, ctx) {
        if (t.phase !== 'seating') return refuse('phase', 'The game has started.');
        if (ctx.member.id !== t.by) return refuse('host', 'Only whoever opened the table can add computer players.');
        const which = Number.isInteger(args.seat) ? [args.seat as number] : t.seats.flatMap((seat, n) => (empty(seat) ? [n] : []));
        for (const n of which) {
          if (!t.seats[n] || t.seats[n]!.who) return refuse('taken', 'That seat is not free.');
          botAt(t, n, levelOf(args.level));
        }
        if (free(t) < 0) begin(t, ctx);
      },
      clear(t, args, ctx) {
        if (t.phase !== 'seating') return refuse('phase', 'The game has started.');
        if (ctx.member.id !== t.by) return refuse('host', 'Only whoever opened the table can free a seat.');
        const seat = t.seats[args.seat as number];
        if (!seat || seat.who === t.by) return refuse('seat', 'That seat cannot be freed.');
        t.seats[args.seat as number] = { who: '', name: '', bot: 0, wins: 0 };
      },
      start(t, _args, ctx) {
        if (t.phase !== 'seating') return refuse('phase', 'The game has started.');
        if (ctx.member.id !== t.by) return refuse('host', 'Only whoever opened the table can start it.');
        const taken = t.seats.filter((seat) => !empty(seat));
        const [least] = seatsOf(game, t.options as never);
        if (taken.length < least) return refuse('few', `This game takes at least ${least}.`);
        t.seats = taken;
        begin(t, ctx);
      },
      move(t, args, ctx) {
        const seats = seated(t, ctx);
        if (isRefusal(seats)) return seats;
        if (t.phase !== 'play') return refuse('phase', t.phase === 'over' ? 'The game is over.' : 'The game has not started.');
        if (t.paused) return refuse('paused', 'The game is paused.');
        const turn = turnOf(t);
        const seat = turn.find((n) => seats.includes(n));
        // Where all choose at once, the others may have been faster: a move still counts if it has been this seat's turn since what it answers.
        if (args.n !== undefined && args.n !== t.n && turn.length === 1 && !(seat !== undefined && args.n < t.n && args.n >= (t.owes?.[seat] ?? t.n))) return refuse('stale', 'The game has moved on.');
        if (seat === undefined) return refuse('turn', 'It is not your turn.');
        if (t.clock && t.left[seat]! - (ctx.now - t.since) <= 0) return outOfTime(t, seat, ctx);
        if (args.move === undefined || args.move === null) return refuse('move', 'Say which move.');
        const late = args.n !== undefined && args.n < t.n;
        const no = playOne(t, seat, args.move, ctx);
        // Two press "Next hand" at once: the second meets a new hand, and is not told off for it.
        return no && late ? refuse('stale', 'The game has moved on.') : no;
      },
      resign(t, _args, ctx) {
        const seats = seated(t, ctx);
        if (isRefusal(seats)) return seats;
        if (t.phase !== 'play') return refuse('phase', 'There is no game to give up.');
        const turn = turnOf(t);
        goOut(t, seats.find((n) => turn.includes(n)) ?? seats[0]!, ctx, 'gave up');
      },
      leave(t, _args, ctx) {
        const seats = seated(t, ctx);
        if (isRefusal(seats)) return seats;
        if (t.phase === 'seating') {
          for (const n of seats) t.seats[n] = { who: '', name: '', bot: 0, wins: 0 };
          const next = people(t)[0];
          if (ctx.member.id === t.by && next) t.by = next;
          if (!next) {
            t.phase = 'over';
            t.shown = false;
            ctx.cancel('list');
          }
          return;
        }
        if (t.phase === 'play') {
          goOut(t, seats[0]!, ctx, 'left');
          if (t.phase === 'play') return;
        } else say(t, seats[0]!, 'leave', { name: t.seats[seats[0]!]!.name });
        getUp(t, seats);
      },
      draw(t, _args, ctx) {
        const seats = seated(t, ctx);
        if (isRefusal(seats)) return seats;
        if (!game.draws) return refuse('draw', 'This game has no agreed draws.');
        if (t.phase !== 'play') return refuse('phase', 'There is no game to draw.');
        for (const n of seats) if (!t.offers.draw.includes(n)) t.offers.draw.push(n);
        const wait = t.seats.some((seat, n) => seat.who && !t.offers.draw.includes(n));
        if (wait) return;
        // A game that does not say when has them agree once it is long.
        const against = t.seats.find((seat, n) => seat.bot && !(game.agrees?.(t.g!, n) ?? t.n >= 60));
        if (against) return refuse('declined', `${against.name} plays on.`);
        end(t, ctx, { winners: [], reason: 'Draw agreed' });
      },
      undo(t, _args, ctx) {
        const seats = seated(t, ctx);
        if (isRefusal(seats)) return seats;
        if (undo(t) === 'never') return refuse('undo', 'Moves stand in this game.');
        if (t.phase !== 'play') return refuse('phase', 'The game is over.');
        const asked = t.offers.undo[0];
        const asker = asked !== undefined && !seats.includes(asked) ? asked : null;
        const back = undoTo(t, asker === null ? seats : seatsHeld(t, t.seats[asker]!.who));
        if (!alone(t) && undo(t) === 'solo') return refuse('undo', 'Moves stand when you play with others.');
        if (back < 0) return refuse('undo', 'There is no move to take back.');
        if (alone(t)) return rewind(t, back, ctx);
        for (const n of seats) if (!t.offers.undo.includes(n)) t.offers.undo.push(n);
        if (t.seats.every((seat, n) => !seat.who || t.offers.undo.includes(n))) return rewind(t, back, ctx);
      },
      decline(t, _args, ctx) {
        const seats = seated(t, ctx);
        if (isRefusal(seats)) return seats;
        if (t.phase !== 'play' || !(t.offers.draw.length + t.offers.undo.length)) return refuse('offer', 'There is nothing to answer.');
        const own = [...t.offers.draw, ...t.offers.undo].every((n) => seats.includes(n));
        t.offers.draw = [];
        t.offers.undo = [];
        if (!own) say(t, seats[0]!, 'decline');
      },
      again(t, _args, ctx) {
        const seats = seated(t, ctx);
        if (isRefusal(seats)) return seats;
        if (t.phase !== 'over' || !t.g) return refuse('phase', 'The game is still on.');
        if (t.day) return refuse('day', 'The puzzle of the day is played once.');
        for (const n of seats) if (!t.offers.again.includes(n)) t.offers.again.push(n);
        perhapsAgain(t, ctx);
      },
      claim(t, _args, ctx) {
        const seats = seated(t, ctx);
        if (isRefusal(seats)) return seats;
        const gone = holdUp(t, ctx.member.id);
        if (!gone.length) return refuse('nobody', 'Nobody is holding up the game.');
        if (ctx.now - t.since < IDLE_MS) return refuse('early', 'Give them three minutes first.');
        for (const n of gone) if (t.phase === 'play') goOut(t, n, ctx, 'was away too long');
        if (t.phase !== 'play') getUp(t, gone);
      },
      pause(t, _args, ctx) {
        const seats = seated(t, ctx);
        if (isRefusal(seats)) return seats;
        if (!alone(t)) return refuse('others', 'Others are playing.');
        if (t.phase !== 'play' || t.paused) return refuse('phase', 'There is nothing to pause.');
        const wakes = t.wakes;
        quiet(t, ctx);
        t.wakes = wakes;
        t.paused = ctx.now;
      },
      resume(t, _args, ctx) {
        const seats = seated(t, ctx);
        if (isRefusal(seats)) return seats;
        if (!t.paused) return refuse('phase', 'It is not paused.');
        const away = ctx.now - t.paused;
        t.since += away;
        t.began += away;
        if (t.wakes) t.wakes += away;
        t.paused = 0;
        plan(t, ctx);
      },
      flag(t, args, ctx) {
        if (!fromTimer(ctx)) return refuse('timer', 'Only the clock does that.');
        const turn = turnOf(t);
        if (!t.clock || turn.length !== 1 || args.n !== t.n) return;
        if (t.left[turn[0]!]! - (ctx.now - t.since) > 0) return plan(t, ctx);
        return outOfTime(t, turn[0]!, ctx);
      },
      think(t, args, ctx) {
        if (!fromTimer(ctx)) return refuse('timer', 'Only the clock does that.');
        const seat = Number(args.seat);
        t.thinking = t.thinking.filter((n) => n !== seat);
        if (!turnOf(t).includes(seat) || !t.seats[seat]?.bot) return plan(t, ctx);
        const legal = game.moves(t.g!, seat);
        const view = game.view ? game.view(t.g!, seat) : copy(t.g!);
        // The same at the same point of the game: taking a move back does not get you another answer.
        const rng = rngOver(seeded(t.mind[0] + t.n, t.mind[1] + seat, t.mind[2] + t.idle, t.mind[3]));
        let move: unknown = null;
        try {
          move = legal?.length === 1 ? legal[0] : game.bot(view, { seat, level: levelOf(t.seats[seat]!.bot), options: t.options as never, moves: legal, rng });
        } catch {
          // A computer player that trips plays any legal move, so that nobody waits for it.
          move = null;
        }
        const one = turnOf(t).length === 1;
        if (move !== null && move !== undefined && !playOne(t, seat, copy(move), ctx, legal)) return;
        if (one && legal) {
          for (const other of rng.shuffle([...legal])) if (!playOne(t, seat, copy(other), ctx, legal)) return;
        }
        t.idle++;
        plan(t, ctx);
      },
      wake(t, _args, ctx) {
        if (!fromTimer(ctx)) return refuse('timer', 'Only the clock does that.');
        if (!t.wakes || t.phase !== 'play' || t.paused) return;
        if (t.wakes > ctx.now) return plan(t, ctx);
        t.wakes = 0;
        const notes: Last['notes'] = [];
        game.wake?.(t.g!, playCtx(t, ctx.now, notes));
        t.last = { n: (t.last?.n ?? 0) + 1, seat: -1, notes };
        t.fixed = true;
        finishOr(t, ctx);
      },
      unlist(t, _args, ctx) {
        if (!fromTimer(ctx)) return refuse('timer', 'Only the clock does that.');
        t.shown = false;
      },
    },
    // Lists are public: nothing of the game itself is in here.
    summary: (t) => ({
      phase: t.phase,
      name: t.name,
      seats: t.seats.length,
      taken: t.seats.filter((seat) => !empty(seat)).length,
      listed: t.shown && t.phase === 'seating',
      by: t.listed ? (t.seats.find((seat) => seat.who === t.by)?.name ?? '') : '',
      clock: t.clock,
    }),
    view: (t, viewer) => viewOf(t, viewer.id),
  });

  function outOfTime(t: T, seat: number, ctx: Ctx): void {
    const said = game.timeUp?.(t.g!, seat);
    if (said) end(t, ctx, said);
    else {
      // With more at the table a computer player goes on for them, on a new clock.
      t.left[seat] = t.clock!.base;
      goOut(t, seat, ctx, 'ran out of time');
    }
    if (t.phase === 'over') t.left[seat] = 0;
  }

  function viewOf(t: T, who: string): TableView {
    const mine = seatsHeld(t, who);
    const turn = turnOf(t);
    const active = turn.find((n) => mine.includes(n));
    const last = t.last?.seat ?? -1;
    // On one device, look from the seat to move; once it is over, from whoever moved last.
    const seat = active ?? (mine.length > 1 && mine.includes(last) ? last : (mine[0] ?? null));
    const yourTurn = active !== undefined;
    const others = !alone(t);
    return {
      phase: t.phase,
      name: t.name,
      options: t.options,
      clock: t.clock,
      seats: t.seats.map((one) => ({ ...one, you: one.who !== '' && one.who === who })),
      min: t.min,
      mayStart: t.phase === 'seating' && t.by === who && t.seats.filter((one) => !empty(one)).length >= t.min,
      yours: t.by !== '' && t.by === who,
      listed: t.listed,
      shown: t.shown,
      day: t.day,
      seat,
      // A paused game still shows whose turn it is.
      turn: t.paused && t.phase === 'play' ? game.turn(t.g!) : turn,
      moves: yourTurn ? game.moves(t.g!, active) : null,
      yourTurn,
      game: t.g === null ? null : game.view ? game.view(t.g, seat, t.phase === 'over') : t.g,
      apart: t.g !== null && game.apart?.(t.g) === true,
      n: t.n,
      log: t.log.filter((entry) => entry.x).slice(-MOST_SAID).map((entry) => ({ seat: entry.s, text: entry.x })),
      last: t.last && { ...t.last, notes: t.last.notes.filter((note) => !note.only || note.only.some((n) => (mine.length > 1 ? n === seat : mine.includes(n)))).map(({ kind, data }) => ({ kind, ...(data !== undefined && { data }) })) },
      left: t.left,
      since: t.since,
      began: t.began,
      paused: t.paused,
      wakes: t.wakes,
      result: t.result,
      offers: t.offers,
      round: t.round,
      may: {
        undo: mayUndo(t, mine),
        draw: game.draws === true && t.phase === 'play' && mine.length > 0 && new Set(mine).size < t.seats.length,
        resign: t.phase === 'play' && mine.length > 0,
        claim: mine.length > 0 && holdUp(t, who).length > 0,
        pause: t.phase === 'play' && mine.length > 0 && !others,
        again: t.phase === 'over' && mine.length > 0 && !t.day && t.g !== null,
        sit: !mine.length && t.seats.some((one) => !one.who) && (t.phase === 'seating' || (t.phase === 'over' && !t.day && t.g !== null)),
      },
    };
  }
}
