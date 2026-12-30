import { useEffect, useState } from 'preact/hooks';
import { CLUBS, cardOf, cardWords, DIAMONDS, HEARTS, isJoker, JACK, SPADES, SUITS, type Card as CardId } from '../../kit/rules/cards.ts';
import { BidPad, nameOf, Partner, sideName, sideOf, Suit, TrickTable, trickStatus, type Column, type TrickProps } from '../../kit/engines/tricks/view.tsx';
import { Card, defineView, Part } from '../../kit/web/index.ts';
import { inDisguise, isLeft, suitAs, twin } from './bowers.ts';
import type { Move, Own, View as Seen } from './rules.ts';

type Props = TrickProps<Own, Move>;

const PASS = -1, JOKER = 52;
const marker = (suit: number): string => `trump-${SUITS[suit]}`;
const capital = (word: string): string => word[0]!.toUpperCase() + word.slice(1);
const tricksOf = (props: Props, seat: number): number => sideOf(props, seat).reduce((sum, n) => sum + props.game.tricks[n]!, 0);
/** Whose cards these are. On one device that is whoever plays now, and not the seat drawn nearest. */
const holderOf = ({ seat, side }: Props): number => seat ?? side;
/** Your partner made trump and plays without you. */
const sitsOut = ({ game, seat }: Props): boolean => seat !== null && game.own.alone && game.maker === (seat + 2) % 4;

/** The four markers, to choose a suit by. One may be turned down. */
function Suits({ on, off, choose }: { on: number; off: number; choose(suit: number): void }) {
  return (
    <div class="suits" role="group" aria-label="Suits">
      {[HEARTS, SPADES, DIAMONDS, CLUBS].map((suit) => (
        <button key={suit} type="button" class="suit-key" aria-pressed={suit === on} disabled={suit === off} data-can={suit !== off || undefined} data-place={capital(SUITS[suit]!)} aria-label={`${capital(SUITS[suit]!)}${suit === off ? ', turned down' : ''}`} onClick={() => choose(suit)}>
          <Part name={marker(suit)} />
        </button>
      ))}
    </div>
  );
}

/** Every trump, the best first: two of them are jacks, and one of those is of another suit. */
function Ranks({ game }: { game: Seen }) {
  const { trump, o } = game;
  return (
    <div class="ranks">
      <p>Trumps, the best first</p>
      <ol>
        {o.joker && <li>Joker</li>}
        {[trump, twin(trump)].map((suit) => <li key={suit} aria-label={cardWords(cardOf(suit, JACK))}>J<Suit suit={suit} /></li>)}
        {['A', 'K', 'Q', '10', '9', ...(o.pack === 32 ? ['8', '7'] : [])].map((rank) => <li key={rank}>{rank}</li>)}
      </ol>
    </div>
  );
}

/** What nobody else may see: how many cards a player holds, from the back. */
function Fan({ count }: { count: number }) {
  return <span class="fan" aria-hidden="true">{Array.from({ length: count }, (_, n) => <Part key={n} name="back" style={{ '--n': n - (count - 1) / 2 }} />)}</span>;
}

/** While the dealer puts a card away: what was made trump, and by whom. */
function Made({ look, ...props }: Props & { look: number }) {
  const { game } = props;
  return (
    <div class="chosen">
      <Part name={marker(look)} />
      <p>{nameOf(props, game.maker)} made {SUITS[look]} trump{game.own.alone && ', to play alone'}</p>
      <Ranks game={game} />
    </div>
  );
}

