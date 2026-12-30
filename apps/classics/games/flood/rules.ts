// Flood: your area takes the colour you choose, and every touching tile of that
// colour becomes part of it. Alone, or racing on the same board, the whole of it
// must be one colour within a number of moves. In a duel two areas grow from
// opposite corners, and the larger half wins.
import { choice, defineGame, div, gridOf, range, refuse, type Refusal, type Rng, type Values } from '../../kit/rules/index.ts';
import { duelMove, middleOf, patchesOf, shortest } from './solve.ts';

const options = {
  goal: choice('Goal', [['fill', 'One colour'], ['duel', 'Duel']], 'fill', 'One colour: fill the board, alone or in a race. Duel: two on one board, and more than half of it wins.'),
  size: range('Board', 8, 16, 12, 'Tiles along each side.', 2),
  colours: range('Colours', 4, 7, 6, 'More colours take more moves.'),
  spare: choice('Moves', [['plenty', 'Plenty'], ['fair', 'Fair'], ['tight', 'Tight'], ['open', 'No limit']], 'fair', 'How many more than the computer needs. Tight leaves one to spare.'),
  start: choice('Start', [['corner', 'Corner'], ['middle', 'Middle'], ['pick', 'You choose']], 'corner', 'Where your area begins. A duel always begins in the corners.'),
};
type O = Values<typeof options>;

/** The sign on the tiles of each colour, the same in every skin. */
export const SIGNS = ['●', '▲', '■', '◆', '✚', '★', '☾'];
/** Boards kept in mind when looking for the shortest way: a medium computer player, and a hard one, which also counts the moves allowed. */
const WIDE = { medium: 1, hard: 24 };

export interface Board {
  /** The colour of each tile, from 1. */
  cells: number[];
  /** Whose area each tile is in: 1 and 2, or 0 for nobody's. */
  owner: number[];
  /** The tile where each area began; none until it is chosen. */
  homes: number[];
  moves: number;
}
export interface State {
  o: O;
  /** One for each seat; in a duel, one for both. */
  boards: Board[];
  /** Moves allowed, or 0 for any number. */
  limit: number;
  /** Moves the computer needed. */
  par: number;
  /** Seats that filled their board, and seats that no longer can or no longer need to. */
  done: number[];
  out: number[];
  /** A duel: the seat to move, and turns in a row that won no tile. */
  turn: number;
  dull: number;
}
export interface Standing {
  /** While a race is on, a rival's are given in whole rows and their colour as 0: more would tell how they play the same board. */
  tiles: number;
  moves: number;
  /** The colour of their area, or 0 before it has begun. */
  colour: number;
  state: 'on' | 'done' | 'out';
}
export interface FloodView {
  o: O;
  board: Board;
  limit: number;
  /** Every seat: its area, and how it stands. */
  all: Standing[];
  /** Tiles that each colour would win the seat to move, from colour 1. */
  gains: number[];
  /** A duel ends after this many more turns if none of them wins a tile. */
  dullLeft: number;
  /** The computer's own number of moves: told once it is over. */
  par: number;
}
export type Move = { colour: number } | { start: number };

const boardOf = (state: State, seat: number): Board => state.boards[state.o.goal === 'duel' ? 0 : seat];
const areaOf = (state: State, seat: number): number => (state.o.goal === 'duel' ? seat + 1 : 1);
const tilesOf = (board: Board, area: number): number => board.owner.reduce((sum, one) => sum + Number(one === area), 0);
const colourOf = (board: Board, area: number): number => (board.homes.length ? board.cells[board.homes[area - 1]] : 0);
const taken = (state: State): number => state.boards[0].owner.filter(Boolean).length;
const dullest = (o: O): number => o.colours * 2;

/** The free tiles that join an area which takes this colour. */
function won(board: Board, size: number, area: number, colour: number): number[] {
  const grid = gridOf(size);
  const seen = new Set<number>();
  const ring = board.owner.flatMap((one, at) => (one === area ? [at] : []));
  while (ring.length) {
    for (const next of grid.near(ring.pop()!)) {
      if (board.owner[next] || board.cells[next] !== colour || seen.has(next)) continue;
      seen.add(next);
      ring.push(next);
    }
  }
  return [...seen];
}

function begin(board: Board, size: number, home: number): void {
  board.homes.push(home);
  const area = board.homes.length;
  board.owner[home] = area;
  for (const at of won(board, size, area, board.cells[home])) board.owner[at] = area;
}

/** Colours a seat may choose. Alone, only those that win tiles: any other would be a move lost by a slip of the finger. */
function choices(state: State, seat: number): number[] {
  const board = boardOf(state, seat);
  const all = Array.from({ length: state.o.colours }, (_, n) => n + 1);
  if (state.o.goal === 'duel') return all.filter((colour) => colour !== colourOf(board, 1) && colour !== colourOf(board, 2));
  const near = new Set(board.owner.flatMap((one, at) => (one ? gridOf(state.o.size).near(at) : [])).filter((at) => !board.owner[at]).map((at) => board.cells[at]));
  return all.filter((colour) => near.has(colour));
}

