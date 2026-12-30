import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { cardWords, rank, type Card as CardId } from '../../kit/rules/cards.ts';
import { Button, Card, defineView, Part, still, useKit, type PlayProps } from '../../kit/web/index.ts';
import type { Move, Play, View as Seen } from './rules.ts';

type Props = PlayProps<Seen, Move>;

// The rules in small: a view may only take types from them.
const value = (card: CardId) => (rank(card) >= 10 ? rank(card) - 2 : rank(card) + 1);
const isCoin = (card: CardId) => Math.floor(card / 13) === 1;
const SEVEN_OF_COINS = 19;
const sideOf = (seat: number, seats: number) => (seats === 4 ? seat % 2 : seat);
const inOrder = (cards: readonly CardId[]) => [...cards].sort((a, b) => value(a) - value(b) || a - b);
const sumOf = (cards: readonly CardId[]) => inOrder(cards).map(value).join(' + ');

const nameOf = ({ seats }: Props, seat: number) => (seats[seat]!.you && seats.filter((one) => one.you).length === 1 ? 'You' : seats[seat]!.name);
const isYou = (props: Props, seat: number) => nameOf(props, seat) === 'You';

/** Whether the skin has the Italian pack, whose cards say what they are worth. On a French court it is added. */
const useItalian = () => useKit().skin.parts['diamonds-7']?.pack === 'osteria';
const ITALIAN = { suits: ['clubs', 'coins', 'cups', 'swords'], ranks: ['page', 'knight', 'king'] };
function useWords(): (card: CardId) => string {
  const italian = useItalian();
  return (card) => {
    const court = rank(card) >= 10;
    if (!italian) return `${cardWords(card)}${court ? `, worth ${value(card)}` : ''}`;
    const name = court ? ITALIAN.ranks[rank(card) - 10] : value(card) === 1 ? 'ace' : value(card);
    return `${name} of ${ITALIAN.suits[Math.floor(card / 13)]}${court ? `, worth ${value(card)}` : ''}`;
  };
}
function Worth({ card }: { card: CardId }) {
  return useItalian() || rank(card) < 10 ? null : <b class="worth">{value(card)}</b>;
}

// ---------- what just happened, once more and slowly ----------

/** 0: the card has come down beside what it takes. 1: those are gone, and what is left waits to go to whoever took last. 2: the table as it is. */
type Stage = 0 | 1 | 2;
const SHOWN = 1150, LEFT = 900;

function useStage({ game, table, last, seats }: Props): Stage {
  const play = game.last;
  // On a shared device the next player has not seen the last card yet.
  const [seen, setSeen] = useState<{ n: number; stage: Stage }>(() => ({ n: seats.filter((one) => one.you).length > 1 ? -1 : table.n, stage: 2 }));
  const news = !!play && (play.take.length > 0 || !!game.end) && !still() && !last?.notes.some((note) => note.kind === 'undo' || note.kind === 'begin');
  const stage: Stage = !news ? 2 : seen.n === table.n ? seen.stage : 0;
  useEffect(() => {
    if (stage === 2) {
      if (seen.n !== table.n) setSeen({ n: table.n, stage: 2 });
      return;
    }
    const next: Stage = stage === 0 && play!.rest.length ? 1 : 2;
    const timer = setTimeout(() => setSeen({ n: table.n, stage: next }), stage === 0 ? SHOWN : LEFT);
    return () => clearTimeout(timer);
  }, [table.n, stage]);
  return stage;
}

/** What lies on the table at that moment, and the capture that is being shown. */
function shown(game: Seen, stage: Stage): { open: CardId[]; over: Play | null } {
  const play = game.last;
  if (!play || stage === 2) return { open: game.table, over: null };
  if (play.take.length && stage === 0) return { open: play.before, over: play };
  return { open: play.take.length ? play.before.filter((card) => !play.take.includes(card)) : [...play.before, play.card], over: null };
}

