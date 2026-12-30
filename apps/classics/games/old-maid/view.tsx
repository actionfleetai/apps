import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { cardName, isJoker, type Card as CardId } from '../../kit/rules/cards.ts';
import { Did, Heap, Left, nameOf, Rank, rankWords, says, type ShedProps } from '../../kit/engines/shedding/view.tsx';
import { Button, Card, defineView, Part, useKit } from '../../kit/web/index.ts';
import { loser, match, partners, source, type Move, type State, type View as Seen } from './rules.ts';

type Props = ShedProps<State, Move>;

/** "Ben’s", "your". */
const whose = (props: Props, seat: number) => (nameOf(props, seat) === 'You' ? 'your' : `${nameOf(props, seat)}’s`);
/** Who is looking. On one device `side` stays with the first player, whoever has it in hand. */
const me = ({ seat, side }: Props) => seat ?? side;
const the = (card: CardId) => (isJoker(card) ? 'the joker' : cardName(card));
/** Whose card is drawn now, or was, while its new owner looks for a place. */
const giver = ({ own, turn, ...at }: Seen) => (own.held.length ? own.drew!.from : source(at, turn));

// ---------- cards side by side, each with room for a finger ----------

interface Fit {
  width: number;
  card: number;
}
/** Where each of `n` cards lies: a fan, or some rows of them when one has no room. `least` is how much of a card is seen, `clear` what stays free at both ends. */
function spread(n: number, { width: all, card }: Fit, least: number, most: number, clear = 0) {
  const width = all - 2 * clear;
  const row = Math.max(1, Math.floor((width - card) / least) + 1);
  const rows = Math.max(1, Math.ceil(n / row));
  const each = Math.ceil(n / rows);
  const step = each > 1 ? Math.min(Math.max(card * most, 44), (width - card) / (each - 1)) : 0;
  const lean = Math.min(3.2, 26 / each);
  const spot = (k: number) => {
    const line = Math.floor(k / each);
    const off = (k % each) - (Math.min(each, n - line * each) - 1) / 2;
    return { left: all / 2 - card / 2 + off * step, top: line * card * 0.78 + off * off * step * lean * 0.0087, rotate: `${off * lean}deg` };
  };
  return { spot, step, high: Math.max(...Array.from({ length: n }, (_, k) => spot(k).top), 0) + card * 1.4 };
}

interface FanProps {
  n: number;
  least?: number;
  most?: number;
  clear?: number;
  label: string;
  spot?: string;
  class?: string;
  card(k: number): ComponentChildren;
  children?(place: ReturnType<typeof spread>, fit: Fit): ComponentChildren;
}
function Fan({ n, least = 44, most = 0.74, clear = 0, label, spot, card, children, class: extra = '' }: FanProps) {
  const box = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<Fit>({ width: 0, card: 0 });
  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => {
      const next = { width: el.clientWidth, card: el.querySelector<HTMLElement>('.fan-size')!.offsetWidth };
      setFit((now) => (now.width === next.width && now.card === next.card ? now : next));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    watch.observe(el.querySelector('.fan-size')!);
    return () => watch.disconnect();
  }, []);
  const place = spread(n, fit, least, most, clear);
  return (
    <div class={`fan ${extra}`} ref={box} role="group" aria-label={label} data-spot={spot} style={{ height: `${place.high}px` }}>
      <i class="fan-size" />
      {fit.width > 0 && Array.from({ length: n }, (_, k) => {
        const { left, top, rotate } = place.spot(k);
        return <div key={k} class="in-fan" style={{ left: `${left}px`, top: `${top}px`, rotate }}>{card(k)}</div>;
      })}
      {fit.width > 0 && children?.(place, fit)}
    </div>
  );
}

// ---------- the table ----------

/** The backs that somebody draws from. */
function Neighbour({ of, ...props }: Props & { of: number }) {
  const { game, moves, play } = props;
  const { drew } = game.own;
  const n = game.hands[of]!.length;
  const can = moves?.some((move) => move.draw !== undefined);
  return (
    <section class={`neighbour${can ? ' open' : ''}`}>
      <h3>{n ? <>{whose(props, of)} cards</> : says(props, of, 'are safe', 'is safe')}</h3>
      <Fan key={of} n={n} label={`${whose(props, of)} cards, face down`} card={(k) => <Card card={null} label={`Card ${k + 1} of ${n}`} {...(can && { can, onTap: () => void play({ draw: k }) })} />}>
        {(_, fit) => {
          if (!drew) return null;
          // Where the last card drawn lay, for it to fly from.
          const { left, top } = spread(drew.of, fit, 44, 0.74).spot(drew.at);
          return <i class="taken" data-spot="taken" style={{ left: `${left}px`, top: `${top}px` }} />;
        }}
      </Fan>
    </section>
  );
}

