// What the page of a race is made of: the board with its pieces, which walk
// their way step by step, the dice, and the words that go with them.
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Board, Button, Dice, Part, still, usePick, type At, type Mark, type Piece, type PlayProps } from '../../web/index.ts';
export { nameOf, raceStatus } from './words.ts';
import { arrowTo, handOf, homeOf, placeOf, timesOf, type Move, type Plan, type Seen, type Sent, type State, type Went } from './track.ts';

export type RaceProps = PlayProps<State, Move>;

/** Where a piece is drawn: a place's number, `yard-<seat>-<piece>` while it waits, `home-<seat>-<piece>` at the end. */
export const spotOf = (plan: Plan, seat: number, piece: number, step: number): At => (step === homeOf(plan, seat) ? `home-${seat}-${piece}` : step === 0 ? `yard-${seat}-${piece}` : placeOf(plan, seat, step));

// ---------- when it has been seen ----------

/**
 * The piece that the player put down last, as move `n` of the table: which it is in the rules, which of those that
 * stand with it was in the hand, and whether it lies where it lands or where it is carried to from there.
 */
let laid: { n: number; piece: string; held: string; on: 'landed' | 'end' } | null = null;
const putAs = (last: RaceProps['last']) => (laid?.n === last?.n ? (laid?.on ?? null) : null);

/** What the last move did, each thing with the time it is seen at. */
export const lastSeen = ({ last }: Pick<RaceProps, 'last'>, plan: Plan): Seen[] => timesOf(last?.notes ?? [], plan, putAs(last));
/** How long the last move is to be seen, in ms. */
export const seenMs = (props: Pick<RaceProps, 'last'>, plan: Plan): number => Math.max(0, ...lastSeen(props, plan).map(({ done }) => done));
/** For `ends` of a view: the last move, and a moment to look at it. */
export const raceEnds = (props: Pick<RaceProps, 'last'>, plan: Plan): number => seenMs(props, plan) + 600;

/** Whether the last move has been seen. Until then nothing says what came of it, nor what to do next. */
export function useSeen(props: Pick<RaceProps, 'last'>, plan: Plan): boolean {
  const n = props.last?.n ?? 0;
  const [seen, see] = useState(n);
  useEffect(() => {
    const timer = setTimeout(() => see(n), seenMs(props, plan));
    return () => clearTimeout(timer);
  }, [n]);
  return seen === n || still() || !seenMs(props, plan);
}
/** Something that the game says, such as how many are home, as it was until the last move has been seen. */
export function useShown<T>(props: Pick<RaceProps, 'last'>, plan: Plan, now: T): T {
  const seen = useSeen(props, plan);
  const shown = useRef(now);
  if (seen) shown.current = now;
  return shown.current;
}

// ---------- the board ----------

export interface RaceBoardProps {
  props: RaceProps;
  plan: Plan;
  /** Cells across and down. */
  cols: number;
  rows: number;
  frame?: number | readonly [number, number, number, number];
  label: string;
  /** Where a place, a yard spot or a home spot is, already turned to the player: its top left corner, in cells. */
  where(at: At): readonly [number, number];
  /** What a place is called, for those who listen. */
  name?(place: number): string;
  /** How a piece looks: its picture, and what it is called. `size` is 1 if left out; `dy` as on a Board. */
  piece(seat: number, piece: number): { part: string; label: string; size?: number | readonly [number, number]; dy?: number };
  /** The way a piece is carried after it landed, as top left corners in cells, evenly apart: along a snake. Straight there, if left out. */
  glide?(from: At, to: At): readonly (readonly [number, number])[];
  /** Where a move lands, if the piece is carried on from there. It can be put down there too. */
  stop?(move: Move): At | undefined;
  /** A tap on where only one piece would land moves it too. */
  aims?: boolean;
  /** A tap on a place where nothing can be done now: to say why. */
  onIdle?(at: At): void;
  art?: string;
  marks?: Mark[];
  under?: ComponentChildren;
  over?: ComponentChildren;
  class?: string;
  /** Laid over the board: `<Place x y w h>`, in cells. */
  children?: ComponentChildren;
}

