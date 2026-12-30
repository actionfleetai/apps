import type { ComponentChildren } from 'preact';
import { placeOf, type Sent } from '../../kit/engines/race/track.ts';
import { HomeCount, nameOf, PassButton, RaceBoard, RaceDice, raceEnds, raceStatus, spotOf, useRaceKeys, useThrower, type RaceProps } from '../../kit/engines/race/view.tsx';
import { defineView, Part, useKit, type At } from '../../kit/web/index.ts';
import { cornerOf, glideOf, homeAt, isTop, laneAngle, middleOf, plan, SHAPES, waitingAt, yardOf, type O } from './board.ts';
import type { Move, State } from './rules.ts';
import { bumpNews, stuck, whyNot } from './words.ts';

/** What the pieces are called in any skin: each corner has a colour, and a shape and a sign that go with it. */
const NAMES = ['red', 'green', 'blue', 'yellow'];
/** How large a piece is on a cell, in its yard and at home. Its picture is half as high again. */
const ON_RING = 1.12, WAITING = 0.84, AT_HOME = 0.86;
/** Room above the board, for the heads of those at its upper edge. */
const HEAD = [0.45, 0, 0, 0] as const;

function View(props: RaceProps) {
  const { game, side, moves, hint } = props;
  const kit = useKit();
  const { parts } = kit.skin;
  const keys = useRaceKeys(props);
  const course = plan(game.o as O, game.seats);
  const { ring, slides } = game.o as O;
  const { size, yard } = SHAPES[ring]!;
  // Your corner is at the bottom left. The board is the same from each side, so only what lies on it is turned.
  const turn = 4 - cornerOf(side, game.seats);
  const corners = game.steps.map((_, seat) => cornerOf(seat, game.seats));
  const where = (at: At): readonly [number, number] => {
    let middle;
    if (typeof at === 'number') middle = middleOf(ring, at, turn);
    else {
      const [kind, seat, k] = at.split('-') as [string, string, string];
      middle = (kind === 'yard' ? waitingAt : homeAt)(ring, corners[Number(seat)]! + turn, Number(k), course.pieces);
    }
    return [middle[0] - 0.5, middle[1] - 0.5];
  };
  const image = (part: string, [x, y]: readonly [number, number], wide: number) => <image key={`${part}|${x}|${y}`} href={parts[part]?.url} x={x - wide / 2} y={y - wide / 2} width={wide} height={wide} />;
  const lane = course.paths[0]!.length - ring;
  /** The top of the slide that a move goes down. */
  const topFor = ({ piece, by }: Move): At | undefined => {
    const step = game.steps[game.turn]![piece!]!;
    const place = placeOf(course, game.turn, step + by!);
    return slides && step && isTop(ring, place) ? place : undefined;
  };
  /** Tapped where nothing can be done. */
  const say = (at: At) => {
    if (!props.yourTurn) return;
    const here = game.steps.flatMap((steps, seat) => steps.flatMap((step, piece) => (spotOf(course, seat, piece, step) === at ? [{ seat, piece }] : [])))[0];
    if (!here) return;
    kit.say(here.seat !== game.turn ? `You move the ${NAMES[corners[game.turn]!]} pieces` : game.rolling ? 'Roll the die first' : whyNot(course, game as State, here.piece));
  };
  // What can move stands in a ring, or its whole yard does; whoever would be bumped, in a broken one. A dot is where one would land.
  const rings = (moves ?? []).flatMap(({ piece, to }) => {
    if (piece === undefined) return [];
    const step = game.steps[game.turn]![piece]!, place = spotOf(course, game.turn, piece, step), end = spotOf(course, game.turn, piece, to!);
    const [x, y] = step ? middleOf(ring, place as number, turn) : yardOf(ring, corners[game.turn]! + turn);
    const ready = { key: `ready${place}`, kind: hint?.piece === piece ? 'ready hinted' : 'ready', x, y, r: step ? 0.54 : yard };
    const hit = game.steps.some((steps, seat) => seat !== game.turn && steps.some((one, n) => spotOf(course, seat, n, one) === end));
    const [ex, ey] = where(end);
    return [ready, { key: `end${end}`, kind: hit ? 'hit' : 'end', x: ex + 0.5, y: ey + 0.5, r: hit ? 0.54 : 0.2 }];
  });
  const under: ComponentChildren = (
    <>
      <image href={parts[`board-${ring}`]?.url} width={size} height={size} />
      {corners.map((corner) => {
        const start = (corner * ring) / 4;
        const [x, y] = middleOf(ring, start, turn);
        return (
          <g key={corner}>
            {image(`yard-${corner + 1}`, yardOf(ring, corner + turn), yard * 2.12)}
            {image(`start-${corner + 1}`, [x, y], 1.06)}
            {/* Which way round: the arrow points along the ring. */}
            <path class="bump-arrow" transform={`translate(${x} ${y}) rotate(${laneAngle(ring, corner + turn) + 360 / ring})`} d="M-0.2 0H0.16M0 -0.18L0.19 0L0 0.18" />
            {Array.from({ length: lane }, (_, k) => image(`lane-${corner + 1}`, middleOf(ring, ring + corner * lane + k, turn), 1))}
          </g>
        );
      })}
      {slides && <image href={parts[`slides-${ring}`]?.url} width={size} height={size} />}
      {rings.map(({ key, kind, x, y, r }) => <g key={key} class={`bump-ring ${kind}`}><circle cx={x} cy={y} r={r} /><circle cx={x} cy={y} r={r} /></g>)}
    </>
  );
  const thrower = corners[useThrower(props, course)]! + 1;
  // Before the first roll the die shows nothing.
  const thrown = game.by < 0 ? { ...props, game: { ...game, faces: [0] } } : props;
  return (
    <div class="bump" {...keys}>
      <RaceBoard
        props={props} plan={course} cols={size} rows={size} label="Ring" frame={HEAD} where={where} under={under} aims stop={topFor} onIdle={say}
        glide={(top) => glideOf(ring, top as number, turn).map(([x, y]) => [x - 0.5, y - 0.5] as const)}
        name={(place) => (place < ring ? `cell ${place + 1}` : `${NAMES[Math.floor((place - ring) / lane)]} lane ${((place - ring) % lane) + 1}`)}
        piece={(seat, n) => {
          const step = game.steps[seat]![n]!;
          const wide = step === 0 ? WAITING : step > course.paths[seat]!.length ? AT_HOME : ON_RING;
          return { part: `piece-${corners[seat]! + 1}`, label: `${NAMES[corners[seat]!]} piece`, size: [wide, wide * 1.5], dy: 0.12 - wide * 0.42 };
        }}
      />
      <div class={`bump-tray corner-${thrower}`}>
        <Part name={`piece-${thrower}`} />
        <RaceDice props={thrown} plan={course} />
        <PassButton props={props} />
      </div>
    </div>
  );
}

/** What the last move did to somebody, then what to do now. */
function status(props: RaceProps): string | null {
  const { game, last, seats, moves } = props;
  const course = plan(game.o as O, game.seats);
  const hits = last?.notes.flatMap(({ kind, data }) => (kind === 'capture' ? [data as Sent] : [])) ?? [];
  const news = hits.length ? bumpNews(last!.seat, hits, seats.map((_, seat) => nameOf(props, seat))) : '';
  const first = moves?.[0];
  if (first?.piece !== undefined && moves!.every(({ piece }) => game.steps[game.turn]![piece!] === 0)) {
    return `${news}${seats.filter((one) => one.you).length > 1 ? `${seats[game.turn]!.name}: bring` : 'Bring'} a piece out`;
  }
  return `${news}${raceStatus(props, (seat, you) => stuck(course, game as State, seat, you)) ?? ''}`.trim() || null;
}

export default defineView<State, Move>({
  View, hint: true, ends: (props) => raceEnds(props, plan(props.game.o as O, props.game.seats)), status,
  Extra: ({ of, ...props }) => <HomeCount props={props} plan={plan(props.game.o as O, props.game.seats)} of={of} part={`piece-${cornerOf(of, props.game.seats) + 1}`} />,
});
