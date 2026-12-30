// Block Fit: shapes go on a board and never move again. Full rows and columns
// clear, and it ends when none of the shapes on offer has a place left.
import { choice, defineGame, flag, gridOf, puzzleGame, refuse, rngOver, seeded, type Boards, type Result, type Rng, type Values } from '../../kit/rules/index.ts';
import { think } from './think.ts';
import { bitsOf, clearPoints, fits, fitsSomewhere, FORMS, fullAreas, lay, placesFor, sweep, TURNS, type Bits, type Shape } from './shapes.ts';

const options = {
  size: choice('Board', [[8, '8 × 8'], [9, '9 × 9'], [10, '10 × 10']], 8),
  squares: flag('Squares clear too', false, 'The nine 3 × 3 squares of a 9 × 9 board clear when they are full, just as lines do.'),
  offer: choice('On offer', [[3, 'Three shapes'], [1, 'One shape']], 3, 'Three: place them in any order, then three more come. One: you also see the next.'),
  turning: flag('Turning', false, 'Turn a shape before you place it.'),
  fit: choice('New shapes', [['any', 'Any'], ['one', 'One fits'], ['all', 'All fit']], 'one', 'What is promised when three new ones come: nothing, room for one of them, or room for all if you find the order. In a race, a board without room then gets others.'),
  largest: choice('Largest shape', [[4, 'Four squares'], [5, 'Five squares']], 5),
  box: choice('In the box', [[40, '40 shapes'], [100, '100 shapes'], [1000, '1000 shapes']], 1000, 'Alone, you win by placing every one. In a race the points decide.'),
};
export type Options = Values<typeof options>;

export interface Piece {
  /** The first shape out of the box is 1. */
  n: number;
  form: string;
  /** How it lies: which of `TURNS[form]`. */
  turn: number;
}
export interface Laid extends Piece {
  /** The square of the board under its top left corner. */
  at: number;
}
export interface Tray {
  o: Options;
  /** Row by row: the number of the shape there, or 0. */
  cells: number[];
  /** The shapes of which something is left on the board. */
  laid: Laid[];
  offer: (Piece | null)[];
  /** With one on offer: the one after it. */
  next: Piece | null;
  /** How many came out of the box. */
  dealt: number;
  placed: number;
  score: number;
  /** How many shapes in a row have cleared something. */
  run: number;
}
export interface Action {
  /** Which of those on offer. */
  slot: number;
  /** The square of the board for its top left corner. */
  at: number;
  /** How it lies, where turning is allowed. */
  turn?: number;
}
/** What was cleared, and the board as it was just before. */
export interface Cleared {
  areas: number[][];
  cells: number[];
  laid: Laid[];
  points: number;
  run: number;
  /** Nothing is left on the board. */
  bare: boolean;
}

export const shapeOf = ({ form, turn }: { form: string; turn: number }): Shape => TURNS[form]![turn]!;
/** How a shape may be put down: as it lies, or any way round. */
export const waysOf = (o: Options, piece: Piece): number[] => (o.turning ? TURNS[piece.form]!.map((_, turn) => turn) : [piece.turn]);
export const hasRoom = (tray: Tray, piece: Piece, bits = bitsOf(tray.cells, tray.o.size)): boolean => waysOf(tray.o, piece).some((turn) => fitsSomewhere(bits, TURNS[piece.form]![turn]!));

// ---------- out of the box ----------

const drawn = (o: Options): string[] => Object.keys(FORMS).filter((form) => TURNS[form]![0]!.squares.length <= o.largest).flatMap((form) => Array<string>(FORMS[form]!.often).fill(form));

/** Whether all of them can be placed one after another. The count bounds a search that finds nothing. */
function allFit(o: Options, board: Bits, pieces: Piece[], count = { left: 1500 }): boolean {
  if (!pieces.length) return true;
  for (const piece of pieces) {
    const rest = pieces.filter((one) => one !== piece);
    for (const turn of waysOf(o, piece)) {
      const shape = TURNS[piece.form]![turn]!;
      for (const at of placesFor(board, shape)) {
        if (count.left-- <= 0) return false;
        const next = lay(board, shape, at);
        sweep(next, o.squares);
        if (allFit(o, next, rest, count)) return true;
      }
    }
  }
  return false;
}

function deal(tray: Tray, count: number, rng: Rng): Piece[] {
  const { o } = tray;
  // Four numbers for every offer, however often it is drawn again for one that
  // fits: in a race the offer after it is then the same for all again.
  const own = rngOver(seeded(rng.next(), rng.next(), rng.next(), rng.next()));
  const forms = drawn(o);
  const board = bitsOf(tray.cells, o.size);
  const many = Math.min(count, o.box - tray.dealt);
  const take = (form: string, k: number): Piece => ({ n: tray.dealt + k + 1, form, turn: own.below(TURNS[form]!.length) });
  let pieces: Piece[] = [];
  for (let tries = 0; tries < 24; tries++) {
    pieces = Array.from({ length: many }, (_, k) => take(own.pick(forms), k));
    if (o.fit === 'any' || (o.fit === 'one' ? pieces.some((piece) => hasRoom(tray, piece, board)) : allFit(o, board, pieces))) break;
    // No row is ever full, so there is always room for a dot in each.
    if (tries === 23) pieces = pieces.map((piece, k) => (o.fit === 'all' || k === 0 ? take('dot', k) : piece));
  }
  tray.dealt += many;
  return pieces;
}

// ---------- the game ----------

