import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Board, Button, defineView, useKit, type Mark, type PlayProps } from '../../kit/web/index.ts';
import type { PuzzleView } from '../../kit/rules/index.ts';
import { draw, joined, type Pieces } from './lines.ts';
import type { Action, Sheet } from './rules.ts';

type Props = PlayProps<PuzzleView<Sheet>, Action>;

/** The frame in the board pictures, as a part of the width of the cells. */
const FRAME = 0.045 / (1 - 2 * 0.045);
/** How far the loose end follows a finger away from the middle of its cell. */
const REACH = 0.62;
const NOWHERE = 'Begin at a number, or at a loose end';

/** The cells from `path` on to `to`, by the shortest way and where it can round other lines. Null when marks or the path itself are in the way. */
function onward({ cols, ends }: Sheet, taken: ReadonlySet<number>, path: number[], to: number): number[] | null {
  const xy = (at: number) => [at % cols, Math.floor(at / cols)];
  const [x, y] = xy(path[path.length - 1]);
  const [right, down] = xy(to);
  const marks = ends.flat();
  const twin = ends.find((two) => two.includes(path[0]))!;
  const [dx, dy] = [Math.sign(right - x), Math.sign(down - y)];
  const [wide, high] = [Math.abs(right - x), Math.abs(down - y)];
  // The best way to each cell of the box between the two, by how many lines it cuts.
  const best = new Map<number, { way: number[]; cuts: number }>([[path[path.length - 1], { way: [], cuts: 0 }]]);
  for (let j = 0; j <= high; j++) {
    for (let i = 0; i <= wide; i++) {
      const at = (y + j * dy) * cols + x + i * dx;
      if (i + j === 0 || path.includes(at) || (marks.includes(at) && !(at === to && twin.includes(at)))) continue;
      const from = [i > 0 && best.get(at - dx), j > 0 && best.get(at - dy * cols)].filter((one) => !!one).sort((a, b) => a.cuts - b.cuts)[0];
      if (from) best.set(at, { way: [...from.way, at], cuts: from.cuts + (taken.has(at) ? 1 : 0) });
    }
  }
  return best.get(to)?.way ?? null;
}

/** Which picture a cell of a line has: the sides it goes out by. */
function shape(cols: number, piece: number[], n: number): string {
  const side = (to: number | undefined) => (to === undefined ? '' : { [-cols]: 'n', [cols]: 's', 1: 'e', [-1]: 'w' }[to - piece[n]]!);
  const both = side(piece[n - 1]) + side(piece[n + 1]);
  return [...both].sort((a, b) => 'nsew'.indexOf(a) - 'nsew'.indexOf(b)).join('');
}
/** The middle of a line: straight through cells, and round in a quarter where it turns. */
function trace(cols: number, piece: number[]): string {
  const [x, y] = [(at: number) => (at % cols) + 0.5, (at: number) => Math.floor(at / cols) + 0.5];
  let d = `M${x(piece[0])} ${y(piece[0])}`;
  for (let n = 1; n < piece.length; n++) {
    const [last, at, next] = [piece[n - 1], piece[n], piece[n + 1]];
    if (next === undefined) d += `L${x(at)} ${y(at)}`;
    else d += `L${(x(last) + x(at)) / 2} ${(y(last) + y(at)) / 2}Q${x(at)} ${y(at)} ${(x(at) + x(next)) / 2} ${(y(at) + y(next)) / 2}`;
  }
  return d;
}

