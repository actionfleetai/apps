import { useEffect, useState } from 'preact/hooks';
import { Count, Held, meldStatus, nameOf, Rack, sorted, Stock, type MeldProps } from '../../kit/engines/melds/view.tsx';
import { cardLaw } from '../../kit/engines/melds/sets.ts';
import { cardName, type Card as CardId } from '../../kit/rules/cards.ts';
import { Button, Card, defineView, Part, useKit } from '../../kit/web/index.ts';
import type { Move, Own, View as Seen } from './rules.ts';

type Props = MeldProps<Own, Move>;
/** What the player has chosen to move: a card of the hand, or a whole pile. */
type Pick = { card: CardId } | { from: number };

// Only to sort the hand: there are no melds.
const LAW = cardLaw({ worth: () => 1 });
const WHERE = ['above the stock', 'right of the stock', 'below the stock', 'left of the stock', 'top left corner', 'top right corner', 'bottom right corner', 'bottom left corner'];
/** The places as they are read, from the top left. The stock is in the middle. */
const ROWS = [4, 0, 5, 3, -1, 1, 7, 2, 6];

const tooMany = ({ game: { o, hand } }: Props) => o.solo > 0 && hand.length > o.solo;
const onlyDone = (moves: Move[] | null) => moves?.length === 1 && !!moves[0]!.done;

/** What the last move did, in a few words. */
function news(props: Props): string {
  const { last, game } = props;
  let said = '';
  for (const { kind, data } of last?.notes ?? []) {
    const { seat = 0, card = 0, to = 0 } = (data ?? {}) as { seat?: number; card?: number; to?: number };
    const who = nameOf(props, seat), pile = game.own.piles[to]!;
    if (kind === 'deal') said = 'The cards are dealt';
    if (kind === 'play') said = `${who} played ${cardName(card)}${pile.length > 1 ? ` on ${cardName(pile.at(-2)!)}` : to < 4 ? ' to an empty place' : ' to a corner'}`;
    if (kind === 'slide') said = `${who} moved the pile to ${pile.length > 1 ? `the ${cardName(pile[0]!)}` : 'a corner'}`;
    if (kind === 'draw') said = game.got.length === 1 ? `${who} drew ${cardName(game.got[0]!)}` : `${who} drew a card`;
  }
  return said;
}

