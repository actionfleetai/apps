// How the computer plays. Near the end the sheet falls into chains: rows of
// boxes that all go to whoever is given the first. So the game is about who
// has to open the first long one, and a good player leaves the last two boxes
// of a chain (four of a ring) for the next player, who then has to open
// another. This file counts that out.
import { bestByTrial, rngOver, seededBy, type Rng } from '../../kit/rules/index.ts';
import type { State } from './rules.ts';
import { sheetOf, type Sheet } from './sheet.ts';

/** With this few lines left, every way to go on is looked at. */
const FEW_LINES = 12;
/** How many boxes each seat still gets, counted from whoever is to move. */
type Share = number[];

/** Two random numbers for each line: together, those of the lines drawn name a position. */
const names = (() => {
  const rng = rngOver(seededBy('dots and boxes'));
  return Array.from({ length: sheetOf(7).lines }, () => [rng.below(67108864), rng.below(67108864)] as const);
})();

/** A sheet to try things on: lines are drawn and taken away again. */
class Draft {
  sheet: Sheet;
  drawn: boolean[];
  /** How many sides of each box are missing. */
  open: number[];
  left = 0;
  private high = 0;
  private low = 0;

  constructor(size: number, drawn: boolean[]) {
    this.sheet = sheetOf(size);
    this.drawn = Array(drawn.length).fill(false);
    this.open = this.sheet.round.map(() => 4);
    this.left = drawn.length;
    drawn.forEach((is, line) => is && this.draw(line));
  }
  copy(): Draft {
    return new Draft(this.sheet.size, this.drawn);
  }
  /** A number for the lines drawn so far: the same lines, the same number. */
  get key(): number {
    return this.high * 67108864 + this.low;
  }
  private turn(line: number): void {
    this.high ^= names[line]![0];
    this.low ^= names[line]![1];
    this.drawn[line] = !this.drawn[line];
  }
  /** Draws a line, and says how many boxes that closes. */
  draw(line: number): number {
    this.turn(line);
    this.left--;
    let closed = 0;
    for (const box of this.sheet.beside[line]!) if (--this.open[box]! === 0) closed++;
    return closed;
  }
  rub(line: number): void {
    this.turn(line);
    this.left++;
    for (const box of this.sheet.beside[line]!) this.open[box]!++;
  }
  free(): number[] {
    const lines: number[] = [];
    for (let line = 0; line < this.drawn.length; line++) if (!this.drawn[line]) lines.push(line);
    return lines;
  }
  closes(line: number): number {
    let closed = 0;
    for (const box of this.sheet.beside[line]!) if (this.open[box] === 1) closed++;
    return closed;
  }
  /** Drawing it gives nobody a box. */
  safe(line: number): boolean {
    for (const box of this.sheet.beside[line]!) if (this.open[box]! < 3) return false;
    return true;
  }
  missing(box: number, not = -1): number {
    for (const line of this.sheet.round[box]!) if (!this.drawn[line] && line !== not) return line;
    return -1;
  }
  across(line: number, box: number): number {
    for (const other of this.sheet.beside[line]!) if (other !== box) return other;
    return -1;
  }
  /** Closes every box there is to close, and those that this opens. Gives the lines, and how many boxes. */
  take(from: readonly number[] = this.open.map((_, box) => box)): { lines: number[]; boxes: number } {
    const lines: number[] = [];
    let boxes = 0;
    for (const start of from) {
      const next = [start];
      while (next.length) {
        const box = next.pop()!;
        if (this.open[box] !== 1) continue;
        const line = this.missing(box);
        const other = this.across(line, box);
        boxes += this.draw(line);
        lines.push(line);
        if (other >= 0) next.push(other);
      }
    }
    return { lines, boxes };
  }
  undo(lines: number[]): void {
    for (let n = lines.length - 1; n >= 0; n--) this.rub(lines[n]!);
  }
}

