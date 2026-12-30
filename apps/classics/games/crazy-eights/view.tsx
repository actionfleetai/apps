import { useEffect, useRef, useState } from 'preact/hooks';
import type { Card as CardId } from '../../kit/rules/cards.ts';
import { Button, Card, defineView, Hand, Part, rank, suit as suitOf, SUITS, useKit, type PlayProps } from '../../kit/web/index.ts';
import type { Move, View as Seen } from './rules.ts';
import { RANKS, SUITS as NAMES } from './words.ts';

type Props = PlayProps<Seen, Move>;

const only = (moves: Move[] | null) => moves?.length === 1 && !!moves[0]!.pass;
const nameOf = ({ seats }: Props, seat: number) => (seats[seat]!.you && seats.filter((one) => one.you).length === 1 ? 'You' : seats[seat]!.name);
/** The seat after the one to move. */
const next = ({ turn, dir, seats }: Seen) => (turn + dir + seats) % seats;

/** What has to be played now, for everyone to see. */
function Wanted({ game }: Props) {
  const { due, suit, pile, o } = game;
  if (due) return <p class="wanted">{o.stack ? `Draw ${due}, or play ${RANKS[o.two]}` : `Draw ${due}`}</p>;
  const top = pile.at(-1)!;
  return (
    <p class="wanted">
      <Part name={`suit-${SUITS[suit]}`} />
      <span>{NAMES[suit]}{rank(top) !== o.wild && ` or ${RANKS[rank(top)]}`}</span>
    </p>
  );
}

/** What the last move did besides the card itself, in a few words. */
function news(props: Props): string {
  const { last, game } = props;
  const said = (seat: number, you: string, they: string) => (nameOf(props, seat) === 'You' ? `You ${you}` : `${nameOf(props, seat)} ${they}`);
  for (const { kind, data } of last?.notes ?? []) {
    const { seat = 0, suit = 0 } = (data ?? {}) as { seat?: number; suit?: number };
    if (kind === 'chime') return said(last!.seat, `ask for ${SUITS[suit]}`, `asks for ${SUITS[suit]}`);
    if (kind === 'pop') return said(seat, 'miss a turn', 'misses a turn');
    if (kind === 'flip') return 'Play turns round';
    if (kind === 'deal' && last!.notes.some((note) => note.kind === 'draw')) return 'The played cards are shuffled';
    if (kind === 'pass' && game.did[seat]?.act === 'pass') return said(seat, 'cannot play or draw', 'cannot play or draw');
    if (kind === 'alert' && !last!.notes.some((note) => note.kind === 'chime')) return said(seat, 'have one card left', 'has one card left');
  }
  return '';
}

/** The draw pile. Its top cards have names, so that each one drawn flies off to whoever took it. */
function Stock({ game, moves, play, hint, side, last }: Props) {
  const can = !!moves?.some((move) => move.draw);
  const must = can && moves!.length === 1;
  const { stock } = game;
  const due = game.end ? 0 : game.due;
  const refill = game.o.refill && game.pile.length > 1;
  // Only when the played cards are shuffled do they come over from there.
  const from = last?.notes.some((note) => note.kind === 'deal') ? 'discard' : undefined;
  return (
    <button
      type="button" class={`pile stock${must ? ' must' : ''}${hint?.draw ? ' hinted' : ''}`} data-spot="stock" data-place="Draw pile" data-can={can || undefined} aria-disabled={!can}
      aria-label={`Draw pile, ${stock === 1 ? '1 card' : `${stock} cards`}${due ? `. Draw ${due}` : ''}`} onClick={() => can && void play({ draw: true })}
    >
      {!stock && <span class="pile-empty">{refill ? 'Shuffle' : 'Empty'}</span>}
      {Array.from({ length: Math.min(5, stock) }, (_, n) => stock - Math.min(5, stock) + n).map((n, k, all) => (
        <Card key={n} card={null} name={`stock-${n}`} {...(from && { from })} {...(game.turn !== side && { gone: `seat-${game.turn}` })} turn={((n * 7) % 3) - 1} class={k === all.length - 1 ? 'top' : ''} />
      ))}
      {due ? <b class="due">+{due}</b> : stock > 0 && <b class="count">{stock}</b>}
    </button>
  );
}

