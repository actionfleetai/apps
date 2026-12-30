import { BidPad, nameOf, Partner, Round, sideName, sideOf, TrickTable, trickStatus, type TrickProps } from '../../kit/engines/tricks/view.tsx';
import { cardName, cardOf, isJoker, JACK, SUITS, suit } from '../../kit/rules/cards.ts';
import { Card, defineView, Part } from '../../kit/web/index.ts';
import type { Mark, Move, Own, View as Seen } from './rules.ts';

type Props = TrickProps<Own, Move>;

const PASS = -1;
const LABEL: Record<Mark['of'], string> = { high: 'High', low: 'Low', jack: 'Jack', off: 'Off jack', joker: 'Joker', game: 'Game' };
/** What a card counts towards game: ace, 2 … king. */
const PIPS = [4, 0, 0, 0, 0, 0, 0, 0, 0, 10, 1, 2, 3];
const pips = (card: number): number => (isJoker(card) ? 0 : PIPS[card % 13]!);

/** Whose a point is: with partners it is the side's. */
const owner = (props: Props, seat: number): string => (!props.game.o.partners ? nameOf(props, seat) : sideOf(props, seat).includes(props.side) ? 'You' : 'They');
const countOf = (props: Props, seat: number): number => sideOf(props, seat).reduce((sum, n) => sum + props.game.taken[n]!, 0);
/** The card points of each player or side, the most first. */
const counts = (props: Props): number[] => props.seats.flatMap((_, seat) => (sideOf(props, seat)[0] === seat ? [countOf(props, seat)] : [])).sort((a, b) => b - a);

