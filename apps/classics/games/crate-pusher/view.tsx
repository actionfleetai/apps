import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Button, defineView, Icon, Part, still, useKit, type PlayProps } from '../../kit/web/index.ts';
import type { PuzzleView } from '../../kit/rules/index.ts';
import { LEVELS } from './levels.ts';
import { filled, reach, read, walk, ways } from './logic.ts';
import type { Action, YardView } from './rules.ts';

type Props = PlayProps<PuzzleView<YardView>, Action>;

/** How high a cell is drawn for a width of 1: the pictures are taken from 58 degrees up. */
const HIGH = 0.85;
/** What rises above the first row, and falls below the last. */
const [ABOVE, BELOW] = [0.2, 0.12];
const FACES = ['right', 'down', 'left', 'up'];
const KEYS: Record<string, number> = { ArrowRight: 0, ArrowDown: 1, ArrowLeft: 2, ArrowUp: 3, d: 0, s: 1, a: 2, w: 3 };
/** One step of the worker, in ms: with a crate he is slower, and a long walk is a run. */
const PUSH = 135;
const WALK = 80;
const MOST_WALK = 480;

/** What is on the floor while things move: a little behind what is true. */
interface Shown {
  walker: number;
  looks: number;
  crates: number[];
  pace: number;
}
interface Drag {
  id: number;
  x: number;
  y: number;
  /** The crate that is held, or -1 for a swipe across the floor. */
  crate: number;
  moved: boolean;
}

