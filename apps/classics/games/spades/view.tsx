import { BidPad, nameOf, Partner, Round, sideName, sideOf, Total, TrickTable, trickStatus, type Column, type TrickProps } from '../../kit/engines/tricks/view.tsx';
import { cardWords } from '../../kit/rules/cards.ts';
import { Card, defineView, Part, Pile } from '../../kit/web/index.ts';
import type { Move, Own, View as Seen } from './rules.ts';

type Props = TrickProps<Own, Move>;

const NIL = 0, BLIND = -2;
const word = (bid: number): string => (bid === NIL ? 'nil' : bid === BLIND ? 'blind nil' : String(bid));
const isNil = (bid: number | null | undefined): boolean => bid === NIL || bid === BLIND;
/** What a side has bid, and the tricks that count for it: those that spoil a nil are only bags. */
const bidOf = (props: Props, seat: number): number => sideOf(props, seat).reduce((sum, n) => sum + Math.max(0, props.game.bids[n] ?? 0), 0);
const tookOf = (props: Props, seat: number): number => sideOf(props, seat).reduce((sum, n) => sum + (isNil(props.game.bids[n]) ? 0 : props.game.tricks[n]!), 0);
/** Ten bags cost something only where there is a hand after this one. */
const bagged = ({ o }: Seen): boolean => o.bags && o.target > 0;

const Bags = ({ count }: { count: number }) => <span class="bags" role="img" aria-label={`${count} of ten bags`}><Part name="bag" />{count}</span>;

/** At the top: spades are trump, and whether one may be led. Between the cards there is no room for it beside a hand in two rows. */
const Broken = ({ game }: Props) => (
  <p class="broken" data-open={game.own.broken || undefined}>
    <Part key={String(game.own.broken)} name={game.own.broken ? 'spade-open' : 'spade-closed'} />
    <span><b>Trump</b>{game.phase === 'play' && <small>{game.own.broken ? 'can be led' : 'can’t be led yet'}</small>}</span>
  </p>
);

/** Between the cards: how far each side is with what it bid. */
function Contract(props: Props) {
  const { game, side, seat } = props;
  const { own, o } = game;
  const mine = seat === null ? sideName(props, side) : 'You';
  const rows = o.partners ? [side, (side + 1) % game.seats] : [side];
  return (
    <div class="contract">
      {rows.map((n) => {
        const bid = bidOf(props, n), took = tookOf(props, n);
        return (
          <p key={game.sides[n]} data-made={took >= bid || undefined}>
            <span>{n === side ? mine : 'They'}</span>
            <b>{took}<i> of </i>{bid}</b>
            {bagged(game) && <Bags count={own.bags[n]!} />}
          </p>
        );
      })}
    </div>
  );
}

/** Two players: a card to keep or to put away for the next one. */
function Pick(props: Props) {
  const { game, side, yourTurn, play, hint, turn } = props;
  const { offer } = game.own;
  const away = game.sure.filter((one) => one.seat < 0 && one.by === side && one.card !== offer).at(-1);
  const key = (keep: boolean) => ({ type: 'button' as const, class: `pick-key${hint?.keep === keep ? ' hinted' : ''}`, 'data-can': true, onClick: () => void play({ keep }) });
  return (
    <div class="pick">
      {yourTurn && offer >= 0 ? (
        <div class="pick-keys" role="group" aria-label="Keep this card, or take the next">
          <button {...key(true)}><Card card={offer} from="pack" /><b>Keep it</b><small>The next is put away</small></button>
          <button {...key(false)}><Pile count={game.rest - 1} spot="pack" label="The pack" /><b>Take the next</b><small>This one is put away</small></button>
        </div>
      ) : (
        <div class="pick-keys"><div class="pick-key"><Pile count={game.rest} spot="pack" label="The pack" /><b>{nameOf(props, turn[0]!)} chooses</b></div></div>
      )}
      <p>{game.counts[side]} of 13 cards{away ? ` · You put away the ${cardWords(away.card)}` : ''}</p>
    </div>
  );
}

