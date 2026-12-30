import type { ComponentChildren } from 'preact';
import { type At, Board, defineView, Part, useKit, usePick, type PlayProps } from '../../kit/web/index.ts';
import { DARK, isKing, sideOf, squaresOf, TAKEN } from './position.ts';
import type { Move, State } from './rules.ts';

type Props = PlayProps<State, Move>;

/** The frame round the board, in cells: as wide as in the picture. */
const FRAME = 0.32;
const SIDES = ['dark', 'light'] as const;
const partOf = (piece: number) => `${SIDES[sideOf(piece)]}-${isKing(piece) ? 'king' : 'man'}`;
const mustJump = ({ o, cells }: State, moves: Move[] | null): boolean => o.take !== 'free' && !!moves?.length && moves.every((move) => jumps(o, cells, move));

/** Whether a move is a jump: it passes over a piece. */
function jumps(o: State['o'], cells: number[], { from, to }: Move): boolean {
  const { next, row, col } = squaresOf(o.size, o.corner as 'left' | 'right');
  const way = (row[to]! > row[from]! ? 2 : 0) + (col[to]! > col[from]! ? 1 : 0);
  for (let at = next[from * 4 + way]!; at && at !== to; at = next[at * 4 + way]!) if (cells[at]) return true;
  return false;
}

function View({ game, moves, play, side, hint, yourTurn, table }: Props) {
  const { o, cells, last } = game;
  const { count, col, row } = squaresOf(o.size, o.corner as 'left' | 'right');
  const kit = useKit();
  const pick = usePick<Move>({ moves, play, hint, from: (move) => move.from, to: (move) => move.to });
  const must = mustJump(game, moves);
  const squares = Array.from({ length: count }, (_, n) => n + 1);
  // The other squares are places too: the arrow keys go one square at a time, and a tap there gets an answer.
  const dark = new Set(squares.map((at) => row[at]! * o.size + col[at]!));
  const idle = Array.from({ length: o.size * o.size }, (_, n) => n).filter((n) => !dark.has(n)).map((n) => `idle-${n}`);
  const flip = side === DARK;
  const where = (at: At): [number, number] => {
    if (typeof at === 'number') return [col[at]!, row[at]!];
    const n = Number(at.slice(5));
    return [n % o.size, Math.floor(n / o.size)];
  };
  const mid = (at: number) => [col[at]! + 0.5, row[at]! + 0.5] as const;
  // Taken pieces that still lie there are in nobody's way where kings go one step: there they are gone at once.
  const there = (piece: number) => piece > 0 && (o.flying || !(piece & TAKEN));
  const landed = last?.path.at(-1);
  /** Why a tap there does nothing, for a player who does not know the rules yet. */
  const refused = (at: At): string | null => {
    if (typeof at !== 'number') return pick.picked === null ? null : 'Only the dark squares are used';
    if (pick.sources.has(at)) return null;
    const own = there(cells[at]!) && sideOf(cells[at]!) === game.turn;
    if (!own && pick.picked === null) return null;
    if (game.chain) return own ? 'Go on with the piece that jumped' : 'Jump again, to a square with a dot';
    if (must) return own ? `You must jump${o.take === 'most' ? ' the way that takes the most' : pick.sources.size > 1 ? ' with a ringed piece' : ', and only one piece can'}` : 'You must jump when you can';
    if (own) return 'That piece cannot move';
    if (!isKing(cells[pick.picked as number]!)) return 'A man steps one square diagonally forwards';
    return o.flying ? 'A king goes diagonally, as far as the way is clear' : 'A king steps one square diagonally';
  };
  return (
    <>
      <Board
        label="Checkers board" cols={o.size} rows={o.size} frame={FRAME} flip={flip} pick={pick} art={o.size === 8 ? 'board' : `board-${o.size}`}
        class={`${o.corner === 'right' ? 'mirrored' : ''} ${o.size > 8 ? 'large' : ''}`}
        cells={[...squares, ...idle]} where={where}
        pieces={squares.flatMap((at) => {
          const piece = cells[at]!;
          if (!there(piece)) return [];
          const hop = at === landed && last!.taken.length > 0 ? `hop-${last!.path.length % 2}` : '';
          return [{
            at, part: partOf(piece), label: `${SIDES[sideOf(piece)]} ${isKing(piece) ? 'king' : 'man'}${piece & TAKEN ? ', taken' : ''}`,
            class: piece & TAKEN ? 'taken' : hop,
          }];
        })}
        marks={[
          ...(last?.path ?? []).map((at) => ({ at, kind: 'last' })),
          ...(must ? [...pick.sources].filter((at) => at !== pick.picked).map((at) => ({ at, kind: 'must' })) : []),
        ]}
        under={<Numbers squares={squares.filter((at) => !there(cells[at]!))} at={(n) => [col[n]!, row[n]!]} flip={flip} />}
        over={last?.taken.filter((at) => !there(cells[at]!) && !pick.targets.has(at)).map((at) => {
          const [x, y] = mid(at);
          return <path key={at} class="was" d={`M${x - 0.13} ${y - 0.13}l.26 .26m0 -.26l-.26 .26`} />;
        })}
        spot={(at) => ({ label: typeof at === 'number' ? `square ${at}` : 'not used' })}
        onTap={(at) => {
          const why = yourTurn ? refused(at) : null;
          if (why) kit.say(why);
        }}
      />
      <Written log={table.log} />
    </>
  );
}

