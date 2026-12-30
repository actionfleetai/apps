import { useState } from 'preact/hooks';
import { Board, defineView, Lately, Part, useKit, usePick, type At, type PlayProps } from '../../kit/web/index.ts';
import { fromOf, Position, squareOf } from './position.ts';
import type { Move, State } from './rules.ts';

type Props = PlayProps<State, Move>;

const KINDS: Record<string, string> = { k: 'general', a: 'adviser', e: 'elephant', h: 'horse', r: 'rook', c: 'cannon', p: 'soldier' };
/** How each goes, for those who do not read the signs yet. */
const WAYS: Record<string, string> = {
  general: 'one step along a line, in the palace', adviser: 'one step slantwise, in the palace', elephant: 'two steps slantwise, never over the river',
  horse: 'one step straight, then one slantwise', rook: 'straight, as far as the way is clear', cannon: 'like a rook, but jumps one piece to take', soldier: 'one step forward',
};
/** How much of the board's picture is frame: top, right, bottom, left. */
const FRAME = [0.34, 0.1, 0.34, 0.1] as const;

const sideOf = (piece: string) => (piece === piece.toLowerCase() ? 1 : 0);
const colour = (side: number) => (side ? 'black' : 'red');
const kindOf = (piece: string) => KINDS[piece.toLowerCase()]!;
const partOf = (piece: string) => `${colour(sideOf(piece))}-${kindOf(piece)}`;
/** The crossing in the middle of a cell. */
const spotOf = (cell: number): [number, number] => [(cell % 9) + 0.5, Math.floor(cell / 9) + 0.5];

/** The points that keep the horse or the elephant on `at` from going on. */
function blocked(cells: string[], at: number): number[] {
  const kind = kindOf(cells[at]!);
  const steps = kind === 'horse' ? [[0, -1], [1, 0], [0, 1], [-1, 0]] : kind === 'elephant' ? [[-1, -1], [1, -1], [-1, 1], [1, 1]] : [];
  const [col, row] = [at % 9, Math.floor(at / 9)];
  return steps.flatMap(([dx, dy]) => {
    const [x, y] = [col + dx!, row + dy!];
    // Only where it could have gone on: not off the board, nor over the river.
    const [far, on] = [col + 2 * dx!, row + 2 * dy!];
    if (far < 0 || far > 8 || on < 0 || on > 9 || (kind === 'elephant' && row < 5 !== on < 5)) return [];
    return cells[y * 9 + x] ? [y * 9 + x] : [];
  });
}

/** Why the piece on `at` cannot be moved. */
function stuck({ seen, cells, check }: State, at: number): string {
  const piece = `This ${kindOf(cells[at]!)}`;
  if (check >= 0) return `${piece} cannot stop the check`;
  const now = Position.read(seen.at(-1)!);
  const goes = now.moves.subarray(0, now.list(0)).some((move) => fromOf(move) === squareOf(at));
  return goes ? `${piece} has to stay, or your general could be taken` : `${piece} is blocked: it has no way to go`;
}

/** The way a check comes: straight, or round the corner for a horse. */
function wayOf(cells: string[], from: number, to: number): string {
  const [a, b] = [spotOf(from), spotOf(to)];
  if (kindOf(cells[from]!) !== 'horse') return `${a} ${b}`;
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const corner = Math.abs(dx) > Math.abs(dy) ? [a[0] + dx / 2, a[1]] : [a[0], a[1] + dy / 2];
  return `${a} ${corner} ${b}`;
}

/** From the one that should move to where it should go: over the board, but clear of the discs' signs. */
function Arrow({ from, to, takes }: { from: number; to: number; takes: boolean }) {
  const [[x, y], [u, v]] = [spotOf(from), spotOf(to)];
  const far = Math.hypot(u - x, v - y);
  const [begin, tip] = [0.36, takes ? far - 0.36 : far];
  return <path class="arrow" transform={`translate(${x} ${y}) rotate(${(Math.atan2(v - y, u - x) * 180) / Math.PI})`} d={`M${begin} -0.06H${tip - 0.24}V-0.18L${tip} 0L${tip - 0.24} 0.18V0.06H${begin}Z`} />;
}

