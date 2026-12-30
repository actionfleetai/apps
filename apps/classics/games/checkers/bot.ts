// The computer player: a search for the best step, one move deeper each time
// until its positions are spent. Jumps are always followed to their end, so
// that it never stops halfway through an exchange, and a position met by
// another way is not looked at twice, which is what makes it see far once
// few pieces are left.
import type { Rng } from '../../kit/rules/index.ts';
import { DARK, isKing, KING, LIGHT, sideOf, type Position, type Step } from './position.ts';

const LEVELS = [
  { nodes: 500, depth: 1, noise: 90, wild: 5 },
  { nodes: 3000, depth: 4, noise: 24, wild: 0 },
  { nodes: 34_000, depth: 50, noise: 3, wild: 0 },
];

const SURE_WIN = 30_000;
/** Beyond this, a worth says that the game is decided, and in how many steps. */
const SURE = SURE_WIN - 1000;
const DEEPEST = 70;
/** Positions seen before: the end of their name, what was found there, and the step that did it. */
const SLOTS = 1 << 15;
const EXACT = 1, LEAST = 2, MOST = 3;
/** Thrown once the positions are spent. The board is left as it was then, and not used again. */
class Spent extends Error {}

const pack = ({ from, to, over }: Step): number => from | (to << 7) | (over << 14);

export interface Aim {
  /** Whoever loses everything wins. */
  lose: boolean;
  /** Quiet steps by either side after which it is a draw. */
  quiet: number;
}

/** How good a position is for the side to move, in hundredths of a man. */
export function worth(at: Position, { lose }: Aim): number {
  const { cells, turn, ways } = at;
  const { count, col, row, size } = at.squares;
  const men = [0, 0], kings: [number[], number[]] = [[], []];
  let sum = 0;
  const king = ways.flying ? 300 : 145;
  for (let n = 1; n <= count; n++) {
    const piece = cells[n]!;
    if (!piece) continue;
    const side = sideOf(piece);
    let one: number;
    if (isKing(piece)) {
      kings[side]!.push(n);
      const edge = Math.min(col[n]!, size - 1 - col[n]!, row[n]!, size - 1 - row[n]!);
      one = king + 4 * Math.min(edge, 2);
    } else {
      men[side]!++;
      const gone = side === DARK ? row[n]! : size - 1 - row[n]!;
      // The back row keeps the other side from getting kings; the middle keeps a man's choices open.
      one = 100 + gone * 2 + (gone === 0 ? 9 : 0) + (size - 1 - gone <= 2 ? 14 - 4 * (size - 1 - gone) : 0) + (col[n]! > 1 && col[n]! < size - 2 ? 4 : 0);
    }
    sum += side === turn ? one : -one;
  }
  const have = (side: number) => men[side]! + kings[side]!.length;
  if (lose) {
    // Whoever has less is nearer to winning. A king can be led further astray, and can also run away from having to take.
    const load = (side: number) => men[side]! * 100 + kings[side]!.length * (ways.flying ? 90 : 70);
    return load(turn ^ 1) - load(turn);
  }
  const total = have(0) + have(1);
  const ahead = sum > 0 ? turn : turn ^ 1;
  let lead = Math.abs(sum);
  if (lead > 60) {
    // Being ahead counts for more the fewer there are: whoever is ahead should trade.
    lead += ((lead * 6) / (total + 2)) | 0;
    const weak = kings[ahead ^ 1]!;
    if (!men[0] && !men[1] && weak.length) {
      // Three flying kings cannot catch one that holds a long diagonal.
      if (ways.flying && weak.length === 1 && have(ahead) <= 3) lead >>= 2;
      // Else bring the kings up to it, and drive it to the edge.
      for (const from of weak) {
        for (const to of kings[ahead]!) lead -= 5 * Math.max(Math.abs(col[from]! - col[to]!), Math.abs(row[from]! - row[to]!));
        lead -= 4 * Math.min(col[from]!, size - 1 - col[from]!, row[from]!, size - 1 - row[from]!);
      }
    }
  }
  return ahead === turn ? lead : -lead;
}

class Search {
  private readonly at: Position;
  private readonly aim: Aim;
  private left: number;
  /** The names of every position on the way here, the game's own first. */
  private readonly path: number[];
  private readonly known = new Int32Array(SLOTS * 4);
  /** How often a step from a square to a square was the one that settled it. */
  private readonly often = new Int32Array(1 << 14);

  constructor(at: Position, past: Position[], aim: Aim, nodes: number) {
    this.at = at;
    this.aim = aim;
    this.left = nodes;
    this.path = past.flatMap(({ low, high }) => [low, high]);
  }

  /** The same position came before. Once is enough: what led there would lead there again. */
  private repeated(): boolean {
    const { path } = this;
    const { low, high, quiet } = this.at;
    for (let n = path.length - 2, k = 0; n >= 0 && k <= quiet; n -= 2, k++) if (path[n] === low && path[n + 1] === high) return true;
    return false;
  }

