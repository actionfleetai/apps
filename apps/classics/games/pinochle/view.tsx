import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { cardPart, cardWords, SUITS, type Card as CardId } from '../../kit/rules/cards.ts';
import { BidPad, nameOf, Partner, Round, sideName, sideOf, Suit, Total, TrickTable, trickStatus, useSwept, type Choosing, type Column, type TrickProps } from '../../kit/engines/tricks/view.tsx';
import { Button, Card, defineView, Part, Pile } from '../../kit/web/index.ts';
import { meldIn, melds, nextMelds, points, scale, sum, type Meld } from './cards.ts';
import type { Move, Own, View as Seen } from './rules.ts';

type Props = TrickProps<Own, Move>;

const PASS = -1;
/** Reds and blacks in turn. */
const ROW = [2, 3, 1, 0];
const WORDS = ['no', 'one', 'two', 'three', 'four'];
const capital = (word: string): string => word[0]!.toUpperCase() + word.slice(1);
/** "You need", "Mabel needs". */
const does = (props: Props, seat: number, verb: string): string => `${nameOf(props, seat)} ${verb}${nameOf(props, seat) === 'You' ? '' : 's'}`;
const total = (props: Props, seat: number, of: (seat: number) => number): number => sideOf(props, seat).reduce((all, n) => all + of(n), 0);
const meldOf = (props: Props, seat: number): number => total(props, seat, (n) => sum(props.game.own.melds[n]!));
/** Card points a side has. The bidder of three knows what was put away; the others see it at the end. */
function cardsOf(props: Props, seat: number): number {
  const { game } = props;
  const away = game.phase === 'play' && seat === game.maker ? game.sure.reduce((all, one) => all + (one.seat < 0 ? points(game.o, one.card) : 0), 0) : 0;
  return total(props, seat, (n) => game.taken[n]!) + away;
}
const handing = ({ game }: Props): boolean => ['give', 'back', 'bury'].includes(game.phase);

// ---------- melds ----------

function called({ kind, of, twice }: Meld, trump: number): string {
  if (kind === 'around') return `${twice ? 'Double ' : ''}${{ 0: 'aces', 10: 'jacks', 11: 'queens', 12: 'kings' }[of]} around`.replace(/^./, (one) => one.toUpperCase());
  if (kind === 'nine') return 'Nine';
  if (kind === 'marriage') return of === trump ? 'Royal marriage' : 'Marriage';
  return capital(`${twice ? 'double ' : ''}${kind}`);
}
/** The cards of a meld, close together, and what they count. */
function Group({ meld, trump }: { meld: Meld; trump: number }) {
  const name = called(meld, trump);
  return (
    <span class="meld" role="img" aria-label={`${name}, ${meld.points}: ${meld.cards.map(cardWords).join(', ')}`}>
      <span class="fan">{meld.cards.map((card) => <Part key={card} name={cardPart(card)} />)}</span>
      <span class="meld-name">{name.replace('Royal marriage', 'Royal')} <b>{meld.points}</b></span>
    </span>
  );
}
const Groups = ({ list, trump, none }: { list: Meld[]; trump: number; none: string }) => (
  <div class="melds">{list.length ? list.map((meld) => <Group key={meld.cards.join()} meld={meld} trump={trump} />) : <span class="no-meld">{none}</span>}</div>
);

