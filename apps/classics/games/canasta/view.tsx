import { useEffect, useRef, useState } from 'preact/hooks';
import { Discards, Fan, Held, meldSize, meldStatus, nameOf, Rack, Stock, useRoom, type MeldProps } from '../../kit/engines/melds/view.tsx';
import type { Laid } from '../../kit/engines/melds/hand.ts';
import { cardName, isJoker, rank, type Card as CardId } from '../../kit/rules/cards.ts';
import { Button, Card, defineView, Part } from '../../kit/web/index.ts';
import { canastas, frozen, FULL, isCanasta, isNatural, isThree, isWild, meldOf, MELDS, meldsOf, MIXED, MOST_WILD, NATURAL, noPile, opened, partners, plural, sum, wilds, wrong, type Lay, type Own, type Tally } from './law.ts';
import { advice } from './mind.ts';
import type { Move, View as Seen } from './rules.ts';

type Props = MeldProps<Own, Move>;

/** "You and Ivy", or one name for a player without a partner. */
function sideName(props: Props, side: number): string {
  const names = props.game.sides.flatMap((one, seat) => (one === side ? [nameOf(props, seat)] : []));
  return names.sort((a, b) => Number(b === 'You') - Number(a === 'You')).join(' and ');
}

// ---------- the melds ----------

/** A meld as a small stack: a natural card on top, and the edge of each wild card beside it. */
function Stack({ meld, can, fresh, onTap }: { meld: Laid; can: boolean; fresh: boolean; onTap(): void }) {
  const real = meld.cards.filter((card) => !isWild(card)), wild = wilds(meld.cards);
  const full = isCanasta(meld), pure = !wild.length;
  const from = (card: CardId) => `seat-${meld.by[meld.cards.indexOf(card)]}`;
  const said = `${meld.cards.length} ${plural(meld.low)}${full ? `, a ${pure ? 'natural' : 'mixed'} canasta` : ''}${wild.length ? `, ${wild.length} of them wild` : ''}`;
  return (
    <button type="button" class={`stack-of${full ? ' full' : ''}${fresh ? ' fresh' : ''}`} data-meld={meld.low} data-can={can || undefined} aria-disabled={!can} aria-label={said} data-place={plural(meld.low)} style={{ '--wild': wild.length }} onClick={() => can && onTap()}>
      {[...wild].reverse().map((card, n) => <span key={card} class="edge" style={{ '--n': wild.length - n }}><Card card={card} from={from(card)} /></span>)}
      {real.slice(-3).map((card, n, all) => <span key={card} class="top" style={{ '--n': all.length - 1 - n }}><Card card={card} from={from(card)} /></span>)}
      <b class="many">{meld.cards.length}</b>
      {full && <Part name={pure ? 'natural' : 'mixed'} class="seal" />}
    </button>
  );
}

const signed = (points: number): string => (points < 0 ? `−${-points}` : String(points));

/** All that one side has on the table. */
function Side({ team: side, takes, onTap, fresh, ...props }: Props & { team: number; takes(meld: Laid): boolean; onTap(meld: Laid): void; fresh: CardId[] }) {
  const { game } = props, { own, o } = game;
  const box = useRef<HTMLDivElement>(null);
  const { width, height } = useRoom(box);
  const melds = [...meldsOf(game, side)].sort((a, b) => MELDS.indexOf(a.low) - MELDS.indexOf(b.low));
  const mine = side === game.sides[props.side];
  const reds = own.reds[side]!, done = canastas(game, side), open = opened(game, side);
  const size = meldSize(melds.map((meld) => 1 + wilds(meld.cards).length * 0.6), width, height, mine ? 82 : 66);
  return (
    <section class={`side${mine ? ' ours' : ''}`} aria-label={`Melds of ${sideName(props, side)}`}>
      <header>
        <b>{sideName(props, side)}</b>
        {!open && <span>First melds: {own.down[side] ? `${own.down[side]} of ` : ''}{own.need[side]}</span>}
        {open && done < o.out && <span>{done} of {o.out}<i> {o.out === 1 ? 'canasta' : 'canastas'}</i></span>}
        {open && done >= o.out && <span class="ready">{done === 1 ? '1 canasta' : `${done} canastas`}<i>: may go out</i></span>}
        {partners(game) && o.to > 0 && <span class="points">{signed(game.scores[game.sides.indexOf(side)]!)}<i> pts</i></span>}
        {reds.length > 0 && <span class="reds" role="img" aria-label={`${reds.length} red threes`}>{reds.map((card) => <Card key={card} card={card} from="stock" />)}</span>}
      </header>
      <div class="stacks" ref={box} style={{ '--m': `${size}px` }}>
        {melds.map((meld) => <Stack key={meld.low} meld={meld} can={takes(meld)} fresh={meld.cards.some((card) => fresh.includes(card))} onTap={() => onTap(meld)} />)}
      </div>
    </section>
  );
}