  /** What a step leads to, for the side that takes it. */
  private after(step: Step, depth: number, alpha: number, beta: number, ply: number): number {
    const { at, path } = this;
    const { turn } = at;
    path.push(at.low, at.high);
    at.make(step);
    const found = at.turn === turn ? this.look(depth + 1, alpha, beta, ply + 1) : -this.look(depth, -beta, -alpha, ply + 1);
    at.back();
    path.length -= 2;
    return found;
  }

  private look(depth: number, alpha: number, beta: number, ply: number): number {
    const { at, known, aim } = this;
    if (--this.left < 0) throw new Spent();
    if (at.quiet >= aim.quiet || (at.quiet && this.repeated())) return 0;
    const slot = (at.low & (SLOTS - 1)) * 4;
    let first = 0;
    if (known[slot] === at.high && known[slot + 3]) {
      first = known[slot + 1]!;
      const bound = known[slot + 3]! & 3;
      if (known[slot + 3]! >> 2 >= depth + 8) {
        let was = known[slot + 2]!;
        was -= was > SURE ? ply : was < -SURE ? -ply : 0;
        if (bound === EXACT || (bound === LEAST && was >= beta) || (bound === MOST && was <= alpha)) return was;
      }
    }
    let steps = at.steps();
    if (!steps.length) return aim.lose ? SURE_WIN - ply : ply - SURE_WIN;
    let best = -SURE_WIN;
    const floor = alpha;
    if (depth <= 0) {
      const jumps = steps[0]!.over > 0;
      if (ply >= DEEPEST) return worth(at, aim);
      // Whoever has to jump cannot stand still, so only a quiet position is judged, and one where no jump is about to come.
      if (!jumps && (depth <= -3 || !at.threatens(at.turn ^ 1))) return worth(at, aim);
      if (jumps && at.ways.take === 'free' && !at.chain) {
        best = worth(at, aim);
        if (best >= beta) return best;
        if (best > alpha) alpha = best;
        steps = steps.filter((one) => one.over);
      }
    }
    const rank = steps.map((one) => {
      const packed = pack(one);
      return packed === first ? 1 << 30 : one.over ? (1 << 28) + at.cells[one.over]! : this.often[packed & 16383]!;
    });
    // One answer only is no choice, and costs no depth.
    const less = depth > 0 && steps.length === 1 && ply < DEEPEST ? 0 : 1;
    let found = 0;
    for (let n = 0; n < steps.length; n++) {
      let top = n;
      for (let k = n + 1; k < steps.length; k++) if (rank[k]! > rank[top]!) top = k;
      const step = steps[top]!;
      [steps[top], rank[top]] = [steps[n]!, rank[n]!];
      let here: number;
      if (n === 0) here = this.after(step, depth - less, alpha, beta, ply);
      else {
        // The later a quiet step comes, the less deep it is worth looking, unless it surprises.
        const late = !step.over && depth >= 3 && n > 3 ? 1 : 0;
        here = this.after(step, depth - less - late, alpha, alpha + 1, ply);
        if (here > alpha && (late || here < beta)) here = this.after(step, depth - less, alpha, beta, ply);
      }
      if (here <= best) continue;
      best = here;
      if (here <= alpha) continue;
      alpha = here;
      found = pack(step);
      if (alpha < beta) continue;
      if (!step.over) this.often[found & 16383]! += Math.max(1, depth * depth);
      break;
    }
    known[slot] = at.high;
    known[slot + 1] = found || first;
    known[slot + 2] = best > SURE ? best + ply : best < -SURE ? best - ply : best;
    known[slot + 3] = (Math.max(0, depth + 8) << 2) | (best >= beta ? LEAST : best > floor ? EXACT : MOST);
    return best;
  }

  /** The best step, each a little luckier or not, so that no two games are the same. */
  best(steps: Step[], depth: number, luck: () => number): Step {
    let ranked = steps.map((step) => ({ step, luck: luck(), worth: 0 }));
    let best = ranked[0]!;
    try {
      for (let deep = 1; deep <= depth; deep++) {
        let alpha = -SURE_WIN;
        for (const one of ranked) {
          const here = this.after(one.step, deep - 1, Math.max(-SURE_WIN, alpha - one.luck), SURE_WIN, 0);
          one.worth = here + (Math.abs(here) > SURE ? 0 : one.luck);
          if (one.worth > alpha) {
            alpha = one.worth;
            best = one;
          }
        }
        // The best first, then the others in the order they were.
        ranked = [best, ...ranked.filter((one) => one !== best)];
        if (Math.abs(best.worth) > SURE && SURE_WIN - Math.abs(best.worth) <= deep) break;
      }
    } catch (error) {
      if (!(error instanceof Spent)) throw error;
    }
    return best.step;
  }
}

/** The step a computer player takes. `past` are the positions before this one that could come again. */
export function think(at: Position, past: Position[], aim: Aim, level: 1 | 2 | 3, rng: Rng): Step {
  const { nodes, depth, noise, wild } = LEVELS[level - 1]!;
  const steps = rng.shuffle(at.steps());
  if (steps.length === 1 || (wild && rng.chance(1, wild))) return steps[0]!;
  return new Search(at, past, aim, nodes).best(steps, depth, () => rng.below(noise + 1));
}