function View(props: Props) {
  const { game, play, yourTurn, over, hint, last, seat, table } = props;
  const { board, shared } = game;
  const { map, crates, walker, looks, solved, stuck, moves } = board;
  const kit = useKit();
  const room = read(map);
  const { cols, rows, wall, marks, steps } = room;
  const floor = useRef<HTMLDivElement>(null);

  const [picked, setPicked] = useState<number | null>(null);
  const [near, setNear] = useState<number | null>(null);
  const [plan, setPlan] = useState(false);
  useEffect(() => {
    setPicked(null);
    setNear(null);
  }, [table.n, table.round]);
  useEffect(() => setPlan(false), [board.n, table.round]);

  // ---------- motion: the last act, one step after another ----------

  const truth: Shown = { walker, looks, crates, pace: 0 };
  const [shown, setShown] = useState<Shown>(truth);
  const seen = useRef(last?.n);
  const timers = useRef<number[]>([]);
  const busyUntil = useRef(0);
  useLayoutEffect(() => {
    if (seen.current === last?.n) return;
    seen.current = last?.n;
    if (last && last.seat >= 0 && last.seat !== seat && !shared) return;
    for (const timer of timers.current) clearTimeout(timer);
    timers.current = [];
    busyUntil.current = 0;
    const cells = (last?.notes.find((note) => note.kind === 'walk' || note.kind === 'slide')?.data as { cells: number[] } | undefined)?.cells;
    // From where the floor is seen to be: when that does not lead here, it is simply set right.
    let now = shown;
    if (!cells || still() || !steps.includes(cells[0]! - now.walker) || now.crates.length !== crates.length) return setShown(truth);
    const frames: Shown[] = [];
    let walks = 0;
    for (const cell of cells) {
      const crate = now.crates.indexOf(cell);
      const way = steps.indexOf(cell - now.walker);
      if (crate < 0) walks++;
      now = { walker: cell, looks: way, crates: now.crates.map((one) => (one === cell ? one + steps[way]! : one)), pace: crate < 0 ? WALK : PUSH };
      frames.push(now);
    }
    if (now.crates.join() !== crates.join()) return setShown(truth);
    let at = 0;
    for (const frame of frames) {
      if (frame.pace === WALK) frame.pace = Math.min(WALK, Math.round(MOST_WALK / walks));
      timers.current.push(window.setTimeout(() => setShown(frame), at));
      at += frame.pace;
    }
    busyUntil.current = performance.now() + at;
  });
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // ---------- doing something ----------

  /** Steps asked for by keys and swipes while the last one is still on its way. */
  const wants = useRef<number[]>([]);
  const sent = useRef(false);
  const can = yourTurn && !solved && !plan;
  /** He ran into something: which way, and how often so far. */
  const [bump, setBump] = useState<{ way: number; n: number } | null>(null);
  /** A crate that was asked to move and cannot: it shakes, and the page says why. */
  const [shaken, setShaken] = useState<{ crate: number; n: number } | null>(null);
  const refuse = (crate: number, why: string) => {
    kit.sound('refuse');
    kit.say(why);
    setShaken((was) => ({ crate, n: (was?.n ?? 0) + 1 }));
  };
  const cannot = (crate: number) => {
    const full = filled(room, crates);
    refuse(crate, steps.some((by) => !full[crate - by] && !full[crate + by]) ? 'No way to get behind it' : 'There is no room to push it');
  };
  const step = (way: number) => {
    setPicked(null);
    if (!can) return;
    const to = walker + steps[way]!;
    const full = filled(room, crates);
    const heavy = crates.includes(to) && full[to + steps[way]!];
    if (wall[to] || heavy) {
      if (heavy) refuse(to, crates.includes(to + steps[way]!) ? 'Two in a row are too heavy' : 'There is a wall behind it');
      else kit.sound('refuse');
      wants.current = [];
      setBump((was) => ({ way, n: (was?.n ?? 0) + 1 }));
    } else {
      sent.current = true;
      void play({ to }).finally(() => {
        sent.current = false;
        // Once the page has drawn where he is now.
        pump.current = window.setTimeout(next, 20);
      });
    }
  };
  const go = useRef(step);
  go.current = step;
  const pump = useRef(0);
  const want = (way: number) => {
    if (wants.current.length < 3) wants.current.push(way);
    next();
  };
  const next = () => {
    clearTimeout(pump.current);
    if (!wants.current.length || sent.current) return;
    // The next step begins as the last one ends, so that a held key is a steady walk.
    const wait = busyUntil.current - performance.now() - 25;
    if (wait > 0) pump.current = window.setTimeout(next, wait);
    else go.current(wants.current.shift()!);
  };
  useEffect(() => () => clearTimeout(pump.current), []);

  const goes = picked === null || !can ? null : ways(room, crates, picked, walker);
  const before = can ? reach(steps, filled(room, crates), walker) : null;
  const movable = new Set(can ? crates.filter((crate) => ways(room, crates, crate, walker).size) : []);
  const pick = (crate: number | null) => {
    if (crate !== null) kit.sound('tap');
    setPicked(crate);
  };
  const tap = (cell: number) => {
    if (!can) return;
    if (picked !== null && goes?.has(cell)) return void play({ crate: picked, to: cell });
    if (crates.includes(cell)) {
      if (picked === cell) {
        // Tapped again: a push straight on, if he stands beside it.
        const way = steps.indexOf(cell - walker);
        const on = way < 0 ? -1 : cell + steps[way]!;
        return goes?.has(on) ? void play({ crate: cell, to: on }) : pick(null);
      }
      if (movable.has(cell)) return pick(cell);
      return cannot(cell);
    }
    pick(null);
    if (cell !== walker && before && before[cell]! >= 0) void play({ to: cell });
  };

  // ---------- fingers ----------

  const press = useRef<Drag | null>(null);
  const [held, setHeld] = useState<{ crate: number; dx: number; dy: number } | null>(null);
  const skip = useRef(false);
  const unit = () => floor.current!.clientWidth / cols;
  const cellAt = (x: number, y: number): number => {
    const box = floor.current!.getBoundingClientRect();
    const [col, row] = [Math.floor((x - box.left) / unit()), Math.floor((y - box.top) / unit() / HIGH - ABOVE / HIGH)];
    return col < 0 || row < 0 || col >= cols || row >= rows ? -1 : row * cols + col;
  };
  /** Where the held crate would go: the nearest cell it can be pushed to. */
  const aim = (crate: number, x: number, y: number): number | null => {
    const box = floor.current!.getBoundingClientRect();
    const [px, py] = [(x - box.left) / unit(), ((y - box.top) / unit() - ABOVE) / HIGH];
    let [best, near]: [number | null, number] = [null, 0.95];
    for (const cell of ways(room, crates, crate, walker).keys()) {
      const far = Math.hypot(px - (cell % cols) - 0.5, py - Math.floor(cell / cols) - 0.5);
      if (far < near) [best, near] = [cell, far];
    }
    return best;
  };
  const down = (event: PointerEvent) => {
    if (event.button > 0 || !can) return;
    skip.current = false;
    const cell = cellAt(event.clientX, event.clientY);
    press.current = { id: event.pointerId, x: event.clientX, y: event.clientY, crate: crates.includes(cell) ? cell : -1, moved: false };
  };
  const move = (event: PointerEvent) => {
    const one = press.current;
    if (!one || one.id !== event.pointerId) return;
    const [dx, dy] = [event.clientX - one.x, event.clientY - one.y];
    if (one.crate < 0) {
      // Across the floor: one step for each stretch of the finger, as on a touch pad.
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 30) return;
      if (!one.moved) floor.current!.setPointerCapture(event.pointerId);
      Object.assign(one, { x: event.clientX, y: event.clientY, moved: true });
      return want(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : 2) : dy > 0 ? 1 : 3);
    }
    if (!one.moved) {
      if (Math.hypot(dx, dy) < 7) return;
      one.moved = true;
      if (!movable.has(one.crate)) {
        // It stays where it is, and so does he: nobody means to drive off by pulling at a crate.
        press.current = null;
        skip.current = true;
        return cannot(one.crate);
      }
      floor.current!.setPointerCapture(event.pointerId);
      pick(one.crate);
    }
    setHeld({ crate: one.crate, dx: dx / unit(), dy: dy / unit() });
    setNear(aim(one.crate, event.clientX, event.clientY));
  };
  const up = (event: PointerEvent) => {
    const one = press.current;
    if (!one || one.id !== event.pointerId) return;
    press.current = null;
    skip.current = one.moved;
    if (!one.moved || one.crate < 0) return;
    const to = event.type === 'pointercancel' ? null : aim(one.crate, event.clientX, event.clientY);
    setHeld(null);
    setNear(null);
    setPicked(null);
    if (to !== null) void play({ crate: one.crate, to });
  };

  // ---------- keys ----------

  const keys = useRef<(event: KeyboardEvent) => void>(() => {});
  keys.current = (event) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || document.querySelector('.sheet')) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (key in KEYS) {
      if (plan) return;
      want(KEYS[key]!);
    } else if (key === 'Escape') {
      setPicked(null);
      setPlan(false);
    } else if (!yourTurn) return;
    else if (key === 'z' || key === 'Backspace') board.back && play({ do: 'back' });
    else if (key === 'r') board.undo && moves > 0 && play({ do: 'again' });
    else if (key === 'Enter' && solved && !(event.target as HTMLElement).closest('button')) void play({ do: 'next' });
    else return;
    event.preventDefault();
  };
  useEffect(() => {
    const on = (event: KeyboardEvent) => keys.current(event);
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, []);

  // ---------- the floor ----------

  const at = (cell: number, z = 0) => ({ '--x': cell % cols, '--y': Math.floor(cell / cols), zIndex: 10 + Math.floor(cell / cols) * 10 + z });
  const name = (cell: number) => `row ${Math.floor(cell / cols)}, column ${cell % cols}`;
  const hinted = hint && 'to' in hint ? hint : null;
  const pointed = hinted?.to ?? near;
  const cells = [...wall.keys()].filter((cell) => !wall[cell]);
  const slabs = `url("${kit.skin.parts.floor?.url}")`;
  // Bad news waits until it can be seen.
  const arrived = shown.crates.join() === crates.join();
  // The way he would push it, drawn on the floor before it is done.
  const trace = (crate: number, to: number): string => {
    let on = crate;
    const line = [on, ...(ways(room, crates, crate, walker).get(to) ?? []).map((way) => (on += steps[way]!))];
    return line.map((cell, n) => `${n ? 'L' : 'M'}${(cell % cols) + 0.5} ${(Math.floor(cell / cols) + 0.5) * HIGH + ABOVE}`).join('');
  };
  const from = hinted ? ((hinted as { crate?: number }).crate ?? null) : picked;

  return (
    <div class="yard" data-plan={plan || undefined}>
      <div class="yard-fit" style={{ '--cols': cols, '--tall': rows * HIGH + ABOVE + BELOW }}>
        <div
          class="yard-floor" ref={floor} role="group" aria-label={`Level ${board.n}, seen from above`} data-solved={(solved && arrived) || undefined} style={{ '--pace': `${shown.pace}ms` }} key={`${table.round}-${board.n}-${map}`}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        >
          {cells.map((cell) => <i key={`f${cell}`} class="slab" style={{ ...at(cell), zIndex: 0, backgroundImage: slabs }} />)}
          {cells.map((cell) => {
            const crate = crates.indexOf(cell);
            const does = goes?.has(cell) || movable.has(cell) || (crate < 0 && cell !== walker && !!before && before[cell]! >= 0);
            const what = crate >= 0 ? (marks.includes(cell) ? 'crate, home' : stuck.includes(cell) ? 'crate, stuck' : 'crate') : cell === walker ? 'worker' : marks.includes(cell) ? 'mark' : '';
            return (
              <button
                key={cell} type="button" class="cell" tabIndex={-1} data-can={does || undefined} data-goes={goes?.has(cell) || undefined} data-over={pointed === cell || undefined}
                style={{ ...at(cell), zIndex: goes?.has(cell) ? 400 : 1 }}
                aria-label={[name(cell), what, goes?.has(cell) ? 'the crate can go here' : ''].filter(Boolean).join(', ')}
                onClick={() => {
                  if (skip.current) skip.current = false;
                  else tap(cell);
                }}
              />
            );
          })}
          {marks.map((cell) => <Part key={`m${cell}`} name="mark" class="thing flat" style={at(cell, -8)} />)}
          {[...map.replaceAll('/', '')].map((letter, cell) => letter === '#' && <Part key={`w${cell}`} name={`wall-${1 + ((cell * 7 + Math.floor(cell / cols) * 3) % 5 > 2 ? 1 : 0)}`} class="thing" style={at(cell)} />)}
          {shown.crates.map((cell, n) => {
            const home = marks.includes(cell);
            const lifted = held && held.crate === cell;
            return (
              <div
                key={`c${n}`} class="thing crate" data-home={home || undefined} data-stuck={(arrived && stuck.includes(cell)) || undefined} data-picked={(cell === from && !solved) || undefined}
                style={at(cell, 2)}
              >
                <span key={shaken?.crate === cell ? shaken.n : 0} class={shaken?.crate === cell ? 'shake' : ''}>
                  <Part name="crate" />
                  <Part name="crate-home" />
                </span>
                {lifted && <Part name="crate" class="ghost" style={{ translate: `${(held.dx * 100) / 1.5}% ${(held.dy * 100) / 1.45}%` }} />}
              </div>
            );
          })}
          <div class="thing worker" key="worker" style={at(shown.walker, 3)} data-going={shown.pace > 0 || undefined}>
            <span key={bump?.n} class={bump ? 'bump' : ''} style={bump ? { '--bx': [1, 0, -1, 0][bump.way], '--by': [0, 1, 0, -1][bump.way] } : undefined}>
              {FACES.map((face, way) => <Part key={face} name={`worker-${face}`} class={way === shown.looks ? '' : 'off'} />)}
            </span>
          </div>
          <svg class="traces" viewBox={`0 0 ${cols} ${rows * HIGH + ABOVE + BELOW}`} aria-hidden="true">
            {from !== null && pointed !== null && <path d={trace(from, pointed)} />}
          </svg>
          {goes && !held && [...goes.keys()].map((cell) => <i key={`g${cell}`} class={`dot${marks.includes(cell) ? ' ring' : ''}`} style={{ ...at(cell), zIndex: 410 }} />)}
          {pointed !== null && <i class="aim" style={{ ...at(pointed), zIndex: 411 }} />}
        </div>
      </div>
      {plan && <Levels {...props} onClose={() => setPlan(false)} />}
      <div class="tools">
        {over ? null : solved && arrived ? (
          <Button kind="main" class="on-to" data-can={yourTurn || undefined} disabled={!yourTurn} onClick={() => play({ do: 'next' })}>Next level</Button>
        ) : (
          <>
            {board.undo && <Tool sign="undo" text="Undo" can={yourTurn && board.back} onTap={() => play({ do: 'back' })} />}
            {board.undo && <Tool sign="again" text="Restart" can={yourTurn && moves > 0} onTap={() => play({ do: 'again' })} />}
          </>
        )}
        {!over && board.levels.length > 1 && <Tool sign="list" text="Levels" can={yourTurn} on={plan} onTap={() => setPlan(!plan)} />}
      </div>
    </div>
  );
}