// ---------- the end of a hand ----------

function Count(props: Props) {
  const { game, seats, yourTurn, over, play } = props;
  const { count, feet } = game.own;
  const { by } = game.end!;
  const sides = count!.map((_, side) => side).sort((a, b) => Number(b === game.sides[props.side]) - Number(a === game.sides[props.side]));
  const rows: [string, (one: Tally) => number, ((one: Tally) => number)?][] = [
    ['Natural canastas', (one) => one.natural * NATURAL, (one) => one.natural], ['Mixed canastas', (one) => one.mixed * MIXED, (one) => one.mixed],
    ['Cards laid down', (one) => one.melds], ['Red threes', (one) => one.reds], ['Going out', (one) => one.out], ['Cards left', (one) => -one.left],
  ];
  const all = seats.every((one) => one.you || !one.who);
  const who = by >= 0 ? nameOf(props, by) : '';
  return (
    <div class="canasta ended" data-sides={sides.length}>
      <h2>{by < 0 ? 'No cards left to draw' : `${who} went out${count!.some((one) => one.out === 200) ? ' in one turn' : ''}`}</h2>
      <table>
        <thead><tr><td />{sides.map((side) => <th key={side} scope="col">{sideName(props, side)}</th>)}</tr></thead>
        <tbody>
          {rows.map(([label, value, many]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              {sides.map((side) => <td key={side}>{many && many(count![side]!) > 1 && <small>{many(count![side]!)} ×</small>}{signed(value(count![side]!) || 0)}</td>)}
            </tr>
          ))}
          <tr class="sum"><th scope="row">This hand</th>{sides.map((side) => <td key={side}>{signed(count![side]!.total)}</td>)}</tr>
          {game.o.to > 0 && <tr class="sum"><th scope="row">Of {game.o.to}</th>{sides.map((side) => <td key={side}>{signed(game.scores[game.sides.indexOf(side)]!)}</td>)}</tr>}
        </tbody>
      </table>
      <ul>
        {seats.map((_, k) => (props.side + k) % seats.length).filter((seat) => game.hands![seat]!.length + feet[seat]!.length).map((seat) => (
          <li key={seat}><b>{nameOf(props, seat)}</b><Fan cards={byRank([...game.hands![seat]!, ...feet[seat]!]).flat()} from={() => `seat-${seat}`} /></li>
        ))}
      </ul>
      {!over && <Button kind="main" data-can={yourTurn || undefined} disabled={!yourTurn} onClick={() => void play({ go: all ? 'all' : true })}>{yourTurn ? 'Go on' : 'Waiting for the others'}</Button>}
    </div>
  );
}

// ---------- the table ----------

/** A hand as it is thought of: what there are two or more of, then the single cards, the wild ones and the threes. */
function byRank(hand: readonly CardId[]): CardId[][] {
  const heaps = [...MELDS].reverse().map((of) => hand.filter((card) => !isWild(card) && !isThree(card) && rank(card) === of));
  const wild = wilds(hand).sort((a, b) => Number(isJoker(a)) - Number(isJoker(b)) || a - b);
  return [...heaps.filter((heap) => heap.length > 1), heaps.filter((heap) => heap.length === 1).flat(), wild, hand.filter(isThree)].filter((heap) => heap.length);
}

