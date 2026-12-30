// The board and what happens on it: how pieces go, what a move takes, and when
// the king is caught, shut in or safe. The rules and the computer player both
// stand on this, so nothing here knows of turns, clocks or repetition.
import { gridOf, ORTHO } from '../../kit/rules/index.ts';

export const EMPTY = 0, ATTACKER = 1, DEFENDER = 2, KING = 3;
export type Man = 0 | 1 | 2 | 3;

/** What of a game's options matters on the board. */
export interface Laws {
  board: number;
  start: string;
  escape: string;
  king: string;
  armed: boolean;
  hostile: boolean;
  pass: boolean;
  wall: boolean;
  fort: boolean;
  ring: boolean;
}
export interface Move {
  from: number;
  to: number;
}

// ---------- the board ----------

export interface Hall {
  size: number;
  throne: number;
  corners: number[];
  corner: boolean[];
  /** Whether a cell is on the edge. */
  edge: boolean[];
  /** Cells one step on, for each cell, in the order of ORTHO: opposite ways are two apart. -1 off the board. */
  near: number[][];
  /** The cells beside it, corners counted too. */
  about: number[][];
  /** Cells to the edge, for each cell, in the same order. */
  rays: number[][][];
}
const halls = new Map<number, Hall>();
export function hallOf(size: number): Hall {
  const known = halls.get(size);
  if (known) return known;
  const grid = gridOf(size);
  const all = Array.from({ length: grid.size }, (_, cell) => cell);
  const near = all.map((cell) => ORTHO.map(([dx, dy]) => grid.step(cell, dx, dy)));
  const corners = [0, size - 1, grid.size - size, grid.size - 1];
  const hall: Hall = {
    size, throne: (grid.size - 1) / 2, corners, corner: all.map((cell) => corners.includes(cell)),
    edge: near.map((cells) => cells.includes(-1)), near, about: all.map((cell) => grid.near(cell, true)),
    rays: all.map((cell) => ORTHO.map(([dx, dy]) => grid.ray(cell, dx, dy))),
  };
  halls.set(size, hall);
  return hall;
}

/** One quarter of each set-up, as steps from the throne: the other three are the same, turned. */
const STARTS: Record<string, { attackers: readonly (readonly [number, number])[]; defenders: readonly (readonly [number, number])[] }> = {
  '7usual': { attackers: [[0, 2], [0, 3]], defenders: [[0, 1]] },
  '9usual': { attackers: [[-1, 4], [0, 4], [1, 4], [0, 3]], defenders: [[0, 1], [0, 2]] },
  '11usual': { attackers: [[-2, 5], [-1, 5], [0, 5], [1, 5], [2, 5], [0, 4]], defenders: [[0, 1], [0, 2], [1, 1]] },
  '11cross': { attackers: [[-2, 5], [-1, 5], [0, 5], [1, 5], [2, 5], [0, 4]], defenders: [[0, 1], [0, 2], [0, 3]] },
};
export const hasStart = ({ board, start }: Laws): boolean => `${board}${start}` in STARTS;

export function setOut(laws: Laws): Man[] {
  const { size, throne } = hallOf(laws.board);
  const cells = Array<Man>(size * size).fill(EMPTY);
  const { attackers, defenders } = STARTS[`${laws.board}${laws.start}`]!;
  const put = (steps: readonly (readonly [number, number])[], man: Man) => {
    for (const [x, y] of steps) for (const [dx, dy] of [[x, y], [-y, x], [-x, -y], [y, -x]] as const) cells[throne + dx + dy * size] = man;
  };
  put(attackers, ATTACKER);
  put(defenders, DEFENDER);
  cells[throne] = KING;
  return cells;
}

// ---------- how pieces go ----------

/** Whether the king is out when he stands there. */
export const isExit = (laws: Laws, hall: Hall, cell: number): boolean => (laws.escape === 'edge' ? hall.edge : hall.corner)[cell]!;
const sideOf = (man: number): number => (man === ATTACKER ? 0 : 1);

