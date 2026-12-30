// How a fence is reasoned out. Every edge of the grid is open, a line or a
// cross. What one look at a number, a post or a gap tells is rank 1; a number
// weighed with its corners is rank 2; numbers that work together from corner to
// corner are rank 3; looking a few easy steps ahead is rank 4. Nothing here guesses, so what gives way has one answer.
import { div } from '../../kit/rules/index.ts';
import { thin } from '../../kit/engines/grids/rules.ts';

export const LINE = 1;
export const CROSS = 2;
/** Of an edge: 0 is open. */
export type Mark = 0 | 1 | 2;

/**
 * Edges count row by row, first all that lie across, then all that stand.
 * Posts count row by row, one more each way than the cells.
 */
export interface Plot {
  cols: number;
  rows: number;
  cells: number;
  posts: number;
  edges: number;
  /** Of a cell: top, right, bottom, left. */
  sides: number[][];
  /** Of a cell: the posts at its corners, clockwise from the top left. */
  corners: number[][];
  /** Of a post: its edges up, right, down, left; -1 where there is none. */
  ways: number[][];
  /** Of a post: the cells round it, by which corner of theirs it is; -1 where there is none. */
  round: number[][];
  /** Of an edge: the posts at its ends. */
  ends: [number, number][];
  /** Of an edge: the cells beside it, one at the rim. */
  beside: number[][];
}

const plots = new Map<string, Plot>();
export function plotOf(cols: number, rows: number): Plot {
  const name = `${cols}x${rows}`;
  const known = plots.get(name);
  if (known) return known;
  const across = (rows + 1) * cols;
  const flat = (col: number, row: number) => (col < 0 || col >= cols ? -1 : row * cols + col);
  const tall = (col: number, row: number) => (row < 0 || row >= rows ? -1 : across + row * (cols + 1) + col);
  const post = (col: number, row: number) => row * (cols + 1) + col;
  const cells = Array.from({ length: cols * rows }, (_, at) => [at % cols, div(at, cols)] as const);
  const posts = Array.from({ length: (cols + 1) * (rows + 1) }, (_, at) => [at % (cols + 1), div(at, cols + 1)] as const);
  const sides = cells.map(([x, y]) => [flat(x, y), tall(x + 1, y), flat(x, y + 1), tall(x, y)]);
  const ways = posts.map(([x, y]) => [tall(x, y - 1), flat(x, y), tall(x, y), flat(x - 1, y)]);
  const edges = across + rows * (cols + 1);
  const plot: Plot = {
    cols, rows, cells: cells.length, posts: posts.length, edges, sides, ways,
    corners: cells.map(([x, y]) => [post(x, y), post(x + 1, y), post(x + 1, y + 1), post(x, y + 1)]),
    round: posts.map(([x, y]) => [[x, y], [x - 1, y], [x - 1, y - 1], [x, y - 1]].map(([col, row]) => (col! < 0 || row! < 0 || col! >= cols || row! >= rows ? -1 : row! * cols + col!))),
    ends: Array.from({ length: edges }, (_, edge) => ways.flatMap((all, at) => (all.includes(edge) ? [at] : [])) as [number, number]),
    beside: Array.from({ length: edges }, (_, edge) => sides.flatMap((all, at) => (all.includes(edge) ? [at] : []))),
  };
  plots.set(name, plot);
  return plot;
}

/** What gave an edge away. */
export type Rule = 'full' | 'need' | 'two' | 'on' | 'dead' | 'loop' | 'threes' | 'corner' | 'chain' | 'ahead';
export type Rank = 1 | 2 | 3 | 4;
export const RANK: Record<Rule, Rank> = { full: 1, need: 1, two: 1, on: 1, dead: 1, loop: 1, threes: 2, corner: 2, chain: 3, ahead: 4 };

/** At a post that is this corner of a cell: the two edges in `ways` that are not the cell's own. */
const OTHERS = [[0, 3], [0, 1], [1, 2], [2, 3]] as const;
const bitsOf = (n: number): number => (n & 1) + ((n >> 1) & 1) + ((n >> 2) & 1) + (n >> 3);

