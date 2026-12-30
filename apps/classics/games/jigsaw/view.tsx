import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Button, defineView, Part, still, useKit, type PlayProps } from '../../kit/web/index.ts';
import type { PuzzleView } from '../../kit/rules/index.ts';
import { cellOf, FIXED, HIGH, homeOf, pathOf, ROOM, straight, TRAY, WIDE } from './cut.ts';
import { Pieces } from './draw.ts';
import type { Action, Board } from './rules.ts';

type Props = PlayProps<PuzzleView<Board>, Action>;
interface Spot {
  x: number;
  y: number;
}
/** A piece in the hand, with what is joined to it. */
interface Held {
  piece: number;
  pieces: number[];
  /** Quarter turns since it was taken up. */
  turned: number;
  /** Its size where it lay, against its size on the table. */
  from: number;
  /** Set down, and not yet part of what the table shows. */
  down: boolean;
}

const TABLE = { w: WIDE + 2 * ROOM.x, h: HIGH + 2 * ROOM.y };
/** Tools have the height of a thumb. */
const TOOLS = 44;
const CLOSEST = 4;
const inTray = (board: Board, piece: number) => board.group[piece] === TRAY;
const fixed = (board: Board, piece: number) => board.group[piece] === FIXED;
const within = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

/** The pieces that move with this one. */
const joinedTo = (board: Board, piece: number): number[] => (board.group[piece]! < 0 ? [piece] : board.group.flatMap((group, one) => (group === board.group[piece] ? [one] : [])));

/** A piece's picture, or its shadow. */
function Sheet({ pieces, piece, turn, shadow = false }: { pieces: Pieces; piece: number; turn: number; shadow?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => pieces.put(canvas.current!, piece, turn, shadow), [pieces, piece, turn, shadow]);
  return <canvas ref={canvas} aria-hidden="true" />;
}

/** How the room is shared between the table and the tray. */
function share(width: number, height: number) {
  const side = width > height * 1.02;
  const ratio = TABLE.w / TABLE.h;
  if (side) {
    // Two pieces side by side in the tray of a phone, three on a wide screen.
    const least = width < 700 ? 148 : 232;
    const wide = Math.max(120, Math.min(height * ratio, width - least - 12));
    return { side, wide, high: wide / ratio, tray: Math.min(320, width - wide - 12) };
  }
  const wide = Math.max(120, Math.min(width, (height - TOOLS - 82) * ratio));
  return { side, wide, high: wide / ratio, tray: height - wide / ratio - TOOLS };
}

