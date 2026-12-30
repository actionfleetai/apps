import { Columns, patienceView } from '../../kit/engines/patience/view.tsx';

// The fastest is best on the day's deal, so the time is shown.
export default patienceView(Columns, { timed: true });
