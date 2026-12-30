// What the trick games share on the screen: the trick laid towards each
// player, the last one to look at again, bids, and the score sheet. A game's
// view.tsx puts `TrickTable` on the page and says what is special to it.
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { SUITS, type Card as CardId } from '../../rules/cards.ts';
import { Button, Card, Hand, Icon, still, type PlayProps } from '../../web/index.ts';
import type { Move, Trick, View } from './hand.ts';

export type TrickProps<X = any, M extends Move = any> = PlayProps<View<any, X>, M>;

/** How long a trick that is taken stays in sight, and how long it flies then, in ms. The computer players wait for both (`pace`). */
const STAYS = 1300, FLIES = 380;

// ---------- words ----------

export const nameOf = ({ seats }: Pick<TrickProps, 'seats'>, seat: number): string => (seats[seat]!.you && seats.filter((one) => one.you).length === 1 ? 'You' : seats[seat]!.name);
/** Seats that play together, you first: "You and Mabel". */
export const sideOf = (props: TrickProps, seat: number): number[] => props.seats.map((_, k) => (props.side + k) % props.seats.length).filter((n) => props.game.sides[n] === props.game.sides[seat]);
export const sideName = (props: TrickProps, seat: number): string => sideOf(props, seat).map((n) => nameOf(props, n)).join(' and ');
const partners = ({ game }: TrickProps): boolean => new Set(game.sides).size < game.seats;

/** What to do now, while cards are played. For a game's `status`, after what is its own. */
export function trickStatus(props: TrickProps): string | null {
  const { game, yourTurn, over } = props;
  const { trick, hand, phase } = game;
  if (phase === 'count') {
    if (over) return null;
    // Said while the last trick still lies there and beside the score sheet: true at both.
    return yourTurn ? (trick && trick.won >= 0 ? `${nameOf(props, trick.won)} took the last trick` : 'The hand is over') : 'Waiting for the others';
  }
  if (phase !== 'play') return null;
  if (trick && trick.won >= 0) return yourTurn ? 'You took it. Lead a card' : `${nameOf(props, trick.won)} ${nameOf(props, trick.won) === 'You' ? 'take' : 'takes'} it`;
  if (!yourTurn) return null;
  if (!trick) return 'You lead';
  const some = props.moves?.filter((move: Move) => move.card !== undefined).length ?? 0;
  return some < hand.length ? `Follow with ${SUITS[trick.led] ?? 'a trump'}` : null;
}

/** With a real minus: "−70". */
const written = (points: number): string => (points < 0 ? `−${-points}` : String(points));

// ---------- small things ----------

const PATHS = [
  'M12 2.500a4.300 4.300 0 00-3.900 6.100A4.400 4.400 0 106.500 17c1.700 0 3.300-.900 4.200-2.200-.1 2.800-.9 4.900-2.700 6.700h8c-1.800-1.800-2.600-3.900-2.700-6.700A5 5 0 0017.500 17a4.400 4.400 0 10-1.600-8.400A4.300 4.300 0 0012 2.500z',
  'M12 2l7.500 10L12 22 4.500 12z',
  'M12 21.500C6 16.500 2.500 12.800 2.500 8.300A5 5 0 017.500 3.200c2 0 3.600 1.100 4.500 2.800.9-1.700 2.500-2.800 4.500-2.800a5 5 0 015 5.100c0 4.500-3.500 8.200-9.500 13.200z',
  'M12 2C8.500 6.500 3 9.300 3 13.700A4.200 4.200 0 007.200 18c1.500 0 2.800-.7 3.600-1.900-.2 2.200-1 3.900-2.600 5.400h7.600c-1.600-1.500-2.400-3.200-2.600-5.400.8 1.200 2.100 1.900 3.600 1.900a4.200 4.200 0 004.200-4.300C21 9.300 15.500 6.500 12 2z',
];
/** A suit, as on a card: a red or black sign on paper. */
export function Suit({ suit, label }: { suit: number; label?: string }) {
  return (
    <svg class={`suit-sign ${SUITS[suit]}`} viewBox="-3 -3 30 30" role={label ? 'img' : undefined} aria-label={label} aria-hidden={!label}>
      <rect x="-3" y="-3" width="30" height="30" rx="8" />
      <path d={PATHS[suit]} />
    </svg>
  );
}

