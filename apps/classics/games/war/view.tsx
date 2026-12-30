import { useEffect, useRef, useState } from 'preact/hooks';
import { cardPart, cardWords, isJoker, rank, type Card as CardId } from '../../kit/rules/cards.ts';
import { Button, defineView, Hand, Part, Pile, type PlayProps } from '../../kit/web/index.ts';
import type { Lay, Move, View as Seen } from './rules.ts';

type Props = PlayProps<Seen, Move>;

const RANKS = ['aces', 'twos', 'threes', 'fours', 'fives', 'sixes', 'sevens', 'eights', 'nines', 'tens', 'jacks', 'queens', 'kings'];
/** Cards in a hand, as long as there are as many. */
const HAND = 3;
const NUMBERS = ['none', 'one', 'two', 'three', 'four', 'five', 'six'];

/** The battle is decided, and its cards lie there to be looked at. */
const settled = ({ won, back }: Seen) => won >= 0 || back;
/** One person plays several seats: they share this device. */
const shared = ({ seats }: Props) => seats.filter((one) => one.you).length > 1;
const isYou = (props: Props, seat: number) => props.seats[seat]!.you && !shared(props);
const nameOf = (props: Props, seat: number) => (isYou(props, seat) ? 'You' : props.seats[seat]!.name);
const spotOf = (props: Props, seat: number) => (seat === props.side ? 'pile' : `seat-${seat}`);
/** What counts for every battle by now, and is no secret to be kept for the end. */
const notice = ({ o, battle, last, down, round }: Seen) =>
  !o.battles && battle > last - 10 && battle <= last ? `After battle ${last} the most cards win`
    : down && !round ? `Stakes: ${NUMBERS[down]} down, one up`
    : '';
/** The card a seat was tied with. Whoever ran out of cards fights on with one from a round before. */
const tiedOf = ({ lanes, round }: Seen, seat: number) => lanes[seat]!.filter((lay) => lay.round < round).at(-1);
const cards = (n: number) => (n === 1 ? '1 card' : `${n} cards`);

interface LaidProps {
  card: CardId | null;
  /** Its name for flights, the same before and after it is turned over. */
  name: string;
  from: string;
  gone?: string;
  crown?: boolean;
  tied?: boolean;
  /** How many turn over before it. */
  after?: number;
}
/** A card on the table with both its sides, so that it can be turned over where it lies. */
function Laid({ card, name, from, gone, crown, tied, after = 0 }: LaidProps) {
  const said = card === null ? 'a card, face down' : `${cardWords(card)}${crown ? ', which wins' : ''}`;
  return (
    <div class="card laid" data-fly={name} data-from={from} data-gone={gone} data-tied={tied || undefined} data-place={said} role="img" aria-label={said}>
      <div class={card === null ? 'sides' : 'sides up'} style={{ '--after': after }}>
        <Part name="back" class="under" />
        {card !== null && <Part name={cardPart(card)} class="face-up" />}
      </div>
      {crown && <Part name="crown" class="crown" />}
    </div>
  );
}

/** All that one player has put down in this battle, the newest last. */
function Lane({ props, of }: { props: Props; of: number }) {
  const { game, seat } = props;
  const lane = game.lanes[of]!;
  const done = settled(game);
  const wins = game.won === of;
  const gone = game.won >= 0 ? spotOf(props, game.won) : game.back ? spotOf(props, of) : undefined;
  const laid = lane.flatMap((lay: Lay<CardId | null>) => {
    const key = `${game.battle}-${lay.round}-${of}`;
    const from = spotOf(props, of);
    const down = lay.down.map((card, n) => ({ card, key: `${key}-${n}`, step: 0.27, fall: 0.2, from, after: 5 + n }));
    // A card you chose yourself flies out of your hand.
    const own = game.o.hand && of === seat && lay.up !== null;
    return [...down, { card: lay.up, key: own ? `card-${lay.up}` : key, step: 1.08, fall: 0.34, from, after: 0, top: true, tied: !done && game.fight.includes(of) && lay === tiedOf(game, of) }];
  });
  return (
    <div class={of === props.side ? 'lane near' : 'lane'} data-out={(done ? !wins && !game.back : !game.fight.includes(of)) || undefined} role="group" aria-label={nameOf(props, of)}>
      <b class="who">{nameOf(props, of)}</b>
      <div class="chain">
        {!laid.length && <span class="place"><Part name="slot" /></span>}
        {laid.map(({ key, step, fall, ...one }, n) => (
          <span key={key} style={{ '--step': step, '--fall': fall }}>
            <Laid {...one} name={key} {...(gone && { gone })} crown={wins && n === laid.length - 1} />
          </span>
        ))}
      </div>
    </div>
  );
}

