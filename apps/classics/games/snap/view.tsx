import { useEffect, useRef, useState } from 'preact/hooks';
import { cardWords, isJoker, rank, suit, SUITS, type Card as CardId } from '../../kit/rules/cards.ts';
import { Button, Card, defineView, Part, useKit, type PlayProps } from '../../kit/web/index.ts';
import { matches, type Move, type View as Seen } from './rules.ts';

type Props = PlayProps<Seen, Move>;

/** What to look for: without and with jokers. */
const RULE: Record<string, readonly [string, string]> = {
  rank: ['Snap on two of a kind: 7, 7', 'Snap on two of a kind, or on a joker'],
  suit: ['Snap on the same suit: ♥, ♥', 'Snap on the same suit, or on a joker'],
  either: ['Snap on the same kind or the same suit', 'Snap on the same kind or suit, or a joker'],
};
const RANKS = ['aces', 'twos', 'threes', 'fours', 'fives', 'sixes', 'sevens', 'eights', 'nines', 'tens', 'jacks', 'queens', 'kings'];
/** At one device, the key of each seat's button. */
const KEYS = 'qpzmcu';
const cardsOf = (n: number) => (n === 1 ? '1 card' : `${n} cards`);
const nameOf = ({ seats }: Props, seat: number) => (seats[seat]!.you && seats.filter((one) => one.you).length === 1 ? 'You' : seats[seat]!.name);
/** Whose card is next. Only by hand does it matter: the clock needs nobody. */
const turns = ({ o, next, news, end }: Seen, seat: number) => o.turning === 'hand' && next === seat && !news && !end;
const canSnap = ({ out, did, phase, end }: Seen, seat: number) => phase === 'open' && !end && !out[seat] && !did[seat];
/** The pile is on its way to whoever took it. */
const taken = ({ news }: Seen) => (news?.what === 'take' ? news : null);

/** Calls `hit` for the space bar and the other keys of the game, unless something else on the page has them. */
function useKeys(hit: (key: string) => boolean): void {
  const now = useRef(hit);
  now.current = hit;
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('.sheet, .curtain')) return;
      const on = document.activeElement;
      const held = on instanceof HTMLElement && on.matches('button, a, input, select') ? on : null;
      // Enter presses what has the focus. The space bar snaps all the same: the
      // focus may still be on the menu, long after it was closed.
      if (held && event.key === 'Enter') return;
      if (!now.current(event.key.toLowerCase())) return;
      event.preventDefault();
      if (event.key === ' ') held?.blur();
    };
    addEventListener('keydown', down);
    return () => removeEventListener('keydown', down);
  }, []);
}
/** The first touch counts, not the finger coming off again. A click without one comes from the keyboard or a screen reader. */
const onHit = (hit: () => void) => ({
  // A mouse leaves no focus behind, or the next Enter would press this again.
  onMouseDown: (event: MouseEvent) => event.preventDefault(),
  onPointerDown: (event: PointerEvent) => event.button === 0 && hit(),
  onClick: (event: MouseEvent) => event.detail === 0 && hit(),
});

/** What the last two of these have in common: "two sevens". */
function pair(o: Seen['o'], top: readonly CardId[]): string {
  const [under, last] = [top.at(-2), top.at(-1)!];
  if (isJoker(last)) return 'a joker';
  return under !== undefined && rank(under) === rank(last) && o.match !== 'suit' ? `two ${RANKS[rank(last)]}` : `two ${SUITS[suit(last)]}`;
}

/** What just happened, in one line under the cards. */
function tell(props: Props): { text: string; kind: 'good' | 'bad' | '' } | null {
  const { game, seat } = props;
  const { news, did, seats, out } = game;
  if (news?.what === 'deal') return { text: 'No cards left: the pile is dealt out again', kind: '' };
  if (news) {
    const what = pair(game.o, news.top);
    const you = nameOf(props, news.seat) === 'You';
    return { text: `${what[0]!.toUpperCase()}${what.slice(1)}: ${you ? 'you take' : `${nameOf(props, news.seat)} takes`} ${cardsOf(news.cards)}`, kind: you || game.shared ? 'good' : '' };
  }
  const wrong = Array.from({ length: seats }, (_, n) => n).filter((n) => did[n] === 2);
  if (!wrong.length) {
    // The pair that got away, as soon as the next card covers it.
    const gone = game.end ? game.top : game.top.slice(0, -1);
    return matches(game.o, gone) ? { text: `Nobody snapped: ${pair(game.o, gone)}`, kind: '' } : null;
  }
  if (!game.shared && seat !== null && wrong.includes(seat)) return { text: out[seat] ? 'No match, and no card to pay with' : 'No match: one card goes under the pile', kind: 'bad' };
  const names = wrong.map((n) => nameOf(props, n));
  return { text: `${names.length > 2 ? `${names.length} players` : names.join(' and ')} snapped too soon`, kind: game.shared ? 'bad' : '' };
}

/** How a card lies: the same for as long as it is there. */
const tilt = (card: number) => ((card * 5) % 9) - 4;