function View({ game, play, yourTurn, over, hint, last, seat, table }: Props) {
  const { board, shared } = game;
  const { cols, rows, ends, fill } = board;
  const kit = useKit();
  /** Strokes on their way to the rules: they show already. */
  const [sent, setSent] = useState<number[][]>([]);
  /** The stroke under the finger. */
  const [stroke, setStroke] = useState<number[] | null>(null);
  /** The mark whose line is picked up, to go on by taps or by the arrows. */
  const [grip, setHeld] = useState<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const tail = useRef<SVGLineElement>(null);
  const finger = useRef<{ stroke: number[] | null; tapped: number }>({ stroke: null, tapped: 0 });
  /** The finger has been in another cell since it came down. */
  const moved = useRef(false);
  const live = useRef(play);
  live.current = play;
  const queue = useRef(Promise.resolve());
  useEffect(() => {
    setSent([]);
    setStroke(null);
    setHeld(null);
    finger.current.stroke = null;
  }, [table.round]);

  const settled = sent.reduce((lines, path) => draw(lines, ends, path).lines, board.lines);
  // A press that has not moved yet may be a tap, and changes nothing.
  const lines = stroke && (stroke.length > 1 || moved.current) ? draw(settled, ends, stroke).lines : settled;
  const pairOf = (at: number) => ends.findIndex((two) => two.includes(at));
  const pieceAt = (at: number): number[] | undefined => settled.flat().find((piece) => piece.includes(at));
  const covered = new Set(lines.flat(2));

  /** One after another, for the table takes one move at a time. */
  const send = (action: Action) => {
    if (action.do === 'draw') setSent((all) => [...all, action.path]);
    queue.current = queue.current.then(async () => {
      await live.current(action);
      if (action.do === 'draw') setSent((all) => all.filter((path) => path !== action.path));
      // The next one goes from the page as this one leaves it.
      await new Promise((drawn) => setTimeout(drawn));
    });
  };
  const same = (path: number[]) => settled.flat().some((piece) => piece.length === path.length && piece.every((at, n) => at === path[n]));

  /** The stroke that begins where the finger comes down: a new one at a mark, or a line taken up again. */
  const begin = (at: number): number[] | null => {
    if (pairOf(at) >= 0) return [at];
    const piece = pieceAt(at);
    if (!piece) return null;
    const n = piece.indexOf(at);
    // Of a whole line the longer part stays in the hand.
    return pairOf(piece[piece.length - 1]) >= 0 && n * 2 < piece.length ? piece.slice(n).reverse() : piece.slice(0, n + 1);
  };
  const follow = (path: number[], to: number): number[] => {
    const back = path.indexOf(to);
    if (back >= 0) return path.slice(0, back + 1);
    // At the twin the line is done, and only goes back.
    if (path.length > 1 && pairOf(path[path.length - 1]) >= 0) return path;
    const more = onward(board, covered, path, to);
    return more ? [...path, ...more] : path;
  };

  // Whoever joins its pair, or ends the game, takes the line out of the hand.
  const held = grip !== null && !over && !joined(settled[pairOf(grip)], ends[pairOf(grip)]) ? grip : null;
  const loose = held === null ? [] : (settled.flat().find((piece) => piece[0] === held) ?? [held]);
  const head = loose[loose.length - 1];
  /** Where a tap or an arrow takes the line that is picked up: straight on, to a cell in the same row or column. */
  const reach = (at: number): number[] | null => {
    if (held === null || at === head || (at % cols !== head % cols && Math.floor(at / cols) !== Math.floor(head / cols))) return null;
    const path = follow(loose, at);
    return path[path.length - 1] === at ? path : null;
  };
  const put = (path: number[]) => {
    const [mark, end] = [path[0], path[path.length - 1]];
    const done = joined(draw(settled, ends, path).lines[pairOf(mark)], ends[pairOf(mark)]);
    setHeld(done ? null : mark);
    if (path.length > 1 || settled.flat().some((piece) => piece[0] === mark)) send({ do: 'draw', path });
    return end;
  };
  const tap = (at: number) => {
    if (!yourTurn) return;
    const path = reach(at);
    if (path) return void put(path);
    const pair = pairOf(at);
    if (at === head) {
      kit.sound('tap');
      return setHeld(null);
    }
    if (pair >= 0 && settled[pair].length) {
      setHeld(null);
      return send({ do: 'clear', pair });
    }
    const piece = pair >= 0 ? [at] : pieceAt(at);
    if (piece && piece[piece.length - 1] !== at) return;
    if (!piece && held === null) kit.say(NOWHERE);
    if (piece) kit.sound('tap');
    setHeld(piece ? piece[0] : null);
  };
  const can = (at: number) => yourTurn && (pairOf(at) >= 0 || reach(at) !== null || settled.flat().some((piece) => piece[piece.length - 1] === at));

  const sweep = (cells: number[], done: boolean) => {
    if (!yourTurn) return;
    const at = cells[cells.length - 1];
    const now = finger.current;
    if (!done && cells.length === 1 && now.stroke === null) {
      now.stroke = begin(at);
      return setStroke(now.stroke);
    }
    if (done) {
      const path = now.stroke;
      now.stroke = null;
      setStroke(null);
      hide();
      if (cells.length === 1 && !moved.current) {
        now.tapped = performance.now();
        return tap(at);
      }
      if (!path) return kit.say(NOWHERE);
      if (same(path) || (path.length === 1 && !settled.flat().some((piece) => piece.includes(path[0])))) return;
      setHeld(null);
      return send({ do: 'draw', path });
    }
    moved.current = true;
    if (!now.stroke) return;
    const next = follow(now.stroke, at);
    if (next === now.stroke) return;
    const meets = pairOf(next[next.length - 1]) >= 0 && next.length > now.stroke.length;
    now.stroke = next;
    if (meets) navigator.vibrate?.(12);
    setStroke(next);
  };

  /** The loose end hangs on to the finger, a little way out of its cell. */
  const hide = () => tail.current?.setAttribute('visibility', 'hidden');
  const hang = (event: PointerEvent) => {
    const path = finger.current.stroke;
    const box = root.current?.querySelector('.board')?.getBoundingClientRect();
    if (!path || !box || !tail.current) return;
    const end = path[path.length - 1];
    if (path.length > 1 && pairOf(end) >= 0) return hide();
    const edge = cols * FRAME;
    const unit = box.width / (cols + 2 * edge);
    const [x, y] = [(end % cols) + 0.5, Math.floor(end / cols) + 0.5];
    const [dx, dy] = [(event.clientX - box.left) / unit - edge - x, (event.clientY - box.top) / unit - edge - y];
    const far = Math.hypot(dx, dy);
    const much = Math.min(1, REACH / Math.max(far, 0.01));
    for (const [name, value] of Object.entries({ x1: x, y1: y, x2: x + dx * much, y2: y + dy * much, visibility: far > 0.12 ? 'visible' : 'hidden' })) tail.current.setAttribute(name, String(value));
  };

  // A hint draws its line.
  const drawn = useRef<Action | null>(null);
  useLayoutEffect(() => {
    if (!hint || hint.do !== 'draw' || drawn.current === hint) return;
    drawn.current = hint;
    setHeld(null);
    void play({ ...hint, hint: true });
  }, [hint]);

  const key = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const on = (event.target as HTMLElement).dataset.at;
    // The board lets the first Enter after a stroke go by.
    if (on !== undefined && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      return tap(Number(on));
    }
    const way = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[event.key];
    if (event.key === 'Escape') setHeld(null);
    if (!way || on === undefined) return;
    event.preventDefault();
    // The board would go on from the last cell it moved to itself, and not from the end of a line drawn since.
    event.stopPropagation();
    const from = yourTurn && held !== null ? head : Number(on);
    const [x, y] = [(from % cols) + way[0], Math.floor(from / cols) + way[1]];
    const to = x < 0 || y < 0 || x >= cols || y >= rows ? null : y * cols + x;
    const go = (at: number) => root.current!.querySelector<HTMLElement>(`[data-at="${at}"]`)?.focus();
    if (!yourTurn || held === null) return to === null ? undefined : go(to);
    const path = to === null ? null : reach(to);
    if (!path) return kit.sound('refuse');
    go(put(path));
  };

  const notes = (kind: string) => (last && (shared || last.seat === seat) ? last.notes.filter((note) => note.kind === kind).map((note) => note.data as { pair?: number; hint?: boolean } | undefined) : []);
  const fresh = notes('place')[0];
  /** Lines this player did not draw by hand grow from their mark. */
  const grows = (pair: number) => fresh?.pair === pair && (fresh.hint === true || last!.seat !== seat);
  const allJoined = lines.every((pieces, pair) => joined(pieces, ends[pair]));
  const bare: Mark[] = fill && allJoined && !stroke ? Array.from({ length: cols * rows }, (_, at) => at).filter((at) => !covered.has(at)).map((at) => ({ at, kind: 'bare' })) : [];
  const empty = cols * rows - new Set([...ends.flat(), ...covered]).size;
  const count = lines.filter((pieces, pair) => joined(pieces, ends[pair])).length;
  const hints = board.hints === 1 ? '1 hint' : `${board.hints} hints`;
  const aside = over && board.hints ? hints : !fill && !over ? 'Cells may stay empty' : empty === 0 ? 'Every cell used' : `${empty} ${empty === 1 ? 'cell' : 'cells'} empty`;
  const picture = (name: string) => kit.skin.parts[name]?.url;
  const active = stroke ? pairOf(stroke[0]) : held === null ? -1 : pairOf(held);

  return (
    <div class="link" style={{ '--ratio': cols / rows, ...(active >= 0 && { '--pick': `var(--c-line-${active + 1})` }) }} ref={root} onPointerMove={hang} onPointerDownCapture={() => (moved.current = false)} onKeyDownCapture={key}>
      <Board
        label="Number link board" cols={cols} rows={rows} art={rows > cols ? 'board-tall' : 'board'} frame={cols * FRAME}
        pieces={ends.flatMap((two, pair) => two.map((at, n) => ({ at, id: pair * 2 + n, part: `mark-${pair + 1}`, class: `end${pair === active ? ' active' : ''}${over && joined(lines[pair], two) ? ' sewn' : ''}` })))}
        marks={bare}
        onSweep={(cells, done) => sweep(cells as number[], done)}
        onTap={(at) => performance.now() - finger.current.tapped > 500 && tap(at as number)}
        can={(at) => can(at as number)}
        spot={(place) => {
          const at = place as number;
          const pair = pairOf(at);
          const through = lines.findIndex((pieces) => pieces.some((piece) => piece.includes(at)));
          const words = [`row ${Math.floor(at / cols) + 1}, column ${(at % cols) + 1}`, pair >= 0 ? `number ${pair + 1}${joined(lines[pair], ends[pair]) ? ', joined' : ''}` : through >= 0 ? `line ${through + 1}` : 'empty', at === head ? 'picked up' : ''];
          return { label: words.filter(Boolean).join(', '), class: at === head ? 'head' : held !== null && !stroke && reach(at)?.length === loose.length + 1 ? 'next' : '' };
        }}
        under={
          <>
            {Array.from({ length: cols * rows }, (_, at) => <image key={at} href={picture('cell')} x={at % cols} y={Math.floor(at / cols)} width="1" height="1" />)}
            {lines.map((pieces, pair) => pieces.map((piece) => (
              <Line key={`${piece[0]}${grows(pair) ? `-${last!.n}` : ''}`} cols={cols} piece={piece} pair={pair} grow={grows(pair)} whole={joined([piece], ends[pair])} picture={picture} late={over ? pair : -1} />
            )))}
            {active >= 0 && <line ref={tail} class="tail" visibility="hidden" style={{ stroke: `var(--c-line-${active + 1})` }} />}
          </>
        }
      />
      <div class="foot">
        <p><b>{count}</b> of {ends.length} joined<span>{aside}</span></p>
        <Button kind="quiet" icon="close" data-can={(yourTurn && covered.size > 0) || undefined} disabled={!yourTurn || !covered.size} onClick={() => { setHeld(null); send({ do: 'wipe' }); }}>Clear all</Button>
      </div>
    </div>
  );
}