// ---------- the levels ----------

function Levels({ game: { board }, play, yourTurn, onClose }: Props & { onClose(): void }) {
  const { set, levels, n, done } = board;
  // Without taking back, a level once begun is played to its end.
  const free = yourTurn && (board.undo || board.solved || !board.pushes);
  return (
    <div class="levels" role="group" aria-label="Levels">
      <header>
        <b>{done.filter(Boolean).length} of {levels.length} solved</b>
        <Button kind="quiet" icon="close" aria-label="Close" data-can onClick={onClose} />
      </header>
      <ol>
        {levels.map((level, k) => (
          <li key={level}>
            <button
              type="button" class="level" data-can={(free && level !== n) || undefined} aria-current={level === n || undefined} disabled={!free && level !== n}
              aria-label={`Level ${level}${level === n ? ', on the floor now' : ''}${done[k] ? `, solved with ${done[k]}` : ''}`}
              onClick={() => (level === n ? onClose() : play({ do: 'level', n: level }))}
            >
              {set === 'random' ? <span class="dice">?</span> : <Small map={LEVELS[set][level - 1]![0]} />}
              <span>
                <b>{level}</b>
                {done[k]! > 0 && <small><Icon name="check" />{done[k]}</small>}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** A level in little. */
function Small({ map }: { map: string }) {
  const { cols, rows, wall, marks, crates } = read(map);
  const cells = (some: number[], kind: string, inset = 0) => some.map((cell) => <rect key={`${kind}${cell}`} class={kind} x={(cell % cols) + inset} y={Math.floor(cell / cols) + inset} width={1 - 2 * inset} height={1 - 2 * inset} />);
  const letters = map.replaceAll('/', '');
  return (
    <svg viewBox={`0 0 ${cols} ${rows}`} aria-hidden="true">
      {cells([...wall.keys()].filter((cell) => letters[cell] === '#'), 'plan-wall', -0.01)}
      {cells([...wall.keys()].filter((cell) => !wall[cell]), 'plan-floor', -0.01)}
      {marks.map((cell) => <circle key={cell} cx={(cell % cols) + 0.5} cy={Math.floor(cell / cols) + 0.5} r={0.22} />)}
      {cells(crates, 'plan-crate', 0.12)}
    </svg>
  );
}

function Tool({ sign, text, can, on, onTap }: { sign: string; text: string; can: boolean; on?: boolean; onTap(): void }) {
  return (
    <button type="button" class="tool" data-can={can || undefined} disabled={!can} aria-pressed={on} onClick={onTap}>
      <Icon name={sign} />
      <span>{text}</span>
    </button>
  );
}

// ---------- words ----------

function status({ game, hint, over, options }: Props): string {
  const { board } = game;
  if (over) return '';
  if (hint) return 'crate' in hint ? 'Push it along the line' : 'do' in hint && hint.do === 'back' ? 'I see no way home from here. Undo helps' : '';
  if (board.solved) return `Level ${board.n} solved${board.pushes === board.least ? ' in the fewest pushes' : ''}`;
  if (board.stuck.length) return board.undo ? 'A crate is stuck there. Undo helps' : 'A crate is stuck there';
  if (board.moves) return '';
  return options.set === 'first' && board.n === 1 ? 'Drag the crate onto its mark' : options.set === 'first' && board.n === 2 ? 'Or tap a crate, then a dot' : '';
}

/** Alone: which level, the pushes so far and the fewest there are. In a race: how far along each is. */
function Extra({ game, of, side }: Props & { of: number }) {
  const { board, progress, shared } = game;
  const { done, of: all } = progress[of]!;
  if (of !== side) return shared ? null : <span>{board.levels.length > 1 ? `${done} of ${all}` : `${done} of ${all} home`}</span>;
  return (
    <dl class="counts">
      {board.levels.length > 1 && <div><dt>Level</dt><dd>{board.n}</dd></div>}
      <div><dt>Pushes</dt><dd>{board.pushes}</dd></div>
      <div><dt>Fewest</dt><dd>{board.least}</dd></div>
      {progress.length === 1 && <div><dt>Steps</dt><dd>{board.moves}</dd></div>}
    </dl>
  );
}

export default defineView<PuzzleView<YardView>, Action>({ View, Extra, status, hint: true, ends: 1500 });
