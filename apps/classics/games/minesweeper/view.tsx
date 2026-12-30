import type { VNode } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { defineView, still, useKit, type PlayProps } from '../../kit/web/index.ts';
import { Progress, useKeys } from '../../kit/engines/grids/view.tsx';
import type { Action, Sheet, View as Game } from './rules.ts';
import { fit, nearest, placeAt, planOf, TALL, type Place } from './space.ts';

type Props = PlayProps<Game, Action>;

const COVERED = -1;
const FLAG = -2;
const HIT = -3;
/** How long a finger rests on a square to set a flag, in ms. */
const HOLD = 360;
/** The first of an area opens at once, and one cell on so much later. The last not later than LAST. */
const WAVE = 26;
const LAST = 520;
const LIDS = 3;
const NONE = new Map<number, number>();

const SIGNS = {
  open: 'M9 11.500V5a1.700 1.700 0 013.400 0v5.200l5 1a2.300 2.300 0 011.800 2.700l-.8 4a4 4 0 01-3.900 3.100h-2.300a4 4 0 01-3.100-1.500L5 14.900a1.500 1.500 0 012.200-2z',
  all: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  near: 'M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l4.500 4.500M11 8.300v5.400M8.300 11h5.400',
};
const Sign = ({ name }: { name: keyof typeof SIGNS }) => <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={SIGNS[name]} /></svg>;

/** What is drawn in a square. */
type Look = 'lid' | 'flag' | 'wrong' | 'mine' | 'hit' | number;
function lookOf({ cells, mines, count }: Sheet, at: number): Look {
  const cell = cells[at]!;
  if (cell >= 0) return cell;
  if (cell === HIT) return 'hit';
  if (!mines) return cell === FLAG ? 'flag' : 'lid';
  if (cell === FLAG) return mines[at] ? 'flag' : 'wrong';
  // Cleared: whatever is still covered is a mine, and gets its flag.
  if (cells.filter((one) => one >= 0).length === cells.length - count) return 'flag';
  return mines[at] ? 'mine' : 'lid';
}
const CALLED: Record<string, string> = { lid: 'covered', flag: 'flag', wrong: 'wrong flag', mine: 'mine', hit: 'mine, touched', 0: 'open, none' };

