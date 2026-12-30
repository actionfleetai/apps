import { useEffect, useState } from 'preact/hooks';
import { nameOf, rankWords, says, type ShedProps } from '../../kit/engines/shedding/view.tsx';
import { cardName, cardOf, cardPart, cardWords, rank, type Card as CardId } from '../../kit/rules/cards.ts';
import { Card, defineView, Hand, Part, useKit, useStatus } from '../../kit/web/index.ts';
import { booksOf, missing, NAMES, type Move, type State, type View as Seen } from './rules.ts';

type Props = ShedProps<State, Move>;

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
const signOf = (of: number): string => cardName(cardOf(0, of)).slice(0, -1);
const many = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;
/** "sevens", or "the seven of hearts". */
const wanted = (ask: number, suit: number): string => (suit < 0 ? NAMES[ask]! : `the ${cardWords(cardOf(suit, ask))}`);

/** The cards that are left lie on the water, each where it always lay. */
function Pond({ game, side }: Props) {
  const left = game.stock.length, { last } = game.own;
  const shown = Math.min(left, 15);
  // To you a card flies by itself, once it is in your hand.
  const to = last?.fished && last.by !== side ? `player-${last.by}` : undefined;
  return (
    <div class="pond" data-spot="stock" role="img" aria-label={left ? `The pond, ${many(left, 'card')}` : 'The pond is empty'}>
      <Part name="pond" />
      {last?.fished && <i class="ripple" key={game.turns} />}
      {Array.from({ length: shown }, (_, k) => left - shown + k).map((n) => {
        const far = Math.sqrt(((n * 0.618) % 1) * 0.9 + 0.1), way = n * 2.4;
        return (
          <span key={n} class="afloat" style={{ left: `${50 + 30 * far * Math.cos(way)}%`, top: `${49 + 27 * far * Math.sin(way)}%` }}>
            <Card card={null} name={`stock-${n}`} {...(to && { gone: to })} turn={((n * 53) % 150) - 75} />
          </span>
        );
      })}
      <b class="count">{left || 'Empty'}</b>
    </div>
  );
}

/** What came of the last question, in a line or two. */
function came(props: Props): string[] {
  const { game, seat } = props;
  const { last, fished } = game.own;
  if (!last) return [];
  const lines: string[] = [];
  const { by } = last;
  if (last.wish !== null) lines.push(says(props, by, `fished ${rankWords(last.wish)}: go again`, `fished ${rankWords(last.wish)} and goes again`));
  else if (last.fished) lines.push(fished?.by === seat ? `You fished the ${cardWords(fished.card)}` : says(props, by, 'fished a card', 'fished a card'));
  const laid = last.laid.map((book) => `${says(props, book.by, 'laid down', 'laid down')} ${game.o.set === 4 ? 'four' : 'two'} ${NAMES[book.rank]}`);
  lines.push(...laid);
  for (const who of new Set(last.drew)) lines.push(who === seat ? 'Your hand was empty: you drew' : `${nameOf(props, who)} ran out and drew`);
  if (!last.got.length && !last.fished) lines.push('The pond is empty');
  return lines.slice(0, 3);
}