/** Everyone's melds, side by side, and what the bidder still needs. */
function Shown(props: Props) {
  const { game, moves, play, side, yourTurn, seats } = props;
  const { own, trump, maker, bids } = game;
  const needs = bids[maker]! - meldOf(props, maker);
  const all = seats.every((one) => one.you || !one.who);
  const heads = seats.map((_, seat) => seat).filter((seat) => sideOf(props, seat)[0] === seat).sort((a, b) => Number(b === side) - Number(a === side));
  const quits = moves?.find((move) => move.quit);
  return (
    <div class="shown" data-quits={!!quits || undefined}>
      <div class="shown-sides">
        {heads.map((head) => (
          <section key={head} aria-label={`Melds of ${sideName(props, head)}`}>
            <h3><span>{sideName(props, head)}</span><b>{meldOf(props, head)}</b></h3>
            {sideOf(props, head).map((seat) => (
              <div key={seat} class="shown-seat">
                {sideOf(props, head).length > 1 && <span class="whose">{nameOf(props, seat)}</span>}
                <Groups list={own.melds[seat]!} trump={trump} none="No meld" />
              </div>
            ))}
          </section>
        ))}
      </div>
      <p class="needs">{nameOf(props, maker)} bid {bids[maker]}: {needs > 0 ? `${needs} more to take in tricks` : 'one trick is enough'}</p>
      <div class="shown-keys">
        {quits && <Button data-can onClick={() => void play(quits)}>Give up, lose {bids[maker]}</Button>}
        <Button kind="main" data-can={yourTurn || undefined} disabled={!yourTurn} onClick={() => void play({ go: all ? 'all' : true })}>{yourTurn ? 'Play the hand' : 'Waiting for the others'}</Button>
      </div>
    </div>
  );
}

// ---------- the auction ----------

/** What a hand would meld with each suit as trump. */
function ByTrump({ game }: Props) {
  return (
    <div class="by-trump">
      <p>Your melds, by trump</p>
      <ul>
        {ROW.map((suit) => <li key={suit}><Suit suit={suit} label={capital(SUITS[suit]!)} /><b>{meldIn(game.hand, suit, game.o)}</b></li>)}
      </ul>
    </div>
  );
}
function Bidding(props: Props) {
  const { game, moves, play, hint, table } = props;
  const { bids, maker, o } = game;
  const all = moves!.flatMap(({ bid }) => (bid === PASS ? [] : [bid!]));
  const least = all[0] ?? 0, most = all.at(-1) ?? 0, by = scale(o);
  const [thought, setThought] = useState({ n: -1, bid: 0 });
  const bid = thought.n === table.n ? thought.bid : least;
  const to = (much: number) => setThought({ n: table.n, bid: Math.max(least, Math.min(most, much)) });
  useEffect(() => void (hint?.bid !== undefined && hint.bid !== PASS && to(hint.bid)), [hint]);
  const forced = !moves!.some((move) => move.bid === PASS);
  return (
    <div class="bidding">
      <p class="bid-so-far">
        {forced ? 'Everyone passed, so you deal and have to bid.' : maker >= 0 ? `${does(props, maker, 'bid').replace(/s$/, '')} ${bids[maker]}${sideOf(props, maker).includes(props.side) ? '. That is your partner' : ''}.` : 'Nobody has bid yet.'}
      </p>
      <ByTrump {...props} />
      {all.length > 0 && (
        <div class="stepper" role="group" aria-label="Your bid">
          <button type="button" class="bid-key" data-can={bid > least || undefined} disabled={bid <= least} aria-label={`${by} less`} onClick={() => to(bid - by)}>−</button>
          <output aria-live="polite">{bid}</output>
          <button type="button" class="bid-key" data-can={bid < most || undefined} disabled={bid >= most} aria-label={`${by} more`} onClick={() => to(bid + by)}>+</button>
          <button type="button" class="bid-key" data-can={bid < most || undefined} disabled={bid >= most} aria-label={`${5 * by} more`} onClick={() => to(bid + 5 * by)}>+{5 * by}</button>
        </div>
      )}
      <div class="shown-keys">
        {!forced && <Button class={hint?.bid === PASS ? 'hinted' : ''} data-can onClick={() => void play({ bid: PASS })}>Pass</Button>}
        {all.length > 0 && <Button kind="main" class={hint?.bid !== undefined && hint.bid !== PASS ? 'hinted' : ''} data-can onClick={() => void play({ bid })}>Bid {bid}</Button>}
      </div>
    </div>
  );
}
/** The three cards beside the hands, face down until the bidder has them. */
function Widow({ game }: Props) {
  const { own, maker, rest } = game;
  if (own.widow.length) return <div class="widow">{own.widow.map((card) => <Card key={card} card={card} gone={`seat-${maker}`} />)}</div>;
  return rest ? <div class="widow">{[0, 1, 2].map((n) => <Card key={n} card={null} name={`widow-${n}`} gone={`seat-${maker}`} />)}</div> : null;
}
/** Round the table: what everyone said, and who deals. */
function Said(props: Props & { middle?: ComponentChildren }) {
  const { game, middle } = props;
  return (
    <Round
      {...props} middle={middle}
      of={(seat) => (
        <>
          {seat === game.dealer && <Part name="dealer" class="puck" label="dealer" />}
          {game.bids[seat] !== null && <b class="said" data-pass={game.bids[seat] === PASS || undefined}>{game.bids[seat] === PASS ? 'Pass' : game.bids[seat]}</b>}
        </>
      )}
    />
  );
}
function Naming(props: Props) {
  const { game, moves, play, hint } = props;
  return (
    <BidPad title={`You bid ${game.bids[game.maker]}. What is trump?`} play={play} hint={hint} bids={ROW.map((suit) => ({ move: moves!.find((move) => move.trump === suit)!, label: capital(SUITS[suit]!), about: `meld ${meldIn(game.hand, suit, game.o)}`, suit }))}>
      {game.seats === 3 && <div class="named-widow"><p>You take these three</p><Widow {...props} game={{ ...game, own: { ...game.own, widow: game.got } }} /></div>}
    </BidPad>
  );
}