/** Several pieces on one place: how far off its middle the k-th of n is, and how large. */
function fan(k: number, n: number): { dx: number; dy: number; scale: number } {
  if (n < 2) return { dx: 0, dy: 0, scale: 1 };
  const wide = n === 2 ? 2 : Math.ceil(Math.sqrt(n));
  const rows = Math.ceil(n / wide);
  const gap = Math.min(0.42, 0.78 / wide);
  return { dx: ((k % wide) - (wide - 1) / 2) * gap, dy: (Math.floor(k / wide) - (rows - 1) / 2) * gap, scale: Math.max(0.56, 1 - 0.13 * wide) };
}

/** How long a piece takes to grow or shrink. */
const RESIZE_MS = 260;

interface Leg {
  from: At;
  to: At[];
  carried?: At;
  at: number;
  ms: number;
}
/** What moved in the last move, each piece with its ways and the time it sets off. One that was put down where it belongs has none. */
function legsOf(props: RaceProps, plan: Plan): { walks: Map<string, Leg[]>; waits: Map<string, number> } {
  const walks = new Map<string, Leg[]>();
  const waits = new Map<string, number>();
  for (const { kind, data, at, landed, done } of lastSeen(props, plan)) {
    if (kind === 'move' && done > at) {
      const { seat, piece, from, trail, carried } = data as Went;
      const spot = (step: number) => spotOf(plan, seat, piece, step);
      const id = `${seat}-${piece}`;
      const way = landed > at ? trail : trail.slice(-1);
      walks.set(id, [...(walks.get(id) ?? []), { from: spot(landed > at ? from : way[0]!), to: way.map(spot), at, ms: landed - at, ...(carried !== undefined && { carried: spot(carried) }) }]);
    }
    if (kind === 'capture') waits.set(`${(data as Sent).seat}-${(data as Sent).piece}`, at);
  }
  return { walks, waits };
}

interface Way {
  at: At;
  to: At;
  stop: At;
  move: Move;
}
/** Those of the ways that end on a place, or else those that land there and go on. */
function leading(ways: readonly Way[], at: At): Way[] {
  const ends = ways.filter((way) => way.to === at);
  return ends.length ? ends : ways.filter((way) => way.stop === at);
}