/** A grid being reasoned out. */
export class Field {
  plot: Plot;
  clues: readonly number[];
  marks: Uint8Array;
  /** Lines and open edges round each post, and round each cell. */
  postLines: Uint8Array;
  postOpen: Uint8Array;
  cellLines: Uint8Array;
  cellOpen: Uint8Array;
  /** At an end of a run of lines: the post at its other end, and how long it is. */
  far: Uint8Array;
  long: Uint8Array;
  lines = 0;
  /** Numbers that do not have all their lines yet. */
  wanting = 0;
  closed = false;
  broken = false;
  /** Where it broke. */
  at: { cell?: number; post?: number } = {};
  private due: number[] = [];

  constructor(plot: Plot, clues: readonly number[], from?: Field) {
    this.plot = plot;
    this.clues = clues;
    this.marks = from ? from.marks.slice() : new Uint8Array(plot.edges);
    this.postLines = from ? from.postLines.slice() : new Uint8Array(plot.posts);
    this.postOpen = from ? from.postOpen.slice() : Uint8Array.from(plot.ways, (all) => all.filter((edge) => edge >= 0).length);
    this.cellLines = from ? from.cellLines.slice() : new Uint8Array(plot.cells);
    this.cellOpen = from ? from.cellOpen.slice() : new Uint8Array(plot.cells).fill(4);
    this.far = from ? from.far.slice() : Uint8Array.from({ length: plot.posts }, (_, post) => post);
    this.long = from ? from.long.slice() : new Uint8Array(plot.posts);
    this.lines = from?.lines ?? 0;
    this.wanting = from?.wanting ?? clues.reduce((sum, clue) => sum + (clue > 0 ? 1 : 0), 0);
    this.closed = from?.closed ?? false;
  }

  private fail(at: Field['at']): void {
    if (!this.broken) this.at = at;
    this.broken = true;
  }
  /** Marks an open edge. */
  put(edge: number, mark: Mark): void {
    const { plot, clues, postLines, postOpen, cellLines, cellOpen, far, long } = this;
    this.marks[edge] = mark;
    const [a, b] = plot.ends[edge]!;
    const line = mark === LINE ? 1 : 0;
    for (const post of plot.ends[edge]!) {
      postOpen[post]!--;
      postLines[post]! += line;
      this.due.push(post);
    }
    for (const cell of plot.beside[edge]!) {
      cellOpen[cell]!--;
      cellLines[cell]! += line;
      if (line && clues[cell]! > 0 && cellLines[cell] === clues[cell]) this.wanting--;
      this.due.push(plot.posts + cell);
    }
    if (!line) return;
    this.lines++;
    if (postLines[a]! > 2) return this.fail({ post: a });
    if (postLines[b]! > 2) return this.fail({ post: b });
    if (far[a] === b) {
      // Round and shut: right only if nothing is left out.
      this.closed = true;
      if (long[a]! + 1 !== this.lines || this.wanting) this.fail({ post: a });
      return;
    }
    const [first, last, length] = [far[a]!, far[b]!, long[a]! + long[b]! + 1];
    far[first] = last;
    far[last] = first;
    long[first] = length;
    long[last] = length;
  }
  /** Whether a line here would shut a loop that leaves something out. */
  shuts(edge: number): boolean {
    const [a, b] = this.plot.ends[edge]!;
    if (this.far[a] !== b || !this.postLines[a]) return false;
    if (this.long[a] !== this.lines) return true;
    let left = this.wanting;
    for (const cell of this.plot.beside[edge]!) {
      const clue = this.clues[cell]!;
      if (clue < 0) continue;
      if (this.cellLines[cell]! + 1 > clue) return true;
      if (this.cellLines[cell]! + 1 === clue) left--;
    }
    return left > 0;
  }