/** What is going on, in a few words, and how the pack is shared out by now. */
function Middle({ props }: { props: Props }) {
  const { game, side } = props;
  const { battle, round, won, back, lanes, o, last } = game;
  const done = settled(game);
  const tie = tiedOf(game, game.fight[0]!)?.up ?? null;
  const pot = lanes.flat().reduce((sum, lay) => sum + lay.down.length + 1, 0);
  const text = won >= 0 ? `${nameOf(props, won)} ${isYou(props, won) ? 'take' : 'takes'} ${cards(pot)}`
    : back ? 'No cards left: all take back their own'
    : round && tie !== null ? `War${round > 1 ? ' again,' : ''} on ${isJoker(tie) ? 'jokers' : RANKS[rank(tie)]}`
    : battle > last ? `Level. Battle ${battle} may decide it` : `Battle ${battle} of ${last}${o.battles ? '' : ' at most'}`;
  const all = game.counts.reduce((sum, one) => sum + one, 0);
  return (
    <div class="middle">
      <p key={`${battle}-${round}-${done}`} class={done || round ? 'late' : ''} aria-live="polite">
        {round > 0 && !done && <Part name="war" />}
        {text}
      </p>
      <div class="share" role="img" aria-label={`${nameOf(props, side)}: ${game.counts[side]} of ${all} cards`}>
        {game.counts.map((count, seat) => <i key={seat} class={seat === side ? 'own' : ''} style={{ flexGrow: count, order: (seat - side - 1 + game.seats) % game.seats }} />)}
      </div>
    </div>
  );
}

