import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Button, defineView, Part, still, useKit, type PlayProps } from '../../kit/web/index.ts';
import type { PuzzleView } from '../../kit/rules/index.ts';
import type { Move, Seen } from './rules.ts';

type Props = PlayProps<PuzzleView<Seen>, Move>;
type XY = readonly [number, number];

/** The two boards: the picture of each, and what it has round the cells, in cells: top, right, bottom, left. The way out has the most. */
const LONG = { part: 'board-long', edge: [1.2, 0.5, 0.5, 0.5] };
const BIG = { part: 'board-big', edge: [0.5, 0.5, 1.4, 0.5] };

/**
 * Pulls a piece as far towards `want` as it can be pushed without going through
 * another. `free` says which whole places it fits in. A finger is never quite
 * in line, so a piece that is nearly level with an opening slips into it.
 */
function pull(from: XY, want: XY, free: (x: number, y: number) => boolean): XY {
  let here = [...from] as [number, number];
  for (let k = 0; k < 8; k++) {
    const far = [want[0] - here[0], want[1] - here[1]];
    const axes = Math.abs(far[0]!) >= Math.abs(far[1]!) ? [0, 1] : [1, 0];
    const went = axes.some((axis) => {
      const other = here[1 - axis]!;
      const lane = Math.round(other);
      const off = Math.abs(other - lane);
      const way = Math.sign(far[axis]!);
      const fits = (n: number) => (axis === 0 ? free(n, lane) : free(lane, n));
      const back = way > 0 ? Math.floor(here[axis]! + 0.001) : Math.ceil(here[axis]! - 0.001);
      if (!way || off > 0.36 || !fits(back)) return false;
      let end = back;
      while (fits(end + way)) end += way;
      const to = way > 0 ? Math.min(want[axis]!, end) : Math.max(want[axis]!, end);
      // Slipping into line has to be worth it.
      if ((to - here[axis]!) * way < Math.max(0.002, off)) return false;
      here = axis === 0 ? [to, lane] : [lane, to];
      return true;
    });
    if (!went) break;
  }
  return here;
}

/** The places on the way from one to another, one step at a time. */
function route(from: number, to: number, places: ReadonlySet<number>, cols: number): number[] {
  const before = new Map([[from, -1]]);
  for (const at of before.keys()) {
    if (at === to) break;
    for (const next of [at - cols, at + cols, ...(at % cols ? [at - 1] : []), ...((at + 1) % cols ? [at + 1] : [])]) if ((places.has(next) || next === to) && !before.has(next)) before.set(next, at);
  }
  const way: number[] = [];
  for (let at = before.has(to) ? to : -1; at >= 0; at = before.get(at)!) way.unshift(at);
  return way.length ? way : [from, to];
}

