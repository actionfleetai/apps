import { Held, MeldTable, meldStatus, nameOf, type MeldProps } from '../../kit/engines/melds/view.tsx';
import { arrange, endsFor, sameCards } from '../../kit/engines/melds/sets.ts';
import { cardName, type Card } from '../../kit/rules/cards.ts';
import { defineView } from '../../kit/web/index.ts';
import { laidBy, lawOf } from './law.ts';
import type { Move, Own, View as Seen } from './rules.ts';

type Props = MeldProps<Own, Move>;

/** Why there is no button for the cards picked. The page has the moves, but not what stands in the way of the others. */
function whyNot({ game, moves, side }: Props, picked: Card[]): string | null {
  const { o, own, phase, owes, took, first, table, hand } = game;
  if (phase !== 'play' || !moves) return null;
  const law = lawOf(o, own.twins);
  const [card] = picked;
  if (picked.length === 1) {
    const may = moves.some((move) => move.throw === card);
    if (moves.some((move) => move.add === card)) return `Tap the meld it fits${may ? ', or discard it' : ''}`;
    if (owes >= 0) return null;
    const fits = table.some((meld) => endsFor(meld, card!, law).length > 0);
    if (fits && o.layoff === 'own' && first[side]! < 0) return 'Lay down a meld of your own before you add to others';
    return card === took && !may ? `You just took the ${cardName(card!)}: discard another` : null;
  }
  if (owes >= 0 || moves.some((move) => move.meld && sameCards(move.meld, picked, law))) return null;
  if (picked.length === 2) return 'A meld needs three cards or more';
  const all = arrange(picked, law).melds.some((meld) => meld.cards.length === picked.length);
  return all && picked.length === hand.length ? 'Keep one card to discard' : 'Those are not one set or run';
}

function View(props: Props) {
  const { game } = props;
  const { o, own, end, hands, table, seats } = game;
  const by = end && end.by >= 0 ? nameOf(props, end.by) : null;
  /** Its own melds, then what it added to others. */
  const laid = (seat: number) => [...table.filter((meld) => meld.seat === seat), ...table.filter((meld) => meld.seat !== seat)].flatMap((meld) => meld.cards.filter((_, n) => meld.by[n] === seat));
  return (
    <MeldTable
      {...props} law={lawOf(o, own.twins)} spread={o.pile === 'any'} says={(picked) => whyNot(props, picked)}
      title={by ? `${by} went out${own.rummy ? ' in one turn: double' : ''}` : end?.how === 'long' ? 'Nobody went out in 40 turns each' : 'No cards left to draw'}
      outcome={(seat) => {
        const down = laid(seat);
        // Where only what is left counts, the others' melds would hide it. Six players have no room for them.
        const shown = down.length > 0 && seats < 4 && (o.points === 'laid' || seat === end?.by);
        return {
          dead: hands?.[seat] ?? [], ...(shown && { groups: [down] }),
          note: o.points === 'laid' ? `${own.laid[seat]} laid, ${own.left[seat]} left` : own.left[seat] ? `${own.left[seat]} left` : 'out',
        };
      }}
    />
  );
}

/** Cards held and points; with points for melds, also what is laid down in this hand. */
function Extra(props: Props & { of: number }) {
  const { game: { o, own, table, seats, phase }, of } = props;
  const sum = o.points === 'laid' && phase !== 'count' ? laidBy(table, seats, lawOf(o, own.twins))[of]! : 0;
  return (
    <>
      <Held {...props} points={o.to > 0} />
      {sum > 0 && <span class="down" aria-label={`${sum} points on the table`}>+{sum}</span>}
    </>
  );
}

export default defineView<Seen, Move>({ View, Extra, status: meldStatus, hint: true, ends: 2600 });