/** The numbers that moves are written with, in a corner of each empty dark square: a piece would hide half of it. */
function Numbers({ squares, at, flip }: { squares: number[]; at(n: number): readonly [number, number]; flip: boolean }) {
  return (
    <g class="numbers">
      {squares.map((n) => {
        const [x, y] = at(n);
        // Always the corner at the top left, as the player sees it.
        const [tx, ty] = flip ? [x + 0.93, y + 0.86] : [x + 0.07, y + 0.14];
        return <text key={n} x={tx} y={ty} transform={flip ? `rotate(180 ${tx} ${ty})` : undefined}>{n}</text>;
      })}
    </g>
  );
}

/** The last turns in a line, on a tall screen. A chain is one of them, so they are counted here and not by the kit. */
function Written({ log }: { log: Props['table']['log'] }) {
  const lines: ComponentChildren[] = [];
  for (let n = Math.max(0, log.length - 5); n < log.length; n++) lines.push(<li key={n}><i class={`pip ${SIDES[log[n]!.seat]}`} />{log[n]!.text}</li>);
  return <ol class="lately" aria-label="The last moves" aria-hidden={!log.length}>{lines}</ol>;
}

/** What a side has left on the board. */
function Extra({ game, of }: Props & { of: number }) {
  const left = game.cells.filter((piece) => piece && !(piece & TAKEN) && sideOf(piece) === of);
  const kings = left.filter(isKing).length, men = left.length - kings;
  return (
    <>
      <span class="colour">{of ? 'Light' : 'Dark'}</span>
      <span class="left" role="img" aria-label={`${men} ${men === 1 ? 'man' : 'men'}, ${kings} ${kings === 1 ? 'king' : 'kings'}`}>
        {(men > 0 || !kings) && <><Part name={`${SIDES[of]}-man`} /><b>{men}</b></>}
        {kings > 0 && <><Part name={`${SIDES[of]}-king`} /><b>{kings}</b></>}
      </span>
    </>
  );
}

function status({ game, moves, yourTurn, seats, turn }: Props): string | null {
  if (!yourTurn) return null;
  const alone = seats.filter((seat) => seat.you).length === 1;
  const who = seats[turn[0]!]?.name;
  if (game.chain) return alone ? 'Jump again' : `${who} jumps again`;
  if (mustJump(game, moves)) return alone ? 'You must jump' : `${who} must jump`;
  return null;
}

export default defineView<State, Move>({ View, Extra, status, ends: 1300, hint: true, sides: ['Dark', 'Light'] });
