import { cardOf, CLUBS, DIAMONDS, HEARTS, SPADES, SUITS, suit } from '../../kit/rules/cards.ts';
import { BidPad, nameOf, Partner, Round, sideName, sideOf, Suit, TrickTable, trickStatus, type Column, type TrickProps } from '../../kit/engines/tricks/view.tsx';
import { defineView, Part } from '../../kit/web/index.ts';
import { inAll, NONE, ORDER, points } from './cards.ts';
import type { Move, Own, View as Seen } from './rules.ts';

type Props = TrickProps<Own, Move>;

const PASS = -1;
const LETTERS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const capital = (word: string): string => word[0]!.toUpperCase() + word.slice(1);
const several = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;
const tookOf = (props: Props, seat: number): number => sideOf(props, seat).reduce((sum, n) => sum + props.game.taken[n]!, 0);
/** Your partner plays a single hand. */
const sitsOut = ({ game, side }: Props): boolean => game.own.alone >= 0 && game.own.alone !== side && game.sides[game.own.alone] === game.sides[side];

/** The order of the cards, low to high as you hold them, and what each counts. */
const Ranks = () => (
  <ol class="ranks" aria-label="The cards from low to high, and what they count">
    {[...ORDER].reverse().map((rank) => {
      const counts = points(cardOf(HEARTS, rank));
      return (
        <li key={rank} data-counts={counts || undefined}>
          <b>{LETTERS[rank]}</b>
          <i aria-hidden="true">{Array.from({ length: counts }, (_, n) => <s key={n} />)}</i>
          <span class="heard">{counts ? several(counts, 'point') : 'no points'}</span>
        </li>
      );
    })}
  </ol>
);

/** How far the bidders are with their bid: their points from the left, the others' from the right, and the line they have to reach. */
function Race(props: Props) {
  const { game } = props;
  const { own, maker, o } = game;
  const all = inAll(o);
  const other = (maker + 1) % game.seats;
  const took = tookOf(props, maker), stopped = tookOf(props, other);
  return (
    <div class="race" style={{ '--took': took / all, '--stopped': stopped / all, '--need': own.need / all }}>
      <p>
        <span>{sideName(props, maker)} <b>{took}</b> of <b>{own.need}</b>{took >= own.need ? <b class="made"> made</b> : stopped > all - own.need ? <b class="missed"> too few left</b> : own.pair >= 0 && ' with a pair'}</span>
        <span>{sideName(props, other)} <b>{stopped}</b></span>
      </p>
      <div class="race-bar" role="img" aria-label={`${took} of ${own.need} points. The other side has ${stopped}`}><i /><i /><u /></div>
    </div>
  );
}

/** What there is to do besides playing a card: ask for the trump, or show the royal pair. */
function Aside({ game, moves, play, hint }: Props) {
  const move = moves?.find((one) => one.ask || one.pair);
  if (!move) return null;
  return (
    <button type="button" class={`aside${hint?.ask || hint?.pair ? ' hinted' : ''}`} data-can onClick={() => void play(move)}>
      <Part name={move.ask ? 'trump-hidden' : `trump-${SUITS[game.trump]}`} />
      {move.ask ? 'Ask for trump' : 'Show the pair'}
    </button>
  );
}

/** What lies between the cards: the trump, hidden or shown, or what you may do about it. */
function Middle(props: Props) {
  const { game, moves } = props;
  const { chosen, alone, stake, asker } = game.own;
  if (moves?.some((move) => move.ask || move.pair)) return <Aside {...props} />;
  if (alone >= 0) return <p class="trump-says">{nameOf(props, alone)} alone,<br />no trump</p>;
  const shown = game.trump >= 0;
  return (
    <div class="trump" data-shown={shown || undefined}>
      <Part key={String(shown)} name={shown ? `trump-${SUITS[game.trump]}` : 'trump-hidden'} label={shown ? `${capital(SUITS[game.trump]!)} are trump` : 'the trump is hidden'} />
      {!shown && chosen >= 0 && <p class="trump-says"><Suit suit={chosen} label={SUITS[chosen]!} />only you know</p>}
      {stake > 1 && <p class="trump-says">for {stake} game points</p>}
      {asker >= 0 && <p class="trump-says">{nameOf(props, asker)} asked</p>}
    </div>
  );
}