// ---------- cards that change hands ----------

function Handing(props: Props) {
  const { game, yourTurn } = props;
  const { trump, maker, bids, phase, hand, o } = game;
  const text = phase === 'give' ? 'Best for a partner: trumps that make a run, aces, and a pinochle.' : phase === 'back' ? 'Keep your melds, trumps and aces.' : 'They count for you, and nobody sees them. Keep your melds, trumps and aces.';
  if (!yourTurn) return <Said {...props} middle={<div class="tally"><Suit suit={trump} /><p>{does(props, maker, 'bid').replace(/s$/, '')} {bids[maker]}</p></div>} />;
  return (
    <div class="handing">
      <p class="bid-so-far">{does(props, maker, 'bid').replace(/s$/, '')} {bids[maker]} with <Suit suit={trump} label={SUITS[trump]} /> as trump</p>
      <Groups list={melds(hand, trump, o)} trump={trump} none="You hold no meld" />
      <p class="advice">{text}</p>
    </div>
  );
}
function choosing(props: Props): Choosing | null {
  const { game, yourTurn, turn } = props;
  if (!yourTurn || !handing(props)) return null;
  const count = game.phase === 'bury' ? 3 : (game.o.passing as number);
  const to = game.phase === 'bury' ? '' : nameOf(props, game.phase === 'give' ? game.maker : (turn[0]! + 2) % 4);
  return { count, label: game.phase === 'bury' ? 'Put three away' : `Give ${WORDS[count]} to ${to}`, move: (give) => ({ give }) };
}

// ---------- the tricks ----------

/** How the bid stands, in the middle of the table. */
function Tally(props: Props) {
  const { game, side } = props;
  const { maker, bids } = game;
  const mine = sideOf(props, maker).includes(side);
  const count = (seat: number) => meldOf(props, seat) + cardsOf(props, seat);
  const has = count(maker), bid = bids[maker]!;
  return (
    <div class="tally" role="img" aria-label={`${sideName(props, maker)}: ${has} of ${bid}.${mine ? '' : ` ${sideName(props, side)}: ${count(side)}.`}`}>
      <p>{mine && sideOf(props, maker).length > 1 ? 'Your side' : sideOf(props, maker).length > 1 ? 'Their side' : nameOf(props, maker)}</p>
      <p data-made={has >= bid || undefined}><b>{has}</b> of {bid}</p>
      {!mine && <p>{sideOf(props, side).length > 1 ? 'Your side' : 'You'} <b>{count(side)}</b></p>}
    </div>
  );
}