/** A row of boxes with two sides missing each. `line` opens it in the way that leaves the others least. */
interface Chain {
  line: number;
  boxes: number;
  ring: boolean;
}
function chains(draft: Draft): Chain[] {
  const seen = new Set<number>();
  const found: Chain[] = [];
  draft.open.forEach((sides, box) => {
    if (sides !== 2 || seen.has(box)) return;
    // To one end first, then all the way back from it.
    const walk = (from: number, line: number, see: boolean): { box: number; line: number; many: number; ring: boolean } => {
      let at = from;
      let many = 1;
      for (;;) {
        if (see) seen.add(at);
        const next = draft.across(line, at);
        if (next < 0 || draft.open[next] !== 2) return { box: at, line, many, ring: false };
        if (next === from) return { box: at, line, many, ring: true };
        at = next;
        line = draft.missing(at, line);
        many++;
      }
    };
    const end = walk(box, draft.missing(box), false);
    const back = draft.missing(end.box, end.line);
    const whole = walk(end.box, back, true);
    // Two boxes opened between them can only both be taken: nothing is left to hand back.
    found.push({ line: whole.many === 2 && !whole.ring ? back : end.line, boxes: whole.many, ring: end.ring });
  });
  return found;
}

/** What the next player makes of `boxes` just opened, when `rest` is what follows for whoever moves then. */
function answer(boxes: number, ring: boolean, rest: Share | null, seats: number): Share {
  const none = Array<number>(seats).fill(0);
  const all = [...(rest ?? none)];
  all[0]! += boxes;
  const back = ring ? 4 : 2;
  if (!rest || boxes < (ring ? 4 : 3) || boxes - back + rest[seats - 1]! <= all[0]!) return all;
  // Seen from the one who hands some back: the seat after gets those, and has to move.
  const less = none.map((_, n) => rest[(n + seats - 1) % seats]!);
  less[0]! += boxes - back;
  less[1]! += back;
  return less;
}
/** The same shares, counted from the seat before. */
const before = (share: Share): Share => share.map((_, n) => share[(n + share.length - 1) % share.length]!);

/** No line is safe any more: opens the shortest chain each time, and counts who gets what. */
function count(draft: Draft, seats: number): Share {
  const opened: { boxes: number; ring: boolean; lines: number[] }[] = [];
  while (draft.left) {
    const chain = chains(draft).reduce<Chain | null>((least, one) => (!least || one.boxes < least.boxes ? one : least), null);
    if (!chain) break;
    draft.draw(chain.line);
    const { lines, boxes } = draft.take(draft.sheet.beside[chain.line]!);
    opened.push({ boxes, ring: chain.ring, lines: [chain.line, ...lines] });
  }
  let share: Share | null = null;
  for (const { boxes, ring, lines } of opened.reverse()) {
    draft.undo(lines);
    share = before(answer(boxes, ring, share, seats));
  }
  return share ?? Array(seats).fill(0);
}

class Spent extends Error {}

/** What is best for each when nobody can close a box now. Looks at `budget` positions, or throws Spent. */
function search(draft: Draft, seats: number, budget: { left: number }, known: Map<number, Share>): Share {
  if (!draft.left) return Array(seats).fill(0);
  const key = draft.key;
  const had = known.get(key);
  if (had) return had;
  if (budget.left-- <= 0) throw new Spent();
  let best: Share | null = null;
  for (const line of choices(draft)) {
    const share = after(draft, line, seats, () => search(draft, seats, budget, known));
    if (!best || share[0]! > best[0]!) best = share;
  }
  known.set(key, best!);
  return best!;
}
/** Lines worth a thought: every safe one, and one to open a chain of each length. */
function choices(draft: Draft): number[] {
  const lengths = new Map<string, number>();
  for (const { line, boxes, ring } of chains(draft)) lengths.set(`${ring}${boxes}`, line);
  return [...draft.free().filter((line) => draft.safe(line)), ...lengths.values()];
}
/** Draws a line that closes nothing, lets the next player answer, and gives what `then` says of the rest. */
function after(draft: Draft, line: number, seats: number, then: () => Share): Share {
  const gives = !draft.safe(line);
  const ring = gives && (chains(draft).some((one) => one.ring && one.line === line));
  draft.draw(line);
  const { lines, boxes } = draft.take(draft.sheet.beside[line]!);
  try {
    const rest = then();
    return before(gives ? answer(boxes, ring, draft.left ? rest : null, seats) : rest);
  } finally {
    draft.undo([line, ...lines]);
  }
}
/** Draws safe lines at random until there are none, then counts. */
function guess(draft: Draft, seats: number, rng: Rng): Share {
  const drawn: number[] = [];
  for (const line of rng.shuffle(draft.free())) {
    if (!draft.safe(line)) continue;
    draft.draw(line);
    drawn.push(line);
  }
  const share = count(draft, seats);
  draft.undo(drawn);
  return drawn.length % seats === 0 ? share : drawn.reduce((one) => before(one), share);
}

