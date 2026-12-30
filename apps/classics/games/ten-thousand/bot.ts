// The computer players. Easy takes what scores and is soon content, medium
// stops by a rule of thumb, and hard counts what every throw may bring.
import { share, throwsOf } from '../../kit/engines/dice/chance.ts';
import { keptOf } from '../../kit/engines/dice/rules.ts';
import type { Rng } from '../../kit/rules/index.ts';
import { DICE, keeps, leastOf, offerOf, worthOf, type Move, type State } from './rules.ts';
import { valueOf, type Scoring } from './score.ts';

const STEP = 50;

interface Throw {
  ways: number;
  /** The most that 0, 1, 2 … of its dice can score, set aside together; 0 when no such set scores. */
  most: number[];
}
const known = new Map<string, Throw[][]>();
/** For 0 to 6 dice, every throw that differs in what it can score. */
function throwsFor(o: Scoring): Throw[][] {
  const key = `${o.kinds} ${o.straight} ${o.pairs}`;
  let out = known.get(key);
  if (out) return out;
  const worth = new Map<string, number>();
  out = Array.from({ length: DICE + 1 }, (_, n) => {
    if (!n) return [];
    const kinds = new Map<string, Throw>();
    for (const { dice, ways } of throwsOf(n)) {
      const most = Array<number>(n + 1).fill(0);
      for (let keep = 1; keep < 1 << n; keep++) {
        const kept = keptOf(dice, keep);
        const name = kept.join('');
        let points = worth.get(name);
        if (points === undefined) worth.set(name, (points = valueOf(o, kept)));
        if (points > most[kept.length]!) most[kept.length] = points;
      }
      const same = most.join();
      const one = kinds.get(same);
      if (one) one.ways += ways;
      else kinds.set(same, { ways, most });
    }
    return [...kinds.values()];
  });
  known.set(key, out);
  return out;
}

/** What a player is after, in whole numbers. */
interface Aim {
  /** What it is worth to bank `points`, leaving so many dice; null when that is not allowed. */
  bank(points: number, left: number): number | null;
  miss: number;
  /** From here on, rolling on is only looked at one throw ahead. */
  far: number;
}
/** What it is worth to roll `n` dice with `points` at stake, and the best play after it. */
type Outlook = (n: number, points: number) => number;
function outlook(o: Scoring, aim: Aim, from: number): Outlook {
  const throws = throwsFor(o);
  const table: number[][] = [];
  const roll = (n: number, points: number, deep: boolean): number => {
    let all = 0;
    for (const { ways, most } of throws[n]!) {
      let best = -Infinity;
      for (let kept = 1; kept <= n; kept++) {
        if (!most[kept]) continue;
        const now = points + most[kept]!;
        const left = n - kept || DICE;
        best = Math.max(best, aim.bank(now, left % DICE) ?? -Infinity, deep ? at(left, now) : -Infinity);
      }
      all += ways * (best === -Infinity ? aim.miss : best);
    }
    return share(all, DICE ** n);
  };
  const at: Outlook = (n, points) => ((table[(points - from) / STEP] ??= [])[n] ??= roll(n, points, false));
  // What is worth more is reached from what is worth less, so the most comes first.
  for (let points = aim.far; points >= from; points -= STEP) table[(points - from) / STEP] = throws.map((_, n) => (n ? roll(n, points, true) : 0));
  return at;
}

const SCALE = 100;
/** What is sure to happen. */
const SURE = 1_000_000;
/** The chance that one turn brings more than `points`: a bit over half at 500, and half of that with every 620 more. */
function reach(points: number): number {
  if (points < 500) return SURE - Math.max(0, points) * 940;
  const over = points - 500;
  return share((530_000 >> Math.floor(over / 620)) * (1240 - (over % 620)), 1240);
}
/** The chance to win with `score` when the others have so much and are next. `ahead` corrects for what the scores do not tell. */
function chanceOf(o: State['o'], score: number, others: readonly number[], ahead = 0): number {
  if (score >= o.target) return o.chase ? others.reduce((all, one) => share(all * (SURE - reach(score - one)), SURE), SURE) : SURE;
  const top = Math.max(...others);
  const lead = score - top + ahead;
  // The more turns there are to come, the less a lead means.
  const turns = share(o.target - Math.max(score, top), 600) + 1;
  return SURE / 2 + share((SURE / 2) * lead, Math.floor(Math.sqrt(lead * lead + 1_000_000 * turns)));
}

