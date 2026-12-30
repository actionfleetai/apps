import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { defineView, Part, still, useKit, type PlayProps } from '../../kit/web/index.ts';
import type { PuzzleView } from '../../kit/rules/index.ts';
import { isOpen, shapeOf } from './layouts.ts';
import { GONE, HIDDEN, kindOf, nameOf } from './tiles.ts';
import type { Action, Seen } from './rules.ts';

type Props = PlayProps<PuzzleView<Seen>, Action>;

/** A tile is 1 wide and LONG high. Each layer lies THICK further up and to the left: art.py draws the tile so. */
const LONG = 1.36;
const THICK = 0.14;
/** In points: a tile that fits is at least this wide, or the board opens nearer by, and then it is NEAR wide. Below CLOSE one may ask for that. */
const LEAST = 25;
/** A stack spread as thin as the Fortress shows next to nothing near by. Under this share of its open tiles on one screen it opens whole, down to tiles TINY wide. */
const SHARE = 0.4;
const TINY = 20;
const CLOSE = 32;
const NEAR = 44;
const MOST = 84;
/** What the buttons take from the tiles, with their gap: of the height when they are under them, of the width when they stand beside them. As in style.css. */
const UNDER = 50;
const BESIDE = 76;
/** Around the stack when it is near by, and how far in from each side and from the top it fades, as in style.css. */
const MARGIN = 20;
const FADE = [18, 14] as const;

const SIGNS = {
  shuffle: 'M4 7h3.500c5 0 5.500 10 10.500 10h2M4 17h3.500c1.700 0 2.800-1.200 3.600-2.700M13 9.500c.9-1.500 2.200-2.500 5-2.500h2M17.500 4.500L20 7l-2.500 2.500M17.500 14.500L20 17l-2.500 2.500',
  near: 'M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l4.500 4.500M11 8.200v5.600M8.200 11h5.600',
  far: 'M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l4.500 4.500M8.200 11h5.600',
  stop: 'M7 7h10v10H7z',
};
type Sign = keyof typeof SIGNS;

/** How many pairs could be taken one after another. */
function pairsOpen(moves: Action[] | null): number {
  const used = new Set<number>();
  for (const move of moves ?? []) if (move.do === 'pair' && !used.has(move.a) && !used.has(move.b)) used.add(move.a).add(move.b);
  return used.size / 2;
}

type Spot = readonly [x: number, y: number];

/** Where to look near by: the most of these tiles clear of the fading edges, and of such places the nearest to the middle of the stack. `spots`, from the corner of the stack, and `whole` are in tiles, the rest in points. */
function lookAt(spots: Spot[], whole: Spot, room: Spot): { to: [number, number]; count: number } {
  const size = [NEAR, NEAR * LONG];
  const tiles = spots.map((spot) => spot.map((at) => at * NEAR + MARGIN));
  const ends = [0, 1].map((k) => Math.max(0, whole[k]! * NEAR + 2 * MARGIN - room[k]!));
  const within = (at: number, k: number) => Math.min(ends[k]!, Math.max(0, at));
  // The best place can always be moved until a tile touches its upper or left side: no others need a look.
  const [xs, ys] = [0, 1].map((k) => [...new Set([ends[k]! / 2, ...tiles.map((tile) => within(tile[k]! - FADE[k]!, k))])]);
  let best = { to: [ends[0]! / 2, ends[1]! / 2] as [number, number], count: 0 };
  let far = Infinity;
  for (const x of xs!) for (const y of ys!) {
    const clear = tiles.filter((tile) => [x, y].every((at, k) => tile[k]! >= at + FADE[k]! - 0.5 && tile[k]! + size[k]! <= at + room[k]! - FADE[k]! + 0.5));
    if (!clear.length || clear.length < best.count) continue;
    // Those tiles in the middle, as far as the stack goes.
    const to = [0, 1].map((k) => {
      const all = clear.map((tile) => tile[k]!);
      return within((Math.min(...all) + Math.max(...all) + size[k]! - room[k]!) / 2, k);
    }) as [number, number];
    const off = Math.abs(to[0] - ends[0]! / 2) + Math.abs(to[1] - ends[1]! / 2);
    if (clear.length > best.count || off < far) [best, far] = [{ to, count: clear.length }, off];
  }
  return best;
}

