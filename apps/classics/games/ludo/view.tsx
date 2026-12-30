import { HomeCount, Place, PassButton, RaceBoard, RaceDice, raceEnds, seenMs, spotOf, useRaceKeys, useThrower, type RaceProps } from '../../kit/engines/race/view.tsx';
import { handOf, homeOf, type Plan } from '../../kit/engines/race/track.ts';
import { defineView, Part, useKit, type At } from '../../kit/web/index.ts';
import { catches, cornerOf, homeAt, mustHit, plan, squareOf, STARTS, turned, waitingAt, type O } from './board.ts';
import { status, whyNot } from './words.ts';
import type { Move, State } from './rules.ts';

/** Cells of rim round the picture of the board. */
const FRAME = 0.25;
const NAMES = ['red', 'green', 'yellow', 'blue'];
/** The sign of each corner, in a square of 1: colours are never all there is to tell pieces by. */
const SIGNS = [
  <circle cx="0.5" cy="0.5" r="0.22" />,
  <rect x="0.31" y="0.31" width="0.38" height="0.38" />,
  <path d="M0.5 0.26L0.73 0.67H0.27Z" />,
  <path d="M0.5 0.22L0.75 0.5L0.5 0.78L0.25 0.5Z" />,
];
const STAR = Array.from({ length: 10 }, (_, k) => {
  const r = k % 2 ? 0.16 : 0.36, a = (k * Math.PI) / 5 - Math.PI / 2;
  return `${k ? 'L' : 'M'}${(0.5 + r * Math.cos(a)).toFixed(3)} ${(0.52 + r * Math.sin(a)).toFixed(3)}`;
}).join('') + 'Z';

/** What depends on the options is not in the picture: a star on each safe square, or the corner's sign on a start that is not; a lock on the lanes of corners that must capture first. */
function Signs({ turn, safe, locked }: { turn: number; safe: readonly number[]; locked: number[] }) {
  return (
    <g class="ludo-signs">
      {[...new Set([...STARTS, ...safe])].map((place) => {
        const [x, y] = turned(squareOf(place), turn);
        return <g key={place} transform={`translate(${x} ${y})`} class={STARTS.includes(place) ? 'start' : ''}>{safe.includes(place) ? <path d={STAR} /> : SIGNS[STARTS.indexOf(place)]}</g>;
      })}
      {locked.map((corner) => {
        const [x, y] = turned(squareOf(52 + corner * 5), turn);
        return (
          <g key={`lock${corner}`} transform={`translate(${x} ${y})`} class="lock">
            <circle cx="0.5" cy="0.5" r="0.4" />
            <rect x="0.29" y="0.46" width="0.42" height="0.31" rx="0.06" />
            <path d="M0.37 0.47V0.38A0.13 0.13 0 0 1 0.63 0.38V0.47" />
          </g>
        );
      })}
    </g>
  );
}

/** The dice, and the number to move where nobody can see it on them: what a throw of shells counts, and steps won, once the piece that won them is there. */
function Throw({ props, course, of }: { props: RaceProps; course: Plan; of?: number }) {
  const { game } = props;
  const lies = game.by >= 0 && (of === undefined || of === game.by);
  const won = props.over ? undefined : game.extra[0];
  const worth = won ?? (course.dice.part === 'cowrie' ? course.dice.read(game.faces)[0] : undefined);
  return (
    <>
      <RaceDice props={props} plan={course} {...(of !== undefined && { of })} />
      {lies && worth !== undefined && (
        <b key={won ? `won${game.count}` : game.rolls} class="ludo-worth" style={won ? { animationDuration: `${seenMs(props, course) + 100}ms` } : undefined}>{worth}{won && <span class="heard"> steps won</span>}</b>
      )}
    </>
  );
}