/** The same in the line at the top, where a low screen has no room between the cards. */
function InBar(props: Props) {
  const { game, moves } = props;
  const { chosen, alone, stake } = game.own;
  if (moves?.some((move) => move.ask || move.pair)) return <span class="in-bar"><Aside {...props} /></span>;
  if (alone >= 0) return <span class="in-bar">{nameOf(props, alone)} alone</span>;
  return (
    <span class="in-bar">
      {game.trump < 0 && <Part name="trump-hidden" />}
      {game.trump < 0 && (chosen >= 0 ? <Suit suit={chosen} label={`${SUITS[chosen]}, and only you know`} /> : 'hidden')}
      {stake > 1 && <b role="img" aria-label={`for ${stake} game points`}>×{stake}</b>}
    </span>
  );
}

/** Before play: what everyone has bid, and what you can say now. */
function Before(props: Props) {
  const { game, moves, play, hint, yourTurn, side } = props;
  const { phase, bids, maker, own, hand } = game;
  const mine = yourTurn ? moves : null;
  let pad = null;
  if (mine && phase === 'bid') {
    const pass = mine.some((move) => move.bid === PASS);
    pad = <BidPad title={!pass ? 'All others passed, so you have to bid 16' : maker < 0 ? 'How many points will your side take?' : `More than ${bids[maker]} points, or pass?`} play={play} hint={hint} bids={[...mine.filter((move) => move.bid !== PASS), ...mine.filter((move) => move.bid === PASS)].map((move) => ({ move, label: move.bid === PASS ? 'Pass' : String(move.bid) }))} />;
  } else if (mine && phase === 'trump') {
    pad = <BidPad<Move> title="Which suit is the trump? Only you will know" play={play} hint={hint} bids={[SPADES, HEARTS, CLUBS, DIAMONDS].map((one) => ({ move: { trump: one }, label: capital(SUITS[one]!), about: `you have ${hand.filter((card) => suit(card) === one).length}`, suit: one }))} />;
  } else if (mine && phase === 'double') {
    const again = own.stake > 1;
    pad = <BidPad title={again ? `They doubled. Will your side take ${own.need}?` : `${sideName(props, maker)} need ${own.need} points. Do you doubt it?`} play={play} hint={hint} bids={[{ move: { double: false }, label: 'Leave it', about: `for ${several(own.stake, 'game point')}` }, { move: { double: true }, label: again ? 'Double again' : 'Double', about: `for ${own.stake * 2} game points` }]} />;
  } else if (mine && phase === 'alone') {
    pad = <BidPad title="Can you take all eight tricks alone, without a trump?" play={play} hint={hint} bids={[{ move: { alone: false }, label: 'Play together', about: 'the usual way' }, { move: { alone: true }, label: 'Single hand', about: 'win or lose 3' }]} />;
  }
  const said = (seat: number) => bids[seat] !== null && <b class="said" data-best={seat === maker || undefined}>{bids[seat] === PASS ? 'Pass' : bids[seat]}</b>;
  // While you choose, the buttons need the room.
  if (pad) {
    return (
      <div class="before">
        <div class="sayings">
          {[1, 2, 3].map((k) => (side + k) % game.seats).map((seat) => <p key={seat}><span>{nameOf(props, seat)}</span>{said(seat) || <b class="said">–</b>}</p>)}
        </div>
        {pad}
      </div>
    );
  }
  return (
    <div class="before">
      <Round {...props} of={said} middle={own.chosen !== NONE ? <Middle {...props} moves={null} /> : <p class="trump-says">{maker >= 0 ? <>Highest bid<br /><b>{bids[maker]}</b></> : <>Bids from<br /><b>16</b></>}</p>} />
    </div>
  );
}

