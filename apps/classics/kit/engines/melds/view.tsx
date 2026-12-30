// What the meld games share on the screen: the stock and the discards, the
// melds on the table, a hand that sorts itself, what can be done with the cards
// picked, and how a hand came out. A game's view.tsx puts `MeldTable` on the
// page and says what is special to it; the parts can stand alone too.
import type { ComponentChildren, RefObject } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { cardName, cardOf, isJoker, rank, sortHand, type Card as CardId } from '../../rules/cards.ts';
import { Button, Card, Part, useKit, useStatus, type CardProps, type PlayProps } from '../../web/index.ts';
import type { Laid, Move, View } from './hand.ts';
import { arrange, sameCards, standsFor, type Law } from './sets.ts';

export type MeldProps<X = any, M = any> = PlayProps<View<any, X>, M>;
/** How a card looks and what it is called, when it is not a playing card. */
export type Face = (card: CardId) => Pick<CardProps, 'part' | 'label' | 'class' | 'children'>;

export const nameOf = ({ seats }: Pick<MeldProps, 'seats'>, seat: number): string => (seats[seat]!.you && seats.filter((one) => one.you).length === 1 ? 'You' : seats[seat]!.name);

/** What to do now. For a game's `status`, after what is its own. */
export function meldStatus({ game, yourTurn, moves, over }: MeldProps): string | null {
  if (game.phase === 'count') return over ? null : yourTurn ? 'The hand is over' : 'Waiting for the others';
  if (!yourTurn) return null;
  if (game.phase === 'draw') return moves?.some((move: Move) => move.take) ? 'Draw, or take from the discards' : 'Draw a card';
  if (game.phase !== 'play') return null;
  if (game.owes >= 0) return `Lay down the ${cardName(game.owes)} first`;
  return moves?.some((move: Move) => move.meld || move.add !== undefined) ? 'Lay cards down, or discard one' : 'Discard a card';
}

// ---------- sizes ----------