/** What there is to win, while nobody has made trump: what to bid on. */
function Prizes({ game: { o } }: Props) {
  const all: [Mark['of'], string][] = [
    ['high', 'highest trump'], ['low', o.low === 'held' ? 'lowest trump' : 'take the lowest trump'], ['jack', 'take the trump jack'],
    ...(o.off ? [['off', 'take it']] as [Mark['of'], string][] : []), ...Array.from({ length: o.jokers }, (): [Mark['of'], string] => ['joker', 'take it']), ['game', 'most card points'],
  ];
  const many = all.length > 4;
  return (
    <>
      <p class="prizes">Up to {all.length} points in a hand</p>
      <ul class="standing" data-prizes data-many={many || undefined} aria-label="The points of a hand">
        {all.map(([of, text], n) => (
          <li key={n}>
            <span class="point-name"><Part name={`point-${of}`} />{!many && LABEL[of]}</span>
            <span class="point-text">{many ? LABEL[of] : text}{many && <span class="heard">: {text}</span>}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** The points of this hand as they stand: which card each is for, and who has it now. */
function Standing(props: Props) {
  const { marks } = props.game.own;
  if (props.game.trump < 0) return <Prizes {...props} />;
  return (
    <ul class="standing" data-many={marks.length > 4 || undefined} aria-label="The points of this hand so far">
      {marks.map((mark, n) => {
        const lead = counts(props)[0]!;
        const what = mark.of === 'game' ? (lead || '') : mark.of === 'joker' ? '' : cardName(mark.card);
        const who = mark.seat >= 0 ? owner(props, mark.seat) : mark.of === 'game' ? (lead ? 'even' : 'no one') : mark.from >= 0 ? 'in play' : props.game.hand.includes(mark.card) ? 'in hand' : 'unseen';
        const few = marks.length <= 4;
        return (
          <li key={n} data-has={mark.seat >= 0 || undefined} data-mine={(mark.seat >= 0 && sideOf(props, mark.seat).includes(props.side)) || undefined}>
            <span class="point-name"><Part name={`point-${mark.of}`} /><span class={few ? undefined : 'heard'}>{LABEL[mark.of]}</span></span>
            <span class="point-text" key={`${what} ${who}`}>
              <b class={few ? undefined : 'heard'}>{what}</b> {few || (who !== 'unseen' && who !== 'no one') ? who : <><span aria-hidden="true">–</span><span class="heard">{who}</span></>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Why somebody has the point, or nobody. */
function because(props: Props, mark: Mark): string {
  const { game } = props;
  if (mark.of === 'game') {
    const [first = 0, second = 0] = counts(props);
    const what = game.own.marks.length > 4 ? '' : ' in card points';
    return mark.seat >= 0 ? `${first} to ${second}${what}` : `${first} each${what}`;
  }
  if (mark.from < 0) return 'was not dealt';
  if (mark.of === 'high') return 'highest trump';
  if (mark.of === 'low' && game.o.low === 'held') return 'lowest trump';
  return sideOf(props, mark.seat).includes(mark.from) ? 'kept it' : `won from ${nameOf(props, mark.from) === 'You' ? 'you' : nameOf(props, mark.from)}`;
}

/** The end of a hand: whether the bid was made, and each point with the cards that won it. */
function Told(props: Props) {
  const { game } = props;
  const { maker, own } = game;
  const bid = game.bids[maker]!;
  const mine = sideOf(props, maker);
  const made = own.marks.filter((mark) => mine.includes(mark.seat)).length;
  return (
    <div class="told">
      <p data-made={made >= bid || undefined}>
        {sideName(props, maker)} bid {bid} and made {made}{made < bid && `: set, minus ${bid}`}
      </p>
      <ul class="points" data-many={own.marks.length > 4 || undefined}>
        {own.marks.map((mark, n) => {
          const nobody = mark.seat < 0;
          // The cards that did most for whoever has game.
          const cards = mark.of !== 'game' ? [mark.card] : nobody ? [] : sideOf(props, mark.seat).flatMap((seat) => game.piles[seat]!).filter(pips).sort((a, b) => pips(b) - pips(a) || a - b).slice(0, 3);
          return (
            <li key={n} data-nobody={nobody || undefined}>
              <span class="point-name"><Part name={`point-${mark.of}`} />{LABEL[mark.of]}</span>
              <span class="point-cards" data-count={cards.length}>
                {cards.length ? cards.map((card) => <Card key={card} card={card} dim={nobody} />) : <Part name="point-game" />}
              </span>
              <span class="point-why">
                <b>{nobody ? 'No one' : owner(props, mark.seat)}</b>
                <small>{because(props, mark)}</small>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function View(props: Props) {
  const { game, moves, play, hint } = props;
  const { o, own, trump, bids, maker, phase } = game;
  const everyone = bids.filter((bid) => bid === null).length === 1 && maker < 0;
  return (
    <TrickTable
      {...props}
      note={<Told {...props} />}
      marks={trump < 0 ? [] : [52, 53, ...(o.off ? [cardOf(3 - trump, JACK)] : [])]}
      corner={<Standing {...props} />}
      columns={[
        { head: 'Bid', of: (seat) => (sideOf(props, seat).includes(maker) ? bids[maker] : '') },
        {
          head: 'Won',
          of(seat) {
            const won = own.marks.filter((mark) => sideOf(props, seat).includes(mark.seat));
            return <span class="won" role="img" aria-label={won.map((mark) => LABEL[mark.of]).join(', ') || 'nothing'}>{won.map((mark) => <Part key={mark.of + mark.card} name={`point-${mark.of}`} />)}</span>;
          },
        },
      ]}
    >
      {phase === 'bid' && (moves ? (
        <BidPad title="How many points will you make?" play={play} hint={hint} bids={moves.map((move) => ({ move, label: move.bid === PASS ? 'Pass' : String(move.bid) }))}>
          <p class="bid-so-far">
            {maker >= 0 ? `${nameOf(props, maker)} bid ${bids[maker]}. Say more, or pass.`
              : everyone && moves[0]!.bid !== PASS ? 'Everyone passed, so the dealer has to bid.'
              : own.again && bids.every((bid) => bid === null) ? 'Everyone passed, so these are new cards.'
              : bids.every((bid) => bid === null) ? 'You are first to bid.' : 'Nobody has bid yet.'}
          </p>
        </BidPad>
      ) : (
        <Round {...props} of={(seat) => bids[seat] !== null && <b class="said" data-pass={bids[seat] === PASS || undefined}>{bids[seat] === PASS ? 'pass' : bids[seat]}</b>} />
      ))}
    </TrickTable>
  );
}

function Extra(props: Props & { of: number }) {
  const { game, of } = props;
  const { phase, bids, maker, dealer, scores, o } = game;
  const bid = bids[of];
  return (
    <>
      <span class="total" aria-label={`${scores[of]} of ${o.target} points`}>{String(scores[of]).replace('-', '−')}<small>/{o.target}</small></span>
      {phase === 'bid' ? bid !== null && <span class="bid-said">{bid === PASS ? 'pass' : `bid ${bid}`}</span> : maker === of && <span class="bid-said" data-maker>bid {bid}</span>}
      {dealer === of && <Part name="dealer" label="Dealer" class="dealer" />}
      <Partner {...props} />
    </>
  );
}

function status(props: Props): string | null {
  const { game, yourTurn, turn, moves } = props;
  const { phase, trump, trick, hand, maker } = game;
  if (phase === 'bid') return yourTurn ? 'Your bid' : `${nameOf(props, turn[0]!)} is bidding`;
  if (phase === 'play' && trump < 0) return yourTurn ? 'Lead a card: its suit is trump' : `${nameOf(props, maker)} makes trump`;
  // Trump may always be played.
  if (yourTurn && phase === 'play' && trick && trick.won < 0 && trick.led !== trump && moves!.length < hand.length) {
    return moves!.some((move) => isJoker(move.card!) || suit(move.card!) !== trick.led) ? `Follow with ${SUITS[trick.led]}, or trump` : `Follow with ${SUITS[trick.led]}`;
  }
  return trickStatus(props);
}

export default defineView<Seen, Move>({ View, Extra, status, hint: true, ends: 4200 });
