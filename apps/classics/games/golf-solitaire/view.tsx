import type { ComponentChildren } from 'preact';
import { Button, defineView, Part, type PlayProps } from '../../kit/web/index.ts';
import { STOCK, type Step } from '../../kit/engines/patience/kind.ts';
import { TALL } from '../../kit/engines/patience/layout.ts';
import { Layout } from '../../kit/engines/patience/view.tsx';
import type { Move, Seen, SeenRound } from './rules.ts';
import { holeOver, inWords, signed, strokes, toPar, total } from './score.ts';

type Props = PlayProps<Seen, Move>;
/** How far a thick pile reaches up, in cards. */
const THICK = 0.12;
const isStep = (move: Move | null): move is Step => !!move && !('next' in move);
const left = ({ hole }: SeenRound): number => hole.cards.filter((card) => card !== null).length;

/** A round of several holes: a pin and a number for each that is finished. */
function Scorecard({ card, holes, par }: SeenRound) {
  return (
    <ol class="golf-card" aria-label="Scorecard" data-long={holes > 9 || undefined}>
      {Array.from({ length: holes }, (_, n) => {
        const cost = card[n];
        const now = n === card.length;
        const how = cost === undefined ? (now ? 'now' : null) : cost < par ? 'under' : cost > par ? 'over' : 'par';
        return (
          <li key={n} data-now={now || undefined} data-done={cost !== undefined || undefined} aria-label={`Hole ${n + 1}: ${cost !== undefined ? `${signed(cost)}, ${toPar(cost - par)}` : now ? 'being played' : 'still to come'}`}>
            <Part name={how ? `pin-${how}` : 'cup'} />
            <span aria-hidden="true">{cost === undefined ? n + 1 : signed(cost)}</span>
          </li>
        );
      })}
    </ol>
  );
}

const Figure = ({ name, children }: { name: string; children: ComponentChildren }) => <div><dt>{name}</dt><dd>{children}</dd></div>;

function View(props: Props) {
  const round = props.game.board;
  const { hole, card, holes, par } = round;
  const ended = holeOver(hole);
  const cost = strokes(hole);
  const last = card.length >= holes - 1;
  const done = card.length === holes;
  return (
    <div class="golf">
      <div class="golf-head">
        {holes > 1 && <Scorecard {...round} />}
        <dl class="golf-figures">
          <Figure name="Left">{left(round)}</Figure>
          <Figure name="Stock">{hole.stock.length}</Figure>
          <Figure name="Par">{par}</Figure>
        </dl>
      </div>
      <Layout
        {...props} game={{ ...props.game, board: hole }} moves={props.moves && props.moves.filter(isStep)} hint={isStep(props.hint) ? props.hint : null} play={(move) => props.play(move as Step)}
        around={(plan) => ended && (
          <div class="golf-end" style={{ '--at': (plan.at.get(STOCK)![1] - THICK) / plan.rows, '--tall': (TALL + THICK) / plan.rows, '--broad': 2.2 / plan.cols }}>
            <Part name={`pin-${cost < par ? 'under' : cost > par ? 'over' : 'par'}`} />
            <p>
              <b>{toPar(cost - par)}</b>
              <span>{inWords(cost)}</span>
            </p>
            {!done && props.moves && <Button kind="main" data-can onClick={() => void props.play({ next: true })}>{last ? 'Finish' : 'Next hole'}</Button>}
          </div>
        )}
      />
    </div>
  );
}

export default defineView<Seen, Move>({
  View,
  Extra({ game, of, seats }) {
    const { holes, par } = game.board;
    const { done, of: all, score } = game.progress[of]!;
    const each = all / holes;
    const played = Math.floor(done / each);
    if (holes === 1) return seats.length > 1 ? <>{played ? signed(score!) : `${each - done} left`}</> : null;
    const cost = signed(score! - played * par);
    if (seats.length > 1) return <>{played === holes ? signed(score!) : `Hole ${played + 1}`}{played > 0 && ` ${cost.startsWith('−') || cost === '0' ? cost : `+${cost}`}`}</>;
    return <>{played ? `Round: ${signed(score!)}, ${toPar(score! - played * par)}` : `Par for the round: ${holes * par}`}</>;
  },
  status({ game, moves }) {
    if (!moves || holeOver(game.board.hole)) return null;
    return moves.some((move) => isStep(move) && move.from !== STOCK) ? null : 'No card fits. Turn one up from the stock';
  },
  hint: true,
  ends: 500,
});