function View(props: Props) {
  const { game, moves, yourTurn, play, seat, side, seats, table } = props;
  const { o, round, battle } = game;
  /** The move you asked for, until it is taken. */
  const [wish, setWish] = useState<{ move: Move } | null>(null);
  const [looking, setLooking] = useState(-1);
  const several = shared(props);

  // A tap while the last battle is still on the table counts for the next one.
  // And when others play in the same moment, a move can be refused as too late:
  // it is sent again.
  useEffect(() => {
    // It is not meant for the next game.
    if (wish && game.end) return setWish(null);
    if (!wish || !yourTurn) return;
    if (wish.move.card !== undefined && !game.hand.includes(wish.move.card)) return setWish(null);
    void play(wish.move).then((taken) => taken && setWish(null));
  }, [wish, yourTurn, table.n]);

  // On one device one tap is enough: the others' top cards follow.
  const begun = game.fight.some((one) => game.lanes[one]!.some((lay) => lay.round === round));
  const follows = several && !o.hand && yourTurn && begun;
  useEffect(() => {
    if (!follows) return;
    const timer = setTimeout(() => void play({ turn: true }), 160);
    return () => clearTimeout(timer);
  }, [follows, table.n]);

  // The card played is gone from the hand, and the keyboard's place with it: the
  // one that comes instead takes it over.
  const foot = useRef<HTMLDivElement>(null);
  const slot = useRef(-1);
  const choose = (card: CardId) => {
    if (!moves) return;
    slot.current = game.hand.indexOf(card);
    setWish({ move: { card } });
  };
  useEffect(() => {
    if (slot.current < 0 || several || document.activeElement !== document.body) return;
    foot.current!.querySelectorAll<HTMLElement>('.hand .card')[Math.min(slot.current, game.hand.length - 1)]?.focus({ preventScroll: true });
    slot.current = -1;
  }, [game.hand.join()]);

  const tap = () => {
    if (yourTurn || (o.turning === 'tap' && settled(game) && !game.end && seat !== null)) setWish({ move: { turn: true } });
  };
  // On one device the cards below are those of whoever is to choose, or to tap once the first player is out.
  // Between turns they are the first player's, whose name is under them.
  const out = !game.counts[side] && !game.lanes[side]!.length;
  const near = several && yourTurn && (o.hand || out) ? seat! : side;
  const count = game.counts[near]!;
  const pass = several && o.hand && yourTurn && looking !== table.n;
  const hand = several && !yourTurn ? [] : game.hand;
  const order = Array.from({ length: game.seats }, (_, n) => (side + 1 + n) % game.seats);
  return (
    <div class="war" data-lanes={game.seats} data-fast={o.turning === 'fast' || undefined}>
      <div class="field">
        <div class="across">{order.map((of) => of !== side && <Lane key={of} props={props} of={of} />)}</div>
        <Middle props={props} />
        <Lane key={side} props={props} of={side} />
        {round > 0 && !settled(game) && <div class="flash" key={`${battle}-${round}`} aria-hidden="true"><Part name="war" /></div>}
      </div>
      <div class={o.hand ? 'foot holding' : 'foot'} ref={foot}>
        {o.hand ? (
          <>
            <Pile count={game.end && several ? count : count - Math.min(HAND, count)} spot="pile" label={several ? `The pile of ${seats[near]!.name}` : 'Your pile'} counted empty="Empty" />
            {pass ? (
              <div class="pass">
                <p>The others look away</p>
                <Button kind="main" data-can onClick={() => setLooking(table.n)}>{seats[seat!]!.name}, look at your cards</Button>
              </div>
            ) : (
              <Hand cards={hand} from="pile" can={() => !!moves} picked={wish?.move.card === undefined ? [] : [wish.move.card]} onTap={choose} />
            )}
          </>
        ) : (
          <Pile count={count} spot="pile" label={several ? `${seats[near]!.name}, turn up a card` : 'Your pile: turn up a card'} counted can={yourTurn} onTap={tap} empty="Empty" />
        )}
      </div>
    </div>
  );
}

function Extra({ game, of }: Props & { of: number }) {
  const left = game.end ? game.end.scores[of]! : game.counts[of]!;
  if (!left && !game.lanes[of]!.length) return <span class="left">out</span>;
  return (
    <span class="left" aria-label={cards(left)}>
      <Part name="back" />
      {left}
    </span>
  );
}

function status(props: Props): string | null {
  const { game, yourTurn, seat, side } = props;
  const { o, round, fight, down } = game;
  if (game.end) return null;
  if (settled(game) || (!yourTurn && !round && o.turning !== 'tap')) return notice(game);
  if (yourTurn) {
    if (o.hand) {
      const name = shared(props) ? `${props.seats[seat!]!.name}, choose` : 'Choose';
      return `${name} ${round ? 'the card that fights' : 'a card to send'}`;
    }
    const laid = Math.min(down, game.counts[seat!]! - 1);
    return laid > 0 ? `Tap: ${NUMBERS[laid]} down, one up` : round ? 'Tap: your last card fights' : 'Tap your pile';
  }
  if (round && !fight.includes(side)) return `${fight.map((one) => nameOf(props, one)).join(' and ')} are at war`;
  // A computer player turns its card at once: that is not worth a line.
  return !o.hand && game.wait.every((one) => props.seats[one]!.bot) ? '' : null;
}

export default defineView<Seen, Move>({ View, Extra, status, ends: 2300 });
