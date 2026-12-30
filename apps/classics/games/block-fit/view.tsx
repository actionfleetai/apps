import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Board, defineView, still, useKit, type PlayProps } from '../../kit/web/index.ts';
import type { PuzzleView } from '../../kit/rules/index.ts';
import type { Action, Cleared, Piece, Tray } from './rules.ts';
import { Block, Blocks, Loose, Outline, Ring, squaresOf } from './draw.tsx';
import { bitsOf, fitsSomewhere, FORMS, fullAreas, lay, TURNS } from './shapes.ts';

type Props = PlayProps<PuzzleView<Tray>, Action>;

/** The rim of the board in its picture, in cells. */
const RIM = 0.35;
/** How far a shape lets itself be drawn into place, in cells. */
const REACH = 0.85;

/** The middle of a shape, from its top left corner. */
const middle = ({ form, turn }: Piece): [number, number] => [TURNS[form]![turn]!.wide / 2, TURNS[form]![turn]!.high / 2];

function View({ game, play, moves, hint, last, table, seat }: Props) {
  const tray = game.board;
  const { size, squares, turning } = tray.o;
  const kit = useKit();
  const root = useRef<HTMLDivElement>(null);
  const float = useRef<HTMLDivElement>(null);
  /** The number of the shape that is picked, how shapes were turned, and where the picked one would land. */
  const [chosen, setChosen] = useState<number | null>(null);
  const [turns, setTurns] = useState<Record<number, number>>({});
  const [aim, setAim] = useState<number | null>(null);
  const [dragged, setDragged] = useState<number | null>(null);
  /** Let go, and on its way to the rules. */
  const [sent, setSent] = useState<{ piece: Piece; at: number } | null>(null);
  /** The hint, kept until this board changes: the page drops it as soon as anyone else moves. */
  const [tip, setTip] = useState<Action | null>(null);
  const press = useRef<{ slot: number; id: number; x: number; y: number; touch: boolean; moved: boolean } | null>(null);
  const skipClick = useRef(false);
  const via = useRef('mouse');
  /** Counts how often a shape was picked by key: the keys go to the board with it. */
  const [asked, toBoard] = useState(0);
  const steering = useRef(false);

  useEffect(() => {
    setChosen(null);
    setTurns({});
    setAim(null);
  }, [table.round]);
  useEffect(() => setTip(null), [tray.placed, table.round]);

  const lying = (piece: Piece): Piece => ({ ...piece, turn: turns[piece.n] ?? piece.turn });
  const has = useMemo(() => new Set((moves ?? []).map(({ slot }) => slot)), [moves]);
  const open = tray.offer.flatMap((piece, slot) => (piece && has.has(slot) ? [slot] : []));
  // The only one that can go anywhere is picked already.
  const slot = open.find((one) => tray.offer[one]!.n === chosen) ?? (open.length === 1 ? open[0]! : null);
  const picked = slot === null ? null : lying(tray.offer[slot]!);
  const places = useMemo(() => (moves ?? []).filter((move) => move.slot === slot && (!turning || move.turn === picked!.turn)).map(({ at }) => at), [moves, slot, picked?.turn]);
  // Not by `moves`: they come anew whenever another player moves.
  useEffect(() => setAim(null), [tray.placed, slot]);
  useEffect(() => {
    if (!hint) return;
    const piece = tray.offer[hint.slot];
    if (!piece) return;
    setTip(hint);
    setChosen(piece.n);
    if (hint.turn !== undefined) setTurns((now) => ({ ...now, [piece.n]: hint.turn! }));
  }, [hint]);

  /** The free place whose shape has its middle nearest to here, in cells. */
  const nearest = (x: number, y: number, reach: number, cell = -1): number | null => {
    if (!picked) return null;
    const [mx, my] = middle(picked);
    let best: number | null = null;
    let near = reach;
    for (const at of places) {
      const px = at % size, py = (at - px) / size;
      // One that covers the square that was tapped comes first.
      const far = Math.hypot(px + mx - x, py + my - y) + (cell >= 0 && !covers(at, cell) ? 1.2 : 0);
      if (far < near) [best, near] = [at, far];
    }
    return best;
  };
  const covers = (at: number, cell: number): boolean => squaresOf(picked!).some(([dx, dy]) => at + dy * size + dx === cell);
  const forCell = (cell: number, reach = 2.4) => nearest((cell % size) + 0.5, (cell - (cell % size)) / size + 0.5, reach, cell);
  const can = useMemo(() => new Set(tray.cells.flatMap((_, cell) => (forCell(cell) === null ? [] : [cell]))), [places]);

  const place = (at: number) => {
    const piece = picked!;
    const action: Action = { slot: slot!, at, ...(turning && { turn: piece.turn }) };
    setSent({ piece, at });
    void play(action).finally(() => setSent(null));
  };
  const turnIt = (piece: Piece) => {
    const now = lying(piece).turn;
    const ways = TURNS[piece.form]!.length;
    if (!turning || ways < 2) return;
    setTurns((all) => ({ ...all, [piece.n]: (now + 1) % ways }));
    setChosen(piece.n);
    setAim(null);
    kit.sound('flip');
  };
  const tapShape = (piece: Piece) => {
    if (skipClick.current) return void (skipClick.current = false);
    if (picked?.n === piece.n && turning) return turnIt(piece);
    kit.sound('tap');
    setChosen(piece.n === chosen ? null : piece.n);
    if (via.current === 'keys') toBoard((n) => n + 1);
  };
  const noRoom = () => {
    if (!moves || sent) return;
    kit.sound('refuse');
    kit.say('No room for it now. A clear can make some');
  };
  const tapCell = (cell: number) => {
    if (sent || !moves) return;
    if (!picked) return kit.say('Pick a shape first');
    if (via.current === 'keys' && aim !== null) return place(aim);
    const at = forCell(cell);
    // A finger cannot point without touching, so its first tap only shows where the shape goes.
    if (via.current !== 'touch' && at !== null) return place(aim ?? at);
    if (aim !== null && covers(aim, cell)) return place(aim);
    kit.sound(at === null ? 'refuse' : 'tap');
    if (at === null) kit.say('It does not fit there');
    setAim(at);
  };

  // ---------- the board as it is on the screen ----------

  const measure = () => {
    const box = root.current!.querySelector('.board')!.getBoundingClientRect();
    const unit = box.width / (size + 2 * RIM);
    return { unit, left: box.left + RIM * unit, top: box.top + RIM * unit };
  };

  // ---------- dragging ----------

  /** Puts what is held by its middle: under a mouse, or clear above a finger. */
  const hold = (x: number, y: number) => {
    const { unit, left, top } = measure();
    const [mx, my] = middle(picked!);
    const cy = press.current!.touch ? y - my * unit - Math.max(46, unit * 0.9) : y;
    const box = root.current!.getBoundingClientRect();
    const el = float.current;
    if (el) {
      el.style.setProperty('--unit', `${unit}px`);
      el.style.translate = `${x - box.left - mx * unit}px ${cy - box.top - my * unit}px`;
      el.style.visibility = 'visible';
    }
    setAim(nearest((x - left) / unit, (cy - top) / unit, REACH));
  };
  const at = useRef<[number, number]>([0, 0]);
  const down = (event: PointerEvent, one: number) => {
    if (event.button > 0 || !moves || sent) return;
    via.current = event.pointerType === 'mouse' ? 'mouse' : 'touch';
    skipClick.current = false;
    press.current = { slot: one, id: event.pointerId, x: event.clientX, y: event.clientY, touch: event.pointerType === 'touch', moved: false };
  };
  const move = (event: PointerEvent) => {
    const held = press.current;
    if (!held || held.id !== event.pointerId) return;
    at.current = [event.clientX, event.clientY];
    if (held.moved) return hold(...at.current);
    if (Math.hypot(event.clientX - held.x, event.clientY - held.y) < 7) return;
    held.moved = true;
    skipClick.current = true;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    const piece = tray.offer[held.slot];
    if (!has.has(held.slot) || !piece) {
      noRoom();
      press.current = null;
      return;
    }
    kit.sound('tap');
    setChosen(piece.n);
    setDragged(piece.n);
  };
  // What is held is drawn first and put in its place then; also after it was turned.
  useEffect(() => {
    if (dragged !== null && press.current?.moved) hold(...at.current);
  }, [dragged, picked?.turn]);
  const up = (event: PointerEvent) => {
    const held = press.current;
    if (!held || held.id !== event.pointerId) return;
    press.current = null;
    if (!held.moved) return;
    if (dragged === null) return;
    if (event.type !== 'pointercancel' && aim !== null) {
      place(aim);
      return setDragged(null);
    }
    const home = root.current!.querySelector(`[data-slot="${held.slot}"] .loose`)?.getBoundingClientRect();
    const el = float.current;
    const back = () => {
      setDragged(null);
      setAim(null);
    };
    if (!el || !home || still()) return back();
    const box = el.getBoundingClientRect();
    el.animate([{ transform: 'none' }, { transform: `translate(${home.left - box.left}px, ${home.top - box.top}px) scale(${home.width / box.width})` }], { duration: 190, easing: 'ease-out', fill: 'forwards' }).finished.then(back, back);
  };
  const hover = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || press.current || !picked || sent) return;
    via.current = 'mouse';
    const { unit, left, top } = measure();
    const x = (event.clientX - left) / unit, y = (event.clientY - top) / unit;
    if (x < -0.5 || y < -0.5 || x > size + 0.5 || y > size + 0.5) return;
    setAim(nearest(x, y, 2.4));
  };

  // ---------- keys ----------

  const key = useRef<(event: KeyboardEvent) => void>(() => {});
  key.current = (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || document.querySelector('.sheet')) return;
    via.current = 'keys';
    const piece = tray.offer[Number(event.key) - 1];
    const way = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[event.key];
    if (/^[1-3]$/.test(event.key) && piece) {
      if (!has.has(Number(event.key) - 1)) return noRoom();
      if (piece.n !== picked?.n) kit.sound('tap');
      setChosen(piece.n);
      toBoard((n) => n + 1);
    } else if (event.key.toLowerCase() === 'r' && picked) turnIt(picked);
    else if (event.key === 'Escape') {
      setChosen(null);
      setAim(null);
    } else if (way && picked && places.length && document.activeElement?.closest('.block-fit')) steer(way[0]!, way[1]!);
    else return;
    event.preventDefault();
    event.stopPropagation();
  };
  useEffect(() => {
    const on = (event: KeyboardEvent) => key.current(event);
    addEventListener('keydown', on, true);
    return () => removeEventListener('keydown', on, true);
  }, []);
  const focused = (cell = Number((document.activeElement as HTMLElement | null)?.dataset.at ?? -1)) => {
    if (via.current === 'keys' && cell >= 0 && picked && !steering.current) setAim(forCell(cell, Infinity));
  };
  /** Shows the shape in a place, and puts the keys there: Enter then puts it down. */
  const point = (to: number | null) => {
    if (to === null) return;
    const [dx, dy] = squaresOf(picked!)[0]!;
    setAim(to);
    steering.current = true;
    root.current!.querySelector<HTMLElement>(`.spot[data-at="${to + dy * size + dx}"]`)?.focus();
    steering.current = false;
  };
  /** To the next free place that way: the shape jumps over what it cannot lie on. */
  const steer = (wx: number, wy: number) => {
    if (aim === null) return point(nearest(size / 2, size / 2, Infinity));
    let best: number | null = null;
    let near = Infinity;
    for (const to of places) {
      const x = (to % size) - (aim % size), y = (to - (to % size) - aim + (aim % size)) / size;
      const on = x * wx + y * wy, off = Math.abs(x * wy) + Math.abs(y * wx);
      if (on > 0 && on + off * 2.5 < near) [best, near] = [to, on + off * 2.5];
    }
    point(best);
  };
  // Another shape, or the same one turned, under keys that stay where they are.
  useEffect(() => focused(), [tray.placed, slot, picked?.turn]);
  useEffect(() => {
    if (asked && picked) point(nearest(size / 2, size / 2, Infinity));
  }, [asked]);

  // ---------- what is seen ----------

  const mine = last !== null && last.seat === seat;
  const told = (kind: string) => (mine ? last.notes.find((note) => note.kind === kind)?.data : undefined);
  const fresh = (told('place') as { n: number } | undefined)?.n;
  // It is seen to its end, also when another player moves meanwhile.
  const effect = useRef<{ n: number; is: Cleared } | null>(null);
  const cleared = told('score') as Cleared | undefined;
  if (cleared && effect.current?.n !== last!.n) effect.current = { n: last!.n, is: cleared };
  if (last && last.seat < 0) effect.current = null;

  const pointed = tip && slot === tip.slot && (!turning || tip.turn === picked?.turn) ? tip.at : null;
  const landing = sent ?? (picked && (aim ?? pointed) !== null ? { piece: picked, at: (aim ?? pointed)! } : null);
  const bits = bitsOf(tray.cells, size);
  const would = landing ? fullAreas(lay(bits, TURNS[landing.piece.form]![landing.piece.turn]!, landing.at), squares) : [];
  const xy = (cell: number) => ({ x: cell % size, y: (cell - (cell % size)) / size });
  const blocks = useMemo(() => <Blocks laid={tray.laid} cells={tray.cells} size={size} fresh={fresh} />, [tray, kit.skin.id]);

  const well = (piece: Piece | null, one: number) => {
    const free = has.has(one);
    const shown = piece && lying(piece);
    const shut = piece !== null && !(turning ? TURNS[piece.form]! : [TURNS[piece.form]![piece.turn]!]).some((shape) => fitsSomewhere(bits, shape));
    const away = piece && (dragged === piece.n || sent?.piece.n === piece.n);
    return (
      <div key={one} class="well" data-slot={one} data-picked={(shown && picked?.n === shown.n) || undefined} data-shut={shut || undefined}>
        {shown && (
          <button
            type="button" class="offered" data-can={free || undefined} aria-pressed={picked?.n === shown.n} aria-disabled={!free}
            aria-label={`${one + 1}: ${FORMS[shown.form]!.name}${shut ? ', no room now' : ''}`}
            onPointerDown={(event) => down(event, one)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
            onClick={() => (free ? tapShape(shown) : skipClick.current ? (skipClick.current = false) : noRoom())}
          >
            <span key={shown.n} class={`arrive${away ? ' away' : ''}`} style={{ '--late': one, '--unit': `calc(var(--well) / ${Math.max(turning ? 5.4 : 4.7, shown.form === 'bar5' ? 5.5 : 0)})` }}><Loose key={shown.turn} piece={shown} class={turns[shown.n] === undefined ? '' : 'spun'} /></span>
            {shut && <Shut />}
          </button>
        )}
        {shown && turning && free && TURNS[shown.form]!.length > 1 && (
          <button type="button" class="turn" data-can aria-label={`Turn the ${FORMS[shown.form]!.name.toLowerCase()}`} onClick={() => turnIt(shown)}>
            <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12a7 7 0 11-2.500-5.400M17 2.500v4.500h-4.500" /></svg>
          </button>
        )}
      </div>
    );
  };

  return (
    <div
      class="block-fit" ref={root} data-one={tray.o.offer === 1 || undefined} data-held={dragged !== null || undefined}
      onContextMenu={(event) => {
        event.preventDefault();
        if (picked) turnIt(picked);
      }}
    >
      <div class="ground" data-aimed={aim !== null || undefined} onPointerMove={hover} onPointerLeave={() => dragged === null && via.current === 'mouse' && setAim(null)} onPointerDownCapture={(event) => (via.current = event.pointerType === 'mouse' ? 'mouse' : 'touch')} onFocusIn={(event) => focused(Number((event.target as HTMLElement).dataset.at ?? -1))}>
        <Board
          label={`Board, ${size} by ${size}`} cols={size} rows={size} art={squares ? 'board-squares' : `board-${size}`} frame={RIM}
          onTap={(cell) => tapCell(cell as number)} can={(cell) => can.has(cell as number) && !sent}
          under={blocks}
          over={
            <>
              {landing && (
                <g class={sent ? '' : aim === null ? 'landing hinted' : 'landing'}>
                  <Block piece={landing.piece} {...xy(landing.at)} />
                  {!sent && <Outline piece={landing.piece} {...xy(landing.at)} />}
                </g>
              )}
              {would.map((area, n) => <Ring key={`w${n}`} squares={area.map((cell) => [xy(cell).x, xy(cell).y] as const)} />)}
              {effect.current && <Gone key={effect.current.n} {...effect.current.is} size={size} />}
            </>
          }
          spot={(cell) => {
            const { x, y } = xy(cell as number);
            const goes = picked && can.has(cell as number);
            return { label: [`row ${y + 1}, column ${x + 1}`, tray.cells[cell as number] ? 'taken' : 'free', goes ? `the ${FORMS[picked.form]!.name.toLowerCase()} goes here` : ''].filter(Boolean).join(', ') };
          }}
        />
      </div>
      <div class="shelf" role="group" aria-label="Shapes on offer">
        {tray.offer.map(well)}
        {tray.o.offer === 1 && (
          <div class="well after" role="img" aria-label={tray.next ? `Next: ${FORMS[tray.next.form]!.name}` : 'No more shapes'}>
            {tray.next && <span key={tray.next.n} class="arrive"><Loose piece={tray.next} /></span>}
            <small aria-hidden="true">{tray.next ? 'Next' : 'Last one'}</small>
          </div>
        )}
      </div>
      {dragged !== null && picked && <div class="float" ref={float}><Loose piece={picked} /></div>}
    </div>
  );
}