  /** What one look at a post tells: the mark for every open edge there, and why. */
  atPost(post: number): readonly [Mark, Rule] | null {
    const lines = this.postLines[post]!;
    const open = this.postOpen[post]!;
    if (lines === 1 && !open) this.fail({ post });
    if (!open) return null;
    return lines === 2 ? [CROSS, 'two'] : open > 1 ? null : lines ? [LINE, 'on'] : [CROSS, 'dead'];
  }
  /** The same for a number. */
  atCell(cell: number): readonly [Mark, Rule] | null {
    const clue = this.clues[cell]!;
    if (clue < 0) return null;
    const lines = this.cellLines[cell]!;
    const open = this.cellOpen[cell]!;
    if (lines > clue || lines + open < clue) this.fail({ cell });
    if (!open) return null;
    return lines === clue ? [CROSS, 'full'] : lines + open === clue ? [LINE, 'need'] : null;
  }
  private all(edges: readonly number[], mark: Mark): void {
    for (const edge of edges) if (edge >= 0 && !this.marks[edge] && !this.broken) this.put(edge, mark);
  }
  /** Everything of rank 1, from what has changed on. */
  easy(): void {
    const { plot } = this;
    while (this.due.length && !this.broken) {
      const at = this.due.pop()!;
      const cell = at - plot.posts;
      const told = cell < 0 ? this.atPost(at) : this.atCell(cell);
      if (this.broken) return;
      if (told) this.all(cell < 0 ? plot.ways[at]! : plot.sides[cell]!, told[0]);
      if (cell >= 0 || this.closed) continue;
      // A line just laid may have brought both ends of its run side by side.
      if (this.postLines[at] === 1) for (const edge of plot.ways[at]!) if (edge >= 0 && !this.marks[edge] && this.shuts(edge)) this.put(edge, CROSS);
      if (this.postLines[at] === 2) this.gaps(at);
    }
  }
  /** The ends of the run that goes through this post. */
  private gaps(from: number): void {
    for (const way of this.plot.ways[from]!) {
      if (way < 0 || this.marks[way] !== LINE) continue;
      let post = from;
      let edge = way;
      for (;;) {
        const [a, b] = this.plot.ends[edge]!;
        post = post === a ? b : a;
        if (this.postLines[post] !== 2 || post === from) break;
        edge = this.plot.ways[post]!.find((one) => one >= 0 && one !== edge && this.marks[one] === LINE)!;
      }
      if (post !== from && this.postLines[post] === 1) for (const one of this.plot.ways[post]!) if (one >= 0 && !this.marks[one] && this.shuts(one)) this.put(one, CROSS);
      return;
    }
  }
  /** Everything once: where to begin with numbers alone. */
  wake(): void {
    for (let at = 0; at < this.plot.posts + this.plot.cells; at++) this.due.push(at);
  }

  /** How many lines the pair of a cell at a post may have, as bits 1, 2 and 4, by the other two edges there. */
  private outer(post: number, k: number, may: number): number {
    const ways = this.plot.ways[post]!;
    let lines = 0;
    let open = 0;
    for (let n = 0; n < 2; n++) {
      const way = ways[OTHERS[k]![n]!]!;
      if (way < 0) continue;
      if (this.marks[way] === LINE) lines++;
      else if (!this.marks[way]) open++;
    }
    let bits = 0;
    for (let sum = lines; sum <= lines + open; sum++) bits |= sum === 0 ? 5 : sum === 1 ? 2 : 1;
    return bits & may;
  }
  /**
   * A cell weighed whole: every way to lay its lines that its number and its
   * corners allow. `corner` holds what is known of each corner and learns from
   * it. Gives back the edges that are lines in every way, and in none.
   */
  private weigh(cell: number, corner: Uint8Array): [always: number, never: number] {
    const sides = this.plot.sides[cell]!;
    const clue = this.clues[cell]!;
    let on = 0;
    let off = 0;
    for (let k = 0; k < 4; k++) {
      const mark = this.marks[sides[k]!]!;
      if (mark === LINE) on |= 1 << k;
      else if (mark === CROSS) off |= 1 << k;
    }
    let always = 15;
    let ever = 0;
    let a = 0, b = 0, c = 0, d = 0;
    const [ka, kb, kc, kd] = [corner[cell * 4]!, corner[cell * 4 + 1]!, corner[cell * 4 + 2]!, corner[cell * 4 + 3]!];
    // Four lines would be a loop by itself.
    for (let way = 0; way < 15; way++) {
      if ((way & on) !== on || way & off || (clue >= 0 && bitsOf(way) !== clue)) continue;
      const [top, right, bottom, left] = [way & 1, (way >> 1) & 1, (way >> 2) & 1, way >> 3];
      const [ba, bb, bc, bd] = [1 << (top + left), 1 << (top + right), 1 << (bottom + right), 1 << (bottom + left)];
      if (!(ba & ka && bb & kb && bc & kc && bd & kd)) continue;
      always &= way;
      ever |= way;
      a |= ba;
      b |= bb;
      c |= bc;
      d |= bd;
    }
    if (!a) this.fail({ cell });
    corner[cell * 4] = a;
    corner[cell * 4 + 1] = b;
    corner[cell * 4 + 2] = c;
    corner[cell * 4 + 3] = d;
    return [always & ~on, ~ever & 15 & ~off];
  }
  /** What the other two edges at a corner must be, by what the cell's own two can. */
  private outward(cell: number, k: number, may: number, found: (edge: number, mark: Mark) => void): void {
    const ways = OTHERS[k]!.map((way) => this.plot.ways[this.plot.corners[cell]![k]!]![way]!);
    const open = ways.filter((way) => way >= 0 && !this.marks[way]);
    if (!open.length) return;
    const lines = ways.filter((way) => this.marks[way] === LINE).length;
    let least = 3;
    let most = -1;
    for (let sum = 0; sum <= open.length; sum++) {
      const all = lines + sum;
      if ((all === 0 && may & 5) || (all === 1 && may & 2) || (all === 2 && may & 1)) {
        least = Math.min(least, sum);
        most = Math.max(most, sum);
      }
    }
    if (most < 0) return this.fail({ post: this.plot.corners[cell]![k]! });
    if (most === 0) for (const edge of open) found(edge, CROSS);
    else if (least === open.length) for (const edge of open) found(edge, LINE);
  }