/** Beside a name: tricks taken, and the bid they are for. Before play, only the bid. */
export function Took({ took, bid }: { took: number | null; bid?: string | null }) {
  if (took === null) return bid ? <span class="took" aria-label={`bid ${bid}`}><i>bid</i> {bid}</span> : null;
  return <span class="took" aria-label={`${took} ${took === 1 ? 'trick' : 'tricks'}${bid ? `, bid ${bid}` : ''}`}>{took}{bid && <><i>of</i> {bid}</>}</span>;
}
/** Beside a name: all the points so far. */
export const Total = ({ points }: { points: number }) => <span class="total" aria-label={`${written(points)} ${points === 1 ? 'point' : 'points'}`}>{written(points)}<i> {points === 1 ? 'pt' : 'pts'}</i></span>;
/** Beside a name: this one is your partner. */
export function Partner({ of, ...props }: TrickProps & { of: number }) {
  return props.seat !== null && of !== props.side && props.game.sides[of] === props.game.sides[props.side] ? <span class="partner">partner</span> : null;
}

/** Something over the felt for a moment: a tap anywhere closes it. */
function Over({ title, onClose, children }: { title: string; onClose(): void; children: ComponentChildren }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus(), []);
  return (
    <div class="over" role="dialog" aria-label={title} tabIndex={-1} ref={box} onClick={onClose} onKeyDown={(event) => event.key === 'Escape' && onClose()}>
      <h2>{title}</h2>
      {children}
      <Button kind="quiet" onClick={onClose}>Close</Button>
    </div>
  );
}

// ---------- the trick ----------

/** Where a seat sits round the felt: x and y from -1 to 1, you at the bottom, the next player on your left. */
function placeOf({ side, seats }: TrickProps, seat: number): JSX.CSSProperties {
  const turn = (((seat - side + seats.length) % seats.length) / seats.length) * 2 * Math.PI;
  const y = Math.cos(turn);
  // Rather more square than round, so that two at one side are clear of each other.
  return { '--x': (-Math.sin(turn)).toFixed(3), '--y': (Math.sign(y) * Math.sqrt(Math.abs(y))).toFixed(3) } as JSX.CSSProperties;
}

/** Every seat at its place round the felt. `of` draws what lies there, and `middle` between them all. */
export function Round({ of, middle, ...props }: TrickProps & { of(seat: number): ComponentChildren; middle?: ComponentChildren }) {
  const { game, seats, turn, side } = props;
  return (
    <div class="round" data-seats={seats.length}>
      {middle && <div class="middle">{middle}</div>}
      {seats.map((_, seat) => {
        const inside = game.counts[seat]! > 0 || game.trick?.seats.includes(seat);
        return (
          <div key={seat} class="place" style={placeOf(props, seat)} data-on={turn.includes(seat) || undefined} data-won={game.trick?.won === seat || undefined} data-out={!inside || undefined}>
            {seat !== side && <span class="who">{nameOf(props, seat)}</span>}
            <div class="lies">{of(seat)}</div>
          </div>
        );
      })}
    </div>
  );
}