/** The last cards played, a little askew, as they were thrown down. A wild one has the suit it stands for on it. */
function Discard({ game, last }: Props) {
  const { pile, suit, o } = game;
  const shown = pile.slice(-5);
  const from = pile.length === 1 ? 'stock' : `seat-${last?.seat}`;
  return (
    <div class="pile discard" data-spot="discard" data-place="Played cards">
      {shown.map((card, n) => {
        const top = n === shown.length - 1;
        return (
          <Card key={card} card={card} from={from} turn={pile.length > 1 ? ((card * 5) % 13) - 6 : 0}>
            {top && rank(card) === o.wild && <Part key={pile.length} name={`suit-${SUITS[suit]}`} label={NAMES[suit]!} class="named" />}
          </Card>
        );
      })}
    </div>
  );
}

/** Which way play goes: only drawn when a card can turn it round. */
function Ring({ dir }: { dir: number }) {
  return (
    <svg class="ring" viewBox="-100 -70 200 140" aria-hidden="true" style={{ scale: `${dir} 1` }}>
      <path d="M-58 -58 H50 Q88 -58 88 -20 V-8 M88 -8 l-9 -11 M88 -8 l9 -11" />
      <path d="M58 58 H-50 Q-88 58 -88 20 V8 M-88 8 l9 11 M-88 8 l-9 11" />
    </svg>
  );
}

/** After a wild card: which suit it stands for. */
function Choose({ card, props, onDone }: { card: CardId; props: Props; onDone(): void }) {
  const { game, hint, play } = props;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current!.querySelector('button')!.focus();
    return () => before?.focus();
  }, []);
  return (
    <div class="choose" role="dialog" aria-label="Name a suit" ref={box} onKeyDown={(event) => event.key === 'Escape' && onDone()}>
      <p>Name a suit</p>
      <div>
        {NAMES.map((name, suit) => {
          const held = game.hand.filter((one) => one !== card && rank(one) !== game.o.wild && suitOf(one) === suit).length;
          return (
            <button key={name} type="button" class={hint?.card !== undefined && hint.suit === suit ? 'hinted' : ''} data-can data-place={name} aria-label={`${name}, you have ${held}`} onClick={() => void play({ card, suit })}>
              <Part name={`suit-${SUITS[suit]}`} />
              <b>{name}</b>
              <small>{held ? `you have ${held}` : 'none'}</small>
            </button>
          );
        })}
      </div>
      <Button onClick={onDone}>Not this card</Button>
    </div>
  );
}