function View(props: RaceProps) {
  const { game, side, moves, hint } = props;
  const kit = useKit();
  const keys = useRaceKeys(props);
  const course = plan(game.o as O, game.seats);
  const hand = handOf(course, game);
  /** Tapped where nothing can be done. */
  const say = (at: At) => {
    if (!props.yourTurn) return;
    if (game.rolling) return kit.say(course.dice.part === 'cowrie' ? 'Throw the shells first' : course.dice.count > 1 ? 'Roll the dice first' : 'Roll the die first');
    const here = game.steps.flatMap((steps, seat) => steps.flatMap((step, piece) => (spotOf(course, seat, piece, step) === at ? [{ seat, piece }] : [])));
    const own = here.find(({ seat }) => seat === hand);
    if (own) kit.say(whyNot(course, game, own.piece, (moves ?? []).flatMap(({ piece }) => (piece === undefined ? [] : [game.steps[hand]![piece]!]))));
    else if (here.length) kit.say(`You move the ${NAMES[cornerOf(hand, game.seats)]} pieces`);
  };
  // Your corner is at the bottom left.
  const turn = 4 - cornerOf(side, game.seats);
  const where = (at: At): readonly [number, number] => {
    if (typeof at === 'number') return turned(squareOf(at), turn);
    const [kind, seat, n] = at.split('-') as [string, string, string];
    return (kind === 'yard' ? waitingAt : homeAt)(cornerOf(Number(seat), game.seats) + turn, Number(n));
  };
  // The tray has the colour of whoever threw what lies in it.
  const thrower = useThrower(props, course);
  const marks: { at: At; kind: string }[] = catches(course, game, moves ?? []).map((at) => ({ at, kind: 'catch' }));
  if (hint?.piece !== undefined) marks.push({ at: spotOf(course, hand, hint.piece, hint.to!), kind: 'hint' });
  const locked = game.steps.flatMap((_, seat) => (mustHit(game, seat) ? [cornerOf(seat, game.seats)] : []));
  return (
    <div class="ludo-fit" {...keys}>
      <RaceBoard
        props={props} plan={course} cols={15} rows={15} frame={FRAME} label="Ludo board" where={where} art="board"
        class={`quarter-${turn % 4} corner-${cornerOf(hand, game.seats)}`} marks={marks} under={<Signs turn={turn} safe={course.safe ?? []} locked={locked} />} onIdle={say}
        name={(place) => (place < 52 ? `square ${place + 1}${course.safe?.includes(place) ? ', safe' : ''}` : `${NAMES[Math.floor((place - 52) / 5)]} lane ${((place - 52) % 5) + 1}`)}
        piece={(seat, n) => {
          const corner = cornerOf(seat, game.seats);
          const home = game.steps[seat]![n] === homeOf(course, seat);
          return { part: `pawn-${corner + 1}`, label: `${NAMES[corner]} piece`, size: home ? [0.72, 1.08] : [1.08, 1.62], dy: home ? -0.1 : -0.29 };
        }}
      >
        {game.steps.map((_, seat) => {
          const [x, y] = turned([2.5, 11.5], cornerOf(seat, game.seats) + turn);
          return <Place key={seat} class="ludo-yard" x={x - 0.95} y={y - 0.95} w={2.9} h={2.9}><Throw props={props} course={course} of={seat} /></Place>;
        })}
      </RaceBoard>
      <div class={`ludo-tray corner-${cornerOf(thrower, game.seats)}`}>
        <Throw props={props} course={course} />
      </div>
      <PassButton props={props} />
    </div>
  );
}

/** Beside a name: its piece and how many are home. With partners, the other's piece looks out from behind it. */
function Beside({ of, ...props }: RaceProps & { of: number }) {
  const { game, seats } = props;
  const ally = game.sides.findIndex((side, seat) => side === game.sides[of] && seat !== of);
  const part = (seat: number) => `pawn-${cornerOf(seat, game.seats) + 1}`;
  return (
    <>
      {ally >= 0 && <span class="ludo-ally"><Part name={part(ally)} /><span class="heard">Partner of {seats[ally]!.name}. </span></span>}
      <HomeCount props={props} plan={plan(game.o as O, game.seats)} of={of} part={part(of)} />
    </>
  );
}

export default defineView<State, Move>({ View, Extra: Beside, hint: true, ends: (props) => raceEnds(props, plan(props.game.o as O, props.game.seats)), status });
