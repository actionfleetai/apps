import { useEffect, useLayoutEffect, useReducer, useRef } from 'preact/hooks';
import { cardName, suit, SUITS, type Card as CardId } from '../../kit/rules/cards.ts';
import { Button, Card, defineView, Part, still, useKit, type PlayProps } from '../../kit/web/index.ts';
import { isDone, isNatural, isSoft, isTrick, pip, STAKES, START, sumOf, total } from './hand.ts';
import type { Act, End, Hand, Move, View as Seen } from './rules.ts';

type Props = PlayProps<Seen, Move>;

/** Between two cards of the dealer's, in ms, and from the last of them to how it came out. */
const STEP = 480, THEN = 350;

/**
 * The dealer plays all at once by the rules. Here the cards are turned one by
 * one: how many of them to show, and whether to tell how it came out.
 */
function useDealer({ game, last }: Props, onStep?: (told: boolean) => void): { cards: number; told: boolean } {
  const [, again] = useReducer((n: number) => n + 1, 0);
  const all = game.dealer.length;
  const seen = useRef({ n: last?.n ?? 0, cards: all + 1 });
  if (seen.current.n !== (last?.n ?? 0)) {
    const played = last!.notes.some((note) => note.kind === 'dealer') && !still();
    // The first card may show already; the others follow.
    seen.current = { n: last!.n, cards: played ? 1 : all + 1 };
  }
  const { cards } = seen.current;
  useEffect(() => {
    if (cards > all) return;
    const timer = setTimeout(() => {
      seen.current.cards++;
      onStep?.(cards === all);
      again(null as never);
    }, cards === all ? THEN : STEP);
    return () => clearTimeout(timer);
  }, [cards, all, last?.n]);
  return { cards: Math.min(cards, all), told: cards > all };
}

const wordsOf = ({ game }: Props): Record<Act, string> =>
  game.o.words === 'twist' ? { hit: 'Twist', stand: 'Stick', double: game.o.double === 'buy' ? 'Buy' : 'Double', split: 'Split' } : { hit: 'Hit', stand: 'Stand', double: game.o.double === 'buy' ? 'Buy' : 'Double', split: 'Split' };
/** The seat whose hand lies large: whoever is to play on a shared device, else yours. */
const near = (props: Props): number => (isShared(props) ? (props.seat ?? props.side) : props.side);
const isShared = ({ seats }: Props): boolean => seats.filter((one) => one.you).length > 1;
const nameOf = ({ seats }: Props, seat: number): string => (seats[seat]!.you && seats.filter((one) => one.you).length === 1 ? 'You' : seats[seat]!.name);

/** "17", or "7 or 17" while an ace may still count either way. */
function countOf(cards: readonly CardId[], decided = false): string {
  const sum = sumOf(cards);
  return isSoft(sum) && total(sum) < 21 && !decided ? `${sum.hard} or ${total(sum)}` : String(total(sum));
}
const ENDS: Record<End, string> = { natural: 'Natural', trick: 'Five cards', won: 'Won', tie: 'Tie', lost: 'Lost', over: 'Over' };
const signed = (points: number): string => (points > 0 ? `+${points}` : points < 0 ? `−${-points}` : '±0');
const good = (end: End | null) => end === 'natural' || end === 'trick' || end === 'won';

/** Cards in a row, each over the one before it, as wide as there is room. `down`: the places whose cards came face down, and are turned over where they lie. */
function Fan({ cards, many = 1, name, down = [] }: { cards: readonly (CardId | null)[]; many?: number; name: string; down?: number[] }) {
  return (
    <div class="fan" style={{ '--n': Math.max(2, cards.length), '--many': many }}>
      {cards.length === 0 && [0, 1].map((n) => <Part key={n} name="slot" class="slot" />)}
      {cards.map((card, n) => {
        const place = `${name}-${n}`;
        return down.includes(n) ? <Card key={place} card={card} name={place} {...(card === null ? { from: 'shoe' } : { class: 'turned' })} /> : <Card key={card ?? place} card={card} name={place} from="shoe" gone="shoe" />;
      })}
    </div>
  );
}