/** How long the card still lies there. The time is taken once: drawing again must not start it over. */
function Until({ ms, still }: { ms: number; still: boolean }) {
  const [first] = useState(Math.max(0, ms));
  return <i class="until" data-still={still || undefined} style={{ '--for': `${first}ms` }} />;
}

/** The last two cards side by side, the left one on those before it. */
function Middle(props: Props) {
  const { game, table } = props;
  const take = taken(game);
  const top = take?.top ?? game.top;
  const last = top.at(-1);
  const n = take?.cards ?? game.pile;
  const spot = (seat: number) => (game.shared ? `pad-${seat}` : game.o.turning === 'hand' && seat === props.side ? 'own' : `seat-${seat}`);
  const gone = take ? { gone: spot(take.seat) } : {};
  const paid = game.did.flatMap((did, seat) => (did === 2 && game.phase === 'open' ? [seat] : []));
  const said = tell(props);
  return (
    <div class={`middle${take ? ' won' : ''}`}>
      <div class="two">
        <div class="lies">
          {top.length < 2 && <Part name="slot" class="slot" />}
          {paid.map((seat) => <span key={`paid-${seat}`} class="paid"><Card card={null} name={`paid-${game.k}-${seat}`} from={spot(seat)} /></span>)}
          {top.slice(0, -1).map((card, k) => <Card key={card} card={card} class={k === top.length - 2 ? 'before' : 'older'} turn={tilt(card)} {...gone} />)}
        </div>
        <div class="lies">
          {last === undefined ? <Part name="slot" class="slot" /> : <Card key={last} card={last} class="last" from={spot(game.from)} turn={tilt(last)} {...gone} />}
        </div>
      </div>
      <div class="lasts">{game.phase === 'open' && !game.end && game.o.turning !== 'hand' && <Until key={game.k} ms={table.wakes - props.now()} still={table.paused > 0} />}</div>
      <p class="heap">{n > 0 && !take && `${cardsOf(n)} in the pile`}</p>
      <p class={`tell ${said?.kind ?? ''}`} key={said?.text}>{said?.text}</p>
      {/* For those who listen, the cards are the game. */}
      <p class="heard" aria-live="assertive">{last !== undefined && !take && cardWords(last)}</p>
    </div>
  );
}

/** The one big button. */
function Big({ game, seat, hit }: { game: Seen; seat: number; hit: number }) {
  const out = game.out[seat]!;
  const wrong = game.did[seat] === 2;
  // It looks the same while a card is in the air, and stays lit for whoever took the pile.
  const won = taken(game)?.seat === seat;
  const off = !won && (out || wrong || game.phase === 'ready' || game.phase === 'rest' || !!game.end);
  return (
    <div class={`big${off ? ' off' : ''}${wrong ? ' wrong' : ''}`}>
      <span class="cap" key={hit} data-hit={hit || undefined}>
        <Part name="button" />
        <span class="word">
          <b>{out ? 'Out' : wrong ? 'Wait' : game.phase === 'ready' ? 'Ready' : 'Snap'}</b>
          <kbd>space bar</kbd>
        </span>
      </span>
    </div>
  );
}

/** Your own cards, to turn the top one by hand. */
function Stock({ game, side, moves, play }: Props) {
  const count = game.counts[side]!;
  const can = !!moves?.some((move) => move.turn !== undefined);
  const mine = turns(game, side);
  const turn = () => can && void play({ turn: game.k });
  return (
    <button type="button" class={`own pile${mine ? ' mine-now' : ''}`} data-spot="own" data-place="Your cards" data-can={can || undefined} aria-disabled={!can} aria-label={`Your cards, ${count}. ${can ? 'Turn the top one' : 'Not your turn'}`} {...onHit(turn)}>
      {count === 0 ? <span class="pile-empty">Empty</span> : Array.from({ length: Math.min(4, count) }, (_, k) => <span key={k} class="under" style={{ translate: `${(3 - k) * 1.5}px ${(3 - k) * 2}px` }}><Part name="back" class="card-face" /></span>)}
      {count > 0 && <b class="count">{count}</b>}
    </button>
  );
}

