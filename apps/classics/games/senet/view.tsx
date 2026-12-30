import { useEffect, useState } from 'preact/hooks';
import { HomeCount, PassButton, Place, RaceBoard, RaceDice, raceEnds, useRaceKeys, type RaceProps } from '../../kit/engines/race/view.tsx';
import type { Went } from '../../kit/engines/race/track.ts';
import { defineView, useKit, type At, type Mark } from '../../kit/web/index.ts';
import { cellOf, LAST, OFF, plan, type O } from './board.ts';
import type { Move, State } from './rules.ts';
import { answer, HOUSES, status } from './words.ts';

/** The edge of the picture of the board, in squares: its frame, and room for the shadow. */
const EDGE = 0.4;
/** Pieces that are off stand four to a row in their box, so far apart. */
const [STEP, ROW] = [0.7, 0.74];
/** The squares with a number on them: the others have a mark of their own. */
const PLAIN = Array.from({ length: LAST }, (_, n) => n + 1).filter((square) => !HOUSES[square]);

/** Whether the screen is higher than wide: then the board stands up. */
function useUpright(): boolean {
  const [query] = useState(() => matchMedia('(max-aspect-ratio: 1 / 1)'));
  const [upright, set] = useState(query.matches);
  useEffect(() => {
    const tell = () => set(query.matches);
    query.addEventListener('change', tell);
    return () => query.removeEventListener('change', tell);
  }, [query]);
  return upright;
}

/** The two layouts, in squares from the board's top left one, as the pictures have them: the boxes are beside the board, or below it. */
const TALL = { cols: 3, rows: 10, frame: [EDGE, 3.7, EDGE, EDGE], near: [3.5, 8.5], far: [3.5, -0.2], sticks: [3.45, 1.95, 3.2, 3.5], count: [3.45, 5.7, 3.2, 1.9] } as const;
const WIDE = { cols: 10, rows: 3, frame: [EDGE, EDGE, 3.2, EDGE], near: [-0.3, 4], far: [7.2, 4], sticks: [3, 3.55, 2.7, 2.6], count: [5.75, 3.85, 1.4, 2] } as const;

/** Where the last piece came from, and where it is now. */
const lastMarks = ({ last }: RaceProps): Mark[] =>
  (last?.notes ?? []).flatMap(({ kind, data }) => {
    if (kind !== 'move') return [];
    const { from, trail, carried } = data as Went;
    return [from, carried ?? trail.at(-1)!].filter((square) => square !== OFF).map((at) => ({ at, kind: 'last' }));
  });

function View(props: RaceProps) {
  const { game, side } = props;
  const kit = useKit();
  const keys = useRaceKeys(props);
  const upright = useUpright();
  const lay = upright ? TALL : WIDE;
  const course = plan(game.o as O);
  const slot = (seat: number, n: number): readonly [number, number] => {
    const [x, y] = seat === side ? lay.near : lay.far;
    return [x + (n % 4) * STEP, y + Math.floor(n / 4) * ROW];
  };
  const where = (at: At): readonly [number, number] => {
    if (typeof at !== 'number') {
      // Those that are off stand in a row; the next one goes behind them.
      const [, seat, n] = at.split('-').map(Number) as [number, number, number];
      const steps = game.steps[seat]!;
      return slot(seat, steps.filter((step, k) => step === OFF && (k < n || steps[n] !== OFF)).length);
    }
    const { row, along } = cellOf(at);
    return upright ? [row, along] : [along, row];
  };
  const standing = new Set(game.steps.flat());
  const idle = (at: At) => {
    const why = typeof at === 'number' && answer(props, at);
    if (why) kit.say(why);
  };
  const pips = game.by < 0 ? 0 : course.dice.read(game.faces)[0]!;
  return (
    <div class="senet-fit" {...keys}>
      <RaceBoard
        props={props} plan={course} cols={lay.cols} rows={lay.rows} frame={lay.frame} label="Senet board" where={where} marks={lastMarks(props)} aims onIdle={idle}
        class={upright ? 'senet tall' : 'senet'} art={upright ? 'board-tall' : 'board'}
        name={(square) => `square ${square}${HOUSES[square] ? `, ${HOUSES[square]![0]}` : ''}`}
        piece={(seat, n) => ({ part: `piece-${seat + 1}`, label: seat ? 'spool' : 'cone', size: game.steps[seat]![n] === OFF ? 0.76 : 1 })}
        under={PLAIN.map((square) => {
          const [x, y] = where(square);
          // Under a piece there would be only a bit of it to see.
          return <text key={square} class="number" data-under={standing.has(square) || undefined} x={x + 0.11} y={y + 0.29}>{square}</text>;
        })}
      >
        <Place x={lay.sticks[0]} y={lay.sticks[1]} w={lay.sticks[2]} h={lay.sticks[3]}><RaceDice props={props} plan={course} /></Place>
        {pips > 0 && (
          <Place x={lay.count[0]} y={lay.count[1]} w={lay.count[2]} h={lay.count[3]} class="count-place">
            <p key={game.rolls} class="pips"><b>{pips}</b>{course.again!([pips]) && <span>roll again</span>}</p>
          </Place>
        )}
      </RaceBoard>
      <PassButton props={props} />
    </div>
  );
}

export default defineView<State, Move>({
  View, status, hint: true, ends: (props) => raceEnds(props, plan(props.game.o as O)), sides: ['Cones', 'Spools'],
  Extra: ({ of, ...props }) => <HomeCount props={props} plan={plan(props.game.o as O)} of={of} part={`piece-${of + 1}`} />,
});
