import type { PuzzleView } from '../../kit/rules/puzzle.ts';
import { Progress, Tool, useKeys } from '../../kit/engines/grids/view.tsx';
import { Board, defineView, Part, still, useKit, type PlayProps } from '../../kit/web/index.ts';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { COLOURS } from './colours.ts';
import type { Action, Sheet, Stroke } from './rules.ts';

type Props = PlayProps<PuzzleView<Sheet>, Action>;
type Pen = 1 | 2;
const [OPEN, FILLED, CROSSED, TIDIED] = [0, 1, 2, 3];

/** The numbers of a line as wide as they are written, in their own height. */
const wide = (runs: number[]): number => runs.reduce((sum, run) => sum + (run > 9 ? 1.2 : 0.62) + 0.42, 0);
/** Under this a finger misses, and the board is shown a part at a time. */
const LEAST = { touch: 19, mouse: 15 };
const NEAR = 24;
/** The board goes on a little beyond the cells. */
const RIM = 5;

interface Fit {
  /** A cell and a number, in pixels. */
  cell: number;
  text: number;
  /** Room for the numbers: at the left and at the top. */
  left: number;
  top: number;
  /** What can be seen at a time. */
  width: number;
  height: number;
  part: boolean;
}
/** Once it is over on a phone held upright, the result covers the foot of the screen, this high. */
const RESULT = 246;
/** Round the finished picture, and over it for its name. */
const [MAT, TITLE] = [14, 58];
/** The largest cells that fit in this room, numbers and all. A finished picture has the room of the numbers too, and is seen whole. */
function fit({ size, clues, picture }: Sheet, room: { width: number; height: number }): Fit {
  if (picture) {
    const cell = Math.max(6, Math.min(76, Math.floor(Math.min((room.width - MAT * 2) / size, (room.height - TITLE - MAT) / size) * 2) / 2));
    return { cell, text: 0, left: MAT, top: TITLE, width: cell * size + MAT * 2, height: cell * size + TITLE + MAT, part: false };
  }
  const across = Math.max(...clues.rows.map(wide));
  const down = Math.max(1, ...clues.cols.map((runs) => runs.length));
  const at = (cell: number) => {
    const text = Math.max(11.5, Math.min(23, cell * 0.46 + 3));
    return { cell, text, left: Math.max(cell, Math.ceil(across * text + 9)), top: Math.max(cell, Math.ceil(down * text * 1.14 + 8)) };
  };
  const least = matchMedia('(pointer: coarse)').matches ? LEAST.touch : LEAST.mouse;
  for (let cell = 76; cell >= least; cell -= 0.5) {
    const now = at(cell);
    const [width, height] = [now.left + cell * size + RIM, now.top + cell * size + RIM];
    if (width <= room.width && height <= room.height) return { ...now, width, height, part: false };
  }
  const now = at(NEAR);
  return { ...now, width: Math.min(room.width, now.left + NEAR * size + RIM), height: Math.min(room.height, now.top + NEAR * size + RIM), part: true };
}

/** The straight stretch from one cell to another, along whichever way it goes further. */
function stretch(size: number, from: number, to: number): number[] {
  const [dx, dy] = [(to % size) - (from % size), Math.floor(to / size) - Math.floor(from / size)];
  const flat = Math.abs(dx) >= Math.abs(dy);
  const far = flat ? dx : dy;
  return Array.from({ length: Math.abs(far) + 1 }, (_, k) => from + Math.sign(far) * k * (flat ? 1 : size));
}