/** The cards picked as melds: each rank by itself, and the wild cards where they are needed. */
function sorted(game: Seen, seat: number, picked: CardId[]): Lay[] {
  const spare = wilds(picked);
  const heaps = byRank(picked.filter((card) => !isWild(card))).flatMap((group) => [...new Set(group.map((card) => (isThree(card) ? -1 : rank(card))))].map((of) => group.filter((card) => (isThree(card) ? -1 : rank(card)) === of)));
  const held = (heap: CardId[]) => meldOf(game, game.sides[seat]!, rank(heap[0]!));
  for (const heap of heaps) if (heap.length === 2 && !held(heap) && spare.length) heap.push(spare.pop()!);
  for (const heap of [...heaps].sort((a, b) => b.length - a.length)) while (spare.length && wilds(heap).length + wilds(held(heap)?.cards ?? []).length < (heaps.length > 1 ? MOST_WILD : 99)) heap.push(spare.pop()!);
  return heaps.sort((a, b) => Number(b.includes(game.owes)) - Number(a.includes(game.owes))).map((lay) => ({ lay }));
}
/** "Lay 3 kings", "Add 2 kings", "Add a joker to kings". */
function named(game: Seen, seat: number, { lay, on }: Lay): string {
  if (on !== undefined) return `Add ${lay.length > 1 ? `${lay.length} wild cards` : cardName(lay[0]!)} to ${plural(on)}`;
  const of = rank(lay.find((card) => !isWild(card))!), wild = wilds(lay).length, name = plural(of);
  const real = lay.length - wild, what = `${real === 1 ? cardName(lay.find((card) => !isWild(card))!) : `${real} ${name}`}${wild ? ` and ${wild} wild` : ''}`;
  return `${meldOf(game, game.sides[seat]!, of) ? 'Add' : 'Lay down'} ${what}`;
}

/** In a line or two: what the pile takes, what the cards picked would do, or what stands in the way. */
function tip(props: Props, picked: CardId[], lays: Lay[]): string {
  const { game, moves, side: seat } = props;
  const { own, pile, phase, owes, hand } = game;
  const side = game.sides[seat]!;
  if (phase === 'asked') return own.asks === seat ? 'You asked your partner whether to go out.' : `${nameOf(props, own.asks)} could play the last card now. If you say yes, the hand ends.`;
  if (moves && phase === 'draw') return hand.length ? (noPile(game, hand, seat) ?? `You can take the pile: ${pile.length === 1 ? 'one card' : `${pile.length} cards`}, and the ${cardName(pile.at(-1)!)} goes on the table.`) : '';
  if (moves && phase === 'play') {
    if (picked.length && !lays.length) return 'Tap the meld that the wild cards go on.';
    const no = lays.length && (picked.length > 1 || meldOf(game, side, rank(picked[0]!))) ? wrong(game, hand, seat, lays[0]!) : null;
    if (no) return no;
    if (owes >= 0) return `The ${cardName(owes)} on top goes on the table first, with cards from your hand.`;
    if (own.no) return 'Your partner said no. Play on, and keep a card.';
    if (!picked.length && moves.some((move) => move.out)) return 'You can go out now: every card you hold can be played.';
    if (!opened(game, side)) {
      const now = own.down[side]! + (lays.length && picked.length > 1 ? sum(picked) : 0);
      return now ? `That makes ${now} of the ${own.need[side]} that your first melds have to count.` : `Your first melds have to count ${own.need[side]} in one turn.`;
    }
    return 'Pick cards of one rank to lay down, or one card to discard.';
  }
  if (!pile.length) return '';
  const top = pile.at(-1)!;
  if (isWild(top) || isThree(top)) return `${isWild(top) ? 'A wild card' : 'A black three'} is on top. Nobody can take the pile now.`;
  const ice = frozen(game, side);
  return ice === 'ice' ? 'The pile is frozen: only a natural pair takes it.' : ice === 'first' ? `${partners(game) ? 'Your side has' : 'You have'} no melds yet: only a natural pair takes the pile.` : ice === 'always' ? 'Only a natural pair takes the pile.' : `The pile is open to ${partners(game) ? 'your side' : 'you'}.`;
}

