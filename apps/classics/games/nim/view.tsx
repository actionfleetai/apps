import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Board, Button, defineView, Part, useKit, type PlayProps } from '../../kit/web/index.ts';
import { layoutOf, STEP, type Place } from './layout.ts';
import type { Move, State } from './rules.ts';

/** The pictures of stones and pins: how large, and how high the middle of the foot is in them. */
const STONE = { wide: 1.2, high: 1, foot: 0.28 };
const PIN = { wide: 0.8, high: 1.4, foot: 0.24 };
const STONES = [1, 4, 2, 5, 3, 6];
/** Where each is tapped: from its top to its lower edge. Those in front cover those behind, just as the pictures do. */
const REACH = { stacks: { wide: 1.12, up: 0.6, high: 0.67 }, ground: { wide: 0.96, up: 0.6, high: 0.67 }, pins: { wide: 0.84, up: 1.01, high: 1.15 } };
/** How far what is chosen comes up. */
const LIFT = 0.1;

const sizeOf = (heap: number[]) => heap.filter(Boolean).length;
const nameOf = ({ heap, at }: Pick<Place, 'heap' | 'at'>) => `${heap}-${at}`;

/** What may be done, and what the last one is worth. */
function goalOf({ o: { from, most, lose }, heaps }: State): [string, string] {
  const some = most ? `Take ${most === 2 ? '1 or 2' : `1 to ${most}`}` : 'Take any number';
  const how = from === 'row' ? 'Knock down one, or two side by side.' : from === 'both' ? `${some} from one, or the same from both.` : heaps.length > 1 ? `${some} from one heap.` : `${some} each turn.`;
  return [how, `Whoever ${from === 'row' ? 'knocks down' : 'takes'} the last one ${lose ? 'loses' : 'wins'}.`];
}

const BROAD = matchMedia('(min-aspect-ratio: 1)');
function useBroad(): boolean {
  const [broad, setBroad] = useState(BROAD.matches);
  useEffect(() => {
    const turned = () => setBroad(BROAD.matches);
    BROAD.addEventListener('change', turned);
    return () => BROAD.removeEventListener('change', turned);
  }, []);
  return broad;
}

/** A picture has its soft shadow in it. These tell the thing from its shadow: the one draws a line around it, the other leaves the shadow out. */
const Filters = () => (
  <svg class="filters" width="0" height="0" aria-hidden="true">
    <filter id="nim-edge" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB">
      <feComponentTransfer in="SourceAlpha" result="solid"><feFuncA type="linear" slope="6" intercept="-4.6" /></feComponentTransfer>
      <feMorphology in="solid" operator="dilate" radius="2" result="wider" />
      <feFlood class="edge" />
      <feComposite in2="wider" operator="in" result="edge" />
      <feComposite in="SourceGraphic" in2="solid" operator="in" result="thing" />
      <feMerge><feMergeNode in="SourceGraphic" /><feMergeNode in="edge" /><feMergeNode in="thing" /></feMerge>
    </filter>
    <filter id="nim-bare" color-interpolation-filters="sRGB">
      <feComponentTransfer in="SourceAlpha" result="solid"><feFuncA type="linear" slope="6" intercept="-4.6" /></feComponentTransfer>
      <feComposite in="SourceGraphic" in2="solid" operator="in" />
    </filter>
  </svg>
);