/** The line above the table: who played what, and what it took. */
function News({ props, stage }: { props: Props; stage: Stage }) {
  const { game } = props;
  const play = game.last;
  if (!play) return <p class="news">The cards are dealt</p>;
  const who = nameOf(props, play.seat);
  if (stage === 1) return <p class="news" key="rest">{isYou(props, play.to) ? 'You took last, and get the rest' : `${nameOf(props, play.to)} took last, and gets the rest`}</p>;
  const cards = play.take.length ? inOrder(play.take) : [play.card];
  return (
    <p class="news" key={props.table.n}>
      <b>{who}</b> {play.take.length ? 'took' : 'laid'}{' '}
      {cards.length > 4 ? `${cards.length} cards` : cards.map((card) => <Mini key={card} card={card} />)}
      {play.take.length > 0 && <> with <Mini card={play.card} /></>}
    </p>
  );
}

// ---------- the table ----------

/** The brush goes over the table, and is gone. */
function Swept() {
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setGone(true), 2800);
    return () => clearTimeout(timer);
  }, []);
  return gone ? null : <p class="swept"><Part name="sign-scopa" /><b>Scopa</b></p>;
}

interface Choosing {
  card: CardId;
  /** The ways it may take that fit what was tapped on the table. */
  ways: Move[];
  tapped: CardId[];
}

/**
 * How many cards lie side by side, and how large they are: that is worked out
 * for `cols` and `rows`, so that they keep their size while there are few.
 * `tall` is for a table higher than it is wide, `wide` for the others, and
 * `low` for the strip that a phone on its side leaves.
 */
function layout(many: number): Record<string, number> {
  const tall = many <= 6 ? 3 : many === 9 ? 3 : 4;
  const wide = many <= 4 ? 4 : many <= 10 ? 5 : 7;
  const low = Math.max(4, Math.min(8, many));
  return {
    '--tall-cols': tall, '--tall-rows': Math.max(2, Math.ceil(many / tall)), '--tall-row': many === 4 ? 2 : tall, '--wide-cols': wide, '--wide-rows': Math.ceil(many / wide) || 1, '--wide-row': many === 6 || many === 8 ? many / 2 : wide,
    '--low-cols': low, '--low-rows': Math.ceil(many / low) || 1,
  };
}

function Table({ props, stage, choosing, onTap }: { props: Props; stage: Stage; choosing: Choosing | null; onTap(card: CardId): void }) {
  const { game, last, hint, table, moves } = props;
  const kit = useKit();
  const words = useWords();
  const { open, over } = shown(game, stage);
  const from = game.last ? `seat-${game.last.seat}` : 'stock';
  const gone = stage < 2 ? `seat-${stage === 0 && over ? over.seat : game.last!.to}` : `seat-${game.last?.seat ?? 0}`;
  const fresh = stage === 2 && game.last && !game.last.take.length ? game.last.card : -1;
  const able = new Set(choosing?.ways.flatMap((way) => way.take!) ?? []);
  const taken = new Set([...(over?.take ?? []), ...(choosing?.tapped ?? []), ...(hint?.take ?? [])]);
  return (
    <div class={`cloth${over ? ' taking' : ''}`} style={layout(open.length)}>
      <div class="lie" role="group" aria-label="On the table" onClick={() => moves && !game.end && !choosing && kit.say('Tap a card in your hand. Below it you read what it takes.')}>
        {open.map((card) => (
          <div class="place" key={card}>
            <Card
              card={card} label={words(card)} from={game.last ? from : 'stock'} gone={gone} picked={taken.has(card)} dim={!!choosing && !able.has(card)}
              class={card === fresh ? 'fresh' : ''} {...(able.has(card) && { can: true, onTap: () => onTap(card) })}
            >
              <Worth card={card} />
            </Card>
            {over && card === open.find((one) => over.take.includes(one)) && (
              <Card card={over.card} label={words(over.card)} from={from} gone={gone} class="over"><Worth card={over.card} /></Card>
            )}
          </div>
        ))}
      </div>
      {game.last?.sweep && last?.notes.some((note) => note.kind === 'good') && (
        <Swept key={table.n} />
      )}
      {!open.length && !game.last?.sweep && <p class="bare">The table is empty</p>}
    </div>
  );
}