function aimOf(state: State, seat: number, from: number): Aim {
  const { o, turns, misses, opened } = state;
  const least = leastOf(state, seat);
  const score = turns.scores[seat]!;
  const others = turns.scores.filter((_, n) => n !== seat);
  if (turns.first >= 0) {
    // The last turn: only the first place counts.
    const top = Math.max(...others);
    const worth = (points: number) => points + (score + points > top ? SURE : score + points === top ? 400_000 : 0);
    return { bank: (points) => (points >= least ? worth(points) : null), miss: 0, far: Math.max(least, top - score, from) + 1000 };
  }
  // The more misses in a row, the nearer the fine.
  const fine = o.misses ? [40, 200, Math.min(1000, score)][misses[seat]!]! : 0;
  const far = Math.max(least, from) + 3000;
  if (!others.length) return { bank: (points) => (points >= least ? (points + (score + points >= o.target ? 2000 : 0)) * SCALE : null), miss: -fine * SCALE, far };
  // What is left for the next player is as good as given to them.
  const theirs = o.steal ? outlook(o, { bank: (points) => points * SCALE, miss: 0, far: far + 1500 }, 0) : null;
  const gift = (points: number, left: number) => (theirs ? share(Math.max(0, theirs(left || DICE, points) - theirs(DICE, 0)), SCALE * others.length) : 0);
  return {
    bank: (points, left) => (points >= least ? chanceOf(o, score + points, others, -gift(points, left)) : null),
    // Who has not banked yet is further behind than the points say.
    miss: chanceOf(o, score, others, -fine - (opened[seat] ? 0 : 300)),
    far,
  };
}

/** The best set of dice for each number of them. */
function choices(state: State): { keep: number; count: number; points: number }[] {
  const best: { keep: number; count: number; points: number }[] = [];
  for (const keep of keeps(state)) {
    const count = keptOf(state.dice, keep).length;
    const points = worthOf(state, keep);
    if (points > (best[count]?.points ?? 0)) best[count] = { keep, count, points };
  }
  return best.filter(Boolean);
}

/** With so many dice to roll, medium rolls on below these points. */
const CONTENT = [0, 250, 250, 400, 1000, 2000, 9000];

export function think(state: State, seat: number, level: 1 | 2 | 3, rng: Rng): Move {
  const { turns, live } = state;
  const { pot } = turns;
  const offer = offerOf(state, seat);
  if (!live && !offer) return { roll: true };
  if (level === 3) {
    const from = live ? pot : 0;
    const aim = aimOf(state, seat, from + (offer?.points ?? 0));
    const roll = outlook(state.o, aim, from);
    if (offer) return roll(offer.dice, offer.points) > roll(DICE, 0) ? { take: true } : { roll: true };
    return best(state, aim, roll);
  }
  if (offer) return (level === 1 ? rng.chance(1, 2) : offer.dice > 2 && offer.points >= 250) ? { take: true } : { roll: true };
  const all = choices(state);
  const most = all.reduce((a, b) => (b.points > a.points ? b : a));
  const loose = DICE - keptOf(state.dice, state.aside).length;
  const left = loose - most.count || DICE;
  const won = pot + most.points;
  const may = won >= leastOf(state, seat);
  if (level === 1) {
    const { keep } = rng.chance(1, 4) ? rng.pick(all) : most;
    return { keep, bank: pot + worthOf(state, keep) >= leastOf(state, seat) && (left < 4 || rng.chance(1, 3)) };
  }
  // In the last turn, less than the most points is nothing.
  const enough = turns.first >= 0 ? turns.scores[seat]! + won > Math.max(...turns.scores) : won >= CONTENT[left]!;
  return { keep: most.keep, bank: may && enough };
}

function best(state: State, aim: Aim, roll: Outlook): Move {
  const { pot } = state.turns;
  const loose = DICE - keptOf(state.dice, state.aside).length;
  let out: Move | null = null;
  let top = -Infinity;
  for (const { keep, count, points } of choices(state)) {
    const left = loose - count;
    const now = pot + points;
    for (const [bank, worth] of [[true, aim.bank(now, left)], [false, roll(left || DICE, now)]] as const) {
      if (worth !== null && worth > top) [out, top] = [{ keep, bank }, worth];
    }
  }
  return out!;
}