export function RaceBoard({ props, plan, where, piece: look, name, children, glide, stop, onIdle, ...board }: RaceBoardProps) {
  const { game, moves, play, hint, last, side } = props;
  const { carryMs = 500 } = plan;
  const root = useRef<HTMLDivElement>(null);
  const mine = moves?.find((move) => move.piece !== undefined) ? handOf(plan, game) : -1;

  // Pieces that stand together are one in the rules. Those that wait each have a spot of their own, and any may be tapped.
  const ways = useMemo(() => {
    if (!moves) return null;
    const found = new Map<string, Way>();
    for (const move of moves) {
      if (move.piece === undefined) continue;
      const steps = game.steps[mine]!;
      const step = steps[move.piece]!;
      steps.forEach((one, n) => {
        if (one !== step) return;
        const at = spotOf(plan, mine, n, step);
        const to = spotOf(plan, mine, n, move.to!);
        if (!found.has(`${at}|${move.by}`)) found.set(`${at}|${move.by}`, { at, to, stop: stop?.(move) ?? to, move });
      });
    }
    return [...found.values()];
  }, [moves]);
  // One way to go for each piece: a tap on it is enough. Else it is picked up, and put down where it should go.
  const single = !!ways && new Set(ways.map((way) => way.at)).size === ways.length;
  const hinted = hint?.piece === undefined ? null : (ways?.find((way) => way.move.piece === hint.piece && way.move.by === hint.by) ?? null);
  const [held, hold] = useState<At | null>(null);
  const letGo = () => {
    laid = null;
    hold(null);
  };
  const pick = usePick<Way>({
    moves: ways, play: (way) => void play(way.move), hint: hinted,
    from: (way) => (single ? null : way.at), to: (way) => (single ? way.at : way.to),
    face: (way) => ({ label: `Move ${way.move.by}` }),
  });
  /** Pieces that stand together are drawn apart, and any of them can be taken in the hand: the one that was put down is drawn as the one that moved. */
  const drawn = useRef(new Map<string, string>());
  const drawnAs = (id: string) => drawn.current.get(id) ?? id;
  /** The piece that a finger on a place takes along. */
  const topOf = (at: At) => `${mine}-${game.steps[mine]?.findIndex((step, n) => spotOf(plan, mine, n, step) === at)}`;
  // The board gives the same tap for a drag that starts and for a finger that lifts. Only the second is a click, and moves the piece.
  const clicked = useRef(false);
  const from = single ? held : pick.picked;
  const out = ways?.filter((way) => way.at === from) ?? [];
  const taking: typeof pick = {
    ...pick,
    ...(single && { sources: pick.targets, picked: held }),
    ...(out.length > 0 && { targets: new Set(out.flatMap(({ to, stop }) => [to, stop])) }),
    tap(at) {
      if (!single || clicked.current) return pick.tap(at);
      hold(at);
      return true;
    },
    drop(at, to) {
      const fit = leading(ways!.filter((way) => way.at === at), to);
      if (fit.length !== 1) return pick.drop(at, to);
      const [way] = fit as [Way];
      laid = { n: last!.n + 1, piece: `${mine}-${way.move.piece}`, held: topOf(at), on: way.to === to ? 'end' : 'landed' };
      // Nothing is drawn again before the rules have answered: that would take the piece back to where it came from.
      void play(way.move).then((taken) => (taken ? pick.clear() : letGo()));
      return true;
    },
  };

  /** Where a tap would take each piece. */
  const aims = new Set(single ? ways!.map((way) => way.to) : []);
  const stops = new Set(ways?.flatMap((way) => (way.stop === way.to ? [] : [way.stop])));
  const aimed = (at: At) => {
    const fit = board.aims && ways ? leading(ways, at) : [];
    return fit.length === 1 ? fit[0] : undefined;
  };

  const seen = useSeen(props, plan);
  const { walks, waits } = useMemo(() => {
    if (laid && laid.n === last?.n && laid.held !== laid.piece) {
      const { piece, held } = laid;
      const [one, other] = [drawnAs(piece), drawnAs(held)];
      drawn.current.set(piece, other).set(held, one);
    }
    return legsOf(props, plan);
  }, [last?.n]);
  const crowd = new Map<At, { seat: number; n: number }[]>();
  game.steps.forEach((steps, seat) => steps.forEach((step, n) => {
    const at = spotOf(plan, seat, n, step);
    crowd.set(at, [...(crowd.get(at) ?? []), { seat, n }]);
  }));
  const pieces: Piece[] = [...crowd].flatMap(([at, all]) =>
    all.map(({ seat, n }, k): Piece => {
      const { part, label, size = 1, dy = 0 } = look(seat, n);
      const [w, h] = typeof size === 'number' ? [size, size] : size;
      const { dx, dy: down, scale } = fan(k, all.length);
      return {
        at, id: drawnAs(`${seat}-${n}`), part, label, class: `race-${drawnAs(`${seat}-${n}`)}${!single && pick.picked === at ? ' up' : ''}`, size: [w * scale, h * scale],
        // In the middle of its cell, standing on the same foot however small it is.
        dx: dx + (1 - w * scale) / 2, dy: down + (1 - h) / 2 + dy + h * (1 - scale) * (h > w ? 0.8 : 0.5),
        ...(waits.has(`${seat}-${n}`) && { delay: waits.get(`${seat}-${n}`)! }),
      };
    }));
  // Whoever stands lower on the board is in front.
  const depth = ({ at, dy = 0, size }: Piece) => where(at)[1] + dy + (size as [number, number])[1];
  pieces.sort((one, other) => depth(one) - depth(other));

  const wide = useRef(new Map<string, number>());
  // The board slides a piece straight to its place. A piece that walked goes there again, step by step.
  const drew = useRef(last?.n);
  useLayoutEffect(() => {
    const before = wide.current;
    const sizes = pieces.map(({ id, size }) => ({ id: id as string, now: (size as [number, number])[0] }));
    const legsFor = new Map([...walks].map(([id, legs]) => [drawnAs(id), legs]));
    const waitFor = new Map([...waits].map(([id, ms]) => [drawnAs(id), ms]));
    wide.current = new Map(sizes.map(({ id, now }) => [id, now]));
    if (drew.current === last?.n) return;
    drew.current = last?.n;
    hold(null);
    if (still()) return;
    // A piece may be smaller in its yard or at home. It grows as it sets off, or shrinks as it arrives, and until then it keeps its size.
    for (const { id, now } of sizes) {
      const was = before.get(id) ?? now;
      const legs = legsFor.get(id), end = legs?.[legs.length - 1];
      if (was === now || (!legs && !waitFor.has(id))) continue;
      const delay = waitFor.get(id) ?? (was < now ? legs![0]!.at : end!.at + end!.ms + (end!.carried === undefined ? 0 : carryMs) - RESIZE_MS);
      root.current?.querySelector(`.race-${id} > .part`)?.animate([{ scale: was / now, transformOrigin: '50% 80%' }, { scale: 1, transformOrigin: '50% 80%' }], { duration: RESIZE_MS, delay: Math.max(0, delay), fill: 'backwards' });
    }
    for (const [id, legs] of walks) {
      const el = root.current?.querySelector<HTMLElement>(`.race-${drawnAs(id)}`);
      const [seat, n] = id.split('-').map(Number) as [number, number];
      const ends = where(spotOf(plan, seat, n, game.steps[seat]![n]!));
      if (!el) continue;
      for (const slide of el.getAnimations()) slide.finish();
      const total = Math.max(...legs.map((leg) => leg.at + leg.ms + (leg.carried === undefined ? 0 : carryMs)));
      const frames: Keyframe[] = [];
      const put = (at: At, time: number) => putAt(where(at), time);
      const putAt = ([x, y]: readonly [number, number], time: number) => {
        frames.push({ translate: `calc(var(--u) * ${x - ends[0]}) calc(var(--u) * ${y - ends[1]})`, zIndex: 600, offset: Math.min(1, time / total) });
      };
      put(legs[0]!.from, 0);
      for (const { from, to, carried, at, ms } of legs) {
        put(from, at);
        to.forEach((step, k) => put(step, at + (ms * (k + 1)) / to.length));
        if (carried !== undefined) {
          const way = glide?.(to[to.length - 1]!, carried) ?? [];
          way.forEach((spot, k) => putAt(spot, at + ms + (carryMs * (k + 1)) / (way.length + 1)));
          put(carried, at + ms + carryMs);
        }
        // The hops: only the picture goes up and down.
        const hop = ms / to.length;
        if (ms) el.querySelector('.part')?.animate([{ transform: 'none', easing: 'ease-out' }, { transform: 'translateY(-26%) scale(1.06)', easing: 'ease-in' }, { transform: 'none' }], { duration: hop, iterations: to.length, delay: at });
      }
      el.animate(frames, { duration: total });
    }
  }, [last?.n]);
  useEffect(() => () => void (laid = null), []);

  const places = useMemo(() => [...new Set(plan.paths.flat().filter((place) => place >= 0))].sort((a, b) => a - b), [plan]);
  const own = game.steps[side]!.map((_, n) => n);
  const cells: At[] = [...places, ...game.steps.flatMap((steps, seat) => steps.map((_, n) => `yard-${seat}-${n}`)), ...(mine >= 0 ? game.steps[mine]! : own).map((_, n) => `home-${mine >= 0 ? mine : side}-${n}`)];
  const [top, right, bottom, left] = typeof board.frame === 'object' ? board.frame : Array<number>(4).fill(board.frame ?? 0);
  return (
    <div
      class="race" ref={root} data-unseen={!seen || undefined} onPointerDownCapture={() => (clicked.current = false)} onClickCapture={() => (clicked.current = true)} onPointerCancel={letGo}
      onPointerUp={() => laid?.n !== (last?.n ?? 0) + 1 && hold(null)}
      style={{ '--across': board.cols + left! + right!, '--down': board.rows + top! + bottom!, '--left': left, '--top': top }}
    >
      <Board
        {...board} where={where} pieces={pieces} pick={taking} carry={(at) => [drawnAs(topOf(at))]} cells={cells} sure={false}
        can={(at) => !!aimed(at)} onTap={(at) => (aimed(at) ? void play(aimed(at)!.move) : onIdle?.(at))}
        spot={(at) => ({ label: typeof at === 'number' ? (name?.(at) ?? `place ${at + 1}`) : at.startsWith('yard') ? 'waiting' : 'home', class: aims.has(at) ? (crowd.has(at) ? 'aim hit' : 'aim') : stops.has(at) ? 'stop' : '' })}
      />
      {children && <div class="race-over">{children}</div>}
    </div>
  );
}