function View({ game, play, yourTurn, over, hint, last, seat, table }: Props) {
  const { board, shared } = game;
  const kit = useKit();
  const root = useRef<HTMLDivElement>(null);
  const mat = useRef<HTMLDivElement>(null);
  const tray = useRef<HTMLDivElement>(null);
  const hand = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  /** How near the table is seen, and how far it is pushed aside, in points. */
  const [look, setLook] = useState({ zoom: 1, x: 0, y: 0 });
  const [held, setHeld] = useState<Held | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  /** For the keyboard: the cell that the chosen piece hangs over. */
  const [hover, setHover] = useState<{ col: number; row: number } | null>(null);
  const [edges, setEdges] = useState(false);
  const [lid, setLid] = useState(false);

  const url = kit.skin.parts[`picture-${board.picture + 1}`]?.url;
  const [picture, setPicture] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    let on = true;
    const image = new Image();
    const ready = () => on && setPicture(image);
    image.onload = image.onerror = ready;
    image.src = url ?? '';
    return () => void (on = false);
  }, [url]);
  const pieces = useMemo(() => picture && new Pieces({ cols: board.cols, rows: board.rows, cut: board.cut }, picture), [picture, board.cut, board.cols]);

  useLayoutEffect(() => {
    const measure = () => setSize({ width: root.current!.clientWidth, height: root.current!.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(root.current!);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    setPicked(null);
    setHeld(null);
    setEdges(false);
    setLid(false);
    setLook({ zoom: 1, x: 0, y: 0 });
  }, [table.round]);
  // Someone else may put down the piece that is chosen here.
  useEffect(() => {
    if (picked !== null && (over || fixed(board, picked))) setPicked(null);
  }, [board, over, picked]);
  // The end is for the whole picture.
  useEffect(() => {
    if (!over) return;
    setLid(false);
    setLook({ zoom: 1, x: 0, y: 0 });
  }, [over]);

  const room = share(size.width || 300, size.height || 400);
  const fit = room.wide / TABLE.w;
  /** Points for each step of the grid. */
  const scale = fit * look.zoom;
  const { w, h } = cellOf(board);
  // The tray has as many rows as show half of the pieces at once, or as thumbs can still tell apart.
  const across = Math.max(60, room.tray - (room.side ? 22 : 14));
  const along = room.side ? size.height - 2 * TOOLS : size.width;
  const whole = pieces?.longest ?? 2 * Math.max(w, h);
  const slotOf = (count: number) => Math.min(across / count, whole * fit * 1.3, 150);
  let rows = 1;
  while (across / (rows + 1) >= 62 && rows * Math.floor(along / slotOf(rows)) * 2 < board.x.length) rows++;
  const slot = slotOf(rows);
  const small = (slot - 3) / whole;

  const waiting = board.tray.filter((one) => !edges || straight(board, one) > 0);

  // ---------- where things are ----------

  /** From the page to the grid. */
  const toGrid = (x: number, y: number): Spot => {
    const at = mat.current!.getBoundingClientRect();
    return { x: (x - at.left - look.x) / scale - ROOM.x, y: (y - at.top - look.y) / scale - ROOM.y };
  };
  const toPage = ({ x, y }: Spot): Spot => {
    const at = mat.current!.getBoundingClientRect();
    return { x: (x + ROOM.x) * scale + look.x + at.left, y: (y + ROOM.y) * scale + look.y + at.top };
  };
  const onMat = (x: number, y: number): boolean => {
    const at = mat.current!.getBoundingClientRect();
    return x >= at.left && x <= at.right && y >= at.top && y <= at.bottom;
  };
  const onTray = (x: number, y: number): boolean => {
    const at = tray.current!.getBoundingClientRect();
    return x >= at.left && x <= at.right && y >= at.top && y <= at.bottom;
  };
  /** The loose piece under a finger: the topmost, or the nearest if it was a near miss. */
  const under = (x: number, y: number, touch: boolean): number | null => {
    const at = toGrid(x, y);
    let best: number | null = null;
    let far = touch ? Math.max(Math.min(w, h) * 0.6, 20 / scale) : 0;
    for (const piece of [...board.pile].reverse()) {
      const [dx, dy] = [at.x - board.x[piece]!, at.y - board.y[piece]!];
      const home = homeOf(board, piece);
      let [px, py] = [dx, dy];
      for (let n = 0; n < board.turn[piece]!; n++) [px, py] = [py, -px];
      if (pieces!.covers(piece, home.x + px, home.y + py)) return piece;
      if (Math.hypot(dx, dy) < far) [best, far] = [piece, Math.hypot(dx, dy)];
    }
    return best;
  };
  const zoomTo = (zoom: number, x: number, y: number, dx = 0, dy = 0) => {
    const at = mat.current!.getBoundingClientRect();
    setLook((now) => {
      const next = within(zoom, 1, CLOSEST);
      const [px, py] = [x - at.left, y - at.top];
      return {
        zoom: next,
        x: within(px - ((px - now.x) * next) / now.zoom + dx, room.wide * (1 - next), 0),
        y: within(py - ((py - now.y) * next) / now.zoom + dy, room.high * (1 - next), 0),
      };
    });
  };
  useLayoutEffect(() => void mat.current!.scrollTo({ left: -look.x, top: -look.y, behavior: 'instant' }), [look, scale]);
  /** The browser scrolls by itself when the keyboard comes to a piece out of sight. */
  const follows = () => {
    const [x, y] = [-mat.current!.scrollLeft, -mat.current!.scrollTop];
    if (Math.hypot(x - look.x, y - look.y) > 2) setLook({ ...look, x, y });
  };
  const step = (by: number) => {
    const at = mat.current!.getBoundingClientRect();
    zoomTo(look.zoom * by, at.left + at.width / 2, at.top + at.height / 2);
  };

  // ---------- moves ----------

  // Moves go one after the other, also when the last one is still on its way to the table.
  const now = useRef({ play, n: table.n, board });
  now.current = { play, n: table.n, board };
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const send = (move: Action): Promise<boolean> => {
    const sent = line.current.then(async () => {
      // Someone else may have put it in its place in the meantime.
      if ('piece' in move && fixed(now.current.board, move.piece)) return false;
      const before = now.current.n;
      const taken = await now.current.play(move);
      for (let k = 0; taken && k < 20 && now.current.n === before; k++) await new Promise((done) => setTimeout(done, 16));
      return taken;
    });
    line.current = sent;
    return sent;
  };
  /** Where a piece was let go, on the page: it slides from there to where it clicks. */
  const dropped = useRef(new Map<number, Spot>());
  const turnOf = (piece: number) => (board.turn[piece]! + (held?.pieces.includes(piece) ? held.turned : 0)) % 4;

  const setDown = (piece: number, at: Spot, turn?: number) => send({ do: 'put', piece, x: Math.round(at.x), y: Math.round(at.y), ...(turn !== undefined && { turn }) });
  const pick = (piece: number) => {
    setHover(null);
    if (board.turned) {
      void send({ do: 'turn', piece });
      return setPicked(piece);
    }
    kit.sound('tap');
    setPicked(picked === piece ? null : piece);
  };
  const putPicked = (at: Spot) => {
    if (picked === null) return;
    if (inTray(board, picked)) {
      const from = tray.current!.querySelector(`[data-piece="${picked}"]`)?.getBoundingClientRect();
      if (from) dropped.current.set(picked, { x: from.left + from.width / 2, y: from.top + from.height / 2 });
    }
    void setDown(picked, at);
    setPicked(null);
    setHover(null);
  };

  // ---------- the hand ----------

  interface Grip {
    id: number;
    x: number;
    y: number;
    /** What it may take up, once it moves. */
    piece: number | null;
    from: 'mat' | 'tray';
    touch: boolean;
    moved: boolean;
    /** From the finger to the middle of the piece. */
    dx: number;
    dy: number;
  }
  const grip = useRef<Grip | null>(null);
  /** Fingers on the table, for a pinch. */
  const fingers = useRef(new Map<number, Spot>());
  const holding = useRef<Held | null>(null);
  holding.current = held;

  const follow = () => {
    const at = grip.current;
    if (!at || !hand.current) return;
    const around = root.current!.getBoundingClientRect();
    hand.current.style.transform = `translate(${at.x + at.dx - around.left}px, ${at.y + at.dy - around.top}px)`;
  };
  useLayoutEffect(follow);

  const lift = (at: Grip) => {
    const piece = at.piece!;
    const home = inTray(board, piece);
    if (home) {
      const spot = tray.current!.querySelector(`[data-piece="${piece}"]`)!.getBoundingClientRect();
      const k = scale / small;
      const box = pieces!.box(piece, board.turn[piece]!);
      at.dx = (spot.left + spot.width / 2 - at.x) * k - (box.x + box.w / 2) * scale;
      at.dy = (spot.top + spot.height / 2 - at.y) * k - (box.y + box.h / 2) * scale;
    } else {
      const spot = toPage({ x: board.x[piece]!, y: board.y[piece]! });
      at.dx = spot.x - at.x;
      at.dy = spot.y - at.y;
    }
    // A small piece would be hidden by the finger: it hangs above it.
    if (at.touch && Math.min(w, h) * scale < 72) at.dy -= home ? 34 : 18;
    root.current!.setPointerCapture(at.id);
    setPicked(null);
    setHover(null);
    setHeld({ piece, pieces: joinedTo(board, piece), turned: 0, from: home ? small / scale : 1, down: false });
    kit.sound('tap');
  };
  const quarter = () => {
    if (!board.turned) return;
    kit.sound('turn');
    setHeld((one) => one && !one.down ? { ...one, turned: one.turned + 1 } : one);
  };
  const letGo = () => {
    const [at, one] = [grip.current, holding.current];
    grip.current = null;
    if (!at || !one || one.down) return;
    const middle = { x: at.x + at.dx, y: at.y + at.dy };
    const home = inTray(board, one.piece);
    const finish = (sent: Promise<boolean>) => {
      setHeld({ ...one, down: true });
      void sent.then(() => setHeld((later) => (later?.piece === one.piece ? null : later)));
    };
    dropped.current.set(one.piece, middle);
    if (onMat(middle.x, middle.y)) return finish(setDown(one.piece, toGrid(middle.x, middle.y), board.turned ? (board.turn[one.piece]! + one.turned) % 4 : undefined));
    if (!home && one.pieces.length === 1 && (onTray(middle.x, middle.y) || onTray(at.x, at.y))) return finish(send({ do: 'back', piece: one.piece }));
    dropped.current.clear();
    setHeld(null);
  };

  const press = (event: PointerEvent, from: 'mat' | 'tray', piece: number | null) => {
    if (event.button > 0) return;
    if (held && !held.down) {
      // A second finger, while the first holds a piece.
      if (event.pointerId !== grip.current?.id) quarter();
      return;
    }
    if (from === 'mat') {
      fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (fingers.current.size > 1) return void (grip.current = null);
      root.current!.setPointerCapture(event.pointerId);
    }
    grip.current = { id: event.pointerId, x: event.clientX, y: event.clientY, piece, from, touch: event.pointerType !== 'mouse', moved: false, dx: 0, dy: 0 };
  };
  const move = (event: PointerEvent) => {
    const { clientX: x, clientY: y, pointerId } = event;
    const finger = fingers.current.get(pointerId);
    if (finger && fingers.current.size === 2) {
      const other = [...fingers.current].find(([id]) => id !== pointerId)![1];
      const [was, is] = [Math.hypot(finger.x - other.x, finger.y - other.y), Math.hypot(x - other.x, y - other.y)];
      zoomTo((look.zoom * is) / Math.max(1, was), (finger.x + other.x) / 2, (finger.y + other.y) / 2, (x - finger.x) / 2, (y - finger.y) / 2);
      return void fingers.current.set(pointerId, { x, y });
    }
    const at = grip.current;
    if (!at || at.id !== pointerId) return;
    if (held) {
      at.x = x;
      at.y = y;
      return follow();
    }
    const [dx, dy] = [x - at.x, y - at.y];
    if (!at.moved && Math.hypot(dx, dy) < (at.touch ? 7 : 4)) return;
    if (at.piece !== null && yourTurn) {
      // Along the tray is a swipe through it, out of it takes a piece.
      if (at.from === 'tray' && at.touch && (room.side ? Math.abs(dx) < Math.abs(dy) * 0.6 : Math.abs(dy) < Math.abs(dx) * 0.6)) return void (grip.current = null);
      lift(at);
      at.x = x;
      at.y = y;
      return;
    }
    at.moved = true;
    if (at.from === 'mat') zoomTo(look.zoom, x, y, dx, dy);
    at.x = x;
    at.y = y;
  };
  const release = (event: PointerEvent) => {
    fingers.current.delete(event.pointerId);
    const at = grip.current;
    if (!at || at.id !== event.pointerId) return;
    if (held && !held.down) return event.type === 'pointercancel' ? (setHeld(null), void (grip.current = null)) : letGo();
    grip.current = null;
    if (at.moved || event.type === 'pointercancel' || !yourTurn) return;
    if (at.piece !== null) pick(at.piece);
    else if (at.from === 'mat') {
      if (picked !== null) putPicked(toGrid(at.x, at.y));
    } else setPicked(null);
  };

  // Near the edge of a table seen from close by, the table comes along.
  useEffect(() => {
    if (!held || held.down || look.zoom === 1) return;
    const timer = setInterval(() => {
      const at = grip.current;
      const around = mat.current!.getBoundingClientRect();
      if (!at || !onMat(at.x, at.y)) return;
      const push = (value: number, low: number, high: number) => (value < low + 30 ? 7 : value > high - 30 ? -7 : 0);
      const [dx, dy] = [push(at.x, around.left, around.right), push(at.y, around.top, around.bottom)];
      if (dx || dy) zoomTo(look.zoom, at.x, at.y, dx, dy);
    }, 16);
    return () => clearInterval(timer);
  }, [held, look.zoom]);

  const wheel = useRef<(event: WheelEvent) => void>(() => {});
  wheel.current = (event) => {
    event.preventDefault();
    if (!held) zoomTo(look.zoom * Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0016)), event.clientX, event.clientY);
  };
  useEffect(() => {
    const on = (event: WheelEvent) => wheel.current(event);
    // Said by hand, because the page would scroll otherwise.
    mat.current!.addEventListener('wheel', on, { passive: false });
    return () => mat.current?.removeEventListener('wheel', on);
  }, []);

  // ---------- the keyboard ----------

  const key = useRef<(event: KeyboardEvent) => void>(() => {});
  key.current = (event) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || document.querySelector('.sheet')) return;
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (event.key.toLowerCase() === 'r') held ? quarter() : picked !== null && board.turned && void send({ do: 'turn', piece: picked });
    else if (event.key === '+' || event.key === '=') step(1.5);
    else if (event.key === '-') step(1 / 1.5);
    else if (picked === null || !yourTurn) return;
    else if (event.key === 'Escape') {
      setPicked(null);
      setHover(null);
    } else if (way) {
      const start = hover ?? (inTray(board, picked) ? { col: Math.floor(board.cols / 2) - way[0]!, row: Math.floor(board.rows / 2) - way[1]! } : { col: Math.round(board.x[picked]! / w - 0.5), row: Math.round(board.y[picked]! / h - 0.5) });
      setHover({ col: within(start.col + way[0]!, 0, board.cols - 1), row: within(start.row + way[1]!, -1, board.rows) });
    } else if ((event.key === 'Enter' || event.key === ' ') && hover) {
      // The piece had the focus, and leaves the tray: the one after it is next.
      const at = waiting.indexOf(picked);
      const next = waiting[at + 1] ?? waiting[at - 1];
      if (at >= 0 && next !== undefined) tray.current!.querySelector<HTMLElement>(`[data-piece="${next}"]`)?.focus();
      putPicked({ x: (hover.col + 0.5) * w, y: (hover.row + 0.5) * h });
    }
    else return;
    event.preventDefault();
  };
  useEffect(() => {
    // Before the button that has the focus: Enter sets the piece down, and does not press it again.
    const on = (event: KeyboardEvent) => key.current(event);
    addEventListener('keydown', on, true);
    return () => removeEventListener('keydown', on, true);
  }, []);

  // ---------- motion ----------

  const was = useRef<{ board: Board; scale: number; n: number } | null>(null);
  useLayoutEffect(() => {
    const before = was.current;
    was.current = { board, scale, n: last?.n ?? 0 };
    if (!before || before.board === board || before.board.cut !== board.cut || !pieces) return;
    const drops = new Map(dropped.current);
    const old = before.board;
    const moved = board.pile.concat(board.group.flatMap((group, one) => (group === FIXED && old.group[one] !== FIXED ? [one] : []))).filter((one) => old.group[one] !== board.group[one] || old.x[one] !== board.x[one] || old.y[one] !== board.y[one] || old.turn[one] !== board.turn[one]);
    for (const one of drops.keys()) if (board.group[one] !== old.group[one] || moved.includes(one)) dropped.current.delete(one);
    if (still()) return;
    const mine = last !== null && last.seat === seat;
    // The piece that was let go says how far all that hangs on it has to slide.
    const lead = moved.find((one) => drops.has(one));
    const slide = lead === undefined ? null : toPage({ x: board.x[lead]!, y: board.y[lead]! });
    const by = slide && { x: drops.get(lead!)!.x - slide.x, y: drops.get(lead!)!.y - slide.y };
    const chip = root.current!.closest('.table')?.querySelector(`[data-spot="seat-${last?.seat}"]`)?.getBoundingClientRect();
    const hub = (last?.notes.find((note) => (note.data as { piece?: number } | undefined)?.piece !== undefined)?.data as { piece: number } | undefined)?.piece;
    for (const one of moved) {
      const turns = (board.turn[one]! - old.turn[one]! + 4) % 4;
      const place = toPage({ x: board.x[one]!, y: board.y[one]! });
      let from = 'translate(0px, 0px)';
      if (by && (joinedTo(old, lead!).includes(one))) from = `translate(${by.x}px, ${by.y}px)`;
      else if (inTray(old, one)) from = chip && !mine ? `translate(${chip.left + chip.width / 2 - place.x}px, ${chip.top + chip.height / 2 - place.y}px) scale(0.4)` : from;
      else if (turns && hub !== undefined && !by) {
        const [ax, ay] = [(board.x[hub]! - board.x[one]!) * scale, (board.y[hub]! - board.y[one]!) * scale];
        from = `translate(${ax}px, ${ay}px) rotate(${-90 * turns}deg) translate(${-ax}px, ${-ay}px)`;
      } else from = `translate(${(old.x[one]! - board.x[one]!) * scale}px, ${(old.y[one]! - board.y[one]!) * scale}px)`;
      const to = from.includes('rotate') ? from.replace(/rotate\([^)]*\)/, 'rotate(0deg)') : 'translate(0px, 0px)';
      for (const el of root.current!.querySelectorAll<HTMLElement>(`.world [data-one="${one}"]`)) el.animate([{ transform: from }, { transform: to }], { duration: mine ? 150 : 420, easing: 'cubic-bezier(.3,.1,.2,1)' });
    }
    // Turned where it lies in the tray.
    if (mine) for (const one of board.tray) if (old.turn[one] !== board.turn[one]) tray.current!.querySelector(`[data-piece="${one}"] canvas`)?.animate([{ transform: 'rotate(-90deg)' }, { transform: 'none' }], { duration: 160, easing: 'ease-out' });
    const found = last?.notes.find((note) => note.kind === 'stone')?.data as { pieces: number[] } | undefined;
    for (const one of found?.pieces ?? []) root.current!.querySelector<HTMLElement>(`.world .one[data-one="${one}"]`)?.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.4)', offset: 0.35 }, { filter: 'brightness(1)' }], { duration: 520, delay: 90 });
  }, [board, pieces]);

  // ---------- a hint ----------

  const shown = hint?.do === 'put' ? hint : null;
  useEffect(() => {
    if (!shown) return;
    setLook({ zoom: 1, x: 0, y: 0 });
    setLid(false);
    setPicked(null);
    if (edges && !straight(board, shown.piece)) setEdges(false);
  }, [hint]);
  useEffect(() => {
    if (shown) tray.current!.querySelector(`[data-piece="${shown.piece}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: still() ? 'auto' : 'smooth' });
  }, [hint, edges]);

  // ---------- drawing ----------

  const cuts = useMemo(() => Array.from({ length: board.x.length }, (_, one) => pathOf(board, one)).join(''), [board.cut, board.cols]);
  const inHand = held ? held.pieces : [];
  const loose = [...new Set(board.pile.map((one) => board.group[one]!))].map((group) => board.pile.filter((one) => board.group[one] === group));
  const laid = board.group.flatMap((group, one) => (group === FIXED ? [one] : []));
  const name = (one: number) => `Piece ${one + 1}${straight(board, one) === 2 ? ', a corner' : straight(board, one) ? ', from the edge' : ''}${turnOf(one) ? `, turned ${['', 'right', 'upside down', 'left'][turnOf(one)]}` : ''}`;
  const placeOf = (one: number, at: Spot = { x: board.x[one]!, y: board.y[one]! }) => {
    const box = pieces!.box(one, board.turn[one]!);
    return { '--x': at.x + ROOM.x + box.x, '--y': at.y + ROOM.y + box.y, '--w': box.w, '--h': box.h } as Record<string, number>;
  };
  /** Pieces that move as one: their shadows first, so that none falls on a piece beside it. */
  const together = (group: number[], kind: string): ComponentChildren => (
    <div key={`${kind}${Math.min(...group)}`} class={`group ${kind}`}>
      {group.map((one) => <div key={`s${one}`} class="shade" data-one={one} style={placeOf(one)}><Sheet pieces={pieces!} piece={one} turn={board.turn[one]!} shadow /></div>)}
      {group.map((one) => {
        const can = kind === 'loose' && yourTurn;
        return can ? (
          <button
            key={one} type="button" tabIndex={one === group[0] ? 0 : -1} class={`one${picked === one ? ' picked' : ''}${shown?.piece === one ? ' hinted' : ''}`} data-one={one} data-can style={placeOf(one)} aria-label={`${name(one)}, on the table`}
            onClick={(event) => event.detail === 0 && pick(one)}
          >
            <Sheet pieces={pieces!} piece={one} turn={board.turn[one]!} />
          </button>
        ) : (
          <div key={one} class="one" data-one={one} style={placeOf(one)}><Sheet pieces={pieces!} piece={one} turn={board.turn[one]!} /></div>
        );
      })}
    </div>
  );
  const grid = (kind: string, children: ComponentChildren) => <svg class={kind} viewBox={`${-ROOM.x} ${-ROOM.y} ${TABLE.w} ${TABLE.h}`} aria-hidden="true">{children}</svg>;
  /** The outline of a piece over some place on the table. */
  const ghost = (piece: number, at: Spot, turn: number, kind: string) => {
    const home = homeOf(board, piece);
    return grid('marks', <path class={kind} d={pathOf(board, piece)} transform={`translate(${at.x} ${at.y}) rotate(${turn * 90}) translate(${-home.x} ${-home.y})`} />);
  };
  const single = board.pile.some((one) => joinedTo(board, one).length === 1);

  return (
    <div
      class="jigsaw" ref={root} data-side={room.side || undefined} data-done={over ? true : undefined} data-hand={held && !held.down ? true : undefined}
      style={{ '--wide': `${room.wide}px`, '--high': `${room.high}px`, '--rail': `${room.tray}px`, '--slot': `${slot}px`, '--rows': rows }}
      onPointerMove={move} onPointerUp={release} onPointerCancel={release}
      onContextMenu={(event) => {
        event.preventDefault();
        if (held) quarter();
      }}
    >
      <div
        class="mat" ref={mat} onScroll={follows} role="group" aria-label={`The table: ${laid.length} of ${board.x.length} pieces in place`} data-near={look.zoom > 1 || undefined} data-aim={picked !== null || undefined}
        onPointerDown={(event) => press(event, 'mat', yourTurn && pieces ? under(event.clientX, event.clientY, event.pointerType !== 'mouse') : null)}
      >
        <div class="world" style={{ '--s': `${scale}px` }}>
          <Part name="frame" class="frame" />
          {board.guide === 'picture' && url && <img class="faint" src={url} alt="" draggable={false} />}
          {board.guide !== 'none' && grid('cuts', <path d={cuts} />)}
          {pieces && laid.length > 0 && together(laid, 'laid')}
          {pieces && loose.filter((group) => !group.some((one) => inHand.includes(one))).map((group) => together(group, 'loose'))}
          {over && url && <img class="whole" src={url} alt="The finished picture" draggable={false} />}
          {shown && ghost(shown.piece, shown, 0, 'goal')}
          {picked !== null && hover && ghost(picked, { x: (hover.col + 0.5) * w, y: (hover.row + 0.5) * h }, board.turn[picked]!, 'aim')}
        </div>
      </div>
      {lid && url && (
        <button type="button" class="lid" onClick={() => setLid(false)} aria-label="Put the lid away">
          <img src={url} alt="What the picture will be" draggable={false} />
        </button>
      )}
      {picked !== null && !lid && <p class="tip" aria-hidden="true">{hover ? 'Enter sets it down' : board.turned ? 'Tap again to turn it, or tap its place' : 'Now tap its place'}</p>}
      <div class="tools">
        <Tool sign="lid" text="Lid" about="The finished picture" on={lid} onTap={() => setLid(!lid)} />
        <Tool sign="edges" text="Edges" about="Only pieces from the edge in the tray" on={edges} onTap={() => setEdges(!edges)} />
        <Tool sign="tidy" text="Tidy" about="Loose pieces back to the tray" off={!yourTurn || !single} onTap={() => void send({ do: 'tidy' })} />
        <span class="zoom">
          <Tool sign="out" about="See more of the table" off={look.zoom <= 1} onTap={() => step(1 / 1.6)} />
          <Tool sign="in" about="Look closer" off={look.zoom >= CLOSEST} onTap={() => step(1.6)} />
        </span>
      </div>
      <div class="heap" ref={tray} role="group" aria-label={`The tray: ${board.tray.length} pieces`} onPointerDown={(event) => event.target === event.currentTarget && press(event, 'tray', null)}>
        {pieces && waiting.map((one) => {
          const box = pieces!.box(one, board.turn[one]!);
          return (
            <button
              key={one} type="button" class={`bit${picked === one ? ' picked' : ''}${shown?.piece === one ? ' hinted' : ''}${inHand.includes(one) ? ' away' : ''}`} data-piece={one} data-can={yourTurn || undefined} disabled={!yourTurn} aria-label={name(one)} aria-pressed={picked === one}
              onPointerDown={(event) => press(event, 'tray', one)} onClick={(event) => event.detail === 0 && pick(one)}
            >
              <span style={{ width: `${box.w * small}px`, height: `${box.h * small}px` }}><Sheet pieces={pieces} piece={one} turn={board.turn[one]!} /></span>
            </button>
          );
        })}
        {!waiting.length && !over && <p class="empty">{board.tray.length ? 'No more edges here' : 'The tray is empty'}</p>}
      </div>
      {held && pieces && (
        <div class="held" ref={hand}>
          <div class={held.down ? 'lying' : 'lifted'} style={{ '--from': held.from, '--s': `${scale}px`, transform: `rotate(${held.turned * 90}deg)` }}>
            {(['shade', 'one'] as const).map((kind) => held.pieces.map((one) => {
              const box = pieces!.box(one, board.turn[one]!);
              const alone = inTray(board, held.piece);
              const [dx, dy] = alone ? [0, 0] : [board.x[one]! - board.x[held.piece]!, board.y[one]! - board.y[held.piece]!];
              return <div key={`${kind}${one}`} class={kind} style={{ '--x': dx + box.x, '--y': dy + box.y, '--w': box.w, '--h': box.h } as Record<string, number>}><Sheet pieces={pieces} piece={one} turn={board.turn[one]!} shadow={kind === 'shade'} /></div>;
            }))}
          </div>
        </div>
      )}
      <p class="heard" aria-live="polite">{picked === null ? '' : hover ? `Column ${hover.col + 1}, row ${hover.row + 1}. Enter sets it down` : `${name(picked)} chosen. The arrow keys move it over the table`}</p>
    </div>
  );
}

const SIGNS = {
  lid: 'M4 6h16v12H4zM4 15l4.500-4 3.500 3 3-2.500 5 4M15.500 9.200h.01',
  edges: 'M4 20V4h16M4 20h7c-1.500-2.500 3.500-2.500 2 0h7v-7c-2.500 1.500-2.500-3.500 0-2V4',
  tidy: 'M4 13v6h16v-6M12 4v9M8.500 9.500L12 13l3.500-3.500',
  in: 'M12 6v12M6 12h12',
  out: 'M6 12h12',
};
function Tool({ sign, text, about, on, off, onTap }: { sign: keyof typeof SIGNS; text?: string; about: string; on?: boolean; off?: boolean; onTap(): void }) {
  return (
    <Button kind="quiet" class="tool" title={about} aria-label={text ? `${text}: ${about}` : about} aria-pressed={on} disabled={off} onClick={onTap}>
      <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={SIGNS[sign]} /></svg>
      {text && <span>{text}</span>}
    </Button>
  );
}

function status({ game, hint, table, seat, over }: Props): string {
  if (over) return '';
  if (hint) return hint.do === 'put' && game.board.turn[hint.piece] ? 'Turn the marked piece. It goes there' : 'The marked piece goes there';
  const { done } = game.progress[game.shared ? 0 : (seat ?? 0)]!;
  if (done || game.board.pile.length) return '';
  if (table.seats.length > 1 && game.shared) return 'All play at once: drag a piece';
  return game.board.turned ? 'Tap a piece to turn it, then drag it' : 'Drag a piece out of the tray';
}

/** How far along each is. At one table that is the same for all, so it stands only beside you. */
function Extra({ game, of, side }: Props & { of: number }) {
  const { progress, shared } = game;
  if (shared && of !== side) return null;
  const { done, of: all } = progress[of]!;
  return (
    <>
      <span class="along" aria-hidden="true"><i style={{ width: `${(100 * done) / all}%` }} /></span>
      <span>{done} of {all}</span>
    </>
  );
}

// The seams close before it is told who did it.
export default defineView<PuzzleView<Board>, Action>({ View, Extra, status, hint: true, timed: true, ends: 2200 });
