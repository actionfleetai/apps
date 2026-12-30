import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { Button, defineView, Icon, Part, still, type PlayProps } from '../../kit/web/index.ts';
import { leftOf, limitOf, type Move, type Seen, type Tile, type View as Game } from './rules.ts';
import { value, WAYS, type Join, type Way } from './tiles.ts';

type Props = PlayProps<Game, Move>;

/** How much of the board's picture is its edge, on each side. */
const EDGE = 0.04;
const SLIDE = 130;
/** A finger that has gone this far, in px, means it. */
const FAR = 22;

/** Which of the skin's pictures each ladder goes up by. The goal most play for is gold in all of them. */
const LOOKS: Record<Join, number[]> = {
  twos: [1, 2, 4, 5, 6, 7, 9, 11, 12, 13, 14, 15, 16, 17],
  threes: [1, 4, 6, 11, 13, 14, 15, 16, 17],
  fibonacci: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17],
};
const lookOf = (join: Join, step: number): number => LOOKS[join][Math.min(step, LOOKS[join].length) - 1]!;
const ARROW: Record<Way, string> = { up: 'M12 20V5M5 11l7-7 7 7', down: 'M12 4v15M5 13l7 7 7-7', left: 'M20 12H5M11 5l-7 7 7 7', right: 'M4 12h15M13 5l7 7-7 7' };
const KEYS: Record<string, Move['to']> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', z: 'back', Z: 'back', Backspace: 'back' };
/** As they lie on the screen, so that the Tab key goes the same way as the eye. */
const ROW: readonly Way[] = ['left', 'up', 'down', 'right'];
const TOWARDS: Record<Way, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

function Block({ join, step, plain }: { join: Join; step: number; plain?: boolean }) {
  const look = lookOf(join, step);
  const text = String(value(join, step));
  return (
    <>
      <Part name={`tile-${look}`} />
      {!plain && <span class="worth" data-long={text.length} style={{ color: `var(--c-on-${look})` }}>{text}</span>}
    </>
  );
}
const place = (at: number, size: number) => ({ '--x': at % size, '--y': Math.floor(at / size) });

/** The board, and what moves on it. Tiles are followed by their ids. */
function Bench({ board, nudge }: { board: Seen; nudge: { current: (way: Way) => void } }) {
  const { size, join } = board.o;
  const root = useRef<HTMLDivElement>(null);
  const seen = useRef(new Map<number, { at: number; gone: boolean }>());
  nudge.current = (way) => {
    const [x, y] = TOWARDS[way];
    if (!still()) root.current!.animate([{ translate: '0 0' }, { translate: `${x * 7}px ${y * 7}px` }, { translate: '0 0' }], { duration: 170, easing: 'ease-out' });
  };
  useLayoutEffect(() => {
    const before = seen.current;
    const now = new Map<number, { at: number; gone: boolean }>();
    const unit = (root.current!.clientWidth * (1 - 2 * EDGE)) / size;
    for (const el of root.current!.querySelectorAll<HTMLElement>('[data-id]')) {
      const [id, at, gone] = [Number(el.dataset.id), Number(el.dataset.at), el.classList.contains('gone')];
      now.set(id, { at, gone });
      const from = before.get(id);
      if (still() || !before.size || (from?.at === at && from.gone === gone)) continue;
      if (from) {
        const [x, y] = [((from.at % size) - (at % size)) * unit, (Math.floor(from.at / size) - Math.floor(at / size)) * unit];
        // A tile that has joined is seen on its way. Then the new one is in its place.
        el.animate([{ translate: `${x}px ${y}px`, opacity: 1 }, { translate: '0 0', opacity: 1 }], { duration: SLIDE, easing: 'cubic-bezier(.3,.1,.3,1)' });
      } else if (id === board.fresh) el.animate([{ scale: '0.3', opacity: 0 }, { scale: '1', opacity: 1 }], { duration: 150, delay: SLIDE * 0.8, easing: 'ease-out', fill: 'backwards' });
      else el.animate([{ scale: '0.9', opacity: 0 }, { scale: '1.13', opacity: 1, offset: 0.4 }, { scale: '1', opacity: 1 }], { duration: 210, delay: SLIDE * 0.75, easing: 'ease-out', fill: 'backwards' });
    }
    seen.current = now;
  }, [board]);
  const tiles = board.cells.flatMap((tile, at): (Tile & { at: number })[] => (tile ? [{ ...tile, at }] : []));
  const rows = Array.from({ length: size }, (_, row) => board.cells.slice(row * size, row * size + size).map((tile) => (tile ? value(join, tile.step) : 'empty')).join(', '));
  return (
    <div class="bench-fit">
      <div class="bench" ref={root} style={{ '--n': size }} role="img" aria-label={`Board. ${rows.join('. ')}`}>
        <Part name="board" class="bench-art" />
        {board.cells.map((_, at) => <Part key={`well-${at}`} name="well" class="at" style={place(at, size)} />)}
        {[
          ...board.joined.map((tile) => (
            <div key={tile.id} class="block at gone" data-id={tile.id} data-at={tile.at} style={place(tile.at, size)}><Block join={join} step={tile.step} /></div>
          )),
          ...tiles.map((tile) => (
            <div key={tile.id} class={`block at${board.goal && tile.step >= board.goal ? ' prize' : ''}`} data-id={tile.id} data-at={tile.at} data-place={value(join, tile.step)} style={place(tile.at, size)}>
              <Block join={join} step={tile.step} />
            </div>
          )),
        ]}
      </div>
    </div>
  );
}

