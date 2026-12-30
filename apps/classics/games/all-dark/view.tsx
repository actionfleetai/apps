import { useRef, useState } from 'preact/hooks';
import type { PuzzleView } from '../../kit/rules/index.ts';
import { Board, Button, defineView, Part, usePick, type PlayProps } from '../../kit/web/index.ts';
import { reachOf, type Pattern } from './lamps.ts';
import type { Action, Seen } from './rules.ts';

type Props = PlayProps<PuzzleView<Seen>, Action>;
type Tap = { at: number };

/** The pictures of a lamp, and what it is called, by its state. */
const LIGHTS = ['dark', 'amber', 'blue'];
const HOW: Record<Pattern, string> = {
  plus: 'A tap switches the light and those above, below and beside it',
  cross: 'A tap switches the light and those at its corners',
  knight: 'A tap switches the light and those a knight’s jump away',
  row: 'A tap switches the light and those to its left and right',
};
/** The rim of the board's picture is 1/20 of its width. */
const RIM = 1 / 20;

/** What a tap does, small: the lamp in the middle, and those it takes along. */
function Little({ pattern }: { pattern: Pattern }) {
  const reach = reachOf({ size: 5, pattern, wrap: false, states: 2 })[12]!;
  return (
    <svg class="little" viewBox="0 0 5 5" aria-hidden="true">
      {Array.from({ length: 25 }, (_, at) => <circle key={at} class={reach.includes(at) ? 'on' : ''} cx={(at % 5) + 0.5} cy={Math.floor(at / 5) + 0.5} r={reach.includes(at) ? 0.4 : 0.16} />)}
      <circle class="finger" cx="2.5" cy="2.5" r="0.19" />
    </svg>
  );
}

