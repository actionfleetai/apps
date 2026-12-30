import { useEffect, useRef, useState } from 'preact/hooks';
import { cardName, cardWords, rank, suit, SUITS, type Card as CardId } from '../../kit/rules/cards.ts';
import { Did, Left, nameOf, Rank, rankWords, says, useOnly, type ShedProps } from '../../kit/engines/shedding/view.tsx';
import { Button, Card, defineView, Hand, Part, useKit } from '../../kit/web/index.ts';
import { beats, open, pairs, type Move, type State, type View as Seen } from './rules.ts';

type Props = ShedProps<State, Move>;

const SIGNS = '♣♦♥♠';
/** "7♥", "two sevens". */
const few = (cards: readonly CardId[]): string => (cards.length === 1 ? cardName(cards[0]!) : rankWords(cards[0]!, cards.length));
const many = (n: number): string => (n === 1 ? '1 card' : `${n} cards`);
/** "you", in the middle of a sentence. */
const whom = (props: Props, seat: number): string => nameOf(props, seat).replace(/^You$/, 'you');

/** What just happened. */
function news(props: Props): string {
  const { game, last, over } = props;
  if (over) {
    const [loser, ...more] = game.hands.flatMap((_, seat) => (over.winners.includes(seat) ? [] : [seat]));
    return more.length ? 'Nobody is the last with cards' : says(props, loser!, 'are last with cards', 'is last with cards');
  }
  const { own, pile, closed, did } = game;
  const top = pile.at(-1);
  if (!top) {
    const took = last?.notes.find((note) => note.kind === 'take')?.data as { seat: number; n: number } | undefined;
    if (took) return `${says(props, took.seat, 'took', 'took')} ${many(took.n)}`;
    if (own.fought) return says(props, did.indexOf('took'), 'took the cards', 'took the cards');
    return own.shown < 0 ? 'Nobody has a trump' : `${says(props, game.turn, 'have', 'has')} the lowest trump, ${cardName(own.shown)}`;
  }
  if (closed) return `${says(props, did.indexOf('beat all'), 'beat', 'beat')} ${pairs(game).length === 1 ? 'the attack' : 'them all'}`;
  const laid = (last?.notes.find((note) => note.kind === 'discard')?.data as { cards: CardId[] } | undefined)?.cards ?? top.cards;
  if (own.taking && did[own.defender] === 'takes' && !last?.notes.some((note) => note.kind === 'discard')) return says(props, own.defender, 'take the cards', 'takes the cards');
  if (top.on !== undefined) return `${says(props, top.by, 'beat', 'beats')} ${cardName(top.on)} with ${cardName(top.cards[0]!)}`;
  if (did[top.by] === 'passed on') return `${says(props, top.by, 'pass it on', 'passes it on')} with ${few(laid)}`;
  return `${says(props, top.by, pile.length === laid.length ? 'play' : 'throw in', pile.length === laid.length ? 'plays' : 'throws in')} ${few(laid)}`;
}

/** Why a card in your hand cannot be played, for whoever taps it. */
function whyNot({ game, seat }: Props, card: CardId): string {
  const { own } = game, left = open(game);
  if (seat !== own.defender) return `There is no ${rankWords(card).replace(/^an? /, '')} on the table`;
  return `${cardName(card)} does not beat ${left.length === 1 ? cardName(left[0]!) : 'any of these'}`;
}

/** The stock, with the trump that lies face up under it. Once that is drawn, the sign of its suit stays. */
function Stock({ game }: Props) {
  const { stock, own } = game;
  const trumps = SUITS[own.trump]!;
  return (
    <div class="stock">
      <div class="stock-cards" data-spot="stock" role="img" aria-label={`${many(stock.length)} to draw. ${trumps} are trumps${stock.length ? `: ${cardWords(stock[0]!)} lies under the stock` : ''}`}>
        {stock.length > 0 ? <div class="under"><Card card={stock[0]!} /></div> : <Part name={`trump-${trumps}`} class="trump" />}
        {stock.length > 1 && <Card card={null} />}
        {stock.length > 0 && <b class="count">{stock.length}</b>}
      </div>
      <span class="label" aria-hidden="true">{SIGNS[own.trump]} trumps</span>
    </div>
  );
}

/** The cards that were beaten: out of the game, and everyone may know how many. */
function Beaten({ game }: Props) {
  const n = game.gone.length + (game.closed ? game.pile.length : 0);
  return (
    <div class="beaten" role="img" aria-label={`${many(n)} beaten and out of the game`}>
      <div class="beaten-cards" data-spot="beaten" aria-hidden="true">{game.gone.length > 0 && [0, 1, 2].map((k) => <Part key={k} name="back" />)}</div>
      <span class="label" aria-hidden="true">{n ? `${n} beaten` : 'Beaten'}</span>
    </div>
  );
}