/** Where the piece on a cell may go: any way straight, as far as it is clear. The throne and the corners that let the king out are his alone. */
export function reach(laws: Laws, hall: Hall, cells: readonly Man[], from: number): number[] {
  const king = cells[from] === KING;
  const shut = laws.escape === 'corner';
  const found: number[] = [];
  for (const ray of hall.rays[from]!) {
    for (const to of ray) {
      if (cells[to]) break;
      if (!king) {
        if (to === hall.throne) {
          if (laws.pass) continue;
          break;
        }
        if (shut && hall.corner[to]) break;
      }
      found.push(to);
    }
  }
  return found;
}
export function movesOf(laws: Laws, cells: readonly Man[], seat: number): Move[] {
  const hall = hallOf(laws.board);
  const moves: Move[] = [];
  for (let from = 0; from < cells.length; from++) {
    if (cells[from] && sideOf(cells[from]!) === seat) for (const to of reach(laws, hall, cells, from)) moves.push({ from, to });
  }
  return moves;
}
/** The cells that let the king out, of those he can reach in one move. */
export const waysOut = (laws: Laws, cells: readonly Man[]): number[] => {
  const hall = hallOf(laws.board);
  return reach(laws, hall, cells, cells.indexOf(KING)).filter((to) => isExit(laws, hall, to));
};

// ---------- what a move takes ----------

/** Whether a cell is an enemy square to a piece of `side`: a corner, or the throne once the king has left it. To attackers the throne always is. */
const hostile = (laws: Laws, hall: Hall, cells: readonly Man[], cell: number, side: number): boolean =>
  laws.hostile && ((laws.escape === 'corner' && hall.corner[cell]) || (cell === hall.throne && (side === 0 || cells[cell] === EMPTY)));

/** Whether what stands on a cell helps `side` to take. A king without arms does not. */
const holds = (laws: Laws, man: number, side: number): boolean => man !== EMPTY && sideOf(man) === side && (man !== KING || laws.armed);

/** Whether the attacker that has just come to `to` takes the king beside him. */
function kingFalls(laws: Laws, hall: Hall, cells: readonly Man[], king: number, to: number): boolean {
  const near = hall.near[king]!;
  const way = near.indexOf(to);
  if (way < 0) return false;
  const strong = laws.king === 'four' || (king === hall.throne ? laws.king !== 'two' : laws.king === 'home' && near.includes(hall.throne));
  if (strong) return near.every((cell) => cell >= 0 && (cells[cell] === ATTACKER || cell === hall.throne));
  const beyond = near[(way + 2) % 4]!;
  // His own throne is never an enemy to him: only a corner stands in for an attacker.
  return beyond >= 0 && (cells[beyond] === ATTACKER || (beyond !== hall.throne && hostile(laws, hall, cells, beyond, 1)));
}

/** A row of two or more enemies on the edge falls together when each has an enemy before it and both ends are closed, one of them by the move. The king in such a row stays. */
function wallFalls(laws: Laws, hall: Hall, cells: readonly Man[], to: number, side: number, taken: Set<number>): void {
  const inward = hall.near[to]!.map((cell, way) => (cell < 0 ? (way + 2) % 4 : -1)).filter((way) => way >= 0);
  for (const front of inward) {
    for (const along of [(front + 1) % 4, (front + 3) % 4]) {
      const row: number[] = [];
      let at = hall.near[to]![along]!;
      while (at >= 0 && cells[at] && sideOf(cells[at]!) !== side && holds(laws, cells[hall.near[at]![front]!]!, side)) {
        row.push(at);
        at = hall.near[at]![along]!;
      }
      if (row.length < 2 || at < 0) continue;
      if (holds(laws, cells[at]!, side) || (cells[at] === EMPTY && hostile(laws, hall, cells, at, 1 - side))) for (const one of row) if (cells[one] !== KING) taken.add(one);
    }
  }
}