function View({ game, moves, play, hint, table, over }: PlayProps<State, Move>) {
  const kit = useKit();
  const [chosen, setChosen] = useState<Move | null>(null);
  useEffect(() => setChosen(null), [table.n, table.round]);
  useEffect(() => void (hint && setChosen(hint)), [hint]);

  const { from, most } = game.o;
  const pins = from === 'row';
  const broad = useBroad();
  const layout = useMemo(() => layoutOf(game, broad), [game.heaps.map((heap) => heap.length).join(), pins, broad]);
  const sizes = game.heaps.map(sizeOf);
  const last = new Set(game.last.map(([heap, at]) => nameOf({ heap, at })));
  const there = (one: Place) => game.heaps[one.heap]![one.at] === 1;
  const mine = moves ? chosen : null;
  const isChosen = ({ heap, at }: Place) => {
    if (!mine || (heap !== mine.heap && !mine.both)) return false;
    return mine.at === undefined ? at >= sizes[heap]! - mine.take : at >= mine.at && at < mine.at + mine.take;
  };
  const can = (one: Place) => moves !== null && there(one);
  /** Down to this one, or as far as may be taken. */
  const takeOf = ({ heap, at }: Place) => Math.min(sizes[heap]! - at, most || Infinity);

  // Whoever plays by the keyboard had their place on what is now gone, so give them one again.
  const byKeys = useRef(false);
  useEffect(() => {
    if (!moves || !byKeys.current || document.activeElement !== document.body) return;
    byKeys.current = false;
    document.querySelector<HTMLElement>('.nim-play .spot[tabindex="0"]')?.focus();
  }, [table.n]);

  const send = (move: Move) => {
    setChosen(null);
    byKeys.current = !!document.activeElement?.matches(':focus-visible');
    // From both, it is the same move whichever heap it was chosen in.
    void play(move.both ? { ...move, heap: 0 } : move);
  };
  const tap = (one: Place) => {
    if (!can(one)) return;
    // Twice on the same one is as good as the button.
    if (mine && isChosen(one) && (pins || mine.take === takeOf(one))) return send(mine);
    if (!pins && sizes[one.heap]! - one.at > takeOf(one)) kit.say(`At most ${most} in one turn`);
    choose(one, mine?.take === 1 ? { heap: mine.heap, at: mine.at! } : null);
  };
  /** Down to this one; of pins, this one and the one `beside` it, if that is where it is. */
  const choose = (one: Place, beside: Pick<Place, 'heap' | 'at'> | null) => {
    kit.sound('tap');
    if (!pins) setChosen({ heap: one.heap, take: takeOf(one) });
    else if (beside?.heap === one.heap && Math.abs(beside.at - one.at) === 1) setChosen({ heap: one.heap, take: 2, at: Math.min(beside.at, one.at) });
    else setChosen({ heap: one.heap, take: 1, at: one.at });
  };

  const places = layout.places.filter((one) => there(one) || (pins && last.has(nameOf(one))));
  const byName = new Map(places.map((one) => [nameOf(one), one]));
  // A finger may also slide over the stones until the button says the right number.
  const finger = useRef<{ from: Place; on: Place; slid: boolean } | null>(null);
  const under = ({ clientX, clientY }: PointerEvent): Place | null => {
    const spot = document.elementFromPoint(clientX, clientY)?.closest<HTMLElement>('.nim-play .spot');
    const one = spot ? places[Number(spot.dataset.at)] : undefined;
    return one && can(one) ? one : null;
  };
  const press = (event: PointerEvent) => {
    const from = under(event);
    finger.current = from && { from, on: from, slid: false };
  };
  const slide = (event: PointerEvent) => {
    const now = finger.current;
    const on = now && event.buttons ? under(event) : null;
    if (!now || !on || nameOf(on) === nameOf(now.on)) return;
    finger.current = { from: now.from, on, slid: true };
    choose(on, now.from);
  };
  /** The end of a slide is not a tap as well. */
  const lift = (event: MouseEvent) => {
    if (finger.current?.slid && event.detail) event.stopPropagation();
    finger.current = null;
  };
  const box = pins ? PIN : STONE;
  const { wide, up, high } = REACH[layout.kind];
  const liftOf = (one: Place) => (isChosen(one) ? LIFT : 0);
  /** A second tap where the first one was must find the same stone, though it has come up. In a stack only the lowest one has that place to itself. */
  const downOf = (one: Place) => (layout.kind !== 'stacks' || takeOf(one) === mine?.take ? liftOf(one) : 0);
  const lastHere = (heap: number) => game.last.filter(([one]) => one === heap).length;
  const both = from === 'both' && mine && Math.min(...sizes) >= mine.take;
  return (
    <>
      <Filters />
      <p class="goal">{goalOf(game)[0]} <b>{goalOf(game)[1]}</b></p>
      <div class="reach" style={{ '--lift': LIFT }} onPointerDown={press} onPointerMove={slide} onClickCapture={lift}>
        <Board
          // Made anew when something was taken: it remembers the place the keyboard was on, and that may be gone.
          key={`${table.round}|${sizes.join()}|${last.size}`}
          label={pins ? 'Rows of pins' : 'Heaps'} class={layout.kind} cols={layout.cols} rows={layout.rows}
          cells={[...byName.keys()]} where={(at) => {
            const one = byName.get(at as string)!;
            return [one.x - wide / 2, one.y - up - liftOf(one)];
          }}
          can={(at) => can(byName.get(at as string)!)} onTap={(at) => tap(byName.get(at as string)!)}
          under={
            <>
              {layout.line && <path class="row" d={layout.line} />}
              {layout.gaps?.map(({ x, y }) => <ellipse key={`gap-${x}`} class="hole" cx={x} cy={y} rx="0.2" ry="0.09" />)}
              {layout.places.filter((one) => !there(one)).map((one) => {
                const name = nameOf(one);
                if (layout.kind !== 'stacks') return <ellipse key={name} class={last.has(name) ? 'hole last' : 'hole'} cx={one.x} cy={one.y} rx={pins ? 0.2 : 0.36} ry={pins ? 0.09 : 0.16} />;
                if (last.has(name)) return <rect key={name} class="hole last" x={one.x - 0.42} y={one.y - 0.38} width="0.84" height={STEP - 0.07} rx="0.14" />;
                return one.at === 0 && <ellipse key={name} class="hole" cx={one.x} cy={one.y} rx="0.42" ry="0.16" />;
              })}
            </>
          }
          over={layout.counts.map(({ x, y }, heap) => (
            <g key={heap} class="count-of">
              <text x={x} y={y}>{sizes[heap]}</text>
              {lastHere(heap) > 0 && <text class="less" x={x + (sizes[heap]! > 9 ? 0.33 : 0.2)} y={y}>−{lastHere(heap)}</text>}
            </g>
          ))}
          spot={(at) => {
            const one = byName.get(at as string)!;
            const { heap } = one;
            const part = pins ? `pin-${1 + ((one.at + heap) % 3)}` : `stone-${STONES[(one.at + heap * 2) % 6]}`;
            const style = { width: `calc(${box.wide} * var(--u))`, height: `calc(${box.high} * var(--u))`, left: `calc(${(wide - box.wide) / 2} * var(--u))`, top: `calc(${up + liftOf(one) + box.foot - box.high} * var(--u))` };
            return {
              size: [wide, high + downOf(one)],
              class: isChosen(one) ? 'chosen' : '',
              label: !there(one) ? 'Fallen pin' : pins ? `Row ${heap + 1}, pin ${one.at + 1}` : `Heap ${heap + 1}, take ${takeOf(one)} of ${sizes[heap]}`,
              // They go to whoever takes them, and come back from there.
              content: there(one) ? (
                <span class="thing" style={style} {...(!pins && { 'data-fly': `${table.round}-${at}`, 'data-gone': `seat-${game.turn}`, 'data-from': `seat-${game.turn}` })}><Part name={part} /></span>
              ) : (
                <span key="fallen" class={`thing fallen${one.x > layout.cols / 2 ? ' left' : ''}`} style={style}><Part name={part} /></span>
              ),
            };
          }}
        />
      </div>
      <div class="take" data-over={over ? '' : undefined}>
        <Button kind="main" data-can={mine ? true : undefined} disabled={!mine} onClick={() => mine && send(mine)}>
          {pins ? 'Knock down' : 'Take'}{mine ? ` ${mine.take}` : ''}{mine?.both ? ' from both' : ''}
        </Button>
        {both && <Button data-can onClick={() => setChosen({ heap: mine.heap, take: mine.take, ...(!mine.both && { both: true }) })}>{mine.both ? 'Only one heap' : 'From both'}</Button>}
      </div>
    </>
  );
}

export default defineView<State, Move>({
  View, hint: true,
  status: ({ yourTurn, seats, game }) => (yourTurn && seats.filter((one) => one.you).length === 1 ? (game.o.from === 'row' ? 'Your turn. Choose a pin' : 'Your turn. Choose how many') : null),
});
