// Chance that a table can play again. The generator's four numbers are kept in
// the table's state, so undo and replays roll the same dice and deal the same
// cards. sfc32: 32-bit integers only, the same in every engine.

export type RngState = [number, number, number, number];

export interface Rng {
  /** A whole number from 0 to 4,294,967,295. */
  next(): number;
  /** A whole number from 0 to n - 1, each as likely. */
  below(n: number): number;
  /** A die: 1 to `sides`. */
  roll(sides?: number): number;
  /** True `chance` times in `of`. */
  chance(chance: number, of: number): boolean;
  pick<T>(list: readonly T[]): T;
  /** Shuffles the list itself, and returns it. */
  shuffle<T>(list: T[]): T[];
}

/** An Rng over numbers kept elsewhere: `state` changes as it is used. */
export function rngOver(state: RngState): Rng {
  const next = (): number => {
    let [a, b, c, d] = state;
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    state[0] = a;
    state[1] = b;
    state[2] = c;
    state[3] = d;
    return t >>> 0;
  };
  const below = (n: number): number => {
    if (!Number.isInteger(n) || n < 1) throw new Error(`below(${n})`);
    // Throw away the last, uneven stretch, so that no value is more likely.
    const limit = 4294967296 - (4294967296 % n);
    for (;;) {
      const value = next();
      if (value < limit) return value % n;
    }
  };
  return {
    next,
    below,
    roll: (sides = 6) => 1 + below(sides),
    chance: (chance, of) => below(of) < chance,
    pick: (list) => list[below(list.length)]!,
    shuffle(list) {
      for (let i = list.length - 1; i > 0; i--) {
        const j = below(i + 1);
        const kept = list[i]!;
        list[i] = list[j]!;
        list[j] = kept;
      }
      return list;
    },
  };
}

function warm(state: RngState): RngState {
  const rng = rngOver(state);
  for (let i = 0; i < 12; i++) rng.next();
  return state;
}

/** Start from four numbers, such as the host's own for this line. */
export function seeded(a: number, b: number, c: number, d: number): RngState {
  return warm([a | 0, b | 0, c | 0, d | 0]);
}

/** Start from words: the same words give the same game, as for a puzzle of the day. */
export function seededBy(words: string): RngState {
  const parts: number[] = [];
  for (let k = 0; k < 4; k++) {
    let h = (0x811c9dc5 ^ Math.imul(k + 1, 0x9e3779b9)) | 0;
    for (let i = 0; i < words.length; i++) h = Math.imul(h ^ words.charCodeAt(i), 0x01000193);
    parts.push((h ^ (h >>> 15)) | 0);
  }
  return warm(parts as RngState);
}