/** What just happened, in a few words. */
function news(props: Props): string {
  const { game, last, seat } = props;
  const { drew } = game.own;
  if (game.phase === 'pairs' || !drew) {
    const play = game.pile.at(-1);
    const one = last?.notes.filter((note) => note.kind === 'place').length === 1;
    return play ? `${says(props, play.by, 'laid', 'laid')} down ${one ? rankWords(play.cards[0]!, 2) : 'pairs'}` : '';
  }
  const { by, from, card, pair } = drew;
  const safe = (last?.notes ?? []).flatMap((note) => (note.kind === 'good' ? [(note.data as { seat: number }).seat] : []));
  const then = safe.length ? `. ${safe.map((one) => nameOf(props, one)).join(' and ')} ${safe.length > 1 || nameOf(props, safe[0]!) === 'You' ? 'are' : 'is'} safe` : '';
  if (pair) return `${says(props, by, 'drew', 'drew')} ${rankWords(card!)}: a pair${then}`;
  if (card === null) return `${says(props, by, 'drew', 'drew')} from ${nameOf(props, from)}: no pair${then}`;
  const odd = partners(game, card) ? '' : ', the odd card';
  return seat === by ? `You drew ${the(card)}${odd || ': no pair'}${then}` : `${nameOf(props, by)} took ${whose(props, from)} ${the(card).replace('the ', '')}${odd}${then}`;
}

/** The odd card, for whoever can know it. */
const Mark = () => <Part name="odd" class="brooch" label="It has no partner" />;

/** The pairs in their tray; at its left the card that was taken out, at its right the one just drawn. */
function Middle(props: Props) {
  const { game, seat, over } = props;
  const { held, drew, aside } = game.own;
  const last = game.pile.at(-1);
  const taken = drew?.from === me(props) ? 'mine' : 'taken';
  const out = game.o.odd === 'queen' ? 11 : game.o.odd === 'mystery' ? aside[0]! : undefined;
  const mine = held.length > 0 && drew!.by === seat;
  return (
    <div class="middle">
      <div class="beside">
        {out !== undefined && <><Card card={out} name="aside" /><small>{over || out !== null ? 'Taken out' : 'Taken out unseen'}</small></>}
      </div>
      <Heap {...props} empty="" mark={<Part name="tray" class="tray-art" />} note={news(props)} flies={(card, by) => ({ from: drew?.pair && last?.cards[0] === drew.card && card === drew.card ? taken : `seat-${by}` })} />
      <div class="beside">
        {held.length > 0 && !over && (
          <>
            <Card card={mine ? held[0]! : drew!.card} name="drawn" from={taken} gone={`seat-${drew!.by}`}>{drew!.card !== null && !partners(game, drew!.card) && <Mark />}</Card>
            <small>{mine ? 'You drew' : `${nameOf(props, drew!.by)} drew`}</small>
          </>
        )}
      </div>
    </div>
  );
}

