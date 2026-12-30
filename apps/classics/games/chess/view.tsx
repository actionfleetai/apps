import { type At, Board, defineView, Lately, Tray, useKit, usePick, type PlayProps } from '../../kit/web/index.ts';
import type { Letter, Move, State } from './rules.ts';

type Props = PlayProps<State, Move>;

const COLOURS = ['White', 'Black'];
const KINDS = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' } as const;
const WORTH: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
/** How tall the pieces are, in cells. */
const TALL = 1.3;
const FRAME = 0.32;

const kindOf = (piece: string) => piece.toLowerCase() as Letter | 'p';
const sideOf = (piece: string) => (piece === piece.toLowerCase() ? 1 : 0);
const partOf = (piece: string) => `${sideOf(piece) ? 'black' : 'white'}-${KINDS[kindOf(piece)]}`;

/** The cells a king must reach: the middle ones, or the far row. As a box, in cells. */
function goalOf({ goal, size }: State['o']): { x: number; y: number; w: number; h: number } | null {
  if (goal === 'race') return { x: 0, y: 0, w: size, h: 1 };
  if (goal !== 'hill') return null;
  const w = size % 2 ? 1 : 2;
  return { x: (size - w) / 2, y: (size - w) / 2, w, h: w };
}

/** A pawn that leaves its column takes, though the cell may be empty: in passing. */
const takes = ({ cells, o }: State, { from, to }: Move) => cells[to] !== '' || (kindOf(cells[from]!) === 'p' && (from - to) % o.size !== 0);

const LINES = { r: [[0, 1], [1, 0], [0, -1], [-1, 0]], b: [[1, 1], [1, -1], [-1, 1], [-1, -1]] };
const ROUND = [...LINES.r, ...LINES.b];
const JUMPS = [[1, 2], [2, 1], [1, -2], [2, -1], [-1, 2], [-2, 1], [-1, -2], [-2, -1]];

/** Why a piece of the player to move has no move at all. */
function why(game: State, moves: Move[], at: number): string {
  const { cells, check, o: { size, goal } } = game;
  const kind = kindOf(cells[at]!);
  const side = sideOf(cells[at]!);
  const ahead = side ? 1 : -1;
  const steps = kind === 'p' ? [[0, ahead], [1, ahead], [-1, ahead]] : kind === 'n' ? JUMPS : kind === 'r' || kind === 'b' ? LINES[kind] : ROUND;
  const free = steps.some(([dx, dy]) => {
    const x = (at % size) + dx!, y = Math.floor(at / size) + dy!;
    if (x < 0 || y < 0 || x >= size || y >= size) return false;
    const there = cells[y * size + x]!;
    return kind === 'p' && !dx ? !there : there ? sideOf(there) !== side : kind !== 'p';
  });
  if (goal === 'give' && moves.some((move) => takes(game, move))) return 'You must take with another piece';
  if (!free) return `This ${KINDS[kind]} is blocked`;
  if (goal === 'race') return `This ${KINDS[kind]} would put a king in check`;
  if (kind === 'k') return 'Your king has no safe square';
  return check >= 0 ? `This ${KINDS[kind]} cannot save your king` : `This ${KINDS[kind]} must shield your king`;
}

