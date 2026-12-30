import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { cardPart, cardWords, isJoker, type Card as CardId } from '../../kit/rules/cards.ts';
import type { Laid } from '../../kit/engines/shedding/climbing.ts';
import { Count, Left, nameOf as who, says, useOnly, type ShedProps } from '../../kit/engines/shedding/view.tsx';
import { Button, Card, defineView, Hand, Part, useKit, useStatus } from '../../kit/web/index.ts';
import { beats, complete, find, hints, nameOf, power, rankName, read } from './combos.ts';
import { callerOf, stake, type Move, type State, type View as Seen } from './rules.ts';

type Props = ShedProps<State, Move>;
type Game = Props['game'];

/** What has to be beaten, or null when anything may be led. */
const topOf = (game: Game): Laid | null => (game.closed ? null : game.pile.at(-1)!);
/** In the middle of a sentence. The name of a single card stays as it is. */
const lower = (words: string) => (/^[A-Z][a-z]/.test(words) ? words[0]!.toLowerCase() + words.slice(1) : words);
/** The kit calls both jokers the same. */
const said = (card: CardId) => (isJoker(card) ? rankName(power(card)) : cardWords(card));
const points = (n: number) => (n === 1 ? '1 point' : `${n} points`);
const signed = (n: number) => (n > 0 ? `+${n}` : String(n).replace('-', '−'));

// ---------- the table ----------

/** Cards that lie on the table: the row first, what goes along a little apart, in as many lines as it takes. */
function Lines({ cards, body, by, per }: { cards: readonly CardId[]; body: number; by: number; per: number }) {
  const parts = cards.length <= per ? [cards] : [cards.slice(0, body), cards.slice(body)];
  const lines = parts.flatMap((part) => {
    const n = Math.ceil(part.length / per), each = Math.ceil(part.length / n);
    return Array.from({ length: n }, (_, k) => part.slice(k * each, (k + 1) * each));
  });
  return (
    <div class="spread">
      {lines.map((line, n) => (
        <div class="spread-row" key={n}>
          {line.map((card) => <Card key={card} card={card} label={said(card)} from={`seat-${by}`} gone="away" {...(card === cards[body] && lines.length === 1 && { class: 'along' })} />)}
        </div>
      ))}
    </div>
  );
}

/** In front of each player: what they bid, what they played on this pile, or that they passed. */
function Place({ props, of, at, open }: { props: Props; of: number; at: 'left' | 'right' | 'mine'; /** The round is over: show what is left in the hand. */ open: boolean }) {
  const { game } = props, { own } = game;
  const per = at === 'mine' ? 14 : 7;
  const play = [...game.pile].reverse().find((one) => one.by === of);
  const top = play !== undefined && play === game.pile.at(-1);
  const big = play && (play.kind === 'bomb' || play.kind === 'rocket');
  let inner: ComponentChildren = null;
  if (game.phase === 'bid') {
    const bid = own.bids[of]!;
    if (bid >= 0) inner = <p class="word" data-yes={(bid > 0 && own.lord === of) || undefined}>{!bid ? 'Pass' : game.o.bidding === 'points' ? `Bid ${bid}` : callerOf(own) === of ? 'Called' : 'Grabbed'}</p>;
  } else if (open && game.hands[of]!.length) {
    const left = game.hands[of] as CardId[];
    inner = (
      <div class="laid-here" data-top>
        <Lines cards={left} body={left.length} by={of} per={at === 'mine' ? 14 : 7} />
        <p class="what">Left with {left.length === 1 ? 'one card' : `${left.length} cards`}</p>
      </div>
    );
  } else if (game.did[of] === 'pass') inner = !props.turn.includes(of) && <p class="word">Pass</p>;
  else if (play) {
    const alone = /^(bomb|rocket|1|2)/.test(play.kind) ? play.cards.length : Number(play.kind[0]) * Number(play.kind.slice(2, -2));
    inner = (
      <div class="laid-here" key={play.cards[0]} data-top={top || undefined} data-big={(big && play.kind) || undefined}>
        <Lines cards={play.cards} body={alone} by={of} per={per} />
        {/* A card says itself which it is, unless it is a joker. */}
        {(play.cards.length > 1 || isJoker(play.cards[0]!)) && <p class="what">{nameOf(play)}</p>}
      </div>
    );
  }
  return (
    <section class={`place ${at}`} aria-label={who(props, of)}>
      {at !== 'mine' && <b class="whose" aria-hidden="true" data-turn={props.turn.includes(of) || undefined}>{who(props, of)}{own.three.length > 0 && <Part name={of === own.lord ? 'landlord' : 'farmer'} />}</b>}
      {inner}
    </section>
  );
}

