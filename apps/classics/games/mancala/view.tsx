import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Board, defineView, Part, still, useKit, usePick, type PlayProps } from '../../kit/web/index.ts';
import { Layout, SEED } from './layout.ts';
import { calm, replay, STILL, type Lie, type Plan } from './replay.ts';
import type { Move, State } from './rules.ts';
import { rowOf, sideOf, sow, storeOf, type Turn } from './sow.ts';

type Props = PlayProps<State, Move>;

/** How many seeds are drawn differently: seed-1 to seed-8 in skin.json. */
const KINDS = 8;

/** How big the space is, before it is first seen. */
function useRoom() {
  const ref = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<readonly [number, number]>([1, 1]);
  useLayoutEffect(() => {
    const box = ref.current!;
    const look = () => setRoom([box.clientWidth, box.clientHeight]);
    look();
    const watch = new ResizeObserver(look);
    watch.observe(box);
    return () => watch.disconnect();
  }, []);
  return { ref, room };
}

/** The way from the seeds as this page last had them to the seeds as they are. */
function usePlan(game: State): Plan {
  const had = useRef({ at: game.at, plan: STILL });
  if (had.current.at !== game.at) had.current = { at: game.at, plan: still() ? calm(replay(had.current.at, game)) : replay(had.current.at, game) };
  return had.current.plan;
}

/** The seeds. Each is a thing of its own, and flies from where it lay. */
function Seeds({ game, layout, plan }: { game: State; layout: Layout; plan: Plan }) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const [across] = layout.size;
    const unit = root.current!.clientWidth / across;
    for (const [seed, hops] of plan.hops) {
      const el = root.current!.querySelector<HTMLElement>(`[data-seed="${seed}"]`);
      if (!el) continue;
      const [x, y] = layout.seed(...hops.at(-1)!.to, seed);
      const from = ([place, n]: Lie) => layout.seed(place, n, seed);
      const way = ([a, b]: readonly [number, number], lift = 0) => ({ transform: `translate(${(a - x) * unit}px, ${(b - y - lift * 0.3) * unit}px) scale(${1 + lift * 0.35})`, zIndex: lift ? 900 : 1 });
      const last = hops.at(-1)!;
      const ms = last.at + last.ms;
      const frames = hops.flatMap((hop) => {
        const [start, end] = [from(hop.from), from(hop.to)];
        const middle = [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2] as const;
        return [
          { ...way(start), offset: hop.at / ms, easing: 'ease-out' },
          { ...way(middle, 1), offset: (hop.at + hop.ms / 2) / ms, easing: 'ease-in' },
          { ...way(end), offset: (hop.at + hop.ms) / ms, easing: 'linear' },
        ];
      });
      el.animate([{ ...way(from(hops[0]!.from)), offset: 0 }, ...frames], { duration: ms, id: 'sow' });
    }
    const flying = root.current!;
    return () => {
      for (const flight of flying.getAnimations({ subtree: true })) if (flight.id === 'sow') flight.cancel();
    };
  }, [plan, layout]);
  const [across, down] = layout.size;
  const lies = game.at.flatMap((seeds, place) => seeds.map((seed, n) => ({ seed, n, at: layout.seed(place, n, seed) })));
  return (
    <div class="seeds" ref={root}>
      {lies.sort((a, b) => a.seed - b.seed).map(({ seed, n, at: [x, y] }) => (
        <i key={seed} data-seed={seed} style={{ left: `${((x - SEED / 2) / across) * 100}%`, top: `${((y - SEED / 2) / down) * 100}%`, width: `${(SEED / across) * 100}%`, zIndex: n + 1 }}>
          <Part name={`seed-${(seed % KINDS) + 1}`} style={{ rotate: `${((seed * 47) % 50) - 25}deg` }} />
        </i>
      ))}
    </div>
  );
}

/** How many seeds lie in each place, as they fall. */
function Counts({ game, layout, plan, side }: { game: State; layout: Layout; plan: Plan; side: number }) {
  const kit = useKit();
  const now = game.at.map((seeds) => seeds.length);
  const [shown, setShown] = useState<number[] | null>(null);
  useLayoutEffect(() => {
    setShown(plan.counts[0]?.counts ?? null);
    const timers = [
      ...plan.counts.slice(1).map(({ at, counts }) => setTimeout(() => setShown(counts), at)),
      setTimeout(() => setShown(null), plan.ends),
      ...plan.sounds.map(({ at, kind }) => setTimeout(() => kit.sound(kind), at)),
    ];
    return () => timers.forEach(clearTimeout);
  }, [plan]);
  const [across, down] = layout.size;
  return (
    <>
      {(shown ?? now).map((many, place) => {
        const [x, y] = layout.count(place);
        const store = place >= 2 * layout.pits;
        const mine = store ? place - 2 * layout.pits === side : sideOf(game.o, place) === side;
        return <b key={place} class={`tally${store ? ' store' : ''}`} data-mine={mine || undefined} data-none={!many || undefined} style={{ left: `${(x / across) * 100}%`, top: `${(y / down) * 100}%` }}>{many}</b>;
      })}
    </>
  );
}