function View({ game, seat, moves, play, hint, last, over, table }: Props) {
  const { yard, at: placed, name, least } = game.board;
  const { cols, rows, sizes, along, gate } = yard;
  const { part, edge } = along ? LONG : BIG;
  const [top, right, bottom, left] = edge as [number, number, number, number];
  const kit = useKit();
  const board = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<number | null>(null);
  /** Let go of, and on its way to the rules: it stays where it was put. */
  const [laid, setLaid] = useState<{ piece: number; to: number } | null>(null);
  useEffect(() => {
    setPicked(null);
    setLaid(null);
  }, [table.n, table.round]);

  const at = placed.map((one, n) => (laid?.piece === n ? laid.to : one));
  const xy = (place: number): XY => [place % cols, Math.floor(place / cols)];
  const slides = (moves ?? []).filter((move): move is Extract<Move, { piece: number }> => 'piece' in move);
  /** Where a piece can go, the nearest first. */
  const placesOf = (piece: number) => slides.filter((move) => move.piece === piece).map((move) => move.to);
  const send = (piece: number, to: number) => {
    setPicked(null);
    setLaid({ piece, to });
    void play({ piece, to }).then((taken) => taken || setLaid(null));
  };

  // What moved slides there from where it was seen last, round the corner if that is the way.
  const seen = useRef<number[]>([]);
  const dropped = useRef<{ piece: number; from: XY } | null>(null);
  const blocks = () => board.current!.querySelectorAll<HTMLElement>('.block');
  useLayoutEffect(() => {
    const unit = board.current!.clientWidth / (cols + left + right);
    const same = seen.current.length === at.length;
    for (const [n, el] of same && !still() ? [...blocks()].entries() : []) {
      const was = seen.current[n]!;
      if (was === at[n]) continue;
      const [x, y] = xy(at[n]!);
      const from = dropped.current?.piece === n ? [dropped.current.from] : route(was, at[n]!, new Set(placesOf(n)), cols).slice(0, -1).map(xy);
      const steps = [...from, [x, y] as const].map(([px, py]) => ({ translate: `${(px - x) * unit}px ${(py - y) * unit}px` }));
      el.animate(steps, { duration: dropped.current ? 90 : Math.min(460, 130 + 75 * from.length), easing: 'cubic-bezier(.4,.1,.3,1)' });
    }
    dropped.current = null;
    seen.current = at;
  });

  /** Why a piece stays where it is, since only its lines and the others round it show that. */
  const explain = (piece: number) => {
    const line = sizes[piece]![0] < sizes[piece]![1] ? ['up', 'down'] : ['left', 'right'];
    kit.sound('tap');
    kit.say(placesOf(piece).length ? `This one slides only ${line.join(' and ')}` : `No room to slide${along ? ` ${line.join(' or ')}` : ''}`);
  };

  // ---------- fingers, mice and pens ----------
  const held = useRef<{ piece: number; id: number; x: number; y: number; unit: number; start: XY; now: XY; way: XY; free: Set<number>; moved: boolean } | null>(null);
  const dragged = useRef(false);
  const down = (event: PointerEvent, piece: number) => {
    dragged.current = false;
    const places = placesOf(piece);
    if (event.button > 0 || held.current || !moves) return;
    const start = xy(at[piece]!);
    held.current = { piece, id: event.pointerId, x: event.clientX, y: event.clientY, unit: board.current!.clientWidth / (cols + left + right), start, now: start, way: [0, 0], free: new Set([at[piece]!, ...places]), moved: false };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  };
  const move = (event: PointerEvent) => {
    const one = held.current;
    if (!one || one.id !== event.pointerId) return;
    const by = [event.clientX - one.x, event.clientY - one.y] as const;
    if (!one.moved && Math.hypot(...by) < 6) return;
    if (!one.moved) setPicked(null);
    one.moved = true;
    const fits = (x: number, y: number) => x >= 0 && x < cols && one.free.has(y * cols + x);
    const now = pull(one.now, [one.start[0] + by[0] / one.unit, one.start[1] + by[1] / one.unit], fits);
    if (now[0] !== one.now[0] || now[1] !== one.now[1]) one.way = [now[0] - one.now[0], now[1] - one.now[1]];
    one.now = now;
    const el = event.currentTarget as HTMLElement;
    el.dataset.held = '';
    el.style.translate = `${(now[0] - one.start[0]) * one.unit}px ${(now[1] - one.start[1]) * one.unit}px`;
  };
  const up = (event: PointerEvent) => {
    const one = held.current;
    if (!one || one.id !== event.pointerId) return;
    held.current = null;
    if (!one.moved) return;
    dragged.current = true;
    const el = event.currentTarget as HTMLElement;
    delete el.dataset.held;
    el.style.translate = '';
    if (event.type !== 'pointercancel' && one.now[0] === one.start[0] && one.now[1] === one.start[1] && (along || one.free.size === 1)) return explain(one.piece);
    // A piece between two places goes on the way it was going, unless it had only just set off.
    const settle = (n: number, way: number) => (way > 0 ? Math.floor(n + 0.7) : way < 0 ? Math.ceil(n - 0.7) : Math.round(n));
    const [x, y] = [settle(one.now[0], one.way[0]), settle(one.now[1], one.way[1])];
    const to = y * cols + x;
    if (event.type !== 'pointercancel' && to !== at[one.piece]) {
      dropped.current = { piece: one.piece, from: one.now };
      return send(one.piece, to);
    }
    if (!still()) el.animate([{ translate: `${(one.now[0] - one.start[0]) * one.unit}px ${(one.now[1] - one.start[1]) * one.unit}px` }, { translate: '0 0' }], { duration: 120, easing: 'ease-out' });
  };
  const tap = (event: MouseEvent, piece: number) => {
    if (dragged.current) return void (dragged.current = false);
    const places = placesOf(piece);
    if (places.length === 1) return send(piece, places[0]!);
    if (places.length) {
      kit.sound('tap');
      return setPicked(picked !== piece ? piece : null);
    }
    setPicked(null);
    if (!moves) return;
    explain(piece);
    if (!still()) (event.currentTarget as HTMLElement).animate([{ translate: '0' }, { translate: '4px' }, { translate: '-4px' }, { translate: '2px' }, { translate: '0' }], 220);
  };
  /** One step at a time: a piece moved on is still the same move. */
  const key = (event: KeyboardEvent, piece: number) => {
    if (event.key === 'Escape') setPicked(null);
    const way = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[event.key];
    if (!way || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    if (placesOf(piece).includes(at[piece]! + way)) send(piece, at[piece]! + way);
  };

  // Each free cell that the picked piece can cover takes it there, to the nearest place that covers it.
  const cover = (place: number, [w, h]: readonly [number, number]) => Array.from({ length: w * h }, (_, k) => place + Math.floor(k / w) * cols + (k % w));
  const full = new Set(at.flatMap((place, n) => cover(place, sizes[n]!)));
  const goals = new Map<number, number>();
  if (picked !== null) for (const to of placesOf(picked)) for (const cell of cover(to, sizes[picked]!)) if (!full.has(cell) && !goals.has(cell)) goals.set(cell, to);

  const box = (place: number, [w, h]: readonly [number, number] = [1, 1]) => {
    const [x, y] = xy(place);
    return { '--x': x + left, '--y': y + top, '--w': w, '--h': h };
  };
  const look = sizes.map(([w, h], n) => (n === 0 ? `out-${w}x${h}` : `${w}x${h}-${'ab'[sizes.slice(1, n).filter((one) => one[0] === w && one[1] === h).length % 2]}`));
  const ways = (piece: number): string => {
    const here = at[piece]!;
    const open = placesOf(piece);
    const able = ([['up', -cols], ['down', cols], ['left', -1], ['right', 1]] as const).filter(([, by]) => open.includes(here + by)).map(([word]) => word);
    return able.length ? `can slide ${able.join(' and ')}` : 'cannot move';
  };
  const tip = hint && 'piece' in hint ? hint : null;
  const middle = (place: number, [w, h]: readonly [number, number]) => `${(place % cols) + w / 2} ${Math.floor(place / cols) + h / 2}`;
  const theirs = game.shared && last && last.seat !== seat ? (last.notes.find((note) => note.kind === 'slide')?.data as { piece: number; was: number } | undefined) : undefined;
  const again = moves?.some((one) => 'again' in one);
  const out = over !== null && at[0] === gate;

  return (
    <div class={`yard ${along ? 'long' : 'big'}`}>
      <div class="level">
        <span><b>{name}</b></span>
        <span class="least">Fewest <b>{least}</b></span>
        <Button kind="quiet" icon="again" disabled={!again} data-can={again || undefined} onClick={() => play({ again: true })}>Start again</Button>
      </div>
      <div class="board-fit">
        <div class="board" ref={board} role="group" aria-label={`${name}. The way out is at the ${along ? 'top' : 'bottom'}`} style={{ '--across': cols + left + right, '--down': rows + top + bottom }}>
          <Part name={part} class="board-art" />
          {theirs && <i class="mark was" style={box(theirs.was, sizes[theirs.piece])} />}
          {at.map((place, n) => {
            const able = placesOf(n).length > 0;
            const [w, h] = sizes[n]!;
            return (
              <button
                key={n} type="button" class={`block${out && n === 0 ? ' leaves' : ''}`} style={box(place, sizes[n])} data-can={able || undefined} data-picked={picked === n || undefined} data-hint={tip?.piece === n || undefined}
                data-place={`piece ${n + 1}`} aria-pressed={picked === n}
                aria-label={`${n === 0 ? 'The one to bring out' : `Piece ${n + 1}`}, ${w} by ${h}, column ${(place % cols) + 1}, row ${Math.floor(place / cols) + 1}, ${ways(n)}`}
                onPointerDown={(event) => down(event, n)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={(event) => tap(event, n)} onKeyDown={(event) => key(event, n)}
              >
                <Part name={look[n]!} />
              </button>
            );
          })}
          {[...goals].map(([cell, to]) => (
            <button key={`to${cell}`} type="button" class="spot" data-state="to" data-can style={box(cell)} aria-label={`Slide to column ${(to % cols) + 1}, row ${Math.floor(to / cols) + 1}`} onClick={() => send(picked!, to)} />
          ))}
          {tip && (
            <Arrow edge={[top, right, bottom, left]} cols={cols} rows={rows}>
              <path d={`M${route(at[tip.piece]!, tip.to, new Set(placesOf(tip.piece)), cols).map((place) => middle(place, sizes[tip.piece]!)).join('L')}`} />
            </Arrow>
          )}
        </div>
      </div>
    </div>
  );
}

/** The way a hint points, drawn over the pieces in cells. */
function Arrow({ edge: [top, right, bottom, left], cols, rows, children }: { edge: readonly [number, number, number, number]; cols: number; rows: number; children: ComponentChildren }) {
  return (
    <svg class="lines over arrow" viewBox={`${-left} ${-top} ${cols + left + right} ${rows + top + bottom}`} aria-hidden="true">
      <defs>
        <marker id="tip" viewBox="0 0 4 4" refX="1.6" refY="2" markerWidth="3.4" markerHeight="3.4" orient="auto"><path d="M0.6 0.3L3.4 2L0.6 3.700z" /></marker>
      </defs>
      {children}
    </svg>
  );
}

const count = (n: number) => `${n} ${n === 1 ? 'move' : 'moves'}`;
function Extra({ game, of }: Props & { of: number }) {
  return <span>{count(game.progress[of]!.score ?? 0)}</span>;
}
function status({ game, hint, seat }: Props): string {
  const { board } = game;
  if (hint && 'piece' in hint) return hint.left === 1 ? 'Follow the arrow, and it is out' : `Follow the arrow: ${hint.left ?? 0} to go`;
  // It ends for good there, so nobody should come to it unawares.
  if (seat !== null && board.rest <= 100) return board.rest ? `The yard closes in ${board.rest} ${board.rest === 1 ? 'slide' : 'slides'}` : '';
  return board.moves === 0 && seat !== null ? `Bring the star out at the ${board.yard.along ? 'top' : 'bottom'}` : '';
}

export default defineView<PuzzleView<Seen>, Move>({ View, Extra, status, hint: true, ends: 1750 });
