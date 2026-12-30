import { HEARTS, suit, SUITS } from '../../kit/rules/cards.ts';
import { nameOf, Round, Total, TrickTable, trickStatus, type Column, type TrickProps } from '../../kit/engines/tricks/view.tsx';
import { Card, defineView, Part } from '../../kit/web/index.ts';
import type { Move, Own, View as Seen } from './rules.ts';

type Props = TrickProps<Own, Move>;

const QUEEN_OF_SPADES = 50, JACK_OF_DIAMONDS = 23;
const has = (game: Seen, seat: number, card: number) => game.piles[seat]!.includes(card);
/** Whose cards are shown. On one device that is whoever plays now, and not the seat drawn nearest. */
const holder = ({ seat, side }: Props) => seat ?? side;
/** Whoever gets their three cards, and whoever gave them theirs. */
const next = (props: Props) => (holder(props) + props.game.own.to) % props.game.seats;
const giver = (props: Props) => (holder(props) - props.game.own.to + props.game.seats) % props.game.seats;

/** Whole until a heart was played. */
function Heart({ game }: Props) {
  const broken = [...game.piles.flat(), ...(game.trick?.cards ?? [])].some((card) => suit(card) === HEARTS);
  return <Part key={String(broken)} name={broken ? 'heart-broken' : 'heart'} class={broken ? 'heart broken' : 'heart'} label={broken ? 'Hearts are broken: they may be led' : 'Hearts are not broken yet'} />;
}

/** The way the cards go, at the place of whoever passes them: to where the next player sits. */
function Way(props: Props) {
  const { side, game } = props;
  const [from, to] = [holder(props), next(props)].map((seat) => ((seat - side + game.seats) / game.seats) * 2 * Math.PI) as [number, number];
  const angle = (Math.atan2(Math.sin(from) - Math.sin(to), Math.cos(from) - Math.cos(to)) * 180) / Math.PI;
  return (
    <svg class="way" viewBox="0 0 48 48" style={{ rotate: `${Math.round(angle)}deg` }} aria-hidden="true">
      <path d="M24 43V7M10 20 24 6l14 14" />
    </svg>
  );
}

function View(props: Props) {
  const { game } = props;
  const { o, own } = game;
  const passing = game.phase === 'pass';
  const mine = passing ? game.given[holder(props)] : null;
  // What you were handed stands out until the first trick is over.
  const fresh = !passing && !game.last && !(game.trick && game.trick.won >= 0) ? game.got.filter((card) => game.hand.includes(card)) : [];
  const columns: Column[] = [
    { head: 'Hearts', of: (seat) => game.piles[seat]!.filter((card) => suit(card) === HEARTS).length },
    { head: 'Q♠', of: (seat) => (has(game, seat, QUEEN_OF_SPADES) ? o.queen : '–') },
    ...(o.jack ? [{ head: 'J♦', of: (seat: number) => (has(game, seat, JACK_OF_DIAMONDS) ? '−10' : '–') }] : []),
  ];
  return (
    <TrickTable
      {...props} columns={columns} low middle={<Heart {...props} />}
      note={own.moon >= 0 && `${nameOf(props, own.moon)} shot the moon. ${o.moon === 'you' ? `That takes ${13 + o.queen} points off` : `The others get ${13 + o.queen} each`}`}
      choose={passing && props.yourTurn ? { count: 3, label: `Pass 3 cards to ${nameOf(props, next(props))}`, move: (give) => ({ give }) } : null}
      raised={mine ?? fresh}
      corner={fresh.length > 0 && <span class="fresh">The raised cards are from {nameOf(props, giver(props))}</span>}
    >
      {passing && <Round {...props} of={(seat) => (game.given[seat] ? <Card card={null} name={`given-${seat}`} from={`seat-${seat}`} gone={`seat-${(seat + own.to) % game.seats}`} /> : seat === holder(props) && <Way {...props} />)} />}
    </TrickTable>
  );
}

function Extra({ game, of }: Props & { of: number }) {
  const queen = has(game, of, QUEEN_OF_SPADES), jack = game.o.jack && has(game, of, JACK_OF_DIAMONDS);
  const points = game.taken[of]!;
  return (
    <>
      <span class="took" role="img" aria-label={`${points} ${points === 1 ? 'point' : 'points'} in this hand${queen ? ', with the queen of spades' : ''}${jack ? ', and the jack of diamonds' : ''}`}>
        <Part name="heart" />{points}
        {queen && <Part name="queen" />}
        {jack && <Part name="jack" />}
      </span>
      {game.o.target > 0 && game.sheet.length > 0 && <Total points={game.scores[of]!} />}
    </>
  );
}

/** What to do now. */
function asked(props: Props): string | null {
  const { game, yourTurn, moves } = props;
  if (game.phase === 'pass') return yourTurn ? `Choose three cards for ${nameOf(props, next(props))}` : 'Waiting for the others to pass';
  if (yourTurn && game.phase === 'play') {
    const { trick, hand } = game;
    if (!trick) return 'The two of clubs leads';
    const all = moves!.length === hand.length;
    if (trick.won >= 0) return all ? 'You took it. Lead a card' : 'You took it. Lead, but no heart yet';
    if (!hand.some((card) => suit(card) === trick.led)) return `No ${SUITS[trick.led]}: ${all ? 'any card' : 'any card without points'}`;
  }
  return trickStatus(props);
}

/** Several on one device: whose cards these are, for the name under them stays the same. */
function status(props: Props): string | null {
  const text = asked(props), { seat, seats, yourTurn, game } = props;
  const several = seats.filter((one) => one.you).length > 1;
  return several && yourTurn && text && seat !== null && game.phase !== 'count' ? `${seats[seat]!.name}: ${text[0]!.toLowerCase()}${text.slice(1)}` : text;
}

export default defineView<Seen, Move>({ View, Extra, status, hint: true, ends: 3200 });
