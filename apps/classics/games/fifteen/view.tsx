import { useEffect, useRef, useState } from 'preact/hooks';
import { defineView, Part, still, timeText, useKit, useTicker, type PlayProps } from '../../kit/web/index.ts';
import type { PuzzleView } from '../../kit/rules/index.ts';
import { mayTap, slid, sliding, type Action, type Board, type Goal } from './rules.ts';

type Props = PlayProps<PuzzleView<Board>, Action>;

/** The rim of the tray for a tray four cells wide, in cells: as wide as in the picture. */
const RIM = 0.36;
const WAYS = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as const;

const moves = (n: number): string => (n === 1 ? '1 move' : `${n} moves`);
const isHome = (cells: number[], goal: number[]): boolean => cells.every((tile, at) => tile === goal[at]);

/** A tile that is being pushed, and how far, from 0 to 1. */
interface Push {
  at: number;
  id: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  /** The tiles that go with it. */
  els: HTMLElement[];
  far: number;
  /** Cells in a ms, towards the gap. */
  speed: number;
  time: number;
}

function View({ game, play, yourTurn, hint, table, options }: Props) {
  const { board, shared } = game;
  const { cols, rows, goal, faces } = board;
  const kit = useKit();
  const [named, setNamed] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  // A quick hand is ahead of the rules, and of the drawing: its taps are shown at once, and sent one
  // after another, for the table takes one at a time. `n` is how many taps were made before this one.
  const ahead = useRef<{ at: number; n: number }[]>([]);
  const sent = useRef(-1);
  const busy = useRef(false);
  const [, again] = useState(0);
  const queue = (taps: { at: number; n: number }[]) => {
    ahead.current = taps;
    again((n) => n + 1);
  };
  /** The tray with the taps that wait, and those taps. */
  const upToNow = () => {
    const waiting = ahead.current.filter(({ n }) => n >= board.taps);
    return { waiting, cols, slide: board.slide, cells: waiting.reduce((cells, { at }) => slid({ cols, cells }, at), board.cells) };
  };
  const now = upToNow();
  const { cells } = now;
  const send = ({ at, n }: { at: number; n: number }) => {
    sent.current = n;
    busy.current = true;
    void play({ at }).then((taken) => {
      busy.current = false;
      if (!taken) sent.current = -1;
      // Drawn again in any case, so that the next one goes.
      queue(taken ? ahead.current : []);
    });
  };
  useEffect(() => {
    sent.current = -1;
    queue([]);
  }, [table.round]);
  useEffect(() => {
    // What waits is asked again: a tap can come between the drawing and this.
    ahead.current = upToNow().waiting;
    const [next] = ahead.current;
    if (next && !busy.current && next.n === board.taps && sent.current !== next.n) send(next);
  });

  const solved = isHome(cells, goal);
  const can = (at: number, tray = now) => yourTurn && mayTap(tray, at) && !isHome(tray.cells, goal) && !(shared && table.seats.length > 1 && tray.waiting.length);
  /** A tile that is not in line shakes its head: a tap without an answer looks like a fault. */
  const stays = (at: number) => {
    kit.sound('refuse');
    kit.say(board.slide === 'line' ? 'Not in line with the gap' : 'Not beside the gap');
    if (!still()) root.current!.querySelector(`[data-at="${at}"]`)?.animate({ translate: ['0', '-4%', '4%', '-2%', '0'] }, 240);
  };
  const tap = (at: number) => {
    const tray = upToNow();
    if (!can(at, tray)) {
      if (yourTurn && at !== tray.cells.indexOf(0) && !isHome(tray.cells, goal) && !mayTap(tray, at)) stays(at);
      return;
    }
    const next = { at, n: board.taps + tray.waiting.length };
    queue([...tray.waiting, next]);
    if (!tray.waiting.length && !busy.current) send(next);
  };

  // ---------- pushing with a finger ----------

  const push = useRef<Push | null>(null);
  const skipClick = useRef(false);
  const down = (event: PointerEvent) => {
    if (event.button > 0 || push.current) return;
    skipClick.current = false;
    const tile = (event.target as HTMLElement).closest<HTMLElement>('[data-at]');
    const at = Number(tile?.dataset.at);
    if (!tile || !can(at)) return;
    const gap = cells.indexOf(0);
    const els = sliding(now, at).map((cell) => root.current!.querySelector<HTMLElement>(`[data-at="${cell}"]`)!);
    const level = Math.floor(at / cols) === Math.floor(gap / cols);
    push.current = { at, id: event.pointerId, x: event.clientX, y: event.clientY, dx: level ? Math.sign(gap - at) : 0, dy: level ? 0 : Math.sign(gap - at), els, far: 0, speed: 0, time: event.timeStamp };
  };
  const move = (event: PointerEvent) => {
    const one = push.current;
    if (!one || one.id !== event.pointerId) return;
    const size = one.els[0]!.offsetWidth;
    const gone = (event.clientX - one.x) * one.dx + (event.clientY - one.y) * one.dy;
    if (!skipClick.current) {
      if (Math.hypot(event.clientX - one.x, event.clientY - one.y) < 6) return;
      skipClick.current = true;
      root.current!.setPointerCapture(event.pointerId);
    }
    const far = Math.max(0, Math.min(1, gone / size));
    one.speed = 0.6 * ((far - one.far) / Math.max(1, event.timeStamp - one.time)) + 0.4 * one.speed;
    [one.far, one.time] = [far, event.timeStamp];
    for (const el of one.els) {
      el.dataset.held = '';
      el.style.translate = `${one.dx * far * size}px ${one.dy * far * size}px`;
    }
  };
  const up = (event: PointerEvent) => {
    const one = push.current;
    if (!one || one.id !== event.pointerId) return;
    push.current = null;
    for (const el of one.els) {
      delete el.dataset.held;
      el.style.translate = '';
    }
    // Far enough, or thrown.
    if (event.type === 'pointerup' && skipClick.current && (one.far > 0.42 || (one.far > 0.08 && one.speed > 0.0025))) tap(one.at);
  };

  const press = useRef<(event: KeyboardEvent) => void>(() => {});
  press.current = (event) => {
    const way = WAYS[event.key as keyof typeof WAYS];
    if (!way || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || document.querySelector('.sheet')) return;
    event.preventDefault();
    const gap = upToNow().cells.indexOf(0);
    // From the gap to the first tile that way, or to the last.
    const last = way[0] > 0 ? cols - 1 - (gap % cols) : way[0] < 0 ? gap % cols : way[1] > 0 ? rows - 1 - Math.floor(gap / cols) : Math.floor(gap / cols);
    const far = event.shiftKey && board.slide === 'line' ? last : Math.min(1, last);
    if (far) tap(gap + far * (way[0] + way[1] * cols));
  };
  useEffect(() => {
    const on = (event: KeyboardEvent) => press.current(event);
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, []);

  const shown = hint && !now.waiting.length ? hint : null;
  // They lean the way they are to go.
  const leaning = shown ? sliding(now, shown.at) : [];
  const gap = cells.indexOf(0);
  const lean = shown && { '--dx': Math.sign((gap % cols) - (shown.at % cols)), '--dy': Math.sign(Math.floor(gap / cols) - Math.floor(shown.at / cols)) };
  const picture = faces === 'picture';
  const label = (tile: number) => (picture ? 'piece' : 'tile') + ` ${tile}`;
  const across = cols + 2 * RIM * (cols / 4);
  const downwards = rows + 2 * RIM * (cols / 4);
  return (
    <div class={`fifteen ${faces}`} style={{ '--cols': cols, '--rows': rows, '--across': across, '--down': downwards, '--least': picture || rows > 4 ? '84px' : '72px' }}>
      <div class={`frame${solved ? ' solved' : ''}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <div class="frame-art" style={{ borderImageSource: `url("${kit.skin.parts.tray?.url}")` }} />
        <div class="tiles" ref={root} role="group" aria-label={`Tray, ${rows} rows of ${cols}`}>
          {[...goal].sort((a, b) => a - b).map((tile) => {
            const at = cells.indexOf(tile);
            const [x, y] = [at % cols, Math.floor(at / cols)];
            const home = goal.indexOf(tile);
            const place = { transform: `translate(${x * 100}%, ${y * 100}%)`, '--late': tile || goal.length };
            // The piece of the gap is laid in at the end.
            if (!tile) return picture && solved && <div key={tile} class="slider last" style={place}><Slice board={board} home={home} /></div>;
            const helps = shown?.aim?.length && shown.aim.includes(tile) && at !== shown.at;
            return (
              <button
                key={tile} type="button" class={`slider${helps ? ' aim' : ''}${shown?.at === at ? ' hinted' : ''}${leaning.includes(at) ? ' leans' : ''}`} style={{ ...place, ...lean }} data-at={at} data-can={can(at) || undefined} tabIndex={can(at) ? 0 : -1}
                aria-label={`${label(tile)}, row ${y + 1}, column ${x + 1}${at === home ? ', in place' : ''}`} onClick={() => skipClick.current || tap(at)}
              >
                <Part name={picture ? 'tile' : `tile-${tile}`} />
                {picture && <Slice board={board} home={home} />}
                {picture && named && !solved && <span class="name">{tile}</span>}
              </button>
            );
          })}
        </div>
      </div>
      <div class="aside">
        <Goals board={board} cells={cells} />
        <div class="words">
          <b>The goal</b>
          <span>{goalWords(options.goal as Goal, goal.length - 1, picture)}</span>
          {picture && <button type="button" class="names" data-can={!solved || undefined} disabled={solved} aria-pressed={named} onClick={() => setNamed(!named)}>{named ? 'Hide numbers' : 'Show numbers'}</button>}
        </div>
      </div>
    </div>
  );
}

/** The piece of the picture that belongs in a cell. A tray that is not square shows the middle of the picture. */
function Slice({ board: { cols, rows }, home }: { board: Board; home: number }) {
  const { url } = useKit().skin.parts.picture ?? {};
  const unit = Math.max(cols, rows);
  const x = (home % cols) + (unit - cols) / 2;
  const y = Math.floor(home / cols) + (unit - rows) / 2;
  return <span class="slice" style={{ backgroundImage: `url("${url}")`, backgroundSize: `${unit * 100}%`, backgroundPosition: `${(100 * x) / (unit - 1)}% ${(100 * y) / (unit - 1)}%` }} />;
}

const goalWords = (order: Goal, last: number, picture: boolean): string =>
  picture ? { rows: 'The whole picture', spiral: 'The gap in the middle', first: 'The gap in the first corner' }[order]
  : { rows: `1 to ${last}, then the gap`, spiral: `Round to the middle, 1 to ${last}`, first: `The gap, then 1 to ${last}` }[order];

/** How it must look in the end. Numbers that are in place are lit. */
function Goals({ board, cells }: { board: Board; cells: number[] }) {
  const { goal, faces } = board;
  return (
    <div class="goals" role="img" aria-label={`The goal: ${goal.map((tile) => tile || 'gap').join(' ')}`}>
      {goal.map((tile, at) => (
        <i key={at} class={!tile ? 'gap' : cells[at] === tile ? 'on' : ''}>{faces === 'picture' ? tile > 0 && <Slice board={board} home={at} /> : tile || ''}</i>
      ))}
    </div>
  );
}

// ---------- words ----------

const list = (tiles: number[]): string => (tiles.length > 1 ? `${tiles.slice(0, -1).join(', ')} and ${tiles.at(-1)}` : `${tiles[0]}`);

function status({ game, hint, seat, seats, over, yourTurn }: Props): string {
  const { board, shared, done, out, progress } = game;
  if (over) return '';
  if (hint) {
    const slide = board.faces === 'picture' ? 'Slide the marked tile' : `Slide ${board.cells[hint.at]}`;
    if (!hint.aim?.length) return `${slide}. Home in ${moves(hint.left ?? 1)}`;
    return board.faces === 'picture' ? slide : `${slide}. Next home: ${list(hint.aim)}`;
  }
  if (seat !== null && !shared) {
    if (done.includes(seat)) return 'You are home. Can anyone do it in fewer moves?';
    if (out.includes(seat)) {
      const first = done.reduce<number | null>((best, n) => (best === null || progress[n]!.score! < progress[best]!.score! ? n : best), null);
      return first === null ? 'No moves left' : `${seats[first]!.name} needed only ${moves(progress[first]!.score!)}`;
    }
  }
  const left = board.most - board.moves;
  if (left <= 100) return `${moves(left)} left`;
  if (!board.taps && yourTurn) return board.slide === 'line' ? 'Tap a tile in line with the gap' : 'Tap a tile beside the gap';
  return '';
}

/** Moves and time for whoever plays alone; in a race, how much of it is in place. */
function Extra({ game, of, side, table, over, now }: Props & { of: number }) {
  const { progress, shared } = game;
  const alone = progress.length === 1;
  useTicker(1000, alone && !over);
  const { done, of: all, score } = progress[of]!;
  if (alone) return <span class="tally"><span>{moves(score ?? 0)}</span><span>{timeText(Math.max(0, (over ? table.since : now()) - table.began))}</span></span>;
  if (shared && of) return null;
  return (
    <>
      <span class="along" role="img" aria-label={`${done} of ${all} in place`}><i style={{ width: `${(100 * done) / all}%` }} /></span>
      {(progress.length < 4 || of === side) && <span>{moves(score ?? 0)}</span>}
    </>
  );
}

export default defineView<PuzzleView<Board>, Action>({ View, Extra, status, hint: true, ends: 1700 });