const Shut = () => <svg class="shut" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M5.800 18.200L18.200 5.800" /></svg>;

/** What has just cleared goes, from the line's one end to the other, and says what it was worth. */
function Gone({ areas, cells, laid, points, run, bare, size }: Cleared & { size: number }) {
  const all = [...new Set(areas.flat())];
  // By the clock too: without motion there is no animation to end it.
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSeen(true), 1500);
    return () => clearTimeout(timer);
  }, []);
  if (seen) return null;
  const [x, y] = [0, 1].map((k) => all.reduce((sum, cell) => sum + (k ? (cell - (cell % size)) / size : cell % size) + 0.5, 0) / all.length);
  const words = [areas.length > 1 ? `${areas.length} at once` : '', run > 1 ? `Run of ${run}` : '', bare ? 'Bare board' : ''].filter(Boolean);
  // Clear of the edge, whatever the words.
  const side = Math.max(2.4, Math.min(size - 2.4, x!));
  const height = Math.max(1.1, Math.min(size - 0.8 - words.length * 0.6, y!));
  return (
    <g class="gone" aria-hidden="true">
      {all.map((cell) => {
        const cx = cell % size, cy = (cell - cx) / size;
        return <g key={cell} class="chip" style={{ '--late': cx + cy }}><Blocks laid={laid} cells={cells} size={size} only={new Set([cell])} /></g>;
      })}
      {areas.map((area, n) => <g key={n} class="flash">{area.map((cell) => <rect key={cell} x={cell % size} y={(cell - (cell % size)) / size} width="1" height="1" />)}</g>)}
      <g class="points">
        <text x={side} y={height} class="sum">+{points}</text>
        {words.map((word, n) => <text key={word} x={side} y={height + 0.62 * (n + 1)} class="why">{word}</text>)}
      </g>
    </g>
  );
}

