import { Board, defineView, usePick, type PlayProps } from '../../kit/web/index.ts';
import type { Move, State } from './rules.ts';

/** Where a square is when every square of the big board holds a small one: a gap goes between them. */
const GAP = 0.35;
const nested = (at: number) => {
  const [board, square] = [Math.floor(at / 9), at % 9];
  return [(board % 3) * (3 + GAP) + (square % 3), Math.floor(board / 3) * (3 + GAP) + Math.floor(square / 3)] as const;
};

function View({ game, moves, play, hint }: PlayProps<State, Move>) {
  const nine = game.o.nested;
  const across = nine ? 9 + 2 * GAP : game.o.size;
  const where = nine ? nested : (at: number) => [at % across, Math.floor(at / across)] as const;
  const pick = usePick<Move>({
    moves, play, hint, to: (move) => move.at,
    face: (move) => (move.mark === 1 ? { part: 'cross', label: 'Cross' } : { part: 'nought', label: 'Nought' }),
  });
  const mid = (at: number): readonly [number, number] => (nine ? [(at % 3) * (3 + GAP) + 1.5, Math.floor(at / 3) * (3 + GAP) + 1.5] : [where(at)[0] + 0.5, where(at)[1] + 0.5]);
  const line = game.won?.line;
  // The mark that goes next is faint, so that nobody is surprised.
  const fades = game.o.fade && moves ? game.played.filter((at) => game.cells[at] === game.turn + 1).slice(0, 1 - game.o.line + game.played.filter((at) => game.cells[at] === game.turn + 1).length)[0] : undefined;
  const rules = (from: number, count: number, x: number, y: number, size: number) =>
    Array.from({ length: count - 1 }, (_, n) => (
      <g key={`${from}-${n}`}>
        <line x1={x + ((n + 1) * size) / count} y1={y + 0.08} x2={x + ((n + 1) * size) / count} y2={y + size - 0.08} />
        <line x1={x + 0.08} y1={y + ((n + 1) * size) / count} x2={x + size - 0.08} y2={y + ((n + 1) * size) / count} />
      </g>
    ));
  return (
    <Board
      label="Tic-tac-toe board" cols={across} rows={across} frame={0.25} pick={pick} where={(at) => where(at as number)} cells={game.cells.map((_, at) => at)}
      pieces={[
        ...game.cells.flatMap((mark, at) => (mark ? [{ at, part: mark === 1 ? 'cross' : 'nought', label: mark === 1 ? 'cross' : 'nought', class: at === fades ? 'fades' : game.boards[Math.floor(at / 9)] ? 'spent' : '' }] : [])),
        ...game.boards.flatMap((mark, n) => (mark === 1 || mark === 2 ? [{ at: n * 9, id: `board-${n}`, part: mark === 1 ? 'cross' : 'nought', size: 3, class: 'big' }] : [])),
      ]}
      marks={game.last >= 0 && !line ? [{ at: game.last, kind: 'last' }] : []}
      under={
        <g class="chalk">
          {nine ? (
            <>
              {rules(-1, 3, -GAP / 2, -GAP / 2, across + GAP)}
              {Array.from({ length: 9 }, (_, n) => (
                <g key={n} class={`small${moves && !game.boards[n] && (game.into < 0 || game.into === n) ? ' open' : ''}`}>{rules(n, 3, ...nested(n * 9), 3)}</g>
              ))}
            </>
          ) : (
            rules(0, game.o.size, 0, 0, game.o.size)
          )}
        </g>
      }
      over={line && <line class="strike" x1={mid(line[0]!)[0]} y1={mid(line[0]!)[1]} x2={mid(line.at(-1)!)[0]} y2={mid(line.at(-1)!)[1]} />}
      spot={(at) => ({ label: nine ? `board ${Math.floor((at as number) / 9) + 1}, square ${((at as number) % 9) + 1}` : `row ${Math.floor((at as number) / across) + 1}, column ${((at as number) % across) + 1}` })}
    />
  );
}

export default defineView<State, Move>({ View, hint: true, sides: ['Crosses', 'Noughts'] });
