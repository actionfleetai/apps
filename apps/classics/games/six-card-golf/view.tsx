import { useRef } from 'preact/hooks';
import { Discards, nameOf, Stock } from '../../kit/engines/melds/view.tsx';
import { cardName, cardWords, isJoker, isRed, type Card as CardId } from '../../kit/rules/cards.ts';
import { Button, Card, defineView, Part, type PlayProps } from '../../kit/web/index.ts';
import { cancelled, colsOf, points, rowsOf, worth, type Move, type View as Seen } from './rules.ts';

type Props = PlayProps<Seen, Move>;

/** With a real minus: "−2". */
const written = (n: number): string => (n < 0 ? `−${-n}` : String(n));
/** Whose grid is the large one: on one device, that of whoever has it in hand. */
const near = ({ seat, side }: Props): number => seat ?? side;
/** What a seat has on the table, for whoever looks: and which of those only memory shows. */
const lie = ({ game }: Props, seat: number): { cards: (CardId | null)[]; kept: boolean[] } => {
  const seen = game.grids[seat]!, known = game.o.recall ? game.known[seat] : undefined;
  return { cards: seen.map((card, k) => card ?? known?.[k] ?? null), kept: seen.map((card, k) => card === null && (known?.[k] ?? null) !== null) };
};
const nameAt = (props: Props, seat: number, k: number): string => {
  const { o } = props.game;
  return `row ${Math.floor(k / colsOf(o)) + 1}, column ${(k % colsOf(o)) + 1}`;
};

// ---------- your grid ----------

/** The cards of the seat drawn nearest, as large as there is room for. */
function Grid(props: Props) {
  const { game, moves, play, hint, last } = props;
  const side = near(props);
  const { o } = game;
  const { cards, kept } = lie(props, side);
  const gone = cancelled(o, cards.map((card, k) => (kept[k] ? null : card)));
  // A card put here from the hand has been seen; any other is turned over as it first shows its face.
  const laid = useRef(new Set<CardId>());
  for (const { kind, data } of last?.notes ?? []) {
    const { seat, at } = (data ?? {}) as { seat?: number; at?: number };
    if (kind === 'place' && seat === side && cards[at!] !== null) laid.current.add(cards[at!]!);
  }
  return (
    <div class="grid" role="group" aria-label={props.seat !== null ? 'Your cards' : `Cards of ${nameOf(props, side)}`}>
      {cards.map((card, k) => {
        const move = moves?.find((one) => one.up === k || one.swap === k);
        const hinted = hint?.up === k || hint?.swap === k;
        const where = nameAt(props, side, k);
        return (
          <span key={k} class={`place${game.fresh[side] === k ? ' last' : ''}${hinted ? ' hinted' : ''}${move ? ' able' : ''}`} data-spot={`at-${side}-${k}`}>
            <Card
              key={card ?? 'down'} card={card} name={`down-${side}-${k}`} label={`${where}, ${card === null ? 'face down' : cardWords(card)}`}
              {...(card === null ? { from: 'stock' } : {})} class={`${card === null ? 'down' : laid.current.has(card) ? '' : 'turned'}${kept[k] ? ' kept' : ''}`}
              {...(moves && { can: !!move, onTap: () => move && void play(move) })}
            />
            {gone[k] && <Part name="marker" label="cancelled, counts nothing" class="marker" />}
          </span>
        );
      })}
    </div>
  );
}

/** Under each column, what its open cards count. */
function Sums(props: Props) {
  const { game } = props;
  const { o } = game;
  const cards = game.grids[near(props)]!;
  const gone = cancelled(o, cards);
  return (
    <ol class="sums" aria-label="What each column counts">
      {Array.from({ length: colsOf(o) }, (_, col) => {
        const open = cards.flatMap((card, k) => (card !== null && k % colsOf(o) === col ? [gone[k] ? 0 : worth(o, card)] : []));
        return <li key={col}>{open.length > 0 && <b>{written(open.reduce((all, one) => all + one, 0))}</b>}</li>;
      })}
    </ol>
  );
}