/** The game points of a side, from six below nothing to six above. */
function Sixes({ score, target }: { score: number; target: number }) {
  return (
    <span class="sixes" role="img" aria-label={`${several(score, 'game point')} of ${target}`} data-under={score < 0 || undefined}>
      {Array.from({ length: target }, (_, n) => <i key={n} data-on={n < Math.abs(score) || undefined} />)}
    </span>
  );
}

/** What came of the hand, in a sentence. */
function result(props: Props): string {
  const { game } = props;
  const { own, maker, bids, tricks } = game;
  if (own.alone >= 0) return `${nameOf(props, own.alone)} played alone and ${tricks[own.alone] === 8 ? 'took every trick' : 'lost a trick'}`;
  const took = tookOf(props, maker), who = sideName(props, maker);
  if (game.trump < 0) return `Nobody asked for the trump, ${SUITS[own.chosen]}. The hand does not count`;
  return `${who} took ${took} and needed ${own.need}${own.need === bids[maker] ? '' : ' after a royal pair'}`;
}

function View(props: Props) {
  const { game } = props;
  const { phase, own, maker, o } = game;
  const playing = phase === 'play';
  const columns: Column[] = [{ head: 'Needed', of: (seat) => (own.alone >= 0 || game.sides[seat] !== game.sides[maker] ? '–' : own.need) }, { head: 'Took', of: (seat) => tookOf(props, seat) }];
  return (
    <div class="nines">
      {playing && own.alone < 0 && <Race {...props} />}
      <TrickTable
        {...props} columns={columns} middle={<Middle {...props} />} corner={playing && <InBar {...props} />}
        note={phase === 'count' && (
          <>
            <p>{result(props)}</p>
            {o.target > 1 && (
              <div class="standing">
                {[props.side, (props.side + 1) % game.seats].map((seat) => <p key={seat}><span>{sideName(props, seat)}</span><Sixes score={game.scores[seat]!} target={o.target} /></p>)}
              </div>
            )}
          </>
        )}
      >
        {!playing && phase !== 'count' && <Before {...props} />}
      </TrickTable>
      {phase !== 'count' && <Ranks />}
    </div>
  );
}

function Extra(props: Props & { of: number }) {
  const { game, of } = props;
  const bid = game.bids[of];
  return (
    <>
      {game.maker === of && game.phase !== 'bid' ? <span class="bidder">bid {bid}</span> : game.dealer === of && <span class="deals">dealer</span>}
      <Partner {...props} />
    </>
  );
}

function status(props: Props): string | null {
  const { game, yourTurn, turn, moves } = props;
  const { phase, trick, trump, own, hand } = game;
  const who = turn.length ? nameOf(props, turn[0]!) : '';
  if (phase === 'bid') return yourTurn ? (moves!.length === 1 && moves![0]!.bid !== PASS ? 'You have to bid' : 'Bid, or pass') : `${who} is thinking about a bid`;
  if (phase === 'trump') return yourTurn ? 'Choose the trump' : `${who} hides a trump`;
  if (phase === 'double') return yourTurn ? 'Double, or leave it' : `${who} may double`;
  if (phase === 'alone') return yourTurn ? 'Together, or alone' : `${who} may play alone`;
  if (phase === 'play' && sitsOut(props)) return `${nameOf(props, own.alone)} plays alone. You sit this hand out`;
  if (yourTurn && moves!.some((move) => move.pair)) return 'Show the royal pair, or play a card';
  if (phase === 'play' && yourTurn && trick && trick.won < 0) {
    const none = !hand.some((card) => suit(card) === trick.led);
    const cards = moves!.filter((move) => move.card !== undefined).length;
    if (own.asker === props.side) return cards < hand.length || hand.every((card) => suit(card) === trump) ? `${capital(SUITS[trump]!)}: now play one` : `${capital(SUITS[trump]!)}, and you have none: play any card`;
    if (none) return moves!.some((move) => move.ask) ? `No ${SUITS[trick.led]}: any card, or ask` : `No ${SUITS[trick.led]}: play any card`;
  }
  return trickStatus(props);
}

export default defineView<Seen, Move>({ View, Extra, status, hint: true, ends: 3200 });
