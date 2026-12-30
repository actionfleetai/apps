import { cardWords } from '../../kit/rules/cards.ts';
import { BidPad, nameOf, Round, Took, Total, TrickTable, trickStatus, type Column, type TrickProps } from '../../kit/engines/tricks/view.tsx';
import { Card, defineView, Icon, Part, Pile } from '../../kit/web/index.ts';
import type { Move, Own, View as Seen } from './rules.ts';

type Props = TrickProps<Own, Move>;

const add = (bids: readonly (number | null)[]): number => bids.reduce<number>((sum, bid) => sum + (bid ?? 0), 0);
const all = ({ own, no }: Seen): number => own.river[no]!;
const several = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;

/** On one device the page stays where it is, so what is somebody's own needs a name to it. */
const shared = ({ seats }: Props): boolean => seats.filter((one) => one.you).length > 1;

/** How a seat stands: 'right' on its bid, 'short' of it, or 'off': over it, or without the cards to get there. */
function stand({ bids, tricks, counts, phase }: Seen, seat: number): 'right' | 'short' | 'off' | null {
  if (phase === 'bid') return null;
  const need = bids[seat]! - tricks[seat]!;
  return need === 0 ? 'right' : need < 0 || need > counts[seat]! ? 'off' : 'short';
}

/** Every hand of the game, up the river and down again, and how yours went. */
function River({ game, seat, side }: Props) {
  const { river, right } = game.own;
  const most = Math.max(...river);
  const x = (n: number) => ((n + 0.5) / river.length) * 100;
  const y = (n: number) => 100 - ((river[n]! - 1) / Math.max(1, most - 1)) * 100;
  return (
    <div class="river" data-long={river.length > 13 || undefined}>
      <div class="river-run" role="img" aria-label={`Hand ${game.no + 1} of ${river.length}, with ${several(all(game), 'card')} each`}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d={river.map((_, n) => `${n ? 'L' : 'M'}${x(n)} ${y(n)}`).join('')} /></svg>
        {river.map((cards, n) => (
          <span key={n} class="bend" data-now={n === game.no || undefined} style={{ left: `${x(n)}%`, top: `${y(n)}%` }}>
            {n === game.no ? <b>{cards}</b> : right[n] ? <Part name={right[n]!.includes(seat ?? side) ? 'taken' : 'missed'} /> : <i />}
          </span>
        ))}
      </div>
      <p class="river-sum"><b>{add(game.bids)}</b> bid<br /><b>{all(game)}</b> {all(game) === 1 ? 'trick' : 'tricks'}</p>
    </div>
  );
}

/** The pack, and the card beside it that says what is trump. */
const Turned = ({ game }: { game: Seen }) => (
  <div class="turned">
    {game.rest > 1 && <Pile count={game.rest - 1} spot="stock" label="The pack" />}
    {game.turned >= 0 && <Card card={game.turned} from="stock" label={`turned up: ${cardWords(game.turned)}`} />}
  </div>
);

/** Over the score sheet. Short, whatever the number of players: "Pip and Mabel were right". */
function whoWasRight(props: Props): string {
  const { own, no, seats } = props.game;
  const right = own.right[no] ?? [];
  const names = right.map((seat) => nameOf(props, seat));
  const [off] = props.seats.map((_, seat) => seat).filter((seat) => !right.includes(seat));
  if (!names.length) return 'Nobody was right';
  if (off === undefined) return 'Everyone was right';
  if (names.length === 1) return `${names[0]} ${names[0] === 'You' ? 'were' : 'was'} right`;
  if (names.length < 4) return `${names.slice(0, -1).join(', ')} and ${names.at(-1)} were right`;
  return names.length === seats - 1 ? `Everyone but ${nameOf(props, off).replace(/^You$/, 'you')} was right` : `${names.length} of ${seats} were right`;
}

function View(props: Props) {
  const { game, moves, play, hint, yourTurn, seat, seats } = props;
  const { own, bids, phase } = game;
  const columns: Column[] = [{ head: 'Bid', of: (seat) => bids[seat] }, { head: 'Took', of: (seat) => game.tricks[seat] }];
  /** The one bid that the dealer may not make. */
  const barred = Array.from({ length: all(game) + 1 }, (_, bid) => bid).find((bid) => phase === 'bid' && moves && !moves.some((move) => move.bid === bid));
  return (
    <div class="well">
      <River {...props} />
      <TrickTable {...props} columns={columns} note={whoWasRight(props)} corner={phase === 'play' && game.turned >= 0 && <Card card={game.turned} class="was-turned" label={`turned up: ${cardWords(game.turned)}`} />}>
        {phase === 'bid' && (yourTurn && moves ? (
          <BidPad title={all(game) === 1 ? 'Will you take the trick?' : 'How many tricks will you take?'} play={play} hint={hint} bids={moves.map((move) => ({ move, label: String(move.bid), ...(all(game) === 1 && { about: move.bid ? 'yes' : 'no' }) }))}>
            <Turned game={game} />
            {barred !== undefined && <p class="barred">Not {barred}: you deal, and the bids may not add up to {all(game)}</p>}
          </BidPad>
        ) : (
          <div class="bids">
            <Round {...props} of={(seat) => bids[seat] !== null && <b class="said">{bids[seat]}</b>} />
            <Turned game={game} />
          </div>
        ))}
      </TrickTable>
      {shared(props) && seat !== null && game.hand.length > 0 && phase !== 'count' && <p class="whose">{seats[seat]!.name}’s cards</p>}
    </div>
  );
}

function Extra(props: Props & { of: number }) {
  const { game, of } = props;
  const bid = game.bids[of]!, took = game.tricks[of]!;
  const is = stand(game, of);
  return (
    <>
      <Total points={game.scores[of]!} />
      {bid === null ? game.dealer === of && <span class="deals">dealer</span> : (
        <span class="stand" data-is={is ?? undefined}>
          {is && <span class="stones">{Array.from({ length: Math.max(bid, took) }, (_, n) => <Part key={n} name={n >= bid ? 'missed' : n < took ? 'taken' : 'to-take'} />)}</span>}
          <Took took={is ? took : null} bid={String(bid)} />
          {is === 'right' && <Icon name="check" />}
          {is === 'off' && <Icon name="close" />}
        </span>
      )}
    </>
  );
}

function status(props: Props): string | null {
  const { game, yourTurn, turn, moves } = props;
  const seat = props.seat ?? props.side;
  const who = shared(props) ? `${nameOf(props, seat)}: ` : '';
  if (game.phase === 'bid') return yourTurn ? (who ? `${who}your bid` : 'Your bid') : `${nameOf(props, turn[0]!)} is bidding`;
  // This is also read while the device is handed on: not what the hand can follow with.
  const what = who && game.trick && game.trick.won < 0 ? 'your turn' : trickStatus(props);
  if (!yourTurn || game.phase !== 'play') return what;
  const need = game.bids[seat]! - game.tricks[seat]!;
  const wish = need === 0 ? 'take no more' : need > 0 && need <= game.hand.length ? `${need} more to take` : '';
  return who + [what ?? (moves!.length > 1 ? 'Any card' : 'Your turn'), wish].filter(Boolean).join(' · ');
}

export default defineView<Seen, Move>({ View, Extra, status, hint: true, ends: 3200 });