function View({ game: { board }, moves, play, hint, over, seat }: Props) {
  const { size, states, lamps, last, goal, taps, wrap } = board;
  const reach = reachOf(board);
  // Under a finger, a mouse or the keyboard's focus, before it counts.
  const [aim, setAim] = useState<number | null>(null);
  const pressed = useRef<[number, number]>([0, 0]);
  const tapsOnly = moves?.filter((move): move is Tap => 'at' in move) ?? null;
  const pick = usePick<Tap>({ moves: tapsOnly, play, to: (move) => move.at, hint: hint && 'at' in hint ? hint : null });
  const under = (event: Event): number | null => {
    const spot = (event.target as Element).closest?.<HTMLElement>('.spot');
    return spot && moves ? Number(spot.dataset.at) : null;
  };
  const [lastCol, lastRow] = last < 0 ? [(size - 1) / 2, (size - 1) / 2] : [last % size, Math.floor(last / size)];
  /** Light runs outwards from the lamp that was tapped. */
  const far = (at: number) => Math.hypot((at % size) - lastCol, Math.floor(at / size) - lastRow);
  const middle = (at: number) => ({ cx: (at % size) + 0.5, cy: Math.floor(at / size) + 0.5 });
  const solved = over !== null && lamps.every((lamp) => lamp === goal);

  return (
    <div class={`lamps${solved ? ' solved' : ''}`} data-goal={LIGHTS[goal]}>
      <div class="how-it-goes">
        <Little pattern={board.pattern} />
        <p>{HOW[board.pattern]}{wrap ? ', round the edges too' : ''}.</p>
        {states === 3 && (
          <p class="round" role="img" aria-label="Dark turns to amber, amber to blue, blue to dark">
            {LIGHTS.map((light) => <span key={light}><Part name={light} /><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg></span>)}
            <Part name="dark" />
          </p>
        )}
      </div>
      <div
        class="aiming"
        onPointerDown={(event) => {
          pressed.current = [event.clientX, event.clientY];
          setAim(under(event));
        }}
        onPointerOver={(event) => event.pointerType === 'mouse' && setAim(under(event))}
        // A finger that slides this far no longer taps, so what it aimed at is let go.
        onPointerMove={(event) => event.pointerType !== 'mouse' && Math.hypot(event.clientX - pressed.current[0], event.clientY - pressed.current[1]) > 14 && setAim(null)}
        onPointerUp={(event) => event.pointerType !== 'mouse' && setAim(null)}
        onPointerLeave={() => setAim(null)}
        onPointerCancel={() => setAim(null)}
        onFocusCapture={(event) => (event.target as Element).matches(':focus-visible') && setAim(under(event))}
        onBlurCapture={() => setAim(null)}
      >
        <Board
          label="Lights" cols={size} rows={size} art="board" frame={(size * RIM) / (1 - 2 * RIM)} pick={pick} sure={false}
          marks={!moves || aim === null ? [] : reach[aim]!.map((at) => ({ at, kind: 'aim' }))}
          under={
            <>
              <defs>
                {LIGHTS.slice(1).map((light) => (
                  <radialGradient key={light} id={`spill-${light}`}>
                    <stop class={light} offset="0" stop-opacity="0.95" />
                    <stop class={light} offset="0.3" stop-opacity="0.55" />
                    <stop class={light} offset="0.62" stop-opacity="0.16" />
                    <stop class={light} offset="1" stop-opacity="0" />
                  </radialGradient>
                ))}
              </defs>
              {lamps.map((lamp, at) => LIGHTS.slice(1, states).map((light, n) => (
                <circle key={`${at}${light}`} class={`spill ${light}${lamp === n + 1 ? ' on' : ''}`} {...middle(at)} r="1.35" fill={`url(#spill-${light})`} style={{ '--far': far(at) }} />
              )))}
            </>
          }
          over={
            <>
              {wrap && [0, 90, 180, 270].map((turn) => <path key={turn} class="round-edge" transform={`rotate(${turn} ${size / 2} ${size / 2})`} d={`M${size / 2 - 0.13} ${-size * RIM * 0.38}l0.13 ${-size * RIM * 0.36}l0.13 ${size * RIM * 0.36}`} />)}
              {last >= 0 && last !== aim && !over && <circle key={taps} class="tapped" {...middle(last)} r="0.47" />}
            </>
          }
          spot={(at) => {
            const lamp = lamps[at as number]!;
            return {
              label: `row ${Math.floor((at as number) / size) + 1}, light ${((at as number) % size) + 1}, ${LIGHTS[lamp]}`,
              content: (
                <span class="lamp" style={{ '--far': far(at as number) }}>
                  {LIGHTS.slice(0, states).map((light, n) => <Part key={light} name={light} class={`${light}${n === 0 || n === lamp ? ' on' : ''}`} />)}
                </span>
              ),
            };
          }}
        />
      </div>
      {seat !== null && board.restart && (
        <div class="under-thumb">
          <Button icon="again" disabled={!moves || !taps} data-can={(moves && taps > 0) || undefined} onClick={() => play({ again: true })}>Start over</Button>
        </div>
      )}
    </div>
  );
}

function Extra({ game: { board, progress, shared, out }, of, side }: Props & { of: number }) {
  const { taps, most, least, lamps } = board;
  const { done, of: all } = progress[of]!;
  const count = `${taps}${most ? ` of ${most}` : ''}`;
  // In a race, the others show how many lamps are left; the taps on the page are your own.
  if (progress.length > 1 && !shared && of !== side) return <span>{out.includes(of) ? 'Out of taps' : `${all - done} left`}</span>;
  return (
    <>
      <span class="taps">Taps <b key={taps}>{count}</b></span>
      {(progress.length === 1 || of === side) && <span class="least">Least <b>{least}</b></span>}
      {progress.length === 1 && <span class="least">Left <b>{lamps.length - done}</b></span>}
    </>
  );
}

const status = ({ game: { board }, over, seat, yourTurn, seats }: Props) =>
  over || seat === null || !yourTurn ? (over || seats.length === 1 ? null : 'The others are still at it')
  // Nobody should run into the end unwarned.
  : board.left <= 50 ? `The game ends in ${board.left} ${board.left === 1 ? 'tap' : 'taps'}`
  : board.goal === 0 ? 'Put out every light'
  : board.states === 3 ? 'Turn every light amber' : 'Turn on every light';

export default defineView<PuzzleView<Seen>, Action>({ View, Extra, status, hint: true, timed: true, ends: 1900 });
