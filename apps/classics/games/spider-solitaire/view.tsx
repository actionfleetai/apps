import type { Board } from '../../kit/engines/patience/building.ts';
import { draws } from '../../kit/engines/patience/kind.ts';
import { Columns, patienceView } from '../../kit/engines/patience/view.tsx';

const usual = patienceView<Board>(Columns);

export default {
  ...usual,
  // Nothing counts but whole runs.
  Extra: ({ game, of }) => <>{`${Math.floor(game.progress[of]!.done / 13)} of ${game.progress[of]!.of / 13} runs`}</>,
  status(props) {
    const { stock, columns } = props.game.board;
    const waits = props.moves && stock.length > 0 && columns.some((column) => !column.length) && !props.moves.some((move) => 'from' in move && draws(move));
    return usual.status!(props) ?? (waits ? 'No row is dealt while a column is empty' : null);
  },
} satisfies typeof usual;