/** How far the second card of a pile lies from its first, and how far all those after it together, in cards. */
const PEEP = 0.33, REST = 0.12;
/** One place: its first card peeps out beside the others, and its last lies open. */
function Place({ n, pick, onTap, ...props }: Props & { n: number; pick: Pick | null; onTap(): void }) {
  const { game: { own }, moves, hint, last } = props;
  const pile = own.piles[n]!;
  const target = pick !== null && !!moves?.some((move) => move.to === n && ('card' in pick ? move.card === pick.card : move.from === pick.from));
  const goes = !!moves?.some((move) => move.from === n);
  const changed = (own.now.length ? own.now : own.before).includes(n);
  const picked = pick !== null && 'from' in pick && pick.from === n;
  const can = target || goes;
  const step = Math.min(0.03, REST / Math.max(1, pile.length - 2));
  const held = !pile.length ? 'empty' : pile.length === 1 ? cardName(pile[0]!) : `from ${cardName(pile[0]!)} down to ${cardName(pile.at(-1)!)}`;
  return (
    <button
      type="button" data-spot={`place-${n}`} data-place={WHERE[n]} data-can={can || undefined} aria-disabled={!can} aria-pressed={picked}
      class={`place${n < 4 ? '' : ' corner'}${target ? ' target' : goes ? ' goes' : ''}${picked ? ' picked' : ''}${changed && !target ? ' changed' : ''}${hint?.to === n ? ' hinted' : ''}`}
      style={{ '--fan': pile.length > 1 ? PEEP + step * (pile.length - 2) : 0 }}
      aria-label={`${WHERE[n]}, ${held}${target ? ', it fits here' : goes ? ', this pile can move' : ''}`} onClick={onTap}
    >
      <Part name={n < 4 ? 'slot' : 'corner'} class="bed" />
      <span class="fanned">
        {pile.map((card, k) => (
          <span key={card} style={{ left: `calc(var(--card) * ${k && PEEP + step * (k - 1)})` }}>
            <Card card={card} from={last && last.n > 0 && last.notes.some((note) => note.kind === 'play') ? `seat-${last.seat}` : 'stock'} />
          </span>
        ))}
      </span>
      {goes && !target && !picked && <i class="moves-on" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12h13M12 6l6 6-6 6" /></svg></i>}
    </button>
  );
}

function View(props: Props) {
  const { game, moves, play, hint, last, seats, table, side } = props;
  const kit = useKit();
  const [chosen, setChosen] = useState<{ n: number; pick: Pick } | null>(null);
  const [sort, setSort] = useState<'ranks' | 'suits' | 'own'>('ranks');
  const [order, setOrder] = useState<CardId[]>([]);
  const list = moves ?? [];
  const pick = moves && chosen?.n === table.n ? chosen.pick : null;
  const choose = (next: Pick | null) => setChosen(next && { n: table.n, pick: next });
  const waysOf = (one: Pick) => list.filter((move) => ('card' in one ? move.card === one.card : move.from === one.from));
  /** The only thing it can do. Which of the empty corners it takes does not matter. */
  const only = (one: Pick): Move | undefined => {
    const [first, ...rest] = waysOf(one);
    return rest.every((move) => !game.own.piles[move.to!]!.length && !game.own.piles[first!.to!]!.length && move.to! > 3 === first!.to! > 3) ? first : undefined;
  };

  useEffect(() => {
    if (hint && !hint.done) choose(hint.card !== undefined ? { card: hint.card } : { from: hint.from! });
  }, [hint]);

  // With nothing left to do, the turn ends by itself, after a look at the card
  // drawn. Not on a shared device, nor after taking back.
  const full = tooMany(props);
  const ends = onlyDone(moves) && !full && seats.filter((one) => one.you).length === 1 && !last?.notes.some((note) => note.kind === 'undo');
  useEffect(() => {
    if (!ends) return;
    const timer = setTimeout(() => void play({ done: true }), 1900);
    return () => clearTimeout(timer);
  }, [ends, table.n]);

  if (game.phase === 'count' && !game.o.solo) {
    const { end, sheet, scores } = game;
    const points = sheet.at(-1)!;
    return (
      <div class="melding ended">
        <Count
          {...props} title={end!.by < 0 ? 'Nobody could play any more' : `${nameOf(props, end!.by)} went out`}
          outcome={(seat) => ({
            dead: sorted(game.hands![seat]!, 'ranks', LAW).flat().reverse(), won: points[seat] === Math.min(...points), note: game.hands![seat]!.length ? null : 'No cards left',
            tally: <><b>{points[seat]}</b>{points[seat] === 1 ? 'point' : 'points'}{game.o.to > 0 && sheet.length > 1 && `, ${scores[seat]} in all`}</>,
          })}
        />
      </div>
    );
  }

  const tapPlace = (n: number) => {
    const move = pick && waysOf(pick).find((one) => one.to === n);
    if (move) return void play(move);
    const pile: Pick = { from: n };
    if (!waysOf(pile).length) return choose(null);
    // A second tap sends it where it has to go.
    const one = pick && 'from' in pick && pick.from === n ? only(pile) : undefined;
    if (one) return void play(one);
    kit.sound('tap');
    choose(pile);
  };
  const tapCard = (card: CardId) => {
    const ways = waysOf({ card });
    if (!ways.length) return moves ? kit.say(`${cardName(card)} fits nowhere now`) : undefined;
    const again = pick && 'card' in pick && pick.card === card;
    const one = again ? only({ card }) : undefined;
    if (one) return void play(one);
    kit.sound('tap');
    choose(again ? null : { card });
  };
  const drawer = (last?.notes.find((note) => note.kind === 'draw')?.data as { seat: number } | undefined)?.seat ?? game.turn;
  const hand = sorted(game.hand, sort, LAW, order).map((group) => (sort === 'ranks' ? [...group].reverse() : group));
  const nothing = onlyDone(moves);
  return (
    <div class="kings" data-over={game.phase === 'count' || undefined}>
      <div class="cross">
        <div class="places">
          {ROWS.map((n) => (n < 0
            ? <div key="stock" class="middle"><Stock {...props} moves={null} hint={null} side={side} game={{ ...game, turn: drawer }} /></div>
            : <Place key={n} {...props} n={n} pick={pick} onTap={() => tapPlace(n)} />))}
        </div>
      </div>
      <p class="news" key={last?.n} aria-live="polite">{news(props)}</p>
      <div class="does">
        {game.hand.length > 1 && (
          <Button kind="quiet" icon="list" class="sorts" aria-label={`Sorted by ${sort === 'own' ? 'hand' : sort}. Sort by ${sort === 'ranks' ? 'suits' : 'ranks'}`} onClick={() => setSort(sort === 'ranks' ? 'suits' : 'ranks')}>
            {sort === 'own' ? 'My order' : sort === 'ranks' ? 'By rank' : 'By suit'}
          </Button>
        )}
        {game.o.solo > 0 && <span class={`badge${full ? ' over' : ''}`}><b>{game.hand.length}</b> of {game.o.solo} cards</span>}
        <span class="acts">
          {moves && game.phase !== 'count' && <Button {...(nothing && { kind: 'main' })} class={hint?.done ? 'hinted' : ''} data-can onClick={() => void play({ done: true })}>{full ? 'Give up' : 'End turn'}</Button>}
        </span>
      </div>
      {game.hand.length > 0 ? (
        <Rack
          key={game.no} groups={hand} picked={pick && 'card' in pick ? [pick.card] : []} fresh={game.got} rows={3}
          live={moves ? (card) => waysOf({ card }).length > 0 : false} onTap={tapCard}
          onOrder={(next) => { setOrder(next); setSort('own'); }}
          onDrop={(card, over) => {
            const move = waysOf({ card }).find((one) => over.getAttribute('data-spot') === `place-${one.to}`);
            if (move) void play(move);
            return !!move;
          }}
        />
      ) : <div class="rack" />}
    </div>
  );
}

function status(props: Props): string | null {
  const { game, moves } = props;
  if (game.phase === 'count') return meldStatus(props);
  if (!moves) return null;
  if (tooMany(props)) return onlyDone(moves) ? 'Too many cards, and nothing fits' : `Play down to ${game.o.solo} cards`;
  if (onlyDone(moves)) return game.own.put ? 'Nothing more fits' : 'Nothing fits this turn';
  return moves.some((move) => move.card !== undefined) ? 'Play what fits' : 'You can move a pile';
}

export default defineView<Seen, Move>({ View, Extra: (props) => (props.game.o.solo ? null : <Held {...props} points={props.game.o.to > 0} />), status, hint: true, ends: 2600 });