/** Every tile from the first to the goal: what has been made is lit. */
function Ladder({ board }: { board: Seen }) {
  const { join } = board.o;
  const top = Math.max(board.goal || 9, board.best + (board.best >= board.goal ? 1 : 0));
  const first = Math.max(1, top - 11);
  return (
    <ol class="ladder" aria-label={`Made so far: ${value(join, board.best)}${board.goal ? ` of ${value(join, board.goal)}` : ''}`}>
      {Array.from({ length: top - first + 1 }, (_, k) => first + k).map((step) => (
        <li key={step} class="rung" data-made={step <= board.best || undefined} data-goal={step === board.goal || undefined}><Block join={join} step={step} /></li>
      ))}
    </ol>
  );
}

function Rival({ board, name }: { board: Seen; name: string }) {
  const { size, join } = board.o;
  return (
    <figure aria-hidden="true">
      <div class="rival" style={{ '--n': size }}>
        <Part name="board" class="bench-art" />
        {board.cells.map((tile, at) => tile && <span key={tile.id} class="at" style={place(at, size)}><Block join={join} step={tile.step} plain /></span>)}
      </div>
      <figcaption>{name}</figcaption>
    </figure>
  );
}

function View({ game, moves, play, hint, seat, seats, table }: Props) {
  const { board } = game;
  const can = new Set((moves ?? []).map((move) => move.to));
  // Taking back freely is counted only once it nears its end.
  const counted = board.o.undo > 0 || board.left < 50;
  const names = seats.filter((_, n) => n !== (seat ?? 0)).map((one) => one.name);
  const nudge = useRef<(way: Way) => void>(() => {});

  // Fast fingers are ahead of the rules: the next slide waits for the one that is on its way.
  const line = useRef<Move['to'][]>([]);
  const busy = useRef(false);
  const latest = useRef({ can, play });
  latest.current = { can, play };
  const pump = () => {
    const to = line.current[0];
    if (busy.current || !to) return;
    line.current.shift();
    if (!latest.current.can.has(to)) {
      if (WAYS.includes(to as Way) && latest.current.can.size) nudge.current(to as Way);
      return;
    }
    busy.current = true;
    void latest.current.play({ to }).finally(() => {
      busy.current = false;
      // After the page has drawn what came of it, and what can be done now.
      setTimeout(pump);
    });
  };
  const go = (to: Move['to']) => {
    line.current = [...line.current, to].slice(-3);
    pump();
  };

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const to = KEYS[event.key];
      if (!to || event.altKey || event.ctrlKey || event.metaKey || document.querySelector('.sheet') || (event.target as HTMLElement).closest?.('input, select')) return;
      event.preventDefault();
      go(to);
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  const press = useRef<{ x: number; y: number; id: number } | null>(null);
  // A swipe that begins and ends on one arrow is not a press of it too.
  const swiped = useRef(false);
  const drag = (event: PointerEvent) => {
    const from = press.current;
    if (!from || from.id !== event.pointerId) return;
    const [x, y] = [event.clientX - from.x, event.clientY - from.y];
    if (Math.max(Math.abs(x), Math.abs(y)) < FAR) return;
    press.current = null;
    swiped.current = true;
    go(Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up');
  };
  const lift = () => (press.current = null);

  return (
    <div
      class="slide"
      onPointerDown={(event) => {
        swiped.current = false;
        if (event.button <= 0) press.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
      }}
      onClickCapture={(event) => swiped.current && event.detail > 0 && event.stopPropagation()}
      onPointerMove={drag} onPointerUp={lift} onPointerCancel={lift}
    >
      <Ladder board={board} />
      <Bench key={`${table.round}-${seat}`} board={board} nudge={nudge} />
      <div class="side">
        {/* They come once you are done, so they take the place of what you no longer need. */}
        {!moves && game.others.length > 0 ? <div class="rivals">{game.others.map((one, n) => <Rival key={n} board={one} name={names[n]!} />)}</div> : <div class="keys">
          {ROW.map((way) => (
            <button key={way} type="button" class={`arrow ${way}`} data-can={can.has(way) || undefined} data-hint={hint?.to === way || undefined} disabled={!can.has(way)} aria-label={`Slide ${way}`} onClick={() => go(way)}>
              <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={ARROW[way]} /></svg>
            </button>
          ))}
          {board.o.undo ? (
            <button type="button" class="arrow back" data-can={can.has('back') || undefined} disabled={!can.has('back')} aria-label={`Take back${!counted ? '' : `, ${board.left} left`}`} title="Take back" onClick={() => go('back')}>
              <Icon name="undo" />
              {counted && <b>{board.left}</b>}
            </button>
          ) : null}
          {can.has('stop') && <Button class="finish" kind="main" data-can data-hint={hint?.to === 'stop' || undefined} onClick={() => go('stop')}>Finish</Button>}
        </div>}
      </div>
    </div>
  );
}

/** What joins, for the first few moves of a ladder that nobody knows by heart. */
const OPENING: Record<Join, string> = { twos: '', threes: 'Three alike in a line join. ', fibonacci: '1 and 1 join, 1 and 2, 2 and 3. ' };

/** The score, and in a race the best tile. */
function Extra({ game, seats, seat, of }: Props & { of: number }) {
  const { board } = game;
  const here = game.progress[of]!;
  const own = game.shared || of === (seat ?? 0);
  return (
    <>
      {seats.length > 1 && <span class="rung chip" data-made><Block join={board.o.join} step={here.done} /></span>}
      <span class="points">
        {seats.length === 1 && <small>Score </small>}
        <b>{here.score!.toLocaleString('en')}</b>
        {own && board.gained > 0 && <i key={board.made} aria-hidden="true">+{board.gained.toLocaleString('en')}</i>}
      </span>
    </>
  );
}

function status({ game, moves, over, seat, seats }: Props): string | null {
  const { board } = game;
  if (over || seat === null) return null;
  if (!moves) return 'You are done. The others play on';
  const goal = board.goal ? value(board.o.join, board.goal) : 0;
  if (!moves.some(({ to }) => WAYS.includes(to as Way))) return 'Nothing can slide. Take one back, or finish';
  const left = leftOf(board);
  const count = left === 1 ? 'The last move' : limitOf(board) || left <= 200 ? `${left} moves left` : '';
  if (goal && board.best >= board.goal) return `${goal} is made. ${count || 'Go on, or finish'}`;
  if (count) return count;
  const first = board.made < 4 ? OPENING[board.o.join] : '';
  return goal ? `${first}${seats.length > 1 && !game.shared ? 'First to' : 'Make'} ${goal}` : 'The highest score you can';
}

export default defineView<Game, Move>({ View, Extra, status, hint: true, ends: 1400 });