function View(props: Props) {
  const { game, moves, play, hint, side } = props;
  const { own, bids, phase } = game;
  const columns: Column[] = [
    { head: 'Bid', of: (seat) => sideOf(props, seat).map((n) => (bids[n] === BLIND ? 'blind' : word(bids[n]!))).join(' + ') },
    // Beside a nil each has their own, in the order of the bids.
    { head: 'Took', of: (seat) => (sideOf(props, seat).some((n) => isNil(bids[n])) ? sideOf(props, seat).map((n) => game.tricks[n]).join(' + ') : tookOf(props, seat)) },
    ...(bagged(game) ? [{ head: 'Bags', of: (seat: number) => `${own.bags[seat]} of 10` }] : []),
  ];
  // First what matters most: whether your side did what it said.
  const short = bidOf(props, side) - tookOf(props, side);
  const made = props.seat === null || bidOf(props, side) === 0 ? [] : [short > 0 ? `You missed your bid by ${short}` : 'You made your bid'];
  const nils = bids.flatMap((bid, n) => (isNil(bid) ? [`${nameOf(props, n)} ${game.tricks[n] ? 'lost' : 'made'} ${word(bid!)}`] : []));
  const paid = own.paid.flatMap((times, n) => (times && sideOf(props, n)[0] === n ? [`${sideName(props, n)}: ten bags, ${times * 100} points off`] : []));
  const notes = [...made, ...nils, ...paid];
  const said = bids.filter((bid) => bid !== null);
  return (
    <TrickTable
      {...props} throws columns={columns} corner={phase !== 'pick' && <Broken {...props} />} middle={phase === 'play' && <Contract {...props} />}
      note={notes.length > 0 && notes.map((one) => <p key={one}>{one}</p>)}
    >
      {phase === 'pick' ? <Pick {...props} /> : phase === 'bid' && (!moves ? (
        <Round {...props} of={(seat) => bids[seat] !== null && <b class="said">{word(bids[seat]!)}</b>} />
      ) : !own.looked[side] ? (
        <BidPad title="You are far behind. Bid nil without a look?" play={play} hint={hint} bids={[{ move: { look: true }, label: 'Look at my cards', about: 'then bid' }, { move: { bid: BLIND }, label: 'Blind nil', about: '200 points' }]} />
      ) : (
        <BidPad title="How many tricks will you take?" play={play} hint={hint} bids={moves.map((move) => (move.bid === NIL ? { move, label: 'Nil', about: '100 points' } : { move, label: String(move.bid) }))}>
          {said.length > 0 && <p class="so-far">So far {said.reduce((sum, bid) => sum + Math.max(0, bid!), 0)} of {game.counts[side]} are bid</p>}
        </BidPad>
      ))}
    </TrickTable>
  );
}

function Extra(props: Props & { of: number }) {
  const { game, of } = props;
  const { o, own, phase } = game;
  const bid = game.bids[of]!, took = game.tricks[of]!;
  const play = phase !== 'bid' && phase !== 'pick';
  return (
    <>
      {bid !== null && (!play ? <span class="took"><i>bid</i> {word(bid)}</span>
        : !isNil(bid) ? <span class="took" aria-label={`${took} taken, bid ${bid}`}>{took}<i>of</i> {bid}</span>
          : took ? <span class="took nil">{word(bid)} lost</span> : <span class="took">{word(bid)}</span>)}
      {!o.partners && o.target > 0 && <Total points={game.scores[of]!} />}
      {!o.partners && bagged(game) && own.bags[of]! > 0 && of !== props.side && <Bags count={own.bags[of]!} />}
      <Partner {...props} />
    </>
  );
}

function status(props: Props): string | null {
  const { game, yourTurn, turn, side, moves } = props;
  const { phase, hand, trick } = game;
  if (phase === 'pick') return yourTurn ? 'Keep it, or take the next' : `${nameOf(props, turn[0]!)} is choosing a card`;
  if (phase === 'bid') return yourTurn ? (game.own.looked[side] ? 'Your bid' : 'Look, or bid blind') : `${nameOf(props, turn[0]!)} is bidding`;
  if (!yourTurn || phase !== 'play') return trickStatus(props);
  const leads = !trick || trick.won >= 0;
  const what = leads ? (moves!.length < hand.length ? 'Lead, no spade yet' : 'Lead a card') : (trickStatus(props) ?? (moves!.length > 1 ? 'Any card' : 'Your last card'));
  const need = bidOf(props, side) - tookOf(props, side);
  const wish = isNil(game.bids[side]) ? (game.tricks[side] ? 'nil lost' : 'take none') : need > 0 ? `${need} to go` : 'bid made';
  return `${what} · ${wish}`;
}

export default defineView<Seen, Move>({ View, Extra, status, hint: true, ends: 3200 });