function View({ game, moves, play, side, hint, table }: Props) {
  const { cells, last, check, by, end } = game;
  const flip = side === 1;
  // Not while it is paused, nor once it is over.
  const point = moves && hint;
  const pick = usePick<Move>({ moves, play, hint: point, from: (move) => move.from, to: (move) => move.to });
  const kit = useKit();
  /** A piece somebody wants to know about, and the move at which they asked. */
  const [asked, setAsked] = useState<{ at: At; n: number } | null>(null);
  const told = pick.picked ?? (asked?.n === table.n ? asked.at : null);
  const tapped = (at: At) => {
    const piece = cells[at as number]!;
    const own = piece !== '' && sideOf(piece) === game.turn;
    setAsked(piece && at !== pick.picked ? { at, n: table.n } : null);
    if (!moves) return;
    // What does not go is sent all the same: the rules know why, and the page says it.
    if (typeof pick.picked === 'number' && !own) void play({ from: pick.picked, to: at as number });
    else if (own && !pick.sources.has(at)) kit.say(stuck(game, at as number));
  };
  const beaten = end?.winners.length === 1 ? cells.indexOf(end.winners[0] ? 'K' : 'k') : -1;
  const number = (text: number, x: number, y: number) => (
    <text key={`${x}/${y}`} x={x} y={y} transform={flip ? `rotate(180 ${x} ${y})` : undefined}>
      {text}
    </text>
  );
  return (
    <>
      <Board
        label="Xiangqi board" cols={9} rows={10} frame={FRAME} flip={flip} art="board" pick={pick}
        pieces={cells.flatMap((piece, at) => (piece ? [{ at, part: partOf(piece), label: `${colour(sideOf(piece))} ${kindOf(piece)}`, class: at === beaten ? 'beaten' : '' }] : []))}
        marks={[
          ...(last ? [{ at: last.from, kind: 'left' }, { at: last.to, kind: 'last' }] : []),
          ...(check >= 0 ? [{ at: check, kind: 'check' }] : beaten >= 0 ? [{ at: beaten, kind: 'check' }] : []),
        ]}
        under={
          <>
            <g class="names">{Array.from({ length: 9 }, (_, n) => [number(9 - n, n + 0.5, 10 + FRAME[2] / 2), number(n + 1, n + 0.5, -FRAME[0] / 2)])}</g>
            {by.map((from) => <polyline key={from} class="threat" points={wayOf(cells, from, check)} />)}
          </>
        }
        over={
          <>
            {point && <Arrow {...point} takes={cells[point.to] !== ''} />}
            {typeof pick.picked === 'number' && blocked(cells, pick.picked).map((at) => {
              // On the way there, so that both pieces can still be read.
              const [a, b] = [spotOf(pick.picked as number), spotOf(at)];
              const [x, y] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
              return <path key={at} class="blocks" d={`M${x - 0.1} ${y - 0.1}l.2 .2m0 -.2l-.2 .2`} />;
            })}
          </>
        }
        onTap={tapped}
        spot={(cell) => ({ label: `column ${side ? (cell as number) % 9 + 1 : 9 - ((cell as number) % 9)}, row ${side ? Math.floor((cell as number) / 9) + 1 : 10 - Math.floor((cell as number) / 9)}` })}
      />
      {typeof told === 'number' && cells[told] ? <Tell piece={cells[told]!} at={told} /> : <Lately />}
    </>
  );
}

/** What a piece is and how it goes, under the board or beside it, where there is room. */
function Tell({ piece, at }: { piece: string; at: number }) {
  const kind = kindOf(piece);
  const over = kind === 'soldier' && (sideOf(piece) ? at >= 45 : at < 45);
  return (
    <p class="tell">
      <b>{kind[0]!.toUpperCase() + kind.slice(1)}</b> {over ? 'one step forward or sideways' : WAYS[kind]}
    </p>
  );
}

/** Which side a player has, and what they have taken. */
function Extra({ game, of }: Props & { of: number }) {
  const took = [...'pcraehk'].flatMap((kind) => game.taken[of]!.filter((piece) => piece.toLowerCase() === kind));
  const counts = [...new Set(took)].map((piece) => `${took.filter((one) => one === piece).length} ${kindOf(piece)}`);
  return (
    <>
      <span class="colour" data-side={colour(of)}>{of ? 'Black' : 'Red'}</span>
      {took.length > 0 && (
        <span class="taken" role="img" aria-label={`Took ${counts.join(', ')}`}>
          {took.map((piece, n) => <i key={n} data-last={piece !== took[n + 1] || undefined}><Part name={partOf(piece)} /></i>)}
        </span>
      )}
    </>
  );
}

function status({ game, yourTurn, seats, turn }: Props): string | null {
  if (!yourTurn) return null;
  const alone = seats.filter((seat) => seat.you).length === 1;
  const who = seats[turn[0]!]?.name;
  if (game.check >= 0) return alone ? 'You are in check' : `${who} is in check`;
  if (game.repeat === game.turn) return alone ? 'Stop checking, or you lose' : `${who} must stop checking, or lose`;
  if (game.repeat === 2) return 'This position once more is a draw';
  const left = Math.ceil((120 - game.quiet) / 2);
  if (left <= 10) return `A draw in ${left} ${left === 1 ? 'move' : 'moves'} without a capture`;
  return null;
}

export default defineView<State, Move>({ View, Extra, status, ends: 1500, hint: true, sides: ['Red', 'Black'] });
