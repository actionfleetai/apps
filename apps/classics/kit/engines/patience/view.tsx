// What a player sees of a patience: the table filled as well as it can be,
// cards to drag and to tap, cards that turn over and go home one by one, and
// the button to give up. A game's whole view is `patienceView(Columns)`, or
// `patienceView(Layout)` for those that clear one.
import type { ComponentChildren, ComponentType } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { cardPart, cardWords, SUITS, type Card } from '../../rules/index.ts';
import { Board as Table, Button, Part, still, useKit, usePick, type At, type GameView, type Pick, type Piece, type PlayProps, type SpotLook } from '../../web/index.ts';
import type { Board as Building } from './building.ts';
import { free, type Board as Clearing } from './clearing.ts';
import { CELL, draws, DRAWN, HOME, isHome, STOCK, WASTE, type Ground, type Step } from './kind.ts';
import { planColumns, planPlaces, TALL, type Plan } from './layout.ts';
import type { Move, Seen } from './patience.ts';

const SIZE = [1, TALL] as const;
const isStep = (move: Move): move is Step => !('give' in move);
const canGive = (moves: Move[] | null): boolean => !!moves?.some((move) => !isStep(move));
/** Each card's own number, whether it lies face down or not. */
const idOf = (board: Ground, card: Card): number => (card < 0 ? ~card : board.pack.indexOf(card));

/** A card where the table is drawn. All pieces are placed from its corner, so that one can stay where it was while the rest moves on. */
function piece(board: Ground, card: Card, [x, y]: readonly [number, number], more: Partial<Piece> = {}): Piece {
  return { at: 'table', id: idOf(board, card), part: card < 0 ? 'back' : cardPart(card), size: SIZE, dx: x, dy: y, class: 'lies', ...more };
}
/** Cards on top of one another. Only the last has a shadow, and a thick pile is a little higher. */
const pile = (board: Ground, cards: readonly Card[], [x, y]: readonly [number, number], more: Partial<Piece> = {}): Piece[] =>
  cards.map((card, k) => piece(board, card, [x, y - (k >> 3) * 0.018], { class: k === cards.length - 1 ? 'lies' : '', ...more }));

/** Cards that go home by themselves leave one after another; until then each stays where it was. */
function useOneByOne(pieces: Piece[], last: PlayProps['last']): Piece[] {
  const [, again] = useState(0);
  const drawn = useRef<Piece[]>([]);
  const wait = useRef({ n: last?.n ?? 0, ids: [] as number[], was: [] as Piece[] });
  if (last && last.n !== wait.current.n) {
    const ids = still() || !drawn.current.length ? [] : last.notes.flatMap(({ data }) => ((data as { id?: number } | null)?.id !== undefined ? [(data as { id: number }).id] : []));
    wait.current = { n: last.n, ids, was: drawn.current };
  }
  const { ids, was } = wait.current;
  const waits = new Set<unknown>(ids);
  // They lie on what is under them, as they did.
  const shown = ids.length ? [...pieces.filter((one) => !waits.has(one.id)), ...was.filter((one) => waits.has(one.id))] : pieces;
  useEffect(() => {
    if (!wait.current.ids.length) return;
    const some = Math.ceil(wait.current.ids.length / 18);
    const timer = setInterval(() => {
      wait.current.ids = wait.current.ids.slice(some);
      if (!wait.current.ids.length) clearInterval(timer);
      again((n) => n + 1);
    }, 70);
    return () => clearInterval(timer);
  }, [wait.current.n]);
  useEffect(() => void (drawn.current = shown));
  return shown;
}

/**
 * After a slide the kit's Board puts a piece back to the height it had as the
 * slide began, though the order may have changed since, and a card ends up under
 * one that it lies on. One piece more under all the others, or one less, and the
 * Board sets every height again. Not needed once `slide.finished` in
 * kit/web/board.tsx asks for the height of that moment.
 */
function useHeights(pieces: Piece[], n: number): Piece[] {
  const [more, setMore] = useState(false);
  useEffect(() => {
    // Twice: on a slow device a slide may still be ending the first time.
    const timers = [460, 900].map((ms) => setTimeout(() => setMore((now) => !now), ms + Math.max(0, ...pieces.map((one) => one.delay ?? 0))));
    return () => timers.forEach(clearTimeout);
  }, [n, pieces.map((one) => one.id).join()]);
  return more ? [{ at: 'table', id: 'under', size: 0 }, ...pieces] : pieces;
}

