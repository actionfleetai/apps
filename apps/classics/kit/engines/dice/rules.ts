// Dice games of rolling, keeping and scoring: the dice themselves, what a set
// of them holds, and whose turn it is. Small functions, each of which a game
// may take or leave. README.md says how they fit together.
import type { Result, Rng } from '../../rules/index.ts';

// ---------- dice ----------

/**
 * Which dice are kept, as one whole number: 1 for the first die, 2 for the
 * second, 4 for the third and so on, added up. It fits in a move.
 */
export type Mask = number;
export const isKept = (keep: Mask, n: number): boolean => ((keep >> n) & 1) === 1;
/** The mask that keeps every one of `count` dice. */
export const everyDie = (count: number): Mask => (1 << count) - 1;
/** The dice that are kept. */
export const keptOf = (dice: readonly number[], keep: Mask): number[] => dice.filter((_, n) => isKept(keep, n));

/** `count` dice, rolled. */
export const throwDice = (rng: Rng, count: number): number[] => Array.from({ length: count }, () => rng.roll());
/** Rolls again all but the kept ones, which stay in their places. */
export const throwAgain = (rng: Rng, dice: readonly number[], keep: Mask): number[] => dice.map((die, n) => (isKept(keep, n) ? die : rng.roll()));

// ---------- what a set of dice holds ----------

export const sum = (dice: readonly number[]): number => dice.reduce((all, die) => all + die, 0);
/** How many there are of each face: `counts(dice)[6]` is the sixes. */
export function counts(dice: readonly number[]): number[] {
  const out = [0, 0, 0, 0, 0, 0, 0];
  for (const die of dice) out[die]!++;
  return out;
}
/** The highest face there are at least `n` of, or 0. */
export function alike(dice: readonly number[], n: number): number {
  const of = counts(dice);
  for (let face = 6; face > 0; face--) if (of[face]! >= n) return face;
  return 0;
}
/**
 * Groups of different faces, the largest first, as `[3, 2]` for a full house
 * or `[2, 2]` for two pairs: the best face for each, or null when they are not there.
 * More dice of a face than its group needs are no harm.
 */
export function groups(dice: readonly number[], sizes: readonly number[]): number[] | null {
  const of = counts(dice);
  const out: number[] = [];
  for (const size of sizes) {
    let face = 6;
    while (face > 0 && (of[face]! < size || out.includes(face))) face--;
    if (!face) return null;
    out.push(face);
  }
  return out;
}
/** Whether every face from `low` to `high` is there. */
export function hasRun(dice: readonly number[], low: number, high: number): boolean {
  for (let face = low; face <= high; face++) if (!dice.includes(face)) return false;
  return true;
}
/** How long the longest run is: 4 for 2 3 4 5 5. */
export function longestRun(dice: readonly number[]): number {
  let best = 0;
  for (let face = 1, length = 0; face <= 6; face++) {
    length = dice.includes(face) ? length + 1 : 0;
    if (length > best) best = length;
  }
  return best;
}

// ---------- turns, rounds and points ----------

export interface Turns {
  /** Whose turn it is. */
  seat: number;
  /** From 1. It goes up when the turn comes back to the first seat. */
  round: number;
  scores: number[];
  /** What this turn has won so far and may still lose. Games without that leave it 0. */
  pot: number;
  /** The seat that reached the target first, or -1. */
  first: number;
  done: boolean;
}
/** When it ends. Give one of `rounds` and `target`, or both. */
export interface Ends {
  /** After this many rounds. */
  rounds?: number;
  /** When a seat has this many points. */
  target?: number;
  /** Once one has reached the target, each of the others has one more turn. */
  chase?: boolean;
}

export const firstTurn = (seats: number): Turns => ({ seat: 0, round: 1, scores: Array(seats).fill(0), pot: 0, first: -1, done: false });

/** The turn is over: `won` goes to whoever had it, and the next one is on, or it ends. */
export function endTurn(turns: Turns, won: number, ends: Ends): void {
  const { seat, scores } = turns;
  scores[seat]! += won;
  turns.pot = 0;
  if (ends.target && turns.first < 0 && scores[seat]! >= ends.target) turns.first = seat;
  const next = (seat + 1) % scores.length;
  if (turns.first >= 0 && (!ends.chase || next === turns.first)) turns.done = true;
  else if (next === 0 && ends.rounds && turns.round >= ends.rounds) turns.done = true;
  if (turns.done) return;
  turns.seat = next;
  if (next === 0) turns.round++;
}

/** How far along the way to a target some points are: 0 to 1000, never past either end. */
export const along = (points: number, target: number): number => Math.max(0, Math.min(1000, Math.floor((points * 1000) / target)));

/** The result once it is over: the most points win, or the fewest. Several can win together. */
export function standing(scores: readonly number[], reason: string, best: 'most' | 'fewest' = 'most'): Result {
  const top = best === 'most' ? Math.max(...scores) : Math.min(...scores);
  return { winners: scores.flatMap((score, seat) => (score === top ? [seat] : [])), reason, scores: [...scores] };
}