function View({ game, seat, play, yourTurn, hint, last, table }: Props) {
  const { board, shared } = game;
  const { cells, cols, rows, hex, wrap } = board;
  const kit = useKit();
  const [flags, setFlags] = useState(false);
  /** Points to a cell, once fingers have set it; or one of the two sizes that fit. */
  const [zoom, setZoom] = useState<number | 'whole' | 'close'>('close');
  const [space, setSpace] = useState<{ wide: number; high: number } | null>(null);
  const [focus, setFocus] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const yard = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = root.current!;
    const measure = () => setSpace((was) => (was && was.wide === el.clientWidth && was.high === el.clientHeight ? was : { wide: el.clientWidth, high: el.clientHeight }));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const { wide, high } = space ?? { wide: 360, high: 560 };
  const touch = useMemo(() => matchMedia('(pointer: coarse)').matches, []);
  const plan = useMemo(() => planOf({ cols, rows, hex, wrap }, high > wide), [cols, rows, hex, wrap, high > wide]);
  const sizes = useMemo(() => fit(plan, wide, high, touch), [plan, wide, high, touch]);
  /** For each square, those that touch it. */
  const near = useMemo(() => {
    const own = plan.places.filter((one) => !one.again).sort((a, b) => a.cell - b.cell);
    return own.map((here) => plan.places.flatMap((one) => (one !== here && Math.max(Math.abs(one.x - here.x), Math.abs(one.y - here.y)) < 1.1 ? [one.cell] : [])));
  }, [plan]);
  const u = typeof zoom === 'string' ? sizes[zoom] : Math.max(sizes.whole, Math.min(nearest(sizes), zoom));
  const large = sizes.close > sizes.whole;
  const whole = u <= sizes.whole;
  /** Too small to hit one square: a tap comes closer instead. */
  const tiny = touch && large && u < 27;

  useEffect(() => {
    setFlags(false);
    setZoom('close');
  }, [table.round]);

  // ---------- closer and further ----------

  /** The point of the field, in cells, that stays where it is on the screen while the size changes. */
  const anchor = useRef<{ x: number; y: number; left: number; top: number; from: number } | null>(null);
  const zoomTo = (to: number | 'whole' | 'close', left?: number, top?: number, smooth = true) => {
    const box = yard.current!.getBoundingClientRect(), now = field.current!.getBoundingClientRect();
    const at = { left: left ?? box.left + box.width / 2, top: top ?? box.top + box.height / 2 };
    anchor.current = { ...at, x: (at.left - now.left) / u, y: (at.top - now.top) / u, from: smooth ? u : 0 };
    setZoom(to);
  };
  useLayoutEffect(() => {
    const held = anchor.current;
    anchor.current = null;
    if (!held) return;
    const el = field.current!;
    const now = el.getBoundingClientRect();
    yard.current!.scrollBy(now.left + held.x * u - held.left, now.top + held.y * u - held.top);
    if (held.from && held.from !== u && !still()) {
      el.style.transformOrigin = `${held.x * u}px ${held.y * u}px`;
      el.animate([{ transform: `scale(${held.from / u})` }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.3,.1,.2,1)' });
    }
  }, [u]);
  const middle = (one: Place, smooth: boolean) => {
    const el = yard.current!;
    el.scrollTo({ left: one.x * u - el.clientWidth / 2, top: one.y * u - el.clientHeight / 2, behavior: smooth && !still() ? 'smooth' : 'instant' });
  };
  // It begins where something is open already, or else in the middle.
  useLayoutEffect(() => {
    if (!space || !large) return;
    const open = plan.places.filter((one) => cells[one.cell]! >= 0);
    const [sum, n] = [open.reduce(([x, y], one) => [x! + one.x, y! + one.y], [0, 0]), open.length];
    middle({ cell: 0, again: false, x: n ? sum[0]! / n : plan.across / 2, y: n ? sum[1]! / n : plan.down / 2 }, false);
  }, [space === null, table.round, plan]);
  useEffect(() => {
    const one = hint && plan.places.find((place) => place.cell === hint.at);
    if (!one || whole) return;
    const el = yard.current!;
    const x = one.x * u - el.scrollLeft, y = one.y * u - el.scrollTop;
    if (x < 1.5 * u || y < 1.5 * u || x > el.clientWidth - 1.5 * u || y > el.clientHeight - 1.5 * u) middle(one, true);
  }, [hint]);

  // ---------- fingers, mice and keys ----------

  const press = useRef<{ x: number; y: number; timer: number } | null>(null);
  /** The press has done its work: the click that comes after it does nothing. */
  const spent = useRef(false);
  const lift = () => {
    clearTimeout(press.current?.timer);
    press.current = null;
  };
  const placeOf = (event: { clientX: number; clientY: number }) => {
    const box = field.current!.getBoundingClientRect();
    return placeAt(plan, (event.clientX - box.left) / u, (event.clientY - box.top) / u);
  };
  /** A number whose flags are all there, with something left to open. */
  const ready = (at: number) => {
    const around = near[at]!;
    return around.some((one) => cells[one] === COVERED) && around.filter((one) => cells[one] === FLAG || cells[one] === HIT).length === cells[at];
  };
  const flag = (at: number) => {
    if (yourTurn && (cells[at] === COVERED || cells[at] === FLAG)) void play({ do: 'flag', at });
  };
  const tap = (at: number) => {
    setFocus(at);
    const cell = cells[at]!;
    if (!yourTurn || cell === 0 || cell === HIT) return;
    if (cell > 0) {
      if (!near[at]!.some((one) => cells[one] === COVERED)) return;
      const whole = ready(at);
      void play({ do: 'chord', at });
      if (whole || still()) return;
      // Refused, for a flag is missing: the page says so, and it shows which squares it speaks of.
      for (const one of near[at]!) if (cells[one] === COVERED) for (const el of field.current!.querySelectorAll(`[data-cell="${one}"]`)) el.animate([{ scale: '1' }, { scale: '0.82' }, { scale: '1' }], { duration: 260, easing: 'ease-out' });
    } else if (flags) flag(at);
    // On a flag this is refused, and the page says why.
    else void play({ do: 'open', at });
  };
  const down = (event: PointerEvent) => {
    lift();
    spent.current = false;
    if (event.button > 0 || !event.isPrimary || tiny) return;
    const one = placeOf(event);
    if (!one || !yourTurn || cells[one.cell]! >= 0) return;
    press.current = {
      x: event.clientX, y: event.clientY,
      timer: window.setTimeout(() => {
        lift();
        spent.current = true;
        navigator.vibrate?.(12);
        flag(one.cell);
      }, HOLD),
    };
  };
  const click = (event: MouseEvent) => {
    if (spent.current) return void (spent.current = false);
    // A key, or whatever reads the page aloud, presses the square itself.
    const own = (event.target as HTMLElement).closest<HTMLElement>('[data-cell]');
    const at = event.detail ? placeOf(event)?.cell : own ? Number(own.dataset.cell) : undefined;
    if (at === undefined) return;
    if (tiny) return zoomTo('close', event.clientX, event.clientY);
    tap(at);
  };

  // Two fingers. While they move only the picture is stretched, and drawn anew when they lift.
  const pinched = useRef({ u, sizes, zoomTo });
  pinched.current = { u, sizes, zoomTo };
  useEffect(() => {
    const el = yard.current!;
    let from: { far: number; x: number; y: number } | null = null;
    let by = 1;
    let to = { x: 0, y: 0 };
    const two = ({ touches: [a, b] }: TouchEvent) => ({ far: Math.hypot(a!.clientX - b!.clientX, a!.clientY - b!.clientY), x: (a!.clientX + b!.clientX) / 2, y: (a!.clientY + b!.clientY) / 2 });
    const begin = (event: TouchEvent) => {
      if (event.touches.length !== 2 || pinched.current.sizes.close === pinched.current.sizes.whole) return;
      event.preventDefault();
      lift();
      spent.current = true;
      from = two(event);
      to = from;
      by = 1;
      const box = field.current!.getBoundingClientRect();
      field.current!.style.transformOrigin = `${from.x - box.left}px ${from.y - box.top}px`;
    };
    const move = (event: TouchEvent) => {
      if (!from || event.touches.length !== 2) return;
      event.preventDefault();
      const now = two(event);
      const { u, sizes } = pinched.current;
      by = Math.max(sizes.whole * 0.9, Math.min(nearest(sizes) * 1.1, (u * now.far) / from.far)) / u;
      to = now;
      field.current!.style.transform = `translate(${now.x - from.x}px, ${now.y - from.y}px) scale(${by})`;
    };
    const end = () => {
      if (!from) return;
      const start = from;
      from = null;
      field.current!.style.transform = '';
      yard.current!.scrollBy(start.x - to.x, start.y - to.y);
      const { u, sizes, zoomTo } = pinched.current;
      const next = u * by;
      zoomTo(next < sizes.whole * 1.06 ? 'whole' : next, to.x, to.y, false);
    };
    const wheel = (event: WheelEvent) => {
      const { u, sizes, zoomTo } = pinched.current;
      if (!event.ctrlKey || sizes.close === sizes.whole) return;
      event.preventDefault();
      zoomTo(Math.max(sizes.whole, Math.min(nearest(sizes), u * Math.exp(-event.deltaY / 200))), event.clientX, event.clientY, false);
    };
    el.addEventListener('touchstart', begin, { passive: false });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      el.removeEventListener('touchstart', begin);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
      el.removeEventListener('wheel', wheel);
    };
  }, []);

  const focused = () => (field.current!.contains(document.activeElement) ? focus : null);
  const goTo = (at: number) => {
    setFocus(at);
    field.current!.querySelector<HTMLElement>(`[data-cell="${at}"]:not(.again)`)?.focus();
  };
  useKeys((event, command) => {
    if (command) return false;
    const way = ({ ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] } as Record<string, [number, number]>)[event.key];
    const key = event.key.toLowerCase();
    if (way) {
      if (focused() === null) return goTo(focus), true;
      const here = plan.places.find((one) => one.cell === focus && !one.again)!;
      const next = plan.places.filter((one) => !one.again && (one.x - here.x) * way[0] + (one.y - here.y) * way[1] > 0.4 && Math.abs((one.x - here.x) * way[1]) + Math.abs((one.y - here.y) * way[0]) < 0.6);
      if (next.length) goTo(next.reduce((a, b) => (Math.hypot(b.x - here.x, b.y - here.y) < Math.hypot(a.x - here.x, a.y - here.y) ? b : a)).cell);
    } else if (key === 'f' && focused() !== null) flag(focus);
    else if (key === 's' || key === 'f') setFlags(!flags);
    else if (key === 'z' && large) zoomTo(whole ? 'close' : 'whole');
    else return false;
    return true;
  });

  // ---------- what changed, and when it is seen to ----------

  const looks = cells.map((_, at) => lookOf(board, at));
  const seen = useRef<{ round: number; looks: Look[]; fresh: Map<number, number> }>({ round: -1, looks, fresh: new Map() });
  const told = (last?.notes ?? []).map((note) => (note.data as { at?: number } | undefined)?.at).find((at) => at !== undefined);
  if (seen.current.round !== table.round) seen.current = { round: table.round, looks, fresh: new Map() };
  else if (looks.some((look, at) => look !== seen.current.looks[at])) {
    const changed = looks.flatMap((look, at) => (look !== seen.current.looks[at] ? [at] : []));
    const from = plan.places.find((one) => one.cell === (told ?? changed[0]) && !one.again)!;
    const far = new Map(plan.places.filter((one) => !one.again).map((one) => [one.cell, Math.hypot(one.x - from.x, one.y - from.y)]));
    const step = Math.min(WAVE, LAST / Math.max(...changed.map((at) => far.get(at)!), 1));
    seen.current = { round: table.round, looks, fresh: new Map(changed.map((at) => [at, Math.round(far.get(at)! * step)])) };
  }
  // Without motion a lid does not leave: it is gone.
  const fresh = still() ? NONE : seen.current.fresh;
  const theirs = shared && last && last.seat >= 0 && last.seat !== seat ? told : undefined;
  const by = hint && 'why' in hint ? (hint.why?.by ?? []) : [];

  // Few squares change at a time, and only those are drawn again.
  const drawn = useRef(new Map<Place, { key: string; node: VNode }>());
  if (drawn.current.size && !drawn.current.has(plan.places[0]!)) drawn.current.clear();
  const square = (one: Place) => {
    const { cell, again } = one;
    const look = looks[cell]!;
    const can = yourTurn && !again && (tiny || look === 'lid' || (look === 'flag' && flags) || (typeof look === 'number' && look > 0 && ready(cell)));
    const mark = again ? '' : hint?.at === cell ? 'hinted' : by.includes(cell) ? 'by' : theirs === cell ? 'theirs' : '';
    const late = fresh.get(cell);
    const first = focus === cell && !again;
    const key = `${look} ${can} ${mark} ${late} ${first}`;
    const kept = drawn.current.get(one);
    if (kept?.key === key) return kept.node;
    const lid = <b class={`lid v${((cell * 7 + (cell >> 4) * 5) % LIDS) + 1}`} />;
    const covered = look === 'lid' || look === 'flag' || look === 'wrong';
    const [row, col] = [Math.floor(cell / cols), cell % cols];
    const node = (
      <button
        key={`${one.x} ${one.y}`} type="button" class={`sq ${covered ? 'covered' : 'open'}${look === 'hit' ? ' struck' : ''}${again ? ' again' : ''}${late === undefined ? '' : ' fresh'}`} data-cell={cell} data-can={can || undefined} data-mark={mark || undefined}
        style={{ '--x': one.x, '--y': one.y, ...(late !== undefined && { '--late': `${late}ms` }) }} tabIndex={first ? 0 : -1} aria-hidden={again || undefined}
        aria-label={`row ${(plan.turned ? col : row) + 1}, column ${(plan.turned ? row : col) + 1}, ${CALLED[look] ?? look}${mark === 'hinted' ? ', hint' : ''}`}
      >
        {!covered && look !== 0 && (typeof look === 'number' ? <i class={`number n${look}`}>{kit.skin.parts[`number-${look}`] ? '' : look}</i> : <i class="mine" />)}
        {(covered || late !== undefined) && lid}
        {covered && look !== 'lid' && <i class="flag" key="flag" />}
        {look === 'wrong' && <svg class="cross" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 2l6 6M8 2l-6 6" /></svg>}
      </button>
    );
    drawn.current.set(one, { key, node });
    return node;
  };

  // Pictures come from the skin, and a stylesheet knows no addresses of its own.
  const pictures = useMemo(() => {
    const names = ['board', 'ground', 'flag', 'mine', ...Array.from({ length: LIDS }, (_, n) => `lid-${n + 1}`), ...Array.from({ length: LIDS }, (_, n) => `hex-${n + 1}`), ...Array.from({ length: 8 }, (_, n) => `number-${n + 1}`)];
    return Object.fromEntries(names.flatMap((name) => (kit.skin.parts[name] ? [[`--p-${name}`, `url("${new URL(kit.skin.parts[name]!.url, document.baseURI).href}")`]] : [])));
  }, [kit.skin]);
  useMemo(() => drawn.current.clear(), [kit.skin]);

  return (
    <div class="minesweeper" ref={root} data-beside={sizes.beside || undefined} style={pictures}>
      <div class="yard" ref={yard} data-whole={whole || undefined}>
        {space && (
          <div
            class={`field${hex ? ' hex' : ''}${plan.turned ? ' turned' : ''}`} ref={field} role="group" aria-label={`Field of ${cols} by ${rows}`} data-tiny={tiny || undefined}
            style={{ '--u': `${u}px`, '--across': plan.across, '--down': plan.down, '--tall': hex ? TALL : 1 }}
            onPointerDown={down} onPointerUp={lift} onPointerCancel={lift} onClick={click}
            onPointerMove={(event) => press.current && Math.hypot(event.clientX - press.current.x, event.clientY - press.current.y) > 9 && lift()}
            onContextMenu={(event) => {
              event.preventDefault();
              const at = placeOf(event)?.cell;
              // A finger that rests gives this event as well.
              if (event.button === 2 && !press.current && !spent.current && at !== undefined) flag(at);
            }}
          >
            {plan.places.map(square)}
            {wrap && !hex && <span class="seam" />}
          </div>
        )}
      </div>
      <div class="switch" data-off={!yourTurn || undefined} onMouseDown={(event) => event.preventDefault()}>
        <div role="radiogroup" aria-label="What a tap does">
          <button type="button" role="radio" aria-checked={!flags} data-can={(yourTurn && flags) || undefined} disabled={!yourTurn} onClick={() => setFlags(false)}><Sign name="open" />Open</button>
          <button type="button" role="radio" aria-checked={flags} data-can={(yourTurn && !flags) || undefined} disabled={!yourTurn} onClick={() => setFlags(true)}><i class="flag" />Flag</button>
        </div>
        {large && <button type="button" class="zoom" data-can onClick={() => zoomTo(whole ? 'close' : 'whole')}><Sign name={whole ? 'near' : 'all'} />{whole ? 'Closer' : 'See all'}</button>}
      </div>
    </div>
  );
}

