import { useEffect, useRef, useState } from 'preact/hooks';
import { Board, defineView, useKit, type Piece, type PlayProps } from '../../kit/web/index.ts';
import type { PuzzleView } from '../../kit/rules/index.ts';
import { Progress, Tool, useKeys } from '../../kit/engines/grids/view.tsx';
import type { Action, Sheet, Why } from './rules.ts';

type Props = PlayProps<PuzzleView<Sheet>, Action>;
type Mark = 0 | 1 | 2;
const LINE = 1;
const CROSS = 2;

/** The hedge round the garden, as a part of the picture's width. */
const EDGE = 0.055;
/** How large each picture is, in cells: `line-across` and its like in skin.json say the same. */
const FENCE = [1.2, 0.5] as const;
const CLUE = 0.8;
const POST = 0.4;
const SIGNS = {
  line: 'M4 12h16M4 8.500v7M20 8.500v7',
  cross: 'M7 7l10 10M17 7L7 17',
  fill: 'M4 4l5 5M9 4L4 9M15 4l5 5M20 4l-5 5M4 15l5 5M9 15l-5 5M13.500 17.500h7M17 14v7',
};

/** Where edges and posts are. Edges count row by row, first all that lie across, then all that stand. */
function layout({ cols, rows }: { cols: number; rows: number }) {
  const across = (rows + 1) * cols;
  const flat = (col: number, row: number) => (col >= 0 && col < cols && row >= 0 && row <= rows ? row * cols + col : -1);
  const tall = (col: number, row: number) => (col >= 0 && col <= cols && row >= 0 && row < rows ? across + row * (cols + 1) + col : -1);
  return {
    edges: across + rows * (cols + 1), flat, tall,
    post: (at: number) => [at % (cols + 1), Math.floor(at / (cols + 1))] as const,
    /** The column and row of an edge, and whether it stands. */
    of(edge: number) {
      const n = edge - across;
      return n < 0 ? { col: edge % cols, row: Math.floor(edge / cols), stands: false } : { col: n % (cols + 1), row: Math.floor(n / (cols + 1)), stands: true };
    },
    middle(edge: number) {
      const { col, row, stands } = this.of(edge);
      return stands ? [col, row + 0.5] as const : [col + 0.5, row] as const;
    },
  };
}
type Spot = [col: number, row: number];

/** The post where a stroke along a line begins. A finger lands a little before or past the post it aims at; only from the middle of an edge is it the post behind. */
function startOf(from: number, to: number): number {
  const nearest = Math.round(from);
  if (Math.abs(from - nearest) <= 0.35) return nearest;
  return to > from ? Math.floor(from) : Math.ceil(from);
}

