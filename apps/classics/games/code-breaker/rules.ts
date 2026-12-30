// Find the hidden code of pegs. After each guess you hear only how many pegs
// are in the right hole, and how many belong in another. Alone, in a race for
// one code, or two players who each set a code for the other.
import { choice, defineGame, flag, refuse, type Refusal, type Result, type Rng, type Values } from '../../kit/rules/index.ts';

const options = {
  holes: choice('Holes', [[4, 'Four'], [5, 'Five']], 4, 'How long the code is.'),
  kinds: choice('Pegs', [[6, '6 shapes'], [8, '8 shapes'], [10, '10 digits']], 6, 'What the code is made of.'),
  repeats: flag('Repeats', true, 'The same peg may be in the code more than once.'),
  gaps: flag('Empty holes', false, 'A hole of the code may be empty. That counts as one more kind of peg.'),
  guesses: choice('Guesses', [[8, '8'], [10, '10'], [12, '12']], 10),
  play: choice('With others', [['race', 'Race'], ['duel', 'Duel']], 'race', 'Race: all look for the same code. Duel: two players each set a code for the other.'),
};
type O = Values<typeof options>;

/** Pegs from the left, 0 to `kinds` - 1. An empty hole is `kinds`. */
export type Code = number[];
/** Sets your code in a duel; after that, guesses the hidden one. */
export interface Move {
  code: Code;
}
interface State {
  o: O;
  /** By seat: the code that seat looks for. null until the other player of a duel has set it. */
  codes: (Code | null)[];
  /** By seat: its guesses, the first first. */
  tries: Code[][];
}
export interface Guess {
  /** null for those who may see only its marks. */
  code: Code | null;
  /** Pegs of the right kind in the right hole. */
  right: number;
  /** Pegs of the right kind in the wrong hole. */
  near: number;
}
export interface View {
  /** The seat this is for; null for someone watching. */
  seat: number | null;
  boards: { guesses: Guess[]; found: boolean; playing: boolean; code: Code | null }[];
  /** The seats that still have to set a code. */
  setting: number[];
  /** Guesses that still count: no more than the best so far needed. */
  most: number;
}

// ---------- marks ----------

// A code as one whole number, four bits to a hole: the computer player compares many.
const pack = (code: Code): number => code.reduce((sum, peg, at) => sum | (peg << (at * 4)), 0);
const unpack = (packed: number, holes: number): Code => Array.from({ length: holes }, (_, at) => (packed >> (at * 4)) & 15);
const spare = new Int8Array(16);

/** Eight times the pegs in the right hole, and those in the wrong one. Each peg of the code answers for one peg of the guess. */
function compare(a: number, b: number, holes: number): number {
  let right = 0;
  let near = 0;
  for (let at = 0; at < holes * 4; at += 4) {
    const x = (a >> at) & 15;
    const y = (b >> at) & 15;
    if (x === y) right++;
    else {
      if (spare[x]! < 0) near++;
      spare[x]!++;
      if (spare[y]! > 0) near++;
      spare[y]!--;
    }
  }
  for (let at = 0; at < holes * 4; at += 4) spare[(a >> at) & 15] = spare[(b >> at) & 15] = 0;
  return right * 8 + near;
}
export function marksOf(guess: Code, code: Code): { right: number; near: number } {
  const marks = compare(pack(guess), pack(code), code.length);
  return { right: marks >> 3, near: marks & 7 };
}

// ---------- codes ----------

const wrong = (o: O, code: unknown): Refusal | null => {
  if (!Array.isArray(code) || code.length !== o.holes) return refuse('holes', `Fill all ${o.holes} holes.`);
  if (code.some((peg) => !Number.isInteger(peg) || peg < 0 || peg >= o.kinds + Number(o.gaps))) return refuse('peg', 'That peg is not in this game.');
  if (!o.repeats && new Set(code).size < code.length) return refuse('repeat', 'Every peg in the code is different.');
  return null;
};
function anyCode(o: O, rng: Rng): Code {
  const pegs = Array.from({ length: o.kinds + Number(o.gaps) }, (_, peg) => peg);
  return o.repeats ? Array.from({ length: o.holes }, () => rng.pick(pegs)) : rng.shuffle(pegs).slice(0, o.holes);
}
const kept = new Map<string, number[]>();
/** Every code there can be, packed. */
function allCodes(o: O): number[] {
  const base = o.kinds + Number(o.gaps);
  const name = `${o.holes}/${base}/${o.repeats}`;
  let all = kept.get(name);
  if (!all) {
    all = [0];
    for (let at = 0; at < o.holes; at++) {
      all = all.flatMap((sofar) => {
        const more: number[] = [];
        for (let peg = 0; peg < base; peg++) {
          let used = false;
          if (!o.repeats) for (let k = 0; k < at; k++) used ||= ((sofar >> (k * 4)) & 15) === peg;
          if (!used) more.push(sofar | (peg << (at * 4)));
        }
        return more;
      });
    }
    kept.set(name, all);
  }
  return all;
}