/** A line round a hollow. */
function Ring({ layout, place, kind }: { layout: Layout; place: number; kind: string }) {
  const [x, y] = layout.middle(place);
  const [w, h] = layout.hollow(place);
  const [across, down] = layout.size;
  return <i class={`ring ${kind}`} style={{ left: `${((x - w / 2) / across) * 100}%`, top: `${((y - h / 2) / down) * 100}%`, width: `${(w / across) * 100}%`, height: `${(h / down) * 100}%` }} />;
}

function View({ game, moves, play, side, hint, table }: Props) {
  const { ref, room } = useRoom();
  const { pits } = game.o;
  const [width, height] = room;
  const layout = useMemo(() => Layout.fits(pits, side, width, height), [pits, side, width, height]);
  const plan = usePlan(game);
  // Whoever may swap sides has nothing in their store yet: the offer lies there, and the board need not make room.
  const store = storeOf(game.o, game.turn);
  const pick = usePick<Move>({ moves, play, hint, to: (move) => ('pit' in move ? move.pit : store) });
  const places = game.at.map((_, place) => place);

  // Where a pit would lead, while a mouse is on it, a finger holds it or the keyboard is there.
  const [looked, setLooked] = useState<number | null>(null);
  useEffect(() => setLooked(null), [table.n]);
  const ahead: Turn | null = looked !== null && looked !== store && pick.targets.has(looked) ? sow(game.o, game.at.map((seeds) => seeds.length), game.turn, looked) : null;
  const look = (event: Event) => {
    if (event instanceof PointerEvent && event.pointerType !== 'mouse') return;
    const place = (event.target as HTMLElement).closest<HTMLElement>('[data-at]')?.dataset.at;
    setLooked(place === undefined ? null : Number(place));
  };

  const name = (place: number) => {
    if (place === store && pick.targets.has(store)) return 'Swap sides';
    const own = place >= 2 * pits ? place - 2 * pits === side : sideOf(game.o, place) === side;
    const many = game.at[place]!.length;
    return `${own ? 'your' : 'their'} ${place >= 2 * pits ? 'store' : `pit ${(place % pits) + 1}`}, ${many} ${many === 1 ? 'seed' : 'seeds'}`;
  };
  const [across, down] = layout.size;
  const last = game.last;
  return (
    <div class={`sowing${layout.upright ? ' upright' : ''}`} ref={ref} style={{ '--wait': `${plan.ends}ms` }} onPointerOver={look} onPointerLeave={() => setLooked(null)} onFocusIn={look} onFocusOut={() => setLooked(null)}>
      <Board
        label="Mancala board" cols={across} rows={down} art={`board-${pits}`} pick={pick} cells={places} onTap={(at) => moves && void play({ pit: at as number })} onAlt={(at) => setLooked(at as number)}
        where={(at) => {
          if (at === 'all') return [0, 0];
          const [x, y] = layout.reach(at as number).box;
          return [x, y];
        }}
        spot={(at) => {
          const { box: [, , w, h], out } = layout.reach(at as number);
          return { label: name(at as number), size: [w, h], class: out ? `out-${out}` : '', content: at === store && pick.targets.has(store) && <span class="swap">Swap sides</span> };
        }}
        pieces={[{
          at: 'all', id: 'all', size: layout.size,
          text: (
            <>
              {last && last.pit >= 0 && <Ring key={`from${table.n}`} layout={layout} place={last.pit} kind="from" />}
              {last && last.end >= 0 && <Ring key={`end${table.n}`} layout={layout} place={last.end} kind="end" />}
              {ahead && <Ring layout={layout} place={ahead.end} kind="ahead" />}
              {ahead?.takes.map((place) => place !== ahead.end && <Ring key={place} layout={layout} place={place} kind="ahead" />)}
              <Seeds game={game} layout={layout} plan={plan} />
              <Counts game={game} layout={layout} plan={plan} side={side} />
            </>
          ),
        }]}
      />
    </div>
  );
}

/** How far a player is from having more than half. */
function Extra({ game, of }: Props & { of: number }) {
  const { o, at, end } = game;
  if (end) return null;
  const more = o.pits * o.seeds + 1 - at[storeOf(o, of)]!.length;
  return <span>{more > 0 ? `${more} more to win` : 'More than half'}</span>;
}

function status({ game, yourTurn, moves, seats }: Props): string | null {
  if (!yourTurn || !moves) return null;
  const alone = seats.filter((seat) => seat.you).length === 1;
  const who = seats[game.turn]?.name;
  if (moves.some((move) => 'swap' in move)) return alone ? 'Your turn. Sow, or swap sides' : `${who}: sow, or swap sides`;
  if (game.last?.again) return alone ? 'In your store: go again' : `${who} goes again`;
  const { o, at, last } = game;
  if (o.game === 'oware' && !rowOf(o, at.map((seeds) => seeds.length), 1 - game.turn)) return alone ? 'Give the other side seeds' : `${who} must give seeds`;
  if (game.fresh) return `${alone ? 'Your turn. Tap' : `${who}: tap`} a pit with a ring`;
  if (last?.took) return `${seats[last.seat]?.name} took ${last.took}. ${alone ? 'Your turn' : `${who} to play`}`;
  return null;
}

export default defineView<State, Move>({ View, Extra, status, ends: 3400, hint: true, sides: ['First', 'Second'] });
