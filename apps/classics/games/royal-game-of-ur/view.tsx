import { HomeCount, nameOf, PassButton, Place, RaceBoard, RaceDice, raceEnds, useRaceKeys, useSeen, type RaceProps } from '../../kit/engines/race/view.tsx';
import { homeOf, type Plan, type Went } from '../../kit/engines/race/track.ts';
import { defineView, useKit, type At, type Mark } from '../../kit/web/index.ts';
import { plan, ROSETTES, whyNot, type O } from './board.ts';
import type { Move, State } from './rules.ts';

// The board stands upright, three squares wide. At each side is a strip for the
// pieces off it. The picture of the board has the same strips and the same edge.
const STRIP = 1.5;
const FRAME = 0.1;
/** Pieces off the board stand in two columns, each half a step on from the one before. */
const COLUMNS = [-0.09, 0.58];

/** Your squares are on the right, and the middle row runs up, away from you. */
const spots = (side: number) => (at: At): readonly [number, number] => {
  if (typeof at === 'number') {
    const row = Math.floor(at / 8);
    return [STRIP + (row === 1 ? 1 : row === side * 2 ? 2 : 0), 7 - (at % 8)];
  }
  const [kind, seat, n] = at.split('-') as [string, string, string];
  const out = COLUMNS[Number(n) % 2]!;
  const x = Number(seat) === side ? STRIP + 3 + FRAME + out : STRIP - FRAME - 1 - out;
  // Who comes in next stands by the square they come in on. Pieces that are done are stacked closer.
  return [x, kind === 'yard' ? 3.98 + Number(n) * 0.43 : Number(n) * 0.19 - 0.16];
};

/** Small arrows between your squares: the way your pieces go. */
function Way({ course, side, where }: { course: Plan; side: number; where(at: At): readonly [number, number] }) {
  const middles = course.paths[side]!.map((at) => where(at)).map(([x, y]) => [x + 0.5, y + 0.5] as const);
  const [first, last] = [middles[0]!, middles.at(-1)!];
  const all = [[first[0] + 1, first[1]] as const, ...middles, [last[0] + 1, last[1]] as const];
  return (
    <g class="ur-way">
      {all.slice(1).map(([x, y], n) => {
        const [fx, fy] = all[n]!;
        return <path key={n} d="M-0.07 -0.09L0.06 0L-0.07 0.09Z" transform={`translate(${(x + fx) / 2} ${(y + fy) / 2}) rotate(${(Math.atan2(y - fy, x - fx) * 180) / Math.PI})`} />;
      })}
    </g>
  );
}

/** Where the last piece came from, and where it is now. */
function lastMarks(props: RaceProps, course: Plan): Mark[] {
  return (props.last?.notes ?? []).flatMap(({ kind, data }) => {
    if (kind !== 'move') return [];
    const { seat, from, trail } = data as Went;
    return [from, trail.at(-1)!].filter((step) => step > 0 && step < homeOf(course, seat)).map((step) => ({ at: course.paths[seat]![step - 1]!, kind: 'last' }));
  });
}

/** The dice of one player, in the waist of the board on their side, with what they add up to. */
function Throw({ props, course, of }: { props: RaceProps; course: Plan; of: number }) {
  const { game, side, over, moves } = props;
  const seen = useSeen(props, course);
  const next = seen && game.rolling && game.turn === of && !over;
  const word = next ? (moves?.[0]?.roll ? 'Roll' : null) : game.by === of ? course.dice.read(game.faces)[0]! : null;
  return (
    <Place x={of === side ? STRIP + 2 + FRAME : -FRAME} y={2.06} w={STRIP + 1} h={1.88} class="ur-throw">
      <RaceDice props={props} plan={course} of={of} />
      {word !== null && <b key={`${game.rolls}${word}`} class={next ? 'ask' : ''} aria-hidden="true">{word}</b>}
    </Place>
  );
}

function View(props: RaceProps) {
  const { game, side } = props;
  const course = plan(game.o as O);
  const where = spots(side);
  const kit = useKit();
  const keys = useRaceKeys(props);
  const idle = (at: At) => {
    const why = props.yourTurn && whyNot(course, game, at);
    if (why) kit.say(why);
  };
  return (
    <div class="ur-keys" {...keys}>
      <RaceBoard
        props={props} plan={course} cols={3 + 2 * STRIP} rows={8} frame={FRAME} label="The board of twenty squares" where={where} aims onIdle={idle}
        art="board" under={<Way course={course} side={side} where={where} />} marks={lastMarks(props, course)}
        name={(at) => `${at < 8 ? 'first' : at < 16 ? 'middle' : 'second'} row, square ${(at % 8) + 1}${ROSETTES.includes(at) ? ', rosette' : ''}`}
        piece={(seat) => ({ part: `piece-${seat + 1}`, label: seat ? 'dark piece' : 'light piece', size: 0.86 })}
      >
        <Throw props={props} course={course} of={side} />
        <Throw props={props} course={course} of={1 - side} />
      </RaceBoard>
      <PassButton props={props} />
    </div>
  );
}

/** What to do now, after what the last move did. */
function status(props: RaceProps): string | null {
  const { game, last, over, yourTurn, moves, seats } = props;
  if (over) return null;
  const mine = seats.filter((one) => one.you).length;
  const data = (what: string) => last?.notes.find(({ kind }) => kind === what)?.data;
  const by = last && last.seat >= 0 ? nameOf(props, last.seat) : '';
  const news = data('pass') ? `${by} rolled ${plan(game.o as O).dice.read(game.faces)[0]}: no move. ` : data('capture') ? `${by} sent a piece back. ` : '';
  if (!yourTurn) return news ? `${news}${nameOf(props, game.turn)} is next` : null;
  const who = mine > 1 ? `${nameOf(props, game.turn)}: ` : '';
  const say = (text: string) => news + (who ? who + text : text[0]!.toUpperCase() + text.slice(1));
  // Only a rosette leaves the turn with whoever moved.
  if (game.rolling) return say(last && game.by === game.turn && last.seat === game.turn ? 'rosette, roll again' : who ? 'roll' : 'your turn, roll');
  if (moves?.[0]?.pass) return say('nothing can move');
  const [pips] = game.left;
  return say(`move ${pips} ${pips === 1 ? 'square' : 'squares'}`);
}

export default defineView<State, Move>({
  View, hint: true, ends: (props) => raceEnds(props, plan(props.game.o as O)), status, sides: ['Light', 'Dark'],
  Extra: ({ of, ...props }) => <HomeCount props={props} plan={plan(props.game.o as O)} of={of} part={`piece-${of + 1}`} />,
});