/** The last question and its answer, as they were said, and the cards that were handed over. */
function Talk(props: Props) {
  const { game } = props;
  const { last } = game.own;
  if (!last) {
    const started = game.own.books.length ? [`${game.o.set === 4 ? 'Books' : 'Pairs'} that were dealt are down already`] : [];
    return <div class="talk"><p class="came">{game.o.set === 4 ? 'Four of a kind make a book. The most books win.' : 'Two of a kind make a pair. The most pairs win.'}</p>{started.map((line) => <p class="came" key={line}>{line}</p>)}</div>;
  }
  const { by, of, ask, suit, got, wish } = last;
  const answer = got.length ? (suit >= 0 ? 'Here it is' : got.length === 1 ? 'Here is one' : `Here are ${NUMBERS[got.length]}`) : last.fished ? 'Go fish' : 'No, none';
  const shown = (card: CardId, from: string) => !game.hand.includes(card) && <Card key={card} card={card} from={from} gone={`player-${by}`} />;
  return (
    <div class="talk" key={game.turns}>
      <p class="said asks"><b>{nameOf(props, by)}</b> <span>to {nameOf(props, of) === 'You' ? 'you' : nameOf(props, of)}</span><q>{suit < 0 ? `Any ${wanted(ask, suit)}?` : `T${wanted(ask, suit).slice(1)}?`}</q></p>
      <div class={`said answers${got.length ? ' yes' : ''}`}>
        <b>{nameOf(props, of)}</b><q>{answer}</q>
        {got.some((card) => !game.hand.includes(card)) && <span class="handed">{got.map((card) => shown(card, `player-${of}`))}</span>}
      </div>
      {came(props).map((line, n) => <p class="came" key={line}>{n === 0 && wish !== null && shown(wish, 'stock')}{line}</p>)}
    </div>
  );
}

/** Books, each as the edge of a small stack with its rank. */
function Books({ game, of, label }: Props & { of: number; label: string }) {
  const books = booksOf(game, of);
  const fresh = game.own.last?.laid.filter((book) => book.by === of).length ?? 0;
  return (
    <span class="books" data-spot={`books-${of}`} role="img" aria-label={`${label}: ${books.length ? books.map((book) => NAMES[book.rank]).join(', ') : 'none yet'}`}>
      {books.map((book, n) => <i key={n} data-fresh={n >= books.length - fresh || undefined}>{signOf(book.rank)}</i>)}
    </span>
  );
}

/** Another player: what they hold and laid down. Tap one to ask. */
function Player({ of, pick, first, ...props }: Props & { of: number; pick: Move | null; first: string }) {
  const kit = useKit();
  const { game, moves, play, hint, turn, over } = props;
  const name = nameOf(props, of), left = game.hands[of]!.length;
  const move = pick && moves?.find((one) => one.of === of && one.ask === pick.ask && one.suit === pick.suit);
  const tap = () => {
    if (move) return void play(move);
    if (moves && !over) kit.say(left ? first : `${name} has no cards left`);
  };
  const holds = game.o.recall ? game.own.has[of]!.flatMap((n, one) => (n ? [one] : [])) : [];
  const said = `${name}, ${many(left, 'card')}${holds.length ? `, holds ${holds.map((one) => NAMES[one]).join(', ')}` : ''}`;
  return (
    <button
      type="button" class={`player${hint && hint.of === of && move ? ' hinted' : ''}`} data-spot={`player-${of}`} data-place={name} data-on={(turn.includes(of) && !over) || undefined} data-can={move ? true : undefined} aria-disabled={!move}
      aria-label={move ? `Ask ${said} for ${wanted(move.ask, move.suit ?? -1)}` : said} onClick={tap}
    >
      <b class="who">{name}</b>
      <span class="held" style={{ '--n': Math.min(left, 9) }}>
        {Array.from({ length: Math.min(left, 9) }, (_, n) => <Part key={n} name="back" style={{ '--k': n }} />)}
        <em>{left || 'out'}</em>
      </span>
      <Books {...props} of={of} label={game.o.set === 4 ? 'Books' : 'Pairs'} />
      {game.o.recall && <span class="holds">{holds.length ? <>has {holds.map((one) => <i key={one}>{signOf(one)}</i>)}</> : ''}</span>}
    </button>
  );
}

