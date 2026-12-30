// What the games of getting rid of cards share on the screen: the pile, a hand
// that is played by its ranks, cards to choose, what stands beside a name, and
// the count between two hands. A game's view.tsx puts them together.
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { cardName, isJoker, rank, type Card as CardId } from '../../rules/cards.ts';
import { Button, Card, Hand, Part, useKit, type PlayProps } from '../../web/index.ts';
import type { Move, Play, Table, View } from './table.ts';

export type ShedProps<S extends Table = any, M extends Move = any> = PlayProps<View<S>, M>;

// ---------- words ----------

export const nameOf = ({ seats }: Pick<ShedProps, 'seats'>, seat: number): string => (seats[seat]!.you && seats.filter((one) => one.you).length === 1 ? 'You' : seats[seat]!.name);
/** "You take" or "Ada takes". */
export const says = (props: Pick<ShedProps, 'seats'>, seat: number, you: string, they: string): string => (nameOf(props, seat) === 'You' ? `You ${you}` : `${nameOf(props, seat)} ${they}`);
const RANKS = ['ace', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king'];
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
/** "a seven", "two sixes". */
export function rankWords(card: CardId, n = 1): string {
  const word = isJoker(card) ? 'joker' : RANKS[rank(card)]!;
  return n === 1 ? `${/^[ae]/.test(word) ? 'an' : 'a'} ${word}` : `${NUMBERS[n] ?? n} ${word}${word === 'six' ? 'es' : 's'}`;
}

// ---------- the pile ----------

/**
 * The last plays on the pile, the newest on top. `note` lies under it: who
 * played, or what happened. Cards that go for good fly to the side, and those
 * that somebody takes up fly to whose turn it is.
 */
export function Heap({ game, turn, note, mark, empty = 'Lead', counted, flies }: ShedProps & { note?: ComponentChildren; mark?: ComponentChildren; empty?: string; counted?: boolean; /** The spots a card comes from and goes to, if not the player's and whoever takes the pile. */ flies?(card: CardId, by: number): { from?: string; gone?: string } }) {
  const pile = game.pile as Play[];
  const shown = pile.slice(-3);
  const n = pile.reduce((sum, play) => sum + play.cards.length, 0);
  return (
    <div class="shed-pile" data-closed={(game.closed && n > 0) || undefined}>
      <i class="away" data-spot="away" aria-hidden="true" />
      <div class="heap" data-spot="pile" role="group" aria-label={n ? `The pile, ${n === 1 ? '1 card' : `${n} cards`}` : 'No cards on the table'}>
        {!n && <span class="heap-empty">{empty}</span>}
        {shown.map((play, k) => (
          <div key={pile.length - shown.length + k} class="laid" style={{ '--k': k - shown.length + 1, '--n': play.cards.length, '--lean': `${(((play.cards[0]! * 7) % 9) - 4) * 1.2}deg` }}>
            {play.cards.map((card) => <Card key={card} card={card} {...(flies?.(card, play.by) ?? { from: `seat-${play.by}`, gone: game.closed ? 'away' : `seat-${turn[0]}` })} />)}
          </div>
        ))}
        {counted && !game.closed && n > 1 && <b class="count">{n}</b>}
        {mark}
      </div>
      <p class="shed-note" key={`${pile.length}-${game.closed}`}>{note}</p>
    </div>
  );
}

// ---------- the hand ----------

export interface SetHandProps {
  /** The hand, or a row of cards that is played like one. */
  cards: readonly CardId[];
  /** What may be played now: each a number of cards of one rank. */
  sets: readonly CardId[][];
  props: ShedProps;
  /** Cards that go one at a time, unless the player asks for more. */
  single?(card: CardId): boolean;
  /** Beside the button that plays: Pass, or Take the pile. */
  children?: ComponentChildren;
  label?: string;
  /** Where cards new to it come from, if not the stock. */
  from?: string;
  /** Told of a tap on a card that cannot be played now, so that the game can say why. */
  refuse?(card: CardId): void;
  /** None of them can be played, and the player has to do something else. */
  dim?: boolean;
}
/** Tap a rank to pick it, choose how many, and play. */
export function SetHand({ cards, sets, props, single, children, label, from, refuse, dim }: SetHandProps) {
  const { table, play, hint } = props;
  const kit = useKit();
  const [picked, setPicked] = useState<{ n: number; cards: CardId[] }>({ n: -1, cards: [] });
  useEffect(() => void (hint?.cards && setPicked({ n: table.n, cards: hint.cards })), [hint]);
  const now = picked.n === table.n ? picked.cards : [];
  const same = (card: CardId) => sets.filter((one) => one.some((other) => (isJoker(other) ? isJoker(card) : !isJoker(card) && rank(other) === rank(card))));
  const can = (card: CardId) => same(card).length > 0;
  const ways = now.length ? same(now[0]!) : [];
  const tap = (card: CardId) => {
    const able = same(card);
    if (!able.length) return refuse?.(card);
    kit.sound('tap');
    const off = now.length > 0 && able.some((one) => one[0] === now[0]);
    setPicked({ n: table.n, cards: off ? [] : single?.(card) ? able[0]! : able.at(-1)! });
  };
  return (
    <div class="shed-hand">
      <div class="shed-do">
        {ways.length > 1 && (
          <div class="how-many" role="radiogroup" aria-label="How many">
            {ways.map((one) => <button key={one.length} type="button" role="radio" data-can aria-checked={one.length === now.length} onClick={() => setPicked({ n: table.n, cards: one })}>{one.length}</button>)}
          </div>
        )}
        {now.length > 0 && <Button kind="main" data-can onClick={() => void play({ cards: now })}>Play {now.length === 1 ? cardName(now[0]!) : rankWords(now[0]!, now.length)}</Button>}
        {children}
      </div>
      {cards.length > 0 && <Hand cards={cards} rows={3} can={can} picked={now} onTap={tap} {...(label && { label })} {...(from && { from })} {...(dim && { dim })} />}
    </div>
  );
}

/** Choose so many cards out of these, then send them. */
export function ChooseHand({ cards, count, start = [], button, props, move, children }: { cards: readonly CardId[]; count: number; /** Chosen to begin with. */ start?: readonly CardId[]; /** What it says; `missing` is how many are still to be chosen. */ button: string | ((missing: number) => string); props: ShedProps; move(cards: CardId[]): Move; children?: ComponentChildren }) {
  const { yourTurn, play, hint } = props;
  // Others may choose meanwhile, so it does not start again with each move.
  const [chosen, setChosen] = useState<readonly CardId[]>(start);
  const wish = hint && (Object.values(hint).find(Array.isArray) as CardId[] | undefined);
  useEffect(() => void (wish && setChosen(wish)), [hint]);
  const now = chosen.filter((card) => cards.includes(card));
  const tap = (card: CardId) => yourTurn && setChosen(now.includes(card) ? now.filter((one) => one !== card) : [...now, card].slice(-count));
  const done = yourTurn && now.length === count;
  // By their numbers: that is how `choices` lists them.
  const send = () => void play(move([...now].sort((a, b) => a - b)));
  return (
    <div class="shed-hand">
      <div class="shed-do">
        <Button kind="main" data-can={done || undefined} disabled={!done} onClick={send}>{typeof button === 'string' ? button : button(count - now.length)}</Button>
        {children}
      </div>
      <Hand cards={cards} rows={3} can={() => yourTurn} picked={now} onTap={tap} />
    </div>
  );
}

/** When nothing is left but this one move, it is made after a moment. Not on a shared device, nor after taking back. */
export function useOnly<M extends Move>({ moves, seats, last, table, play }: ShedProps<any, M>, only: (move: M) => boolean, after = 1300): void {
  const does = moves?.length === 1 && only(moves[0]!) && seats.filter((one) => one.you).length === 1 && !last?.notes.some((note) => note.kind === 'undo');
  useEffect(() => {
    if (!does) return;
    const timer = setTimeout(() => void play(moves![0]!), after);
    return () => clearTimeout(timer);
  }, [does, table.n]);
}

// ---------- beside a name ----------

/** How many cards someone has left; one or two are marked. */
export function Left({ n }: { n: number }) {
  return (
    <span class={`shed-left${n > 0 && n <= 2 ? ' few' : ''}`} aria-label={n === 1 ? '1 card' : `${n} cards`}>
      <Part name="back" />
      {n}
    </span>
  );
}
/** A word on someone's face: what they did last. */
export const Did = ({ children }: { children: ComponentChildren }) => <span class="shed-did">{children}</span>;
/** A place, a title. */
export const Rank = ({ children }: { children: ComponentChildren }) => <span class="shed-rank">{children}</span>;

// ---------- between two hands ----------

/** The end of a hand: everyone in the order they got out, with the points. */
export function Count({ label, button, note, ...props }: ShedProps & { /** What someone was in this hand: "President". */ label(seat: number): ComponentChildren; button: string; note?: ComponentChildren }) {
  const { game, over, yourTurn, play } = props;
  const rows = [...game.out, ...game.hands.map((_: unknown, seat: number) => seat).filter((seat: number) => !game.out.includes(seat))] as number[];
  return (
    <div class="shed-count">
      {note && <p>{note}</p>}
      <table>
        <thead>
          <tr>
            <th scope="col"><span class="heard">Player</span></th>
            <th scope="col"><span class="heard">Place</span></th>
            <th scope="col">Points</th>
            <th scope="col">Total</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((seat) => (
            <tr key={seat} data-mine={seat === props.side || undefined}>
              <th scope="row">{nameOf(props, seat)}</th>
              <td>{label(seat)}</td>
              <td>{game.won[seat]! > 0 ? '+' : ''}{game.won[seat]}</td>
              <td><b>{game.scores[seat]}</b></td>
            </tr>
          ))}
        </tbody>
      </table>
      {!over && <Button kind="main" data-can={yourTurn || undefined} disabled={!yourTurn} onClick={() => void play({ go: true })}>{button}</Button>}
    </div>
  );
}