/** The room a thing has, in px, and how wide a card in it is. */
export function useRoom(box: RefObject<HTMLElement>): { width: number; height: number; card: number } {
  const [room, setRoom] = useState({ width: 0, height: 0, card: 0 });
  useLayoutEffect(() => {
    const measure = () => {
      const el = box.current!;
      const next = { width: el.clientWidth, height: el.clientHeight, card: el.querySelector<HTMLElement>('.card')?.offsetWidth ?? 0 };
      setRoom((now) => (now.width === next.width && now.height === next.height && (now.card === next.card || !next.card) ? now : next));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  return room;
}

/** Cards of one meld, each over the last. `--m` is how wide a card is. */
export function Fan({ cards, face, from, dim }: { cards: readonly CardId[]; face?: Face | undefined; from?(card: CardId, n: number): string; dim?: boolean }) {
  return (
    <span class={`fan${dim ? ' faint' : ''}`}>
      {cards.map((card, n) => <span key={card}><Card card={card} {...face?.(card)} {...(from && { from: from(card, n) })} /></span>)}
    </span>
  );
}

// ---------- the piles ----------

/** What the piles need to know: any game with a stock and discards can have them, melds or not. */
export type PileProps = Omit<MeldProps, 'game'> & { game: Pick<View, 'stock' | 'pile' | 'from' | 'turn'> };

/** The stock. Its top cards have names, so that each one drawn flies to whoever drew it. */
export function Stock({ game, moves, play, hint, side }: PileProps) {
  const can = !!moves?.some((move: Move) => move.draw);
  const shown = Math.min(4, game.stock);
  // The discards come back all at once. One card more is one that was put back.
  const had = useRef(game.stock);
  const again = game.stock > had.current + 1;
  useEffect(() => { had.current = game.stock; }, [game.stock]);
  return (
    <button type="button" class={`pile stock${hint?.draw ? ' hinted' : ''}`} data-spot="stock" data-place="Stock" data-can={can || undefined} aria-disabled={!can} aria-label={`Stock, ${game.stock} cards`} onClick={() => can && void play({ draw: true })}>
      {!shown && <span class="pile-empty">Empty</span>}
      {Array.from({ length: shown }, (_, n) => game.stock - shown + n).map((n, k) => (
        <Card key={n} card={null} name={`stock-${n}`} {...(again && { from: 'discard' })} {...(game.turn !== side && { gone: `seat-${game.turn}` })} class={k === shown - 1 ? 'top' : 'under'} />
      ))}
      {shown > 0 && <b class="count">{game.stock}</b>}
    </button>
  );
}

export interface DiscardProps {
  face?: Face | undefined;
  /** A tap on it discards this card. */
  drop?: CardId | null;
  /** Show all of it, one card beside the other, where more than one may be taken. */
  spread?: boolean;
  /** The spot its top card came from, when that is closer to the truth than the player: a place on the table. */
  topFrom?: string | undefined;
}
/** The discard pile: tap it to take from it, or to discard the card picked. */
export const Discards = ({ spread, ...props }: PileProps & DiscardProps) => (spread ? <Spread {...props} /> : <Heap {...props} />);

/** Where a card of the pile came from, and goes when somebody takes it. */
const flight = ({ game: { from, turn }, side, topFrom }: PileProps & DiscardProps, n: number) => ({ from: n === from.length - 1 && topFrom ? topFrom : from[n]! < 0 ? 'stock' : `seat-${from[n]}`, ...(turn !== side && { gone: `seat-${turn}` }) });
const canThrow = ({ moves }: PileProps, card: CardId | null) => card !== null && !!moves?.some((move: Move) => move.throw === card);

function Heap({ face, drop = null, ...props }: PileProps & DiscardProps) {
  const { game: { pile }, moves, play, hint } = props;
  const throws = canThrow(props, drop);
  const take = moves?.find((move: Move) => move.take);
  const can = throws || !!take;
  const top = pile.at(-1);
  return (
    <button
      type="button" class={`pile discards${hint?.take ? ' hinted' : ''}`} data-spot="discard" data-place="Discards" data-can={can || undefined} aria-disabled={!can}
      aria-label={`Discards, ${pile.length} cards${top === undefined ? '' : `, ${face?.(top).label ?? cardName(top)} on top`}`} onClick={() => can && void play(throws ? { throw: drop } : take)}
    >
      {!pile.length && <span class="pile-empty">Discards</span>}
      {pile.slice(-3).map((card, k, all) => <Card key={card} card={card} {...face?.(card)} {...flight(props, pile.length - all.length + k)} turn={k ? ((card * 5) % 9) - 4 : 0} />)}
    </button>
  );
}
/** All of it, in rows of cards that each show a good strip of themselves. */
function Spread({ face, drop = null, ...props }: PileProps & DiscardProps) {
  const { game: { pile }, moves, play, hint } = props;
  const box = useRef<HTMLDivElement>(null);
  const { width, card: wide } = useRoom(box);
  const throws = canThrow(props, drop);
  const row = Math.max(2, Math.floor((width - wide) / Math.max(26, wide * 0.42)) + 1);
  // Wide enough to tap, however small the cards are.
  const step = Math.min(Math.max(wide * 0.5, 26), (width - wide) / Math.max(1, Math.min(pile.length, row) - 1));
  return (
    <div class="spread" ref={box} data-spot="discard" data-place="Discards" data-can={throws || undefined} style={{ '--rows': Math.max(1, Math.ceil(pile.length / row)) }} onClick={() => throws && void play({ throw: drop })}>
      {!pile.length && <span class="pile"><span class="pile-empty">Discards</span></span>}
      {pile.map((card, n) => {
        const take = pile.length - n, can = !!moves?.some((move: Move) => move.take === take);
        return (
          <span key={card} style={{ left: `${(n % row) * step}px`, top: `calc(var(--card) * 0.62 * ${Math.floor(n / row)})` }}>
            <Card card={card} {...face?.(card)} {...flight(props, n)} {...(can && { can, picked: hint?.take === take, onTap: () => void play({ take }) })} class={can ? 'takes' : ''} />
          </span>
        );
      })}
    </div>
  );
}

// ---------- the melds on the table ----------

const STEP = 0.38, GAP = 9;
/** How wide a card may be, for all melds to fit in the room there is. */
export function meldSize(lengths: number[], width: number, height: number, most = 78): number {
  for (let size = most; size > 26; size--) {
    let rows = 1, at = 0;
    for (const length of lengths) {
      const wide = size * (1 + (length - 1) * STEP) + 6;
      if (at && at + wide > width) [rows, at] = [rows + 1, 0];
      at += wide + GAP;
    }
    if (rows * (size * 1.4 + 6 + GAP) - GAP <= height) return size;
  }
  return 26;
}
/** The melds that lie on the table, as large as they fit. `can` says which take the card that is picked. */
export function TableMelds({ melds, can, onTap, face, fresh = [], empty }: { melds: readonly Laid[]; can(to: number): boolean; onTap(to: number): void; face?: Face | undefined; fresh?: readonly CardId[]; empty?: ComponentChildren }) {
  const box = useRef<HTMLDivElement>(null);
  const { width, height } = useRoom(box);
  return (
    <div class="melds" ref={box} role="group" aria-label="Melds on the table" style={{ '--m': `${meldSize(melds.map((meld) => meld.cards.length), width, height, Math.max(78, Math.min(100, Math.floor(width * 0.11))))}px` }}>
      {!melds.length && <p>{empty}</p>}
      {melds.map((meld, to) => (
        <button key={to} type="button" class={`meld${meld.cards.some((card) => fresh.includes(card)) ? ' fresh' : ''}`} data-meld={to} data-can={can(to) || undefined} aria-disabled={!can(to)} aria-label={`${meld.kind === 'set' ? 'Set' : 'Run'}: ${meld.cards.map((card) => face?.(card).label ?? cardName(card)).join(', ')}`} onClick={() => can(to) && onTap(to)}>
          <Fan cards={meld.cards} face={face} from={(_, n) => `seat-${meld.by[n]}`} />
        </button>
      ))}
    </div>
  );
}

// ---------- the hand ----------

export type Sort = 'melds' | 'suits' | 'ranks' | 'own';
const bySuit = (hand: readonly CardId[]) => sortHand([...hand], { aceHigh: false });
const byRank = (hand: readonly CardId[]) => [...hand].sort((a, b) => Number(isJoker(a)) - Number(isJoker(b)) || rank(a) - rank(b) || a - b);
/** A hand in groups: its best melds and then the rest, or as the player likes it. `own` is their order. */
export function sorted(hand: readonly CardId[], sort: Sort, law: Law, own: readonly CardId[] = []): CardId[][] {
  if (sort === 'suits') return [bySuit(hand)];
  if (sort === 'ranks') return [byRank(hand)];
  if (sort === 'own') return [[...own.filter((card) => hand.includes(card)), ...hand.filter((card) => !own.includes(card))]];
  const { melds, dead } = arrange(hand, law);
  return [...melds.map((meld) => meld.cards), byRank(dead)].filter((group) => group.length);
}

/** Where each card of a hand goes: in one row, or in more when too little of each would show. */
function lay(groups: CardId[][], width: number, card: number, most: number): { at: Map<CardId, [x: number, y: number]>; rows: number } {
  const cards = groups.flat();
  const starts = new Set(groups.map((_, n) => groups.slice(0, n).flat().length));
  const gap = card * 0.24;
  const at = new Map<CardId, [number, number]>();
  const least = Math.max(card * 0.4, 34);
  for (let rows = 1; ; rows++) {
    const cuts = [0];
    for (let k = 1; k < rows; k++) {
      // Between two melds, if there is a place near.
      const even = Math.round((cards.length * k) / rows);
      cuts.push([even, even + 1, even - 1, even + 2, even - 2].find((n) => starts.has(n)) ?? even);
    }
    cuts.push(cards.length);
    const lines = cuts.slice(1).map((end, k) => {
      const from = cuts[k]!;
      const gaps = [...starts].filter((n) => n > from && n < end).length;
      return { from, end, gaps, step: end - from > 1 ? Math.min(card * 0.92, (width - card - gaps * gap) / (end - from - 1)) : card };
    });
    if (rows < most && rows * 3 < cards.length && lines.some((line) => line.step < least)) continue;
    lines.forEach(({ from, end, gaps, step }, k) => {
      let x = (width - (step * (end - from - 1) + card + gaps * gap)) / 2;
      for (let n = from; n < end; n++) {
        if (n > from && starts.has(n)) x += gap;
        at.set(cards[n]!, [x, k * card * 0.72]);
        x += step;
      }
    });
    return { at, rows };
  }
}

export interface RackProps {
  /** The cards in groups: `sorted` makes them. */
  groups: CardId[][];
  picked: readonly CardId[];
  /** Cards just drawn. */
  fresh?: readonly CardId[];
  onTap(card: CardId): void;
  /** The player put the cards in this order. */
  onOrder(order: CardId[]): void;
  /** A card was let go over something: the element there. True if that did something. */
  onDrop?(card: CardId, over: Element): boolean;
  /** Whether a tap does something now, or on which cards: the others are dimmed. */
  live: boolean | ((card: CardId) => boolean);
  face?: Face | undefined;
  /** Most rows it may take. */
  rows?: number;
  label?: string;
}
/** Your hand: tap cards to pick them, or drag them to another place. */
export function Rack({ groups, picked, fresh = [], onTap, onOrder, onDrop, live, face, rows: most = 2, label = 'Your cards' }: RackProps) {
  const box = useRef<HTMLDivElement>(null);
  const kit = useKit();
  const { width, card: wide } = useRoom(box);
  const { at, rows } = lay(groups, width, wide, most);
  const [held, setHeld] = useState<{ card: CardId; x: number; y: number } | null>(null);
  const drag = useRef<{ card: CardId; x: number; y: number; dx: number; dy: number; on: boolean } | null>(null);
  const quiet = useRef(false);
  const order = groups.flat();
  const able = typeof live === 'function' ? live : () => live;
  // The kit flies cards from where they last were. It has to hear of it when only the hand is put in another order.
  const now = `${order.join()}|${width}|${wide}`;
  useEffect(() => kit.set({}), [now]);

  const move = (event: PointerEvent) => {
    const one = drag.current;
    if (!one || !order.includes(one.card)) return;
    if (!one.on && Math.hypot(event.clientX - one.x, event.clientY - one.y) < 9) return;
    one.on = true;
    const around = box.current!.getBoundingClientRect();
    const x = event.clientX - around.left - one.dx, y = event.clientY - around.top - one.dy;
    setHeld({ card: one.card, x, y });
    // The others make room as it passes over them.
    if (y < -wide * 0.7) return;
    const near = order.reduce((a, b) => (far(b, x, y) < far(a, x, y) ? b : a));
    if (near === one.card) return;
    const rest = order.filter((card) => card !== one.card);
    rest.splice(order.indexOf(near), 0, one.card);
    onOrder(rest);
  };
  const far = (card: CardId, x: number, y: number) => Math.hypot(at.get(card)![0] - x, (at.get(card)![1] - y) * 1.5);
  const up = (event: PointerEvent) => {
    const one = drag.current;
    drag.current = null;
    if (!one?.on) return;
    // The click that follows is not a tap.
    quiet.current = true;
    setTimeout(() => (quiet.current = false), 50);
    const over = document.elementsFromPoint(event.clientX, event.clientY).find((el) => !box.current!.contains(el) && el.closest('[data-spot], [data-meld]'));
    // First where it is now, so that it flies from there.
    kit.set({});
    requestAnimationFrame(() => {
      setHeld(null);
      if (!over || !onDrop?.(one.card, over.closest('[data-spot], [data-meld]')!)) kit.set({});
    });
  };
  // The card changes its place in the page under the finger, so the window listens.
  const latest = useRef({ move, up });
  latest.current = { move, up };
  useEffect(() => {
    const on = (event: PointerEvent) => latest.current.move(event), off = (event: PointerEvent) => latest.current.up(event);
    const stop = () => { drag.current = null; setHeld(null); };
    addEventListener('pointermove', on);
    addEventListener('pointerup', off);
    addEventListener('pointercancel', stop);
    return () => {
      removeEventListener('pointermove', on);
      removeEventListener('pointerup', off);
      removeEventListener('pointercancel', stop);
    };
  }, []);
  return (
    <div class="rack" ref={box} role="group" aria-label={label} data-spot="hand" style={{ '--rows': rows }}>
      {order.map((card) => {
        const [x, y] = held?.card === card ? [held.x, held.y] : at.get(card)!;
        return (
          <span
            key={card} class={held?.card === card ? 'held' : ''} style={{ left: `${x}px`, top: `${y}px` }}
            onPointerDown={(event) => {
              if (event.button) return;
              const own = event.currentTarget.getBoundingClientRect();
              drag.current = { card, x: event.clientX, y: event.clientY, dx: event.clientX - own.left, dy: event.clientY - own.top, on: false };
            }}
          >
            <Card card={card} from="stock" can={able(card)} dim={live !== false && !able(card)} picked={picked.includes(card)} {...face?.(card)} class={`${face?.(card).class ?? ''}${fresh.includes(card) ? ' fresh' : ''}`} onTap={() => !quiet.current && onTap(card)} />
          </span>
        );
      })}
    </div>
  );
}

// ---------- the count ----------

export interface Outcome {
  /** What lay together in the hand. */
  groups?: CardId[][];
  /** The rest of it. */
  dead: readonly CardId[];
  /** In a few words, under the name. */
  note?: ComponentChildren;
  /** Whether it won the hand. Left out, whoever has the most points of it did. */
  won?: boolean;
  /** Whether it lost something by it. */
  lost?: boolean;
  /** In place of the points: lives left, say. */
  tally?: ComponentChildren;
}
/** The end of a hand: what everyone had, what it made, and the points so far. */
export function Count({ outcome, title, face, ...props }: MeldProps & Pick<TableParts, 'outcome' | 'title' | 'face'>) {
  const { game, seats, yourTurn, over, play } = props;
  const points = game.sheet.at(-1)!;
  const all = seats.every((one) => one.you || !one.who);
  return (
    <div class="outcome" data-seats={seats.length}>
      {title && <h2>{title}</h2>}
      <ol>
        {seats.map((_, k) => (props.side + k) % seats.length).map((seat) => {
          const had = outcome(seat);
          if (!had) return null;
          const { groups = [], dead, note, won = points[seat]! > 0 && points[seat] === Math.max(...points), lost, tally } = had;
          const from = () => `seat-${seat}`;
          return (
            <li key={seat} data-won={won || undefined} data-lost={lost || undefined}>
              <div class="whose"><b>{nameOf(props, seat)}</b>{note && <span>{note}</span>}</div>
              <div class="hands">
                {groups.map((cards) => <Fan key={cards[0]} cards={cards} face={face} from={from} />)}
                {dead.length > 0 && <Fan cards={dead} face={face} from={from} dim={groups.length > 0} />}
              </div>
              <div class="points">{tally ?? <><b>{written(points[seat]!, true)}</b>{game.sheet.length > 1 && <span>{written(game.scores[seat]!)} in all</span>}</>}</div>
            </li>
          );
        })}
      </ol>
      {!over && <Button kind="main" data-can={yourTurn || undefined} disabled={!yourTurn} onClick={() => void play({ go: all ? 'all' : true })}>{yourTurn ? 'Go on' : 'Waiting for the others'}</Button>}
    </div>
  );
}
/** With a real minus: "−70". */
const written = (points: number, plus = false): string => (points < 0 ? `−${-points}` : `${plus && points ? '+' : ''}${points}`);

/** Beside a name: how many cards they hold, and the points so far if the game counts them. */
export function Held({ game, of, points }: MeldProps & { of: number; points?: boolean }) {
  const left = game.counts[of]!;
  return (
    <>
      <span class={`left${left <= 2 && game.phase !== 'count' ? ' few' : ''}`} aria-label={left === 1 ? '1 card' : `${left} cards`}><Part name="back" />{left}</span>
      {points && <span class="total" aria-label={`${written(game.scores[of]!)} points`}>{written(game.scores[of]!)}<i> pts</i></span>}
    </>
  );
}

// ---------- the table ----------

export interface Act {
  label: string;
  move: any;
  main?: boolean;
}
export interface TableParts {
  law: Law;
  /** What a seat had, for the count; null for one that was not in the hand. */
  outcome(seat: number): Outcome | null;
  /** Over the count: how the hand ended. */
  title?: ComponentChildren;
  /** More that can be done, given the cards picked: knock, say. */
  acts?(picked: CardId[]): Act[];
  /** Beside the piles: what this hand is played for. */
  beside?: ComponentChildren | ((picked: CardId[]) => ComponentChildren);
  /** Beside the button that sorts: how much is left in the hand, say. */
  badge?: ComponentChildren;
  /** For the status line, of the cards picked: why nothing can be done with them, say. Null for what the game says itself. */
  says?(picked: CardId[]): string | null;
  /** Melds are laid on the table during play. Without, one card is picked at a time. */
  lays?: boolean;
  /** The discards lie side by side, for a game where several may be taken. */
  spread?: boolean;
  face?: Face | undefined;
}
const SORTS: [Sort, string][] = [['melds', 'By meld'], ['suits', 'By suit'], ['ranks', 'By rank']];

/** The whole table: melds, piles, what can be done, and the hand; between hands, the count. */
export function MeldTable({ law, outcome, title, acts, says, beside, badge, lays = true, spread, face, ...props }: MeldProps & TableParts) {
  const { game, moves, play, hint, last } = props;
  const [chosen, setChosen] = useState<CardId[]>([]);
  const [sort, setSort] = useState<Sort>('melds');
  const [own, setOwn] = useState<CardId[]>([]);
  const picked = chosen.filter((card) => game.hand.includes(card));
  useEffect(() => {
    if (hint) setChosen(hint.meld ?? [hint.add ?? hint.throw ?? hint.knock].filter((card) => card !== undefined));
  }, [hint]);
  useStatus((picked.length > 0 && says?.(picked)) || null);

  if (game.phase === 'count') return <div class="melding ended"><Count {...props} outcome={outcome} title={title} face={face} /></div>;

  const groups = sorted(game.hand, sort, law, own);
  // Whatever else was picked was for this move, and should not wait for the next turn.
  const send = (move: Move) => void play(move).then((done) => done && setChosen([]));
  const one = picked.length === 1 ? picked[0]! : null;
  const list: Move[] = moves ?? [];
  const throws = one !== null && list.some((move) => move.throw === one);
  const called = (card: CardId) => face?.(card).label ?? cardName(card);
  /** A run by what its cards stand for, when a wild card may go to either end. */
  const spelled = (cards: CardId[]) => {
    const meld = arrange(cards, law).melds[0];
    return meld ? `${cards.map((card, n) => (law.wild(card) ? called(cardOf(law.suit(cards.find((other) => !law.wild(other))!), standsFor(meld, n))) : called(card))).join(' ')}` : '';
  };
  const ways = picked.length ? list.filter((move) => move.meld && sameCards(move.meld, picked, law)) : [];
  // With nothing picked, the first meld there is to lay down.
  const found = !picked.length && game.phase === 'play' ? arrange(game.hand, law).melds.map(({ cards }) => list.find((move) => move.meld && sameCards(move.meld, cards, law))).find(Boolean) : undefined;
  const buttons: Act[] = [
    ...ways.map((move) => ({ label: ways.length > 1 ? spelled(move.meld!) : 'Lay down', move, main: true })),
    ...(found ? [{ label: `Lay down ${found.meld!.length > 4 ? `${found.meld!.length} cards` : found.meld!.map(called).join(' ')}`, move: found }] : []),
    ...list.filter((move) => move.low && move.add === one).map((move) => ({ label: 'Add in front', move })),
    ...(acts?.(picked) ?? []),
    ...(throws ? [{ label: 'Discard', move: { throw: one } }] : []),
    ...(list.some((move) => move.stop) ? [{ label: 'End the hand', move: { stop: true } }] : []),
  ];
  const adds = (to: number) => list.find((move) => move.to === to && !move.low && picked.includes(move.add!));
  const fresh = (last?.notes ?? []).flatMap(({ kind, data }: any) => (kind === 'stack' ? data.cards : kind === 'place' ? [data.card] : []));
  const next = SORTS[(SORTS.findIndex(([name]) => name === sort) + 1) % SORTS.length]!;
  return (
    <div class="melding" data-lays={lays || undefined} data-spread={spread || undefined}>
      {lays && <TableMelds melds={game.table} can={(to) => !!adds(to)} onTap={(to) => send(adds(to)!)} face={face} fresh={fresh} empty="Melds go here" />}
      <div class="piles">
        <Stock {...props} />
        <Discards {...props} face={face} drop={throws ? one : null} {...(spread && { spread })} />
        {beside && <div class="beside">{typeof beside === 'function' ? beside(picked) : beside}</div>}
      </div>
      <div class="does">
        {game.hand.length > 0 && <Button kind="quiet" icon="list" class="sorts" aria-label={`Sorted by ${sort}. Sort by ${next[0]}`} onClick={() => setSort(next[0])}>{sort === 'own' ? 'My order' : SORTS.find(([name]) => name === sort)![1]}</Button>}
        {badge && <span class="badge">{badge}</span>}
        <span class="acts">{buttons.map(({ label, move, main }) => <Button key={label} {...(main && { kind: 'main' })} data-can onClick={() => send(move)}>{label}</Button>)}</span>
      </div>
      {game.hand.length > 0 ? (
        <Rack
          groups={groups} picked={picked} fresh={game.got} live={!!moves} rows={3} face={face} key={game.no}
          onTap={(card) => setChosen(picked.includes(card) ? picked.filter((other) => other !== card) : lays ? [...picked, card] : [card])}
          onOrder={(order) => { setOwn(order); setSort('own'); }}
          onDrop={(card, over) => {
            const to = over.getAttribute('data-meld');
            const move = to ? list.find((some) => some.add === card && some.to === Number(to) && !some.low) : over.getAttribute('data-spot') === 'discard' ? list.find((some) => some.throw === card) : undefined;
            if (move) send(move);
            return !!move;
          }}
        />
      ) : <div class="rack" />}
    </div>
  );
}