function View(given: Props) {
  // Where several share a device, whoever is looking sits nearest.
  const props = { ...given, side: given.seat ?? given.side };
  const { game, moves, hint, seat, side, seats, table } = props;
  const { last, fished } = game.own;
  const kit = useKit(), sets = game.o.set === 4 ? 'books' : 'pairs';
  const [picked, setPicked] = useState<{ n: number; ask: number; suit?: number | undefined } | null>(null);
  useEffect(() => void (hint && setPicked({ n: table.n, ask: hint.ask, suit: hint.suit })), [hint]);
  const now = moves && picked?.n === table.n ? picked : null;
  const exact = game.o.ask === 'card';
  const kinds = now && exact ? missing(game, game.hand, now.ask) : [];
  const suit = kinds.length === 1 ? Math.floor(kinds[0]! / 13) : now?.suit;
  const pick: Move | null = now && (!exact || suit !== undefined) ? { ask: now.ask, of: -1, ...(exact && { suit: suit! }) } : null;
  // While your answer is read, nothing is said of what to tap: that was for the move before.
  const [read, setRead] = useState(table.n);
  useEffect(() => {
    const timer = setTimeout(() => setRead(table.n), 1100);
    return () => clearTimeout(timer);
  }, [table.n]);
  const reading = read !== table.n && last !== null && last.by === seat;
  useStatus(pick ? 'Now tap a player' : now ? 'Tap the one you want' : reading ? '' : null);
  const tap = (card: CardId) => {
    kit.sound('tap');
    setPicked(now?.ask === rank(card) ? null : { n: table.n, ask: rank(card) });
  };
  // Cards that just came are raised, until one is chosen.
  const fresh = last?.by === side ? [...last.got, ...(last.wish === null ? [] : [last.wish]), ...(fished ? [fished.card] : [])] : [];
  const others = seats.map((_, n) => (side + n) % seats.length).slice(1);
  return (
    <div class={`shed fish${pick ? ' choosing' : ''}`} data-seats={seats.length}>
      <div class="scene">
        <div class="shore">
          <Pond {...props} />
          <Talk {...props} />
        </div>
      </div>
      <div class="players" role="group" aria-label="The other players">{others.map((of) => <Player key={of} {...props} of={of} pick={pick} first={now ? 'First tap which one you want' : 'First tap a card in your hand'} />)}</div>
      <div class="line" data-exact={exact || undefined}>
        {kinds.length > 1 ? (
          <div class="kinds" role="radiogroup" aria-label="Which one">
            <span>Which one?</span>
            {kinds.map((card, n) => {
              const one = Math.floor(card / 13);
              return <button key={n} type="button" role="radio" data-can data-place={cardWords(card)} aria-checked={one === suit} aria-label={cardWords(card)} onClick={() => setPicked({ n: table.n, ask: now!.ask, suit: one })}><Part name={cardPart(card)} /></button>;
            })}
          </div>
        ) : pick ? <p>Who has {wanted(pick.ask, pick.suit ?? -1)}? Tap a player</p> : (
          <p class="yours">{nameOf(props, side) === 'You' ? `Your ${sets}` : `${seats[side]!.name}’s ${sets}`} <Books {...props} of={side} label={game.o.set === 4 ? 'Books' : 'Pairs'} />{!booksOf(game, side).length && <span>none yet</span>}</p>
        )}
      </div>
      {seat === null ? (
        <Hand cards={Array(game.hands[side]!.length).fill(null)} label="Cards, face down" />
      ) : game.hand.length ? (
        <Hand
          cards={game.hand} rows={3} can={() => !!moves} picked={now ? game.hand.filter((card) => rank(card) === now.ask) : fresh} onTap={(card) => moves && tap(card)}
          from={last?.by === side && last.got.length ? `player-${last.of}` : 'stock'} gone={`books-${side}`}
        />
      ) : (
        <p class="empty">{props.over ? '' : `You are out of cards. Your ${sets} still count.`}</p>
      )}
    </div>
  );
}

const Extra = ({ game, of }: Props & { of: number }) => <span class="tally">{many(booksOf(game, of).length, game.o.set === 4 ? 'book' : 'pair')}</span>;

function status({ game, yourTurn, over, seat }: Props): string | null {
  if (over || !yourTurn) return null;
  const { last } = game.own;
  return last?.by === seat && (last.got.length || last.wish !== null) ? 'Go again: tap a card, then a player' : 'Tap a card, then a player';
}

export default defineView<Seen, Move>({ View, Extra, status, hint: true, ends: 2600 });
