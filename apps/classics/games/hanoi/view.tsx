import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Board, defineView, still, useKit, usePick, type At, type Piece, type PlayProps } from '../../kit/web/index.ts';
import type { PuzzleView } from '../../kit/rules/index.ts';
import type { Board as Tower, Move } from './rules.ts';

type Props = PlayProps<PuzzleView<Tower>, Move>;

// The pictures' own measures, in cells: see art.py. A disc's picture is as wide
// as a peg's part of the board, and one disc is one cell high.
const LANE = 4;
/** The stand is a little wider than its pegs need. */
const RIM = 0.25;
/** The foot of a held disc, and the tips of the pegs under it. */
const HELD = 1.5;
const TIP = 2.05;
/** From the tips down to the highest a tower can be. */
const FREE = 0.75;
/** From a disc's foot up to the edge of its picture. */
const FOOT = 1.5;

interface Spot {
  x: number;
  y: number;
}

/** The sizes in play, spread over all that are drawn: three discs are still a small, a middle and a large one. */
const spread = (size: number, sizes: number, all: number) => 1 + Math.round(((size - 1) * (all - 1)) / (sizes - 1));
/** What a disc is: its size, and which of the two colours. */
const kindOf = (disc: number, { sizes, two }: Tower) => ({ size: disc > sizes ? disc - sizes : disc, colour: !two ? 'disc' : disc > sizes ? 'dark' : 'light' });
/** Which of the pictures of its colour, from 1. */
const drawnOf = (disc: number, board: Tower) => spread(kindOf(disc, board).size, board.sizes, board.two ? 4 : 9);
const partOf = (disc: number, board: Tower) => `${kindOf(disc, board).colour}-${drawnOf(disc, board)}`;
/** Half as wide as its picture shows it, in cells: RADII and PAIRS in art.py. */
const radiusOf = (disc: number, board: Tower) => (board.two ? 0.76 + (1.12 * (drawnOf(disc, board) - 1)) / 3 : 0.62 + (1.26 * (drawnOf(disc, board) - 1)) / 8);
/** On the stand there is room for a soft shadow. On a disc it lies flat on the top, and never reaches past it into the air. */
function shadowOf(disc: number, under: number | undefined, board: Tower) {
  const radius = radiusOf(disc, board);
  if (under === undefined) return <i style={{ width: `${50 * radius + 14}%` }} />;
  const reach = Math.min(radius + 0.24, radiusOf(under, board) - 0.14);
  return <i class="flat" style={{ width: `${50 * reach}%`, height: `${26 * reach}%` }} />;
}
function nameOf(disc: number, board: Tower): string {
  const { size, colour } = kindOf(disc, board);
  return `${board.two ? `${colour} ` : ''}disc ${size}`;
}
/** The most discs one peg can hold; the pegs are never shorter than four. */
const highest = ({ sizes, two }: Tower) => Math.max(4, two ? sizes * 2 : sizes);