interface Act {
  label: string;
  go(): void;
  main?: boolean;
}
function View(props: Props) {
  const { game, moves, play, hint, last, seat: own, table } = props;
  const seat = props.side, side = game.sides[seat]!;
  const [chosen, setChosen] = useState<CardId[]>([]);
  const [order, setOrder] = useState<CardId[] | null>(null);
  const picked = chosen.filter((card) => game.hand.includes(card));
  // Several melds go down one after the other, each once the one before it lies there.
  const queue = useRef<Lay[]>([]);
  const lay = (all: Lay[]) => {
    queue.current = all.slice(1);
    void play(all[0]!).then((ok) => !ok && (queue.current = []));
  };
  useEffect(() => {
    const next = queue.current.shift();
    if (!next) return;
    if (!moves || game.phase !== 'play' || last?.notes[0]?.kind === 'undo') return void (queue.current = []);
    const timer = setTimeout(() => void play(next).then((ok) => !ok && (queue.current = [])), 260);
    return () => clearTimeout(timer);
  }, [table.n]);
  useEffect(() => {
    if (hint) setChosen(hint.lay ?? (hint.throw === undefined ? [] : [hint.throw]));
  }, [hint]);

  if (game.phase === 'count') return <Count {...props} />;

  const list: Move[] = moves ?? [];
  const turn = !!moves && game.phase === 'play';
  const one = picked.length === 1 ? picked[0]! : null;
  const throws = one !== null && list.some((move) => move.throw === one);
  const onlyWild = picked.length > 0 && picked.every(isWild);
  const lays = turn && picked.length && !onlyWild ? sorted(game, seat, picked) : [];
  const works = lays.length > 0 && wrong(game, game.hand, seat, lays[0]!) === null;
  const takes = (meld: Laid): Lay | null => {
    if (!turn || !picked.length || game.sides[meld.seat] !== side) return null;
    const move: Lay = onlyWild ? { lay: picked, on: meld.low } : { lay: picked };
    return (onlyWild || rank(picked.find((card) => !isWild(card))!) === meld.low) && wrong(game, game.hand, seat, move) === null ? move : null;
  };
  const ideas = turn && !picked.length && own !== null ? advice(game, seat) : [];
  const points = (all: Lay[]) => all.reduce((many, each) => many + sum(each.lay), 0);
  const open = opened(game, side);
  const acts: Act[] = [
    ...(game.phase === 'asked' && moves ? [{ label: 'No, play on', go: () => void play({ yes: false }) }, { label: 'Yes, go out', go: () => void play({ yes: true }), main: true }] : []),
    ...(list.some((move) => move.stop) ? [{ label: 'End the hand', go: () => void play({ stop: true }) }] : []),
    ...(ideas.length ? [{ label: open ? named(game, seat, ideas[0]!) : `Lay down for ${points(ideas) + game.own.down[side]!}`, go: () => lay(ideas) }] : []),
    ...(works ? [{ label: open ? (lays.length > 1 ? 'Lay down' : named(game, seat, lays[0]!)) : `Lay down ${points(lays)}`, go: () => lay(lays), main: true }] : []),
    ...(throws ? [{ label: 'Discard', go: () => void play({ throw: one }), main: !works }] : []),
    ...(!picked.length && list.some((move) => move.ask) ? [{ label: 'Ask partner', go: () => void play({ ask: true }) }] : []),
    ...(!picked.length && list.some((move) => move.out) ? [{ label: 'Go out', go: () => void play({ out: true }), main: true }] : []),
  ];
  const fresh: CardId[] = (last?.notes ?? []).flatMap(({ kind, data }: any) => (kind === 'stack' ? data.cards : []));
  const groups = order ? [[...order.filter((card) => game.hand.includes(card)), ...game.hand.filter((card) => !order.includes(card))]] : byRank(game.hand);
  const others = [...new Set(game.sides)].filter((one) => one !== side);
  const kept = game.own.foot.filter(Boolean).length * 11;
  const ice = game.pile.length > 0 && (game.own.iced || game.pile.some(isWild));
  return (
    <div class="canasta" data-sides={others.length + 1}>
      <div class="theirs">{others.map((one) => <Side key={one} {...props} team={one} fresh={fresh} takes={() => false} onTap={() => {}} />)}</div>
      <div class="middle">
        <Stock {...props} game={{ ...game, stock: game.stock - kept }} />
        <div class="heap">
          <Discards {...props} drop={throws ? one : null} />
          {game.pile.length > 1 && <b class="count">{game.pile.length}</b>}
          {ice && <Part name="ice" label="Frozen" class="ice" />}
        </div>
        <p class="tip" role="status">{tip(props, picked, lays)}</p>
      </div>
      <Side {...props} team={side} fresh={fresh} takes={(meld) => !!takes(meld)} onTap={(meld) => void play(takes(meld)!)} />
      <div class="does">
        {order && <Button kind="quiet" icon="list" onClick={() => setOrder(null)}>Sort</Button>}
        <span class="acts">{acts.map(({ label, go, main }) => <Button key={label} {...(main && { kind: 'main' })} data-can class={hint?.out && label === 'Go out' ? 'hinted' : ''} onClick={go}>{label}</Button>)}</span>
      </div>
      {game.hand.length > 0 ? (
        <Rack
          key={`${game.no}-${game.own.foot[seat]}`} groups={groups} picked={picked} fresh={game.got} live={turn} rows={3}
          onTap={(card) => setChosen(picked.includes(card) ? picked.filter((other) => other !== card) : [...picked, card])}
          onOrder={setOrder}
          onDrop={(card, over) => {
            const meld = game.table.find((each) => each.low === Number(over.getAttribute('data-meld') ?? -1) && game.sides[each.seat] === side);
            const move = meld ? { lay: [card], ...(isWild(card) && { on: meld.low }) } : over.getAttribute('data-spot') === 'discard' ? { throw: card } : null;
            if (!turn || !move || ('lay' in move ? (!isWild(card) && rank(card) !== meld!.low) || wrong(game, game.hand, seat, move) !== null : !list.some((each) => each.throw === card))) return false;
            void play(move);
            return true;
          }}
        />
      ) : <div class="rack" />}
    </div>
  );
}

