import { useEffect, useRef, useState } from 'preact/hooks';
import { Board, defineView, useKit, type At, type Piece, type PlayProps } from '../../kit/web/index.ts';
import { Progress, Tool, useKeys } from '../../kit/engines/grids/view.tsx';
import type { PuzzleView } from '../../kit/rules/index.ts';
import type { Action, Chart, Why } from './rules.ts';

type Props = PlayProps<PuzzleView<Chart>, Action>;

/** In cells: the picture of the ground, that of the plate, and what may be tapped. Islands never touch, so all may be large. */
const GROUND = 1.4;
const PLATE = 0.8;
const TAP = 1.3;
/** Room for the ground of the outer islands. */
const EDGE = 0.2;
/** A bridge's picture, and how far each of two lies from the middle. */
const WIDE = 0.4;
const APART = 0.17;
/** A finger that went this far from where it came down draws, and does not tap. */
const DRAWS = 0.42;
const SIGN = { clear: 'M20 12a8 8 0 11-2.500-5.800M20 4v4.500h-4.500' };

const xy = ({ cols }: Chart, cell: number): [number, number] => [(cell % cols) + 0.5, Math.floor(cell / cols) + 0.5];

function View({ game, play, yourTurn, over, hint, last, seat, table }: Props) {
  const { board, shared } = game;
  const { cols, rows, cells, needs, links, counts, crossed, has, wrong, answer } = board;
  const kit = useKit();
  const root = useRef<HTMLDivElement>(null);
  /** The island tapped first. */
  const [tapped, setChosen] = useState<number | null>(null);
  const chosen = yourTurn ? tapped : null;
  /** The link that a finger is drawing. */
  const [aim, setAim] = useState<number | null>(null);
  /** Where a finger came down: on or near which island, or null for open water. */
  const press = useRef<{ id: number; x: number; y: number; island: number | null; aim: number | null } | null>(null);
  /** It has drawn, or tapped already: the click that may follow says nothing new. */
  const spent = useRef(false);
  useEffect(() => {
    setChosen(null);
    setAim(null);
  }, [table.round]);
  useEffect(() => {
    if (hint) setChosen(null);
  }, [hint]);

  const middle = (island: number) => xy(board, cells[island]!);
  const linkOf = (one: number, other: number) => links.findIndex(({ a, b }) => (a === one && b === other) || (a === other && b === one));
  /** None, one, two, none. */
  const build = (link: number) => {
    setChosen(null);
    void play({ do: 'bridge', link, count: (counts[link]! + 1) % 3 });
  };
  const tapIsland = (island: number) => {
    const link = chosen === null ? -1 : linkOf(chosen, island);
    if (link >= 0) return build(link);
    kit.sound('tap');
    setChosen(chosen === island ? null : island);
  };
  /** Where on the sea, in cells. */
  const place = (event: MouseEvent): [number, number] => {
    const box = root.current!.querySelector('.board')!.getBoundingClientRect();
    const unit = box.width / (cols + 2 * EDGE);
    return [(event.clientX - box.left) / unit - EDGE, (event.clientY - box.top) / unit - EDGE];
  };
  /** Which way a link of this island goes from it: right, down, left or up. */
  const towards = (island: number, dx: number, dy: number): number | null => {
    const down = Math.abs(dy) > Math.abs(dx);
    const link = links.findIndex((one) => one.down === down && ((down ? dy : dx) > 0 ? one.a : one.b) === island);
    return link < 0 ? null : link;
  };
  /** A bridge that lies there comes first, and a way that is barred last. */
  const tapWater = (event: MouseEvent) => {
    const [x, y] = place(event);
    const near = links.flatMap(({ a, b, down }, link) => {
      const [[ax, ay], [bx, by]] = [middle(a), middle(b)];
      const off = down ? Math.abs(x - ax) : Math.abs(y - ay);
      return off < 0.5 && (down ? y > ay && y < by : x > ax && x < bx) ? [{ link, off: counts[link] ? off - 1 : crossed.includes(link) ? off + 1 : off }] : [];
    }).sort((one, other) => one.off - other.off);
    if (!near.length) return setChosen(null);
    if (near[1] && near[1].off - near[0]!.off < 0.1) return kit.say('Two ways cross here. Drag from an island');
    build(near[0]!.link);
  };
  const islandOf = (event: Event) => (event.target as HTMLElement).closest<HTMLElement>('[data-at]')?.dataset.at;

  const onDown = (event: PointerEvent) => {
    spent.current = false;
    if (event.button > 0 || !yourTurn) return;
    const [x, y] = place(event);
    const far = cells.map((_, island) => Math.hypot(middle(island)[0] - x, middle(island)[1] - y));
    const island = far.indexOf(Math.min(...far));
    press.current = { id: event.pointerId, x, y, island: far[island]! < 0.75 ? island : null, aim: null };
  };
  const onMove = (event: PointerEvent) => {
    const from = press.current;
    if (!from || from.id !== event.pointerId) return;
    const [x, y] = place(event);
    const [dx, dy] = [x - from.x, y - from.y];
    const far = Math.max(Math.abs(dx), Math.abs(dy)) > DRAWS;
    if (far && !spent.current) {
      spent.current = true;
      setChosen(null);
      root.current!.setPointerCapture(event.pointerId);
    }
    if (!spent.current) return;
    from.aim = far && from.island !== null ? towards(from.island, dx, dy) : null;
    setAim(from.aim);
  };
  const onUp = (event: PointerEvent) => {
    const from = press.current;
    if (!from || from.id !== event.pointerId) return;
    press.current = null;
    setAim(null);
    if (event.type !== 'pointerup') return;
    if (from.aim !== null) return build(from.aim);
    // A browser gives no click for a tap that comes soon after a drag, so a finger's tap counts here.
    if (spent.current || event.pointerType === 'mouse') return;
    spent.current = true;
    const at = islandOf(event);
    if (at === undefined) tapWater(event);
    else tapIsland(Number(at));
  };

  const mayBack = yourTurn && seat !== null && board.back.includes(seat);
  useKeys((event, command) => {
    const key = event.key.toLowerCase();
    if (key.startsWith('arrow') && !command) root.current?.querySelector<HTMLElement>('.spot[tabindex="0"]')?.focus();
    else if (key === 'escape') setChosen(null);
    else if (key === 'z' && mayBack) void play({ do: 'back' });
    else return false;
    return true;
  });
  /** Shift and an arrow build at once, from the island in focus. */
  const onKey = (event: KeyboardEvent) => {
    // Enter on an island is a click too, and one to listen to.
    spent.current = false;
    const way = { ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowUp: [0, -1] }[event.key];
    const at = (event.target as HTMLElement).dataset.at;
    if (!way || !event.shiftKey || at === undefined || !yourTurn) return;
    event.preventDefault();
    event.stopPropagation();
    const link = towards(Number(at), way[0]!, way[1]!);
    if (link !== null) build(link);
  };

  // ---------- what is drawn ----------

  const state = (island: number) => (has[island]! > needs[island]! ? 'over' : has[island] === needs[island] ? 'full' : 'short');
  /** Pieces are named by what they are: `g3` the ground of island 3, `p3` its plate, `b7-1` the second bridge on link 7. */
  const where = (at: At): readonly [number, number] => {
    const name = String(at);
    if (typeof at === 'number' || name[0] !== 'b') {
      const [x, y] = middle(typeof at === 'number' ? at : Number(name.slice(1)));
      const half = (typeof at === 'number' ? TAP : name[0] === 'g' ? GROUND : PLATE) / 2;
      return [x - half, y - half];
    }
    const [link, n] = name.slice(1).split('-').map(Number) as [number, number];
    const { a, down } = links[link]!;
    const [x, y] = middle(a);
    const aside = lies(link) === 2 ? (n ? APART : -APART) : 0;
    return down ? [x + aside - WIDE / 2, y] : [x, y + aside - WIDE / 2];
  };
  /** Bridges to draw on a link. Once it is over, those that were missing, too. */
  const lies = (link: number) => Math.max(counts[link]!, answer?.[link] ?? 0);
  const long = (link: number) => {
    const [[ax, ay], [bx, by]] = [middle(links[link]!.a), middle(links[link]!.b)];
    return bx - ax + by - ay;
  };
  const pieces: Piece[] = [
    ...links.flatMap(({ down }, link) =>
      Array.from({ length: lies(link) }, (_, n): Piece => ({
        at: `b${link}-${n}`, id: `b${link}-${n}`, size: down ? [WIDE, long(link)] : [long(link), WIDE],
        class: `bridge${n >= counts[link]! ? ' missed' : ''}`,
        text: <i class={down ? 'down' : 'across'} style={{ backgroundImage: `url("${kit.skin.parts[down ? 'bridge-down' : 'bridge-across']?.url}")` }} />,
      })),
    ),
    ...cells.map((cell, island): Piece => ({ at: `g${island}`, id: `g${island}`, part: `${state(island) === 'full' ? 'full' : 'island'}-${1 + ((cell * 7 + Math.floor(cell / cols)) % 3)}`, size: GROUND, class: 'ground' })),
    ...cells.map((_, island): Piece => ({ at: `p${island}`, id: `p${island}`, part: { short: 'plate', full: 'plate-full', over: 'plate-over' }[state(island)], size: PLATE, class: `plate ${state(island)}`, text: needs[island] })),
  ];

  const line = (link: number, kind: string, aside = 0) => {
    const { a, b, down } = links[link]!;
    const [[ax, ay], [bx, by]] = [middle(a), middle(b)];
    return <line key={`${kind}${link}${aside}`} class={kind} x1={ax + (down ? aside : 0.52)} y1={ay + (down ? 0.52 : aside)} x2={bx + (down ? aside : -0.52)} y2={by + (down ? -0.52 : aside)} />;
  };
  const ring = (island: number, kind: string, r = 0.6) => <circle key={`${kind}${island}`} class={kind} cx={middle(island)[0]} cy={middle(island)[1]} r={r} />;
  const cross = (link: number, kind: string) => {
    const [[ax, ay], [bx, by]] = [middle(links[link]!.a), middle(links[link]!.b)];
    const [x, y] = [(ax + bx) / 2, (ay + by) / 2];
    return <path key={`${kind}${link}`} class={kind} d={`M${x - 0.2} ${y - 0.2}l0.4 0.4M${x + 0.2} ${y - 0.2}l-0.4 0.4`} />;
  };
  const ways = chosen === null ? [] : links.flatMap(({ a, b }, link) => ((a === chosen || b === chosen) && !crossed.includes(link) ? [link] : []));
  const other = (link: number) => (links[link]!.a === chosen ? links[link]!.b : links[link]!.a);
  const told: Action | null = hint;
  const point = told?.do === 'bridge' ? told : null;
  const why: Why | undefined = point?.why;
  const theirs = shared && last && last.seat !== seat && last.seat >= 0 ? last.notes.flatMap(({ kind, data }) => (kind === 'place' ? [(data as { link: number }).link] : [])) : [];
  const dots = Array.from({ length: cols * rows }, (_, cell) => cell).filter((cell) => !cells.includes(cell));

  return (
    <div class={`bridges${rows > cols ? ' tall' : ''}`}>
      <div
        class="sea" ref={root} style={{ '--long': cols > 9 ? 1.25 : 1 }}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        onClick={(event) => !spent.current && yourTurn && islandOf(event) === undefined && tapWater(event)} onKeyDownCapture={onKey}
      >
        <Board
          label="Sea with islands" cols={cols} rows={rows} frame={EDGE} cells={cells.map((_, island) => island)} where={where} pieces={pieces}
          onTap={(island) => !spent.current && tapIsland(island as number)} can={() => yourTurn}
          under={
            <>
              <g class="dots">{dots.map((cell) => <circle key={cell} cx={xy(board, cell)[0]} cy={xy(board, cell)[1]} r={0.045} />)}</g>
              {ways.map((link) => !counts[link] && line(link, 'way'))}
            </>
          }
          over={
            <g class="signs">
              {board.apart.flat().map((island) => ring(island, 'apart', 0.62))}
              {ways.map((link) => ring(other(link), 'next', 0.6))}
              {chosen !== null && ring(chosen, 'chosen', 0.6)}
              {aim !== null && line(aim, crossed.includes(aim) ? 'aim barred' : 'aim')}
              {theirs.map((link) => line(link, 'theirs'))}
              {wrong.map((link) => cross(link, 'strike'))}
              {why?.no.map((link) => cross(link, 'no'))}
              {why?.islands.map((island) => ring(island, 'by', 0.62))}
              {point && (why?.rule === 'wrong' ? cross(point.link, 'strike') : point.count === 2 ? [line(point.link, 'hinted', -APART), line(point.link, 'hinted', APART)] : line(point.link, 'hinted'))}
              {over?.reason === 'Solved' && !answer?.some((count, link) => count > counts[link]!) && cells.map((cell, island) => <g key={`f${island}`} style={{ '--late': (cell % cols) + Math.floor(cell / cols) }}>{ring(island, 'finished', 0.5)}</g>)}
            </g>
          }
          spot={(at) => {
            const island = at as number;
            const cell = cells[island]!;
            const joined = links.flatMap(({ a, b }, link) => (counts[link] && (a === island || b === island) ? [`${counts[link]} to the ${needs[a === island ? b : a]} ${links[link]!.down ? (a === island ? 'below' : 'above') : a === island ? 'on the right' : 'on the left'}`] : []));
            return {
              size: TAP,
              label: [`${needs[island]}, row ${Math.floor(cell / cols) + 1}, column ${(cell % cols) + 1}`, joined.length ? `bridges: ${joined.join(', ')}` : 'no bridge', { over: 'too many', full: 'done', short: '' }[state(island)], chosen === island ? 'chosen' : ''].filter(Boolean).join(', '),
            };
          }}
        />
      </div>
      <div class="pad">
        <Tool sign="back" text="Undo" can={mayBack} onTap={() => void play({ do: 'back' })} />
        <Tool sign={SIGN.clear} text="Start over" can={yourTurn && counts.some(Boolean)} onTap={() => void play({ do: 'clear' })} />
        {board.check && <Tool sign="check" text="Check" can={yourTurn && counts.some(Boolean)} onTap={() => void play({ do: 'check' })} />}
      </div>
    </div>
  );
}

