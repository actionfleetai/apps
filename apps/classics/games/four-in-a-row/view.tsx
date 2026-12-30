import { useEffect, useRef, useState } from 'preact/hooks';
import { Board, defineView, Part, still, useKit, type At, type Piece, type PlayProps } from '../../kit/web/index.ts';
import { landing, sizeOf, type Move, type State } from './rules.ts';

/** How far the picture of the rack reaches past its holes, in cells: art.py says the same. */
const SIDE = 0.5, OVER = 0.3, UNDER = 0.75;
/** The height of the row of discs in hand, above, and of the row of arrows, below. */
const HAND = 1.02, ARROWS = 0.8;
/** The shelf the rack stands on: how far under the holes its picture begins and its wood ends, how high the picture is, how far it goes past the rack. */
const SHELF = 0.57, FLOOR = 1.06, SHELF_HIGH = 0.7, PAST = 0.32;

/** The longest fall with its bounces, in ms: style.css has the same times. */
const FALL = 570;

const DISCS = ['light', 'dark', 'block'];
const NAMES = ['', 'light', 'dark', 'block'];

function View({ game, moves, play, hint, last }: PlayProps<State, Move>) {
  const { skin, sound } = useKit();
  const { cols, rows, at } = sizeOf(game.o);
  const box = useRef<HTMLDivElement>(null);
  /** The column pointed at, and whether a finger or a mouse is there now. */
  const [aim, setAim] = useState({ col: -1, on: false });
  /** Where a finger went down, and when the last one was lifted: the click that follows it is the same tap. */
  const down = useRef(false);
  const lifted = useRef(-1000);
  /** The move drawn last, and when. The first drawing after a move still has the aim of the move before. */
  const drawn = useRef({ n: -1, time: 0 });
  useEffect(() => void (drawn.current = { n: game.n, time: performance.now() }), [game.n]);
  useEffect(() => setAim(({ col }) => ({ col, on: false })), [game.n]);

  const drops = new Set(moves?.filter((move) => !move.pop).map((move) => move.col));
  const pops = new Set(moves?.filter((move) => move.pop).map((move) => move.col));
  const middle = (cols - 1) / 2;
  const near = (to: number) => [...drops].sort((a, b) => Math.abs(a - to) - Math.abs(b - to))[0] ?? -1;
  const hinted = hint && !hint.pop ? hint.col : -1;
  const held = hinted >= 0 ? hinted : near(aim.col < 0 ? middle : aim.col);
  const mine = DISCS[game.turn]!;

  /** A full column is sent too: the rules then say why not. */
  const choose = (to: At) => {
    const col = Number(String(to).slice(1));
    if (moves) void play(String(to)[0] === 'p' ? { col, pop: true } : { col });
  };
  /** What is under a finger: a column, an arrow below it, or nothing. */
  const under = (event: PointerEvent): At | null => {
    const area = box.current!.querySelector('.board')!.getBoundingClientRect();
    const unit = area.width / (cols + 2 * SIDE);
    const col = Math.floor((event.clientX - area.left) / unit - SIDE);
    const row = (event.clientY - area.top) / unit - HAND - OVER;
    if (col < 0 || col >= cols || event.clientY < area.top || event.clientY > area.bottom) return null;
    return row < rows + FLOOR ? `c${col}` : pops.has(col) ? `p${col}` : null;
  };
  const point = (event: PointerEvent) => {
    const to = under(event);
    if (String(to)[0] === 'c') setAim({ col: Number(String(to).slice(1)), on: true });
    else if (aim.on) setAim({ ...aim, on: false });
  };

  const fell = last?.notes.find((note) => note.kind === 'fall')?.data as { id: number } | undefined;
  const popped = last?.notes.find((note) => note.kind === 'pop')?.data as { col: number } | undefined;
  // The sound comes as the disc lands, not as it is let go.
  const heard = useRef(last?.n);
  useEffect(() => {
    if (!fell || heard.current === last?.n) return;
    heard.current = last?.n;
    const row = Math.floor(game.ids.indexOf(fell.id) / cols) + 1;
    const timer = setTimeout(() => sound('place'), still() ? 0 : (230 + row * 48) / 2);
    return () => clearTimeout(timer);
  }, [last?.n]);
  const line = game.won?.line ?? [];
  const pieces: Piece[] = game.cells.flatMap((one, cell) => {
    if (!one) return [];
    const lit = line.includes(cell);
    const fall = game.ids[cell] && game.ids[cell] === fell?.id ? `falls f${Math.floor(cell / cols) + 1}` : '';
    return [{ at: cell, id: one === 3 ? `block-${cell}` : game.ids[cell]!, part: DISCS[one - 1]!, label: NAMES[one]!, class: `${fall}${line.length && !lit ? ' dim' : ''}` }];
  });
  if (held >= 0) {
    const settled = drawn.current.n === game.n;
    // The next one is taken up once the last has fallen into the rack.
    pieces.push({ at: `h${held}`, id: `held-${game.n}`, part: mine, class: 'held', delay: settled ? 0 : 280 });
    // Where it would land shows only when the last one lies still: seen while that falls, it looks like a wrong move.
    const wait = Math.max(0, Math.round(FALL - (performance.now() - drawn.current.time)));
    if (settled && ((aim.on && held === aim.col) || hinted >= 0)) pieces.push({ at: landing(game, held), id: `ghost-${game.n}-${held}`, part: mine, class: hinted >= 0 ? 'ghost pointed' : 'ghost', delay: wait });
  }

  const said = (to: At): string => {
    const col = Number(String(to).slice(1));
    if (String(to)[0] === 'p') return `take your disc out of column ${col + 1}`;
    const discs = Array.from({ length: rows }, (_, up) => NAMES[game.cells[at(col, rows - 1 - up)]!]!).filter(Boolean);
    return `column ${col + 1}, from the bottom: ${discs.join(', ') || 'empty'}${discs.length === rows ? ', full' : ''}`;
  };
  const middleOf = (cell: number) => ({ cx: (cell % cols) + 0.5, cy: Math.floor(cell / cols) + 0.5 });
  const rack = skin.parts[`rack-${game.o.size}`], shelf = skin.parts.shelf;

  return (
    <div
      class={`rack${popped ? ' popped' : ''}`} ref={box}
      onPointerDown={(event) => { down.current = event.button === 0; point(event); }}
      onPointerMove={point}
      onPointerLeave={() => setAim((was) => ({ ...was, on: false }))}
      onPointerCancel={() => (down.current = false)}
      onPointerUp={(event) => {
        if (!down.current) return;
        down.current = false;
        lifted.current = performance.now();
        const to = under(event);
        if (to !== null) choose(to);
      }}
      onFocusCapture={(event) => {
        const col = /column (\d+)/.exec((event.target as HTMLElement).getAttribute('aria-label') ?? '');
        if (col && (event.target as HTMLElement).matches(':focus-visible')) setAim({ col: Number(col[1]) - 1, on: true });
      }}
    >
      <Board
        label="The rack" cols={cols} rows={rows} frame={[HAND + OVER, SIDE, FLOOR + (game.o.pop ? ARROWS : 0), SIDE]}
        cells={[...Array.from({ length: cols }, (_, col) => `c${col}`), ...[...pops].map((col) => `p${col}`)]}
        where={(to) => {
          if (typeof to === 'number') return [to % cols, Math.floor(to / cols)];
          const col = Number(to.slice(1));
          return [col, to[0] === 'p' ? rows + FLOOR : -OVER - HAND];
        }}
        can={(to) => (String(to)[0] === 'p' ? pops : drops).has(Number(String(to).slice(1)))}
        onTap={(to) => {
          if (performance.now() - lifted.current > 500) choose(to);
        }}
        spot={(to) => (String(to)[0] === 'p'
          ? { label: said(to), size: [1, ARROWS], class: hint?.pop && `p${hint.col}` === to ? 'out pointed' : 'out', content: <svg viewBox="-1 -1 2 2"><path d="M-.5 -.25 0 .3 .5 -.25" /></svg> }
          : { label: said(to), size: [1, HAND + OVER + rows + FLOOR] })}
        pieces={pieces}
        under={
          <>
            {shelf && <image href={shelf.url} x={-SIDE - PAST} y={rows + SHELF} width={cols + 2 * (SIDE + PAST)} height={SHELF_HIGH} preserveAspectRatio="none" />}
            <g class="holes">{game.cells.map((_, cell) => <circle key={cell} {...middleOf(cell)} r={0.45} />)}</g>
          </>
        }
        over={
          <>
            {[...drops].filter((col) => col !== held).map((col) => <path key={col} class="open" d={`M${col + 0.36} ${-OVER - 0.36}l.14 .15 .14 -.15`} />)}
            {rack && <image href={rack.url} x={-SIDE} y={-OVER} width={cols + 2 * SIDE} height={rows + OVER + UNDER} preserveAspectRatio="none" />}
            {hinted >= 0 && <circle class="hinted" {...middleOf(landing(game, hinted))} r={0.42} />}
            {game.last >= 0 && !line.length && <circle key={game.n} class="newest" {...middleOf(game.last)} r={0.41} />}
            {popped && <path class="newest" d={`M${popped.col + 0.34} ${rows + 0.3}l.16 .14 .16 -.14`} />}
            {line.map((cell) => <circle key={cell} class={game.o.lose ? 'lit wrong' : 'lit'} {...middleOf(cell)} r={0.42} />)}
          </>
        }
      />
    </div>
  );
}

/** Which discs are whose. */
function Extra({ of }: { of: number }) {
  return <Part name={DISCS[of]!} label={`${NAMES[of + 1]} discs`} />;
}

export default defineView<State, Move>({
  View, Extra, hint: true, sides: ['First', 'Second'],
  status({ game, moves, yourTurn, seats }) {
    if (!yourTurn || seats.filter((seat) => seat.you).length > 1) return null;
    if (game.o.lose) return `Do not make ${game.o.line === 5 ? 'five' : 'four'} in a row`;
    return game.o.pop && moves?.some((move) => move.pop) ? 'Drop a disc, or take one of yours out' : null;
  },
});