/** What lies on a hand: the top counter whole, only an edge of those below it, for numbers side by side would read as one. */
function Stake({ hand }: { hand: Hand }) {
  if (!hand.base) return null;
  return (
    <span class="staked" role="img" aria-label={`${hand.stake} points on it`}>
      {Array.from({ length: hand.stake / hand.base }, (_, n) => <Part key={n} name={`counter-${hand.base}`} />)}
      {hand.stake > hand.base && <b>×{hand.stake / hand.base}</b>}
    </span>
  );
}

function Dealer(props: Props & { cards: number; told: boolean }) {
  const { game, cards, told } = props;
  const { dealer, shown, o } = game;
  // A card turned over stays face down until its turn comes.
  const lie = dealer.slice(0, Math.max(2, cards)).map((card, n) => (n < cards || (n === 0 && o.hole === 'one') ? card : null));
  const open = lie.filter((card) => card !== null);
  const over = shown && told && total(sumOf(open)) > 21;
  const natural = shown && told && isNatural(open);
  const trick = shown && told && isTrick(o, sumOf(open));
  return (
    <section class="dealer" aria-label="The dealer">
      <div class="shoe pile" data-spot="shoe" role="img" aria-label={`${game.shoe} cards left to deal`}>
        {(game.shoe > 0 || !game.no) && [0, 1, 2, 3].map((n) => <Part key={n} name="back" class="pile-under" style={{ translate: `${n * -1.2}px ${n * -1.6}px` }} />)}
        {game.no > 0 && <b class="count">{game.shoe}</b>}
      </div>
      <div class="hand-of">
        <Fan cards={lie} name="dealer" down={o.hole === 'one' ? [1] : [0, 1]} />
        <p class="tag">
          <span>Dealer</span>
          {open.length > 0 && <b class="sum">{countOf(open, told && shown)}{open.length < lie.length && ' + ?'}</b>}
          {(over || natural || trick) && <em>{over ? 'over' : natural ? 'natural' : 'five cards'}</em>}
        </p>
      </div>
      <p class="rule">
        {o.soft === 'hit' ? 'Hits a soft 17' : 'Stands on 17'}
        {o.tie === 'dealer' && <span>Takes ties</span>}
      </p>
    </section>
  );
}

/** The hand or hands of one seat, large. */
function Mine(props: Props & { of: number; told: boolean }) {
  const { game, of, told } = props;
  const { hands, safe } = game.seats[of]!;
  const many = Math.max(1, hands.length);
  return (
    <section class="own" aria-label={nameOf(props, of) === 'You' ? 'Your cards' : `${nameOf(props, of)}’s cards`} data-many={many}>
      {!hands.length && <div class="hand-of"><Fan cards={[]} name="none" /></div>}
      {hands.map((hand, n) => {
        const now = game.phase === 'play' && game.turn === of && game.hand === n;
        const end = told && hand.end ? hand.end : total(sumOf(hand.cards)) > 21 ? 'over' : null;
        return (
          <div key={n} class="hand-of" data-now={now || undefined} data-end={end ? (good(end) ? 'good' : end === 'tie' ? 'tie' : 'bad') : undefined}>
            <Fan cards={hand.cards} many={many} name={`mine-${n}`} />
            <p class="tag">
              {isShared(props) && many === 1 && <span>{nameOf(props, of)}</span>}
              <b class="sum">{countOf(hand.cards, hand.done)}</b>
              {end ? <em>{many < 3 && ENDS[end]}{game.o.count === 'points' && hand.end && told ? ` ${signed(hand.won)}` : many < 3 ? '' : ENDS[end]}</em> : <Stake hand={hand} />}
            </p>
          </div>
        );
      })}
      {safe !== null && safe > 0 && game.no > 0 && <p class="safe">{told && game.phase === 'stake' ? `Insurance ${signed(isNatural(game.dealer as CardId[]) ? 2 * safe : -safe)}` : `Insured for ${safe}`}</p>}
    </section>
  );
}

