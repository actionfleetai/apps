import { useEffect, useRef, useState } from 'preact/hooks';
import { Board, defineView, Part, useKit, type Piece, type PlayProps } from '../../kit/web/index.ts';
import type { PuzzleView } from '../../kit/rules/index.ts';
import type { Action, Sheet, Why } from './rules.ts';

type Props = PlayProps<PuzzleView<Sheet>, Action>;

const [FLOOR, BLANK] = [-1, 5];
const [NONE, LAMP, CROSS] = [0, 1, 2];
/** The wall round the house, as a part of its longer side, and as a part of its picture. */
const EDGE = 0.024;
const DRAWN = 0.1;
/** Pictures reach past their cell, for the shadow. */
const REACH = 1.5;

const xy = (cell: number, cols: number) => ({ x: cell % cols, y: Math.floor(cell / cols) });

function View({ game, play, yourTurn, over, hint, last, seat, table }: Props) {
  const { board, shared } = game;
  const { cols, rows, walls, marks, light, clashes, met, crowded } = board;
  const kit = useKit();
  /** What a tap puts: a lamp and then a cross, or only crosses. */
  const [tool, setTool] = useState<'lamp' | 'cross'>('lamp');
  /** Cells under a finger that draws, not sent yet. */
  const [drawn, setDrawn] = useState<Action | null>(null);
  useEffect(() => setTool('lamp'), [table.round]);
  // By what is on the board and not by `table.n`: in a race that counts the others' moves too.
  useEffect(() => setDrawn(null), [marks.join(), table.round]);

  const edge = Math.max(cols, rows) * EDGE;
  const isFloor = (at: number) => walls[at] === FLOOR;
  /** Round a number that has its lamps: the dark cells left, where none can go. */
  const leftBy = (wall: number) => openBy(wall, board);
  const can = (at: number): boolean => yourTurn && (isFloor(at) || (met.includes(at) && leftBy(at).length > 0));
  const cross = (at: number) => play({ put: marks[at] === CROSS ? 'none' : 'cross', cells: [at] });
  const tap = (at: number) => {
    if (!can(at)) return;
    if (!isFloor(at)) play({ put: 'cross', cells: leftBy(at) });
    else if (tool === 'cross') cross(at);
    else play({ put: marks[at] === NONE ? 'lamp' : marks[at] === LAMP ? 'cross' : 'none', cells: [at] });
  };

  // ---------- a finger across the floor ----------

  const root = useRef<HTMLDivElement>(null);
  const sweep = useRef<{ put: 'cross' | 'none'; id: number; cells: number[]; x: number; y: number } | null>(null);
  /** A mouse that draws back to where it began also clicks there. */
  const swept = useRef(false);
  /** The cell a finger came down on, while it may still be a tap. */
  const finger = useRef(-1);
  /** Until when clicks are only the echo of a finger. */
  const echo = useRef(0);
  const cellAt = (event: PointerEvent): { x: number; y: number } => {
    const box = root.current!.querySelector('.board')!.getBoundingClientRect();
    const unit = box.width / (cols + 2 * edge);
    return { x: (event.clientX - box.left) / unit - edge, y: (event.clientY - box.top) / unit - edge };
  };
  const cellOf = (x: number, y: number): number => (x < 0 || y < 0 || x >= cols || y >= rows ? -1 : Math.floor(y) * cols + Math.floor(x));
  const down = (event: PointerEvent) => {
    swept.current = false;
    sweep.current = null;
    finger.current = -1;
    if (!yourTurn || event.button > 0) return;
    const { x, y } = cellAt(event);
    const at = cellOf(x, y);
    if (event.pointerType === 'touch') finger.current = at;
    if (at < 0 || !isFloor(at) || marks[at] === LAMP) return;
    sweep.current = { put: marks[at] === CROSS ? 'none' : 'cross', id: event.pointerId, cells: [at], x, y };
  };
  const move = (event: PointerEvent) => {
    const one = sweep.current;
    if (!one || one.id !== event.pointerId) return;
    const { x, y } = cellAt(event);
    // A quick finger skips cells between two events.
    const steps = Math.ceil(Math.hypot(x - one.x, y - one.y) * 3);
    const before = one.cells.length;
    for (let k = 1; k <= steps; k++) {
      const at = cellOf(one.x + ((x - one.x) * k) / steps, one.y + ((y - one.y) * k) / steps);
      if (at >= 0 && isFloor(at) && !one.cells.includes(at) && marks[at] === (one.put === 'cross' ? NONE : CROSS)) one.cells.push(at);
    }
    [one.x, one.y] = [x, y];
    if (one.cells.length > before) setDrawn({ put: one.put, cells: [...one.cells] });
  };
  const up = (event: PointerEvent) => {
    const one = sweep.current;
    sweep.current = null;
    if (!one || one.cells.length < 2) {
      // After a quick flick, browsers leave out the click of the next tap. So a finger is heard here.
      const { x, y } = cellAt(event);
      if (event.type === 'pointerup' && finger.current >= 0 && finger.current === cellOf(x, y)) {
        echo.current = performance.now() + 400;
        tap(finger.current);
      }
      finger.current = -1;
      return;
    }
    swept.current = true;
    setTimeout(() => (swept.current = false));
    if (event.type === 'pointercancel') return setDrawn(null);
    void play({ put: one.put, cells: one.cells }).then((taken) => taken || setDrawn(null));
  };

  const press = useRef<(event: KeyboardEvent) => void>(() => {});
  press.current = (event) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || document.querySelector('.sheet')) return;
    const spot = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('.spot');
    if (!spot || !root.current?.contains(spot)) {
      if (event.key.startsWith('Arrow')) {
        root.current?.querySelector<HTMLElement>('.spot[tabindex="0"]')?.focus();
        event.preventDefault();
      }
      return;
    }
    const at = Number(spot.dataset.at);
    const put = { l: LAMP, x: CROSS, backspace: NONE, delete: NONE }[event.key.toLowerCase()];
    if (put === undefined || !yourTurn || !isFloor(at)) return;
    event.preventDefault();
    if (marks[at] !== put) play({ put: put === LAMP ? 'lamp' : put === CROSS ? 'cross' : 'none', cells: [at] });
    else if (put !== NONE) play({ put: 'none', cells: [at] });
  };
  useEffect(() => {
    const on = (event: KeyboardEvent) => press.current(event);
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, []);

  // ---------- what is there ----------

  const url = (part: string) => kit.skin.parts[part]?.url;
  const picture = (part: string, at: number, extra: object = {}) => <image href={url(part)} {...xy(at, cols)} width={1.004} height={1.004} preserveAspectRatio="none" {...extra} />;
  /** Tiles 1 and 3 are for the light cells of a chequered floor, 2 and 4 for the dark ones: neighbours differ. */
  const tile = (at: number) => 1 + ((at + (cols % 2 ? 0 : Math.floor(at / cols))) % 2) + ((at * 7 + Math.floor(at / cols) * 5) % 3 ? 0 : 2);
  const floor = walls.flatMap((wall, at) => (wall === FLOOR ? [at] : []));
  const shown = (at: number): number => (drawn?.cells.includes(at) ? (drawn.put === 'cross' ? CROSS : NONE) : marks[at]!);
  const clashing = new Set(clashes.flat());
  const pieces: Piece[] = [
    ...walls.flatMap((wall, at) => (wall === FLOOR ? [] : [{ at, id: `wall-${at}`, part: wall === BLANK ? 'wall' : `wall-${wall}`, size: REACH, dx: (1 - REACH) / 2, dy: (1 - REACH) / 2 }])),
    ...floor.flatMap((at): Piece[] => (shown(at) === LAMP ? [{ at, id: `lamp-${at}`, part: 'lamp', class: clashing.has(at) ? 'lamp clash' : 'lamp' }] : shown(at) === CROSS ? [{ at, id: `cross-${at}`, part: 'cross', class: 'cross' }] : [])),
  ];

  const why = hint?.why;
  const box = (at: number, kind: string, inset = 0.06) => {
    const { x, y } = xy(at, cols);
    const place = { x: x + inset, y: y + inset, width: 1 - 2 * inset, height: 1 - 2 * inset, rx: 0.12 };
    return <g key={`${kind}${at}`} class={kind}><rect {...place} class="behind" /><rect {...place} /></g>;
  };
  const theirs = shared && last && last.seat >= 0 && last.seat !== seat ? last.notes.flatMap((note) => (note.data as { cells?: number[] } | undefined)?.cells ?? []) : [];

  return (
    <div class="light-up" style={{ '--n': Math.max(cols, rows), '--shape': (cols + 2 * edge) / (rows + 2 * edge) }} data-won={over?.reason === 'Solved' || undefined}>
      <div class="house" ref={root} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <Board
          label="The floor" cols={cols} rows={rows} frame={edge} pieces={pieces}
          can={(at) => can(at as number)}
          onTap={(at) => swept.current || performance.now() < echo.current || tap(at as number)}
          onAlt={(at) => {
            sweep.current = null;
            finger.current = -1;
            if (yourTurn && isFloor(at as number)) cross(at as number);
          }}
          under={
            <>
              <Frame url={url('frame')} cols={cols} rows={rows} edge={edge} />
              {floor.map((at) => <g key={`f${at}`}>{picture(`floor-${tile(at)}`, at)}</g>)}
              {floor.map((at) => (
                <g key={`l${at}`} class={light[at] ? 'light on' : 'light'} style={{ '--far': Math.max(0, light[at]! - 1) }}>{picture(`lit-${tile(at)}`, at)}</g>
              ))}
              {/* A picture of its own, so that no light falls out through the outer wall. */}
              <svg x="0" y="0" width={cols} height={rows}>
                {floor.filter((at) => marks[at] === LAMP).map((at) => {
                  const { x, y } = xy(at, cols);
                  return <image key={at} class="glow" href={url('glow')} x={x - 0.5} y={y - 0.5} width={2} height={2} />;
                })}
              </svg>
            </>
          }
          over={
            <g class="told">
              {theirs.map((at) => box(at, 'theirs'))}
              {why && why.by !== hint!.cells[0] && box(why.by, 'by')}
              {hint?.cells.map((at) => box(at, 'here'))}
              {!over && met.map((at) => {
                const { x, y } = xy(at, cols);
                const d = `M${x + 0.69} ${y + 0.82}l0.08 0.08 0.14 -0.18`;
                return <g key={`m${at}`} class="met"><path d={d} class="behind" /><path d={d} /></g>;
              })}
              {clashes.map(([a, b]) => {
                const [from, to] = [xy(a, cols), xy(b, cols)];
                const d = `M${from.x + 0.5} ${from.y + 0.5}L${to.x + 0.5} ${to.y + 0.5}`;
                return <g key={`c${a}-${b}`} class="meet"><path d={d} class="behind" /><path d={d} /></g>;
              })}
              {[...clashing, ...crowded].map((at) => {
                const { x, y } = xy(at, cols);
                return (
                  <g key={`w${at}`}>
                    {crowded.includes(at) && box(at, 'crowded', 0.04)}
                    <g class="alarm" transform={`translate(${x + 0.8} ${y + 0.2})`}><circle r="0.19" /><path d="M0 -0.1V0.02M0 0.095V0.1" /></g>
                  </g>
                );
              })}
            </g>
          }
          spot={(place) => {
            const at = place as number;
            const { x, y } = xy(at, cols);
            const wall = walls[at]!;
            const what = wall === BLANK ? 'wall'
              : wall !== FLOOR ? `wall, ${wall}${met.includes(at) ? ', has its lamps' : crowded.includes(at) ? ', has too many lamps' : ''}`
              : marks[at] === LAMP ? `lamp${clashing.has(at) ? ', shines on another lamp' : ''}`
              : `${marks[at] === CROSS ? 'cross, ' : ''}${light[at] ? 'lit' : 'dark'}`;
            return { label: `row ${y + 1}, column ${x + 1}, ${what}` };
          }}
        />
      </div>
      <div class="keys" role="group" aria-label="What a tap puts" onMouseDown={(event) => event.preventDefault()}>
        {(['lamp', 'cross'] as const).map((one) => (
          <button key={one} type="button" class="put" aria-pressed={tool === one} disabled={!yourTurn} data-can={(yourTurn && tool !== one) || undefined} onClick={() => {
            kit.sound('tap');
            setTool(one);
          }}>
            <Part name={one} />
            <span>{one === 'lamp' ? 'Lamp' : 'Cross'}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** The outer wall, for a house of any shape: the corners of its picture as they are, and its sides drawn out. */
function Frame({ url, cols, rows, edge }: { url: string | undefined; cols: number; rows: number; edge: number }) {
  const ends = (long: number) => [[0, DRAWN, -edge, edge], [1 - DRAWN, DRAWN, long, edge]] as const;
  // The sides reach a little under the corners: edge to edge, the table would show through as a thin line.
  const under = edge / 3;
  const side = (long: number) => [[DRAWN, 1 - 2 * DRAWN, -under, long + 2 * under]] as const;
  const parts = ([[side(cols), ends(rows)], [ends(cols), side(rows)], [ends(cols), ends(rows)]] as const).flatMap(([across, down]) => across.flatMap((a) => down.map((b) => [a, b] as const)));
  return (
    <>
      {parts.map(([[u, wide, x, w], [v, high, y, h]], n) => (
        <svg key={n} x={x} y={y} width={w} height={h} viewBox={`${u} ${v} ${wide} ${high}`} preserveAspectRatio="none"><image href={url} width="1" height="1" /></svg>
      ))}
    </>
  );
}

/** The cells beside a wall that are dark and have nothing in them. */
function openBy(wall: number, { cols, walls, marks, light }: Sheet): number[] {
  const { x, y } = xy(wall, cols);
  return walls.flatMap((kind, at) => {
    const { x: a, y: b } = xy(at, cols);
    return Math.abs(a - x) + Math.abs(b - y) === 1 && kind === FLOOR && marks[at] === NONE && !light[at] ? [at] : [];
  });
}

// ---------- words ----------

function reason({ rule, by }: Why, { cells }: Action, board: Sheet): string {
  const { walls, marks } = board;
  const wall = walls[by]!;
  const isWall = wall !== FLOOR;
  switch (rule) {
    case 'wrong': return marks[by] === LAMP ? 'This lamp is in the wrong place' : 'This cross is in the wrong place';
    case 'need': return openBy(by, board).length === 1 ? `The marked ${wall} has only this place left` : `The marked ${wall} needs a lamp in every place left`;
    case 'only': return by === cells[0] ? 'Only a lamp right here can light this cell' : 'Only a lamp here can light the marked cell';
    case 'full': return wall === 0 ? 'No lamp stands beside a 0' : `The marked ${wall} has its lamps`;
    case 'short': return isWall ? `A lamp here leaves the marked ${wall} too few places` : 'A lamp here leaves the marked cell dark';
    case 'chain': return isWall ? `With a lamp here, the marked ${wall} goes wrong some steps on` : 'With a lamp here, the marked cell stays dark some steps on';
    case 'must': return isWall ? `Without a lamp here, the marked ${wall} goes wrong some steps on` : 'Without a lamp here, the marked cell stays dark some steps on';
  }
}

function status({ game, hint, over, seat }: Props): string {
  const { board, shared, done } = game;
  const { walls, marks, light, clashes, crowded } = board;
  if (hint?.why) return reason(hint.why, hint, board);
  if (over || (!shared && seat !== null && done.includes(seat))) return '';
  if (clashes.length) return 'Two lamps shine on each other';
  if (crowded.length) return `Too many lamps beside a ${walls[crowded[0]!]}`;
  if (!marks.includes(LAMP) && !marks.includes(CROSS)) return 'Tap a cell to put a lamp there';
  return walls.every((wall, at) => wall !== FLOOR || light[at]) ? 'All is lit, but a number still lacks a lamp' : '';
}

/** How much each has lit. */
function Extra({ game, of }: Props & { of: number }) {
  const { done, of: all } = game.progress[of]!;
  return (
    <>
      <span class="along" aria-hidden="true"><i style={{ width: `${(100 * done) / all}%` }} /></span>
      <span class="left">{done === all ? 'all lit' : `${all - done} dark`}</span>
    </>
  );
}

export default defineView<PuzzleView<Sheet>, Action>({ View, Extra, status, hint: true, timed: true, ends: 1700 });