// ---------- the piles ----------

/** The card in your hand; or the flag, with the hole that is played. */
function Middle(props: Props) {
  const { game } = props;
  const { held, o, out, no } = game;
  const mine = game.phase === 'place' && game.turn === near(props);
  return (
    <div class="middle">
      {mine ? (
        <>
          <Card key={held ?? 'back'} card={held} name="held" from="stock" class={game.taken ? 'held' : 'held turned'} />
          <p>{held === null ? '' : `counts ${written(worth(o, held))}`}</p>
        </>
      ) : (
        <>
          <Part name="flag" class="flag" />
          {out >= 0 ? <p class="late">Last turns</p> : <p>{o.holes > 1 ? `Hole ${no + 1} of ${o.holes}` : 'One hole'}</p>}
        </>
      )}
    </div>
  );
}

/** What the player before did, in a line. */
function News(props: Props) {
  const { table, last, game } = props;
  const line = table.log.at(-1);
  return <p class="news" key={last?.n}>{line?.text && game.phase !== 'open' && `${nameOf(props, line.seat)}: ${line.text}`}</p>;
}

function Piles(props: Props) {
  const { game } = props;
  const by = game.from.at(-1) ?? -1;
  const place = by >= 0 ? game.fresh[by]! : -1;
  return (
    <div class="piles">
      <Stock {...props} side={near(props)} />
      <Middle {...props} />
      <Discards {...props} side={near(props)} drop={typeof game.held === 'number' && game.held >= 0 && !game.taken ? game.held : null} topFrom={place >= 0 ? `at-${by}-${place}` : undefined} />
    </div>
  );
}

// ---------- the end of a hole ----------

function title(props: Props): string {
  const { out, end } = props.game;
  if (end === 'long') return 'This hole went on too long and was stopped';
  const who = nameOf(props, out);
  return end === 'knock' ? `${who} knocked` : `${who} had every card face up first`;
}

/** The scorecard: every hole, and the lowest of each with a ring round it. */
function Scorecard(props: Props) {
  const { game, seats, side, over, yourTurn, play } = props;
  const { sheet, scores, o } = game;
  const all = seats.every((one) => one.you || !one.who);
  const best = Math.min(...scores);
  return (
    <div class="scorecard">
      <h2>{title(props)}</h2>
      <table>
        <thead>
          <tr>
            <th scope="col">{o.holes > 1 ? 'Hole' : 'Points'}</th>
            {o.holes > 1 && Array.from({ length: o.holes }, (_, n) => <th key={n} scope="col">{n + 1}</th>)}
            <th scope="col">{o.holes > 1 ? 'All' : ''}</th>
          </tr>
        </thead>
        <tbody>
          {seats.map((_, k) => (side + k) % seats.length).map((seat) => (
            <tr key={seat} data-best={scores[seat] === best || undefined}>
              <th scope="row">{nameOf(props, seat)}</th>
              {o.holes > 1 && Array.from({ length: o.holes }, (_, n) => {
                const won = sheet[n]?.[seat];
                const lowest = won !== undefined && won === Math.min(...sheet[n]!);
                return <td key={n} data-now={n === sheet.length - 1 || undefined}>{won !== undefined && <span class={lowest ? 'lowest' : ''}>{written(won)}{lowest && <i class="heard"> lowest</i>}</span>}</td>;
              })}
              <td><b>{written(scores[seat]!)}</b></td>
            </tr>
          ))}
        </tbody>
      </table>
      {!over && <Button kind="main" data-can={yourTurn || undefined} disabled={!yourTurn} onClick={() => void play({ go: all ? 'all' : true })}>{yourTurn ? 'Next hole' : 'Waiting for the others'}</Button>}
    </div>
  );
}