function Line({ cols, piece, pair, grow, whole, picture, late }: { cols: number; piece: number[]; pair: number; grow: boolean; whole: boolean; picture(name: string): string | undefined; late: number }) {
  const d = trace(cols, piece);
  return (
    <g class={`thread${grow ? ' grow' : ''}`} style={{ '--long': piece.length, stroke: `var(--c-line-${pair + 1})` }}>
      <path class="body" d={d} pathLength={1} />
      {piece.map((at, n) => <image key={at} href={picture(`line-${shape(cols, piece, n)}`)} x={at % cols} y={Math.floor(at / cols)} width="1" height="1" style={grow ? { '--n': n } : undefined} />)}
      {whole && <path class="shine" key={late} d={d} pathLength={1} style={{ '--late': Math.max(0, late) }} />}
    </g>
  );
}

function status({ game, over, yourTurn }: Props): string {
  const { empty, ends, lines, fill } = game.board;
  if (over || !yourTurn) return '';
  if (fill && empty > 0 && lines.every((pieces, pair) => joined(pieces, ends[pair]))) return empty === 1 ? 'One cell is still empty' : `${empty} cells are still empty`;
  return lines.some((pieces) => pieces.length) ? '' : 'Pull a line from a number to its twin';
}

/** With others, how many pairs each has joined. */
function Extra({ game, of }: Props & { of: number }) {
  if (game.progress.length === 1) return null;
  const { done, of: all } = game.progress[of]!;
  return (
    <>
      <span class="along" aria-hidden="true"><i style={{ width: `${(100 * done) / all}%` }} /></span>
      <span>{done} of {all}</span>
    </>
  );
}

export default defineView<PuzzleView<Sheet>, Action>({ View, Extra, status, hint: true, timed: true, ends: 1900 });