function status({ game, seat, over, moves, hint, last }: Props): string | null {
  if (over) return null;
  const { board, out, done, shared } = game;
  if (seat !== null && !shared && out.includes(seat)) return 'No room left. The others play on';
  if (seat !== null && !shared && done.includes(seat)) return 'Every shape is placed. The others play on';
  if (!moves) return null;
  if (hint) return 'It would go well here';
  if (board.placed === 0) return board.o.turning ? 'Drag a shape onto the board, or turn it first' : 'Drag a shape onto the board';
  const cleared = last?.seat === seat ? (last.notes.find((note) => note.kind === 'score')?.data as Cleared | undefined) : undefined;
  if (cleared) return `${cleared.areas.length === 1 ? 'One clear' : `${cleared.areas.length} at once`}${cleared.run > 1 ? `, a run of ${cleared.run}` : ''}: ${cleared.points} points`;
  return '';
}

/** Points; alone, also how many shapes are still in the box. */
function Extra({ game, of, seats }: Props & { of: number }) {
  const { score, done } = game.progress[of]!;
  const { box, run } = game.board.o ? { ...game.board.o, run: game.board.run } : { box: 0, run: 0 };
  const alone = game.progress.length === 1;
  // Three names beside each other on a phone have room for the points and little else.
  const many = game.progress.length > 2 && !seats[of]!.you;
  return (
    <>
      <span class="points-now"><b>{score}</b>{alone && ' points'}</span>
      {alone && box < 1000 && <span class="faded">{done} of {box} placed</span>}
      {alone && run > 1 && <span class="run">Run of {run}</span>}
      {!alone && <span class="faded">{game.out.includes(of) ? (many ? 'out' : 'no room left') : game.done.includes(of) ? (many ? 'done' : 'all placed') : many ? '' : `${done} placed`}</span>}
    </>
  );
}

export default defineView<PuzzleView<Tray>, Action>({ View, Extra, status, hint: true, ends: 1500 });