/** A thing laid over the board, in cells, such as the dice in a yard. */
export function Place({ x, y, w, h, children, class: extra }: { x: number; y: number; w: number; h: number; children: ComponentChildren; class?: string }) {
  return <div class={`race-place ${extra ?? ''}`} style={{ '--x': x, '--y': y, '--w': w, '--h': h }}>{children}</div>;
}

// ---------- the dice ----------

/**
 * The dice of one seat, or of them all when `of` is left out. A tap throws them
 * when it is the player's turn to. With a set for each seat, only the last
 * throw and the next one are there to see.
 */
export function RaceDice({ props, plan, of }: { props: RaceProps; plan: Plan; of?: number }) {
  const { game, moves, play, hint, last } = props;
  const { dice } = plan;
  const seen = useSeen(props, plan);
  const next = game.rolling && !props.over && (of === undefined || of === game.turn);
  const lies = game.by >= 0 && (of === undefined || of === game.by);
  if (!next && !lies) return null;
  const can = next && !!moves?.[0]?.roll;
  // A face that has been played is faint, and so are all while steps won are to be moved.
  const left = [...game.left];
  const single = dice.count > 1 && dice.faces.length > 2 && !game.rolling && dice.read(game.faces).length === dice.count;
  const dim = game.faces.map((face) => {
    const at = left.indexOf(face);
    if (at >= 0) left.splice(at, 1);
    return game.extra.length > 0 || (single && at < 0);
  });
  // Faces of two-sided things are 0 and 1; to the kit's dice 0 is one not thrown yet.
  const two = dice.faces.length === 2;
  const says = `${can ? (game.by === game.turn && last?.notes.some(({ kind }) => kind !== 'begin') ? 'Roll again' : 'Roll') : 'Dice'}${game.by >= 0 ? `. Last roll: ${dice.read(game.faces).join(' and ')}` : ''}`;
  // The same element all along: the kit's dice tumble only where they lay before.
  return (
    <button
      type="button" class="race-dice" disabled={!can} data-dice={dice.count} data-can={can || undefined} data-next={(next && !can && seen) || undefined} data-unseen={!seen || undefined}
      data-hint={(can && hint?.roll) || undefined} data-place="Dice" aria-label={says} onClick={() => void play({ roll: true })}
    >
      <Dice values={two ? game.faces.map((face) => face + 1) : game.faces} roll={game.rolls} dim={dim} label={says} part={(value) => `${dice.part}-${two ? (value + 1) % 2 : value}`} />
    </button>
  );
}