/** The end of a hand: what everyone still held, and what it was worth. */
function Count(props: Props) {
  const { game, moves, play, over } = props;
  const { end, hands, scores, o } = game;
  const order = scores.map((_, seat) => seat).sort((a, b) => end!.won[b]! - end!.won[a]! || end!.left[a]! - end!.left[b]!);
  return (
    <div class="tally">
      <table>
        <thead>
          <tr>
            <th scope="col"><span class="heard">Player</span></th>
            <th scope="col">Cards left</th>
            <th scope="col">Points</th>
            {o.points > 0 && <th scope="col">Of {o.points}</th>}
          </tr>
        </thead>
        <tbody>
          {order.map((seat) => (
            <tr key={seat} data-won={end!.winners.includes(seat) || undefined}>
              <th scope="row">{nameOf(props, seat)}</th>
              <td>
                <div class="held" style={{ '--n': hands![seat]!.length }}>
                  {hands![seat]!.length ? hands![seat]!.map((card) => <span key={card}><Card card={card} from={`seat-${seat}`} /></span>) : 'None'}
                </div>
              </td>
              <td class="num">{end!.left[seat]}</td>
              {o.points > 0 && (
                <td class="num">
                  {end!.won[seat]! > 0 && <small>+{end!.won[seat]}</small>} <b>{scores[seat]}</b>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {!over && <Button kind="main" data-can={!!moves || undefined} disabled={!moves} onClick={() => void play({ deal: true })}>Deal the next hand</Button>}
    </div>
  );
}

function View(props: Props) {
  const { game, moves, play, hint, last, seats, table } = props;
  const kit = useKit();
  const [wild, setWild] = useState<{ n: number; card: CardId } | null>(null);
  const naming = wild && wild.n === table.n && moves ? wild.card : null;

  // When there is nothing left to do but pass, it happens by itself, after a
  // look at the card drawn. Not on a shared device, nor after taking back.
  const passes = only(moves) && seats.filter((one) => one.you).length === 1 && !last?.notes.some((note) => note.kind === 'undo');
  useEffect(() => {
    if (!passes) return;
    const timer = setTimeout(() => void play({ pass: true }), 1500);
    return () => clearTimeout(timer);
  }, [passes, table.n]);

  const ofCard = (card: CardId) => moves?.filter((move) => move.card === card) ?? [];
  const tap = (card: CardId) => {
    if (ofCard(card)[0]?.suit !== undefined) {
      kit.sound('tap');
      setWild(naming === card ? null : { n: table.n, card });
    } else {
      setWild(null);
      void play({ card });
    }
  };
  const pass = moves?.some((move) => move.pass);
  const none = moves && !moves.some((move) => move.card !== undefined);
  // The first hand of all is dealt by style.css: nothing flies as the page is first drawn.
  const [opened] = useState(last?.n);
  const begins = last?.n === opened && last?.notes.some((note) => note.kind === 'begin');
  const tells = news(props);
  return (
    <div
      class={`eights${game.end ? ' ended' : ''}${hint ? ' hinting' : ''}${begins ? ' begins' : ''}`}
      style={{ '--n': game.end ? game.seats : game.hand.length }}
    >
      <div class="felt">
        {!game.end && <p class="news" key={last?.n}>{tells}</p>}
        <div class="piles">
          {game.o.turn >= 0 && game.seats > 2 && !game.end && <Ring dir={game.dir} />}
          <Stock {...props} />
          <Discard {...props} />
        </div>
        {!game.end && (
          <div class="say">
            {pass ? <Button kind="main" data-can onClick={() => void play({ pass: true })}>End my turn</Button> : <Wanted {...props} />}
          </div>
        )}
        {naming !== null && <Choose card={naming} props={props} onDone={() => setWild(null)} />}
      </div>
      {game.end ? (
        <Count {...props} />
      ) : (
        game.hand.length > 0 && <Hand cards={game.hand} rows={4} throws dim={!!none} can={(card) => ofCard(card).length > 0} picked={naming !== null ? [naming] : hint?.card !== undefined ? [hint.card] : game.fresh} onTap={tap} />
      )}
    </div>
  );
}

/** Cards left, points, and what happened to them last. */
function Extra({ game, of }: Props & { of: number }) {
  const left = game.counts[of]!;
  const did = game.did[of];
  const follows = game.o.turn >= 0 && game.seats > 2 && !game.end && next(game) === of;
  return (
    <>
      <span class={`left${left === 1 && !game.end ? ' one' : ''}`} aria-label={left === 1 ? '1 card' : `${left} cards`}>
        <Part name="back" />
        {left}
      </span>
      {game.o.points > 0 && <span class="points" aria-label={`${game.scores[of]} points`}>{game.scores[of]} pts</span>}
      {did && !game.end && <span class="did">{did.act === 'draw' ? `+${did.n}` : did.act === 'skip' ? 'skip' : 'pass'}</span>}
      {follows && <span class="next">next</span>}
    </>
  );
}

function status(props: Props): string | null {
  const { game, moves } = props;
  if (game.end) {
    const { how, winners } = game.end;
    const who = winners.map((seat) => nameOf(props, seat)).join(' and ');
    return `${who} won this hand${how === 'stuck' ? ': nobody could play' : how === 'long' ? ': it went on too long' : ''}`;
  }
  if (!moves) return null;
  const plays = moves.some((move) => move.card !== undefined);
  const draws = moves.some((move) => move.draw);
  if (game.spent) return `You drew ${game.fresh.length} and miss this turn`;
  if (game.due) return plays ? `Play ${RANKS[game.o.two]}${draws ? `, or draw ${game.due}` : ''}` : draws ? `Draw ${game.due} from the pile` : 'Nothing left to draw';
  if (game.fresh.length) {
    if (!plays) return draws ? 'Not that one: draw again' : 'It does not fit';
    const fits = moves.some((move) => move.card === game.fresh.at(-1));
    if (!moves.some((move) => move.pass)) return fits ? 'It fits: play it' : 'Now play a card that fits';
    return fits ? 'It fits: play it, or keep it' : 'Play another card, or end your turn';
  }
  return plays ? null : draws ? 'Nothing fits: draw a card' : 'Nothing fits, and nothing to draw';
}

export default defineView<Seen, Move>({ View, Extra, status, hint: true, ends: 2200 });
