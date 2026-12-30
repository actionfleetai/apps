// A board: places to tap, pieces that move between them, and everything drawn
// in one unit, the width of a cell. A game says where its pieces are; the
// board works out which one moved, slides it there and fades what was taken.
// Tap, drag and the keyboard all work, for every game the same.
import type { ComponentChildren } from 'preact';
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { still, TableContext, useKit } from './context.ts';
import { Button, Part } from './ui.tsx';

/** A place: a cell's number, or any name the game gives it. */
export type At = number | string;

export interface Piece {
  at: At;
  /** Its picture, by its name in skin.json. */
  part?: string;
  /** What stays the same as it moves. Without it the board works it out. */
  id?: number | string;
  /** For those who listen: "white knight". */
  label?: string;
  /** Cells wide, or wide and high. 1 if left out. */
  size?: number | readonly [number, number];
  /** Taller than its square, as chessmen are: its foot is in the square, whichever way the board is turned. */
  stand?: boolean;
  /** Moved from its place, in cells: for stacks and fans. */
  dx?: number;
  dy?: number;
  /** Turned, in degrees. */
  turn?: number;
  /** Drawn on it: a letter, a number, anything. */
  text?: ComponentChildren;
  class?: string;
  /** Slides this much later, in ms: for pieces that move one after another. */
  delay?: number;
}
export interface Mark {
  at: At;
  /** 'last', 'check', 'win', 'hint', or a class of the game's own: `.mark.<kind>`. */
  kind: string;
}
export interface SpotLook {
  label?: string;
  class?: string;
  content?: ComponentChildren;
  size?: number | readonly [number, number];
}

// ---------- choosing a move ----------

export interface Pick<M = any> {
  picked: At | null;
  /** Tapping it does something now. */
  can(at: At): boolean;
  /** Where what is picked may go. */
  targets: ReadonlySet<At>;
  sources: ReadonlySet<At>;
  tap(at: At): boolean;
  drop(from: At, to: At): boolean;
  clear(): void;
  /** Several moves fit what was tapped, such as what a pawn becomes: ask which. */
  asking: { at: At; moves: M[] } | null;
  answer(move: M | null): void;
  face(move: M): { part?: string; label: string };
  hint: M | null;
  hinted: ReadonlySet<At>;
}
export interface PickHow<M> {
  /** The legal moves, or null when it is not your turn. */
  moves: M[] | null;
  play(move: M): void;
  /** Where a move starts, or null for one that only has an end, such as putting down a stone. */
  from?(move: M): At | null;
  to(move: M): At;
  /** How to show a move when several fit. */
  face?(move: M): { part?: string; label: string };
  /** A move to point at. */
  hint?: M | null;
}
/** Turns a list of legal moves into taps: first the piece, then where it goes. */
export function usePick<M>({ moves, play, from = () => null, to, face = (move) => ({ label: JSON.stringify(move) }), hint = null }: PickHow<M>): Pick<M> {
  const [chosen, setChosen] = useState<At | null>(null);
  const [asking, setAsking] = useState<Pick<M>['asking']>(null);
  const kit = useKit();
  const all = moves ?? [];
  const sources = useMemo(() => new Set(all.map(from).filter((at): at is At => at !== null)), [moves]);
  // A piece that must go on, as in a chain of jumps, is picked up already.
  const only = sources.size === 1 && all.every((move) => from(move) !== null) ? [...sources][0]! : null;
  const picked = chosen !== null && sources.has(chosen) ? chosen : only;
  const targets = useMemo(() => new Set(all.filter((move) => from(move) === null || from(move) === picked).map(to)), [moves, picked]);
  useEffect(() => setAsking(null), [moves]);
  const give = (at: At, fit: M[]): boolean => {
    if (!fit.length) return false;
    if (fit.length > 1) setAsking({ at, moves: fit });
    else {
      setChosen(null);
      play(fit[0]!);
    }
    return true;
  };
  return {
    picked, targets, sources, asking, face, hint,
    hinted: new Set(hint === null ? [] : [from(hint), to(hint)].filter((at): at is At => at !== null)),
    can: (at) => targets.has(at) || (sources.has(at) && at !== only),
    tap(at) {
      setAsking(null);
      if (give(at, all.filter((move) => to(move) === at && (from(move) === null || from(move) === picked)))) return true;
      if (at === picked || !sources.has(at)) {
        setChosen(null);
        return false;
      }
      setChosen(at);
      kit.say('');
      kit.sound('tap');
      return true;
    },
    drop: (start, end) => give(end, all.filter((move) => to(move) === end && from(move) === start)),
    clear: () => setChosen(null),
    answer(move) {
      setAsking(null);
      setChosen(null);
      if (move !== null) play(move);
    },
  };
}