export interface Blow {
  /** The cells of the pieces taken. The king is not among them. */
  taken: number[];
  king: boolean;
}
/** What the piece that has just come to `to` takes. A piece that goes between two enemies is safe: only a move of the other side takes. */
export function blow(laws: Laws, cells: readonly Man[], to: number): Blow {
  const hall = hallOf(laws.board);
  const man = cells[to]!;
  const side = sideOf(man);
  const taken = new Set<number>();
  let king = false;
  if (!holds(laws, man, side)) return { taken: [], king };
  for (let way = 0; way < 4; way++) {
    const mid = hall.near[to]![way]!;
    if (mid < 0 || !cells[mid] || sideOf(cells[mid]!) === side) continue;
    if (cells[mid] === KING) king = kingFalls(laws, hall, cells, mid, to);
    else {
      const beyond = hall.near[mid]![way]!;
      if (beyond >= 0 && (holds(laws, cells[beyond]!, side) || hostile(laws, hall, cells, beyond, 1 - side))) taken.add(mid);
    }
  }
  if (laws.wall && hall.edge[to]) wallFalls(laws, hall, cells, to, side, taken);
  return { taken: [...taken], king };
}
/** Moves a piece and lifts what it takes: `cells` changes. */
export function strike(laws: Laws, cells: Man[], { from, to }: Move): Blow {
  cells[to] = cells[from]!;
  cells[from] = EMPTY;
  const found = blow(laws, cells, to);
  for (const cell of found.taken) cells[cell] = EMPTY;
  return found;
}
/** Whether the attackers could take the king with their next move. */
export function inDanger(laws: Laws, cells: readonly Man[]): boolean {
  const hall = hallOf(laws.board);
  const king = cells.indexOf(KING);
  return hall.near[king]!.some((to) => {
    if (to < 0 || cells[to]) return false;
    return hall.rays[to]!.some((ray) => {
      const from = ray.find((cell) => cells[cell] || (cell === hall.throne && !laws.pass));
      if (from === undefined || cells[from] !== ATTACKER || !reach(laws, hall, cells, from).includes(to)) return false;
      const next = [...cells];
      next[from] = EMPTY;
      next[to] = ATTACKER;
      return kingFalls(laws, hall, next, king, to);
    });
  });
}

// ---------- shut in, or safe ----------

/** Every cell that can be walked to from `starts`, one step at a time, over the cells that are `open`. */
export function flood(hall: Hall, starts: readonly number[], open: (cell: number) => boolean): Uint8Array {
  const seen = new Uint8Array(hall.edge.length);
  const queue = [...starts];
  for (const one of queue) seen[one] = 1;
  while (queue.length) {
    const near = hall.near[queue.pop()!]!;
    for (let way = 0; way < 4; way++) {
      const next = near[way]!;
      if (next >= 0 && !seen[next] && open(next)) {
        seen[next] = 1;
        queue.push(next);
      }
    }
  }
  return seen;
}
const where = (cells: readonly Man[], test: (man: Man) => boolean): number[] => cells.flatMap((man, cell) => (test(man) ? [cell] : []));

/** Whether the attackers stand in an unbroken ring round the king and all his men: none of them could walk to the edge. */
export function shutIn(laws: Laws, cells: readonly Man[]): boolean {
  const hall = hallOf(laws.board);
  const inside = flood(hall, where(cells, (man) => man > ATTACKER), (cell) => cells[cell] !== ATTACKER);
  return !hall.edge.some((edge, cell) => edge && inside[cell]);
}

/**
 * Whether the king stands on the edge in a fort that can never be broken, with
 * room to move. Every defender is taken for part of the wall at first. Then
 * those go that attackers could take, coming from anywhere they can walk to,
 * until none goes any more: if the attackers still cannot walk to the king,
 * they never will.
 */
export function inFort(laws: Laws, cells: readonly Man[]): boolean {
  const hall = hallOf(laws.board);
  const king = cells.indexOf(KING);
  if (!hall.edge[king] || !reach(laws, hall, cells, king).length) return false;
  const wall = new Set(where(cells, (man) => man === DEFENDER));
  for (;;) {
    // A corner is as good as an attacker beside a piece.
    const outside = flood(hall, [...where(cells, (man) => man === ATTACKER), ...hall.corners], (cell) => !wall.has(cell));
    if (outside[king]) return false;
    // The king has left the throne, so that is an enemy square too, wherever it is.
    const open = (cell: number) => cell >= 0 && (outside[cell] === 1 || cell === hall.throne);
    const weak = [...wall].filter((cell) => {
      const near = hall.near[cell]!;
      return (open(near[0]!) && open(near[2]!)) || (open(near[1]!) && open(near[3]!));
    });
    if (laws.wall) {
      for (let front = 0; front < 4; front++) {
        const along = (front + 1) % 4, back = (front + 3) % 4;
        for (const cell of wall) {
          if (hall.near[cell]![(front + 2) % 4]! >= 0 || !open(hall.near[cell]![back]!)) continue;
          const row: number[] = [];
          let at = cell;
          while (at >= 0 && wall.has(at) && open(hall.near[at]![front]!)) {
            row.push(at);
            at = hall.near[at]![along]!;
          }
          if (row.length > 1 && open(at)) weak.push(...row);
        }
      }
    }
    if (!weak.length) return true;
    for (const cell of weak) wall.delete(cell);
  }
}