/** The best line when nothing can be closed, and what it comes to for each. */
function quiet(draft: Draft, seats: number, rng: Rng): { line: number; share: Share } {
  const lines = rng.shuffle(choices(draft));
  const known = new Map<number, Share>();
  const budget = { left: lines.length > 18 ? 0 : 3000 };
  try {
    return lines.map((line) => ({ line, share: after(draft, line, seats, () => search(draft, seats, budget, known)) })).reduce((best, one) => (one.share[0]! > best.share[0]! ? one : best));
  } catch (error) {
    if (!(error instanceof Spent)) throw error;
  }
  // Too many ways to look at: tries each a few times, and then the better half again.
  let left = lines.map((line) => ({ line, tried: 0, sum: Array<number>(seats).fill(0) }));
  const worth = (one: (typeof left)[number]) => Math.trunc((one.sum[0]! * 1000) / one.tried);
  const rounds = Math.max(1, 32 - Math.clz32(left.length));
  for (let round = 0; round < rounds; round++) {
    const times = Math.max(2, Math.trunc(TRIALS / rounds / left.length));
    for (const one of left) {
      for (let n = 0; n < times; n++) after(draft, one.line, seats, () => guess(draft, seats, rng)).forEach((boxes, seat) => (one.sum[seat]! += boxes));
      one.tried += times;
    }
    left = left.sort((a, b) => worth(b) - worth(a)).slice(0, Math.max(1, (left.length + 1) >> 1));
  }
  const { line, sum, tried } = left[0]!;
  return { line, share: sum.map((boxes) => Math.round(boxes / tried)) };
}
const TRIALS = 700;

/** Boxes that can be taken now, from one that can be closed to where the row ends. */
interface Row {
  lines: number[];
  boxes: number;
  /** Both ends can be closed. */
  closed: boolean;
}
function rows(draft: Draft): Row[] {
  const seen = new Set<number>();
  return draft.open.flatMap((sides, box): Row[] => {
    if (sides !== 1 || seen.has(box)) return [];
    seen.add(box);
    const lines = [draft.missing(box)];
    for (let at = box, boxes = 1; ; boxes++) {
      const next = draft.across(lines.at(-1)!, at);
      if (next < 0 || draft.open[next]! > 2) return [{ lines, boxes, closed: false }];
      seen.add(next);
      if (draft.open[next] === 1) return [{ lines, boxes: boxes + 1, closed: true }];
      lines.push(draft.missing(next, lines.at(-1)));
      at = next;
    }
  });
}

/** There are boxes to take: all of them, or all but a few that make the next player open a chain. */
function greedy(draft: Draft, seats: number, rng: Rng): number {
  const ready = rows(draft);
  const { lines, boxes } = draft.take();
  const rest = draft.left ? quiet(draft, seats, rng).share : null;
  draft.undo(lines);
  const plain = ready[0]!.lines[0]!;
  if (!rest) return plain;
  const keep = ready.find((row) => !row.closed && row.boxes > 1) ?? ready.find((row) => row.closed && row.boxes > 3);
  if (!keep) return plain;
  const back = keep.closed ? 4 : 2;
  if (boxes - back + rest[seats - 1]! <= boxes + rest[0]!) return plain;
  // First the boxes that are not needed for it.
  const other = ready.find((row) => row !== keep);
  if (other) return other.lines[0]!;
  return keep.boxes > back ? keep.lines[0]! : keep.lines[1]!;
}