// ---------- which piece is which ----------

interface Kept extends Piece {
  key: string;
  x: number;
  y: number;
  /** It was taken: it stays until whatever took it arrives. */
  gone?: boolean;
  /** Its picture changed where it is: it turns over. */
  turned?: number;
  z: number;
}
let count = 0;

function follow(before: Kept[], now: (Piece & { x: number; y: number })[], jumps: { from: At; to: At }[]): Kept[] {
  const old = new Set(before.filter((one) => !one.gone));
  const found = new Map<number, Kept>();
  const match = (n: number, one: Kept) => {
    found.set(n, one);
    old.delete(one);
  };
  const left = () => now.map((_, n) => n).filter((n) => !found.has(n));
  const named = new Map([...old].filter((one) => one.id !== undefined).map((one) => [one.id, one]));
  for (const n of left()) {
    const one = now[n]!.id !== undefined ? named.get(now[n]!.id) : undefined;
    if (one && old.has(one)) match(n, one);
  }
  const free = () => left().filter((n) => now[n]!.id === undefined);
  const byPlace = new Map<string, Kept[]>();
  for (const one of old) if (one.id === undefined) byPlace.set(`${one.at}|${one.part}`, [...(byPlace.get(`${one.at}|${one.part}`) ?? []), one]);
  for (const n of free()) {
    const one = byPlace.get(`${now[n]!.at}|${now[n]!.part}`)?.shift();
    if (one) match(n, one);
  }
  for (const { from, to } of jumps) {
    const n = free().find((k) => now[k]!.at === to);
    const one = [...old].find((each) => each.id === undefined && each.at === from);
    if (n !== undefined && one) match(n, one);
  }
  const pairs = free().flatMap((n) => [...old].filter((one) => one.id === undefined && one.part === now[n]!.part).map((one) => ({ n, one, far: Math.hypot(one.x - now[n]!.x, one.y - now[n]!.y) })));
  for (const { n, one } of pairs.sort((a, b) => a.far - b.far)) if (!found.has(n) && old.has(one)) match(n, one);
  for (const n of free()) {
    const one = [...old].find((each) => each.id === undefined && each.at === now[n]!.at);
    if (one) match(n, one);
  }
  const next = now.map((piece, n): Kept => {
    const was = found.get(n);
    const turned = (was?.turned ?? 0) + (was && was.part !== piece.part && was.x === piece.x && was.y === piece.y ? 1 : 0);
    return { ...piece, key: was?.key ?? `p${++count}`, turned, z: n };
  });
  return [...next, ...[...old].map((one) => ({ ...one, gone: true }))].sort((a, b) => Number(a.key.slice(1)) - Number(b.key.slice(1)));
}

// ---------- the board ----------

export interface BoardProps {
  /** Cells across and down. Places may fall between them. */
  cols: number;
  rows: number;
  /** What it is, for those who listen. */
  label: string;
  /** Turned half round, to sit at the other side. */
  flip?: boolean;
  /** A picture under everything, frame and all. */
  art?: string;
  /** How much of the picture is frame, in cells: all round, or [top, right, bottom, left]. */
  frame?: number | readonly [number, number, number, number];
  /** The places that can be tapped. Every cell, if left out. */
  cells?: readonly At[];
  /** Where a place is: its top left corner, in cells. A cell's number counts row by row, if left out. */
  where?(at: At): readonly [number, number];
  pieces?: Piece[];
  marks?: Mark[];
  /** From usePick: makes taps and drags into moves. */
  pick?: Pick;
  /** Without `pick`, or for what it does not take. */
  onTap?(at: At): void;
  /** What `onTap` can use now. */
  can?(at: At): boolean;
  /** A long press or a right click. */
  onAlt?(at: At): void;
  /** Drawing across places, as for a word or a run of squares. `done` when the finger lifts. */
  onSweep?(path: At[], done: boolean): void;
  /** How a place looks and what it is called. */
  spot?(at: At): SpotLook;
  /** The pieces that come along when the one at a place is dragged. Itself, if left out. */
  carry?(at: At): (number | string)[];
  /** SVG in cells, under or over the pieces: `<line x1="0.5" y1="0.5" x2="2.5" y2="0.5" />`. */
  under?: ComponentChildren;
  over?: ComponentChildren;
  class?: string;
  /** A hint is also drawn as an arrow, from the piece to where it goes. */
  arrow?: boolean;
  /** Ask again before a tap on a tiny place counts. On for `pick` when cells are under 30 px and it is a touch. */
  sure?: boolean;
}
const wide = (size: Piece['size']): readonly [number, number] => (typeof size === 'number' ? [size, size] : (size ?? [1, 1]));