/** Where a taken trick is: on the table, on its way to whoever took it, or gone. */
type Swept = 'lies' | 'flies' | 'gone';
type Lies = Pick<TableParts, 'middle' | 'before' | 'spot'>;
function Lying({ trick, swept, middle, before, spot = (seat) => `seat-${seat}`, ...props }: TrickProps & Lies & { trick: Trick | null; swept: Swept }) {
  const root = useRef<HTMLDivElement>(null);
  // The kit flies what leaves when the table changes. This leaves by the clock, so it flies here.
  useLayoutEffect(() => {
    const to = swept === 'flies' && !still() && root.current!.closest('.table')?.querySelector(`[data-spot="${spot(trick!.won)}"]`)?.getBoundingClientRect();
    if (!to) return;
    for (const card of root.current!.querySelectorAll('.lies > .card')) {
      const from = card.getBoundingClientRect();
      const x = to.left + to.width / 2 - from.left - from.width / 2, y = to.top + to.height / 2 - from.top - from.height / 2;
      card.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${x}px, ${y}px) scale(.35)`, opacity: 0 }], { duration: FLIES, easing: 'cubic-bezier(.5,0,.7,.6)', fill: 'forwards' });
    }
  }, [swept]);
  return (
    <div class="lying" ref={root}>
      <Round
        {...props} middle={middle}
        of={(seat) => {
          const n = trick && swept !== 'gone' ? trick.seats.indexOf(seat) : -1;
          if (n < 0) return before?.(seat);
          const card = trick!.cards[n]!;
          return <Card key={card} card={card} from={`seat-${seat}`} turn={((card * 5) % 9) - 4} {...(trick!.won >= 0 && swept === 'lies' && { gone: spot(trick!.won) })} />;
        }}
      />
    </div>
  );
}

/** The trick on the table stays to be seen, and then goes to whoever took it. A game that shows it among those taken waits for 'gone'. */
export function useSwept({ game }: TrickProps): Swept {
  const { trick, no, tricks } = game;
  const taken = trick && trick.won >= 0 ? `${no}-${tricks.reduce((sum, one) => sum + one, 0)}` : '';
  const [seen, setSeen] = useState<{ taken: string; swept: Swept }>({ taken, swept: 'gone' });
  useEffect(() => {
    if (!taken || seen.taken === taken) return;
    const timers = [setTimeout(() => setSeen({ taken, swept: 'flies' }), STAYS), setTimeout(() => setSeen({ taken, swept: 'gone' }), STAYS + FLIES)];
    return () => timers.forEach(clearTimeout);
  }, [taken]);
  // A hand that was given up before it was played has none.
  return !trick ? 'gone' : taken !== '' && seen.taken === taken ? seen.swept : 'lies';
}

// ---------- bids ----------

/** One button for each bid. `about` is a word under a bid that needs one, and `suit` the sign of a suit over it. */
export function BidPad<M extends Move>({ title, bids, play, hint, children }: { title: string; bids: { move: M; label: string; about?: string; suit?: number }[]; play(move: M): void; hint?: M | null; children?: ComponentChildren }) {
  const same = (move: M) => !!hint && JSON.stringify(hint) === JSON.stringify(move);
  return (
    <div class="bid-pad" role="group" aria-label={title}>
      <p>{title}</p>
      {children}
      <div class="bid-keys">
        {bids.map(({ move, label, about, suit }) => (
          <button key={label} type="button" class={`bid-key${about || label.length > 2 ? ' wide' : ''}${same(move) ? ' hinted' : ''}`} data-can data-place={`Bid ${label}`} onClick={() => play(move)}>
            {suit !== undefined && <Suit suit={suit} />}
            <b>{label}</b>
            {about && <small>{about}</small>}
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------- the score ----------

export interface Column {
  head: string;
  /** What stands there for a seat; with partners, for the first of a side. */
  of(seat: number): ComponentChildren;
}
/** The end of a hand: what each player, or each side, made of it, and the total. */
export function ScoreSheet({ columns, low, note, unscored, ...props }: TrickProps & Pick<TableParts, 'columns' | 'low' | 'note' | 'unscored'>) {
  const { game, seats, yourTurn, over, play } = props;
  const rows = seats.map((_, seat) => seat).filter((seat) => sideOf(props, seat)[0] === seat).sort((a, b) => (game.scores[b]! - game.scores[a]!) * (low ? -1 : 1));
  // On this device, or with computer players, nobody else has to say that they have read it.
  const all = seats.every((one) => one.you || !one.who);
  const points = game.sheet.at(-1)!;
  return (
    <div class="score-sheet">
      {note && <div class="score-note">{note}</div>}
      <table>
        <thead>
          <tr>
            <th scope="col"><span class="heard">Player</span></th>
            {columns.map((one) => <th key={one.head} scope="col">{one.head}</th>)}
            {!unscored && <th scope="col">Points</th>}
            {!unscored && game.sheet.length > 1 && <th scope="col">Total</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((seat) => (
            <tr key={seat} data-mine={seat === props.side || undefined}>
              <th scope="row">{sideName(props, seat)}</th>
              {columns.map((one) => <td key={one.head}>{one.of(seat)}</td>)}
              {!unscored && <td>{points[seat]! > 0 ? '+' : ''}{written(points[seat]!)}</td>}
              {!unscored && game.sheet.length > 1 && <td><b>{written(game.scores[seat]!)}</b></td>}
            </tr>
          ))}
        </tbody>
      </table>
      {!over && <Button kind="main" data-can={yourTurn || undefined} disabled={!yourTurn} onClick={() => void play({ go: all ? 'all' : true })}>{yourTurn ? 'Go on' : 'Waiting for the others'}</Button>}
    </div>
  );
}

/** Every hand so far, as on a pad. */
function Pad(props: TrickProps) {
  const { game } = props;
  const heads = game.sides.flatMap((_, seat) => (sideOf(props, seat)[0] === seat ? [seat] : []));
  return (
    <div class="pad">
      <table>
        <thead><tr><th scope="col">Hand</th>{heads.map((seat) => <th key={seat} scope="col">{sideName(props, seat)}</th>)}</tr></thead>
        <tbody>{game.sheet.map((points, n) => <tr key={n}><th scope="row">{n + 1}</th>{heads.map((seat) => <td key={seat}>{written(points[seat]!)}</td>)}</tr>)}</tbody>
        <tfoot><tr><th scope="row">Total</th>{heads.map((seat) => <td key={seat}>{written(game.scores[seat]!)}</td>)}</tr></tfoot>
      </table>
    </div>
  );
}

// ---------- the table ----------

export interface Choosing {
  /** How many cards. */
  count: number;
  /** On the button: "Pass left". */
  label: string;
  /** Which of them may be chosen. All, if left out. */
  can?(card: CardId): boolean;
  /** The move with these cards. */
  move(cards: CardId[]): Move;
}
export interface TableParts {
  /** For the score sheet, between the names and the points. */
  columns: Column[];
  /** The fewest points win. */
  low?: boolean;
  /** Over the score sheet: what there is to say about this hand. */
  note?: ComponentChildren;
  /** No points are kept: the sheet has only your columns. */
  unscored?: boolean;
  /** Cards to choose from the hand, before play. */
  choose?: Choosing | null;
  /** Cards in the hand that lie higher, such as those just handed to you. */
  raised?: readonly CardId[];
  /** Cards to mark as trump though they do not look it. */
  marks?: readonly CardId[];
  /** Beside the trump, at the top. */
  corner?: ComponentChildren;
  /** Between the cards of the trick, such as what is left of the pack. */
  middle?: ComponentChildren;
  /** What lies at a seat's place until it plays its card, such as the one it turned up. */
  before?(seat: number): ComponentChildren;
  /** The `data-spot` a trick goes to that this seat has taken. The seat's own, if left out. */
  spot?(seat: number): string;
  /** The `data-spot` that new cards in the hand come from, such as a stock. Whoever dealt, if left out. */
  from?: string;
  /** A card can also be thrown on the table: pulled up and let go. */
  throws?: boolean;
  /** In the middle instead of the trick: a bid pad, say. */
  children?: ComponentChildren;
}

/** The whole table: the trick or what goes before it, the hand, and between hands the score. */
export function TrickTable({ columns, low, note, unscored, choose, raised = [], marks = [], throws = false, corner, middle, before, spot, from, children, ...props }: TrickProps & TableParts) {
  const { game, moves, play, hint, table, yourTurn } = props;
  /** Whose hand it is. On one device that is whoever plays now, and not the seat drawn nearest. */
  const holder = props.seat ?? props.side;
  const swept = useSwept(props);
  const [shown, setShown] = useState<'last' | 'pad' | null>(null);
  const [chosen, setChosen] = useState<{ n: string; cards: CardId[] }>({ n: '', cards: [] });
  const root = useRef<HTMLDivElement>(null);
  // Choices are for one hand and one step. Others may play meanwhile.
  const now = `${game.no}-${game.phase}`;
  const cards = chosen.n === now && choose ? chosen.cards.filter((card) => game.hand.includes(card)) : [];
  const counting = game.phase === 'count' && swept === 'gone';
  const last = game.trick && game.trick.won >= 0 && swept !== 'lies' ? game.trick : game.last;
  useEffect(() => setShown(null), [game.no, game.phase, counting]);
  useEffect(() => void (hint?.give && setChosen({ n: now, cards: hint.give })), [hint]);
  // The kit's hand has no room for a sign on one of its cards.
  useLayoutEffect(() => {
    for (const el of root.current!.querySelectorAll<HTMLElement>('.card[data-fly^="card-"]')) el.toggleAttribute('data-trump', marks.includes(Number(el.dataset.fly!.slice(5))));
  });
  const can = (card: CardId) => (choose ? yourTurn && (choose.can?.(card) ?? true) : !!moves?.some((move: Move) => move.card === card));
  const tap = (card: CardId) => {
    if (!choose) return void play({ card });
    if (choose.can && !choose.can(card)) return;
    setChosen({ n: now, cards: cards.includes(card) ? cards.filter((one) => one !== card) : [...cards, card].slice(-choose.count) });
  };
  return (
    <div class="tricks" ref={root} data-phase={counting ? 'count' : 'play'}>
      <div class="felt">
        <div class="felt-bar">
          {!unscored && game.sheet.length > 0 && game.phase !== 'count' && (
            <button type="button" class="felt-key" aria-label="Scores" onClick={() => setShown(shown === 'pad' ? null : 'pad')}>
              {partners(props) ? game.sides.flatMap((_, seat) => (sideOf(props, seat)[0] === seat ? [seat] : [])).sort((a, b) => Number(sideOf(props, b).includes(holder)) - Number(sideOf(props, a).includes(holder))).map((seat, n) => <span key={seat}>{n ? 'They' : 'You'} <b>{written(game.scores[seat]!)}</b></span>) : <><Icon name="list" />Scores</>}
            </button>
          )}
          {game.trump >= 0 && !counting && <span class="trump-is"><Suit suit={game.trump} label={`Trump: ${SUITS[game.trump]}`} /><span aria-hidden="true">trump</span></span>}
          {corner}
          {last && !counting && <button type="button" class="felt-key end" onClick={() => setShown(shown === 'last' ? null : 'last')}>Last trick</button>}
        </div>
        {counting ? <ScoreSheet {...props} columns={columns} {...(low && { low })} {...(unscored && { unscored })} note={note} /> : (children || <Lying {...props} middle={middle} {...(before && { before })} {...(spot && { spot })} trick={game.trick} swept={swept} />)}
        {choose && !counting && (
          <div class="choosing">
            <Button kind="main" data-can={(yourTurn && cards.length === choose.count) || undefined} disabled={!yourTurn || cards.length < choose.count} onClick={() => void play(choose.move(cards))}>{choose.label}</Button>
          </div>
        )}
        {shown === 'last' && last && (
          <Over title={`${nameOf(props, last.won)} took the last trick`} onClose={() => setShown(null)}>
            <ol class="last-trick">
              {last.cards.map((card, n) => (
                <li key={card} data-won={last.seats[n] === last.won || undefined}>
                  <Card card={card} />
                  <span>{nameOf(props, last.seats[n]!)}</span>
                </li>
              ))}
            </ol>
          </Over>
        )}
        {shown === 'pad' && <Over title="Scores" onClose={() => setShown(null)}><Pad {...props} /></Over>}
      </div>
      {!counting && game.counts[holder] === 0 && game.phase === 'play' && <div class="hand none" />}
      {game.counts[holder]! > 0 && !counting && (game.hand.length || props.seat === null ? game.hand.length > 0 && <Hand cards={game.hand} from={from ?? `seat-${game.dealer}`} can={can} picked={hint?.card !== undefined ? [hint.card] : choose ? cards : raised} onTap={tap} throws={throws && !choose} key={table.round} /> : (
        <Hand cards={Array(game.counts[holder]!).fill(null)} label="Your cards, face down" />
      ))}
    </div>
  );
}