/** Why the hint says what it says, by what can be seen. */
function why(props: Props, move: Move): string {
  const { game, seat } = props;
  const words = wordsOf(props);
  const player = game.seats[seat!]!;
  if (move.stake) {
    const behind = Math.max(START, ...game.seats.filter((_, n) => n !== seat).map((one) => one.score)) - player.score;
    if (move.stake === STAKES[0]) return behind > 0 ? 'Small stakes can still catch up, and lose the least.' : 'The dealer wins a little more often than you: a small stake loses the least.';
    return `You are ${behind} points behind: a larger stake can still catch up.`;
  }
  if (move.insure !== undefined) return 'Not worth it: fewer than one card in three counts 10.';
  if (!move.act) return '';
  const { cards } = player.hands[game.hand]!;
  const sum = sumOf(cards), all = total(sum);
  const up = typeof game.dealer[0] === 'number' ? pip(game.dealer[0]) : 0;
  const shows = up === 1 ? 'an ace' : up === 8 ? 'an 8' : `a ${up}`;
  const weak = up >= 2 && up <= 6;
  // Of thirteen cards, those that would be too many.
  const bad = Math.max(0, Math.min(13, sum.hard > 11 ? sum.hard - 8 : 0));
  const risk = `${bad} cards in 13 put you over`;
  if (move.act === 'split') return pip(cards[0]!) === 1 ? 'Two hands that start with 11 are much better than 12.' : pip(cards[0]!) === 8 ? '16 is the worst count there is. Two hands that start with 8 are better.' : `Two hands that start with ${pip(cards[0]!)} do better than one with ${all}.`;
  if (move.act === 'double') return weak ? `${words.double}: a good start, and the dealer’s ${up} is a weak one.` : `${words.double}: from ${all}, one more card is likely to make a strong hand.`;
  if (move.act === 'stand') return weak && all < 17 ? `${words.stand}: the dealer shows ${shows} and often goes over. Do not go over first.` : isSoft(sum) ? `${words.stand}: ${all} is good enough as it is.` : `${words.stand}: ${risk}.`;
  if (!bad) return isSoft(sum) ? `${words.hit}: the ace can count 1, so no card puts you over.` : `${words.hit}: no card can put you over.`;
  if (game.o.least > all) return `${words.hit}: you need ${game.o.least} to ${words.stand.toLowerCase()}.`;
  if (weak) return `${words.hit}: ${risk}, and the dealer’s ${up} does not go over often enough to wait for it.`;
  return up ? `${words.hit}: ${risk}, but with ${shows} the dealer mostly gets more than ${all}.` : `${words.hit}: ${risk}, but ${all} rarely wins.`;
}