function View(props: Props) {
  const { game, moves, play, hint } = props;
  const { o, phase } = game;
  const looks = o.start === 'look';
  return (
    <div class={`golf${phase === 'count' && props.seats.length > 2 ? ' crowded' : ''}`} data-phase={phase} data-looks={looks || undefined} style={{ '--cols': colsOf(o), '--rows': rowsOf(o), '--lines': props.seats.length }}>
      {phase === 'count' ? <Scorecard {...props} /> : <Piles {...props} />}
      {phase !== 'count' && <News {...props} />}
      <Grid {...props} />
      <div class="foot">
        {!looks || phase === 'count' ? (
          <Sums {...props} />
        ) : phase === 'look' ? (
          !props.over && <Button kind="main" data-can={!!moves || undefined} disabled={!moves} class={hint?.seen ? 'hinted' : ''} onClick={() => void play({ seen: true })}>{moves ? 'I know them' : 'Waiting for the others'}</Button>
        ) : (
          moves?.some((move) => move.knock) && <Button data-can class={`knock${hint?.knock ? ' hinted' : ''}`} onClick={() => void play({ knock: true })}>Knock</Button>
        )}
      </div>
    </div>
  );
}

// ---------- beside the names ----------

/** A card too small for a picture: only what counts is on it. */
function Small({ card, last, gone, kept, spot }: { card: CardId | null; last?: boolean; gone?: boolean; kept?: boolean; spot?: string | undefined }) {
  const word = card === null ? '' : isJoker(card) ? '★' : cardName(card).slice(0, -1);
  return (
    <span class={`small${card === null ? '' : ` shown${isRed(card) || card % 64 === 52 ? ' red' : ''}`}${last ? ' last' : ''}${gone ? ' gone' : ''}${kept ? ' kept' : ''}`} data-spot={spot}>
      {card === null ? <Part name="back" /> : <b key={card}>{word}</b>}
    </span>
  );
}

function Extra(props: Props & { of: number }) {
  const { game, of } = props;
  const { o, phase } = game;
  const large = of === near(props);
  const { cards, kept } = lie(props, of);
  const seen = game.grids[of]!;
  const gone = cancelled(o, seen);
  const holds = phase === 'place' && game.turn === of && !large;
  const open = seen.some((card) => card !== null);
  return (
    <>
      {holds && <span class="holds"><Small card={game.held} /></span>}
      {(!large || phase === 'count') && (
        <span class={`grid-small${large ? ' again' : ''}`} style={{ '--cols': colsOf(o) }} role="img" aria-label={cards.map((card) => (card === null ? 'face down' : cardWords(card))).join(', ')}>
          {cards.map((card, k) => <Small key={k} card={card} last={game.fresh[of] === k} gone={gone[k]!} kept={kept[k]!} spot={large ? undefined : `at-${of}-${k}`} />)}
        </span>
      )}
      <span class="tells">
        {open && phase !== 'look' && <span>hole <b>{written(points(o, seen))}</b></span>}
        {o.holes > 1 && <span>total <b>{written(game.scores[of]!)}</b></span>}
      </span>
    </>
  );
}

function status(props: Props): string | null {
  const { game, yourTurn, over } = props;
  const { phase, held, pile, up, out, no } = game;
  if (phase === 'count') return over ? null : yourTurn ? `Hole ${no + 1} is over` : 'Waiting for the others';
  if (!yourTurn) return phase === 'open' || phase === 'look' ? 'Waiting for the others' : null;
  if (phase === 'open') return up[near(props)]!.some(Boolean) ? 'Now turn up one more' : 'Turn two of your cards up';
  if (phase === 'look') return 'Look at your nearest row, and remember it';
  if (phase === 'place') return game.taken ? `Choose a place for the ${cardName(held!)}` : `Place the ${cardName(held!)}, or throw it away`;
  return `${out >= 0 ? 'Your last turn: draw' : 'Draw a card'}, or take the ${cardName(pile.at(-1)!)}`;
}

export default defineView<Seen, Move>({ View, Extra, status, hint: true, ends: 3000 });