function deal(o: O, rng: Rng): number[] {
  const cells = Array.from({ length: o.size * o.size }, () => 1 + rng.below(o.colours));
  if (o.goal !== 'duel') return cells;
  // Both sides begin with one tile, each of its own colour.
  const grid = gridOf(o.size);
  const corners = [0, cells.length - 1];
  while (cells[corners[0]] === cells[corners[1]]) cells[corners[1]] = 1 + rng.below(o.colours);
  for (const corner of corners) for (const at of grid.near(corner)) while (cells[at] === cells[corner]) cells[at] = 1 + rng.below(o.colours);
  return cells;
}

/** Changes the colour of a seat's area; how many tiles that won, and whether it was the last of that colour. */
function flood(state: State, seat: number, colour: number): { tiles: number; cleared: boolean } {
  const board = boardOf(state, seat);
  const area = areaOf(state, seat);
  const tiles = won(board, state.o.size, area, colour);
  for (const at of tiles) board.owner[at] = area;
  board.owner.forEach((one, at) => {
    if (one === area) board.cells[at] = colour;
  });
  board.moves++;
  return { tiles: tiles.length, cleared: tiles.length > 0 && !board.cells.some((one, at) => one === colour && !board.owner[at]) };
}

function settle(state: State, seat: number): void {
  const board = state.boards[seat];
  if (board.owner.every(Boolean)) state.done.push(seat);
  // Nobody has to play on who can no longer do as well as the best so far.
  const best = Math.min(...state.done.map((one) => state.boards[one].moves));
  state.boards.forEach((one, n) => {
    if (!state.done.includes(n) && !state.out.includes(n) && ((state.limit && one.moves >= state.limit) || one.moves >= best)) state.out.push(n);
  });
}

