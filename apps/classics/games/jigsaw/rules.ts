// A jigsaw: a picture cut into pieces that hold to their neighbours. Every
// piece lies in the tray, loose on the table, joined to others, or fixed in
// the frame. Places are whole numbers on one grid, far finer than a piece, so
// that every screen shows the same table.
import { choice, copy, defineGame, div, flag, puzzleGame, refuse, type Puzzle, type Refusal, type Values } from '../../kit/rules/index.ts';
import { besides, cellOf, FIXED, HIGH, homeOf, ROOM, straight, TRAY, WIDE, type Cut } from './cut.ts';

/** The pictures, in the order of the skin's parts `picture-1`, `picture-2` … */
export const PICTURES = ['harbour', 'toys', 'garden', 'night', 'sewing', 'village'] as const;
type Picture = (typeof PICTURES)[number] | 'any';

const options = {
  picture: choice<Picture>('Picture', [['any', 'Any'], ['harbour', 'Harbour'], ['toys', 'Toy shelf'], ['garden', 'Garden table'], ['night', 'Night window'], ['sewing', 'Sewing box'], ['village', 'Village']], 'any'),
  pieces: choice('Pieces', [[12, '12'], [24, '24'], [48, '48'], [96, '96']], 48),
  turned: flag('Turned pieces', false, 'Pieces lie turned: tap one to turn it a quarter.'),
  guide: choice<Guide>('In the frame', [['picture', 'Faint picture'], ['lines', 'Cut lines'], ['none', 'Nothing']], 'lines'),
  holds: choice<Holds>('Pieces hold to', [['frame', 'Frame'], ['pieces', 'Each other']], 'frame', 'Frame: a piece in its place clicks in. Each other: only pieces that join do, and the corners.'),
};
type O = Values<typeof options>;
export type Guide = 'picture' | 'lines' | 'none';
export type Holds = 'frame' | 'pieces';

const CUTS: Record<number, readonly [number, number]> = { 12: [4, 3], 24: [6, 4], 48: [8, 6], 96: [12, 8] };

export interface Board extends Cut {
  picture: number;
  turned: boolean;
  guide: Guide;
  holds: Holds;
  /** By piece: its middle on the grid, from the picture's top left corner. */
  x: number[];
  y: number[];
  /** By piece: quarter turns clockwise. */
  turn: number[];
  /** TRAY, FIXED, or a number that all joined to it share. */
  group: number[];
  /** Pieces in the tray, in their order there. */
  tray: number[];
  /** Pieces on the table, the lowest first. */
  pile: number[];
}
export type Action =
  /** Sets a piece down with its middle there, and all that is joined to it. `turn` is how it is held; as it was if left out. */
  | { do: 'put'; piece: number; x: number; y: number; turn?: number }
  /** A quarter clockwise, in the tray or on the table. */
  | { do: 'turn'; piece: number }
  /** A loose piece goes back to the tray. */
  | { do: 'back'; piece: number }
  /** Every loose piece goes back to the tray. */
  | { do: 'tidy' };

/** How near is near enough. Small pieces are held by the same thumbs, so for them it is not less than 75. */
export function reach(cut: Pick<Cut, 'cols' | 'rows'>): number {
  const { w, h } = cellOf(cut);
  return Math.max(75, div(Math.min(w, h) * 3, 10));
}
/** A step across the picture, as it lies on the table after so many quarter turns. */
function turnedBy(dx: number, dy: number, turn: number): [number, number] {
  for (let n = 0; n < turn; n++) [dx, dy] = [0 - dy, dx];
  return [dx, dy];
}
/** The pieces that move with this one. */
const joined = (board: Board, piece: number): number[] => (board.group[piece]! < 0 ? [piece] : board.group.flatMap((group, one) => (group === board.group[piece] ? [one] : [])));

const near = (dx: number, dy: number, far: number): boolean => dx * dx + dy * dy <= far * far;
function shift(board: Board, pieces: number[], dx: number, dy: number): void {
  for (const one of pieces) {
    board.x[one]! += dx;
    board.y[one]! += dy;
  }
}
/** Where the rest of the group belongs, when `piece` lies as it does. */
function align(board: Board, pieces: number[], piece: number): void {
  const from = homeOf(board, piece);
  for (const one of pieces) {
    const home = homeOf(board, one);
    const [dx, dy] = turnedBy(home.x - from.x, home.y - from.y, board.turn[piece]!);
    board.x[one] = board.x[piece]! + dx;
    board.y[one] = board.y[piece]! + dy;
    board.turn[one] = board.turn[piece]!;
  }
}
/** Nothing falls off the table: the middle of every piece stays well on it. */
function keepOn(board: Board, pieces: number[]): void {
  const { w, h } = cellOf(board);
  const rim = div(Math.min(w, h) * 2, 5);
  const move = (at: number[], low: number, high: number): number => Math.max(0, low - Math.min(...at)) || Math.min(0, high - Math.max(...at));
  shift(board, pieces, move(pieces.map((one) => board.x[one]!), rim - ROOM.x, WIDE + ROOM.x - rim), move(pieces.map((one) => board.y[one]!), rim - ROOM.y, HIGH + ROOM.y - rim));
}
function fix(board: Board, pieces: number[]): void {
  for (const one of pieces) {
    const { x, y } = homeOf(board, one);
    board.x[one] = x;
    board.y[one] = y;
    board.turn[one] = 0;
    board.group[one] = FIXED;
  }
  board.pile = board.pile.filter((one) => !pieces.includes(one));
}