function Extra(props: Props & { of: number }) {
  const { game, of, side, seats } = props;
  const kit = useKit();
  const { lives, cells } = game.board;
  // Once it is cleared, every mine has its flag.
  const left = props.over?.reason === 'Solved' && game.board.mines && cells.filter((cell) => cell >= 0).length === cells.length - game.board.count ? 0 : game.board.left;
  const lost = cells.filter((cell) => cell === HIT).length;
  const url = kit.skin.parts.flag?.url;
  return (
    <>
      {seats.length > 1 && !game.shared && <Progress {...props} />}
      {of === side && (
        <span class="to-find" role="img" aria-label={left < 0 ? `${-left} flags too many` : `${left} mines to find`}>
          {url && <img src={url} alt="" />}{left}
        </span>
      )}
      {of === side && lives > 1 && (
        <span class="lives" role="img" aria-label={`${Math.max(0, lives - lost)} of ${lives} lives`}>
          {Array.from({ length: lives }, (_, n) => <svg key={n} viewBox="0 0 24 24" data-lost={n >= lives - lost || undefined}><path d="M12 20.500C5 15.500 3 12 3 8.700A4.700 4.700 0 0112 7a4.700 4.700 0 019 1.700c0 3.300-2 6.800-9 11.800z" /></svg>)}
        </span>
      )}
    </>
  );
}