  /** Rank 2 at one number. */
  corner(cell: number, found: (edge: number, mark: Mark) => void): void {
    if (this.clues[cell]! < 0) return;
    const know = new Uint8Array(this.plot.cells * 4);
    for (let k = 0; k < 4; k++) know[cell * 4 + k] = this.outer(this.plot.corners[cell]![k]!, k, 7);
    this.tell(cell, know, found);
  }
  /** What a cell weighed tells of its own edges, and of those that go on from its corners. */
  private tell(cell: number, know: Uint8Array, found: (edge: number, mark: Mark) => void): void {
    const [always, never] = this.weigh(cell, know);
    if (this.broken) return;
    this.plot.sides[cell]!.forEach((edge, k) => (always >> k) & 1 ? found(edge, LINE) : (never >> k) & 1 && found(edge, CROSS));
    for (let k = 0; k < 4; k++) this.outward(cell, k, know[cell * 4 + k]!, found);
  }
  /** Two 3s side by side: the line between them, and one on the far side of each. Any other way they would shut a loop by themselves. */
  threes(edge: number, found: (edge: number, mark: Mark) => void): void {
    const { clues, plot } = this;
    const [a, b] = plot.beside[edge]!;
    if (b === undefined || clues[a!] !== 3 || clues[b] !== 3) return;
    const standing = plot.sides[a!]![1] === edge;
    for (const line of [edge, plot.sides[a!]![standing ? 3 : 0]!, plot.sides[b]![standing ? 1 : 2]!]) if (!this.marks[line]) found(line, LINE);
    // And that line goes no further: it turns at both ends.
    for (const post of plot.ends[edge]!) for (const way of plot.ways[post]!) if (way >= 0 && way !== edge && !this.marks[way] && !plot.beside[way]!.some((cell) => cell === a || cell === b)) found(way, CROSS);
  }
  /** Rank 3: what cells and posts tell each other about corners, passed on until nothing is new. */
  chain(found: (edge: number, mark: Mark) => void): void {
    const { plot } = this;
    const know = new Uint8Array(plot.cells * 4).fill(7);
    for (let more = true; more; ) {
      more = false;
      for (let post = 0; post < plot.posts; post++) {
        for (let k = 0; k < 4; k++) {
          const cell = plot.round[post]![k]!;
          if (cell < 0) continue;
          // The cell across the post has the other two edges.
          const across = plot.round[post]![(k + 2) % 4]!;
          const theirs = across < 0 ? 7 : know[across * 4 + ((k + 2) % 4)]!;
          const may = (theirs & 5 ? (theirs & 1 ? 5 : 0) | (theirs & 4 ? 1 : 0) : 0) | (theirs & 2);
          const now = this.outer(post, k, know[cell * 4 + k]! & may);
          if (now === know[cell * 4 + k]) continue;
          if (!now) return this.fail({ post });
          know[cell * 4 + k] = now;
          more = true;
        }
      }
      for (let cell = 0; cell < plot.cells; cell++) {
        const k = cell * 4;
        const [a, b, c, d] = [know[k], know[k + 1], know[k + 2], know[k + 3]];
        this.weigh(cell, know);
        if (this.broken) return;
        if (a !== know[k] || b !== know[k + 1] || c !== know[k + 2] || d !== know[k + 3]) more = true;
      }
    }
    for (let cell = 0; cell < plot.cells && !this.broken; cell++) this.tell(cell, know, found);
  }
  /** Rank 4: whether this mark comes to nothing after easy steps alone, and where. */
  fails(edge: number, mark: Mark): Field['at'] | null {
    const what = new Field(this.plot, this.clues, this);
    what.put(edge, mark);
    what.easy();
    return what.broken ? what.at : null;
  }
  get solved(): boolean {
    return this.closed && !this.broken;
  }
}