/** At one device: a button for everyone, at the edge where they sit. */
function Pads(props: Props & { seatsHere: number[]; far?: boolean; hits: number[]; onSnap(seat: number): void }) {
  const { game, seatsHere, far, hits, onSnap } = props;
  return (
    <div class={`pads${far ? ' far' : ''}`} data-count={seatsHere.length}>
      {seatsHere.map((seat) => {
        const can = canSnap(game, seat);
        const out = game.out[seat]!;
        const wrong = game.did[seat] === 2;
        const won = taken(game)?.seat === seat;
        return (
          <button key={seat} type="button" class={`pad${out || game.phase === 'ready' ? ' off' : ''}${wrong ? ' wrong' : ''}${won ? ' won' : ''}`} data-spot={`pad-${seat}`} data-can={can || undefined} aria-disabled={!can} aria-label={`Snap for ${nameOf(props, seat)}, ${cardsOf(game.counts[seat]!)}`} {...onHit(() => onSnap(seat))}>
            <span class="cap" key={hits[seat]} data-hit={hits[seat] || undefined}><Part name="button" /><b>Snap</b><kbd>{KEYS[seat]!.toUpperCase()}</kbd></span>
            <span class="pad-says">
              <b>{nameOf(props, seat)}</b>
              <span>{out ? 'out' : wrong ? 'too soon' : won ? `+${taken(game)!.cards}` : cardsOf(game.counts[seat]!)}{turns(game, seat) ? ', next' : ''}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function View(props: Props) {
  const { game, moves, play, seat, seats, table } = props;
  const kit = useKit();
  const here = seats.flatMap((one, n) => (one.you ? [n] : []));
  const several = here.length > 1;
  // Every hit is seen, whatever comes of it: the number starts the motion again.
  const [hits, setHits] = useState<number[]>(() => seats.map(() => 0));

  // Everyone sits at this device: each seat says so, one after the other, before the first card.
  useEffect(() => {
    if (several && moves?.some((move) => move.share)) void play({ share: true });
  }, [several, table.n, !!moves]);

  const push = (by: number) => setHits((now) => now.map((n, k) => (k === by ? n + 1 : n)));
  const snap = () => {
    if (seat === null) return;
    push(seat);
    if (canSnap(game, seat) && moves) void play({ snap: game.k });
    else kit.sound('tap');
  };
  const snapFor = (by: number) => {
    push(by);
    if (canSnap(game, by) && game.shared && moves) void play({ snap: game.k, by });
    else kit.sound('tap');
  };
  const turn = () => {
    const can = !!moves?.some((move) => move.turn !== undefined);
    if (can) void play({ turn: game.k });
    return can;
  };
  useKeys((key) => {
    if (game.end) return false;
    if (key === 'enter' || key === 'arrowup') return turn();
    if (several) {
      const by = KEYS.indexOf(key);
      if (key.length !== 1 || by < 0 || by >= seats.length) return false;
      snapFor(by);
      return true;
    }
    if (key !== ' ' || seat === null || game.out[seat]) return false;
    snap();
    return true;
  });

  const byHand = game.o.turning === 'hand';
  const near = Math.ceil(seats.length / 2);
  return (
    <div class={`snap${several ? ' shared' : ''}${byHand ? ' by-hand' : ''}${game.end ? ' ended' : ''}`} data-seats={seats.length}>
      {several && <Pads {...props} far seatsHere={here.slice(near).reverse()} hits={hits} onSnap={snapFor} />}
      <div class="centre">
        <Middle {...props} />
        {several && byHand && (
          <Button class="turn-it" kind="main" data-can={moves?.some((move) => move.turn !== undefined) || undefined} disabled={game.next < 0 || !!game.news || !!game.end} onClick={turn}>{game.next >= 0 ? `Turn for ${nameOf(props, game.next)}` : 'Last card'}</Button>
        )}
      </div>
      {several ? (
        <Pads {...props} seatsHere={here.slice(0, near)} hits={hits} onSnap={snapFor} />
      ) : seat !== null && (
        <div class="reach">
          {byHand && <Stock {...props} />}
          <button type="button" class="snapper" data-place="Snap" data-can={(canSnap(game, seat) && !!moves) || undefined} aria-label="Snap" aria-disabled={!canSnap(game, seat)} {...onHit(snap)}>
            <Big game={game} seat={seat} hit={hits[seat]!} />
          </button>
        </div>
      )}
    </div>
  );
}

/** Cards left, who is next, and what they did about this card. */
function Extra({ game, of, over }: Props & { of: number }) {
  const n = game.counts[of]!;
  const take = taken(game);
  const wrong = game.did[of] === 2;
  const won = take?.seat === of;
  return (
    <>
      <span class="left" aria-label={cardsOf(n)}>
        <Part name="back" />
        {n}
      </span>
      {won ? <span class="tag good">+{take.cards}</span> : wrong ? <span class="tag bad">{game.out[of] ? 'out' : '−1'}</span> : game.out[of] ? <span class="tag">out</span> : !over && turns(game, of) && <span class="next">next</span>}
    </>
  );
}

function status(props: Props): string | null {
  const { game, seat, over, seats } = props;
  if (over) return null;
  const when = RULE[game.o.match]![game.o.jokers ? 1 : 0];
  if (game.phase === 'ready') return when;
  if (seat === null || seats.filter((one) => one.you).length > 1) return when;
  if (game.out[seat]) return game.o.target === 'all' ? 'You are out: no cards left' : 'You are back after this pile';
  if (game.did[seat] === 2) return 'Wait for the next card';
  if (!game.counts[seat] && !game.news) return 'No cards left: snap to come back';
  if (game.o.turning === 'hand' && !game.news && game.next >= 0) return game.next === seat ? 'Turn your top card' : `${seats[game.next]!.name} turns the next card`;
  return when;
}

export default defineView<Seen, Move>({ View, Extra, status, ends: 2400, sides: ['First', 'Second'] });