function status({ game, hint, last, seat, over }: Props): string | null {
  const { board, shared, out } = game;
  if (hint && 'why' in hint && hint.why) {
    const { kind, risk } = hint.why;
    const mine = hint.do === 'flag';
    if (kind === 'flag') return 'This flag is wrong';
    if (kind === 'one') return mine ? 'The marked number needs a mine here' : 'The marked number has all its mines';
    if (kind === 'two') return mine ? 'The two marked numbers need a mine here' : 'The two marked numbers leave no mine here';
    if (kind === 'count') return mine ? 'Every square that is left has a mine' : 'All mines are found: the rest is safe';
    if (kind === 'edge') return 'However the mines lie, there is none here';
    return `A guess: the risk of a mine here is ${risk} in 100`;
  }
  if (over) return null;
  if (seat !== null && !shared && out.includes(seat)) return 'You touched a mine: you are out';
  const left = board.lives - board.cells.filter((cell) => cell === HIT).length;
  if (last?.notes.some((note) => note.kind === 'thud') && (shared || last.seat === seat)) return left === 1 ? 'A mine. One life left' : `A mine. ${left} lives left`;
  return board.cells.some((cell) => cell >= 0) ? '' : 'The first tap is always safe';
}

export default defineView<Game, Action>({ View, Extra, status, hint: true, timed: true, ends: 1700 });
