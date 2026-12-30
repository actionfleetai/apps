import { cardName, cardPart, cardWords, isJoker, rank, type Card } from '../../kit/rules/cards.ts';
import { ChooseHand, Count, Did, Heap, Left, nameOf, rankWords, says, SetHand, useOnly, type ShedProps } from '../../kit/engines/shedding/view.tsx';
import { Button, defineView, Hand, Part, useKit } from '../../kit/web/index.ts';
import { title, type Move, type State, type View as Seen } from './rules.ts';

type Props = ShedProps<State, Move>;
type Swap = State['own']['swaps'][number];

const cards = (n: number) => (n === 1 ? 'one card' : 'two cards');
/** A name inside a sentence. */
const within = (props: Props, seat: number) => nameOf(props, seat).replace(/^You$/, 'you');
/** The cards you have still to hand back. By `seat`: on a shared device it is whoever looks, and `side` stays the first. */
const owes = ({ game, seat }: Props) => game.own.swaps.find((one) => one.from === seat && !one.cards);

const Badge = ({ place, seats }: { place: number; seats: number }) => <Part name={title(place, seats).toLowerCase().replace(' ', '-')} class="badge" />;

/** The places of this round, and who has won them so far. */
function Places(props: Props) {
  const { game } = props;
  return (
    <ol class="places" aria-label="Places in this round">
      {game.hands.map((_, place) => {
        const by = game.out[place];
        return (
          <li key={place} data-won={by !== undefined || undefined}>
            <Badge place={place} seats={game.seats} />
            {by === undefined ? <span>{title(place, game.seats)}</span> : <b><span class="heard">{title(place, game.seats)}: </span>{nameOf(props, by)}</b>}
          </li>
        );
      })}
    </ol>
  );
}

/** Which round it is, and which way round the cards go where that can change. */
function Course({ game }: Props) {
  const { rounds, turn, two } = game.o, { turned } = game.own;
  if (rounds === 1 && !turn) return null;
  const top = two === 'clear' ? 'ace' : 'two';
  return (
    <p class="course">
      {rounds > 1 && <span>Round {game.no + 1} of {rounds}</span>}
      {turn && <span class={turned ? 'turned' : ''}>Three is {turned ? 'high' : 'low'}, {top} is {turned ? 'low' : 'high'}</span>}
    </p>
  );
}

/** What was handed over: with its cards for those two alone, for the others only who gives to whom. */
function Swaps(props: Props) {
  const { game, seat } = props;
  const words = (one: Swap) => `${says(props, one.from, one.cards ? 'gave' : 'give', one.cards ? 'gave' : 'chooses')} ${one.cards ? `${within(props, one.to)} ${cards(one.n)}` : `${cards(one.n)} for ${within(props, one.to)}`}`;
  const ours = game.own.swaps.filter((one) => (one.from === seat || one.to === seat) && one !== owes(props));
  const shown = ours.length ? ours : game.own.swaps;
  return (
    <ul class="swaps">
      {shown.map((one) => (
        <li key={`${one.from}-${one.to}`}>
          <span>{words(one)}</span>
          {one.cards && one.cards.length > 0 && <span class="swapped">{one.cards.map((card) => <Part key={card} name={cardPart(card)} label={cardWords(card)} />)}</span>}
        </li>
      ))}
    </ul>
  );
}

/** Who played what, or what became of the pile. */
function news(props: Props): string {
  const { game, seat } = props;
  const top = game.pile.at(-1), under = game.pile.at(-2);
  if (!top) {
    const got = game.own.swaps.find((one) => one.to === seat);
    const leads = says(props, game.turn, 'lead', 'leads');
    return got?.cards?.length ? `${nameOf(props, got.from)} gave you ${got.cards.map(cardName).join(' and ')}. ${leads}` : leads;
  }
  if (game.closed) {
    const why = top.kind === '1' && game.o.two === 'clear' && cardName(top.cards[0]!).startsWith('2') ? 'A two clears the pile' : game.out.includes(top.by) ? says(props, top.by, 'are out', 'is out') : 'Nobody goes higher';
    return `${why}. ${says(props, game.turn, 'lead', 'leads')}`;
  }
  const more = game.o.turn && top.kind === '4' ? ': the order turns round' : top.power === under?.power ? ': the next player is skipped' : '';
  return `${says(props, top.by, 'played', 'played')} ${rankWords(top.cards[0]!, top.cards.length)}${more}`;
}

/** Why this card cannot be played now. */
function against(props: Props, card: Card): string {
  const { game } = props;
  if (game.closed) return 'Begin with the three of clubs';
  const top = game.pile.at(-1)!, n = top.cards.length;
  const held = game.hand.filter((one) => (isJoker(card) ? isJoker(one) : !isJoker(one) && rank(one) === rank(card))).length;
  if (held < n) return `Play ${['', 'one', 'two', 'three', 'four'][n]} of a rank: you have only ${rankWords(card, held).replace(/^an? /, 'one ')}`;
  const words = rankWords(card);
  return `${words[0]!.toUpperCase()}${words.slice(1)} is not ${game.own.turned ? 'below' : 'above'} ${rankWords(top.cards[0]!)}`;
}