function View({ game, play, yourTurn, over, hint, last, seat, table }: Props) {
  const { board, shared } = game;
  const { size, clues, done, bad, hearts, slips, picture } = board;
  const [pen, setPen] = useState<Pen>(FILLED as Pen);
  /** The cell under the finger or the mouse: its row and column light up. */
  const [aim, setAim] = useState<number | null>(null);
  const [stroke, setStroke] = useState<{ cells: number[]; mark: number; end: number } | null>(null);
  const [room, setRoom] = useState<{ width: number; height: number; covered: number } | null>(null);
  const kit = useKit();
  const frame = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const measure = () => {
      const box = frame.current!.getBoundingClientRect();
      setRoom({ width: box.width, height: box.height, covered: innerWidth < 640 && innerHeight > innerWidth ? Math.max(0, box.bottom - innerHeight + RESULT) : 0 });
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(frame.current!);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    setPen(FILLED as Pen);
    setAim(null);
  }, [table.round]);

  // The page sends one move at a time, and a quick hand is ahead of it: strokes
  // wait in line here, and are on the board from the moment they are drawn.
  const [line, setLine] = useState<Action[]>([]);
  /** The first of them is on its way: the number of moves when it went, and whether it was taken. */
  const sent = useRef<{ n: number; taken: boolean } | null>(null);
  useEffect(() => {
    if (sent.current) {
      // It leaves the line only when the board that comes back has it, so that it never flickers.
      if (!sent.current.taken || sent.current.n === table.n) return;
      sent.current = null;
      return setLine((now) => now.slice(1));
    }
    if (!line.length) return;
    if (!yourTurn) return setLine([]);
    const now: { n: number; taken: boolean } = { n: table.n, taken: false };
    sent.current = now;
    void play(line[0]!).then((taken) => {
      now.taken = taken;
      if (!taken) sent.current = null;
      setLine((all) => (taken ? [...all] : all.slice(1)));
    });
  });
  const cells = [...board.cells];
  for (const wait of line) if (wait.do === 'paint') for (const at of wait.cells) if (cells[at] !== TIDIED && (!hearts || !cells[at])) cells[at] = wait.mark;

  /** Marks that no stroke changes: crosses that came by themselves, and with hearts all that is known. */
  const fixed = (at: number) => cells[at] === TIDIED || (hearts && cells[at] !== OPEN);
  /**
   * What a stroke from here does: it changes the cells that are like the first one, and drawing over a mark with its own
   * pen clears it. One that begins on a fixed mark is for the open cells beyond.
   */
  const strokeOf = (from: number, to: number, with_: Pen) => {
    if (!yourTurn) return null;
    const first = fixed(from) ? OPEN : cells[from]!;
    const run = stretch(size, from, to);
    if (!run.some((at) => cells[at] === first)) return null;
    return { cells: run.filter((at) => cells[at] === first), mark: first === with_ ? OPEN : with_, end: run.at(-1)! };
  };
  const sweep = (from: number, to: number, end: boolean, with_ = pen) => {
    setAim(to);
    const now = strokeOf(from, to, with_);
    // Each cell more is heard, as beads are when they are counted.
    if (!end && now && stroke && now.cells.length > stroke.cells.length) kit.sound('tap');
    setStroke(end ? null : now);
    if (end && !now && yourTurn) {
      kit.sound('refuse');
      const none = !clues.rows[Math.floor(from / size)]!.length || !clues.cols[from % size]!.length;
      kit.say(hearts ? 'That is known already, so it stays.' : none ? 'A line with a 0 stays empty.' : 'This line has all its numbers. Clear a filled cell to open it again.');
    }
    if (end && now) setLine((before) => [...before, { do: 'paint', cells: now.cells, mark: now.mark as Stroke['mark'] }]);
  };
  // A click follows each touch. Only one without a touch before it, from a key or a screen reader, still has to be taken.
  const touched = useRef(0);
  const back = yourTurn && !hearts && (board.back || line.length > 0);
  const takeBack = () => setLine((before) => [...before, { do: 'back' }]);

  // The right button crosses, whatever the pen: the board itself leaves that button alone.
  const right = useRef<number | null>(null);
  const cellAt = (event: PointerEvent): number | null => {
    const cell = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('.nonogram-field [data-at]');
    return cell ? Number(cell.dataset.at) : null;
  };

  useKeys((event, command) => {
    const key = event.key.toLowerCase();
    if (key.startsWith('arrow') && !command) field.current?.querySelector<HTMLElement>(`[data-at="${aim ?? 0}"]`)?.focus();
    else if (key === 'z') back && takeBack();
    else if (key === 'x' && !command) setPen(pen === FILLED ? CROSSED as Pen : FILLED as Pen);
    else return false;
    return true;
  });

  const look = (at: number): number => (stroke?.cells.includes(at) ? stroke.mark : cells[at]!);
  const hinted = hint?.do === 'paint' ? hint : null;
  useEffect(() => {
    if (hinted) field.current?.querySelector(`[data-at="${hinted.cells[0]}"]`)?.scrollIntoView({ block: 'center', inline: 'center' });
  }, [hint]);
  const lit = hinted?.why && hinted.why.kind !== 'wrong' ? [hinted.why.line] : aim === null || over ? [] : [Math.floor(aim / size), size + (aim % size)];
  const mine = last !== null && (shared || last.seat === seat);
  const told = (kind: string): any => (mine ? last.notes.find((note) => note.kind === kind)?.data : undefined);
  const fresh: number[] = told('score')?.lines ?? [];
  const theirs: number[] = shared && last && last.seat >= 0 && last.seat !== seat ? (told('place') ?? told('mark') ?? told('fade'))?.cells ?? [] : [];

  const covered = picture && room ? room.covered : 0;
  const sizes = room && fit(board, { width: room.width, height: room.height - covered });
  // The cells grow into the room of the numbers, from where they were.
  const before = useRef<DOMRect | null>(null);
  useLayoutEffect(() => {
    const box = field.current?.querySelector('.nonogram-cells');
    if (!box) return;
    const [was, now] = [before.current, box.getBoundingClientRect()];
    if (!picture) before.current = now;
    else if (was) {
      before.current = null;
      if (!still()) box.animate([{ transformOrigin: '0 0', transform: `translate(${was.x - now.x}px, ${was.y - now.y}px) scale(${was.width / now.width})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: 520, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' });
    }
  });
  const every = Array.from({ length: size }, (_, n) => n);
  const band = (n: number) => (n < size ? { x: 0, y: n, width: size, height: 1 } : { x: n - size, y: 0, width: 1, height: size });
  const numbers = (runs: number[], n: number) => (
    <div
      key={n} class={`runs${lit.includes(n) ? ' lit' : ''}${bad.includes(n) ? ' bad' : ''}`} role="img"
      aria-label={`${n < size ? 'row' : 'column'} ${(n % size) + 1}: ${runs.join(' ') || 'none'}${bad.includes(n) ? ', these no longer fit' : done[n]!.every(Boolean) ? ', done' : ''}`}
    >
      {runs.length ? runs.map((run, k) => <b key={k} class={done[n]![k] ? 'done' : ''}>{run}</b>) : <b class="done">0</b>}
    </div>
  );

  return (
    <div class={`nonogram${picture ? ' shown' : ''}`}>
      <div class="nonogram-frame" ref={frame} style={{ paddingBottom: covered }}>
        {sizes && (
          <div
            class={`nonogram-field${sizes.part ? ' part-of' : ''}`} ref={field} style={{ width: sizes.width, height: sizes.height, '--cell': `${sizes.cell}px`, '--text': `${sizes.text}px`, '--left': `${sizes.left}px`, '--top': `${sizes.top}px`, '--size': size }}
            onPointerDown={(event) => {
              if (event.button !== 2 || (right.current = cellAt(event)) === null) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              sweep(right.current, right.current, false, CROSSED as Pen);
            }}
            onPointerMove={(event) => {
              const at = cellAt(event);
              if (at === null || (at === aim && !stroke)) return;
              if (right.current !== null) sweep(right.current, at, false, CROSSED as Pen);
              else if (!stroke && event.pointerType === 'mouse') setAim(at);
            }}
            onPointerUp={(event) => {
              if (event.button !== 2 || right.current === null) return;
              sweep(right.current, cellAt(event) ?? stroke?.end ?? right.current, true, CROSSED as Pen);
              right.current = null;
            }}
            onPointerLeave={(event) => event.pointerType === 'mouse' && !stroke && setAim(null)}
            onFocusIn={(event) => {
              const cell = event.target as HTMLElement;
              if (cell.dataset.at && cell.matches(':focus-visible')) setAim(Number(cell.dataset.at));
            }}
          >
            <Part name="board" class="field-art" />
            {picture ? <p class="nonogram-name">{picture.name}</p> : (
              <>
                <Overview cells={cells.map((_, at) => look(at))} size={size} part={sizes.part} field={field} fit={sizes} />
                <div class="over-columns">{clues.cols.map((runs, n) => numbers(runs, size + n))}</div>
                <div class="beside-rows">{clues.rows.map(numbers)}</div>
              </>
            )}
            <div class="nonogram-cells" style={{ width: sizes.cell * size, height: sizes.cell * size }}>
              <Board
                label="Nonogram board" cols={size} rows={size}
                onSweep={(path, end) => {
                  touched.current = Date.now();
                  sweep(path[0] as number, path.at(-1) as number, end);
                }}
                onTap={(at) => Date.now() - touched.current > 300 && sweep(at as number, at as number, true)}
                can={(at) => yourTurn && !fixed(at as number)}
                under={
                  <>
                    {!picture && lit.map((n) => <rect key={n} class="band" {...band(n)} />)}
                    {Array.from({ length: size + 1 }, (_, n) => (n % 5 ? <path key={n} class="thin" d={`M${n} 0V${size}M0 ${n}H${size}`} /> : null))}
                  </>
                }
                over={
                  <>
                    <path class="thick" d={every.concat(size).filter((n) => n % 5 === 0).map((n) => `M${n} 0V${size}M0 ${n}H${size}`).join('')} />
                    {fresh.length > 0 && !over && <g key={last!.n}>{fresh.map((n) => <rect key={n} class="fresh" {...band(n)} />)}</g>}
                    {theirs.map((at) => <rect key={at} class="theirs" x={(at % size) + 0.08} y={Math.floor(at / size) + 0.08} width="0.84" height="0.84" rx="0.15" />)}
                    {slips.map((at) => <rect key={at} class="slip" x={(at % size) + 0.06} y={Math.floor(at / size) + 0.06} width="0.88" height="0.88" rx="0.15" />)}
                    {hinted?.cells.map((at) => <rect key={at} class={`hinted${hinted.why?.kind === 'wrong' ? ' wrong' : ''}`} x={(at % size) + 0.08} y={Math.floor(at / size) + 0.08} width="0.84" height="0.84" rx="0.15" />)}
                    {stroke && <Count stroke={stroke} size={size} cell={sizes.cell} look={look} />}
                  </>
                }
                spot={(place) => {
                  const at = place as number;
                  const mark = look(at);
                  const name = `row ${Math.floor(at / size) + 1}, column ${(at % size) + 1}, ${mark === FILLED ? 'filled' : mark === OPEN ? 'open' : 'crossed'}`;
                  if (picture) return { label: name, content: <span class="colour" style={{ '--late': (at % size) + Math.floor(at / size) }}><Part name={`colour-${COLOURS[picture.colours[at]!]}`} /></span> };
                  return { label: name, class: slips.includes(at) ? 'slipped' : '', content: mark !== OPEN && <Part key={mark === FILLED ? 1 : 2} name={mark === FILLED ? 'fill' : 'cross'} class={mark === TIDIED ? 'tidied' : ''} /> };
                }}
              />
            </div>
          </div>
        )}
      </div>
      {/* A press here leaves the focus where it is, so that the arrows go on from the same cell. */}
      <div class="pad" onMouseDown={(event) => event.preventDefault()}>
        {!hearts && <Tool sign="back" text="Undo" can={back} onTap={takeBack} />}
        <div class="pens" role="radiogroup" aria-label="What a stroke does">
          {([[FILLED, 'fill', 'Fill'], [CROSSED, 'cross', 'Cross']] as const).map(([mark, part, text]) => (
            <button key={mark} type="button" role="radio" aria-checked={pen === mark} data-can={yourTurn || undefined} disabled={!yourTurn} onClick={() => setPen(mark as Pen)}>
              <Part name={part} />
              {text}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** How long the run is that a stroke makes, beside the finger that hides it. */
function Count({ stroke, size, cell, look }: { stroke: { cells: number[]; mark: number; end: number }; size: number; cell: number; look(at: number): number }) {
  const { cells, mark, end } = stroke;
  const step = cells.length > 1 ? (Math.abs(cells[1]! - cells[0]!) % size === 0 ? size : 1) : 0;
  if (!step) return null;
  let count = cells.length;
  if (mark === FILLED) {
    const inLine = (at: number) => at >= 0 && at < size * size && (step === size || Math.floor(at / size) === Math.floor(end / size)) && look(at) === FILLED;
    count = 1;
    for (const way of [step, -step]) for (let at = end + way; inLine(at); at += way) count++;
  }
  const r = Math.max(0.62, 17 / cell);
  const x = Math.min(size - r, Math.max(r, (end % size) + 0.5));
  const row = Math.floor(end / size);
  const y = row > r * 2 + 0.6 ? row - r - 0.7 : row + r + 1.9;
  return (
    <g class="count">
      <circle cx={x} cy={y} r={r} />
      <text x={x} y={y} style={{ fontSize: `${r * 1.15}px` }}>{count}</text>
    </g>
  );
}

/** The picture so far, small, in the corner. Where only a part of the board fits, it shows which, and a finger on it moves there. */
function Overview({ cells, size, part, field, fit: { cell, left, top, width, height } }: { cells: number[]; size: number; part: boolean; field: { current: HTMLDivElement | null }; fit: Fit }) {
  const [at, setAt] = useState([0, 0]);
  const seen = [(width - left) / cell, (height - top) / cell];
  useEffect(() => {
    const box = field.current!;
    const moved = () => setAt([box.scrollLeft / cell, box.scrollTop / cell]);
    moved();
    box.addEventListener('scroll', moved);
    return () => box.removeEventListener('scroll', moved);
  }, [cell]);
  const go = (event: PointerEvent) => {
    if (!part || !(event.buttons & 1)) return;
    const box = (event.currentTarget as Element).getBoundingClientRect();
    field.current!.scrollTo({ left: (((event.clientX - box.left) / box.width) * size - seen[0]! / 2) * cell, top: (((event.clientY - box.top) / box.height) * size - seen[1]! / 2) * cell });
  };
  return (
    <div class="corner">
      <svg
        viewBox={`0 0 ${size} ${size}`} style={{ width: Math.min(left, top) - 8 }} data-can={part || undefined} aria-hidden="true"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          go(event);
        }}
        onPointerMove={go}
      >
        <path d={cells.map((mark, n) => (mark === FILLED ? `M${n % size} ${Math.floor(n / size)}h1v1h-1z` : '')).join('')} />
        {part && <rect x={at[0]} y={at[1]} width={Math.min(size, seen[0]!)} height={Math.min(size, seen[1]!)} />}
      </svg>
    </div>
  );
}

function Extra(props: Props & { of: number }) {
  const { game, of, side } = props;
  const { hearts, slips } = game.board;
  return (
    <>
      {game.progress.length > 1 && <Progress {...props} />}
      {hearts && (game.shared ? of === side : of === props.seat) && (
        <span class="hearts" role="img" aria-label={`${3 - slips.length} of 3 hearts left`}>
          {[0, 1, 2].map((n) => <svg key={n} viewBox="0 0 24 24" class={n < 3 - slips.length ? '' : 'gone'}><path d="M12 20.500C5 15.500 2.500 12 2.500 8.300A5 5 0 0112 6a5 5 0 019.500 2.300c0 3.700-2.500 7.200-9.500 12.200z" /></svg>)}
        </span>
      )}
    </>
  );
}

function status({ game, hint, last, seat, over, yourTurn }: Props): string {
  const { board, shared, out } = game;
  if (hint?.do === 'paint' && hint.why) {
    const { kind, line } = hint.why;
    const name = `${line < board.size ? 'Row' : 'Column'} ${(line % board.size) + 1}`;
    return {
      wrong: 'The marked cell is wrong: clear it',
      none: `${name} is empty: cross all of it`,
      rest: `${name} is complete: cross the rest`,
      one: `${name} fits in only one way now`,
      fill: `${name}: these must be filled`,
      cross: `${name}: no number reaches these`,
    }[kind];
  }
  if (over) return '';
  if (seat !== null && !shared && out.includes(seat)) return 'Out of hearts: you are out';
  if ((shared || last?.seat === seat) && last?.notes.some(({ kind }) => kind === 'wrong')) return board.cells[board.slips.at(-1)!] === FILLED ? 'That cell is filled. One heart less' : 'That cell stays empty. One heart less';
  if (board.bad.length) return 'The red numbers no longer fit';
  if (yourTurn && !board.cells.some((mark) => mark === FILLED || mark === CROSSED)) return board.size === 20 && matchMedia('(max-width: 480px), (max-height: 480px)').matches ? 'Slide the numbers to see the rest of the board' : 'Tap a cell, or draw along a line';
  return '';
}

export default defineView<PuzzleView<Sheet>, Action>({ View, Extra, status, hint: true, timed: true, ends: 2900 });