/** Your own cards. First you tap those that have a partner; later you choose the place of a card you drew. */
function Mine(props: Props) {
  const { game, moves, play, table, seat } = props;
  const side = me(props);
  const kit = useKit();
  const [near, setNear] = useState<{ n: number; card: CardId } | null>(null);
  const hand = seat === null ? game.hands[side]! : game.hand;
  const n = hand.length;
  if (!n && game.phase === 'play') return <p class="safe">{nameOf(props, side) === 'You' ? 'You are safe: no cards left' : `${nameOf(props, side)} is safe`}</p>;
  const pairing = game.phase === 'pairs';
  const pairs = moves?.flatMap((move) => (move.cards ? [move.cards] : [])) ?? [];
  const places = moves?.filter((move) => move.put !== undefined).length ?? 0;
  const mates = (card: CardId) => pairs.filter((pair) => pair.includes(card));
  // Of three alike, the first tap picks one, and the second says with which it goes.
  const picked = near?.n === table.n ? near.card : null;
  const tap = (card: CardId) => {
    const able = mates(card);
    if (!able.length) return kit.say(`Nothing in your hand goes with ${the(card)}`);
    if (picked === card) return setNear(null);
    if (picked !== null && match(game.o, picked, card)) return void play({ cards: able.find((pair) => pair.includes(picked))! });
    if (able.length === 1) return void play({ cards: able[0]! });
    kit.sound('tap');
    setNear({ n: table.n, card });
  };
  return (
    <section class="shed-hand">
      <div class="shed-do">
        {pairing && moves && <Button kind="main" data-can onClick={() => void play({ all: true })}>{!pairs.length ? 'No pairs: go on' : pairs.length === 1 ? 'Lay down my pair' : 'Lay down all my pairs'}</Button>}
        {places > 0 && <Button data-can onClick={() => void play({ put: Math.floor(Math.random() * places) })}>Anywhere</Button>}
      </div>
      <Fan
        n={n} least={pairing ? 32 : 36} most={places ? 1.3 : 0.74} clear={places ? 14 : 0} label="Your cards" spot="mine" class={places ? 'placing' : ''}
        card={(k) => {
          const card = hand[k] ?? null;
          if (card === null) return <Card card={null} />;
          const can = mates(card).length > 0;
          return (
            <Card key={card} card={card} from="pile" dim={pairs.length > 0 && !can} picked={picked === card} {...(pairing && moves && { can, onTap: () => tap(card) })}>
              {!pairing && !partners(game, card) && <Mark />}
            </Card>
          );
        }}
      >
        {({ spot, step, high }, { card }) => Array.from({ length: places }, (_, put) => {
          // Before the card that lies there now; the last place is after them all.
          const end = put === n;
          const { left, top, rotate } = spot(end ? n - 1 : put);
          const shift = n === 1 ? card * 0.15 : Math.max(0, step - card) / 2;
          const x = end ? left + card + shift : left - shift;
          const said = put === 0 ? 'First' : end ? 'Last' : `Between ${cardName(hand[put - 1]!)} and ${cardName(hand[put]!)}`;
          return <button key={put} type="button" class="gap" data-can data-place={said} aria-label={said} style={{ left: `${x}px`, top: `${top}px`, rotate, height: `${card * (top < high - card * 1.8 ? 0.76 : 1.4)}px` }} onClick={() => void play({ put })} />;
        })}
      </Fan>
    </section>
  );
}

/** The end: the odd card, face up at last. Nobody has it for certain when a game is given up or stopped. */
function Reveal(props: Props) {
  const last = loser(props.game);
  if (last === null) return null;
  return (
    <section class="reveal">
      <h3>{says(props, last, 'are', 'is')} left with the odd card</h3>
      <Card card={props.game.hands[last]![0]!} from={`seat-${last}`}><Mark /></Card>
    </section>
  );
}

function View(props: Props) {
  const { game, over, seats } = props;
  const side = me(props);
  const from = giver(game);
  // While somebody draws from you, you look at the hand that you will draw from.
  const shown = from === side && !game.out.includes(side) ? source(game, side) : from;
  const most = Math.max(...game.hands.map((hand: unknown[]) => hand.length));
  return (
    <div class={`shed maid${game.phase === 'pairs' ? ' pairing' : over ? ' over' : game.out.includes(side) ? ' watching' : ''}`} data-rows={game.phase === 'pairs' || most <= 7 ? 1 : most <= 14 ? 2 : 3} data-seats={seats.length}>
      {over ? <Reveal {...props} /> : game.phase === 'play' && <Neighbour {...props} of={shown} />}
      <Middle {...props} />
      {!over && <Mine {...props} />}
    </div>
  );
}

function Extra({ game, of }: Props & { of: number }) {
  const { held, drew } = game.own;
  const n = game.hands[of]!.length + (game.turn === of ? held.length : 0);
  const did = game.phase === 'play' && drew?.by === of && (drew.pair ? 'pair' : '+1');
  return (
    <>
      {n ? <Left n={n} /> : <Rank>safe</Rank>}
      {did && <Did>{did}</Did>}
    </>
  );
}

function status(props: Props): string | null {
  const { game, moves, yourTurn, over } = props;
  if (over) return null;
  if (game.phase === 'pairs') return !yourTurn ? 'Waiting for the others' : moves!.length > 1 ? 'Tap your pairs to lay them down' : 'You have no pairs';
  const held = game.own.held.length > 0;
  if (yourTurn) return held ? 'Choose a place for the card you drew' : `Draw one of ${whose(props, source(game, game.turn))} cards`;
  const who = nameOf(props, game.turn);
  return held ? `${who} finds a place for the card` : `${who} draws from ${nameOf(props, source(game, game.turn)).replace('You', 'you')}`;
}

export default defineView<Seen, Move>({ View, Extra, status, ends: 2800 });