/** A card that can take in more ways than one: each way as a button. */
function Choose({ choosing, props }: { choosing: Choosing; props: Props }) {
  const { play, hint } = props;
  const words = useWords();
  const box = useRef<HTMLDivElement>(null);
  // The ways come before the hand on the page: whoever plays by keyboard is taken there.
  useEffect(() => {
    if (document.activeElement?.matches('.held :focus-visible')) box.current!.querySelector('button')!.focus();
  }, [choosing.card]);
  return (
    <div class="choose" ref={box} role="group" aria-label={`Choose what your ${value(choosing.card)} takes`}>
      <span>Take</span>
      {choosing.ways.map((way) => (
        <button key={String(way.take)} type="button" data-can class={hint && String(hint.take) === String(way.take) ? 'hinted' : ''} aria-label={way.take!.map(words).join(' and ')} data-place={sumOf(way.take!)} onClick={() => void play(way)}>
          {inOrder(way.take!).map((card, n) => (
            <span key={card}>{n > 0 && <i>+</i>}<Mini card={card} /></span>
          ))}
        </button>
      ))}
    </div>
  );
}
/** A card as a small tag: what it is worth, and its suit. */
function Mini({ card }: { card: CardId }) {
  const words = useWords();
  return <span class="mini" role="img" aria-label={words(card)}><b>{value(card)}</b><Part name={`sign-${ITALIAN.suits[Math.floor(card / 13)]}`} /></span>;
}

// ---------- your hand ----------

function Hand({ props, dealt, choosing, onTap }: { props: Props; dealt: boolean; choosing: Choosing | null; onTap(card: CardId): void }) {
  const { game, moves, hint, over } = props;
  const words = useWords();
  const cards = dealt ? game.hand : [];
  // A card that is played takes the keyboard's focus with it: the next card in the hand gets it.
  const box = useRef<HTMLDivElement>(null);
  const place = useRef(-1);
  useLayoutEffect(() => {
    const all = box.current?.querySelectorAll('button');
    if (place.current >= 0 && all?.length && document.activeElement === document.body) all[Math.min(place.current, all.length - 1)]!.focus();
  }, [cards.length, moves]);
  if (game.end || (!game.hand.length && !game.counts.some(Boolean) && over)) return null;
  const lastCard = !game.stock && game.counts.reduce((all, one) => all + one, 0) === 1;
  const full = props.options.deal !== 'three';
  /** Under each card: what it does if you play it. */
  const does = (card: CardId) => {
    const ways = moves?.filter((move) => move.card === card) ?? [];
    if (!ways.length) return null;
    const take = ways[0]!.take!;
    if (ways.length > 1) return <small class="takes">{full ? `${ways.length} ways` : `takes, ${ways.length} ways`}</small>;
    if (!take.length) return <small>{full ? 'lay' : 'lay down'}</small>;
    const aceAll = value(card) === 1 && take.some((one) => value(one) !== 1);
    if (take.length === game.table.length && !aceAll && !lastCard) return <small class="takes sweeps">scopa</small>;
    return <small class="takes">{aceAll ? 'takes all' : take.length > 3 ? `takes ${take.length}` : `${take.length > (full ? 1 : 2) ? '' : 'takes '}${sumOf(take)}`}</small>;
  };
  return (
    <div class={`held${full ? ' full' : ''}`} role="group" aria-label="Your cards" data-spot="hand" ref={box}>
      {cards.map((card, n) => (
        <div class="slot" key={card} onFocusCapture={(event) => (place.current = (event.target as HTMLElement).matches(':focus-visible') ? n : -1)}>
          <Card card={card} label={words(card)} from="stock" picked={choosing?.card === card || hint?.card === card} can={!!moves} dim={false} onTap={() => moves && onTap(card)}>
            <Worth card={card} />
          </Card>
          {does(card)}
        </div>
      ))}
    </div>
  );
}