/** Whether it lies upright, and near enough to its own place in the frame. */
function atHome(board: Board, piece: number): boolean {
  const home = homeOf(board, piece);
  return board.turn[piece] === 0 && near(board.x[piece]! - home.x, board.y[piece]! - home.y, reach(board));
}

/** Lets the group of `piece` click to whatever it is near enough to. The pieces that found a neighbour or their place. */
function click(board: Board, piece: number): number[] {
  const far = reach(board);
  const found = new Set<number>();
  for (;;) {
    const group = joined(board, piece);
    // The frame first: what lies right there stays exactly there.
    if (atHome(board, piece) && (board.holds === 'frame' || group.some((one) => straight(board, one) === 2 || besides(board, one).some((other) => board.group[other] === FIXED)))) {
      fix(board, group);
      // Now it may hold what already lay beside it and had nothing to hold to. The set grows as it is gone through.
      for (const one of group) found.add(one);
      for (const one of found) {
        for (const other of besides(board, one)) {
          if (board.group[other]! < 0 || !atHome(board, other)) continue;
          const more = joined(board, other);
          fix(board, more);
          for (const next of more) found.add(next);
        }
      }
      return [...found];
    }
    let best: { one: number; dx: number; dy: number } | null = null;
    for (const one of group) {
      const from = homeOf(board, one);
      for (const other of besides(board, one)) {
        if (board.group[other]! < 0 || group.includes(other) || board.turn[other] !== board.turn[one]) continue;
        const to = homeOf(board, other);
        const [ax, ay] = turnedBy(to.x - from.x, to.y - from.y, board.turn[one]!);
        const [dx, dy] = [board.x[other]! - board.x[one]! - ax, board.y[other]! - board.y[one]! - ay];
        if (near(dx, dy, far) && (!best || dx * dx + dy * dy < best.dx * best.dx + best.dy * best.dy)) best = { one: other, dx, dy };
      }
    }
    if (!best) break;
    const others = joined(board, best.one);
    // The first neighbour stays where it is. One more that is near comes over, or the first would let go.
    if (found.size) shift(board, others, 0 - best.dx, 0 - best.dy);
    else shift(board, group, best.dx, best.dy);
    for (const one of group) found.add(one);
    for (const one of others) {
      found.add(one);
      board.group[one] = board.group[piece]!;
    }
  }
  // The whole picture in one piece is done, wherever it lies.
  const all = joined(board, piece);
  if (all.length === board.x.length) fix(board, all);
  return [...found];
}

/** Pieces that hold where they belong, or to each other. */
function done({ group }: Board): number {
  const groups = new Set(group.filter((one) => one >= 0));
  return group.filter((one) => one !== TRAY).length - groups.size;
}
const whole = (piece: unknown, below: number): piece is number => Number.isInteger(piece) && !Object.is(piece, -0) && (piece as number) >= 0 && (piece as number) < below;