// ---------- two players ----------

function Stock({ game }: Props) {
  if (!game.rest) return null;
  return (
    <div class="stock">
      {game.turned >= 0 && <Card card={game.turned} />}
      {game.rest > 1 && <Pile count={game.rest - 1} spot="stock" label="Stock" counted />}
    </div>
  );
}
/** What a player has laid down and still holds. */
const laid = ({ game }: Props, seat: number): CardId[] => (game.rest ? game.sure.flatMap((one) => (one.seat === seat && one.by < 0 ? [one.card] : [])) : []);
function Across(props: Props) {
  const other = 1 - props.side;
  const cards = laid(props, other);
  return (
    <div class="across" aria-label={`On the table before ${nameOf(props, other)}`} role="group">
      {cards.length ? <span class="fan">{cards.map((card) => <Part key={card} name={cardPart(card)} label={cardWords(card)} />)}</span> : props.game.rest > 0 && <span class="no-meld">{nameOf(props, other)} has laid down nothing yet</span>}
    </div>
  );
}
function Laying(props: Props) {
  const { game, play, hint, side } = props;
  const same = (cards: CardId[]) => hint?.meld?.join() === cards.join();
  return (
    <div class="laying" role="group" aria-label="Lay down a meld">
      <p class="bid-so-far">You took it. Lay down a meld?</p>
      <div class="laying-keys">
        {nextMelds(game.hand, game.own.melds[side]!, game.trump, game.o).map((meld) => (
          <button key={meld.cards.join()} type="button" class={`meld-key${same(meld.cards) ? ' hinted' : ''}`} data-can onClick={() => void play({ meld: meld.cards })}><Group meld={meld} trump={game.trump} /></button>
        ))}
      </div>
      <Button class={same([]) ? 'hinted' : ''} data-can onClick={() => void play({ meld: [] })}>Not now</Button>
    </div>
  );
}

// ---------- the whole table ----------

/** What came of the hand, in a sentence. */
function result(props: Props): string {
  const { game } = props;
  const { maker, bids, own } = game;
  const who = sideName(props, maker);
  if (own.quit) return `${who} gave up a bid of ${bids[maker]}`;
  const made = meldOf(props, maker) + cardsOf(props, maker);
  if (!total(props, maker, (n) => game.tricks[n]!)) return `${who} bid ${bids[maker]} and took no trick`;
  return made >= bids[maker]! ? `${who} bid ${bids[maker]} and made ${made}` : `${who} bid ${bids[maker]} and made only ${made}`;
}

function View(props: Props) {
  const { game, yourTurn, side } = props;
  const { phase, own, maker, seats } = game;
  const swept = useSwept(props);
  const lost = (seat: number) => seats > 2 && !(own.quit && !sideOf(props, seat).includes(maker)) && (game.sheet.at(-1)?.[seat] ?? 0) <= 0;
  const columns: Column[] = [
    { head: 'Melds', of: (seat) => (lost(seat) && meldOf(props, seat) ? <s>{meldOf(props, seat)}</s> : meldOf(props, seat)) },
    { head: 'Tricks', of: (seat) => (lost(seat) && cardsOf(props, seat) ? <s>{cardsOf(props, seat)}</s> : cardsOf(props, seat)) },
  ];
  const middle = seats === 2 ? <Stock {...props} /> : phase === 'play' && <Tally {...props} />;
  const table = (
    <TrickTable
      {...props} columns={columns} choose={choosing(props)} middle={middle}
      note={maker >= 0 && phase === 'count' && result(props)}
      raised={seats === 2 ? laid(props, side) : handing(props) || phase === 'trump' ? game.got : []}
      {...(seats === 2 && { from: 'stock' })}
    >
      {phase === 'bid' ? (yourTurn ? <Bidding {...props} /> : <Said {...props} middle={seats === 3 && <Widow {...props} />} />)
        : phase === 'trump' ? (yourTurn ? <Naming {...props} /> : <Said {...props} middle={<Widow {...props} />} />)
        : handing(props) ? <Handing {...props} />
        : phase === 'meld' ? <Shown {...props} />
        : phase === 'draw' && yourTurn && swept === 'gone' && <Laying {...props} />}
    </TrickTable>
  );
  return seats === 2 ? <div class="two">{phase !== 'count' && <Across {...props} />}<div class="two-table">{table}</div></div> : table;
}