/** Before play: the card in the middle, what everyone said, and what you can say. */
function Making({ look, choose, ...props }: Props & { look: number; choose(suit: number): void }) {
  const { game, moves, play, hint, side, yourTurn } = props;
  const { phase, bids, dealer, turned, own } = game;
  const holder = holderOf(props);
  const mine = yourTurn && moves;
  const down = phase === 'call';
  const makes = moves?.filter((move) => move.trump === (down ? look : own.up)) ?? [];
  const trumps = game.hand.filter((card) => suitAs(card, look) === look).length;
  const mate = dealer === (holder + 2) % 4;
  /** A name is not broken in two at the end of a line. */
  const taker = nameOf(props, dealer).replaceAll(' ', '\u00a0');
  const title = phase === 'name' ? 'You have not seen your cards. Which suit does the joker stand for?'
    : down ? (look < 0 ? `${capital(SUITS[own.up]!)} were turned down. Another suit?` : `With ${SUITS[look]} you would have ${trumps || 'no'} ${trumps === 1 ? 'trump' : 'trumps'}`)
      : `Shall ${SUITS[own.up]} be trump? ${dealer === holder ? 'You would get this card' : `${taker}, ${mate ? 'your partner' : 'on the other side'}, would get this card`}`;
  const suits = mine && phase !== 'order' && <Suits on={look} off={own.up} choose={(suit) => (down ? choose(suit) : void play({ up: suit }))} />;
  return (
    <div class="making">
      <div class="holding">
        {[1, 2, 3].map((k) => {
          const seat = (side + k) % 4;
          return (
            <div key={k} class="holds" data-at={k} data-on={props.turn.includes(seat) || undefined}>
              <span class="who">{nameOf(props, seat)}</span>
              <Fan count={game.counts[seat]!} />
              {seat === dealer && <Part name="dealer" class="puck" label="dealer" />}
              {bids[seat] === PASS && <b class="said">Pass</b>}
            </div>
          );
        })}
        <div class="turned">
          {[2, 1].map((n) => <Part key={n} name="back" class="under" style={{ translate: `${n * 2}px ${n * 2.5}px` }} />)}
          <Card card={down ? null : turned} name={`card-${turned}`} label={down ? 'the card is turned down' : `turned up: ${cardWords(turned)}`} from={`seat-${dealer}`} gone={`seat-${dealer}`} />
        </div>
        {bids[side] === PASS && <div class="holds" data-at={0}><b class="said">Pass</b></div>}
      </div>
      {mine && (
        <BidPad
          title={title} play={play} hint={hint}
          bids={[
            ...moves.filter((move) => move.bid === PASS).map((move) => ({ move, label: 'Pass' })),
            ...makes.map((move) => (move.alone ? { move, label: 'Go alone' } : { move, label: down ? 'Make it trump' : dealer === holder ? 'Take it up' : 'Order it up' })),
          ]}
        >
          {suits}
        </BidPad>
      )}
    </div>
  );
}

/** What came of the hand, in a few words. */
function result(props: Props): string {
  const { game } = props;
  const { maker, own, tricks } = game;
  const made = tricksOf(props, maker);
  const who = own.alone ? nameOf(props, maker) : sideName(props, maker);
  const took = made === 0 ? 'no tricks' : made === 1 ? 'one trick' : 'two tricks';
  if (made < 3) return `Euchred: ${who} made ${SUITS[game.trump]} trump, and took ${took}`;
  return `${who} made ${SUITS[game.trump]} trump, and took ${made === 5 ? 'every trick' : made === 4 ? 'four tricks' : 'three tricks'}${own.alone ? ' alone' : ''}`;
}