function status(props: Props): string | null {
  const { game, moves, yourTurn } = props;
  if (game.phase === 'asked') return yourTurn ? `${nameOf(props, game.own.asks)} asks: may I go out?` : null;
  if (yourTurn && game.phase === 'draw') return moves?.some((move) => move.take) ? 'Draw, or take the pile' : 'Draw a card';
  const mine = game.sides[game.turn]!, { down, need } = game.own;
  if (yourTurn && game.phase === 'play' && down[mine] && !opened(game, mine)) return `Lay down ${need[mine]! - down[mine]!} more`;
  if (yourTurn && game.phase === 'play') return game.owes >= 0 ? `Lay down the ${cardName(game.owes)} first` : 'Lay cards down, or discard one';
  return meldStatus(props);
}

const Extra = (props: Props & { of: number }) => (
  <>
    <Held {...props} points={props.game.o.to > 0 && !partners(props.game)} />
    {props.game.own.foot[props.of] && props.game.phase !== 'count' && <span class="second" aria-label="and a second hand">+11</span>}
  </>
);

/** Passed around on one device, the table stays with the first seat: the melds and the hand here are those of whoever plays. */
const Turned = (props: Props) => <View {...props} side={props.seat ?? props.side} />;

export default defineView<Seen, Move>({ View: Turned, Extra, status, hint: true, ends: 2600 });