/** Whose dice they are, where all throw in one place: whoever threw what lies there, until it is the player's turn to throw and that has been seen. */
export function useThrower(props: RaceProps, plan: Plan): number {
  const { game, yourTurn, over } = props;
  const seen = useSeen(props, plan);
  return game.by < 0 || (seen && game.rolling && yourTurn && !over) ? game.turn : game.by;
}

/** A pass that has to be tapped: when nothing plays by itself. */
export function PassButton({ props }: { props: RaceProps }) {
  return props.moves?.[0]?.pass ? <Button kind="main" class="race-pass" data-can onClick={() => void props.play({ pass: true })}>No move: pass</Button> : null;
}

// ---------- by keyboard ----------

/**
 * For whatever holds the board and the dice: `<div {...useRaceKeys(props)}>`. To
 * those who play by keyboard it gives the focus to what can be done next, and
 * the arrows go from there to the next such thing, not over every place between.
 */
export function useRaceKeys(props: RaceProps) {
  const ref = useRef<HTMLDivElement>(null);
  const keys = useRef(false);
  const able = () => [...(ref.current?.querySelectorAll<HTMLElement>('[data-can]') ?? [])].filter((el) => el.offsetParent);
  useEffect(() => {
    if (keys.current && props.yourTurn) able()[0]?.focus();
  }, [props.table.n]);
  return {
    ref,
    onPointerDownCapture: () => void (keys.current = false),
    onKeyDownCapture(event: KeyboardEvent) {
      keys.current = true;
      const all = able();
      const next = arrowTo(event.key, all.indexOf(document.activeElement as HTMLElement), all.length);
      if (next === null) return;
      event.preventDefault();
      event.stopPropagation();
      all[next]!.focus();
    },
  };
}

/** Beside a name: the seat's piece, and how many are home. */
export function HomeCount({ props, plan, of, part }: { props: RaceProps; plan: Plan; of: number; part: string }) {
  const steps = props.game.steps[of]!;
  const home = useShown(props, plan, steps.filter((step) => step === homeOf(plan, of)).length);
  return (
    <>
      <Part name={part} />
      <span>{home}/{steps.length}<span class="heard"> home</span></span>
    </>
  );
}