function actions(tray: Tray): Action[] {
  const board = bitsOf(tray.cells, tray.o.size);
  return tray.offer.flatMap((piece, slot) =>
    piece ? waysOf(tray.o, piece).flatMap((turn) => placesFor(board, TURNS[piece.form]![turn]!).map((at): Action => ({ slot, at, ...(tray.o.turning && { turn }) }))) : [],
  );
}

const base = puzzleGame<typeof options, Tray, Action, Tray>({
  options,
  together: false,
  make(o, rng) {
    const tray: Tray = { o: { size: o.size, squares: o.squares, offer: o.offer, turning: o.turning, fit: o.fit, largest: o.largest, box: o.box }, cells: Array(o.size * o.size).fill(0), laid: [], offer: [], next: null, dealt: 0, placed: 0, score: 0, run: 0 };
    tray.offer = deal(tray, o.offer, rng);
    if (o.offer === 1) tray.next = deal(tray, 1, rng)[0]!;
    return tray;
  },
  act(tray, action, ctx) {
    const { size, squares, turning } = tray.o;
    const piece = Number.isInteger(action?.slot) ? tray.offer[action.slot] : undefined;
    if (!piece) return refuse('shape', 'That shape is not on offer.');
    if (turning ? !TURNS[piece.form]![action.turn!] || !Number.isInteger(action.turn) : action.turn !== undefined) return refuse('turn', turning ? 'Say how it lies.' : 'Shapes stay as they are.');
    const laid: Laid = { ...piece, turn: action.turn ?? piece.turn, at: action.at };
    const shape = shapeOf(laid);
    if (!Number.isInteger(action.at) || action.at < 0 || !fits(bitsOf(tray.cells, size), shape, action.at % size, (action.at - (action.at % size)) / size)) return refuse('room', 'It does not fit there.');

    for (const [x, y] of shape.squares) tray.cells[action.at + y * size + x] = piece.n;
    tray.laid.push(laid);
    tray.offer[action.slot] = null;
    tray.placed++;
    tray.score += shape.squares.length;
    ctx.note('place', { n: piece.n });

    const areas = fullAreas(bitsOf(tray.cells, size), squares);
    tray.run = areas.length ? tray.run + 1 : 0;
    if (areas.length) {
      const was = { cells: [...tray.cells], laid: [...tray.laid] };
      for (const cell of areas.flat()) tray.cells[cell] = 0;
      tray.laid = tray.laid.filter(({ n }) => tray.cells.includes(n));
      const bare = !tray.laid.length;
      const points = clearPoints(areas.length, tray.run, bare);
      tray.score += points;
      ctx.note('score', { areas, ...was, points: points + shape.squares.length, run: tray.run, bare } satisfies Cleared);
      if (areas.length > 1 || tray.run > 1) ctx.note('chime');
    }
    if (tray.o.offer === 1) {
      tray.offer = [tray.next];
      tray.next = tray.next && tray.dealt < tray.o.box ? deal(tray, 1, ctx.rng)[0]! : null;
    } else if (tray.offer.every((one) => !one) && tray.dealt < tray.o.box) tray.offer = deal(tray, 3, ctx.rng);
  },
  actions,
  state(tray) {
    if (tray.placed === tray.o.box) return 'solved';
    const board = bitsOf(tray.cells, tray.o.size);
    return tray.offer.some((piece) => piece && hasRoom(tray, piece, board)) ? null : 'stuck';
  },
  view: (tray) => tray,
  progress: (tray) => ({ done: tray.placed, of: tray.o.box }),
  score: (tray) => tray.score,
  next: (tray, { level, rng }) => think(tray, level, rng),
  pace: (_, level) => [4600, 3400, 2500][level - 1]!,
  say(before, { slot, at, turn }) {
    const piece = before.offer[slot]!;
    const board = lay(bitsOf(before.cells, before.o.size), TURNS[piece.form]![turn ?? piece.turn]!, at);
    const areas = sweep(board, before.o.squares);
    return `${FORMS[piece.form]!.name} ${gridOf(before.o.size).name(at)}${areas ? `, clears ${areas}` : ''}`;
  },
  daily: { options: { box: 40 }, best: 'highest' },
});

export const game = defineGame({
  ...base,
  // Everyone has a board of their own: one board for all would leave a shape held by two.
  options: { ...options, way: choice('Play', [['race', 'Race']], 'race', 'With others: the same shapes come to all, each on their own board.') },
  check: (o) =>
    o.squares && o.size !== 9 ? '3 × 3 squares need the 9 × 9 board.'
    : o.offer === 1 && o.fit !== 'any' ? 'With one shape on offer that always fits, it would hardly ever end. Set New shapes to Any.'
    : null,
  // Whoever is out waits for the points of the others, so the computer players then hurry.
  pace: (state, seat, level) => (state.out.length || state.done.length ? 450 : base.pace!(state, seat, level)),
  over(state: Boards<Tray>): Result | null {
    const scores = state.boards.map(({ score }) => score);
    const { placed } = state.boards[0]!;
    if (state.seats === 1) return state.done.length ? { winners: [0], reason: 'Every shape is placed', scores } : state.out.length ? { winners: [], reason: `No room left, after ${placed} ${placed === 1 ? 'shape' : 'shapes'}`, scores } : null;
    const playing = scores.flatMap((_, seat) => (state.done.includes(seat) || state.out.includes(seat) ? [] : [seat]));
    const best = Math.max(...scores);
    // Points are never lost: once the last one playing is ahead, it is decided.
    if (playing.length > 1 || (playing.length === 1 && scores.filter((score) => score === best).length + Number(scores[playing[0]!] !== best) > 1)) return null;
    return { winners: scores.flatMap((score, seat) => (score === best ? [seat] : [])), reason: 'Most points', scores };
  },
});
