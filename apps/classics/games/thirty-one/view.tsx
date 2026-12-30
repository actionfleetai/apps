import { useEffect, useState } from 'preact/hooks';
import { Count, Discards, nameOf, Rack, Stock, type MeldProps } from '../../kit/engines/melds/view.tsx';
import { cardName, suit, SUITS, type Card as CardId } from '../../kit/rules/cards.ts';
import { Button, Card, defineView, Part, useKit, useStatus } from '../../kit/web/index.ts';
import { best, isIn, LAW, livesOf, TRIO, written, type Best } from './law.ts';
import type { Move, Own, View as Seen } from './rules.ts';

type Props = MeldProps<Own, Move>;

/** "You knock", "Mabel knocks". */
const does = (props: Props, seat: number, you: string, they = `${you}s`) => (nameOf(props, seat) === 'You' ? `You ${you}` : `${nameOf(props, seat)} ${they}`);
const kind = ({ points, cards }: Best) => (points === TRIO ? 'three of a kind' : `in ${SUITS[suit(cards[0]!)]}`);

/** What just happened, in a few words. */
function news(props: Props): string {
  for (const note of [...(props.last?.notes ?? [])].reverse()) {
    const { seat, card, cards, gives, gets, again } = (note.data ?? {}) as { seat: number; card: CardId; cards: CardId[]; gives: CardId[]; gets: CardId[]; again?: true };
    if (note.kind === 'flip') return 'Everyone passed: three new cards';
    if (note.kind === 'thud') return does(props, seat, 'knock');
    if (note.kind === 'pass') return does(props, seat, 'pass', 'passes');
    if (note.kind === 'place') return does(props, seat, 'swap') + (gives.length > 1 ? ' all three' : ` ${cardName(gives[0]!)} for ${cardName(gets[0]!)}`);
    if (note.kind === 'draw') return does(props, seat, 'draw');
    if (note.kind === 'take') return `${does(props, seat, 'take')} ${cardName(cards[0]!)}`;
    if (note.kind === 'discard') return `${does(props, seat, 'discard')} ${cardName(card)}`;
    if (note.kind === 'deal') return again ? 'The discards are shuffled again' : `${does(props, props.game.turn, 'start')}`;
    if (note.kind === 'undo') return 'Taken back';
  }
  return '';
}

/** The best that can be kept: of three cards, or of four once one is thrown. */
function kept({ hand, o }: Seen, moves: Move[] | null, picked: CardId | null): Best {
  const rest = (card: CardId) => best(hand.filter((one) => one !== card), o.trio);
  if (hand.length < 4) return best(hand, o.trio);
  if (picked !== null) return rest(picked);
  const all = hand.filter((card) => !moves || moves.some((move) => move.throw === card)).map(rest);
  return all.reduce((a, b) => (b.points > a.points ? b : a));
}

/** What counts, as a sign and a word. */
function Kind({ of: { points, cards } }: { of: Best }) {
  if (points === TRIO) return <span class="word">three of a kind</span>;
  const kind = suit(cards[0]!);
  return <><i class={SUITS[kind]}>{'♣♦♥♠'[kind]}</i><span class="word">{SUITS[kind]}</span></>;
}
/** Your best suit, and how far it is to 31. */
function Worth({ of }: { of: Best }) {
  const { points } = of;
  return (
    <div class="worth" role="img" aria-label={`Your best: ${written(points)} ${kind(of)}`}>
      <b key={points}>{written(points)}</b>
      <span><Kind of={of} /></span>
      <div class="scale"><i style={{ width: `${(points / 62) * 100}%` }} /></div>
    </div>
  );
}

/** The gavel: tap it to knock. Then it says who did. */
function Knocker(props: Props) {
  const kit = useKit();
  const { moves, play, hint, game } = props;
  const { knocker } = game.own;
  const can = !!moves?.some((move) => move.knock);
  return (
    <button type="button" class={`knocker${knocker >= 0 ? ' struck' : ''}${hint?.knock ? ' hinted' : ''}`} data-place="Knock" data-can={can || undefined} aria-disabled={!can} onClick={() => (can ? void play({ knock: true }) : game.phase === 'play' && moves && knocker < 0 && kit.say('You can only knock before you draw'))}>
      <Part name="knocker" />
      <b>{knocker >= 0 ? `${does(props, knocker, 'knocked', 'knocked')}` : 'Knock'}</b>
    </button>
  );
}