export interface Solved {
  marks: number[];
  solved: boolean;
  /** How often each rank was needed: `need[2]`. */
  need: number[];
}
/** Reasons a puzzle out, with nothing above `rank`. */
export function solve(plot: Plot, clues: readonly number[], rank: Rank): Solved {
  const field = new Field(plot, clues);
  const need = [0, 0, 0, 0, 0];
  const found = (edge: number, mark: Mark) => {
    if (!field.marks[edge] && !field.broken) field.put(edge, mark);
  };
  field.wake();
  field.easy();
  for (;;) {
    if (field.closed || field.broken) break;
    const { marks } = field;
    const open = () => marks.reduce((sum, mark) => sum + (mark ? 0 : 1), 0);
    const before = open();
    if (rank >= 2) {
      if (!need[2]) for (let edge = 0; edge < plot.edges; edge++) field.threes(edge, found);
      for (let cell = 0; cell < plot.cells && !field.broken; cell++) {
        field.corner(cell, found);
        field.easy();
      }
      if (field.closed || field.broken || open() < before) {
        need[2]!++;
        continue;
      }
    }
    if (rank >= 3) {
      field.chain(found);
      field.easy();
      if (field.closed || field.broken || open() < before) {
        need[3]!++;
        continue;
      }
    }
    if (rank >= 4) {
      for (const edge of nearLines(field)) {
        const mark = field.fails(edge, LINE) ? CROSS : field.fails(edge, CROSS) ? LINE : 0;
        if (!mark) continue;
        field.put(edge, mark);
        field.easy();
        break;
      }
      if (field.closed || field.broken || open() < before) {
        need[4]!++;
        continue;
      }
    }
    break;
  }
  return { marks: [...field.marks], solved: field.solved, need };
}
/** The marks of the last answer: whoever plays asks for the same one again and again. */
let last = { name: '', marks: [] as number[] };
export function answerOf(plot: Plot, clues: readonly number[]): readonly number[] {
  const name = `${plot.cols} ${clues}`;
  if (last.name !== name) last = { name, marks: solve(plot, clues, 4).marks };
  return last.marks;
}
/** Open edges, those that go on from a line first: there most is known. */
function nearLines(field: Field): number[] {
  const open = [...field.marks.keys()].filter((edge) => !field.marks[edge]);
  const near = open.filter((edge) => field.plot.ends[edge]!.some((post) => field.postLines[post] === 1));
  return [...near, ...open.filter((edge) => !near.includes(edge))];
}