/** Every way to the end, for a sheet nearly full: whatever the rules are. */
function finish(draft: Draft, { again, few }: State['o'], seats: number, rng: Rng): number {
  const known = new Map<number, Share>();
  const sign = few ? -1 : 1;
  const ends = (line: number): Share => {
    const boxes = draft.draw(line);
    let share = look();
    draft.rub(line);
    if (!boxes || !again) share = before(share);
    return boxes ? share.map((have, n) => (n ? have : have + boxes)) : share;
  };
  const look = (): Share => {
    if (!draft.left) return Array(seats).fill(0);
    const key = draft.key;
    let best = known.get(key);
    if (best) return best;
    for (const line of draft.free()) {
      const share = ends(line);
      if (!best || share[0]! * sign > best[0]! * sign) best = share;
    }
    known.set(key, best!);
    return best!;
  };
  return rng.shuffle(draft.free()).map((line) => ({ line, worth: ends(line)[0]! * sign })).reduce((best, one) => (one.worth > best.worth ? one : best)).line;
}

/** What to look at by rule of thumb: boxes to take, or lines that give none, unless boxes are what nobody wants. */
function sensible(draft: Draft, few: boolean): number[] {
  const lines = draft.free();
  if (few) {
    const none = lines.filter((line) => !draft.closes(line));
    return none.length ? none : lines;
  }
  const most = Math.max(...lines.map((line) => draft.closes(line)));
  if (most) return lines.filter((line) => draft.closes(line) === most);
  const safe = lines.filter((line) => draft.safe(line));
  return safe.length ? safe : lines;
}

/** For the rules where chains count for little: plays on many times, and takes what comes out best. */
function trial(state: State, draft: Draft, rng: Rng): number {
  const seats = state.score.length;
  const { few, again } = state.o;
  interface At { draft: Draft; turn: number; score: number[] }
  const copy = (at: At): At => ({ draft: at.draft.copy(), turn: at.turn, score: [...at.score] });
  return bestByTrial<At, number>({
    turn: (at) => (at.draft.left ? at.turn : -1),
    moves: (at) => sensible(at.draft, few),
    play(at, line) {
      const boxes = at.draft.draw(line);
      at.score[at.turn]! += boxes;
      if (!boxes || !again) at.turn = (at.turn + 1) % seats;
    },
    clone: copy,
    value({ score }) {
      const best = few ? Math.min(...score) : Math.max(...score);
      const winners = score.filter((boxes) => boxes === best).length;
      return score.map((boxes) => (boxes === best ? Math.trunc(80 / winners) : 0) + Math.trunc((20 * (few ? state.boxes.length - boxes : boxes)) / state.boxes.length));
    },
  }, () => copy({ draft, turn: state.turn, score: state.score }), { steps: 25000, length: 200 }, rng, String)!;
}

export function think(state: State, level: 1 | 2 | 3, rng: Rng): number {
  const { again, few, size } = state.o;
  const seats = state.score.length;
  const draft = new Draft(size, state.lines.map(Boolean));
  if (level === 1 && (few || rng.chance(2, 5))) return rng.pick(draft.free());
  // Without chains there is little to go by but looking ahead.
  if (level === 2 && (few || !again) && draft.left <= 10) return finish(draft, state.o, seats, rng);
  if (level < 3) {
    const lines = sensible(draft, few);
    if (few || draft.closes(lines[0]!) || draft.safe(lines[0]!)) return rng.pick(lines);
    // Something has to be given away: the least there is.
    return chains(draft).reduce((least, one) => (one.boxes < least.boxes ? one : least)).line;
  }
  if (draft.left <= FEW_LINES) return finish(draft, state.o, seats, rng);
  if (!again || few) return trial(state, draft, rng);
  return draft.open.includes(1) ? greedy(draft, seats, rng) : quiet(draft, seats, rng).line;
}
