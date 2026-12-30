// The sea and what floats on it: which squares a ship lies on, and where ships
// may lie. The rules, the computer player and the page all use it.

/** Ships by their lengths, the longest first. */
export const FLEETS = {
  classic: [5, 4, 3, 3, 2],
  russian: [4, 3, 3, 2, 2, 2, 1, 1, 1, 1],
  small: [4, 3, 2, 2],
  large: [5, 4, 4, 3, 3, 3, 2, 2],
} as const;
export type FleetName = keyof typeof FLEETS;

export interface Ship {
  /** Its left or upper end. Squares are counted row by row from the top left. */
  at: number;
  size: number;
  /** From top to bottom, not from left to right. */
  down: boolean;
}
/** What a square is known to be: 1 water, 2 a hit, 3 part of a ship that sank. */
export type Known = 0 | 1 | 2 | 3;
/** What a fleet must fit. */
export interface Waters {
  /** Squares along each side. */
  size: number;
  /** Ships may lie side by side. */
  touch: boolean;
}

export const cellsOf = (ship: Ship, size: number): number[] => Array.from({ length: ship.size }, (_, k) => ship.at + k * (ship.down ? size : 1));

export const inside = (ship: Ship, size: number): boolean =>
  ship.at >= 0 && ship.at < size * size && (ship.down ? Math.floor(ship.at / size) : ship.at % size) + ship.size <= size;

/** The squares round these, corners too. */
export function around(cells: readonly number[], size: number): number[] {
  const out = new Set<number>();
  for (const cell of cells) {
    for (let row = Math.floor(cell / size) - 1; row <= Math.floor(cell / size) + 1; row++) {
      for (let col = (cell % size) - 1; col <= (cell % size) + 1; col++) {
        if (row >= 0 && col >= 0 && row < size && col < size) out.add(row * size + col);
      }
    }
  }
  for (const cell of cells) out.delete(cell);
  return [...out];
}

/** Squares nobody fired at that are water for sure, where ships may not touch: all round a ship that sank, and at the corners of any hit. */
export function sureWater(known: readonly Known[], { size, touch }: Waters): number[] {
  if (touch) return [];
  const water = new Set<number>();
  known.forEach((one, cell) => {
    if (one < 2) return;
    for (const at of around([cell], size)) {
      const corner = at % size !== cell % size && Math.floor(at / size) !== Math.floor(cell / size);
      if (known[at] === 0 && (corner || one === 3)) water.add(at);
    }
  });
  return [...water];
}

/** Whether a ship may lie there beside the others. */
export function fits(ship: Ship, others: readonly Ship[], { size, touch }: Waters): boolean {
  if (!inside(ship, size)) return false;
  const cells = cellsOf(ship, size);
  const room = new Set(touch ? cells : [...cells, ...around(cells, size)]);
  return others.every((other) => cellsOf(other, size).every((cell) => !room.has(cell)));
}

/** Any arrangement, by chance: `below(n)` is a whole number from 0 to n - 1. */
export function arrange(fleet: readonly number[], waters: Waters, below: (n: number) => number): Ship[] {
  const { size, touch } = waters;
  // A crowded sea may leave no room for the last ships. Then it starts again.
  for (;;) {
    const ships: Ship[] = [];
    const taken = new Set<number>();
    for (const length of fleet) {
      const free: Ship[] = [];
      for (let at = 0; at < size * size; at++) {
        for (const down of length > 1 ? [false, true] : [false]) {
          const ship = { at, size: length, down };
          if (inside(ship, size) && cellsOf(ship, size).every((cell) => !taken.has(cell))) free.push(ship);
        }
      }
      if (!free.length) break;
      const ship = free[below(free.length)]!;
      const cells = cellsOf(ship, size);
      ships.push(ship);
      for (const cell of touch ? cells : [...cells, ...around(cells, size)]) taken.add(cell);
    }
    if (ships.length === fleet.length) return ships;
  }
}

/** "B4": letters across, numbers down from the top. */
export const nameOf = (cell: number, size: number): string => `${'ABCDEFGHIJKL'[cell % size]}${Math.floor(cell / size) + 1}`;