// ---------- words ----------

/** One line on a phone: the sea must not move when a hint comes. */
function reason({ rule, islands, no, hard, kind }: Why, count: number, { needs, counts }: Chart, link: number): string {
  const number = needs[islands[0]!];
  if (rule === 'wrong') return count ? 'One bridge is enough here' : 'No bridge belongs here';
  if (rule === 'exit') return 'The only way to the marked islands';
  const it = counts[link] ? 'a second here' : count === 2 ? 'both here' : 'one here';
  if (rule === 'count') return `${no.length ? 'The crosses are out:' : hard > 1 ? 'Think ahead:' : 'Count the ways:'} this ${number} needs ${it}`;
  return `Without ${count === 2 ? it.replace(' here', '') : it}, the marked ${kind === 'fill' ? `${number} falls short` : 'ones are cut off'}`;
}

function status({ game, hint, last, over, yourTurn }: Props): string | null {
  const { board } = game;
  const { has, needs, counts } = board;
  if (over || !yourTurn) return null;
  if (hint?.do === 'bridge' && hint.why) return reason(hint.why, hint.count, board, hint.link);
  if (last?.notes.some((note) => note.kind === 'right')) return 'All right so far';
  if (board.wrong.length) return `Too many bridges at the cross${board.wrong.length === 1 ? '' : 'es'}`;
  const over_ = has.filter((one, island) => one > needs[island]!).length;
  if (over_) return over_ === 1 ? 'One island has too many bridges' : `${over_} islands have too many bridges`;
  if (board.apart.length) return 'The dashed islands are cut off from the rest';
  return counts.some(Boolean) ? '' : 'Drag from one island to the next';
}

function Extra(props: Props & { of: number }) {
  const { progress } = props.game;
  if (progress.length > 1) return <Progress {...props} />;
  return <span>{progress[0]!.done} of {progress[0]!.of} islands</span>;
}

export default defineView<PuzzleView<Chart>, Action>({ View, Extra, status, hint: true, timed: true, ends: 1900 });