/** How far up a card has to be pulled to be let go on the table, in px. */
const FAR = 44;
/** Cards of the hand that can be pulled onto the table. A tap stays a tap. */
function useDrag(can: boolean, drop: (card: CardId, on: CardId | null) => Promise<void> | void) {
  const held = useRef<{ card: CardId; el: HTMLElement; x: number; y: number; moved: boolean } | null>(null);
  const back = (el: HTMLElement) => {
    el.style.translate = '';
    delete el.dataset.held;
  };
  const stop = () => {
    if (held.current) back(held.current.el);
    held.current = null;
  };
  return {
    onPointerDown(event: PointerEvent) {
      const el = (event.target as Element).closest<HTMLElement>('.hand .card');
      const card = Number(el?.dataset.fly?.slice('card-'.length) ?? -1);
      if (el && event.isPrimary && !event.button && card >= 0 && can) held.current = { card, el, x: event.clientX, y: event.clientY, moved: false };
    },
    onPointerMove(event: PointerEvent) {
      const one = held.current;
      if (!one) return;
      const x = event.clientX - one.x, y = event.clientY - one.y;
      if (!one.moved && Math.hypot(x, y) < 8) return;
      if (!one.moved) {
        one.moved = true;
        one.el.dataset.held = '';
        // From here on the card hears nothing of it, so that letting go is no tap as well.
        (event.currentTarget as Element).setPointerCapture(event.pointerId);
      }
      one.el.style.translate = `${x}px ${y}px`;
    },
    async onPointerUp(event: PointerEvent) {
      const one = held.current;
      if (!one?.moved || one.y - event.clientY < FAR) return stop();
      held.current = null;
      const under = document.elementsFromPoint(event.clientX, event.clientY).map((el) => el.closest<HTMLElement>('.pair')).find(Boolean);
      // It flies on from where it was let go.
      one.el.dispatchEvent(new CustomEvent('placed', { bubbles: true }));
      await drop(one.card, under ? Number(under.dataset.card) : null);
      back(one.el);
    },
    onPointerCancel: stop,
  };
}