function View({ game, play, yourTurn, over, hint, last, seat, table }: Props) {
  const { board, shared } = game;
  const { cols, rows, clues, marks, met, broken, wrong, mistakes, answer } = board;
  const kit = useKit();
  const where = layout(board);
  const tall = rows > cols;
  const frame = (cols * EDGE) / (1 - 2 * EDGE);
  /** What a first tap puts. */
  const [pen, setPen] = useState<1 | 2>(LINE);
  /** The posts that a finger goes along right now. */
  const [path, setPath] = useState<Spot[]>([]);
  const root = useRef<HTMLDivElement>(null);
  const press = useRef<{ id: number; x: number; y: number; path: Spot[] | null; far: boolean } | null>(null);
  const drawn = useRef(false);
  useEffect(() => setPen(LINE), [table.round]);

  const settled = (edge: number) => mistakes !== 'ask' && marks[edge]! > 0 && !wrong.includes(edge);
  const draw = (edges: number[], mark: number) => play({ do: 'draw', edges, mark: mark as Mark });
  const tap = (edge: number) => draw([edge], pen === CROSS ? (marks[edge] === CROSS ? 0 : CROSS) : (marks[edge]! + 1) % 3);
  const cross = (edge: number) => draw([edge], marks[edge] === CROSS ? 0 : CROSS);

  // ---------- drawing along the posts ----------

  /** A point on the screen, in cells. */
  const point = (event: PointerEvent): Spot => {
    const box = root.current!.querySelector('.board')!.getBoundingClientRect();
    const unit = box.width / (cols + 2 * frame);
    return [(event.clientX - box.left) / unit - frame, (event.clientY - box.top) / unit - frame];
  };
  const between = ([x, y]: Spot, [u, v]: Spot) => (y === v ? where.flat(Math.min(x, u), y) : where.tall(x, Math.min(y, v)));
  const move = (event: PointerEvent) => {
    const one = press.current;
    if (!one || one.id !== event.pointerId) return;
    const [x, y] = point(event);
    if (!one.path) {
      if (Math.hypot(event.clientX - one.x, event.clientY - one.y) < 10) return;
      const [u, v] = point({ clientX: one.x, clientY: one.y } as PointerEvent);
      const level = Math.abs(x - u) > Math.abs(y - v);
      const first: Spot = level && Math.abs(v - Math.round(v)) < 0.3 ? [startOf(u, x), Math.round(v)] : !level && Math.abs(u - Math.round(u)) < 0.3 ? [Math.round(u), startOf(v, y)] : [Math.round(u), Math.round(v)];
      one.path = [[Math.max(0, Math.min(cols, first[0])), Math.max(0, Math.min(rows, first[1]))]];
      root.current!.setPointerCapture(event.pointerId);
    }
    for (;;) {
      const [col, row] = one.path.at(-1)!;
      const [dx, dy] = [x - col, y - row];
      // Further than half way to the next post, and more that way than aside.
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 0.6) break;
      const next: Spot = Math.abs(dx) >= Math.abs(dy) ? [col + Math.sign(dx), row] : [col, row + Math.sign(dy)];
      if (next[0] < 0 || next[1] < 0 || next[0] > cols || next[1] > rows) break;
      one.far = true;
      const back = one.path.at(-2);
      if (back && back[0] === next[0] && back[1] === next[1]) one.path.pop();
      else one.path.push(next);
    }
    setPath([...one.path]);
  };
  /** A tap that slid a little: the edge it lay on, unless that is anyone's guess. */
  const slid = ([x, y]: Spot, [u, v]: Spot): number[] => {
    const [col, row] = [(x + u) / 2, (y + v) / 2];
    const level = Math.abs(x - u) > Math.abs(y - v);
    const [along, aside] = level ? [col, row] : [row, col];
    if (Math.abs(along - Math.round(along)) < 0.1 || Math.abs(aside - Math.round(aside)) > 0.3) return [];
    const edge = level ? where.flat(Math.floor(col), Math.round(row)) : where.tall(Math.round(col), Math.floor(row));
    return edge < 0 ? [] : [edge];
  };
  const lift = (event: PointerEvent) => {
    const one = press.current;
    press.current = null;
    setPath([]);
    if (!one?.path || one.id !== event.pointerId || event.type === 'pointercancel') return;
    // The stroke decides, even for nothing: a click that follows a very short one does not tap.
    drawn.current = true;
    const edges = one.far ? [...new Set(one.path.slice(1).map((post, n) => between(one.path![n]!, post)))] : slid(point({ clientX: one.x, clientY: one.y } as PointerEvent), point(event));
    if (!edges.length) return;
    if (edges.length === 1) tap(edges[0]!);
    else draw(edges, edges.every((edge) => marks[edge] === pen) ? 0 : pen);
  };

  // ---------- keys ----------

  const focused = () => {
    const at = root.current?.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.at : undefined;
    return at === undefined ? null : Number(at);
  };
  /** Left and right go through a row from each top edge to the side after it; up and down go from row to row. */
  const step = (edge: number, key: string): number => {
    const { col, row, stands } = where.of(edge);
    if (key === 'arrowup' || key === 'arrowdown') {
      const to = row + (key === 'arrowup' ? -1 : 1);
      return stands ? (to === rows ? where.flat(Math.min(col, cols - 1), rows) : where.tall(col, to)) : where.flat(col, to);
    }
    const right = key === 'arrowright';
    if (stands) return where.flat(right ? col : col - 1, row);
    return row === rows ? where.flat(col + (right ? 1 : -1), row) : where.tall(right ? col + 1 : col, row);
  };
  const go = (key: string) => {
    const from = focused();
    const to = from === null ? 0 : step(from, key);
    if (to >= 0) root.current?.querySelector<HTMLElement>(`[data-at="${to}"]`)?.focus();
  };
  useKeys((event, command) => {
    const key = event.key.toLowerCase();
    if (key.startsWith('arrow') && !command) go(key);
    else if (!yourTurn) return false;
    else if (key === 'z') board.back && play({ do: 'back' });
    else if (command) return false;
    else if (key === 'c') setPen(pen === LINE ? CROSS : LINE);
    else if (key === 'f') board.fill && play({ do: 'fill' });
    else if (key === 'x' && focused() !== null) cross(focused()!);
    else return false;
    return true;
  });

  // ---------- what is on the board ----------

  const why: Why | undefined = hint && 'why' in hint ? hint.why : undefined;
  const pointed = hint?.do === 'draw' ? hint : null;
  const theirs = shared && last && last.seat !== seat && last.seat >= 0 ? last.notes.flatMap(({ kind, data }) => (kind === 'place' || kind === 'mark' ? ((data as { edges?: number[] })?.edges ?? []) : [])) : [];
  const solved = over?.reason === 'Solved' && answer !== null;
  /** Once it is closed: the cells inside, by how many lines lie to their left. */
  const inside = solved
    ? clues.flatMap((_, cell) => {
        const [col, row] = [cell % cols, Math.floor(cell / cols)];
        return Array.from({ length: col + 1 }, (_, n) => answer[where.tall(n, row)]!).reduce((sum, one) => sum + one, 0) % 2 ? [{ cell, col, row }] : [];
      })
    : [];
  /** How large the place of an edge is. At the rim it goes no further than the hedge, which may be the edge of the screen. */
  const reach = (edge: number): [number, number] => {
    const { col, row, stands } = where.of(edge);
    const least = Math.min(1, 2 * frame);
    return stands ? [col % cols ? 1 : least, 1] : [1, row % rows ? 1 : least];
  };
  /** A piece in the middle of an edge. */
  const middle = (edge: number, size: readonly [number, number]) => {
    const [w, h] = reach(edge);
    return { dx: (w - size[0]) / 2, dy: (h - size[1]) / 2, size };
  };
  const pieces = marks.flatMap((mark, edge): Piece[] => {
    const { stands } = where.of(edge);
    const missed = answer !== null && answer[edge] === LINE && mark !== LINE;
    if (mark === LINE || missed) return [{ at: edge, id: `line${edge}`, part: stands ? 'line-down' : 'line-across', class: missed ? 'missed' : theirs.includes(edge) ? 'theirs' : '', ...middle(edge, stands ? [FENCE[1], FENCE[0]] : FENCE) }];
    return mark === CROSS && !solved ? [{ at: edge, id: `cross${edge}`, part: 'cross', class: `cross${theirs.includes(edge) ? ' theirs' : ''}`, ...middle(edge, [0.36, 0.36]) }] : [];
  });
  const image = (part: string, x: number, y: number, size: number, name = '') => <image key={`${part}${x},${y}`} class={name} href={kit.skin.parts[part]?.url} x={x - size / 2} y={y - size / 2} width={size} height={size} />;
  /** A bar along an edge. */
  const bar = (edge: number, name: string) => {
    const [x, y] = where.middle(edge);
    const { stands } = where.of(edge);
    const [w, h] = stands ? [0.34, 0.96] : [0.96, 0.34];
    return <rect key={`${name}${edge}`} class={name} x={x - w / 2} y={y - h / 2} width={w} height={h} rx={0.17} />;
  };

  return (
    <div class={`fences${tall ? ' tall' : ''}`} style={{ '--shape': (cols + 2 * frame) / (rows + 2 * frame) }}>
      <div
        class={`garden pen-${pen === LINE ? 'line' : 'cross'}`} ref={root}
        onPointerDown={(event) => {
          drawn.current = false;
          press.current = yourTurn && event.button === 0 && event.isPrimary ? { id: event.pointerId, x: event.clientX, y: event.clientY, path: null, far: false } : null;
        }}
        onPointerMove={move} onPointerUp={lift} onPointerCancel={lift}
        onKeyDownCapture={(event) => {
          if (!event.key.startsWith('Arrow') || event.altKey || event.ctrlKey || event.metaKey) return;
          // The board's own way with arrows never comes from a line across to one that stands.
          event.preventDefault();
          event.stopPropagation();
          go(event.key.toLowerCase());
        }}
      >
        <Board
          label="Garden" cols={cols} rows={rows} art={tall ? 'board-tall' : 'board'} frame={frame} sure={false}
          cells={marks.map((_, edge) => edge)}
          where={(edge) => {
            const [x, y] = where.middle(edge as number);
            const [w, h] = reach(edge as number);
            return [x - w / 2, y - h / 2];
          }}
          can={(edge) => yourTurn && !settled(edge as number)}
          onTap={(edge) => {
            if (yourTurn && !drawn.current) tap(edge as number);
          }}
          onAlt={(edge) => {
            press.current = null;
            if (yourTurn) cross(edge as number);
          }}
          pieces={pieces}
          under={
            <>
              {inside.map(({ cell, col, row }) => <rect key={cell} class="inside" x={col} y={row} width={1} height={1} style={{ '--late': col + row }} />)}
              {inside.filter(({ cell }) => clues[cell]! < 0).map(({ cell, col, row }) => <g key={`f${cell}`} class="bloom" style={{ '--late': col + row }}>{image('inside', col + 0.5, row + 0.5, 0.8)}</g>)}
              {clues.map((clue, cell) => clue >= 0 && image(`clue-${clue}`, (cell % cols) + 0.5, Math.floor(cell / cols) + 0.5, CLUE, `clue${broken.cells.includes(cell) ? ' over-full' : met.includes(cell) && !solved && !why?.cells.includes(cell) ? ' met' : ''}`))}
            </>
          }
          over={
            <>
              {broken.loops.map((edge) => bar(edge, 'bad'))}
              {wrong.map((edge) => bar(edge, 'bad'))}
              {pointed && pointed.mark !== CROSS && bar(pointed.edges[0]!, 'next')}
              {Array.from({ length: (cols + 1) * (rows + 1) }, (_, at) => image('post', ...where.post(at), POST))}
              {broken.cells.map((cell) => <circle key={cell} class="bad ring" cx={(cell % cols) + 0.5} cy={Math.floor(cell / cols) + 0.5} r={0.4} />)}
              {broken.posts.map((post) => <circle key={post} class="bad ring" cx={where.post(post)[0]} cy={where.post(post)[1]} r={0.24} />)}
              {why?.cells.map((cell) => <circle key={cell} class="by" cx={(cell % cols) + 0.5} cy={Math.floor(cell / cols) + 0.5} r={0.41} />)}
              {why?.posts.map((post) => <circle key={post} class="by" cx={where.post(post)[0]} cy={where.post(post)[1]} r={0.24} />)}
              {/* Over the rings: it lies close to the number that gives the reason. */}
              {pointed?.mark === CROSS && ['back', 'next'].map((name) => <path key={name} class={name} d={`M${where.middle(pointed.edges[0]!).map((one) => one - 0.16).join(' ')}l.32 .32m0 -.32l-.32 .32`} />)}
              {path.length > 1 && <polyline class={`stroke${pen === CROSS ? ' crossed' : ''}`} points={path.join(' ')} />}
            </>
          }
          spot={(place) => {
            const edge = place as number;
            const { col, row, stands } = where.of(edge);
            const beside = (stands ? [[col - 1, row], [col, row]] : [[col, row - 1], [col, row]]).flatMap(([x, y]) => (x! >= 0 && y! >= 0 && x! < cols && y! < rows ? [clues[y! * cols + x!]!] : [])).filter((clue) => clue >= 0);
            const state = marks[edge] === LINE ? 'line' : marks[edge] ? 'cross' : 'open';
            return {
              size: reach(edge),
              class: `edge ${stands ? 'down' : 'across'}`,
              label: `${stands ? 'standing' : 'across'}, row ${row + 1}, column ${col + 1}, ${state}${wrong.includes(edge) ? ', wrong' : ''}${beside.length ? `, beside ${beside.join(' and ')}` : ''}`,
            };
          }}
        />
      </div>
      {/* A press here leaves the focus where it is, so that the arrows go on from there. */}
      <div class="pad" onMouseDown={(event) => event.preventDefault()}>
        <div class="pens" role="group" aria-label="A tap draws">
          <Tool sign={SIGNS.line} text="Line" can={yourTurn} on={pen === LINE} onTap={() => setPen(LINE)} />
          <Tool sign={SIGNS.cross} text="Cross" can={yourTurn} on={pen === CROSS} onTap={() => setPen(CROSS)} />
        </div>
        <div class="acts">
          <Tool sign="back" text="Undo" can={yourTurn && board.back} onTap={() => play({ do: 'back' })} />
          <Tool sign={SIGNS.fill} text="Fill in" can={yourTurn && board.fill} onTap={() => play({ do: 'fill' })} />
          {mistakes === 'ask' && <Tool sign="check" text="Check" can={yourTurn && marks.some(Boolean)} onTap={() => play({ do: 'check' })} />}
        </div>
      </div>
    </div>
  );
}