// ---------- the end of a hand ----------

function Count(props: Props) {
  const { game, moves, play, over } = props;
  const end = game.end!;
  const seats = game.seats;
  const target = Number(props.options.target);
  const mine = sideOf(props.side, seats);
  const order = [...game.scores.keys()].sort((a, b) => Number(b === mine) - Number(a === mine) || a - b);
  const nameSide = (side: number) => {
    const at = [...Array(seats).keys()].filter((seat) => sideOf(seat, seats) === side).sort((a, b) => Number(b === props.side) - Number(a === props.side));
    return at.map((seat) => nameOf(props, seat)).join(' and ');
  };
  const best = (side: number) =>
    [1, 2, 3, 0].map((suit) => {
      const worths = game.taken[side]!.filter((card) => Math.floor(card / 13) === suit).map(value);
      return <span key={suit} class="of-suit"><Part name={`sign-${ITALIAN.suits[suit]}`} />{[7, 6, 1, 5, 4, 3, 2, 10, 9, 8].find((one) => worths.includes(one)) ?? '–'}</span>;
    });
  const rows: { name: string; more?: string; cell(side: number): string; under?(side: number): ComponentChildren; won(side: number): number }[] = [
    { name: 'Cards', cell: (side) => String(end.cards[side]), won: (side) => Number(end.most.cards === side) },
    { name: 'Coins', cell: (side) => String(end.coins[side]), won: (side) => Number(end.most.coins === side) },
    { name: 'Seven of coins', cell: (side) => (end.most.seven === side ? 'yes' : '–'), won: (side) => Number(end.most.seven === side) },
    { name: 'Primiera', cell: (side) => (end.prime[side] ? String(end.prime[side]) : 'a suit is missing'), under: best, won: (side) => Number(end.most.prime === side) },
    { name: 'Scopas', cell: (side) => String(end.sweeps[side]), won: (side) => end.sweeps[side]! },
    ...(props.options.napola ? [{ name: 'Napola', cell: (side: number) => (end.napola[side] ? `1 to ${end.napola[side]}` : '–'), won: (side: number) => end.napola[side]! }] : []),
  ];
  return (
    <div class="count-up">
      <table>
        <thead>
          <tr>
            <td />
            {order.map((side) => <th key={side} scope="col">{nameSide(side)}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name}>
              <th scope="row">{row.name}</th>
              {order.map((side) => (
                <td key={side}>
                  <div>
                    <span>{row.cell(side)}</span>
                    {row.won(side) > 0 && <b class="point">+{row.won(side)}</b>}
                  </div>
                  {row.under && <small>{row.under(side)}</small>}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">This hand</th>
            {order.map((side) => <td key={side}><b>{end.won[side]}</b></td>)}
          </tr>
          {target > 0 && (
            <tr class="so-far">
              <th scope="row">Total</th>
              {order.map((side) => <td key={side}><b>{game.scores[side]}</b>/{target}</td>)}
            </tr>
          )}
        </tfoot>
      </table>
      {!over && <Button kind="main" data-can={!!moves || undefined} disabled={!moves} onClick={() => void play({ deal: true })}>Deal the next hand</Button>}
    </div>
  );
}

function View(props: Props) {
  const { game, moves, play, table, hint } = props;
  const kit = useKit();
  const stage = useStage(props);
  const [mind, setMind] = useState<{ n: number; card: CardId; tapped: CardId[] } | null>(null);
  // The ways stand in the order in which their cards lie on the table.
  const lies = (way: Move) => Math.min(...way.take!.map((card) => game.table.indexOf(card)));
  const waysOf = (card: CardId) => (moves?.filter((move) => move.card === card) ?? []).sort((a, b) => (a.take?.length && b.take?.length ? lies(a) - lies(b) : 0));
  const box = useRef<HTMLDivElement>(null);
  const close = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !choosing) return;
    // The focus was on a way, which is gone now: it goes back to the card.
    box.current!.querySelector<HTMLElement>('.held .picked')?.focus();
    setMind(null);
  };
  // A hint for a card with several ways opens them too.
  const picked = mind?.n === table.n ? mind : hint?.card !== undefined && waysOf(hint.card).length > 1 ? { n: table.n, card: hint.card, tapped: [] } : null;
  const choosing: Choosing | null = picked && moves ? { card: picked.card, tapped: picked.tapped, ways: waysOf(picked.card).filter((way) => picked.tapped.every((card) => way.take!.includes(card))) } : null;

  const tapHand = (card: CardId) => {
    const ways = waysOf(card);
    if (ways.length === 1) return void play(ways[0]!);
    kit.sound('tap');
    setMind(mind?.n === table.n && mind.card === card ? null : { n: table.n, card, tapped: [] });
  };
  const tapTable = (card: CardId) => {
    const { tapped, card: own } = choosing!;
    const now = tapped.includes(card) ? tapped.filter((one) => one !== card) : [...tapped, card];
    const left = waysOf(own).filter((way) => now.every((one) => way.take!.includes(one)));
    if (left.length === 1) return void play(left[0]!);
    kit.sound('tap');
    setMind({ n: table.n, card: own, tapped: now });
  };
  if (game.end && stage === 2) return <div class="scopa ended"><Count {...props} /></div>;
  // New cards come once the last ones are cleared away.
  const dealt = !(stage < 2 && game.last?.dealt);
  return (
    <div class="scopa" ref={box} onKeyDown={close}>
      <div class="head">
        <News props={props} stage={stage} />
        <span class="stock" data-spot="stock" role="img" aria-label={`${game.stock} cards to be dealt`}>
          {game.stock > 0 && <><Part name="back" /><b>{game.stock}</b></>}
        </span>
      </div>
      <Table props={props} stage={stage} choosing={choosing} onTap={tapTable} />
      <div class="ways">{choosing && <Choose choosing={choosing} props={props} />}</div>
      <Hand props={props} dealt={dealt} choosing={choosing} onTap={tapHand} />
    </div>
  );
}

/** What a side has in its heap. Partners share one: it is shown beside one of them. */
function Extra(props: Props & { of: number }) {
  const { game, of, side, options } = props;
  const mine = sideOf(of, game.seats);
  if (game.seats === 4 && (of - side + 4) % 4 >= 2) return <span class="pair">with {isYou(props, (of + 2) % 4) ? 'you' : nameOf(props, (of + 2) % 4)}</span>;
  const heap = game.taken[mine]!;
  const coins = heap.filter(isCoin).length;
  const target = Number(options.target);
  return (
    <>
      {target > 0 && <b class="score" aria-label={`${game.scores[mine]} points of ${target}`}>{game.scores[mine]}<small>/{target}</small></b>}
      {!game.end && (
        <>
          <span class="tell" title="Cards taken" aria-label={`${heap.length} cards taken`}><Part name="back" />{heap.length}</span>
          <span class={`tell${heap.includes(SEVEN_OF_COINS) ? ' seven' : ''}`} title="Coins taken" aria-label={`${coins} coins taken${heap.includes(SEVEN_OF_COINS) ? ', with the seven' : ''}`}><Part name="sign-coins" />{coins}</span>
          {game.sweeps[mine]! > 0 && <span class="tell" title="Scopas" aria-label={`${game.sweeps[mine]} scopas`}><Part name="sign-scopa" />{game.sweeps[mine]}</span>}
        </>
      )}
    </>
  );
}

function status(props: Props): string | null {
  const { game, moves } = props;
  // Who won it is for the count to say, once the last card has been seen.
  if (game.end) return 'The hand is over, and counted';
  if (!moves) return null;
  return moves.some((move) => move.take!.length) ? 'Your turn: play a card' : 'Your turn: lay a card down';
}

export default defineView<Seen, Move>({ View, Extra, status, hint: true, ends: 4000 });