/** What can be done now, under the thumb. */
function Actions(props: Props & { told: boolean }) {
  const { game, moves, play, hint, over, told, seat } = props;
  const words = wordsOf(props);
  if (over || !told) return <div class="acts" />;
  const go = (move: Move) => ({ 'data-can': true, class: hint && JSON.stringify(hint) === JSON.stringify(move) ? 'hinted' : '', onClick: () => void play(move) });
  if (!moves) {
    const { next, score } = game.seats[near(props)]!;
    return (
      <div class="acts">
        {game.phase === 'stake' && (next ? <p class="chosen"><Part name={`counter-${next}`} /> on the next hand</p> : next === null && game.o.count === 'points' && score < STAKES[0]! && <p>Too few points left: you look on</p>)}
      </div>
    );
  }
  if (game.phase === 'stake') {
    if (game.o.count === 'wins') return <div class="acts"><Button kind="main" {...go({ ready: true })}>{game.no ? 'Next hand' : 'Deal'}</Button></div>;
    return (
      <div class="acts stakes" role="group" aria-label="Your stake">
        {STAKES.map((stake) => {
          const can = moves.some((move) => move.stake === stake);
          const does = go({ stake });
          return (
            <button key={stake} type="button" class={`counter ${does.class}`} disabled={!can} data-can={can || undefined} data-place={`${stake} points`} aria-label={`Stake ${stake} points`} onClick={does.onClick}>
              <Part name={`counter-${stake}`} />
            </button>
          );
        })}
      </div>
    );
  }
  if (game.phase === 'insure') {
    const half = game.seats[seat!]!.hands[0]!.stake / 2;
    return (
      <div class="acts">
        <Button {...go({ insure: true })}><span>Insure<small>{half} more</small></span></Button>
        <Button kind="main" {...go({ insure: false })}>No insurance</Button>
      </div>
    );
  }
  const able = (act: Act) => moves.some((move) => move.act === act);
  const base = game.seats[seat!]!.hands[game.hand]!.base;
  return (
    <div class="acts">
      {(['split', 'double'] as const).filter(able).map((act) => <Button key={act} {...go({ act })}><span>{words[act]}<small>+{base}</small></span></Button>)}
      {able('stand') ? <Button kind="main" {...go({ act: 'stand' })}>{words.stand}</Button> : <Button disabled><span>{words.stand}<small>from {game.o.least}</small></span></Button>}
      <Button kind="main" {...go({ act: 'hit' })}>{words.hit}</Button>
    </div>
  );
}

/** While the others play: how your own hand stands. */
function waits(props: Props): string {
  const { game, seats } = props;
  const of = near(props);
  const { hands } = game.seats[of]!;
  if (!seats[of]!.you || !hands.length) return '';
  if (hands.some((hand) => !hand.done)) return 'Your turn comes after theirs';
  if (hands.length > 1) return 'Your hands are played. The dealer comes last';
  const { cards } = hands[0]!;
  const all = total(sumOf(cards));
  if (all > 21) return `Over 21: this hand is lost${game.o.count === 'points' ? `, and the ${hands[0]!.stake} points on it` : ''}`;
  if (isNatural(cards)) return 'A natural: it has won already';
  return `You ${wordsOf(props).stand.toLowerCase()} on ${all}. The dealer comes last`;
}

/** A line over the actions: why the hint says so, or how the hand came out. */
function news(props: Props, told: boolean): string {
  const { game, hint, moves } = props;
  if (hint) return why(props, hint);
  if (!game.no) return game.o.count === 'points' ? 'Put some points on the first hand' : 'Win as many hands as you can';
  if (game.phase === 'insure') return moves ? 'The dealer shows an ace. If the other card counts 10, insurance pays double.' : '';
  if (game.phase === 'play') {
    if (!moves) return waits(props);
    const { hands } = game.seats[game.turn]!;
    if (hands.length > 1) return `The ${['first', 'second', 'third', 'fourth'][game.hand]} of your ${hands.length} hands`;
    // Said once: with the next card the player knows.
    if (hands[0]!.cards.length > 2) return '';
    return game.no === 1 && total(sumOf(hands[0]!.cards)) < 17 ? 'Get close to 21, but not over it' : game.no > 1 && game.shuffled ? 'The cards were shuffled for this hand' : '';
  }
  if (!told) return 'The dealer plays';
  const { won, hands } = game.seats[near(props)]!;
  if (!hands.length) return '';
  const cards = game.dealer as CardId[];
  const dealer = total(sumOf(cards));
  const what = isNatural(cards) ? 'The dealer has a natural' : isTrick(game.o, sumOf(cards)) ? 'The dealer has five cards' : dealer > 21 ? 'The dealer is over' : `The dealer has ${dealer}`;
  return game.o.count === 'points' && (hands.length > 1 || won !== hands[0]!.won) ? `${what}. In all ${signed(won)}` : what;
}