function Extra(props: Props & { of: number }) {
  const { game, of } = props;
  const { bids, maker, phase, own, trump, seats, scores, sheet } = game;
  const bid = bids[of], meld = sum(own.melds[of]!);
  return (
    <>
      {phase === 'bid' ? bid !== null && <span class="took">{bid === PASS ? 'pass' : `bid ${bid}`}</span> : of === maker && <span class="took" aria-label={`bid ${bid}${trump < 0 ? '' : ` with ${SUITS[trump]}`}`}>{trump >= 0 ? <Suit suit={trump} /> : <i>bid</i>} {bid}</span>}
      {(seats < 4 || of !== maker) && (meld > 0 || phase === 'play') && <span class="took" aria-label={`melds ${meld}`}><i>meld</i> {meld}</span>}
      {seats === 2 && <span class="took" aria-label={`${game.taken[of]} in tricks`}><i>tricks</i> {game.taken[of]}</span>}
      {seats < 4 && sheet.length > 0 && <Total points={scores[of]!} />}
      <Partner {...props} />
    </>
  );
}

function status(props: Props): string | null {
  const { game, moves, yourTurn, turn } = props;
  const { phase, trick, hand, trump } = game;
  const who = turn.length ? nameOf(props, turn[0]!) : '';
  if (phase === 'bid') return yourTurn ? 'Your bid' : `${who} is bidding`;
  if (phase === 'trump') return yourTurn ? 'Name the trump' : `${who} names the trump`;
  if (phase === 'give') return yourTurn ? `Choose ${WORDS[game.o.passing]} cards for ${nameOf(props, game.maker)}` : `${who} hands over ${WORDS[game.o.passing]} cards`;
  if (phase === 'back') return yourTurn ? `Choose ${WORDS[game.o.passing]} cards to give back` : `${who} gives ${WORDS[game.o.passing]} cards back`;
  if (phase === 'bury') return yourTurn ? 'Choose three cards to put away' : `${who} puts three cards away`;
  if (phase === 'meld') return yourTurn ? 'The melds' : 'Waiting for the others';
  if (phase === 'draw') return yourTurn ? 'Lay down a meld, or not' : `${who} may lay down a meld`;
  if (phase === 'play' && yourTurn && game.rest && game.seats === 2) return trick && trick.won < 0 ? 'Play any card' : trick ? 'You took it. Lead any card' : 'Lead any card';
  if (phase === 'play' && yourTurn && trick && trick.won < 0 && moves!.length < hand.length) {
    const can = moves!.map((move) => Math.floor((move.card! % 64) / 13));
    if (can.every((suit) => suit === trump) && trick.led !== trump) return `No ${SUITS[trick.led]}: play a trump`;
    if (hand.filter((card) => Math.floor((card % 64) / 13) === trick.led).length > can.length) return `Follow with ${SUITS[trick.led]}, and beat it`;
  }
  return trickStatus(props);
}

export default defineView<Seen, Move>({ View, Extra, status, hint: true, ends: 4600 });
