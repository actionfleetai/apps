import { together, type Board } from '../../kit/engines/patience/building.ts';
import { Columns, patienceView } from '../../kit/engines/patience/view.tsx';

const table = patienceView<Board>((props) => <Columns {...props} roomy />, { timed: true });

export default {
  ...table,
  // How many cards may move as one is what every plan here turns on, so it is told all the time.
  status(props) {
    const said = table.status!(props);
    if (said || !props.yourTurn) return said;
    const { board } = props.game;
    const [onto, across] = [together(board), together(board, true)];
    if (onto === 1) return 'Cards move one at a time';
    return across < onto ? `Up to ${onto} move as one, ${across} to an empty column` : `Up to ${onto} cards move as one`;
  },
} satisfies typeof table;