const jigsaw: Puzzle<typeof options, Board, Action, Board> = {
  options,
  most: 8,

  make({ picture, pieces, turned, guide, holds }: O, rng) {
    const [cols, rows] = CUTS[pieces]!;
    const every = Array.from({ length: pieces }, (_, n) => n);
    return {
      picture: picture === 'any' ? rng.below(PICTURES.length) : PICTURES.indexOf(picture),
      cols, rows, cut: rng.next(), turned, guide, holds,
      x: every.map(() => 0), y: every.map(() => 0), turn: every.map(() => (turned ? rng.below(4) : 0)), group: every.map(() => TRAY),
      tray: rng.shuffle([...every]), pile: [],
    };
  },

  act(board, action, ctx): void | Refusal {
    if (action.do === 'tidy') {
      const sizes = new Map<number, number>();
      for (const group of board.group) sizes.set(group, (sizes.get(group) ?? 0) + 1);
      const loose = board.pile.filter((one) => sizes.get(board.group[one]!) === 1);
      if (!loose.length) return refuse('tidy', 'No loose pieces lie on the table.');
      for (const one of loose) board.group[one] = TRAY;
      board.pile = board.pile.filter((one) => !loose.includes(one));
      board.tray.push(...loose);
      return ctx.note('slide');
    }

    const { piece } = action;
    if (!whole(piece, board.x.length)) return refuse('piece', 'There is no such piece.');
    if (board.group[piece] === FIXED) return refuse('fixed', 'That piece is in its place.');
    const inTray = board.group[piece] === TRAY;
    if (action.do === 'back') {
      if (inTray) return refuse('tray', 'That piece is in the tray.');
      if (joined(board, piece).length > 1) return refuse('joined', 'Joined pieces stay on the table.');
      board.group[piece] = TRAY;
      board.pile = board.pile.filter((one) => one !== piece);
      board.tray.push(piece);
      return ctx.note('slide', { piece });
    }

    if (action.do === 'turn') {
      if (!board.turned) return refuse('turn', 'No piece is turned in this one.');
      board.turn[piece] = (board.turn[piece]! + 1) % 4;
      if (inTray) return ctx.note('turn', { piece });
    } else if (action.do === 'put') {
      const { x, y, turn = board.turn[piece]! } = action;
      if (![x, y].every((one) => Number.isInteger(one) && Math.abs(one) <= 2 * WIDE)) return refuse('place', 'That is not on the table.');
      if (!whole(turn, 4) || (!board.turned && turn)) return refuse('turn', 'No piece is turned in this one.');
      board.x[piece] = x;
      board.y[piece] = y;
      board.turn[piece] = turn;
    } else return refuse('action', 'That is not something to do here.');

    if (inTray) {
      board.tray = board.tray.filter((one) => one !== piece);
      board.group[piece] = piece;
    }
    const pieces = joined(board, piece);
    align(board, pieces, piece);
    keepOn(board, pieces);
    // What was touched last lies on top.
    board.pile = [...board.pile.filter((one) => !pieces.includes(one)), ...pieces];
    const found = click(board, piece);
    if (found.length) ctx.note('stone', { piece, pieces: found });
    else ctx.note(action.do === 'turn' ? 'turn' : 'tap', { piece });
  },
  // Every piece at every place: far too many to list.
  actions: () => null,
  state: (board) => (done(board) === board.x.length ? 'solved' : null),
  view: (board) => board,
  progress: (board) => ({ done: done(board), of: board.x.length }),

  /** Corners, then the edge, then whatever has the most neighbours in place: as people do. */
  next(board, { level, rng }) {
    const loose = board.group.flatMap((group, one) => (group === FIXED ? [] : [one]));
    if (!loose.length) return null;
    const worth = (one: number): number => {
      const held = besides(board, one).filter((other) => board.group[other] === FIXED).length;
      const sides = straight(board, one);
      // Alone in the middle it would not hold, when only pieces do.
      if (!held && sides < 2 && board.holds === 'pieces') return -1;
      // What lies on the table may be under someone's hand.
      return (sides === 2 ? 900 : sides === 1 && held ? 600 : 0) + held * 100 + (board.group[one] === TRAY ? 40 : 0);
    };
    const best = Math.max(...loose.map(worth));
    // The less it sees, the more often it takes a piece that is not the easiest.
    const good = level === 3 || rng.chance(level, 3) ? loose.filter((one) => worth(one) === best) : loose.filter((one) => worth(one) >= 0);
    const piece = rng.pick(good);
    return { do: 'put', piece, ...homeOf(board, piece), turn: 0 };
  },

  say(before, action) {
    const after = copy(before);
    jigsaw.act(after, copy(action), { note: () => {} } as never);
    const now = done(after);
    return now > done(before) ? `${now} of ${after.x.length}` : '';
  },
  // Pieces that click are always right, and a loose one can be moved again.
  undo: false,
  daily: { best: 'fastest' },
};

const base = puzzleGame(jigsaw);
export const game = defineGame({
  ...base,
  // Who found what is worth telling only where several look for it.
  say: (before, seat, action) => (before.seats > 1 ? base.say(before, seat, action) : ''),
  /** Looking for the right piece takes longer the more there are to look through. */
  pace({ boards, shared }, seat, level) {
    const board = boards[shared ? 0 : seat]!;
    const count = board.x.length;
    const left = count - done(board);
    const slow = [14000, 7500, 3800][level - 1]!;
    // Never quite the same, nor in step with another seat; yet the same when it is played again.
    const mood = 70 + ((left * 37 + seat * 23 + (board.cut % 97)) % 61);
    const ms = div(div(slow * (35 + div(count * 65, 48)), 100) * (45 + div(75 * left, count)) * mood, 10000) + (board.turned ? 900 : 0);
    // A helper at your own table leaves you most of the fun.
    return shared ? ms * 2 : ms;
  },
});
