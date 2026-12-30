import { useRef, useState } from 'preact/hooks';
import { Board, defineView, Part, usePick, type At, type Piece, type PlayProps } from '../../kit/web/index.ts';
import type { Move, State } from './rules.ts';
import { dotsOf, sheetOf } from './sheet.ts';

/** How long and how wide the picture of a line is, and how wide that of a dot, in cells. */
const LONG = 1.24;
const WIDE = 0.3;
/** From a dot, pulling this far one way draws that line. */
const PULL = 0.4;

const wayOf = (size: number, line: number) => (line < size * (size + 1) ? 'across' : 'down');
const dotName = (size: number, col: number, row: number) => `${'abcdefgh'[col]}${size + 1 - row}`;

function View({ game, moves, play, hint, turn, yourTurn }: PlayProps<State, Move>) {
  const { size } = game.o;
  const pick = usePick<Move>({ moves, play, hint, to: ({ line }) => line });
  const page = useRef<HTMLDivElement>(null);
  const from = useRef<{ id: number; x: number; y: number; dot: [number, number] } | null>(null);
  const pulled = useRef(false);
  const [pull, setPull] = useState<{ dot: [number, number]; way: [number, number]; far: number; line: number } | null>(null);

  // A line's place is the middle of it: its tap reaches as far as it is the nearest line. Dots and boxes have places by name.
  const where = (at: At): readonly [number, number] => {
    if (typeof at === 'number') {
      const [x, y, x2, y2] = dotsOf(size, at);
      return [(x + x2 - 1) / 2, (y + y2 - 1) / 2];
    }
    const [col, row] = at.slice(3).split(',').map(Number) as [number, number];
    return at.startsWith('dot') ? [col - WIDE / 2, row - WIDE / 2] : [col, row];
  };
  const pieces: Piece[] = [
    ...game.boxes.flatMap((by, box): Piece[] => (by ? [{ at: `box${box % size},${Math.floor(box / size)}`, id: `box${box}`, part: `box-${by}`, class: 'box', delay: 190 }] : [])),
    ...game.lines.flatMap((by, line): Piece[] => {
      if (!by) return [];
      const way = wayOf(size, line);
      const [w, h] = way === 'across' ? [LONG, WIDE] : [WIDE, LONG];
      // Every other one is turned about, so that no two side by side are the same.
      return [{ at: line, id: line, part: `${way}-${by > 4 ? 'given' : by}`, label: 'drawn', size: [w, h], dx: (1 - w) / 2, dy: (1 - h) / 2, class: `line ${way}${(line * 5) % 3 ? '' : ' about'}${game.run.includes(line) ? ' new' : ''}` }];
    }),
    ...Array.from({ length: (size + 1) ** 2 }, (_, n): Piece => ({ at: `dot${n % (size + 1)},${Math.floor(n / (size + 1))}`, id: `dot${n}`, part: 'dot', size: WIDE })),
  ];

  /** Where a finger is, in cells from the first dot. */
  const spotOf = (event: PointerEvent): [number, number] => {
    const box = page.current!.querySelector('.board')!.getBoundingClientRect();
    const cell = box.width / (size + 1);
    return [(event.clientX - box.left) / cell - 0.5, (event.clientY - box.top) / cell - 0.5];
  };
  const down = (event: PointerEvent) => {
    pulled.current = false;
    if (!moves || event.button > 0 || from.current) return;
    const [x, y] = spotOf(event);
    const dot: [number, number] = [Math.round(x), Math.round(y)];
    if (Math.hypot(x - dot[0], y - dot[1]) < 0.4) from.current = { id: event.pointerId, x, y, dot };
  };
  const move = (event: PointerEvent) => {
    const start = from.current;
    if (start?.id !== event.pointerId) return;
    const [x, y] = spotOf(event);
    const [dx, dy] = [x - start.x, y - start.y];
    if (!pulled.current && Math.hypot(dx, dy) < 0.16) return;
    if (!pulled.current) page.current!.setPointerCapture(event.pointerId);
    pulled.current = true;
    const way: [number, number] = Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
    const far = Math.min(1, Math.max(Math.abs(dx), Math.abs(dy)));
    const ends = [start.dot, [start.dot[0] + way[0], start.dot[1] + way[1]]].sort((a, b) => a[0]! - b[0]! || a[1]! - b[1]!).flat().join();
    const line = moves?.find((one) => dotsOf(size, one.line).join() === ends)?.line ?? -1;
    setPull(line < 0 ? null : { dot: start.dot, way, far, line });
  };
  const up = (event: PointerEvent) => {
    if (from.current?.id !== event.pointerId) return;
    from.current = null;
    setPull(null);
    if (event.type === 'pointerup' && pull && pull.far > PULL) void play({ line: pull.line });
  };

  // By the arrows, up and down go through the rows of lines, across and down by turns, so that none is passed over.
  const step = (event: KeyboardEvent) => {
    const way = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[event.key];
    const here = Number((event.target as HTMLElement).dataset.at ?? NaN);
    if (!way || Number.isNaN(here) || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    event.stopPropagation();
    const [x, y] = dotsOf(size, here);
    const row = Math.min(2 * size, Math.max(0, 2 * y + (wayOf(size, here) === 'down' ? 1 : 0) + way[1]!));
    const many = size + (row % 2);
    const col = Math.min(many - 1, Math.max(0, x + way[0]!));
    const next = row % 2 ? size * (size + 1) + ((row - 1) / 2) * many + col : (row / 2) * many + col;
    page.current!.querySelector<HTMLElement>(`[data-at="${next}"]`)!.focus();
  };

  const open = game.boxes.filter((by) => !by).length;
  const most = Math.floor(game.boxes.length / 2) + 1;
  return (
    <>
      <div
        class="page" ref={page} style={{ '--pencil': `var(--c-seat${(turn[0] ?? 0) + 1})` }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDownCapture={step}
        onClickCapture={(event) => {
          // The end of a pull is no tap.
          if (pulled.current) event.stopPropagation();
          pulled.current = false;
        }}
      >
        <Board
          label="Sheet of dots" cols={size} rows={size} frame={0.5} art="board" pick={pick} pieces={pieces} where={where} cells={game.lines.map((_, line) => line)}
          // The page then says that this line is drawn already.
          onTap={(at) => yourTurn && void play({ line: at as number })}
          marks={game.run.map((at) => ({ at, kind: `last ${wayOf(size, at)}` }))}
          spot={(at) => {
            const [x, y, x2, y2] = dotsOf(size, at as number);
            return { class: wayOf(size, at as number), label: `line from ${dotName(size, x, y)} to ${dotName(size, x2, y2)}` };
          }}
          over={pull && <line class={pull.far > PULL ? 'pull sure' : 'pull'} x1={pull.dot[0]} y1={pull.dot[1]} x2={pull.dot[0] + pull.way[0] * pull.far} y2={pull.dot[1] + pull.way[1] * pull.far} />}
        />
      </div>
      <p class="left">
        {open > 0 && `${open} ${open === 1 ? 'box' : 'boxes'} left${game.o.few ? ' · the fewest win' : game.score.length === 2 && Math.max(...game.score) < most ? ` · first to ${most} wins` : ''}`}
      </p>
    </>
  );
}

function Extra({ game, of }: PlayProps<State, Move> & { of: number }) {
  const many = game.score[of]!;
  return (
    <>
      <Part name={`sign-${of + 1}`} />
      <b class="num">{many}</b>
      <span class="heard">{many === 1 ? 'box' : 'boxes'}</span>
    </>
  );
}

export default defineView<State, Move>({
  View, Extra, hint: true, ends: 1500,
  status({ game, turn, seats, yourTurn, last }) {
    const seat = turn[0]!;
    const name = seats.filter((one) => one.you).length > 1 ? seats[seat]!.name : null;
    if (!yourTurn) return null;
    if (game.run.length && game.lines[game.run[0]!] === seat + 1) {
      const two = last?.notes.filter((note) => note.kind === 'score').length === 2;
      return name ? `${two ? 'Two boxes' : 'A box'} for ${name}. Go again` : `${two ? 'Two boxes are' : 'A box is'} yours. Go again`;
    }
    return !game.run.length ? `${name ? `${name}: d` : 'D'}raw a line${game.o.few ? '. The fewest boxes win' : ' between two dots'}` : null;
  },
});
