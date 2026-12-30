import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { ACE, cardName, cardWords, isRed, rank, type Card as CardId } from '../../kit/rules/cards.ts';
import { Button, Card, defineView, Hand, Part, Pile as Stack, still, useStatus, type PlayProps } from '../../kit/web/index.ts';
import type { Line, View as Seen } from './rules.ts';
import { movesOf, type Move, type Pile } from './sums.ts';

type Props = PlayProps<Seen, Move>;

/** How long what was taken stays in sight, and what is left at the end of a deal. */
const TAKEN = 1250, REST = 1900;

const nameOf = ({ seats }: Props, seat: number) => (seats[seat]!.you && seats.filter((one) => one.you).length === 1 ? 'You' : seats[seat]!.name);
const sideOf = ({ game }: Props, seat: number) => (game.taken.length < game.seats ? seat % 2 : seat);
/** Everyone on a side: "You and Ben". */
const teamOf = (props: Props, side: number) => props.seats.flatMap((_, seat) => (sideOf(props, seat) === side ? [nameOf(props, seat)] : []));

// ---------- the table ----------

/** The places round the pack, in the order they are filled: beside it, then the corners, then further out. */
function placesIn(cols: number, rows: number): [number, number][] {
  const first: [number, number][] = [[0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
  const all = Array.from({ length: cols * rows }, (_, n): [number, number] => [(n % cols) - (cols - 1) / 2, Math.floor(n / cols) - (rows - 1) / 2]);
  const far = ([x, y]: [number, number]) => Math.abs(x) + Math.abs(y);
  return [...first, ...all.filter(([x, y]) => Math.abs(x) > 1 || Math.abs(y) > 1).sort((a, b) => far(a) - far(b))];
}
const GRIDS = [[3, 3], [5, 3], [3, 5], [5, 5], [7, 5], [5, 7], [7, 7], [9, 7], [7, 9]] as const;
/** Room a card needs, as a share of its width: a build is wider than a card. */
const ACROSS = 1.3, DOWN = 1.62;

/** The grid whose cards are the largest. */
function fitted(width: number, height: number, many: number) {
  let best = { cols: 3, rows: 3, card: 0 };
  for (const [cols, rows] of GRIDS) {
    const card = Math.min(width / (cols * ACROSS - 0.2), height / (rows * DOWN - 0.12), 124);
    if (cols * rows > many && card > best.card) best = { cols, rows, card };
  }
  const { cols, rows, card } = best;
  return { card, x: Math.min(width / cols, card * 1.7), y: Math.min(height / rows, card * 1.75), places: placesIn(cols, rows) };
}

/** The cards of a build lie one over the other, each with its corner in sight. */
function Cards({ pile, from, gone }: { pile: Pile; from: string; gone?: string | undefined }) {
  const more = pile.cards.length - 1;
  const small = more > 3 ? 0.72 : more > 2 ? 0.8 : 1;
  // A corner is a quarter of a card wide, and has to be read whole.
  const step = more ? Math.min(0.28, 0.7 / more) : 0;
  return (
    <span class="cards" style={{ '--small': small }}>
      {pile.cards.map((card, n) => (
        <span key={card} style={{ translate: `calc(var(--table-card) * ${((n - more / 2) * step).toFixed(3)}) calc(var(--table-card) * ${((n - more / 2) * step * 0.45).toFixed(3)})` }}>
          <Card card={card} from={from} {...(gone && { gone })} />
        </span>
      ))}
    </span>
  );
}

type Look = 'picked' | 'take' | 'build' | 'won' | undefined;
const heard = (props: Props, pile: Pile) => (pile.sets ? `${pile.sets > 1 ? `${pile.sets} sets of ${pile.value}` : `build of ${pile.value}`}, ${nameOf(props, pile.by)}: ${pile.cards.map(cardWords).join(', ')}` : cardWords(pile.cards[0]!));

function OnTable({ props, piles, extra, look, can, onTap }: { props: Props; piles: Pile[]; extra: CardId | null; look(pile: Pile): Look; can(pile: Pile): boolean; onTap(pile: Pile): void }) {
  const { game, last } = props;
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setSize((now) => (now.width === el.clientWidth && now.height === el.clientHeight ? now : { width: el.clientWidth, height: el.clientHeight }));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const { did } = game;
  const fit = fitted(size.width, size.height, Math.max(8, ...piles.map((pile) => pile.at + 1)));
  const spot = (at: number) => ({ left: `calc(50% + ${(fit.places[at]![0] * fit.x).toFixed(1)}px)`, top: `calc(50% + ${(fit.places[at]![1] * fit.y).toFixed(1)}px)` });
  const who = did ? `seat-${did.seat}` : 'stock';
  return (
    <div class="on-table" ref={box} role="group" aria-label="The table" style={{ '--table-card': `${fit.card.toFixed(1)}px` }}>
      {size.width > 0 && (
        <>
          <div class="middle">
            <Stack count={game.stock} spot="stock" label="Pack" counted empty={<>Last<br />cards</>} />
          </div>
          {piles.map((pile) => {
            const shown = look(pile);
            const able = can(pile);
            const said = heard(props, pile);
            const taken = shown === 'won';
            const mover = did && !taken && did.at === pile.at && last?.notes.every((note) => note.kind !== 'undo');
            return (
              <button
                key={`${pile.at}-${pile.cards[0]}`} type="button" class={`pile-at${shown ? ` ${shown}` : ''}${mover ? ' last' : ''}`} style={spot(pile.at)}
                data-can={able || undefined} aria-disabled={!able} aria-pressed={shown === 'picked'} aria-label={said} data-place={said} onClick={() => onTap(pile)}
              >
                <Cards pile={pile} from={did?.at === pile.at ? who : 'stock'} gone={taken ? `seat-${game.end && did!.rest.includes(pile) ? game.took : did!.seat}` : undefined} />
                {pile.sets > 0 && (
                  <>
                    <span class="value"><Part name="build" /><b>{pile.value}</b></span>
                    <span class="by">{nameOf(props, pile.by)}{pile.sets > 1 && ` · ${pile.sets} sets`}</span>
                  </>
                )}
              </button>
            );
          })}
          {extra !== null && did && (
            <span class="taker" style={spot(did.piles[0]!.at)}><Card card={extra} from={who} gone={who} /></span>
          )}
        </>
      )}
    </div>
  );
}

// ---------- the count ----------

/** What a deal brought, line by line, a column for each side. */
function Count(props: Props) {
  const { game, moves, play, over } = props;
  const end = game.end!;
  const best = Math.max(...end.map((line) => line.points));
  const rows: { name: string; card?: CardId; much(line: Line): number | string; points(line: Line): number }[] = [
    { name: 'Cards', much: (line) => line.cards, points: (line) => (line.most ? 3 : 0) },
    { name: 'Spades', much: (line) => line.spades, points: (line) => (line.mostSpades ? 1 : 0) },
    { name: 'Big casino', card: 22, much: () => '', points: (line) => (line.big ? 2 : 0) },
    { name: 'Little casino', card: 40, much: () => '', points: (line) => (line.little ? 1 : 0) },
    { name: 'Aces', much: () => '', points: (line) => line.aces },
    ...(game.o.sweeps ? [{ name: 'Sweeps', much: () => '', points: (line: Line) => line.sweeps }] : []),
  ];
  return (
    <div class="count-up">
      <table>
        <thead>
          <tr>
            <th scope="col">{game.o.to ? `Deal ${game.no + 1}` : 'The count'}</th>
            {end.map((_, side) => <th key={side} scope="col">{teamOf(props, side).map((name, n) => <span key={n}>{name}</span>)}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name}>
              <th scope="row">{row.name}{row.card !== undefined && <i class={isRed(row.card) ? 'red' : ''}>{cardName(row.card)}</i>}</th>
              {end.map((line, side) => {
                const points = row.points(line);
                return (
                  <td key={side}>
                    {row.much(line) !== '' && <span>{row.much(line)}</span>}
                    {points > 0 ? <b>+{points}</b> : row.much(line) === '' && <span aria-label="none">–</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">This deal</th>
            {end.map((line, side) => <td key={side} data-best={line.points === best || undefined}><b>{line.points}</b></td>)}
          </tr>
          {game.o.to > 0 && (
            <tr class="all">
              <th scope="row">Total, to {game.o.to}</th>
              {game.scores.map((score, side) => <td key={side}><b>{score}</b></td>)}
            </tr>
          )}
        </tfoot>
      </table>
      {!over && <Button kind="main" data-can={!!moves || undefined} disabled={!moves} onClick={() => void play({ deal: true })}>Deal again</Button>}
    </div>
  );
}

// ---------- what was played, and what can be ----------

const verb = (who: string, word: string) => `${who} ${word}${who === 'You' ? '' : 's'}`;
const list = (cards: CardId[]) => (cards.length > 4 ? `${cards.length} cards` : cards.map(cardName).join(' '));

/** The last move in a few words. */
function news(props: Props, rest: boolean): string {
  const { did, took, o } = props.game;
  if (!did) return '';
  if (rest) return `${nameOf(props, took)} took last, and ${nameOf(props, took) === 'You' ? 'have' : 'has'} the rest`;
  const who = nameOf(props, did.seat);
  const card = cardName(did.card);
  if (did.act === 'trail') return `${verb(who, 'trail')} ${card}`;
  if (did.act === 'build') {
    const pile = props.game.table.find((one) => one.at === did.at);
    return `${verb(who, 'build')} ${pile?.value ?? ''} with ${card}`;
  }
  const cards = did.piles.flatMap((pile) => pile.cards);
  return `${verb(who, 'take')} ${list(cards)} with ${card}${did.sweep && o.sweeps ? '. A sweep' : ''}`;
}

interface Pick {
  n: number;
  card: CardId | null;
  on: number[];
  /** Why the last tap did nothing. */
  why?: string;
}
const same = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((one) => b.includes(one));

/** What the picked cards can do, as buttons. */
function Choices({ props, able, pick, onPlay }: { props: Props; able: Move[]; pick: Pick; onPlay(move: Move): void }) {
  const { game } = props;
  const { card, on } = pick;
  const piles = (places: number[]) => game.table.filter((pile) => places.includes(pile.at));
  const ofCard = able.filter((move) => move.card === card);
  if (card === null) return <p>Now a card from your hand</p>;
  const taking = (move: Move) => `Take ${list(piles(move.take!).flatMap((pile) => pile.cards))}`;
  if (!on.length) {
    const best = ofCard.find((move) => move.take);
    const trail = ofCard.find((move) => !move.take && !move.build);
    const more = ofCard.some((move) => move.build) || ofCard.filter((move) => move.take).length > 1;
    return (
      <>
        {more && <p>{best || trail ? 'Tap cards on the table, or' : 'Tap cards on the table'}</p>}
        {best && <Button kind="main" data-can onClick={() => onPlay(best)}>{taking(best)}</Button>}
        {trail && <Button kind={best ? 'plain' : 'main'} data-can onClick={() => onPlay(trail)}>Trail {cardName(card)}</Button>}
      </>
    );
  }
  const exact = ofCard.filter((move) => {
    const places = move.take ?? move.with ?? [];
    // A build of that value takes the new set in by itself.
    return same(places, on) || (move.build && same(places.filter((at) => game.table.find((pile) => pile.at === at)!.value !== move.build), on));
  });
  if (!exact.length) return <p>That is not a whole set yet: tap another card</p>;
  return (
    <>
      {exact.map((move) => {
        const before = move.build ? piles(move.with!).filter((pile) => pile.sets) : [];
        const says = !move.build ? taking(move) : before.some((pile) => pile.value === move.build) ? `Add to the ${move.build}` : before.length ? `Raise to ${move.build}` : `Build ${move.build}`;
        return <Button key={says} kind={move.take || exact.length === 1 ? 'main' : 'plain'} data-can onClick={() => onPlay(move)}>{says}</Button>;
      })}
    </>
  );
}

function View(props: Props) {
  const { game, moves, yourTurn, play, hint, last, table, seat } = props;
  const { did, end } = game;
  const [picked, setPick] = useState<Pick | null>(null);
  const [step, setStep] = useState({ n: last?.n ?? 0, at: 9 });
  const pick = picked?.n === table.n && yourTurn && !end ? picked : null;
  // Whoever picks a card has seen the last move: the page need not wait for its end.
  useStatus(pick && status(props));
  const n = last?.n ?? 0;

  // What was taken stays for a moment, then goes to whoever took it. At the end
  // of a deal so does what was left; only then comes the count.
  const undone = !last || last.notes.some((note) => note.kind === 'undo');
  const steps = undone || still() ? [] : [did?.act === 'take' ? TAKEN : 0, end ? (did?.rest.length ? REST : did?.act === 'take' ? 500 : TAKEN) : 0];
  const at = step.n === n ? step.at : 0;
  const shows = steps[at] !== undefined;
  useEffect(() => {
    if (!shows) return;
    const timer = setTimeout(() => setStep({ n, at: at + 1 }), steps[at]);
    return () => clearTimeout(timer);
  }, [n, at, shows]);
  // A move made by key takes its button away: go on from the hand, not from the top of the page.
  const box = useRef<HTMLDivElement>(null);
  const byKey = useRef(false);
  const hands = { onKeyDown: () => void (byKey.current = true), onPointerDown: () => void (byKey.current = false) };
  useEffect(() => {
    if (byKey.current && yourTurn && !(end && shows) && document.activeElement === document.body) box.current?.querySelector<HTMLElement>('.own [data-can], .count-up button')?.focus();
  }, [table.n, yourTurn, shows]);

  const taking = did?.act === 'take' && at === 0 && shows;
  const resting = !!end && shows;

  useEffect(() => {
    if (hint?.card !== undefined) setPick({ n: table.n, card: hint.card, on: hint.take ?? hint.with ?? [] });
  }, [hint]);

  // The list is left out when it is very long. The page can make its own.
  const able = !yourTurn || end ? [] : (moves ?? movesOf(game, game.hand, seat!, 1500));
  const placesOf = (move: Move) => move.take ?? move.with ?? [];
  const goes = (card: CardId | null, on: number[]) => able.filter((move) => (card === null || move.card === card) && on.every((one) => placesOf(move).includes(one)));
  const now = pick ?? { n: table.n, card: null, on: [] };
  const fits = goes(now.card, now.on);
  const touched = pick !== null && (now.card !== null || now.on.length > 0);
  const look = (pile: Pile): Look => {
    if (now.on.includes(pile.at)) return 'picked';
    if (!touched || now.card === null) return undefined;
    const ways = fits.filter((move) => placesOf(move).includes(pile.at));
    return ways.some((move) => move.take) ? 'take' : ways.length ? 'build' : undefined;
  };
  const mayTap = (pile: Pile) => able.some((move) => placesOf(move).includes(pile.at));
  const tapPile = (pile: Pile) => {
    if (!mayTap(pile)) {
      const what = pile.sets ? `this build of ${pile.value}` : cardName(pile.cards[0]!);
      return setPick({ n: table.n, card: null, on: [], why: `No card of yours ${pile.sets || !game.o.build ? 'takes' : 'takes or builds with'} ${what}` });
    }
    const on = now.on.includes(pile.at) ? now.on.filter((one) => one !== pile.at) : [...now.on, pile.at];
    // What does not go with the rest starts again with this one.
    const tries = [{ card: now.card, on }, { card: now.card, on: [pile.at] }, { card: null, on: [pile.at] }];
    setPick({ n: table.n, ...tries.find((one) => goes(one.card, one.on).length)! });
  };
  const tapCard = (card: CardId) => {
    if (now.card === card) return setPick(null);
    // Only a build of your own can leave a card nothing to do.
    if (!goes(card, []).length) return setPick({ n: table.n, card: null, on: [], why: `${cardName(card)} takes nothing now, and your build waits` });
    setPick({ n: table.n, card, on: goes(card, now.on).length ? now.on : [] });
  };

  if (end && !shows) {
    return (
      <div class="fishing ended" ref={box} {...hands}>
        <Count {...props} />
      </div>
    );
  }
  const gone = [...(taking ? did!.piles : []), ...(resting ? did!.rest : [])];
  return (
    <div class={`fishing${end ? ' resting' : ''}`} ref={box} {...hands}>
      <OnTable
        props={props} piles={[...game.table, ...gone].sort((a, b) => a.at - b.at)} extra={taking ? did!.card : null}
        look={(pile) => (gone.includes(pile) && (!resting || taking === did!.piles.includes(pile)) ? 'won' : look(pile))} can={(pile) => !gone.includes(pile) && mayTap(pile)} onTap={(pile) => yourTurn && !gone.includes(pile) && tapPile(pile)}
      />
      <div class="panel" aria-live="polite">
        {touched ? <Choices props={props} able={able} pick={now} onPlay={(move) => void play(move)} /> : now.why ? <p class="news why" key={now.why}>{now.why}</p> : <p class="news" key={`${n}-${at}`}>{news(props, resting && !taking && did!.rest.length > 0)}</p>}
      </div>
      {seat !== null && (
        <div class="own">
          {game.hand.length > 0 && <Hand cards={game.hand} {...(yourTurn && { can: (card: CardId) => goes(card, now.card === null ? now.on : []).length > 0, onTap: tapCard })} picked={now.card === null ? [] : [now.card]} />}
        </div>
      )}
    </div>
  );
}

/** What a side has taken so far, and its points. */
function Extra(props: Props & { of: number }) {
  const { game, of } = props;
  const side = sideOf(props, of);
  // Partners count together: the numbers stand beside your own name.
  if (props.seat !== null && of !== props.side && side === sideOf(props, props.side)) return <span>your partner</span>;
  const cards = game.taken[side]!;
  const spades = cards.filter((card) => card >= 39 && card < 52).length;
  const aces = cards.filter((card) => rank(card) === ACE).length;
  const prizes = [cards.includes(22) && '10♦', cards.includes(40) && '2♠', aces > 0 && (aces > 1 ? `${aces} aces` : 'ace')].filter((one): one is string => !!one);
  // The points of a deal come with its count, not while the last cards still lie there.
  const before = game.end ? game.scores[side]! - game.end[side]!.points : null;
  const points = (much: number, when = '') => <span class={`points${when}`} aria-label={`${much} points`}>{much}<span> pts</span></span>;
  return (
    <>
      <span class="got" aria-label={`${cards.length} cards taken`}><Part name="back" />{cards.length}</span>
      <span class="got" aria-label={`${spades} spades`}><i>♠</i>{spades}</span>
      {prizes.length > 0 && <span class="prizes">{prizes.map((one) => <b key={one}>{one}</b>)}</span>}
      {game.o.to > 0 && before !== null && points(before, ' before')}
      {game.o.to > 0 && points(game.scores[side]!, before === null ? '' : ' after')}
    </>
  );
}

function status(props: Props): string | null {
  const { game, moves, seat, yourTurn, over } = props;
  if (over) return null;
  if (game.end) {
    const best = Math.max(...game.end.map((line) => line.points));
    const sides = game.end.flatMap((line, side) => (line.points === best ? [side] : []));
    return sides.length > 1 ? 'This deal was level' : `${teamOf(props, sides[0]!).join(' and ')} won this deal`;
  }
  if (!yourTurn) return null;
  if (moves && !moves.some((move) => !move.take && !move.build)) return 'Your build waits: take or build something';
  return game.table.length && seat !== null && moves?.every((move) => !move.take && !move.build) ? 'Nothing to take: trail a card' : 'Your turn: play a card';
}

export default defineView<Seen, Move>({ View, Extra, status, hint: true, ends: 6000 });