/**
 * The kit's Board lifts the cards that are held in the order they first came to the
 * table, not as they lie, and a king could cover the queen on it. Not needed once
 * `down_` in kit/web/board.tsx sorts what it takes up by height.
 */
function inOrder(room: HTMLElement): void {
  const held = [...room.querySelectorAll<HTMLElement>('[data-held]')];
  held.sort((a, b) => a.offsetTop - b.offsetTop).forEach((el, n) => (el.style.zIndex = String(800 + n)));
}

interface OnTable {
  game: PlayProps<Seen<Ground>, Move>;
  label: string;
  plan(width: number, height: number): Plan;
  cells: At[];
  where(at: At, plan: Plan): readonly [number, number];
  pieces(plan: Plan): Piece[];
  spot(at: At): SpotLook;
  pick: Pick;
  onTap?(at: At): void;
  carry?(at: At): number[];
  /** The finger was lifted. What was dropped or tapped is on its way by then. */
  onLift?(): void;
  /** What is marked: where a card may go, and what a hint points at. */
  goes: At[];
  hints: At[];
  /** What the button to give up says, and the place whose card it lies on, to the left. Else it is below the table. */
  give?: string;
  giveAt?: At;
  /** The game's own, over the table: `plan` says where things lie, in cards. */
  around?(plan: Plan): ComponentChildren;
}
/** The table, once it is known how much room there is. */
function Room({ game, label, plan: planned, cells, where, pieces, spot, pick, onTap, carry, onLift, goes, hints, give = 'Give up', giveAt, around }: OnTable) {
  const box = useRef<HTMLDivElement>(null);
  const [[width, height], setRoom] = useState([0, 0]);
  useLayoutEffect(() => {
    const measure = () => setRoom((now) => (now[0] === box.current!.clientWidth && now[1] === box.current!.clientHeight ? now : [box.current!.clientWidth, box.current!.clientHeight]));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  const plan = width && height ? planned(width, height) : null;
  const shown = useHeights(useOneByOne(plan ? pieces(plan) : [], game.last), game.last?.n ?? 0);
  const lies = plan && giveAt !== undefined ? where(giveAt, plan) : null;
  const frame = (kind: string) => (at: At) => {
    const [x, y] = where(at, plan!);
    return <rect key={`${kind}${at}`} class={kind} x={x} y={y} width={1} height={TALL} rx={0.07} />;
  };
  return (
    <div class="patience" ref={box} onPointerMove={() => inOrder(box.current!)} onPointerUp={onLift} onPointerCancel={onLift}>
      {plan && (
        <Table
          label={label} cols={plan.cols} rows={plan.rows} cells={cells} where={(at) => (at === 'table' ? [0, 0] : where(at, plan))} pieces={shown}
          spot={(at) => ({ size: SIZE, ...spot(at) })} pick={pick} sure={false} {...(onTap && { onTap })} {...(carry && { carry })}
          over={<>{goes.map(frame('goes'))}{hints.map(frame('hint'))}</>}
        />
      )}
      {plan && around?.(plan)}
      {canGive(game.moves) && (
        <Button
          class="give-up" kind="main" data-can {...(lies && { style: { left: 'auto', right: `${100 - (100 * (lies[0] + 1)) / plan!.cols}%`, bottom: 'auto', top: `${(100 * (lies[1] + TALL / 2)) / plan!.rows}%`, translate: '0 -50%' } })}
          onClick={() => void game.play({ give: true })}>
          {give}
        </Button>
      )}
    </div>
  );
}

/** An empty place: the skin's `slot`, and a picture or a sign on it. */
function Slot({ part, sign }: { part?: string; sign?: ComponentChildren }) {
  const { parts } = useKit().skin;
  return (
    <span class="slot">
      <Part name="slot" />
      {part && parts[part] ? <Part name={part} class="slot-mark" /> : sign !== undefined && <i>{sign}</i>}
    </span>
  );
}

// ---------- columns ----------

/** For kit/engines/patience/building.ts: columns that build, the stock, the cells, the foundations. `beside` puts all but the columns at their sides where the screen is wide: for long columns. `laid` lays the waste out in a row, so that more than its last card can be read. `roomy` shows more of the cards in a column where the screen is high. */
export function Columns(props: PlayProps<Seen<Building>, Move> & { beside?: boolean; laid?: boolean; roomy?: boolean }) {
  const { board } = props.game;
  const { how, columns, closed, home, stock, waste } = board;
  const steps = (props.moves ?? []).filter(isStep);
  const [picked, setPicked] = useState<At | null>(null);

  /** The last card of a column has the column's number, those under it "column.card". */
  const placeOf = (from: number, n: number): At => (from < CELL && n > 1 ? `${from}.${columns[from]!.length - n}` : from);
  const read = (at: At): { from: number; n: number } => {
    if (typeof at === 'number') return { from: at, n: 1 };
    const [from, k] = at.split('.').map(Number) as [number, number];
    return { from, n: columns[from]!.length - k };
  };
  const drawing = steps.find(draws);
  const from = (at: At) => {
    const one = read(at);
    return steps.filter((step) => step.from === one.from && step.n === one.n && !draws(step));
  };
  const send = (step: Step | undefined): boolean => {
    setPicked(null);
    if (step) void props.play(step);
    return !!step;
  };
  const targets = new Set<At>(picked === null ? [] : from(picked).flatMap(({ to }) => (isHome(to) ? home.map((_, n) => HOME + n) : [to])));
  const pick: Pick = {
    picked, targets, sources: new Set(steps.filter((step) => !draws(step)).map((step) => placeOf(step.from, step.n))),
    can: (at) => (at === STOCK ? !!drawing : from(at).length > 0),
    // Taken up, as a drag begins. A tap goes on to `onTap`.
    tap: (at) => (setPicked(at), false),
    drop: (at, to) => send(from(at).find((step) => step.to === to || (isHome(step.to) && isHome(to as number)))),
    clear: () => setPicked(null),
    asking: null, answer: () => {}, face: () => ({ label: '' }), hint: null, hinted: new Set(),
  };
  const hint = props.hint && isStep(props.hint) ? props.hint : null;

  const wasteAt = (plan: Plan, k: number) => {
    const [x, y] = plan.at.get(WASTE)!;
    return [x + Math.max(0, k - Math.max(0, waste.length - plan.waste.shown)) * plan.waste.step, y] as const;
  };
  /** Where a row of the stock lies, if it is dealt by the row: the next one on top. */
  const rowAt = (plan: Plan, row: number) => {
    const [x, y] = plan.at.get(STOCK)!;
    return [x + row * plan.row![0], y + row * plan.row![1]] as const;
  };
  const rows = how.draw === 'row' ? Math.ceil(stock.length / columns.length) : 0;
  const deals = props.last?.notes.some((note) => note.kind === 'deal');
  return (
    <Room
      game={props} label="Cards on the table" pick={pick}
      plan={(width, height) => planColumns(board, width, height, props.beside, props.laid, props.roomy)}
      cells={[
        ...(how.draw ? [STOCK] : []), ...(how.draw && how.draw !== 'row' ? [WASTE] : []), ...board.cells.map((_, n) => CELL + n), ...home.map((_, n) => HOME + n),
        ...columns.flatMap((column, c) => [...column.slice(closed[c]!, -1).map((_, k): At => `${c}.${closed[c]! + k}`), c]),
      ]}
      where={(at, plan) => {
        if (at === WASTE) return wasteAt(plan, waste.length - 1);
        if (at === STOCK && rows) return rowAt(plan, rows - 1);
        if (typeof at === 'number' && at >= CELL) return plan.at.get(at)!;
        const one = read(at);
        return plan.columns[one.from]!.at(-one.n)!;
      }}
      pieces={(plan) => [
        ...home.flatMap((cards, n) => pile(board, cards, plan.at.get(HOME + n)!)),
        ...board.cells.flatMap((card, n) => (card === null ? [] : [piece(board, card, plan.at.get(CELL + n)!)])),
        // Those in the stock are face down, even when everyone has seen them.
        ...(rows ? Array.from({ length: rows }, (_, row) => pile(board, stock.slice(Math.max(0, stock.length - (rows - row) * columns.length), stock.length - (rows - row - 1) * columns.length), rowAt(plan, row), { part: 'back' })).flat() : pile(board, stock, plan.at.get(STOCK) ?? [0, 0], { part: 'back' })),
        ...waste.map((card, k) => piece(board, card, wasteAt(plan, k), { class: k >= waste.length - plan.waste.shown ? 'lies' : '' })),
        ...columns.flatMap((column, c) => column.map((card, k) => piece(board, card, plan.columns[c]![k]!, deals && k === column.length - 1 ? { delay: c * 40 } : {}))),
      ]}
      spot={(at) => {
        if (at === STOCK) return { label: rows ? `Stock, ${rows} ${rows > 1 ? 'rows' : 'row'} to deal` : `Stock, ${stock.length} cards`, content: <Slot sign={drawing ? '↻' : '×'} /> };
        if (at === WASTE) return { label: waste.length ? `${cardWords(waste.at(-1)!)}, waste` : 'Waste', content: <Slot /> };
        if (typeof at === 'number' && isHome(at)) {
          const top = home[at - HOME]!.at(-1);
          const suit = (at - HOME) % 4;
          return { label: `Foundation, ${top === undefined ? 'empty' : cardWords(top)}`, content: how.goal === 'runs' ? <Slot part="home" /> : <Slot part={`home-${SUITS[suit]}`} sign={<b data-suit={SUITS[suit]}>{'♣♦♥♠'[suit]}</b>} /> };
        }
        if (typeof at === 'number' && at >= CELL) return { label: `Free cell, ${board.cells[at - CELL] === null ? 'empty' : cardWords(board.cells[at - CELL]!)}`, content: <Slot part="cell" /> };
        const one = read(at);
        const card = columns[one.from]!.at(-one.n);
        if (card === undefined) return { label: `Column ${one.from + 1}, empty`, content: <Slot part="column" {...(how.empty === 'king' && { sign: 'K' })} /> };
        return { label: `${cardWords(card)}, column ${one.from + 1}${one.n > 1 ? `, with ${one.n - 1} on it` : closed[one.from] ? `, on ${closed[one.from]} face down` : ''}` };
      }}
      carry={(at) => {
        const one = read(at);
        return (at === WASTE ? waste.slice(-1) : one.from >= HOME ? home[one.from - HOME]!.slice(-1) : one.from >= CELL ? [board.cells[one.from - CELL]!] : columns[one.from]!.slice(-one.n)).map((card) => idOf(board, card));
      }}
      // The hinted card goes where the hint says, any other where it goes best.
      onTap={(at) => void send(at === STOCK ? drawing : hint && !draws(hint) && placeOf(hint.from, hint.n) === at ? hint : from(at)[0])}
      // Let go where nothing takes it, and it is not picked up any more.
      onLift={() => setPicked(null)}
      goes={[...targets]}
      hints={!hint ? [] : draws(hint) ? [STOCK] : [placeOf(hint.from, hint.n), hint.to]}
    />
  );
}

// ---------- a layout to clear ----------

/** For kit/engines/patience/clearing.ts: cards that go two by two, or one by one onto the waste. `give` is what the button to give up says, `around` what the game draws over the table. `corners` puts all but the layout in the corners above it where the screen is wide: for a pyramid. `onTap` is told of taps that do nothing. */
export function Layout({ give, around, corners, onTap, ...props }: PlayProps<Seen<Clearing>, Move> & { give?: string; around?(plan: Plan): ComponentChildren; corners?: boolean; onTap?(at: number): void }) {
  const { board } = props.game;
  const { how, cards, home, stock, waste, drawn } = board;
  const held = typeof drawn === 'number';
  const steps = (props.moves ?? []).filter(isStep);
  // What goes by itself needs one tap. Of a pair, either can be tapped first.
  type Way = { from: At | null; to: At; step: Step };
  const paired = usePick<Way>({
    moves: props.moves && steps.flatMap((step): Way[] => {
      const { from, to, n } = step;
      if (draws(step)) return [{ from: null, to: STOCK, step }];
      if (n === 2) return [{ from, to, step }, { from: to, to: from, step }];
      return to >= CELL && to < HOME ? [{ from, to, step }] : [{ from: null, to: from, step }];
    }),
    play: ({ step }) => void props.play(step), from: (way) => way.from, to: (way) => way.to,
  });
  // Onto the waste one tap is enough, and a card can be dragged there too. As a drag begins the card is tapped: that must not play it.
  const [lifted, setLifted] = useState<number | null>(null);
  const alone = new Map<At, Step>(how.take === 'waste' ? steps.flatMap((step): [At, Step][] => (step.to === WASTE && !draws(step) ? [[step.from, step]] : [])) : []);
  const onto = lifted !== null && alone.has(lifted);
  // The board forgets where a card was let go once it is drawn again: that waits until the card is on the waste.
  const landing = useRef(false);
  const land = (step: Step): boolean => {
    landing.current = true;
    void props.play(step).finally(() => ((landing.current = false), setLifted(null)));
    return true;
  };
  const pick: Pick = {
    ...paired,
    sources: new Set([...paired.sources, ...alone.keys()]),
    targets: new Set([...[...paired.targets].filter((at) => !alone.has(at)), ...(onto ? [WASTE] : [])]),
    tap: (at) => (alone.has(at) ? (setLifted(at as number), false) : paired.tap(at)),
    drop: (at, to) => (alone.has(at) && to === WASTE ? land(alone.get(at)!) : paired.drop(at, to)),
  };
  const hint = props.hint && isStep(props.hint) ? props.hint : null;
  return (
    <Room
      game={props} label="Cards on the table" pick={pick}
      plan={(width, height) => planPlaces(board, width, height, corners)} {...(give && { give })} {...(around && { around })}
      onTap={(at) => (alone.has(at) ? void land(alone.get(at)!) : onTap?.(at as number))}
      {...(how.take === 'waste' && { giveAt: STOCK, carry: (at: At) => (alone.has(at) ? [idOf(board, at === DRAWN ? drawn! : (at as number) >= CELL ? board.cells[(at as number) - CELL]! : cards[at as number]!)] : []), onLift: () => landing.current || setLifted(null) })}
      cells={[STOCK, ...(how.hold ? [DRAWN] : []), WASTE, ...board.cells.map((_, n) => CELL + n), ...cards.flatMap((card, place) => (card === null ? [] : [place]))]}
      where={(at, plan) => plan.at.get(at as number)!}
      pieces={(plan) => [
        // What was taken is out of play, and as dim as what is covered.
        ...pile(board, home, plan.at.get(HOME) ?? [0, 0]).map((one) => ({ ...one, class: `${one.class} covered` })),
        ...pile(board, stock, plan.at.get(STOCK)!, { part: 'back' }),
        ...pile(board, waste, plan.at.get(WASTE)!),
        ...(held ? [piece(board, drawn, plan.at.get(DRAWN)!)] : []),
        ...board.cells.flatMap((card, n) => (card === null ? [] : [piece(board, card, plan.at.get(CELL + n)!)])),
        ...cards.flatMap((card, place) => (card === null ? [] : [piece(board, card, plan.at.get(place)!, { class: `lies${free(board, place) ? '' : ' covered'}${pick.picked === place ? ' picked' : ''}` })])),
      ]}
      spot={(at) => {
        if (at === STOCK) return { label: `Stock, ${stock.length} cards`, content: stock.length ? null : <Slot sign={pick.targets.has(STOCK) ? '↻' : '×'} /> };
        if (at === WASTE) return { label: waste.length ? `${cardWords(waste.at(-1)!)}, waste` : 'Waste', content: waste.length ? null : <Slot /> };
        if (at === DRAWN) return { label: held ? `${cardWords(drawn)}, just drawn` : 'Place for the card you draw', content: <Slot /> };
        const card = (at as number) >= CELL ? board.cells[(at as number) - CELL]! : cards[at as number]!;
        if (card === null) return { label: 'Spare cell, empty', content: <Slot part="cell" /> };
        return { label: card < 0 ? 'a card, face down' : `${cardWords(card)}${(at as number) < CELL && !free(board, at as number) ? ', covered' : ''}` };
      }}
      goes={onto ? [WASTE] : pick.picked === null ? [] : [pick.picked, ...[...pick.targets].filter((to) => to !== STOCK && !steps.some((step) => step.n === 1 && step.from === to))]}
      hints={!hint ? [] : draws(hint) ? [STOCK] : hint.n === 2 || hint.to < WASTE ? [hint.from, hint.to].filter((at) => at !== HOME) : [hint.from]}
    />
  );
}

// ---------- a game's view ----------

/** The view of a game: one of the two tables above, or the game's own around one. `more` changes the rest. */
export const patienceView = <B extends Ground<any>>(View: ComponentType<PlayProps<Seen<B>, Move>>, more: Partial<GameView<Seen<B>, Move>> = {}): GameView<Seen<B>, Move> => ({
  View,
  Extra: ({ game, of }) => <>{`${game.progress[of]!.done} of ${game.progress[of]!.of}`}</>,
  status: ({ moves, seats }) => (canGive(moves) ? (seats.length > 1 ? 'No more can be won here' : 'It looks stuck. Take some moves back, or give up') : null),
  hint: true,
  // Time for the last cards to go home by themselves.
  ends: 1900,
  ...more,
});