/** The three open cards. */
function Middle({ game, moves, hint, get, gives, onTap }: Props & { get: CardId | null; gives: boolean; onTap(card: CardId): void }) {
  return (
    <div class="middle" data-swap={gives || undefined} role="group" aria-label="Open cards">
      {game.pile.slice(-3).map((card, n) => {
        const by = game.from[game.pile.length - 3 + n]!;
        return (
          <span key={n} data-spot={`open-${card}`}>
            <Card card={card} from={by < 0 ? 'stock' : `seat-${by}`} gone="stock" can={!!moves} picked={get === card || hint?.get === card || !!hint?.all} onTap={() => moves && onTap(card)} />
          </span>
        );
      })}
    </div>
  );
}

/** Lives, as tokens. `lost` are those that went in this hand. */
function Lives({ left, lost = 0 }: { left: number; lost?: number }) {
  return (
    <span class="lives" role="img" aria-label={`${left === 1 ? '1 life' : `${left} lives`} left${lost ? `, ${lost} lost` : ''}`}>
      {Array.from({ length: left + lost }, (_, n) => <i key={n} class={n < left ? '' : 'lost'}><Part name="life" /></i>)}
    </span>
  );
}

function title(props: Props): string {
  const { by, how } = props.game.end!;
  if (how === 'dealt') return `${does(props, by, 'were', 'was')} dealt 31`;
  if (how === 'full') return `${does(props, by, 'have', 'has')} 31`;
  if (how === 'knock') return `${does(props, by, 'knocked', 'knocked')} with ${written(best(props.game.hands![by]!, props.game.o.trio).points)}`;
  return how === 'dry' ? 'No cards left for the middle' : 'Nobody knocked for forty turns';
}