/** The three cards that wait for the landlord, in the middle while the bidding goes on, and then small above the table. */
const Three = ({ cards }: { cards: readonly CardId[] }) => (
  <div class="three" data-spot="stock" role="group" aria-label={cards.length ? 'The landlord’s three cards' : 'Three cards for the landlord, face down'}>
    {[0, 1, 2].map((n) => <i key={n} data-fly={`three-${n}`}>{cards.length ? <Part name={cardPart(cards[n]!)} label={said(cards[n]!)} /> : <Part name="back" />}</i>)}
  </div>
);

/** What lies in the middle before anything is played. */
function Middle({ props }: { props: Props }) {
  const { game } = props, { own } = game;
  if (game.phase === 'bid') {
    const must = who(props, own.start);
    return (
      <div class="waits">
        <Three cards={[]} />
        <p class="what">{!own.thrown ? 'Three more cards for the landlord' : own.thrown === 1 ? 'Everyone passed, so the cards were dealt again' : `If all pass again, ${must === 'You' ? 'you are' : `${must} is`} the landlord`}</p>
      </div>
    );
  }
  if (game.phase !== 'play' || own.plays.some((n) => n > 0)) return null;
  const farmers = [0, 1, 2].filter((of) => of !== own.lord).map((of) => who(props, of)).sort((a, b) => Number(b === 'You') - Number(a === 'You'));
  return (
    <div class="crown">
      <Part name="landlord" />
      <b>{says(props, own.lord, 'are the landlord', 'is the landlord')}</b>
      <p>{farmers.join(' and ')} play together</p>
    </div>
  );
}

/** What the round is worth, the landlord's three cards, and which round it is. */
function Strip({ game }: { game: Game }) {
  const { own, o } = game;
  const bidding = game.phase === 'bid';
  const worth = stake(game);
  const times = o.doubles ? own.bombs + (own.spring ? 1 : 0) : 0;
  return (
    <div class="strip">
      <p class="worth" key={`${game.no}-${worth}`}>
        <b>{worth ? points(worth) : 'No bid yet'}</b>
        <span>{!worth ? o.bidding === 'points' ? 'bid 1, 2 or 3' : 'call or pass' : bidding ? 'the highest so far' : times ? `${own.bid}, doubled ${times === 1 ? 'once' : times === 2 ? 'twice' : `${times} times`}` : 'for each farmer'}</span>
      </p>
      {bidding ? <i /> : <Three cards={own.three} />}
      <p class="round">{o.rounds > 1 && <><b>Round {game.no + 1}</b><span>of {o.rounds}</span></>}</p>
    </div>
  );
}

/** A hand that lies open, by its ranks alone: suits do not matter. */
function Ranks({ props, of }: { props: Props; of: number }) {
  const cards = props.game.hands[of] as CardId[];
  return (
    <div class="ranks" role="group" aria-label={`${who(props, of)}: the landlord’s hand, face up`}>
      <b>{who(props, of)} plays with open cards</b>
      {cards.map((card, n) => (
        <i key={card} data-same={(n > 0 && power(cards[n - 1]!) === power(card)) || undefined}>
          {power(card) > 15 ? <Part name={cardPart(card)} label={said(card)} /> : rankName(power(card))}
        </i>
      ))}
    </div>
  );
}

// ---------- the hand ----------