export interface Found {
  edge: number;
  mark: Mark;
  rule: Rule;
  /** The numbers and the posts that tell. */
  cells: number[];
  posts: number[];
}
/** The next thing to see on a board without mistakes, the easiest first and a line before a cross. Crosses that say nothing new are taken as put. */
export function show(plot: Plot, clues: readonly number[], marks: readonly number[]): Found | null {
  const field = new Field(plot, clues);
  marks.forEach((mark, edge) => mark && field.put(edge, mark as Mark));
  if (field.closed || field.broken) return null;
  const plain = crosses(plot, clues, marks);
  for (const edge of plain) field.put(edge, CROSS);
  const found: Found[] = [];
  const by = (rule: Rule, cells: number[], posts: number[] = []) => (edge: number, mark: Mark) => void found.push({ edge, mark, rule, cells, posts });
  const best = () => found.find(({ mark }) => mark === LINE) ?? found[0] ?? null;

  for (let post = 0; post < plot.posts; post++) {
    const told = field.atPost(post);
    if (told?.[0] === LINE) plot.ways[post]!.forEach((edge) => edge >= 0 && !field.marks[edge] && by(told[1], [], [post])(edge, LINE));
  }
  for (let cell = 0; cell < plot.cells; cell++) {
    const told = field.atCell(cell);
    if (told?.[0] === LINE) plot.sides[cell]!.forEach((edge) => !field.marks[edge] && by(told[1], [cell])(edge, LINE));
  }
  for (let edge = 0; edge < plot.edges; edge++) if (!field.marks[edge] && field.shuts(edge)) by('loop', [], [...plot.ends[edge]!])(edge, CROSS);
  if (found.length) return best();

  for (let edge = 0; edge < plot.edges; edge++) field.threes(edge, by('threes', plot.beside[edge]!));
  for (let cell = 0; cell < plot.cells; cell++) field.corner(cell, by('corner', [cell]));
  if (found.length) return best();

  field.chain(by('chain', []));
  const chained = best();
  if (chained) {
    // Those numbers alone that it takes.
    const holds = (left: number[]) => {
      let still = false;
      const fewer = new Field(plot, clues.map((clue, cell) => (left.includes(cell) ? clue : -1)), field);
      fewer.chain((edge, mark) => (still ||= edge === chained.edge && mark === chained.mark));
      return still;
    };
    const cells = thin([...clues.keys()].filter((cell) => clues[cell]! >= 0), holds);
    // Now and then the lines alone are enough.
    return { ...chained, cells, posts: cells.length ? [] : [...plot.ends[chained.edge]!] };
  }
  for (const edge of nearLines(field)) {
    for (const mark of [CROSS, LINE] as const) {
      const at = field.fails(edge, mark);
      if (at) return { edge, mark: mark === LINE ? CROSS : LINE, rule: 'ahead', cells: at.cell === undefined ? [] : [at.cell], posts: at.post === undefined ? [] : [at.post] };
    }
  }
  return null;
}

/** Open edges where plainly nothing can go: round a number that has its lines, at a post with two, and in a dead end. */
export function crosses(plot: Plot, clues: readonly number[], marks: readonly number[]): number[] {
  const now = [...marks];
  const found: number[] = [];
  const put = (edges: readonly number[]) => {
    for (const edge of edges) {
      if (edge < 0 || now[edge]) continue;
      now[edge] = CROSS;
      found.push(edge);
    }
  };
  const count = (edges: readonly number[], mark: number) => edges.reduce((sum, edge) => sum + (edge >= 0 && now[edge] === mark ? 1 : 0), 0);
  clues.forEach((clue, cell) => clue >= 0 && count(plot.sides[cell]!, LINE) === clue && put(plot.sides[cell]!));
  for (let before = -1; before < found.length; ) {
    before = found.length;
    for (const ways of plot.ways) {
      const lines = count(ways, LINE);
      if (lines === 2 || (lines === 0 && count(ways, 0) === 1)) put(ways);
    }
  }
  return found;
}

/** What breaks a rule for all to see: numbers with too many lines, posts where more than two meet, and loops shut too early. */
export function breaks(plot: Plot, clues: readonly number[], marks: readonly number[]): { cells: number[]; posts: number[]; loops: number[] } {
  const lines = (edges: readonly number[]) => edges.filter((edge) => edge >= 0 && marks[edge] === LINE);
  const cells = clues.flatMap((clue, cell) => (clue >= 0 && lines(plot.sides[cell]!).length > clue ? [cell] : []));
  const posts = plot.ways.flatMap((ways, post) => (lines(ways).length > 2 ? [post] : []));
  const loops: number[] = [];
  const seen = new Set<number>();
  let runs = 0;
  let last: number[] = [];
  marks.forEach((mark, first) => {
    if (mark !== LINE || seen.has(first)) return;
    runs++;
    const run = [first];
    seen.add(first);
    for (const edge of run) for (const post of plot.ends[edge]!) for (const next of lines(plot.ways[post]!)) if (!seen.has(next)) (seen.add(next), run.push(next));
    if (run.every((edge) => plot.ends[edge]!.every((post) => lines(plot.ways[post]!).length === 2))) {
      loops.push(...run);
      last = run;
    }
  });
  // One loop alone, with every number content, is the answer.
  const right = runs === 1 && last.length > 0 && clues.every((clue, cell) => clue < 0 || lines(plot.sides[cell]!).length === clue);
  return { cells, posts, loops: right ? [] : loops };
}
