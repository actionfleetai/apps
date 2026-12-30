import { KING, rank, RANKS } from '../../kit/rules/index.ts';
import { free, pair, type Board } from '../../kit/engines/patience/clearing.ts';
import { CELL, DRAWN, HOME, STOCK, WASTE } from '../../kit/engines/patience/kind.ts';
import type { Plan } from '../../kit/engines/patience/layout.ts';
import type { Move, Seen } from '../../kit/engines/patience/patience.ts';
import { Layout, patienceView } from '../../kit/engines/patience/view.tsx';
import { Part, useKit, type PlayProps } from '../../kit/web/index.ts';

type Props = PlayProps<Seen<Board>, Move>;
const canGive = (moves: Props['moves']) => !!moves?.some((move) => 'give' in move);

/** Why a tap on this card does nothing, or null where there is nothing to say. */
function why(board: Board, at: number): string | null {
  const { how, cards, cells, waste, drawn, stock } = board;
  if (at === STOCK) return stock.length ? null : 'The stock may not be turned over again';
  const card = at === WASTE ? waste.at(-1) : at === DRAWN ? drawn : at >= CELL ? cells[at - CELL] : cards[at];
  if (typeof card !== 'number') return null;
  if (at < CELL && !free(board, at)) return 'Take the cards that lie on it first';
  const others = [waste.at(-1), drawn, ...cells, ...cards.filter((_, place) => free(board, place))];
  if (others.some((one) => typeof one === 'number' && one !== card && pair(how, card, one))) return null;
  return how.match === 'next' ? 'No card next to it in rank is free' : rank(card) === KING ? null : `No ${RANKS[11 - rank(card)]} is free`;
}

/** How many cards are left on the stock, and where those that are taken will lie. */
function Around({ board, plan }: { board: Board; plan: Plan }) {
  const spot = (at: number) => {
    const [x, y] = plan.at.get(at)!;
    return { left: `${(100 * x) / plan.cols}%`, top: `${(100 * y) / plan.rows}%`, width: `${100 / plan.cols}%`, height: `${140 / plan.rows}%` };
  };
  return (
    <>
      {board.stock.length > 0 && <p class="pyramid-left" style={spot(STOCK)} aria-hidden="true"><b>{board.stock.length}</b></p>}
      {!board.home.length && <Part name="slot" class="pyramid-taken" style={spot(HOME)} />}
    </>
  );
}

function View(props: Props) {
  const kit = useKit();
  const { board } = props.game;
  return (
    <Layout
      {...props} corners around={(plan) => <Around board={board} plan={plan} />}
      onTap={(at) => {
        const said = props.moves && why(board, at);
        if (said) kit.say(said);
      }}
    />
  );
}

export default patienceView<Board>(View, {
  Extra: ({ game, of, seats }) => {
    const { done, of: all } = game.progress[of]!;
    return <>{`${done} of ${all}${seats.length > 1 ? '' : ' taken'}`}</>;
  },
  status: ({ game: { board }, moves, seats }) => {
    if (canGive(moves)) return seats.length > 1 ? 'No more can be taken' : 'It looks stuck. Take some moves back, or give up';
    const { how: { passes }, turned } = board;
    if (!moves || passes < 2) return null;
    return turned + 1 === passes ? 'Last pass through the stock' : `Pass ${turned + 1} of ${passes} through the stock`;
  },
  ends: 1300,
});