/** Who paid for it. */
function paid(props: Props): string {
  const { game, side, seats } = props;
  const lost = game.sheet.at(-1)!, { by, how } = game.end!;
  const losers = seats.map((_, k) => (side + k) % seats.length).filter((seat) => lost[seat]! < 0);
  if (!losers.length) return 'Everyone has the same, so nobody loses a life';
  const points = (seat: number) => best(game.hands![seat]!, game.o.trio).points;
  const [one] = losers as [number];
  if (losers.length === 1 && !isIn(game, one)) return does(props, one, 'are out', 'is out');
  const saved = how === 'knock' && !losers.includes(by) && points(by) === points(one) ? '. A tie saves whoever knocked' : '';
  const lives = lost[one] === -2 ? 'two lives' : 'a life';
  if (losers.length === 1) return does(props, one, `lose ${lives}`, `loses ${lives}`) + saved;
  if (losers.length === game.hands!.filter((hand) => hand.length).length - 1) return `Everyone else loses a life${saved}`;
  const names = losers.map((seat) => nameOf(props, seat));
  return `${losers.length > 3 ? `${losers.length} players` : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`} lose a life${saved}`;
}

function Shown(props: Props) {
  const kit = useKit();
  const { game, seat: mine, over } = props;
  const lost = game.sheet.at(-1)!;
  const hurt = !over && mine !== null && lost[mine]! < 0;
  useEffect(() => {
    if (!hurt) return;
    const timer = setTimeout(() => kit.sound('bad'), 450);
    return () => clearTimeout(timer);
  }, [hurt]);
  return (
    <Count
      {...props} title={<>{title(props)}<small>{paid(props)}</small></>}
      outcome={(seat) => {
        const hand = game.hands![seat]!;
        if (!hand.length) return null;
        const top = best(hand, game.o.trio);
        const cards = [...top.cards].sort((a, b) => LAW.worth(b) - LAW.worth(a));
        const left = livesOf(game, seat);
        return {
          groups: [cards], dead: hand.filter((card) => !cards.includes(card)), won: top.points === 62, lost: lost[seat]! < 0,
          note: <><b>{written(top.points)}</b> <Kind of={top} /></>,
          tally: isIn(game, seat) ? left ? <Lives left={left} lost={-lost[seat]!} /> : <strong>Last chance</strong> : <strong>Out</strong>,
        };
      }}
    />
  );
}

/** A move that was asked for as a hint, in words: a ring round a pile says too little. */
function advice({ draw, take, knock, throw: gone, give, get, all, pass }: Move): string | null {
  if (gone !== undefined) return `Hint: discard ${cardName(gone)}`;
  if (give !== undefined) return `Hint: swap ${cardName(give)} for ${cardName(get!)}`;
  return draw ? 'Hint: draw from the stock' : take ? 'Hint: take the discard' : knock ? 'Hint: knock' : all ? 'Hint: swap all three' : pass ? 'Hint: pass' : null;
}

function View(props: Props) {
  const kit = useKit();
  const { game, moves, play, hint, seat, table } = props;
  const [chosen, setChosen] = useState<{ n: number; card: CardId | null; get: CardId | null }>({ n: -1, card: null, get: null });
  const { card, get } = chosen.n === table.n ? chosen : { card: null, get: null };
  const choose = (card: CardId | null, get: CardId | null = null) => setChosen({ n: table.n, card, get });
  useEffect(() => {
    if (hint) choose(hint.throw ?? hint.give ?? null, hint.get ?? null);
  }, [hint]);
  const half = game.phase !== 'swap' || !moves ? null : card !== null && get === null ? 'Now tap an open card' : get !== null && card === null ? 'Now tap a card in your hand' : null;
  useStatus(hint ? advice(hint) : half);
  if (game.phase === 'count') return <div class="melding ended"><Shown {...props} /></div>;

  const { hand, o } = game;
  const throws = game.phase === 'play' && !!moves;
  const swaps = game.phase === 'swap' && !!moves;
  const top = hand.length ? kept(game, moves, throws ? card : null) : null;
  const byWorth = (cards: readonly CardId[]) => [...cards].sort((a, b) => LAW.worth(b) - LAW.worth(a) || a - b);
  const main = top ? byWorth(best(hand, o.trio).cards) : [];
  const groups = [main, byWorth(hand.filter((one) => !main.includes(one))).sort((a, b) => suit(a) - suit(b))].filter((group) => group.length);
  const may = (move: Move) => !!moves?.some((one) => one.throw === move.throw && one.give === move.give && one.get === move.get);
  const send = (move: Move) => {
    if (may(move)) void play(move);
  };
  /** Why this one cannot go. */
  const barred = () => kit.say('You just took that one. Discard another');
  const tap = (one: CardId) => {
    if (game.phase === 'draw' && moves) return kit.say('Draw first, then discard');
    if (!throws && !swaps) return;
    if (throws && !may({ throw: one })) return barred();
    if (swaps && get !== null) return send({ give: one, get });
    // A second tap discards it.
    if (throws && card === one) return send({ throw: one });
    choose(card === one ? null : one);
  };
  return (
    <div class="thirty" data-middle={o.middle || undefined} data-hint={!!hint || undefined}>
      <p class="news" key={props.last?.n}>{news(props)}</p>
      <div class="felt">
        {o.middle ? (
          <Middle {...props} get={get} gives={swaps && card !== null} onTap={(one) => (card !== null ? send({ give: card, get: one }) : choose(null, get === one ? null : one))} />
        ) : (
          <div class="two">
            <Stock {...props} />
            <Discards {...props} drop={throws ? card : null} />
          </div>
        )}
        <Knocker {...props} />
      </div>
      {top ? (
        <>
          <div class="does">
            <Worth of={top} />
            <span class="acts">
              {throws && card !== null && <Button kind="main" data-can onClick={() => send({ throw: card })}>Discard {cardName(card)}</Button>}
              {swaps && <Button data-can class={hint?.all ? 'hinted' : ''} onClick={() => void play({ all: true })}>Swap all</Button>}
              {swaps && <Button data-can class={hint?.pass ? 'hinted' : ''} onClick={() => void play({ pass: true })}>Pass</Button>}
            </span>
          </div>
          <Rack
            key={game.no} groups={groups} picked={card === null ? [] : [card]} fresh={game.got} live={throws || swaps} rows={1} onTap={tap} onOrder={() => {}}
            onDrop={(one, over) => {
              const spot = over.getAttribute('data-spot')!;
              const move: Move = spot === 'discard' ? { throw: one } : { give: one, get: Number(spot.replace('open-', '')) };
              const can = (throws || swaps) && may(move);
              if (can) void play(move);
              else if (throws && spot === 'discard') barred();
              return can;
            }}
          />
        </>
      ) : seat !== null && !isIn(game, seat) && <p class="out">You are out. Watch who is left, or start a new game from the menu.</p>}
    </div>
  );
}

/** Beside a name: the lives left, and who knocked. */
function Extra({ game, of }: Props & { of: number }) {
  const left = livesOf(game, of);
  if (!isIn(game, of)) return <span class="gone">Out</span>;
  return (
    <>
      {left ? <Lives left={left} /> : <span aria-label="Last chance">Last</span>}
      {game.own.knocker === of && game.phase !== 'count' && <span class="knocked"><Part name="knocker" label="Knocked" /></span>}
    </>
  );
}

function status(props: Props): string | null {
  const { game, yourTurn, over } = props;
  if (game.phase === 'count') return over ? null : yourTurn ? 'The hand is over' : 'Waiting for the others';
  if (!yourTurn) return null;
  const last = game.own.knocker >= 0 ? 'Last turn: ' : '';
  const say = game.phase === 'play' ? 'discard a card' : game.phase === 'swap' ? (last ? 'swap or pass' : 'swap, pass or knock') : last ? 'draw or take' : 'draw, take or knock';
  return last ? last + say : say[0]!.toUpperCase() + say.slice(1);
}

export default defineView<Seen, Move>({ View, Extra, status, hint: true, ends: 3000 });