function View(props: Props) {
  const kit = useKit();
  const { game, last } = props;
  const of = near(props);
  const { cards, told } = useDealer(props, (end) => {
    if (!end) return kit.sound(game.dealer.length > 1 ? 'flip' : 'card');
    const { won, hands } = game.seats[of]!;
    if (hands.length && won) kit.sound(won > 0 ? 'good' : 'bad');
  });
  // The next deal clears the table; what was said about the last one goes with it.
  const line = news(props, told);
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (props.hint && !still()) box.current?.querySelector('.news')?.animate([{ opacity: 0 }, { opacity: 1 }], 200);
  }, [props.hint]);
  // The button that was pressed is gone. By keyboard you go on where the next ones are, not from the top of the page.
  const byKey = useRef(false);
  useLayoutEffect(() => {
    const next = box.current?.querySelector<HTMLElement>('.acts .main') ?? box.current?.querySelector<HTMLElement>('.acts [data-can]');
    if (byKey.current && document.activeElement === document.body) next?.focus();
  });
  return (
    <div class="twenty-one" ref={box} data-dealing={!told || undefined} onClickCapture={(event) => (byKey.current = event.detail === 0)}>
      <Dealer {...props} cards={cards} told={told} />
      <Mine {...props} of={of} told={told} />
      <p class="news" key={last?.n} aria-live="polite">{line}</p>
      <Actions {...props} told={told} />
    </div>
  );
}

/** A small card: only what it is, large enough to read. */
const Mini = ({ card }: { card: CardId }) => <i style={{ color: `var(--c-${SUITS[suit(card)]})` }}>{cardName(card)}</i>;

/** Points, what is staked, and the cards of everyone whose hand is not the large one. */
function Extra(props: Props & { of: number }) {
  const { game, of, over } = props;
  const { told } = useDealer(props);
  const { score, won, hands, next } = game.seats[of]!;
  const points = game.o.count === 'points';
  const shown = told ? score : score - won;
  const out = points && shown < STAKES[0]! && (game.phase === 'stake' ? told : !hands.length);
  const waits = game.phase === 'stake' && told && !over;
  return (
    <>
      <span class="points">{points ? `${shown} pts` : `${shown} won`}</span>
      {out && <span class="out">out</span>}
      {waits && next !== null && (next ? <Part name={`counter-${next}`} label={`stakes ${next}`} class="next" /> : <span class="out">ready</span>)}
      {of !== near(props) && hands.length > 0 && !(waits && next !== null) && (
        <span class="minis">
          {hands.map((hand, n) => {
            const end = told ? hand.end : null;
            return (
              <span key={n} class="mini" data-now={(game.phase === 'play' && game.turn === of && game.hand === n) || undefined} data-end={end ? (good(end) ? 'good' : end === 'tie' ? 'tie' : 'bad') : undefined}>
                {hand.cards.map((card) => <Mini key={card} card={card} />)}
                <b>{end && points ? signed(hand.won) : end ? ENDS[end] : total(sumOf(hand.cards)) > 21 ? 'over' : hands.length === 1 && isNatural(hand.cards) ? 'natural' : countOf(hand.cards, hand.done || isDone(game.o, sumOf(hand.cards)))}</b>
              </span>
            );
          })}
        </span>
      )}
    </>
  );
}

function status(props: Props): string | null {
  const { game, moves, seats, turn } = props;
  const { o } = game;
  if (!moves) {
    if (game.phase === 'play') return null;
    return turn.length > 1 ? 'The others are choosing' : null;
  }
  const who = isShared(props) && props.seat !== null ? seats[props.seat]!.name : '';
  if (game.phase === 'insure') return who ? `Insurance, ${who}?` : 'Insurance?';
  if (game.phase === 'play') return `Hand ${game.no} of ${o.hands}: ${who || 'your turn'}`;
  return `Hand ${game.no + 1} of ${o.hands}${o.count === 'wins' ? who && `: ${who}` : who ? `: ${who}’s stake` : ': choose your stake'}`;
}

// The dealer may draw five cards or more, and each is worth a look.
export default defineView<Seen, Move>({ View, Extra, status, hint: true, ends: 3600 });
