import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { type At, Board, Button, defineView, Part, usePick, type PlayProps } from '../../kit/web/index.ts';
import type { Move, State } from './rules.ts';

type Props = PlayProps<State, Move>;
type Point = readonly [number, number];

const STONES = ['', 'dark', 'light'] as const;
const NAMES = ['', 'Dark', 'Light'] as const;
/** The rows of six-sided cells 1 wide are this far apart; each cell is 1 / HIGH high. */
const HIGH = Math.sqrt(3) / 2;
const TIP = 0.5 / HIGH;
/** What art.py draws beyond the middle of the outer cells: at the sides, and at a corner that is cut off. */
const FRAME = 0.96, CORNER = { rhombus: 0.92, triangle: 1 };
/** The way out over each side, in the order of `Shape.sides`. */
const OUT: Record<string, Point[]> = {
  rhombus: [[0, -1], [0, 1], [-HIGH, 0.5], [HIGH, -0.5]],
  triangle: [[0, 1], [-HIGH, -0.5], [HIGH, -0.5]],
};

const stoneOf = (game: State, seat: number) => (seat === game.dark ? 1 : 2);
const count = (game: State) => game.cells.filter(Boolean).length;

/** Column and row of a cell, by its number. */
function placeOf({ size, board }: State['o'], cell: number): Point {
  if (board === 'rhombus') return [cell % size, Math.floor(cell / size)];
  let row = 0;
  while (cell >= size - row) cell -= size - row++;
  return [cell, row];
}

/** Where everything is. `tall`: the rhombus stands on end, across and down exchanged, picture and all. */
function planOf(o: State['o'], tall: boolean) {
  const { size, board } = o;
  const last = size - 1;
  const three = board === 'triangle';
  const turned = (x: number, y: number): Point => (tall ? [y, x] : [x, y]);
  /** The middle of a cell. */
  const middle = (cell: number, side = -1, out = 0): Point => {
    const [col, row] = placeOf(o, cell);
    const [x, y] = OUT[board]![side] ?? [0, 0];
    return turned(col + row / 2 + 0.5 + x * out, (three ? last - row : row) * HIGH + TIP + y * out);
  };
  const [cols, rows] = turned(three ? size : 1.5 * last + 1, HIGH * last + 2 * TIP);
  const edge = FRAME - TIP;
  const [side, top] = turned(three ? (FRAME + CORNER.triangle) / 2 / HIGH - 0.5 : CORNER.rhombus - 0.5, three ? CORNER.triangle - TIP : edge);
  const box = turned(1, 2 * TIP);
  return { cols, rows, box, middle, frame: [top, side, three ? edge : top, side] as const, where: (cell: number) => [middle(cell)[0] - box[0] / 2, middle(cell)[1] - box[1] / 2] as const };
}

