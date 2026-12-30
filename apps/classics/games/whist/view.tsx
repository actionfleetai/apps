import { SUITS } from '../../kit/rules/cards.ts';
import { BidPad, nameOf, Partner, sideName, sideOf, TrickTable, trickStatus, useSwept, type Column, type TrickProps } from '../../kit/engines/tricks/view.tsx';
import { Card, defineView, Part, Pile } from '../../kit/web/index.ts';
import type { Move, Own, View as Seen } from './rules.ts';

type Props = TrickProps<Own, Move>;

const BOOK = 6;
/** "Pip, Otis and Ivy". */
const names = (props: Props, seats: number[]): string => seats.map((seat) => nameOf(props, seat)).join(', ').replace(/, ([^,]*)$/, ' and $1');
/** "One trick", "3 tricks". */
const tricks = (n: number): string => `${n === 1 ? 'one' : n} ${n === 1 ? 'trick' : 'tricks'}`;

/** Points as counters on the cloth, with a pale place for each that is still to be won. */
function Points({ points, target }: { points: number; target: number }) {
  return (
    <span class="points" role="img" aria-label={`${points} of ${target} points`}>
      {Array.from({ length: Math.max(target, points) }, (_, n) => <Part key={n} name="point" class={n < points ? 'won' : 'open'} />)}
    </span>
  );
}

/** What one side has on the table: its points, and the tricks it took. Six of them are the book, and each one more lies across. */
function Side({ of, taken, ...props }: Props & { of: number; taken: number }) {
  const { game, side, seat } = props;
  const { target } = game.o;
  const ours = game.sides[of] === game.sides[side];
  return (
    <div class="side" data-ours={ours || undefined} data-spot={`side-${game.sides[of]}`}>
      <span class="side-name">{ours && seat !== null ? 'Your side' : sideName(props, of)}</span>
      {target > 0 && <Points points={game.scores[of]!} target={target} />}
      <span class="taken" role="img" aria-label={tricks(taken)}>
        <b key={taken}>{taken}</b>
        {Array.from({ length: taken }, (_, n) => <i key={`${game.no}-${n}`} class={n < BOOK ? 'book' : 'odd'}><Part name="back" /></i>)}
      </span>
    </div>
  );
}

function View(props: Props) {
  const { game, moves, play, hint, side, over } = props;
  const { o, own, trick } = game;
  const partners = o.play === 'partners', knockout = o.play === 'knockout';
  const swept = useSwept(props);
  // The trick that is still seen on the table is not among those taken yet.
  const late = trick && trick.won >= 0 && swept !== 'gone' ? trick.won : -1;
  const taken = (seat: number) => sideOf(props, seat).reduce((sum, n) => sum + game.tricks[n]! - (n === late ? 1 : 0), 0);
  // The dealer takes the card that was turned up as the first trick is played.
  const shown = game.turned >= 0 && !game.last && trick?.won !== game.dealer && game.sure.some((one) => one.card === game.turned && one.seat >= 0);
  const gone = own.out.flatMap((out, seat) => (out && game.trick?.seats.includes(seat) ? [seat] : []));

  const columns: Column[] = [
    { head: 'Tricks', of: (seat) => sideOf(props, seat).reduce((sum, n) => sum + game.tricks[n]!, 0) || '–' },
    ...(o.honours ? [{ head: 'Honours', of: (seat: number) => (own.extra[seat] ? `+${own.extra[seat]}` : '–') }] : []),
    ...(knockout ? [{ head: over ? 'At the end' : 'Next hand', of: (seat: number) => (own.out[seat] ? 'Out' : over ? 'Wins' : own.most.includes(seat) && o.trump === 'winner' ? (own.most.length > 1 ? 'Draws for trump' : 'Chooses trump') : 'In') }] : []),
  ];
  return (
    <TrickTable
      {...props} columns={columns} unscored={knockout}
      note={knockout && gone.length > 0 && `${names(props, gone)} took no trick`}
      corner={
        <>
          {game.trump < 0 && o.trump === 'none' && <span class="trump-is none">No trump</span>}
          {partners && [side, (side + 1) % 4].map((seat) => <Side key={game.sides[seat]} {...props} of={seat} taken={taken(seat)} />)}
        </>
      }
      middle={game.rest > 0 && <Pile count={game.rest} spot="pack" label="What was not dealt" top={game.turned >= 0 ? game.turned : null} />}
      before={(seat) => (shown && seat === game.dealer && seat !== side ? <Card card={game.turned} class="turned-up" from={`seat-${seat}`} gone={`seat-${seat}`} /> : null)}
      spot={(seat) => (partners ? `side-${game.sides[seat]}` : `seat-${seat}`)}
    >
      {game.phase === 'trump' && moves && <BidPad<Move> title={own.most.length > 1 ? 'You drew the high card: choose trump' : 'You took the most tricks: choose trump'} play={play} hint={hint} bids={SUITS.map((name, suit) => ({ move: { trump: suit }, label: name, suit }))} />}
    </TrickTable>
  );
}

/** Beside a name: a taken trick, or a counter, and how many. */
const Counted = ({ part, n, label }: { part: string; n: number; label: string }) => <span class="counted" role="img" aria-label={label}><Part name={part} />{n}</span>;

function Extra(props: Props & { of: number }) {
  const { game, of } = props;
  const { o, own } = game;
  if (own.out[of] && !game.trick?.seats.includes(of)) return <span class="partner">out</span>;
  return (
    <>
      {o.play !== 'partners' && <Counted part="back" n={game.tricks[of]!} label={tricks(game.tricks[of]!)} />}
      {o.play === 'alone' && o.target > 0 && <Counted part="point" n={game.scores[of]!} label={`${game.scores[of]} points`} />}
      <Partner {...props} />
    </>
  );
}

function status(props: Props): string | null {
  const { game, turn, yourTurn, over } = props;
  if (game.phase === 'trump') return yourTurn ? 'Choose the trump suit' : `${nameOf(props, turn[0]!)} chooses trump`;
  if (!over && props.seat !== null && game.phase === 'play' && game.own.out[props.side]) return 'You are out. See who wins';
  return trickStatus(props);
}

export default defineView<Seen, Move>({ View, Extra, status, hint: true, ends: 3200 });
