import { Board, Button, defineView, Part, useKit, usePick, type At, type PlayProps } from '../../kit/web/index.ts';
import { DULL, FORT, foxWays, FOX, gooseSteps, GOOSE, grid, isJump, needs, POINTS, type Move, type State } from './field.ts';

type Props = PlayProps<State, Move>;

/** How much taller than a cell a figure is, and how much of the board is rim, in cells. */
const TALL = 0.3;
const RIM = 0.35;
/** Lines stop short of the holes. */
const HOLE = 0.15;

const middle = (at: number): [number, number] => [grid.col(at) + 0.5, grid.row(at) + 0.5];
const partOf = (o: State['o'], piece: number) => (piece === FOX ? (o.goal === 'fort' ? 'officer' : 'fox') : o.goal === 'fort' ? 'rebel' : 'goose');

/** Every line between two neighbours once: from hole to hole. */
function Lines({ o }: { o: State['o'] }) {
  return (
    <g class="field">
      {o.goal === 'fort' && <rect class="fort" x="2.1" y="4.1" width="2.8" height="2.8" rx="0.3" />}
      {POINTS.flatMap((at) => foxWays(o)[at]!.filter(({ to }) => to > at).map(({ to }) => {
        const [x1, y1] = middle(at), [x2, y2] = middle(to);
        const slants = x1 !== x2 && y1 !== y2;
        const cut = HOLE / Math.hypot(x2 - x1, y2 - y1);
        const [dx, dy] = [(x2 - x1) * cut, (y2 - y1) * cut];
        return <line key={`${at}-${to}`} class={slants ? (o.slants === 'fox' ? 'slant fox-only' : 'slant') : ''} x1={x1 + dx} y1={y1 + dy} x2={x2 - dx} y2={y2 - dy} />;
      }))}
    </g>
  );
}

/** Why a tap did nothing: `from` is what is picked up, if anything is. */
function why({ o, cells, turn, hand, chain }: State, from: number | null, at: number): string {
  const [mine, flock] = [partOf(o, turn ? FOX : GOOSE), o.goal === 'fort' ? 'Rebels' : 'Geese'];
  if (hand) return o.goal === 'fort' ? 'An officer starts on a free point of the fort.' : 'The fox starts on a free point.';
  if (chain >= 0) return o.must ? 'Jump again, over the next one.' : 'Jump again, or stop here.';
  const piece = cells[at];
  if (piece === (turn ? FOX : GOOSE)) return turn && o.must ? `Another ${mine} can jump, so it must.` : `This ${mine} cannot move now.`;
  if (from === null) return `Tap ${mine === 'officer' ? 'an' : 'a'} ${mine} first.`;
  const next = foxWays(o)[from]!.some(({ to }) => to === at);
  if (turn) return piece ? (next ? 'There is no free point right behind.' : `Too far for this ${mine}.`) : next ? `The ${mine} can jump, so it must.` : 'One point along a line, or a jump over one piece.';
  if (piece) return `${flock} never jump.`;
  if (!next) return 'One point at a time, along a line.';
  if (gooseSteps({ ...o, steps: 'any' })[from]!.includes(at)) return o.steps === 'ahead' ? `${flock} only go ahead.` : `${flock} never go back.`;
  return `Slanting lines are for the ${partOf(o, FOX)} only.`;
}

/** The turns so far, a chain of jumps in one, and the last few of them. */
function Turns({ table }: Props) {
  const turns: { text: string }[] = [];
  for (const { text } of table.log) {
    const last = turns.at(-1);
    if (last && text.startsWith('×')) last.text += text;
    else turns.push({ text });
  }
  return (
    <ol class="lately" aria-label="The last moves" aria-hidden={!turns.length}>
      {turns.slice(-4).map(({ text }, n) => <li key={n}>{text}</li>)}
    </ol>
  );
}