/** Tap cards or sweep across them. */
function Fan({ cards, fresh, picked, can, dim, swap, onPick }: { cards: readonly CardId[]; /** Cards that have just come to it. */ fresh: readonly CardId[]; picked: readonly CardId[]; can: boolean; dim(card: CardId): boolean; /** Whether another tap changes the card, because the two cannot be played together. */ swap(card: CardId): boolean; onPick(cards: CardId[]): void }) {
  const kit = useKit();
  /** Where the finger went down, and where it is now, by their number in the hand. */
  const [sweep, setSweep] = useState<{ from: number; to: number } | null>(null);
  const swept = useRef(false);
  const under = (event: PointerEvent): number => Number((document.elementFromPoint(event.clientX, event.clientY)?.closest('.slot') as HTMLElement | null)?.dataset.n ?? -1);
  const inside = (n: number) => sweep !== null && sweep.from !== sweep.to && n >= Math.min(sweep.from, sweep.to) && n <= Math.max(sweep.from, sweep.to);
  const flip = (some: CardId[], on: boolean) => {
    kit.sound('tap');
    onPick(on ? [...picked, ...some.filter((card) => !picked.includes(card))] : picked.filter((card) => !some.includes(card)));
  };
  const end = () => {
    if (sweep && sweep.from !== sweep.to) {
      swept.current = true;
      flip(cards.filter((_, n) => inside(n)), !picked.includes(cards[sweep.from]!));
    }
    setSweep(null);
  };
  // Two lines on a phone, and never two cards of a rank on different ones.
  let half = Math.ceil(cards.length / 2);
  if (cards.length <= 10) half = cards.length;
  else while (power(cards[half]!) === power(cards[half - 1]!)) half++;
  return (
    <div
      class="fan" role="group" aria-label="Your cards" data-spot="hand"
      onPointerDown={(event) => {
        swept.current = false;
        const n = under(event);
        if (n >= 0 && event.isPrimary) setSweep({ from: n, to: n });
      }}
      onPointerMove={(event) => {
        if (!sweep) return;
        const n = under(event);
        if (n >= 0 && n !== sweep.to) setSweep({ ...sweep, to: n });
      }}
      onPointerUp={end} onPointerLeave={end} onPointerCancel={() => setSweep(null)}
      // The click that ends a sweep is not a tap.
      onClickCapture={(event) => {
        if (swept.current) event.stopPropagation();
        swept.current = false;
      }}
    >
      {[cards.slice(0, half), cards.slice(half)].map((row, line) => row.length > 0 && (
        <div class="fan-row" key={line}>
          {row.map((card, k) => {
            const n = line * half + k;
            return (
              <div class="slot" key={card} data-n={n} data-new={fresh.includes(card) || undefined} data-swept={inside(n) || undefined}>
                <Card card={card} label={said(card)} from="stock" can={can} picked={picked.includes(card)} dim={dim(card)} onTap={() => (!picked.includes(card) && swap(card) ? (kit.sound('tap'), onPick([card])) : flip([card], !picked.includes(card)))} />
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function Playing(props: Props) {
  const { game, yourTurn, play, table } = props;
  const kit = useKit();
  const [picked, setPicked] = useState<CardId[]>([]);
  const [shown, setShown] = useState({ n: -1, k: 0 });
  const playing = game.phase === 'play' && yourTurn, top = topOf(game);
  const now = picked.filter((card) => game.hand.includes(card));
  const ways = playing && top ? find(game.hand, top) : null;
  const none = ways?.length === 0;
  useOnly({ ...props, moves: none ? [{ pass: true }] : null }, () => true, 1700);

  // As the rules will take it, so that the button says what will lie there.
  const is = now.length ? read(now, top) : null;
  const able = playing && is && (!top || beats(is, top)) ? is : null;
  const more = playing && now.length && !able ? complete(game.hand, now, top) : null;
  const send = async () => {
    if (await play({ cards: now })) setPicked([]);
  };
  const pass = async () => {
    if (await play({ pass: true })) setPicked([]);
  };
  const hint = () => {
    const list = hints(game.hand, top).slice(0, 12);
    if (!list.length) return kit.say('Nothing you have goes higher');
    const k = shown.n === table.n ? (shown.k + 1) % list.length : 0;
    setShown({ n: table.n, k });
    setPicked(list[k]!.cards);
    kit.sound('tap');
  };
  const bids = game.phase === 'bid' && yourTurn ? props.moves!.map((move) => move.bid!) : [];
  const called = game.own.lord >= 0;
  return (
    <div class="shed-hand">
      <div class="shed-do">
        {bids.map((bid) => (
          <Button key={bid} data-can kind={bid ? 'main' : 'plain'} onClick={() => void play({ bid })}>
            {!bid ? 'Pass' : game.o.bidding === 'points' ? `Bid ${bid}` : called ? 'Grab it, ×2' : 'Call'}
          </Button>
        ))}
        {playing && top && <Button data-can onClick={() => void pass()}>Pass</Button>}
        {playing && !none && <Button data-can onClick={hint}>Hint{shown.n === table.n && ` ${shown.k + 1}`}</Button>}
        {able && <Button kind="main" class="does" data-can onClick={() => void send()}>Play {lower(nameOf(able))}</Button>}
        {more && <Button class="does more" data-can onClick={() => { kit.sound('tap'); setPicked(more.cards); }}>Pick {lower(nameOf(more))}</Button>}
        {playing && !none && now.length > 0 && !able && !more && <Button class="does" data-can onClick={() => setPicked([])}>{is ? 'Not higher' : 'Not a play'}: put back</Button>}
      </div>
      <Fan cards={game.hand} fresh={game.own.plays.some((n) => n > 0) ? [] : game.own.three} picked={now} can={game.phase === 'play'} dim={(card) => ways !== null && !ways.some((one) => one.cards.includes(card)) && !find(game.hand, top, [card]).length} swap={(card) => playing && top?.cards.length === 1 && !find(game.hand, top, [...now, card]).length} onPick={setPicked} />
    </div>
  );
}

// ---------- the whole ----------

/** Why the round was worth what it was. */
function sum(game: Game): string {
  const { own } = game, won = game.out[0] === own.lord;
  const more = [own.bombs && (own.bombs === 1 ? 'a bomb' : `${own.bombs} bombs`), own.spring && (own.spring === 'spring' ? 'a spring: no farmer got to play' : 'a spring: the landlord played only once')].filter(Boolean).join(' and ');
  return `${won ? 'The landlord wins' : 'The farmers win'}. ${game.o.bidding === 'points' ? 'The bid was' : 'It stood at'} ${points(own.bid)}${game.o.doubles && more ? `, doubled by ${more}` : ''}.`;
}

function View(props: Props) {
  const { game, seat, side, yourTurn } = props, { own } = game;
  // The last play and the cards that are left are seen for a moment before the count.
  const [counted, setCounted] = useState(game.phase === 'count' ? game.no : -1);
  const over = game.phase === 'count';
  useEffect(() => {
    if (!over || counted === game.no) return;
    const timer = setTimeout(() => setCounted(game.no), 2600);
    return () => clearTimeout(timer);
  }, [over, game.no]);
  // It also has the page see that the cards are gone: else they would fly off when the next round is dealt.
  useStatus(over && counted === game.no && !props.over && yourTurn ? 'Ready for the next round?' : null);
  if (over && counted === game.no) {
    return (
      <div class="shed dou-dizhu">
        <Count {...props} label={(of) => <span class="role"><Part name={of === own.lord ? 'landlord' : 'farmer'} />{of === own.lord ? 'Landlord' : 'Farmer'}</span>} button="Next round" note={sum(game)} />
      </div>
    );
  }
  const open = game.o.open && own.three.length > 0 && !over;
  return (
    <div class="shed dou-dizhu">
      <Strip game={game} />
      {open && own.lord !== side && <Ranks props={props} of={own.lord} />}
      {open && own.lord === side && <p class="opened">Your hand lies open: the farmers see it</p>}
      <div class="stage" data-phase={game.phase}>
        <i class="away" data-spot="away" aria-hidden="true" />
        <Middle props={props} />
        <Place props={props} of={(side + 1) % 3} at="left" open={over} />
        <Place props={props} of={(side + 2) % 3} at="right" open={over} />
        <Place props={props} of={side} at="mine" open={over} />
      </div>
      {seat === null ? <Hand cards={Array(game.hands[side]!.length).fill(null)} label="Cards, face down" /> : !over && <Playing key={game.no} {...props} />}
    </div>
  );
}

function Extra({ game, of }: Props & { of: number }) {
  const { own, o } = game;
  return (
    <>
      {own.three.length > 0 && <span class="role"><Part name={of === own.lord ? 'landlord' : 'farmer'} label={of === own.lord ? 'Landlord' : 'Farmer'} /></span>}
      <Left n={game.hands[of]!.length} />
      {game.scores.some((score) => score !== 0) && <span class="points" aria-label={points(game.scores[of]!)}>{signed(game.scores[of]!)}<span> pts</span></span>}
    </>
  );
}

function status(props: Props): string | null {
  const { game, yourTurn, over } = props, { own, o } = game;
  if (game.phase === 'count') return over ? null : own.lord === game.out[0] ? says(props, own.lord, 'win the round', 'wins the round') : 'The farmers win the round';
  if (!yourTurn) return null;
  if (game.phase === 'bid') return o.bidding === 'grab' ? (own.lord < 0 ? 'Will you be the landlord?' : 'Grab it from them?') : own.lord < 0 ? 'What is your hand worth?' : `Bid more than ${own.bid}, or pass`;
  const top = topOf(game);
  if (!top) return game.pile.length ? 'You lead: play anything' : 'You begin: play anything';
  return find(game.hand, top).length ? `Beat ${/^[A-Z][a-z]/.test(nameOf(top)) ? 'the ' : ''}${lower(nameOf(top))}, or pass` : 'Nothing you have goes higher';
}

export default defineView<Seen, Move>({ View, Extra, status, ends: 3000 });