export function Board(props: BoardProps) {
  const { cols, rows, label, flip = false, art, pick, marks = [] } = props;
  const spot = (at: At): SpotLook => props.spot?.(at) ?? {};
  const kit = useKit();
  const table = useContext(TableContext);
  const [top, right, bottom, left] = typeof props.frame === 'object' ? props.frame : Array<number>(4).fill(props.frame ?? 0);
  const across = cols + left! + right!;
  const down = rows + top! + bottom!;
  const cells = props.cells ?? Array.from({ length: cols * rows }, (_, n) => n);
  const root = useRef<HTMLDivElement>(null);
  const [focus, setFocus] = useState<At | null>(null);
  const [ghost, setGhost] = useState<At | null>(null);

  const placed = (at: At, w = 1, h = 1): [number, number] => {
    const [x, y] = props.where ? props.where(at) : [(at as number) % cols, Math.floor((at as number) / cols)];
    return flip ? [cols - x - w + left!, rows - y - h + top!] : [x + left!, y + top!];
  };

  // Pieces, each followed from where it was.
  const shown = useRef<Kept[]>([]);
  const seen = useRef(new Map<string, [number, number]>());
  const pieces = (props.pieces ?? []).map((piece) => {
    const [w, h] = wide(piece.size);
    const [x, y] = piece.stand ? placed(piece.at) : placed(piece.at, w, h);
    const way = flip ? -1 : 1;
    return { ...piece, x: x + way * (piece.dx ?? 0) - (piece.stand ? (w - 1) / 2 : 0), y: y + way * (piece.dy ?? 0) - (piece.stand ? h - 1 : 0) };
  });
  const jumps = (table?.last?.notes ?? []).flatMap(({ data }) => {
    const move = data as { from?: At; to?: At } | null | undefined;
    return move && typeof move === 'object' && move.from !== undefined && move.to !== undefined ? [{ from: move.from, to: move.to }] : [];
  });
  const kept = follow(shown.current, pieces, jumps);
  const [, again] = useState(0);
  const dropped = useRef<Map<string, [number, number]>>(new Map());

  useLayoutEffect(() => {
    const board = root.current!;
    const unit = board.clientWidth / across;
    const quiet = still();
    for (const piece of kept) {
      const el = board.querySelector<HTMLElement>(`[data-piece="${piece.key}"]`);
      if (!el) continue;
      const from = dropped.current.get(piece.key) ?? seen.current.get(piece.key);
      if (piece.gone) {
        const over = () => {
          shown.current = shown.current.filter((one) => one.key !== piece.key);
          again((n) => n + 1);
        };
        if (el.dataset.going) continue;
        el.dataset.going = '1';
        if (quiet) queueMicrotask(over);
        else el.animate([{ opacity: 1, scale: '1' }, { opacity: 0, scale: '0.8' }], { duration: 160, delay: 170, fill: 'both' }).finished.then(over, over);
        continue;
      }
      if (!from) {
        if (seen.current.size && !quiet) el.animate([{ opacity: 0, scale: '1.25' }, { opacity: 1, scale: '1' }], { duration: 180, delay: piece.delay ?? 0, easing: 'ease-out', fill: 'backwards' });
      } else if ((from[0] !== piece.x || from[1] !== piece.y) && !quiet) {
        const far = Math.hypot(from[0] - piece.x, from[1] - piece.y);
        const z = el.style.zIndex;
        el.style.zIndex = String(500 + piece.z);
        const slide = el.animate([{ translate: `${(from[0] - piece.x) * unit}px ${(from[1] - piece.y) * unit}px` }, { translate: '0 0' }], { duration: dropped.current.has(piece.key) ? 110 : Math.min(420, 170 + far * 32), delay: piece.delay ?? 0, easing: 'cubic-bezier(.3,.1,.2,1)', fill: 'backwards' });
        slide.finished.then(() => (el.style.zIndex = z), () => {});
      }
    }
    dropped.current.clear();
    seen.current = new Map(kept.filter((one) => !one.gone).map((one) => [one.key, [one.x, one.y]]));
    shown.current = kept;
  });

  // Fingers, mice and pens.
  const press = useRef<{ at: At; x: number; y: number; id: number; keys: string[]; moved: boolean; path: At[]; timer: number } | null>(null);
  const skipClick = useRef(false);
  const spotUnder = (x: number, y: number): At | null => {
    const el = document.elementsFromPoint(x, y).find((one) => root.current?.contains(one) && (one as HTMLElement).dataset.at !== undefined) as HTMLElement | undefined;
    return el ? cells[Number(el.dataset.at)]! : null;
  };
  /**
   * Where what is held goes: the place the finger is on. Between places, or
   * just beside one, the nearest that will take it. Back on its own place it
   * goes nowhere.
   */
  const targetNear = (x: number, y: number, from: At): At | null => {
    const box = root.current!.getBoundingClientRect();
    const unit = box.width / across;
    const under = spotUnder(x, y);
    if (under !== null && pick?.targets.has(under)) return under;
    if (under === from) return null;
    let best: At | null = null;
    let near = under === null ? 0.6 : 0.3;
    for (const at of pick?.targets ?? []) {
      const [w, h] = wide(spot(at).size);
      const [px, py] = placed(at, w, h);
      const [dx, dy] = [(x - box.left) / unit - px, (y - box.top) / unit - py];
      const far = Math.hypot(Math.max(-dx, dx - w, 0), Math.max(-dy, dy - h, 0));
      if (far < near) [best, near] = [at, far];
    }
    return best;
  };
  /** A finger hides what it holds, so that rides a little higher. It goes where the finger is all the same. */
  const liftOf = (event: PointerEvent): number => (event.pointerType === 'touch' ? (root.current!.clientWidth / across) * 0.3 : 0);
  const down_ = (event: PointerEvent) => {
    if (event.button > 0) return;
    const at = spotUnder(event.clientX, event.clientY);
    if (at === null) return;
    skipClick.current = false;
    const keys = pick?.sources.has(at) ? kept.filter((one) => !one.gone && (props.carry ? props.carry(at).includes(one.id!) : one.at === at)).map((one) => one.key) : [];
    // Of a stack, only the top one comes along.
    const held = props.carry ? keys : keys.slice(-1);
    press.current = { at, x: event.clientX, y: event.clientY, id: event.pointerId, keys: held, moved: false, path: [at], timer: 0 };
    if (props.onAlt) {
      press.current.timer = window.setTimeout(() => {
        if (!press.current || press.current.moved) return;
        press.current = null;
        skipClick.current = true;
        navigator.vibrate?.(12);
        props.onAlt!(at);
      }, 380);
    }
    if (props.onSweep) {
      root.current!.setPointerCapture(event.pointerId);
      props.onSweep([at], false);
    }
  };
  const move_ = (event: PointerEvent) => {
    const one = press.current;
    if (!one || one.id !== event.pointerId) return;
    if (props.onSweep) {
      const at = spotUnder(event.clientX, event.clientY);
      if (at !== null && at !== one.path.at(-1)) {
        one.moved = true;
        // Going back over the way undoes it.
        if (at === one.path.at(-2)) one.path.pop();
        else one.path.push(at);
        props.onSweep([...one.path], false);
      }
      return;
    }
    const dx = event.clientX - one.x, dy = event.clientY - one.y;
    if (!one.moved) {
      if (Math.hypot(dx, dy) < 7) return;
      one.moved = true;
      clearTimeout(one.timer);
      if (!one.keys.length) return;
      root.current!.setPointerCapture(event.pointerId);
      if (pick && pick.picked !== one.at) pick.tap(one.at);
    }
    const lift = liftOf(event);
    one.keys.forEach((key, n) => {
      const el = root.current!.querySelector<HTMLElement>(`[data-piece="${key}"]`);
      if (!el) return;
      el.style.translate = `${dx}px ${dy - lift}px`;
      el.style.zIndex = String(800 + n);
      el.dataset.held = event.pointerType;
    });
    const over = targetNear(event.clientX, event.clientY, one.at);
    for (const el of root.current!.querySelectorAll<HTMLElement>('[data-at]')) {
      if (over === null || cells[Number(el.dataset.at)] !== over) delete el.dataset.over;
      // A square of a plain board lights up whole.
      else el.dataset.over = props.where || spot(over).size ? '' : 'square';
    }
  };
  const up_ = (event: PointerEvent) => {
    const one = press.current;
    if (!one || one.id !== event.pointerId) return;
    press.current = null;
    clearTimeout(one.timer);
    if (props.onSweep) {
      skipClick.current = one.moved;
      props.onSweep(one.path, true);
      return;
    }
    if (!one.moved || !one.keys.length) return;
    skipClick.current = true;
    const unit = root.current!.clientWidth / across;
    const lift = liftOf(event);
    const to = event.type === 'pointercancel' ? null : targetNear(event.clientX, event.clientY, one.at);
    for (const el of root.current!.querySelectorAll<HTMLElement>('[data-over]')) el.removeAttribute('data-over');
    const taken = to !== null && pick!.drop(one.at, to);
    for (const key of one.keys) {
      const el = root.current!.querySelector<HTMLElement>(`[data-piece="${key}"]`);
      const piece = kept.find((each) => each.key === key);
      if (!el || !piece) continue;
      const dx = event.clientX - one.x, dy = event.clientY - one.y - lift;
      el.style.translate = '';
      el.style.zIndex = String(piece.z);
      delete el.dataset.held;
      const at: [number, number] = [piece.x + dx / unit, piece.y + dy / unit];
      if (taken) {
        // It goes on from where it was let go, once the rules have answered.
        dropped.current.set(key, at);
        el.animate([{ translate: `${dx}px ${dy}px` }, { translate: `${dx}px ${dy}px` }], { duration: 90 });
      } else if (!still()) el.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], { duration: 200, easing: 'ease-out' });
    }
  };
  const tap = (at: At) => {
    if (skipClick.current) {
      skipClick.current = false;
      return;
    }
    setFocus(at);
    const small = props.sure ?? (matchMedia('(pointer: coarse)').matches && root.current!.clientWidth / across < 30);
    if (small && pick?.picked === null && pick.targets.has(at) && ghost !== at) {
      kit.sound('tap');
      return setGhost(at);
    }
    setGhost(null);
    if (pick?.tap(at)) return;
    props.onTap?.(at);
  };
  useEffect(() => setGhost(null), [pick?.targets]);
  // The choices are as wide as they are: under their place, and no part of them off the board.
  const asked = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = asked.current;
    if (!el || !pick?.asking) return;
    const wide = root.current!.clientWidth;
    const middle = ((placed(pick.asking.at)[0] + 0.5) * wide) / across;
    el.style.left = `${Math.max(0, Math.min(middle - el.offsetWidth / 2, wide - el.offsetWidth))}px`;
  });

  // The keyboard begins at the nearest piece that can move, or at the last move.
  const low = (list: Iterable<At>) => [...list].filter((at) => cells.includes(at)).sort((a, b) => placed(b)[1] - placed(a)[1])[0];
  const start = focus !== null && cells.includes(focus) ? focus : (low(pick?.sources ?? []) ?? marks.filter((mark) => mark.kind === 'last' && cells.includes(mark.at)).at(-1)?.at ?? cells[0]!);
  const go = (event: KeyboardEvent) => {
    const way = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[event.key];
    if (event.key === 'Escape') pick?.clear();
    if (!way || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const here = placed(start);
    let best: At | null = null;
    let near = Infinity;
    for (const at of cells) {
      const [x, y] = placed(at);
      const on = (x - here[0]) * way[0]! + (y - here[1]) * way[1]!;
      const off = Math.abs((x - here[0]) * way[1]!) + Math.abs((y - here[1]) * way[0]!);
      if (on > 0.2 && on + off * 2.5 < near) [best, near] = [at, on + off * 2.5];
    }
    if (best === null) return;
    setFocus(best);
    root.current!.querySelector<HTMLElement>(`[data-at="${cells.indexOf(best)}"]`)?.focus();
  };

  const names = new Map<At, string[]>();
  for (const piece of props.pieces ?? []) if (piece.label) names.set(piece.at, [...(names.get(piece.at) ?? []), piece.label]);
  const drawing = (where: string, lines: ComponentChildren) => (
    <svg class={`lines ${where}`} viewBox={`${-left!} ${-top!} ${across} ${down}`} aria-hidden="true">
      <g transform={flip ? `rotate(180 ${cols / 2} ${rows / 2})` : undefined}>{lines}</g>
    </svg>
  );
  /** From the middle of one place to the middle of another. The drawing turns with the board. */
  const arrow = (from: At, to: At | undefined) => {
    if (to === undefined) return null;
    const middle = (at: At) => {
      const [w, h] = wide(spot(at).size);
      const [x, y] = props.where ? props.where(at) : [(at as number) % cols, Math.floor((at as number) / cols)];
      return [x + w / 2, y + h / 2] as const;
    };
    const [x, y] = middle(from);
    const [dx, dy] = [middle(to)[0] - x, middle(to)[1] - y];
    const far = Math.hypot(dx, dy);
    return <path class="arrow" transform={`translate(${x} ${y}) rotate(${(Math.atan2(dy, dx) * 180) / Math.PI})`} d={`M0 -0.07H${far - 0.36}V-0.22L${far - 0.02} 0L${far - 0.36} 0.22V0.07H0Z`} />;
  };
  const box = (x: number, y: number, w = 1, h = 1) => ({ '--x': x, '--y': y, '--w': w, '--h': h });

  return (
    <div class={`board-fit ${props.class ?? ''}`}>
      <div
        class="board" ref={root} role="group" aria-label={label} style={{ '--across': across, '--down': down }} data-flip={flip || undefined}
        onPointerDown={down_} onPointerMove={move_} onPointerUp={up_} onPointerCancel={up_} onKeyDown={go}
        onContextMenu={(event) => {
          event.preventDefault();
          const at = spotUnder(event.clientX, event.clientY);
          if (at !== null && props.onAlt && event.button === 2) props.onAlt(at);
        }}
      >
        {art && <Part name={art} class="board-art" />}
        {marks.map((mark) => {
          const [w, h] = wide(spot(mark.at).size);
          return <i key={`${mark.kind}${mark.at}`} class={`mark ${mark.kind}`} style={box(...placed(mark.at, w, h), w, h)} />;
        })}
        {props.under && drawing('under', props.under)}
        {cells.map((at, n) => {
          const look = spot(at);
          const [w, h] = wide(look.size);
          const can = pick?.can(at) || (props.can?.(at) ?? false);
          const state = pick?.picked === at ? 'picked' : pick?.targets.has(at) ? (names.has(at) ? 'take' : 'to') : pick?.sources.has(at) ? 'from' : undefined;
          return (
            <button
              key={String(at)} type="button" class={`spot ${look.class ?? ''}`} data-at={n} data-can={can || undefined} data-state={state} data-hint={pick?.hinted.has(at) || undefined} data-ghost={ghost === at || undefined}
              data-place={look.label ?? names.get(at)?.join(', ')}
              style={box(...placed(at, w, h), w, h)} tabIndex={start === at ? 0 : -1}
              aria-label={[look.label, ...(names.get(at) ?? []), state === 'picked' ? 'picked up' : state === 'to' || state === 'take' ? 'can go here' : state === 'from' ? 'can move' : ''].filter(Boolean).join(', ')}
              onClick={() => tap(at)}
            >
              {look.content}
            </button>
          );
        })}
        {kept.map((piece) => {
          const [w, h] = wide(piece.size);
          return (
            <div
              key={piece.key} class={`piece ${piece.class ?? ''}`} data-piece={piece.key} data-picked={(pick?.picked === piece.at && !props.carry) || undefined} aria-hidden="true"
              style={{ ...box(piece.x, piece.y, w, h), zIndex: piece.z, ...(piece.turn && { rotate: `${piece.turn}deg` }) }}
            >
              {piece.part && <Part key={`${piece.part}-${piece.turned}`} name={piece.part} class={piece.turned ? 'turned' : ''} />}
              {piece.text !== undefined && <span class="piece-text">{piece.text}</span>}
            </div>
          );
        })}
        {(props.over || props.arrow) && drawing('over', <>{props.over}{props.arrow && pick?.hint != null && arrow(...([...pick.hinted] as [At, At]))}</>)}
        {pick?.asking && (
          <div class="asking" role="menu" aria-label="Which?" style={box(...placed(pick.asking.at))} ref={asked}>
            {pick.asking.moves.map((move, n) => {
              const face = pick.face(move);
              return (
                <button key={n} type="button" role="menuitem" class="asked" data-can aria-label={face.label} onClick={() => pick.answer(move)}>
                  {face.part ? <Part name={face.part} /> : face.label}
                </button>
              );
            })}
            <Button kind="quiet" icon="close" aria-label="Neither" onClick={() => pick.answer(null)} />
          </div>
        )}
      </div>
    </div>
  );
}