function View(props: Props) {
  const { game, moves, play, side, hint, table, over } = props;
  const { o, cells, last, end } = game;
  const flip = side === 0;
  const pick = usePick<Move>({ moves: moves && moves.filter((move) => !move.stop), play, hint: hint?.stop ? null : hint, from: (move) => move.from ?? null, to: (move) => move.to! });
  const kit = useKit();
  const leaps = (moves ?? []).filter((move) => !move.stop && move.from === pick.picked && move.from !== undefined && isJump(move.from, move.to!));
  const prey = leaps.map((move) => (move.from! + move.to!) / 2);
  /** Tapping the goose to be taken is as plain a wish as tapping the point behind it. */
  const other = (at: At) => {
    const leap = leaps[prey.indexOf(at as number)];
    if (leap) void play(leap);
    else if (moves && at !== pick.picked) kit.say(why(game, pick.picked as number | null, at as number));
  };
  const mayStop = !!moves?.some((move) => move.stop);
  const flock = o.goal === 'fort' ? 'rebel' : 'goose';
  // Those nearer to you stand in front.
  const order = flip ? [...POINTS].reverse() : POINTS;
  const taken = new Set(last.took);
  return (
    <>
      <Board
        label={o.goal === 'fort' ? 'Board with a fort' : 'Fox and geese board'} cols={7} rows={7} frame={RIM} flip={flip} art="board" pick={pick} onTap={other} can={(at) => prey.includes(at as number)} cells={POINTS}
        class={end && o.goal === 'fort' && end.won === 0 && FORT.every((at) => cells[at] === GOOSE) ? 'fort-taken' : ''}
        pieces={order.flatMap((at) => {
          const piece = cells[at]!;
          if (!piece) return [];
          const part = partOf(o, piece);
          const jumped = piece === FOX && taken.size > 0 && last.path.at(-1) === at;
          return [{ at, part, label: part, size: [1, 1 + TALL] as const, dy: flip ? 0 : -TALL, class: `${jumped ? `hop-${table.n % 2}` : ''}${end?.won === 0 && piece === FOX ? ' beaten' : ''}` }];
        })}
        marks={[
          ...[...new Set([last.path[0], last.path.at(-1)])].flatMap((at) => (at === undefined ? [] : [{ at, kind: 'last' }])),
          ...prey.map((at) => ({ at, kind: 'prey' })),
          ...(over && end?.won === 0 ? cells.flatMap((piece, at) => (piece === FOX ? [{ at, kind: 'check' }] : [])) : []),
        ]}
        under={
          <>
            <Lines o={o} />
            {hint?.from !== undefined && <line class="aim" x1={middle(hint.from)[0]} y1={middle(hint.from)[1]} x2={middle(hint.to!)[0]} y2={middle(hint.to!)[1]} />}
            {last.path.length > 1 && <polyline class="went" points={last.path.map((at) => middle(at).join()).join(' ')} />}
            {last.took.map((at) => {
              const cross = `M${middle(at).join(' ')}m-.17-.17l.34.34m0-.34l-.34.34`;
              return <g key={at} class="took"><path d={cross} /><path d={cross} /></g>;
            })}
          </>
        }
        spot={(at) => ({ label: `${grid.name(at as number)}${prey.includes(at as number) ? ', can be taken' : ''}` })}
      />
      <div class={`foot ${o.must ? '' : 'stops'}`}>
        {mayStop ? <Button data-can class={hint?.stop ? 'hinted' : ''} onClick={() => void play({ stop: true })}>Stop here</Button> : <Turns {...props} />}
      </div>
      <span class="heard" aria-live="polite">{last.took.length ? `${last.took.length} ${last.took.length === 1 ? flock : flock === 'goose' ? 'geese' : 'rebels'} taken` : ''}</span>
    </>
  );
}

/** How far each side is from winning. */
function Extra({ game, of }: Props & { of: number }) {
  const { o, cells, geese } = game;
  const fort = o.goal === 'fort';
  const goal = o.geese - needs(o) + 1;
  const took = o.geese - geese;
  if (of === 0) {
    return (
      <>
        <span class="who"><Part name={partOf(o, GOOSE)} /><span class={fort ? 'word' : ''}>{fort ? 'Rebels' : 'Geese'}</span></span>
        <b>{fort ? `${FORT.filter((at) => cells[at] === GOOSE).length} of 9 in the fort` : `${geese} left`}</b>
      </>
    );
  }
  return (
    <>
      <span class="who"><Part name={partOf(o, FOX)} /><span class={fort ? 'word' : ''}>{fort ? 'Officers' : o.foxes > 1 ? 'Foxes' : 'Fox'}</span></span>
      <b>took {took} of {goal}</b>
    </>
  );
}

function status({ game, moves, yourTurn, seats, turn }: Props): string | null {
  const { o, hand, chain, quiet } = game;
  const left = DULL - quiet;
  const alone = seats.filter((seat) => seat.you).length === 1;
  if (yourTurn && moves) {
    const who = alone ? 'You' : seats[turn[0]!]?.name;
    if (hand) return o.goal === 'fort' ? `Put ${hand > 1 ? 'an' : 'the other'} officer in the fort` : `Put ${hand > 1 ? 'a' : 'the'} fox on a free point`;
    if (chain >= 0) return o.must ? `${who} must jump again` : `${who} may jump again, or stop`;
    if (o.must && turn[0] === 1 && moves.some(({ from, to }) => isJump(from!, to!))) return `${who} must jump`;
  }
  if (turn.length && left <= 20) return `Drawn in ${left} ${left > 1 ? 'moves' : 'move'} if nothing is taken`;
  if (!yourTurn || !moves) return null;
  const what = turn[0] === 0 ? (o.goal === 'fort' ? 'move a rebel' : 'move a goose') : o.goal === 'fort' ? 'move an officer' : `move ${o.foxes > 1 ? 'a' : 'the'} fox`;
  return alone ? `Your turn: ${what}` : `${seats[turn[0]!]!.name}: ${what}`;
}

export default defineView<State, Move>({ View, Extra, status, ends: 1600, hint: true, sides: ['Geese', 'Fox'] });