function View(props: Props) {
  const { game, moves, play, hint, seat, side, table } = props;
  const { own, closed } = game;
  const kit = useKit();
  const [pick, setPick] = useState<{ n: number; cards: CardId[] }>({ n: -1, cards: [] });
  useEffect(() => void (hint?.cards && setPick({ n: table.n, cards: hint.cards })), [hint]);
  // The others may add a card at any time while you choose what to throw in: what you picked stays, as long as it may be played.
  const able = moves?.filter((move) => move.cards) ?? [];
  const alike = (a: readonly CardId[], b: readonly CardId[]) => a.length === b.length && a.every((card) => b.includes(card));
  const now = able.some((move) => alike(move.cards!, pick.cards)) && (pick.n === table.n || seat !== own.defender) ? pick.cards : [];
  const chosen = able.filter((move) => alike(move.cards!, now));
  useOnly(props, (move) => !!move.done);

  const usable = (card: CardId) => able.some((move) => move.cards!.includes(card));
  const refuse = (text: string) => {
    kit.sound('refuse');
    kit.say(text);
  };
  /** What is picked once this card is too: others of its rank stay where they may go along, any other card is put back. */
  const along = (card: CardId): CardId[] => {
    const more = now.includes(card) ? now : [...now, card];
    return able.some((move) => alike(move.cards!, more)) ? more : [card];
  };
  const tap = (card: CardId) => {
    if (!moves) return;
    if (!usable(card)) return refuse(whyNot(props, card));
    kit.say('');
    kit.sound('tap');
    const rest = now.filter((one) => one !== card);
    const off = now.includes(card) && (!rest.length || able.some((move) => alike(move.cards!, rest)));
    setPick({ n: table.n, cards: off ? rest : along(card) });
  };
  /** A card let go over the table is played, on the card under it if that is one to beat. */
  const drop = async (card: CardId, on: CardId | null) => {
    if (!usable(card)) return refuse(whyNot(props, card));
    const cards = along(card), ways = able.filter((move) => alike(move.cards!, cards));
    const hit = ways.find((move) => move.on !== undefined && move.on === on);
    if (!hit && on !== null && left.includes(on) && !beats(card, on, own.trump) && !ways.some((move) => move.pass)) return refuse(`${cardName(card)} does not beat ${cardName(on)}`);
    const move = hit ?? (ways.length === 1 ? ways[0]! : null);
    if (move) await play(move);
    // It could go in more than one way: the buttons and the cards to beat say which.
    else setPick({ n: table.n, cards });
  };
  const drag = useDrag(!!moves, drop);
  const strike = chosen.filter((move) => move.on !== undefined);
  const attack = chosen.find((move) => move.on === undefined && !move.pass), pass = chosen.find((move) => move.pass);
  const lies = pairs(game), left = open(game);
  const defends = seat !== null && seat === own.defender;
  const goes = closed ? 'beaten' : `seat-${own.defender}`;
  const beaten = lies.map(({ card, by }, k) => {
    const hit = strike.find((move) => move.on === card);
    return (
      <div class="pair" key={k} data-card={card} data-open={(!closed && by === null && !own.taking) || undefined}>
        <Card
          card={card} from={`seat-${game.pile.find((one) => one.cards[0] === card)!.by}`} gone={goes}
          {...(hit && { can: true, onTap: () => void play(hit), class: `target${hint?.on === card ? ' hinted' : ''}` })}
        />
        {by !== null && <Card card={by} from={`seat-${game.pile.find((one) => one.cards[0] === by)!.by}`} gone={goes} class="over" />}
      </div>
    );
  });
  // At the end, whoever is out sees what the last one was left with.
  const held = props.over && !game.hand.length ? ((game.hands.find((hand) => hand.length) ?? []) as CardId[]) : game.hand;
  const who = props.over ? '' : `${nameOf(props, game.turn)} ${nameOf(props, game.turn) === 'You' ? 'attack' : 'attacks'} ${whom(props, own.defender)}`;
  return (
    <div class="shed durak" data-seats={game.seats}>
      <Stock {...props} />
      <div class="news">
        <b>{who}</b>
        <span key={table.n}>{news(props)}</span>
      </div>
      <Beaten {...props} />
      <div class="field" data-spot="field" data-closed={(closed && lies.length > 0) || undefined} style={{ '--n': lies.length }} role="group" aria-label={lies.length ? 'The attack' : 'No cards on the table'}>
        <div class="fight" data-n={lies.length}>
          {beaten}
          {!lies.length && !props.over && <span class="none" />}
        </div>
      </div>
      {seat === null ? (
        <Hand cards={Array(game.hands[side]!.length).fill(null)} label="Cards, face down" />
      ) : (
        <div class="shed-hand" {...drag}>
          <div class="shed-do">
            {attack && <Button kind="main" data-can onClick={() => void play(attack)}>{closed ? 'Attack with' : 'Throw in'} {few(now)}</Button>}
            {strike.length > 0 && (left.length === 1 ? <Button kind="main" data-can onClick={() => void play(strike[0]!)}>Beat {cardName(left[0]!)}</Button> : <span class="ask">Tap the card to beat</span>)}
            {pass && <Button kind={strike.length ? 'plain' : 'main'} data-can class={hint?.pass ? 'hinted' : ''} onClick={() => void play(pass)}>Pass on{now.length > 1 ? ` ${few(now)}` : ''}</Button>}
            {moves?.some((move) => move.take) && <Button kind={moves.length === 1 ? 'main' : 'plain'} data-can class={hint?.take ? 'hinted' : ''} onClick={() => void play({ take: true })}>Take{game.pile.length > 1 ? ` ${game.pile.length}` : ''}</Button>}
            {moves?.some((move) => move.done) && <Button data-can class={hint?.done ? 'hinted' : ''} onClick={() => void play({ done: true })}>Done</Button>}
          </div>
          {held.length > 0 && <Hand cards={held} rows={3} can={usable} mark={(card) => (suit(card) === own.trump ? 'is-trump' : undefined)} picked={now} onTap={tap} label={held === game.hand ? (defends ? 'Your cards, to defend with' : 'Your cards') : 'The last cards'} />}
        </div>
      )}
    </div>
  );
}

function Extra({ game, of, over }: Props & { of: number }) {
  const did = game.did[of];
  const role = over || game.out.includes(of) ? null : of === game.own.defender ? 'defender' : of === game.turn ? 'attacker' : null;
  return (
    <>
      {game.out.includes(of) ? <Rank>safe</Rank> : <Left n={game.hands[of]!.length} />}
      {role && <Part name={role} class="role" label={role === 'defender' ? 'Defends' : 'Attacks'} />}
      {did && !over && <Did>{did}</Did>}
    </>
  );
}

function status(props: Props): string | null {
  const { game, moves, yourTurn, seat, over } = props;
  if (over) return null;
  if (seat !== null && game.out.includes(seat)) return 'You are out, and safe';
  const { defender, taking } = game.own;
  if (!yourTurn || !moves) return seat === defender && !game.closed && !props.turn.includes(defender) ? `${props.turn.length === 1 ? nameOf(props, props.turn[0]!) : 'The others'} may add more` : null;
  if (game.closed) return `Attack ${whom(props, defender)} with any card`;
  if (seat === defender) {
    const left = open(game);
    if (moves.length === 1) return left.length === 1 ? 'You cannot beat it: take it' : 'You cannot beat these: take them';
    return `${left.length === 1 ? `Beat ${cardName(left[0]!)}` : left.length === 2 ? 'Beat both cards' : `Beat all ${left.length} cards`}${moves.some((move) => move.pass) ? ', pass it on' : ''} or take`;
  }
  if (moves.length === 1) return 'You have nothing to throw in';
  return taking ? `${nameOf(props, defender)} takes. Give more, or say done` : 'Throw in a rank from the table, or say done';
}

export default defineView<Seen, Move>({ View, Extra, status, hint: true, ends: 2000 });