function View({ game, moves, play, side, hint }: Props) {
  const { size, goal } = game.o;
  const kit = useKit();
  // In the king race both players look the same way: up the board.
  const flip = side === 1 && goal !== 'race';
  // Not once the game is over or paused.
  const point = moves && hint;
  const pick = usePick<Move>({
    moves, play, hint: point, from: (move) => move.from, to: (move) => move.to,
    face: ({ as = 'q' }) => ({ part: partOf(game.turn ? as : as.toUpperCase()), label: KINDS[as] }),
  });
  const tapped = (at: At) => {
    const piece = game.cells[at as number]!;
    if (moves && piece && sideOf(piece) === game.turn && !pick.sources.has(at)) kit.say(why(game, moves, at as number));
  };
  const name = (cell: number) => `${'abcdefgh'[cell % size]}${size - Math.floor(cell / size)}`;
  const target = goalOf(game.o);
  // A beaten king falls towards the middle, or he would lie off the screen.
  const fall = game.end === null ? '' : (game.check % size < size / 2) !== flip ? 'fallen' : 'fallen leftward';
  // Those nearer to you stand in front.
  const cells = game.cells.map((_, cell) => (flip ? size * size - 1 - cell : cell));
  const edge = (n: number, text: string, x: number, y: number) => (
    <text key={`${n}${text}`} x={x} y={y} transform={flip ? `rotate(180 ${x} ${y})` : undefined}>{text}</text>
  );
  return (
    <>
      <Board
        label="Chess board" cols={size} rows={size} frame={FRAME} flip={flip} art={size === 8 ? 'board' : `board-${size}`} pick={pick}
        pieces={cells.flatMap((at) => {
          const piece = game.cells[at]!;
          return piece ? [{ at, part: partOf(piece), label: `${sideOf(piece) ? 'black' : 'white'} ${KINDS[kindOf(piece)]}`, size: [1, TALL] as const, stand: true, class: `${sideOf(piece) ? 'dark' : ''} ${at === game.check ? fall : ''}` }] : [];
        })}
        marks={[
          ...(game.last ? [{ at: game.last.from, kind: 'last' }, { at: game.last.to, kind: 'last' }] : []),
          ...(game.check >= 0 ? [{ at: game.check, kind: 'check' }] : []),
        ]}
        under={
          <>
            {target && <rect class="goal" x={target.x + 0.05} y={target.y + 0.05} width={target.w - 0.1} height={target.h - 0.1} rx="0.12" />}
            <g class="names">
              {Array.from({ length: size }, (_, n) => [edge(n, 'abcdefgh'[n]!, n + 0.5, flip ? -FRAME / 2 : size + FRAME / 2), edge(n, String(size - n), flip ? size + FRAME / 2 : -FRAME / 2, n + 0.5)])}
            </g>
          </>
        }
        arrow
        spot={(cell) => ({ label: name(cell as number) })}
        onTap={tapped}
      />
      <Lately />
    </>
  );
}

/** What a player has taken, how far ahead that puts them, and how near they are to another goal. */
function Extra({ game, of }: Props & { of: number }) {
  const { goal } = game.o;
  const left = (side: number) => game.cells.filter((piece) => piece && sideOf(piece) === side);
  const worth = (side: number) => left(side).reduce((sum, piece) => sum + WORTH[kindOf(piece)]!, 0);
  const lead = worth(of) - worth(1 - of);
  const took = [...'pnbrqk'].flatMap((kind) => game.taken[of]!.filter((piece) => kindOf(piece) === kind));
  const counts = [...new Set(took)].map((piece) => `${took.filter((one) => one === piece).length} ${KINDS[kindOf(piece)]}`);
  return (
    <>
      <span class="colour">{COLOURS[of]}</span>
      {goal === 'checks' && (
        <span class="given" role="img" aria-label={`${game.checks[of]} of 3 checks given`}>
          {[0, 1, 2].map((n) => <i key={n} data-on={n < game.checks[of]! || undefined}>+</i>)}
        </span>
      )}
      {goal === 'give' && <b>{left(of).length} left</b>}
      {goal !== 'give' && lead > 0 && <b>+{lead}</b>}
      {goal !== 'give' && took.length > 0 && <Tray parts={took.map(partOf)} label={`Took ${counts.join(', ')}`} />}
    </>
  );
}

function status({ game, moves, yourTurn, seats }: Props): string | null {
  if (!yourTurn || !moves) return null;
  const alone = seats.filter((seat) => seat.you).length === 1;
  const who = COLOURS[game.turn];
  if (game.check >= 0) return alone ? 'You are in check' : `${who} is in check`;
  if (game.o.goal === 'give' && moves.every((move) => takes(game, move))) return alone ? 'You must take' : `${who} must take`;
  if (game.o.goal === 'race' && game.turn === 1 && game.cells.indexOf('K') < game.o.size) return 'White is home: one last move to draw level';
  return alone ? null : `${who} to play`;
}

export default defineView<State, Move>({ View, Extra, status, ends: 1500, hint: true, pairs: true, sides: COLOURS });