function View(props: Props) {
  const { game, hint, side, table, yourTurn } = props;
  const { phase, trump, maker, own, turned } = game;
  /** In the second round: the suit you are thinking of. */
  const [thought, setThought] = useState({ n: -1, suit: -1 });
  useEffect(() => void (phase === 'call' && hint?.trump !== undefined && setThought({ n: table.n, suit: hint.trump })), [hint]);
  const look = trump >= 0 ? trump : phase === 'call' ? (thought.n === table.n ? thought.suit : -1) : own.up;
  const making = phase === 'name' || phase === 'order' || phase === 'call';
  const shown: CardId[] = [...game.hand, ...(game.trick?.cards ?? []), ...(game.last?.cards ?? []), ...(isJoker(turned) ? [turned] : [])];
  const columns: Column[] = [{ head: 'Tricks', of: (seat) => tricksOf(props, seat) }];
  const first = game.tricks.every((n) => n === 0);
  const ours = tricksOf(props, holderOf(props)), theirs = tricksOf(props, (holderOf(props) + 1) % 4);
  return (
    <div class="euchre" data-trump-suit={look >= 0 ? SUITS[look] : undefined}>
      <TrickTable
        {...props} columns={columns} note={phase === 'count' && <>{result(props)}{!props.over && <small>The first side with {game.o.target} points wins</small>}</>}
        marks={shown.filter((card) => inDisguise(card, look))}
        raised={making && look >= 0 ? game.hand.filter((card) => suitAs(card, look) === look) : []}
        choose={phase === 'discard' && yourTurn ? { count: 1, label: 'Put it away', can: (card) => card !== turned, move: (give) => ({ give }) } : null}
        corner={phase === 'play' && <span class="race" aria-label={`Tricks: ${ours} for you, ${theirs} for them`}>Tricks <b>{ours}–{theirs}</b></span>}
        middle={trump >= 0 && (
          <div class="made">
            <Part name={marker(trump)} label={`${capital(SUITS[trump]!)} are trump`} />
            <p><b>Trump</b><br />by {nameOf(props, maker) === 'You' ? 'you' : nameOf(props, maker)}{own.alone && <><br />alone</>}</p>
          </div>
        )}
        before={(seat) => (seat === side && trump >= 0 && first && !sitsOut(props) ? <Ranks game={game} /> : null)}
      >
        {phase === 'discard' ? <Made {...props} look={trump} /> : making && <Making {...props} look={look} choose={(suit) => setThought({ n: table.n, suit })} />}
      </TrickTable>
    </div>
  );
}

function Extra(props: Props & { of: number }) {
  return (
    <>
      <Partner {...props} side={holderOf(props)} />
      {props.game.dealer === props.of && <Part name="dealer" class="deals" label="dealer" />}
    </>
  );
}

function status(props: Props): string | null {
  const { game, moves, yourTurn, turn } = props;
  const { phase, trick, trump, turned, hand } = game;
  const who = turn.length ? nameOf(props, turn[0]!) : '';
  if (phase === 'name') return yourTurn ? 'Name a suit for the joker' : `${who} names a suit for the joker`;
  if (phase === 'order') return yourTurn ? `${game.dealer === holderOf(props) ? 'Take' : 'Order'} it up, or pass` : `${who} ${game.own.thrown && game.bids.every((bid) => bid === null) ? 'begins: nobody made trump, so new cards' : 'is thinking'}`;
  if (phase === 'call') return yourTurn ? (moves!.some((move) => move.bid === PASS) ? 'Choose a trump, or pass' : 'You must choose a trump') : `${who} may make another suit trump`;
  if (phase === 'discard') return yourTurn ? 'Choose a card to put away' : `${who} puts a card away`;
  if (phase === 'play' && !(trick && trick.won >= 0)) {
    if (sitsOut(props)) return `${nameOf(props, game.maker)} plays alone. You sit this hand out`;
    const left = hand.find((card) => isLeft(card, trump));
    if (yourTurn && trick && left !== undefined) {
      const can = moves!.some((move) => move.card === left);
      if (trick.led === trump && can) return `Follow with ${SUITS[trump]}. The ${cardWords(left)} is one of them`;
      if (trick.led === twin(trump) && !can) return `Follow with ${SUITS[trick.led]}. Your jack is a trump`;
    }
    if (yourTurn && trick && moves!.length === hand.length && !hand.some((card) => suitAs(card, trump) === trick.led)) return `No ${SUITS[trick.led]}: play any card`;
  }
  return turned >= 0 ? trickStatus(props) : null;
}

export default defineView<Seen, Move>({ View, Extra, status, hint: true, ends: 3200 });