function View({ game, moves, play, hint, turn }: Props) {
  const { size, board, swap } = game.o;
  const room = useRef<HTMLDivElement>(null);
  const [high, setHigh] = useState(innerHeight > innerWidth);
  useLayoutEffect(() => {
    const look = () => setHigh(room.current!.clientHeight > room.current!.clientWidth);
    look();
    const watch = new ResizeObserver(look);
    watch.observe(room.current!);
    return () => watch.disconnect();
  }, []);
  const tall = high && board === 'rhombus';
  const { cols, rows, box, middle, frame, where } = planOf(game.o, tall);
  const pick = usePick<Move>({ moves, play, hint, to: (move) => ('at' in move ? move.at : 'swap') });
  const mayTake = pick.can('swap');
  // A second tap by accident, right after the stone was set, is not an answer to it.
  const settled = useRef(0);
  useEffect(() => void (settled.current = performance.now() + 600), [game.last]);
  /** On a stone: takes it over where that may be done, or lets the rules say why not. */
  const onStone = (at: At) => {
    if (!moves || performance.now() < settled.current) return;
    if (mayTake) pick.tap('swap');
    else void play({ at: at as number });
  };
  const name = (cell: number) => {
    const [col, row] = placeOf(game.o, cell);
    return `${'abcdefghijklm'[col]}${row + 1}`;
  };
  const chain = new Set(game.won?.ways.flat());
  const goals = board === 'triangle' ? [0, 1, 2] : game.cells[game.won?.ways[0]![0] ?? 0] === 1 ? [0, 1] : [2, 3];
  // Drawn from where its ways meet, out to each side.
  const lines = game.won?.ways.map((way, n) => [middle(way[0]!, goals[n], 0.62), ...way.map((cell) => middle(cell))].reverse().join(' '));
  const along = Array.from({ length: size }, (_, n) => n);
  const text = (words: string | number, [x, y]: Point) => <text key={words} x={x} y={y}>{words}</text>;
  const firstOf = (row: number) => game.cells.findIndex((_, cell) => placeOf(game.o, cell)[0] === 0 && placeOf(game.o, cell)[1] === row);
  return (
    <div class="room" ref={room} style={{ '--ratio': (rows + frame[0] + frame[2]) / (cols + frame[1] + frame[3]) }} data-tall={tall || undefined} data-three={board === 'triangle' || undefined} data-plays={moves ? STONES[stoneOf(game, turn[0]!)] : undefined}>
      <Board
        label={board === 'triangle' ? 'Y board' : 'Hex board'} cols={cols} rows={rows} frame={frame} art={`${board === 'triangle' ? 'y' : 'hex'}-${size}`} pick={pick} onTap={onStone} can={(at) => mayTake && at === game.last}
        cells={game.cells.map((_, cell) => cell)} where={(at) => where(at as number)}
        pieces={game.cells.flatMap((stone, at) => (stone ? [{ at, id: at, part: STONES[stone], label: `${STONES[stone]} stone`, dx: (box[0] - 1) / 2, dy: (box[1] - 1) / 2, class: game.won ? (chain.has(at) ? 'chain' : 'rest') : '' }] : []))}
        marks={game.last >= 0 && !game.won ? [{ at: game.last, kind: 'last' }] : []}
        spot={(at) => ({ label: name(at as number), size: box, content: <i class="six" /> })}
        under={
          <g class="names">
            {along.map((n) => text('abcdefghijklm'[n]!, middle(n, 0, FRAME + 0.3)))}
            {along.map((n) => text(n + 1, [middle(firstOf(n))[0] - (FRAME + 0.3) / HIGH, middle(firstOf(n))[1]]))}
          </g>
        }
        over={lines && ['way under', 'way'].map((look) => lines.map((points, n) => <polyline key={look + n} class={look} pathLength="1" points={points} />))}
      />
      <p class="again" aria-hidden="true">Tap again to put it there</p>
      {mayTake && <Button kind="main" class="swap" data-can data-hinted={pick.hinted.has('swap') || undefined} onClick={() => pick.tap('swap')}>Take the dark stone</Button>}
      {swap && game.swapped && count(game) === 1 && <p class="swap told">The sides are swapped</p>}
    </div>
  );
}

function Extra({ game, of }: Props & { of: number }) {
  const stone = stoneOf(game, of);
  return (
    <span class="plays" key={stone}>
      <Part name={STONES[stone]} />
      {NAMES[stone]}
    </span>
  );
}

function status({ game, moves, yourTurn, seats, turn }: Props): string | null {
  if (!yourTurn || !moves) return null;
  const who = seats.filter((seat) => seat.you).length === 1 ? null : seats[turn[0]!]?.name;
  const stone = stoneOf(game, turn[0]!);
  if (moves.some((move) => 'swap' in move)) return 'Take the dark stone, or play a light one';
  if (game.swapped && count(game) === 1) return `${who ? `${who} is` : 'You are'} ${NAMES[stone]} now`;
  const sides = game.o.board === 'triangle' ? 'all three sides' : `the ${STONES[stone]} sides`;
  return `${who ?? 'Your turn'}: ${game.o.lose ? 'do not join' : 'join'} ${sides}`;
}

export default defineView<State, Move>({ View, Extra, status, ends: 1900, hint: true, sides: ['Dark', 'Light'] });
