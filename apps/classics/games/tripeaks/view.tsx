import { isJoker, rank, RANKS } from '../../kit/rules/index.ts';
import { free, type Board } from '../../kit/engines/patience/clearing.ts';
import { STOCK, WASTE } from '../../kit/engines/patience/kind.ts';
import { TALL, type Plan } from '../../kit/engines/patience/layout.ts';
import type { Move, Seen } from '../../kit/engines/patience/patience.ts';
import { Layout, patienceView } from '../../kit/engines/patience/view.tsx';
import { useKit, useStatus, type PlayProps } from '../../kit/web/index.ts';

type Props = PlayProps<Seen<Board>, Move>;
const points = (n: number) => `${n < 0 ? `−${-n}` : n} ${n === 1 || n === -1 ? 'point' : 'points'}`;

const named = (one: number): string => {
  const name = RANKS[(one + 13) % 13]!;
  return `${name === 'ace' || name === '8' ? 'an' : 'a'} ${name}`;
};
/** What goes on the waste now: "a 6 or an 8". */
const wanted = ({ how, waste }: Board): string => {
  const on = rank(waste.at(-1)!);
  return [on - 1, on + 1].filter((one) => how.wrap || (one >= 0 && one <= 12)).map(named).join(' or ');
};

/** What to do now, or null where the page says it. */
function advice({ game: { board, done, out }, moves, seat, seats, over }: Props): string | null {
  if (over) return null;
  if (!moves) return seat !== null && (done.includes(seat) || out.includes(seat)) ? 'Finished. The others play on' : null;
  if (moves.some((move) => 'give' in move)) return seats.length > 1 ? 'No card fits any more' : 'No card fits. Take some back, or finish';
  if (!moves.some((move) => 'from' in move && move.from !== STOCK)) return 'No card fits. Draw one';
  return isJoker(board.waste.at(-1)!) ? 'Play any card on the joker' : `Play ${wanted(board)}`;
}

/** Why a tap on this place does nothing. */
function why(board: Board, at: number): string {
  if (at === STOCK) return 'The stock is used up';
  if (at === WASTE) return 'Play the next card on this one';
  if (!free(board, at)) return 'Take the cards that lie on it first';
  return `Only ${wanted(board)} goes on ${named(rank(board.waste.at(-1)!))}`;
}

/** Beside the stock how many are left, beside the waste the streak and what the last card brought, and below a ridge with a peak for each card of the streak. */
function Around({ board, last, moves, plan }: Pick<Props, 'last' | 'moves'> & { board: Board; plan: Plan }) {
  const { streak, stock } = board;
  const [left, top] = plan.at.get(STOCK)!;
  const waste = plan.at.get(WASTE)![0];
  const x = (n: number) => `${(100 * n) / plan.cols}%`;
  const y = `${(100 * top) / plan.rows}%`;
  const notes = last?.notes ?? [];
  const peak = notes.find((note) => note.kind === 'score')?.data as { points: number } | undefined;
  const cost = notes.some((note) => note.kind === 'draw') ? board.how.cost : 0;
  const ends = !!moves?.some((move) => 'give' in move);
  const played = notes.some((note) => note.kind === 'play');
  return (
    <div class="peaks-around" style={{ '--card': x(1), '--top': y, '--high': `${(140 / plan.rows)}%` }}>
      {/* The button to finish comes in its place. */}
      {!ends && (
        <p class="peaks-side left" style={{ right: x(plan.cols - left + 0.25) }}>
          <b>{stock.length}</b>
          <span>{stock.length === 1 ? 'card to draw' : 'cards to draw'}</span>
        </p>
      )}
      <p class="peaks-side right" data-warm={streak >= 3 || undefined} style={{ left: x(waste + 1.25) }}>
        <b key={streak}>
          {streak}
          {(played || cost > 0) && (
            <i class="peaks-gain" key={last!.n} aria-hidden="true" data-peak={peak ? true : undefined}>{played ? `+${streak + (peak?.points ?? 0)}` : `−${cost}`}</i>
          )}
        </b>
        <span>in a row</span>
        {moves?.some((move) => 'from' in move) && <span class="next">next +{streak + 1}</span>}
      </p>
      {streak > 0 && plan.rows - top - TALL > 1 && (
        <p class="peaks-ridge" aria-hidden="true" style={{ top: `${(100 * (top + TALL + 0.25)) / plan.rows}%` }}>
          {Array.from({ length: streak }, (_, n) => <i key={n} style={{ '--n': Math.min(n, 11) }} />)}
        </p>
      )}
    </div>
  );
}

function View(props: Props) {
  const kit = useKit();
  const { board } = props.game;
  // Said by the view, not by `status`: that waits until the last move was seen, and quick fingers would read of the card before.
  useStatus(advice(props));
  return (
    <Layout
      {...props} give="Finish" onTap={(at) => props.moves && kit.say(why(board, at))}
      around={(plan) => <Around board={board} last={props.last} moves={props.moves} plan={plan} />}
    />
  );
}

export default patienceView<Board>(View, {
  Extra: ({ game, of, seats }) => {
    const { done, of: all, score } = game.progress[of]!;
    // Beside more than two names there is room for the points alone.
    return <>{seats.length === 2 ? `${points(score!)}, ${done} of ${all}` : points(score!)}</>;
  },
  status: () => null,
  ends: 1300,
});