interface Told {
  code: number;
  marks: number;
}
/** The codes that would have given each of these guesses the marks it got. */
const fitting = (codes: number[], told: Told[], holes: number): number[] => codes.filter((code) => told.every((one) => compare(one.code, code, holes) === one.marks));

// ---------- the computer player ----------

function guess(guesses: Guess[], most: number, o: O, level: 1 | 2 | 3, rng: Rng): Code {
  if (!guesses.length) {
    if (level < 3 || !o.repeats) return anyCode(o, rng);
    // Two and two tells most of all first guesses.
    const pegs = rng.shuffle(Array.from({ length: o.kinds }, (_, peg) => peg));
    return Array.from({ length: o.holes }, (_, at) => pegs[at >> 1]!);
  }
  const { holes } = o;
  const told = guesses.map(({ code, right, near }): Told => ({ code: pack(code!), marks: right * 8 + near }));
  const tried = new Set(told.map(({ code }) => code));
  // A weak player remembers only the last guesses, and one in the middle often overlooks one.
  const missed = level === 2 && rng.chance(3, 5) ? rng.below(told.length) : -1;
  const minded = level === 1 ? told.slice(2 - holes) : told.filter((_, n) => n !== missed);
  const all = allCodes(o);
  const left = fitting(all, minded, holes).filter((code) => !tried.has(code));
  if (level < 3 || left.length < 3) return unpack(rng.pick(left), holes);

  // The guess that leaves the fewest codes, whatever the answer. One that cannot be right may tell more.
  const some = (list: number[], size: number) => (list.length <= size ? list : Array.from({ length: size }, () => rng.pick(list)));
  const sample = some(left, 500);
  const could = some(left, 250);
  // The last guess has to be one that can be right.
  const pool = guesses.length + 1 < most ? [...could, ...some(all, 250)] : could;
  const count = new Int32Array(64);
  let best = pool[0]!;
  let least = Infinity;
  pool.forEach((code, n) => {
    if (tried.has(code)) return;
    count.fill(0);
    for (const one of sample) count[compare(code, one, holes)]!++;
    let cost = 0;
    for (const size of count) cost += size * size;
    // Of two as good, rather the one that may be the code itself.
    cost = cost * 2 + (n < could.length ? 0 : 1);
    if (cost < least) [best, least] = [code, cost];
  });
  return unpack(best, holes);
}

// ---------- the game ----------

const setting = (state: State): number[] => state.codes.flatMap((code, seat) => (code ? [] : [1 - seat])).sort();
const same = (a: Code, b: Code): boolean => a.every((peg, at) => peg === b[at]);
const found = ({ codes, tries }: State, seat: number): boolean => tries[seat]!.length > 0 && same(tries[seat]!.at(-1)!, codes[seat]!);
/** Nobody goes on once someone has found theirs with fewer. */
const mostOf = (state: State): number => Math.min(state.o.guesses, ...state.tries.filter((_, seat) => found(state, seat)).map((tries) => tries.length));
/** The seats that can still win, or share the win. */
function playing(state: State): number[] {
  const most = mostOf(state);
  return state.tries.flatMap((tries, seat) => (!found(state, seat) && tries.length < most ? [seat] : []));
}
/** For a race: guesses that get the same marks from another code, no two of them the same. null when there are none. */
function alikeFor(code: number, marks: number[], all: number[], holes: number, rng: Rng): Code[] | null {
  const dealt: number[] = [];
  for (const mark of marks) {
    const could = all.filter((one) => compare(one, code, holes) === mark && !dealt.includes(one));
    if (!could.length) return null;
    dealt.push(rng.pick(could));
  }
  return dealt.map((one) => unpack(one, holes));
}
const guesses = (n: number): string => `${n} ${n === 1 ? 'guess' : 'guesses'}`;