// ---------- words ----------

function reason({ rule, cells }: Why, line: boolean): string {
  if (rule === 'wrong') return 'This one is wrong: clear it';
  if (rule === 'need') return 'This number needs every side it has left';
  if (rule === 'on') return 'The line has one way on';
  if (rule === 'loop') return 'A line here would close the loop too early';
  if (rule === 'threes') return line ? 'Two 3s side by side: a line between, one beyond each' : 'Between two 3s the line goes no further';
  if (rule === 'corner') return line ? 'The number and its corners need a line here' : 'The number and its corners leave no line here';
  if (rule === 'chain') return cells.length > 1 ? `Together the marked numbers ${line ? 'need a line' : 'leave no line'} here` : `What stands round it ${line ? 'needs a line' : 'leaves no line'} here`;
  return `${line ? 'Without a line here' : 'With a line here'} it soon goes wrong at the mark`;
}

function status({ game, hint, last, seat, over }: Props): string {
  const { board, shared, out } = game;
  const { broken, wrong, marks } = board;
  if (hint?.do === 'draw' && hint.why) return reason(hint.why, hint.mark === LINE);
  if (over) return '';
  if (seat !== null && !shared && out.includes(seat)) return 'Three mistakes: you are out';
  if (last?.notes.some((note) => note.kind === 'right')) return 'All right so far';
  if (wrong.length) return wrong.length === 1 ? 'One mark is wrong' : `${wrong.length} marks are wrong`;
  if (broken.cells.length) return 'Too many lines round a number';
  if (broken.posts.length) return 'A line never splits';
  if (broken.loops.length) return 'This loop closed too early';
  return marks.some(Boolean) ? '' : 'Tap between two posts, or draw along them';
}

const Extra = (props: Props & { of: number }) => {
  const { board, shared } = props.game;
  return (
    <>
      <Progress {...props} timed slips={board.mistakes === 'three' && (shared || props.of === props.side) ? [board.slips, 3] : null} />
      {props.game.progress.length === 1 && board.mistakes !== 'three' && <span class="of">numbers</span>}
    </>
  );
};

export default defineView<PuzzleView<Sheet>, Action>({ View, Extra, status, hint: true, timed: true, ends: 1700 });
