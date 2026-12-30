import type { Board } from '../../kit/engines/patience/building.ts';
import { Columns, patienceView } from '../../kit/engines/patience/view.tsx';

/** With one pass, what is left in the stock is what there is to plan with. */
function stockLeft({ stock, turned, how }: Board): string {
  return `Stock ${stock.length}${how.passes > 1 ? `, pass ${turned + 1} of ${how.passes}` : ''}`;
}

export default patienceView<Board>((props) => <Columns {...props} laid />, {
  Extra: ({ game, side, of }) => (
    <>
      <span>{`${game.progress[of]!.done} ${of === side ? 'of 104 ' : ''}home`}</span>
      {of === side && <span class="stock-left">{stockLeft(game.board)}</span>}
    </>
  ),
});