export const game = defineGame<typeof options, State, Move, View>({
  options,
  check: (o) => (o.gaps && o.kinds === 10 ? 'Empty holes go with shapes, not with digits.' : null),
  seats: (o) => (o.play === 'duel' ? [2, 2] : [1, 4]),
  setup(o, seats, { rng }) {
    const code = o.play === 'duel' ? null : anyCode(o, rng);
    return { o, codes: Array.from({ length: seats }, () => code && [...code]), tries: Array.from({ length: seats }, () => []) };
  },
  turn(state) {
    const first = setting(state);
    return first.length ? first : playing(state);
  },
  moves: () => null,
  play(state, seat, move, ctx) {
    const why = wrong(state.o, move.code);
    if (why) return why;
    if (setting(state).length) {
      state.codes[1 - seat] = [...move.code];
      ctx.note('set');
      return;
    }
    const mine = state.tries[seat]!;
    if (mine.some((one) => same(one, move.code))) return refuse('again', 'You have tried that one.');
    mine.push([...move.code]);
    ctx.note('place');
  },
  over(state): Result | null {
    if (setting(state).length || playing(state).length) return null;
    const seats = state.tries.map((_, seat) => seat);
    // Not found counts as one guess more than there are. When nobody did, there is nothing to count.
    const scores = seats.map((seat) => (found(state, seat) ? state.tries[seat]!.length : state.o.guesses + 1));
    const best = Math.min(...scores);
    if (best > state.o.guesses) return { winners: [], reason: seats.length === 1 ? 'Out of guesses' : 'Nobody found the code' };
    const winners = seats.filter((seat) => scores[seat] === best);
    if (seats.length === 1) return { winners, reason: `Found with ${guesses(best)}`, scores };
    const how = `${winners.length > 1 ? 'Level, each' : 'Found'} with ${guesses(best)}`;
    // The result shows the bare numbers: say what the odd one is.
    const missed = seats.some((seat) => !found(state, seat)) ? `. Not found counts as ${state.o.guesses + 1}` : '';
    return { winners: winners.length === seats.length ? [] : winners, reason: how + missed, scores };
  },
  view(state, seat, ended) {
    // Whoever gives up wants to know what it was.
    const over = ended || this.over(state) !== null;
    const first = setting(state);
    const on = first.length ? [] : playing(state);
    return {
      seat,
      setting: first,
      most: mostOf(state),
      boards: state.tries.map((tries, n) => {
        const code = state.codes[n]!;
        // Whoever set a code knows it, and may watch the search for it.
        const set = state.o.play === 'duel' && seat === 1 - n;
        return {
          guesses: tries.map((one) => ({ code: over || set || seat === n ? one : null, ...marksOf(one, code) })),
          found: code !== null && found(state, n),
          playing: on.includes(n),
          code: over || set ? code : null,
        };
      }),
    };
  },
  bot: ({ boards, setting: first, most }, { seat, level, options: o, rng }) => ({ code: first.length ? anyCode(o, rng) : guess(boards[seat]!.guesses, most, o, level, rng) }),
  // Once someone has found theirs, nobody should wait long for a computer player.
  pace: (state, _seat, level) => (setting(state).length ? 2500 : state.tries.some((_, seat) => found(state, seat)) ? 1800 : [11_000, 9_000, 8_000][level - 1]!),
  // Everyone reads the list of moves, so it has only the marks.
  say(state, seat, { code }) {
    if (setting(state).length) return 'Code set';
    const { right, near } = marksOf(code, state.codes[seat]!);
    return right + near ? `${'●'.repeat(right)}${'○'.repeat(near)}` : 'None';
  },
  // Taking a guess back would keep what it told.
  undo: 'never',
  hidden: true,
  redeal(state, seat, rng) {
    const { o, codes, tries } = state;
    // Once it is over all is shown, and before the other player has set a code there is none.
    if (this.over(state) || !codes[seat]) return state;
    const all = allCodes(o);
    const toldOf = (n: number) => tries[n]!.map((one): Told => ({ code: pack(one), marks: compare(pack(one), pack(codes[n]!), o.holes) }));
    const could = rng.shuffle(fitting(all, toldOf(seat), o.holes));
    if (o.play === 'duel') {
      codes[seat] = unpack(could[0]!, o.holes);
      return state;
    }
    const marks = tries.map((_, n) => toldOf(n).map((one) => one.marks));
    // Not every code can give the others the marks they got: 0000 never gives a ring. The real one can.
    for (const code of could) {
      const dealt = marks.map((list, n) => (n === seat ? tries[n]! : alikeFor(code, list, all, o.holes, rng)));
      if (dealt.every((list) => list !== null)) return { o, codes: codes.map(() => unpack(code, o.holes)), tries: dealt };
    }
    return state;
  },
  daily: { best: 'lowest' },
});