function View({ game, moves, play, hint, last, over, seat, table }: Props) {
  const { board, shared } = game;
  const { pegs } = board;
  const kit = useKit();
  const root = useRef<HTMLDivElement>(null);
  /** The top of the stand, where the lowest discs lie. */
  const floor = TIP + FREE + highest(board);
  const rows = floor + 1.3;

  // ---------- what is held ----------

  /** A disc is under the finger. `up`: it was held above its peg before. */
  const [drag, setDrag] = useState<{ from: number; up: boolean } | null>(null);
  /** The peg whose disc is on its way: until the rules have answered it stays up, or where it was let go. */
  const [sent, setSent] = useState<{ n: number; from: number; at: Spot | null } | null>(null);
  const press = useRef<{ x: number; y: number; from: number; up: boolean } | null>(null);
  /** Where a dragged disc was let go. null: this move was tapped. */
  const release = useRef<Spot | null>(null);
  const base = usePick<Move>({
    moves, hint, from: (move) => move.from, to: (move) => move.to,
    play(move) {
      setSent({ n: table.n, from: move.from, at: release.current });
      void play(move).then(() => setSent(null));
    },
  });
  /** The rules would refuse this one: say why, however it was tried. */
  const refuse = (from: number, to: number) => {
    kit.sound('refuse');
    kit.say(board.near && Math.abs(from - to) > 1 ? 'Only to the peg beside it' : 'Not on a smaller disc');
  };
  const pick = {
    ...base,
    tap(at: At): boolean {
      const held = base.picked;
      if (held === null || held === at || base.targets.has(at)) return base.tap(at);
      refuse(held as number, at as number);
      base.clear();
      return true;
    },
    drop(from: At, to: At): boolean {
      release.current = spotOf(pegs[from as number]!.at(-1)!);
      return base.drop(from, to);
    },
  };
  const going = sent?.n === table.n ? sent : null;
  const held = over || (drag && !drag.up) ? null : going ? going.from : base.picked;

  const keys = useRef<(event: KeyboardEvent) => void>(() => {});
  keys.current = (event) => {
    const peg = Number(event.key) - 1;
    if (!moves || !pegs[peg] || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('.sheet')) return;
    release.current = null;
    pick.tap(peg);
  };
  useEffect(() => {
    const on = (event: KeyboardEvent) => keys.current(event);
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, []);

  // ---------- where everything is ----------

  const unitOf = () => root.current!.querySelector('.board')!.clientWidth / (pegs.length * LANE + 2 * RIM);
  /** Where a disc is on the screen now, in cells. */
  function spotOf(disc: number): Spot {
    const board = root.current!.querySelector('.board')!.getBoundingClientRect();
    const one = root.current!.querySelector(`.front.is-${disc}`)!.getBoundingClientRect();
    return { x: (one.left - board.left) / unitOf() - RIM, y: (one.top - board.top) / unitOf() };
  }
  /** The peg whose part of the board a pointer is over. */
  function pegUnder({ clientX, clientY }: PointerEvent): number | null {
    const spot = document.elementsFromPoint(clientX, clientY).find((one) => root.current!.contains(one) && one.matches('[data-at]'));
    return spot ? Number((spot as HTMLElement).dataset.at) : null;
  }
  const places = new Map<number, Spot>();
  pegs.forEach((peg, n) => peg.forEach((disc, high) => {
    const top = high === peg.length - 1;
    places.set(disc, (top && going?.from === n && going.at) || { x: n * LANE, y: (held === n && top ? HELD : floor - high) - FOOT });
  }));
  const discs = (side: 'back' | 'front'): Piece[] =>
    pegs.flatMap((peg, n) => peg.map((disc, high): Piece => {
      const { x, y } = places.get(disc)!;
      return {
        at: n, id: `${side}-${disc}`, part: partOf(disc, board), size: [LANE, 2], dx: x - n * LANE, dy: y,
        class: `disc ${side} is-${disc}${held === n && high === peg.length - 1 ? ' up' : ''}${over?.winners.length ? ' shine' : ''}`,
        ...(side === 'front' && { label: nameOf(disc, board), text: shadowOf(disc, peg[high - 1], board) }),
      };
    }));
  const pieces: Piece[] = [
    { at: 0, id: 'stand', part: `stand-${pegs.length}`, size: [pegs.length * LANE + 2 * RIM, 1.9], dx: -RIM, dy: floor - 0.65, class: 'stand' },
    // Every disc is there twice: whole behind its peg, and without the far half of its top before it.
    ...discs('back'),
    ...pegs.map((_, n): Piece => ({ at: n, id: `peg-${n}`, part: 'peg', size: [1, floor - TIP + 0.14], dx: (LANE - 1) / 2, dy: TIP - 0.1, class: 'peg' })),
    ...discs('front'),
  ];

  // ---------- up, across and down ----------

  const were = useRef(new Map<number, Spot>());
  const round = useRef(table.round);
  const landing = useRef(0);
  useEffect(() => () => clearTimeout(landing.current), []);
  useLayoutEffect(() => {
    const before = were.current;
    were.current = places;
    const fresh = round.current !== table.round;
    round.current = table.round;
    if (fresh) return;
    for (const [disc, to] of places) {
      const from = before.get(disc);
      if (!from || (from.x === to.x && from.y === to.y)) continue;
      const sides = ['back', 'front'].flatMap((side) => root.current!.querySelector<HTMLElement>(`.${side}.is-${disc}`) ?? []);
      // The board has just sent it straight there, over everything. It goes round, and along its peg.
      for (const el of sides) for (const one of el.getAnimations()) if (!(one instanceof CSSAnimation) && !(one instanceof CSSTransition)) one.cancel();
      if (to === going?.at) continue;
      const crossed = from.x !== to.x;
      const lands = (ms: number) => {
        // Heard when the disc is down, not when the rules have taken the move.
        if (crossed && last?.notes.some((note) => note.kind === 'hop')) landing.current = window.setTimeout(() => kit.sound('place'), ms);
      };
      if (still()) {
        lands(0);
        continue;
      }
      const top = HELD - FOOT;
      const way = !crossed ? [from, to] : release.current ? [from, { x: to.x, y: Math.min(from.y, top) }, to] : [from, { x: from.x, y: top }, { x: to.x, y: top }, to];
      const times = way.slice(1).map((point, n) => {
        const far = Math.hypot(point.x - way[n]!.x, point.y - way[n]!.y);
        return far && 75 + far * 14;
      });
      const all = times.reduce((sum, one) => sum + one, 0);
      const unit = unitOf();
      const frames = way.map((point, n): Keyframe => ({
        translate: `${(point.x - to.x) * unit}px ${(point.y - to.y) * unit}px`,
        offset: Math.min(1, times.slice(0, n).reduce((sum, one) => sum + one, 0) / all),
        // It falls the last way.
        easing: crossed && n === way.length - 2 ? 'cubic-bezier(.5,0,.9,.7)' : 'cubic-bezier(.3,0,.3,1)',
      }));
      for (const el of sides) {
        el.style.zIndex = String(pieces.findIndex(({ id }) => id === (el.matches('.back') ? `back-${disc}` : `front-${disc}`)));
        el.animate(frames, { duration: all });
        // In the air it is too far from everything to darken it.
        if (crossed) el.querySelector('.piece-text')?.animate([{ opacity: 0 }, { opacity: 0, offset: 0.85 }, { opacity: 1 }], { duration: all });
      }
      lands(all - 30);
    }
  });

  const middle = (peg: number) => peg * LANE + LANE / 2;
  const mine = last && (shared || last.seat === seat) ? (last.notes.find(({ kind }) => kind === 'hop')?.data as Move | undefined) : undefined;
  return (
    <div
      class="hanoi" ref={root} style={{ '--tall': rows / (pegs.length * LANE + 2 * RIM) }}
      onPointerDownCapture={(event) => {
        const at = (event.target as HTMLElement).closest<HTMLElement>('[data-at]');
        press.current = at ? { x: event.clientX, y: event.clientY, from: Number(at.dataset.at), up: base.picked === Number(at.dataset.at) } : null;
        release.current = null;
      }}
      onPointerMoveCapture={(event) => {
        // As far as the board waits before it takes a press for a drag.
        if (press.current && !drag && Math.hypot(event.clientX - press.current.x, event.clientY - press.current.y) >= 7) setDrag({ from: press.current.from, up: press.current.up });
      }}
      onPointerUp={(event) => {
        press.current = null;
        if (!drag) return;
        setDrag(null);
        // The board gives `drop` only the pegs that would take the disc: of any other it says nothing.
        const to = moves && pegs[drag.from]!.length ? pegUnder(event) : null;
        if (to !== null && to !== drag.from && !moves!.some((move) => move.from === drag.from && move.to === to)) refuse(drag.from, to);
        base.clear();
      }}
      onPointerCancel={() => {
        press.current = null;
        setDrag(null);
      }}
    >
      <div class="plan">
        <figure>
          <Goal board={board} />
          <figcaption>Goal</figcaption>
        </figure>
        <dl>
          <div><dt>Moves</dt><dd>{board.moves}</dd></div>
          <div><dt>Least</dt><dd>{board.least}</dd></div>
        </dl>
      </div>
      <Board
        label="Pegs" cols={pegs.length * LANE} rows={rows} frame={[0, RIM, 0, RIM]} pick={pick}
        cells={pegs.map((_, n) => n)} where={(at) => [(at as number) * LANE, 0]} pieces={pieces}
        carry={(at) => { const disc = pegs[at as number]!.at(-1); return [`back-${disc}`, `front-${disc}`]; }}
        spot={(at) => ({ label: `peg ${(at as number) + 1}`, size: [LANE, rows] })}
        over={
          <>
            {pegs.map((_, n) => <text key={n} class={`number${mine?.to === n ? ' came' : ''}`} x={middle(n)} y={floor + 1.05}>{n + 1}</text>)}
            {held !== null && moves && !hint && [...base.targets].map((at) => <path key={at} class="aim" d={`M${middle(at as number) - 0.42} 0.75l0.42 0.42l0.42 -0.42`} />)}
            {hint && <path class="advice" d={arrow(middle(hint.from), middle(hint.to), held === hint.from ? radiusOf(pegs[held]!.at(-1)!, board) + 0.3 : 0)} />}
          </>
        }
      />
    </div>
  );
}

/** From above one peg to above another, with its point. `beside`: it begins so far from the middle, clear of a disc held there. */
function arrow(from: number, to: number, beside: number): string {
  const way = Math.sign(to - from);
  const start = from + way * beside;
  const [end, high] = [1.35, -0.75];
  // The point looks along the last of the bow, however wide that is.
  const along = Math.atan2(end - high, (to - start) / 2);
  const back = (turn: number) => `${to - 0.72 * Math.cos(along + turn)} ${end - 0.72 * Math.sin(along + turn)}`;
  return `M${start} ${beside ? 0.9 : end}Q${(start + to) / 2} ${high} ${to} ${end}M${back(0.7)}L${to} ${end}L${back(-0.7)}`;
}

/** How it is to be in the end, small and plain. */
function Goal({ board }: { board: Tower }) {
  const { goal, sizes } = board;
  const high = highest(board) + 1;
  return (
    <svg viewBox={`-0.1 0 ${goal.length * LANE + 0.2} ${high + 0.4}`} style={{ '--wide': (goal.length * LANE + 0.2) / (high + 0.4) }} role="img" aria-label={goal.map((peg, n) => `peg ${n + 1}: ${peg.map((disc) => nameOf(disc, board)).join(', ') || 'empty'}`).join('; ')}>
      {goal.map((peg, n) => (
        <g key={n}>
          <rect class="rod" x={n * LANE + 1.88} y={0.2} width={0.24} height={high} rx={0.12} />
          {peg.map((disc, k) => {
            const { size, colour } = kindOf(disc, board);
            const wide = 1.2 + (2.5 * (size - 1)) / (sizes - 1);
            const y = high - k - 1;
            return (
              <g key={disc}>
                <rect x={n * LANE + 2 - wide / 2} y={y + 0.06} width={wide} height={0.9} rx={0.28} style={{ fill: `var(--c-${board.two ? colour : partOf(disc, board)})` }} />
                {colour === 'dark' && <rect class="band" x={n * LANE + 2 - wide / 2} y={y + 0.42} width={wide} height={0.18} />}
              </g>
            );
          })}
        </g>
      ))}
      <rect class="rod" x={0} y={high} width={goal.length * LANE} height={0.3} rx={0.15} />
    </svg>
  );
}

function status({ game, hint, options, seat, seats, over }: Props): string {
  const { board, shared, done, out } = game;
  if (over) return '';
  if (hint) return `From peg ${hint.from + 1} to peg ${hint.to + 1}`;
  if (seat !== null && !shared && done.includes(seat)) return `Done in ${board.moves}. ${seats.length - done.length - out.length === 1 ? 'The other' : 'The others'} can still do better`;
  if (seat !== null && out.includes(seat)) return 'You can no longer win this one. The race goes on';
  const left = board.limit - board.moves;
  if (left <= 50) return `${left} ${left === 1 ? 'move' : 'moves'} left`;
  if (board.near) return 'Only to the peg beside it';
  if (board.moves) return '';
  if (options.start === 'both') return 'Bring them to where the small picture shows';
  return board.two ? 'Sort them: light on the left, dark on the right' : `${options.start === 'tower' ? 'Bring the tower to' : 'Build a tower on'} peg ${board.pegs.length}`;
}

/** In a race, how far along each is: the discs that stand as they are to be. */
function Extra({ game, of }: Props & { of: number }) {
  const { shared, progress } = game;
  if (shared) return null;
  const { done, of: all, score } = progress[of]!;
  return (
    <>
      <span class="along" role="img" aria-label={`${done} of ${all} discs in place`}><i style={{ width: `${(100 * done) / all}%` }} /></span>
      <span>{score} {score === 1 ? 'move' : 'moves'}</span>
    </>
  );
}

export default defineView<PuzzleView<Tower>, Move>({ View, Extra, status, hint: true, ends: 1500 });
