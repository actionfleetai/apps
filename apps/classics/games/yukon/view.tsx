import type { Board } from '../../kit/engines/patience/building.ts';
import { Columns, patienceView } from '../../kit/engines/patience/view.tsx';

// Columns grow long here. On a wide screen they get all of its height, on a
// phone each card shows as much as there is room for.
export default patienceView<Board>((props) => <Columns {...props} beside roomy />);
