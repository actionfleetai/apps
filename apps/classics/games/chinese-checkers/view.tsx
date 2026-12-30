import { Board, Button, defineView, Part, usePick, type PlayProps } from '../../kit/web/index.ts';
import { cornersOf, gridFor, reach, SQUARE, turned } from './board.ts';
import type { Move, State } from './rules.ts';

type Props = PlayProps<State, Move>;
type Step = { from: number; to: number };
type Dot = readonly [number, number];

/** The colour of each seat's marbles, for those who listen. Both skins keep to them. */
const COLOURS = ['blue', 'yellow', 'white', 'red', 'green', 'dark'];
/** From one row of the star to the next, in cells. */
const ROW = Math.sqrt(3) / 2;
/** How far the board goes on beyond the cells of its outermost holes: see art.py. */
const FRAME = 0.25;

const boardOf = ({ o }: State) => gridFor(o.board, o.marbles);
const homeOf = ({ o }: State, seat: number) => cornersOf(o.board, o.seats)[seat]!;

/** A line round three holes, `out` beyond them and round at its corners. */
function around(dots: Dot[], out: number): string {
  const [a, b, c] = dots as [Dot, Dot, Dot];
  const right = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0 ? 1 : -1;
  const side = (from: Dot, to: Dot) => {
    const far = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const [x, y] = [((to[1] - from[1]) / far) * out * right, (-(to[0] - from[0]) / far) * out * right];
    return `${from[0] + x} ${from[1] + y}L${to[0] + x} ${to[1] + y}`;
  };
  const turn = `A${out} ${out} 0 0 ${right > 0 ? 1 : 0} `;
  return `M${side(a, b)}${turn}${side(b, c)}${turn}${side(c, a)}${turn}${side(a, b).split('L')[0]}Z`;
}

function View({ game, moves, play, hint, side, seat, seats, last, over, table }: Props) {
  const { o, cells, paths } = game;
  const board = boardOf(game);
  const star = o.board === 'star';
  const n = reach(o.marbles);
  const cols = star ? 3 * n + 1 : SQUARE;
  const rows = star ? 4 * n * ROW + 1 : SQUARE;
  const near = homeOf(game, side);
  // Your own corner is nearest to you, whichever it is.
  const where = (at: number): Dot => {
    const [a, b] = turned(o.board, board.spots[at]!, near);
    return star ? [a + b / 2 + 1.5 * n, (b + 2 * n) * ROW] : [a, b];
  };
  const mid = (at: number): Dot => {
    const [x, y] = where(at);
    return [x + 0.5, y + 0.5];
  };
  /** The tip of a corner, and the two ends of its last row. */
  const tips = (corner: number): Dot[] => {
    const tip = mid(board.depth[corner]!.indexOf(0));
    // Holes are numbered line by line, so the ends of any row of a corner come first and last.
    const row = board.camps[corner]!.filter((at) => board.depth[corner]![at] === board.rows - 1);
    return [tip, mid(row[0]!), mid(row.at(-1)!)];
  };
  const goal = (homeOf(game, seat ?? side) + board.corners / 2) % board.corners;

  const steps = moves?.filter((move): move is Step => 'from' in move) ?? null;
  const pick = usePick<Step>({ moves: steps, play: (move) => void play(move), hint: hint && 'from' in hint ? hint : null, from: (move) => move.from, to: (move) => move.to });
  // To stop hopping, or to pass.
  const other = moves?.find((move) => !('from' in move));
  const end = other && (
    <Button kind="main" class="end" data-can data-hint={(hint && !('from' in hint)) || undefined} onClick={() => void play(other)}>{'stop' in other ? 'Stop' : 'Pass'}</Button>
  );
  const alone = seats.filter((one) => one.you).length === 1;

  // The marble that has just hopped goes up and comes down again.
  const hop = last?.notes.find((note) => note.kind === 'stone')?.data as Step | undefined;
  const mover = game.hopping ? game.turn : (game.turn + o.seats - 1) % o.seats;
  const line = (path: number[]) => path.map((at) => mid(at).join(' ')).join('L');
  const ratio = (cols + 2 * FRAME) / (rows + 2 * FRAME);
  return (
    <>
      <div class="halma" data-board={o.board} style={{ '--ratio': ratio }}>
        <div class="fitted">
          <Board
            label={star ? 'Star board' : 'Square board'} cols={cols} rows={rows} frame={FRAME} art={star ? (n === 3 ? 'star-small' : 'star') : 'square'} pick={pick}
            cells={cells.map((_, at) => at)} where={(at) => where(at as number)}
            pieces={cells.flatMap((who, at) => (who ? [{
              at, part: `marble-${who}`, label: `${alone && seats[who - 1]?.you ? 'your' : `${seats[who - 1]?.name}’s`} ${COLOURS[who - 1]} marble`,
              class: hop?.to === at ? `hop-${table.n % 2}` : over?.winners.includes(who - 1) ? 'won' : '',
            }] : []))}
            marks={paths.flatMap((path, one) => (path.length > 1 && one === mover ? [{ at: path.at(-1)!, kind: 'last' }] : []))}
            under={
              <>
                {Array.from({ length: o.seats }, (_, one) => <path key={one} class="camp" style={{ fill: `var(--c-seat-${one + 1})` }} d={around(tips(homeOf(game, one)), 0.46)} />)}
                <path class="goal lit" d={around(tips(goal), 0.6)} />
                <path class="goal" style={{ stroke: `var(--c-seat-${(seat ?? side) + 1})` }} d={around(tips(goal), 0.6)} />
                {paths.map((path, one) => path.length > 1 && (
                  <g key={`trail${one}`} class={`trail${one === mover ? '' : ' old'}`}>
                    <path class="lit" d={`M${line(path)}`} />
                    <path d={`M${line(path)}`} />
                    <circle cx={mid(path[0]!)[0]} cy={mid(path[0]!)[1]} r="0.3" />
                  </g>
                ))}
              </>
            }
            spot={(at) => ({ label: board.names[at as number]! })}
          />
          {star && end}
        </div>
      </div>
      {!star && <div class="below">{end}</div>}
    </>
  );
}

/** Whose marbles these are, and how many are home. */
function Extra({ game, of, side }: Props & { of: number }) {
  const { o, cells } = game;
  const board = boardOf(game);
  const goal = (homeOf(game, of) + board.corners / 2) % board.corners;
  const home = board.camps[goal]!.filter((at) => cells[at] === of + 1).length;
  return (
    <>
      <Part name={`marble-${of + 1}`} label={`${COLOURS[of]} marbles`} />
      <span class="home-count" aria-label={`${home} of ${o.marbles} home`}>{home}<i>/{o.marbles}</i></span>
      {o.partners && of !== side && (of - side) % (o.seats / 2) === 0 && <span class="with">Partner</span>}
    </>
  );
}

function status({ game, moves, yourTurn, seats, turn }: Props): string | null {
  if (!yourTurn || !moves) return null;
  const alone = seats.filter((seat) => seat.you).length === 1;
  const name = seats[turn[0]!]?.name;
  if (game.hopping) return alone ? 'Hop on, or stop' : `${name}: hop on, or stop`;
  const [first] = moves;
  if (first && 'pass' in first) return alone ? 'None of your marbles can move' : `${name} cannot move`;
  if (first && 'from' in first) {
    const owner = game.cells[first.from]! - 1;
    if (owner !== turn[0]) return `You are home: help ${seats[owner]?.name}`;
  }
  return !game.paths[turn[0]!]!.length && alone ? 'Tap a marble, then a hole' : null;
}

export default defineView<State, Move>({ View, Extra, status, ends: 1500, hint: true });