function View({ game, options, moves, play, yourTurn, over, hint, last, side, table }: Props) {
  const { board, shared } = game;
  const { layout, faces } = board;
  const kit = useKit();
  const shape = shapeOf(layout);
  const { places } = shape;
  const there = (at: number) => faces[at] !== GONE;
  const open = (at: number) => there(at) && isOpen(shape, there, at);

  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<[number, number]>([0, 0]);
  const [all, setAll] = useState<[number, number]>([0, 0]);
  const [picked, setPicked] = useState<number | null>(null);
  const [focus, setFocus] = useState<number | null>(null);
  const [near, setNear] = useState<boolean | null>(null);
  const [shaken, setShaken] = useState<{ at: number; n: number } | null>(null);
  /** The tiles as they were dealt: another deal turns up from the start. */
  const deal = `${table.round}-${board.shuffles}`;
  useEffect(() => setPicked(null), [deal]);
  // Someone else may have taken it.
  const held = picked !== null && open(picked) ? picked : null;

  useLayoutEffect(() => {
    const measure = () => {
      const outer = box.current!.parentElement!;
      setRoom([box.current!.clientWidth, box.current!.clientHeight]);
      setAll([outer.clientWidth, outer.clientHeight]);
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);

  // Where the faces are, in tiles, from the upper left corner of the whole stack.
  const spots = places.map(({ layer, x, y }) => [x / 2 - (layer + 1) * THICK, (y / 2) * LONG - (layer + 1) * THICK] as const);
  const [west, north] = [Math.min(...spots.map(([x]) => x)), Math.min(...spots.map(([, y]) => y))];
  const across = Math.max(...spots.map(([x]) => x)) - west + 1 + THICK;
  const down = Math.max(...spots.map(([, y]) => y)) - north + LONG + THICK;
  // On a small phone held upright a high stack has width to spare and wants the height. From the size of both together, which this does not change.
  const under = Math.min(all[0] / across, (all[1] - UNDER) / down);
  const beside = all[0] < all[1] && under < LEAST && Math.min((all[0] - BESIDE) / across, all[1] / down) > under;
  const inStack = ([x, y]: Spot): Spot => [x - west, y - north];
  const fits = Math.min((room[0] - 6) / across, (room[1] - 6) / down, MOST); // A tile that is held rises over the edge.
  const small = fits < CLOSE;
  // As dealt, not as it lies now: the board must not change its size in the middle of a game.
  const spread = useMemo(() => {
    if (fits >= LEAST || fits < TINY) return false;
    const dealt = spots.filter((_, n) => isOpen(shape, () => true, n)).map(inStack);
    return lookAt(dealt, [across, down], room).count < SHARE * dealt.length;
  }, [layout, room]);
  const nearby = small && (near ?? (fits < LEAST && !spread));
  const unit = nearby ? NEAR : fits;
  const at = (n: number) => ({ left: (spots[n]![0] - west) * unit, top: (spots[n]![1] - north) * unit });
  const scroll = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // Where there is most to do first: the middle may be bare, as the yard of the Fortress is.
    if (nearby && room[0]) scroll.current!.scrollTo(...lookAt(spots.filter((_, n) => open(n)).map(inStack), [across, down], room).to);
  }, [nearby, layout, room[0], table.round]);
  useEffect(() => {
    // Near by, late in the game: once all that is left fits on the screen, none of it stays out of sight.
    const rest = nearby ? spots.filter((_, n) => there(n)) : [];
    if (!rest.length) return;
    const el = scroll.current!;
    const ends = [0, 1].map((k) => {
      const all = rest.map((spot) => (spot[k]! - (k ? north : west)) * unit + MARGIN);
      return [Math.min(...all), Math.max(...all) + (THICK + (k ? LONG : 1)) * unit] as const;
    });
    const [across, down] = [[el.scrollLeft, el.clientWidth], [el.scrollTop, el.clientHeight]].map(([now, size], k) => {
      const [from, to] = ends[k]!;
      return to - from > size! || (from >= now! && to <= now! + size!) ? now! : (from + to - size!) / 2;
    });
    if (across !== el.scrollLeft || down !== el.scrollTop) el.scrollTo({ left: across!, top: down!, behavior: still() ? 'auto' : 'smooth' });
  }, [faces, nearby]);
  const hinted = hint?.do === 'pair' ? [hint.a, hint.b] : [];
  useEffect(() => {
    if (hinted.length && nearby) box.current?.querySelector(`[data-n="${hinted[0]}"]`)?.scrollIntoView({ block: 'center', inline: 'center', behavior: still() ? 'auto' : 'smooth' });
  }, [hint]);

  const tap = (n: number) => {
    setFocus(n);
    if (!yourTurn) return;
    if (!open(n)) {
      kit.sound('refuse');
      kit.say(shape.above[n]!.some(there) ? 'Another tile lies on it' : 'It is held in on both sides');
      return setShaken({ at: n, n: (shaken?.n ?? 0) + 1 });
    }
    if (held !== null && held !== n && kindOf(faces[held]!) === kindOf(faces[n]!)) {
      setPicked(null);
      return void play({ do: 'pair', a: Math.min(held, n), b: Math.max(held, n) });
    }
    kit.sound('tap');
    setPicked(held === n ? null : n);
  };

  const mayShuffle = moves?.some((move) => move.do === 'shuffle') ?? false;
  const mayStop = moves?.some((move) => move.do === 'end') ?? false;
  const pairs = pairsOpen(moves);
  const shuffle = () => mayShuffle && play({ do: 'shuffle' });

  const first = places.findIndex((_, n) => open(n));
  const stop = focus !== null && there(focus) ? focus : first;
  // The tile that had the focus may be gone, or lie elsewhere after a shuffle. By keyboard one goes on from the nearest.
  const byKey = useRef(false);
  useEffect(() => {
    if (!byKey.current || focus === null || document.activeElement !== document.body) return;
    const [x, y] = spots[focus]!;
    const away = (n: number) => Math.abs(spots[n]![0] - x) + Math.abs(spots[n]![1] - y);
    const next = spots.map((_, n) => n).filter(open).sort((a, b) => away(a) - away(b))[0];
    if (next === undefined) return;
    setFocus(next);
    box.current!.querySelector<HTMLElement>(`[data-n="${next}"]`)?.focus();
  }, [faces]);
  const press = (event: KeyboardEvent) => {
    byKey.current = true;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const way = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[event.key];
    if (event.key === 'Escape') setPicked(null);
    else if (event.key.toLowerCase() === 's') shuffle();
    else if (!way || stop < 0) return;
    else {
      let [best, far] = [-1, Infinity];
      for (const [n, [x, y]] of spots.entries()) {
        if (!there(n) || faces[n] === HIDDEN) continue;
        const [dx, dy] = [x - spots[stop]![0], y - spots[stop]![1]];
        const on = dx * way[0]! + dy * way[1]!;
        const off = Math.abs(dx * way[1]!) + Math.abs(dy * way[0]!);
        if (on > 0.3 && on + 2 * off < far) [best, far] = [n, on + 2 * off];
      }
      if (best >= 0) {
        setFocus(best);
        box.current!.querySelector<HTMLElement>(`[data-n="${best}"]`)?.focus();
      }
    }
    event.preventDefault();
  };

  // The pair just taken, on its way out. Not the one from before the page opened.
  const opened = useRef(last?.n ?? 0);
  const popped = last && last.n !== opened.current && (shared || last.seat === side) ? (last.notes.find((note) => note.kind === 'pop')?.data as { places: [number, number]; faces: [number, number] } | undefined) : undefined;
  const middle = popped && [0, 1].map((k) => (spots[popped.places[0]]![k]! + spots[popped.places[1]]![k]!) / 2);

  const cleared = faces.every((face) => face === GONE);

  return (
    <div class="mahjong" data-beside={beside || undefined} data-shade={options.show || undefined} onKeyDown={press} onPointerDown={() => (byKey.current = false)}>
      <div class="room" ref={box}>
        {cleared && (
          <div class="cleared" role="img" aria-label="The table is bare">
            {[34, 35, 36, 37].map((face, n) => (
              <div key={face} class="mahjong-tile" style={{ '--late': `${700 + n * 110}ms` }}>
                <Part name="tile" class="blank" />
                <Part name={`face-${face + 1}`} class="face-of" />
              </div>
            ))}
          </div>
        )}
        <div class="round" ref={scroll} data-near={nearby || undefined}>
          <div class="stack-of-tiles" role="group" aria-label="The tiles" style={{ width: across * unit, height: down * unit, '--u': `${unit}px` }}>
            {unit > 0 && places.map((place, n) => {
              const face = faces[n]!;
              if (face === GONE) return null;
              const free = open(n);
              return (
                <button
                  key={`${deal}-${n}`} type="button" class={`mahjong-tile${place.layer ? ' raised' : ''}${free ? '' : ' shut'}${n === held ? ' held' : ''}${hinted.includes(n) ? ' hinted' : ''}`}
                  data-n={n} data-can={(yourTurn && free) || undefined} tabIndex={n === stop ? 0 : -1} aria-hidden={face === HIDDEN || undefined}
                  aria-label={face === HIDDEN ? undefined : [nameOf(face), options.show && !free ? 'not open' : '', n === held ? 'chosen' : ''].filter(Boolean).join(', ')}
                  style={{ ...at(n), zIndex: n, '--late': `${place.layer * 70 + place.x * 6}ms` }} onClick={() => tap(n)}
                >
                  <span key={shaken?.at === n ? shaken.n : 0} class={shaken?.at === n ? 'shaken' : ''}>
                    <Part name="tile" class="blank" />
                    {face !== HIDDEN && <Part name={`face-${face + 1}`} class="face-of" />}
                  </span>
                </button>
              );
            })}
            {stop >= 0 && <i class="here" style={at(stop)} />}
            {popped && popped.places.map((n, k) => {
              const way = spots[n]![0] - middle![0]! || (k ? 1 : -1);
              const to = [middle![0]! + (way < 0 ? -0.52 : 0.52) - spots[n]![0], middle![1]! - spots[n]![1]];
              return (
                <div key={`${last!.n}-${k}`} class="mahjong-tile taken" aria-hidden="true" style={{ ...at(n), '--dx': `${to[0]! * unit}px`, '--dy': `${to[1]! * unit}px` }}>
                  <Part name="tile" class="blank" />
                  <Part name={`face-${popped.faces[k]! + 1}`} class="face-of" />
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div class="tools">
        {!over && <>
          {options.show && moves && <p class="open-pairs"><b class="num">{pairs}</b> {pairs === 1 ? 'pair' : 'pairs'} open</p>}
          {small && <Tool sign={nearby ? 'far' : 'near'} text={nearby ? 'See it all' : 'Closer'} onTap={() => setNear(!nearby)} />}
          {mayStop ? <Tool sign="stop" text="Stop here" can call onTap={() => play({ do: 'end' })} /> : options.shuffles !== 0 && (
            <Tool sign="shuffle" text="Shuffle" count={board.shuffles} can={mayShuffle} call={mayShuffle && (!pairs || hint?.do === 'shuffle')} onTap={shuffle} />
          )}
        </>}
      </div>
    </div>
  );
}

function Tool({ sign, text, count, can, call, onTap }: { sign: Sign; text: string; count?: number; can?: boolean; call?: boolean; onTap(): void }) {
  const looks = sign === 'near' || sign === 'far';
  return (
    <button type="button" class={`tool${call ? ' call' : ''}`} data-can={can || undefined} disabled={!can && !looks} aria-label={count === undefined ? text : `${text}, ${count} left`} onClick={onTap}>
      <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={SIGNS[sign]} /></svg>
      {text}
      {count !== undefined && <b class="num">{count}</b>}
    </button>
  );
}

function status({ game, moves, hint, seat, over, table }: Props): string {
  const { shared, progress, out } = game;
  if (over) return '';
  if (seat !== null && !shared && out.includes(seat)) return 'You stopped. The others play on';
  if (moves && !moves.some((move) => move.do === 'pair')) {
    if (moves.some((move) => move.do === 'shuffle')) return 'No pairs left: shuffle the tiles';
    return table.may.undo ? 'No pairs left. Take moves back, or stop' : 'No pairs left';
  }
  if (hint?.do === 'pair') return 'These two match';
  return progress[shared ? 0 : (seat ?? 0)]!.done ? '' : 'Tap two open tiles that match';
}

/** How far along each is. */
function Extra({ game, of, side }: Props & { of: number }) {
  const { progress, shared, out } = game;
  const { done, of: all } = progress[of]!;
  if (shared && of !== side) return null;
  const left = all - done;
  return progress.length === 1 ? <span>{left} {left === 1 ? 'pair' : 'pairs'} to go</span> : (
    <>
      <span class="along" aria-hidden="true"><i style={{ width: `${(100 * done) / all}%` }} /></span>
      <span aria-label={`${left} pairs to go`}>{out.includes(of) ? 'stopped' : progress.length > 2 ? `${left} left` : `${left} ${left === 1 ? 'pair' : 'pairs'} left`}</span>
    </>
  );
}

export default defineView<PuzzleView<Seen>, Action>({ View, Extra, status, hint: true, timed: true, ends: 1400 });