export const game = defineGame<typeof options, State, Move, FloodView>({
  options,
  check: (o) => (o.goal === 'duel' && o.start !== 'corner' ? 'A duel begins in the corners.' : null),
  seats: (o) => (o.goal === 'duel' ? [2, 2] : [1, 4]),
  setup(o, seats, ctx) {
    const cells = deal(o, ctx.rng);
    const board: Board = { cells, owner: cells.map(() => 0), homes: [], moves: 0 };
    const state: State = { o, boards: [board], limit: 0, par: 0, done: [], out: [], turn: 0, dull: 0 };
    if (o.goal === 'duel') {
      begin(board, o.size, 0);
      begin(board, o.size, cells.length - 1);
      return state;
    }
    const middle = div(o.size, 2) * (o.size + 1);
    const map = patchesOf(cells, o.size);
    // Where the start is free, the moves are counted from the middle: a good choice does better still.
    state.par = shortest(map, map.of[o.start === 'corner' ? 0 : middle], WIDE.hard).moves;
    state.limit = { plenty: state.par + div(state.par, 3) + 1, fair: state.par + div(state.par, 6) + 1, tight: state.par + 1, open: 0 }[o.spare];
    if (o.start !== 'pick') begin(board, o.size, o.start === 'corner' ? 0 : middle);
    state.boards = Array.from({ length: seats }, () => ({ ...board, cells: [...cells], owner: [...board.owner], homes: [...board.homes] }));
    return state;
  },
  turn(state) {
    if (this.over(state)) return [];
    return state.o.goal === 'duel' ? [state.turn] : state.boards.flatMap((_, seat) => (state.done.includes(seat) || state.out.includes(seat) ? [] : [seat]));
  },
  moves(state, seat) {
    const board = boardOf(state, seat);
    return board.homes.length ? choices(state, seat).map((colour) => ({ colour })) : board.cells.map((_, start) => ({ start }));
  },
  play(state, seat, move, ctx): void | Refusal {
    const duel = state.o.goal === 'duel';
    const board = boardOf(state, seat);
    const only = duel ? undefined : [seat];
    if (!board.homes.length) {
      if (!('start' in move) || !Number.isInteger(move.start) || board.owner[move.start] !== 0) return refuse('start', 'Choose a tile to start from.');
      begin(board, state.o.size, move.start);
      ctx.note('stone', undefined, only);
      return;
    }
    if ('start' in move || !choices(state, seat).includes(move.colour)) return refuse('colour', duel ? 'Your colour and theirs cannot be chosen.' : 'That colour does not touch your area.');
    const { tiles, cleared } = flood(state, seat, move.colour);
    // A clatter of tiles, longer for a larger catch.
    for (let n = 0; n < Math.min(5, 1 + div(tiles, 3)); n++) ctx.note('stone', undefined, only);
    if (cleared) ctx.note('chime', { colour: move.colour }, only);
    if (duel) {
      state.turn = 1 - state.turn;
      state.dull = tiles ? 0 : state.dull + 1;
    } else settle(state, seat);
  },
  over(state) {
    if (state.o.goal === 'duel') {
      const [first, second] = [1, 2].map((area) => tilesOf(state.boards[0], area));
      const all = state.boards[0].cells.length;
      if (Math.max(first, second) * 2 <= all && first + second < all && state.dull < dullest(state.o)) return null;
      const why = state.dull >= dullest(state.o) ? `No tile won in ${state.dull} turns` : first === second ? 'The board is full' : 'More than half of the board';
      return { winners: first === second ? [] : [first > second ? 0 : 1], reason: `${why}: ${Math.max(first, second)} tiles to ${Math.min(first, second)}` };
    }
    if (state.done.length + state.out.length < state.boards.length) return null;
    const race = state.boards.length > 1;
    const needed = `The computer needed ${state.par}`;
    if (!state.done.length) return { winners: [], reason: race ? 'Nobody filled the board in time' : `Out of moves. ${needed}` };
    const scores = state.boards.map((board) => board.moves);
    const best = Math.min(...state.done.map((seat) => scores[seat]));
    const winners = state.done.filter((seat) => scores[seat] === best).sort((a, b) => a - b);
    // The page adds the time to what is said to a player alone.
    const alone = best > state.par ? `${needed}. Filled with ${best} moves` : best === state.par ? `As few as the computer: ${best} moves` : `${needed}. Beaten with ${best} moves`;
    // Whoever is out stands at the same number or more, so the numbers alone do not say who filled it.
    const raced = winners.length < scores.length ? `Filled in ${best} moves, and nobody else could do as well` : `Everyone filled it in ${best} moves`;
    return { winners, scores, reason: race ? raced : alone };
  },
  view(state, seat) {
    const board = boardOf(state, seat ?? 0);
    const duel = state.o.goal === 'duel';
    const mover = duel ? state.turn : (seat ?? 0);
    const seats = duel ? [0, 1] : state.boards.map((_, n) => n);
    const over = this.over(state) !== null;
    return {
      o: state.o, board, limit: state.limit,
      all: seats.map((n) => {
        const open = duel || over || n === (seat ?? 0);
        const tiles = tilesOf(boardOf(state, n), areaOf(state, n));
        return {
          tiles: open ? tiles : tiles - (tiles % state.o.size), moves: boardOf(state, n).moves, colour: open ? colourOf(boardOf(state, n), areaOf(state, n)) : 0,
          state: state.done.includes(n) ? 'done' : state.out.includes(n) ? 'out' : 'on',
        };
      }),
      gains: Array.from({ length: state.o.colours }, (_, n) => (board.homes.length ? won(board, state.o.size, areaOf(state, mover), n + 1).length : 0)),
      dullLeft: dullest(state.o) - state.dull,
      par: over ? state.par : 0,
    };
  },
  bot({ o, board, gains, dullLeft }, { seat, level, rng, moves }) {
    const map = patchesOf(board.cells, o.size);
    if (o.goal === 'duel') {
      const is = new Uint8Array(map.size.length);
      board.owner.forEach((one, at) => (is[map.of[at]] = one));
      const [mine, theirs] = [1, 2].map((area) => ({ colour: colourOf(board, area), tiles: tilesOf(board, area) }));
      const start = { is, colour: [mine.colour, theirs.colour] as [number, number], tiles: [mine.tiles, theirs.tiles] as [number, number], turn: seat as 0 | 1, dull: dullest(o) - dullLeft };
      if (level === 1 && rng.chance(1, 3)) return rng.pick(moves!);
      return { colour: duelMove(map, o.colours, div(board.cells.length, 2), dullest(o), start, { nodes: 8000, depth: level === 3 ? 12 : 1, noise: [60, 30, 0][level - 1] }, rng) };
    }
    if (!board.homes.length) return { start: level === 1 ? rng.below(board.cells.length) : map.of.indexOf(middleOf(map)) };
    if (level === 1) {
      // Whatever looks largest, and now and then anything at all.
      if (rng.chance(1, 5)) return rng.pick(moves!);
      return { colour: gains.indexOf(Math.max(...gains)) + 1 };
    }
    return { colour: shortest(map, map.of[board.homes[0]], level === 2 ? WIDE.medium : WIDE.hard).first };
  },
  // Once someone has finished, nobody wants to watch the rest at leisure.
  pace: (state, _seat, level) => (state.o.goal === 'duel' ? 1100 : state.done.length + state.out.length ? 450 : [2600, 2100, 1700][level - 1]),
  say(before, seat, move) {
    // The list of moves is public, and everyone in a race has the same board.
    if (before.boards.length > 1) return '';
    if ('start' in move) return `from ${gridOf(before.o.size).name(move.start)}`;
    const tiles = won(boardOf(before, seat), before.o.size, areaOf(before, seat), move.colour).length;
    return `${SIGNS[move.colour - 1]} +${tiles}`;
  },
  undo: (o) => (o.goal === 'duel' ? 'ask' : 'solo'),
  apart: (state) => state.o.goal !== 'duel',
  daily: { best: 'lowest' },
});