/** Someone gave up: what the others still held. */
const Held = (props: Props) => (
  <ul class="held">
    {props.game.hands.map((cards, of) => of !== props.side && cards.length > 0 && (
      <li key={of}>
        <span>{nameOf(props, of)}</span>
        <Hand cards={cards} rows={1} from={`seat-${of}`} label={`${nameOf(props, of)}: cards left`} />
      </li>
    ))}
  </ul>
);

/** Between two rounds: which it was, and who pays for it in the next. */
function outlook(props: Props) {
  const { game, over } = props;
  const last = game.out.at(-1)!, n = game.seats > 3 ? 'two best cards' : 'best card';
  if (game.o.rounds === 1) return 'Everyone has a place';
  return (
    <>
      Round {game.no + 1} of {game.o.rounds}
      {!over && <><br />{`Next, ${within(props, last)} ${nameOf(props, last) === 'You' ? 'give' : 'gives'} ${within(props, game.out[0]!)} ${nameOf(props, last) === 'You' ? 'your' : 'their'} ${n}`}</>}
    </>
  );
}

function View(props: Props) {
  const { game, moves, play, hint, seat, side, yourTurn, over } = props;
  const kit = useKit();
  const pass = moves?.some((move) => move.pass);
  useOnly(props, (move) => !!move.pass);
  if (game.phase === 'count') {
    const label = (of: number) => <span class="placed"><Badge place={game.out.indexOf(of)} seats={game.seats} />{title(game.out.indexOf(of), game.seats)}</span>;
    return (
      <div class="shed president">
        <Count {...props} label={label} button="Next round" note={outlook(props)} />
      </div>
    );
  }
  const due = owes(props);
  const refuse = (card: Card) => {
    if (!yourTurn) return;
    kit.sound('refuse');
    kit.say(against(props, card));
  };
  return (
    <div class="shed president">
      <Places {...props} />
      <Course {...props} />
      <i class="dealer" data-spot="stock" aria-hidden="true" />
      {over ? <Held {...props} /> : game.phase === 'give' ? <Swaps {...props} /> : <Heap {...props} empty="" note={news(props)} />}
      {seat === null ? (
        <Hand cards={Array(game.hands[side]!.length).fill(null)} label="Cards, face down" />
      ) : over ? (
        <Hand cards={game.hand} rows={3} />
      ) : due ? (
        <ChooseHand key={game.no} cards={game.hand} count={due.n} button={`Give ${cards(due.n)} to ${nameOf(props, due.to)}`} props={props} move={(give) => ({ give }) as Move} />
      ) : (
        <SetHand key={game.no} cards={game.hand} sets={moves?.flatMap((move) => (move.cards ? [move.cards] : [])) ?? []} props={props} refuse={refuse}>
          {pass && <Button data-can class={hint?.pass ? 'hinted' : ''} onClick={() => void play({ pass: true })}>Pass</Button>}
        </SetHand>
      )}
    </div>
  );
}

/** Beside a name: cards left, the place in this round or the last one, and points so far. */
function Extra({ game, of, over }: Props & { of: number }) {
  const now = game.out.indexOf(of), place = now < 0 ? game.own.ranks.indexOf(of) : now;
  const did = game.did[of], points = game.scores[of]!;
  return (
    <>
      {now < 0 && <Left n={game.hands[of]!.length} />}
      {place >= 0 && <span class="rank" data-now={now >= 0 || undefined} role="img" aria-label={title(place, game.seats)}><Badge place={place} seats={game.seats} /></span>}
      {game.no > 0 && <span class="points" role="img" aria-label={points === 1 ? '1 point' : `${points} points`}><b>{points}</b> <i>{points === 1 ? 'point' : 'points'}</i></span>}
      {did && game.phase === 'play' && !over && <Did>{did}</Did>}
    </>
  );
}

function status(props: Props): string | null {
  const { game, yourTurn, moves, seat, over } = props;
  if (game.phase === 'count') return over ? null : `${says(props, game.out[0]!, 'are', 'is')} president`;
  if (game.phase === 'give') return yourTurn ? `Choose ${cards(owes(props)!.n)} to give back` : 'Cards are handed over';
  if (seat !== null && game.out.includes(seat) && !over) return 'You are out. The others play on';
  if (!yourTurn) return null;
  if (game.closed) return moves!.every((move) => cardName(move.cards![0]!) === '3♣') ? 'Begin with the three of clubs' : 'You lead: play what you like';
  if (moves!.length === 1) return 'Nothing goes higher: pass';
  const top = game.pile.at(-1)!;
  const words = rankWords(top.cards[0]!, top.cards.length), lower = game.own.turned;
  const or = `${game.o.two === 'clear' && moves!.some((move) => move.cards && cardName(move.cards[0]!).startsWith('2')) ? ', a two' : ''}, or pass`;
  if (game.o.skip) return `${words[0]!.toUpperCase()}${words.slice(1)} or ${lower ? 'lower' : 'higher'}${or}`;
  return `${['', 'One card', 'Two cards', 'Three cards', 'Four cards'][top.cards.length]} ${lower ? 'below' : 'above'} ${rankWords(top.cards[0]!)}${or}`;
}

export default defineView<Seen, Move>({ View, Extra, status, hint: true, ends: 1800 });
