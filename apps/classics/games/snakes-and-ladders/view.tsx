import { useEffect } from 'preact/hooks';
import { lastSeen, PassButton, RaceBoard, RaceDice, raceEnds, raceStatus, useRaceKeys, useShown, type RaceProps } from '../../kit/engines/race/view.tsx';
import type { Sent, Went } from '../../kit/engines/race/track.ts';
import { defineView, Part, still, useKit, type At } from '../../kit/web/index.ts';
import { carried, colsOf, plan, ROWS, squareAt, type O } from './board.ts';
import type { Extra, Move, State } from './rules.ts';
import { Things, winding } from './things.tsx';

/** What the picture of the board has round its squares: above, right, below with the shelf for those who wait, left. */
const FRAME = [0.4, 0.4, 1.5, 0.4] as const;
const SHELF = ROWS + 0.24;

const layoutOf = (props: RaceProps) => props.game.x as Extra;
const mine = ({ seats }: RaceProps, seat: number) => seats[seat]!.you && seats.filter((one) => one.you).length === 1;
const nameOf = (props: RaceProps, seat: number) => (mine(props, seat) ? 'You' : props.seats[seat]!.name);

// ---------- where a move leads ----------

interface Way {
  move: Move;
  /** The square it walks to, and the one it ends on. */
  stop: number;
  end: number;
  bumps: number[];
}
/** The moves to choose from. Empty when there is nothing to choose. */
function waysOf(props: RaceProps): Way[] {
  const { game, moves } = props;
  const { size, finish, bump } = game.o as O;
  return (moves ?? []).flatMap((move) => {
    if (move.piece === undefined) return [];
    const far = game.steps[game.turn]![move.piece]! + move.by!;
    const end = move.to!;
    return [{ move, end, stop: far <= size ? far : finish === 'over' ? size : 2 * size - far, bumps: bump && end < size ? game.steps.flatMap((steps, seat) => (seat !== game.turn && steps.includes(end) ? [seat] : [])) : [] }];
  });
}

const courseOf = ({ game }: RaceProps) => plan(game.o as O, game.seats);

/** A button for each move, where the thumb is: what is used, and where it leads. */
function Ways({ props, ways }: { props: RaceProps; ways: Way[] }) {
  const { game, play, hint } = props;
  const { pieces, dice, size } = game.o as O;
  return (
    <div class="ways" data-count={ways.length}>
      {ways.map(({ move, stop, end, bumps }) => {
        const more = bumps.length ? <>bumps {bumps.map((seat) => <Part key={seat} name={`piece-${seat + 1}`} label={nameOf(props, seat)} />)}</> : end > stop ? `ladder at ${stop}` : end < stop ? `snake at ${stop}` : end === size ? 'home' : '';
        return (
          <button
            key={`${move.piece}-${move.by}`} type="button" class="way" data-can data-to={end > stop ? 'up' : end < stop ? 'down' : undefined}
            data-hint={(hint?.piece === move.piece && hint?.by === move.by) || undefined} data-place={`Move ${move.by} to ${end}`} onClick={() => void play(move)}
          >
            <span class="way-with">
              {pieces > 1 && <><Part name={`piece-${game.turn + 1}`} /><span class="way-from">{game.steps[game.turn]![move.piece!] || (ways.length > 2 ? <><span aria-hidden="true">–</span><span class="heard">Start</span></> : 'Start')}</span></>}
              {dice === 'choose' && <Part name={`die-${move.by}`} label={`${move.by}`} />}
            </span>
            <span class="way-to"><i aria-hidden="true">{end > stop ? '↗' : end < stop ? '↘' : '→'}</i><span class="heard">to </span>{end}</span>
            {more && <small>{more}</small>}
          </button>
        );
      })}
    </div>
  );
}

/** What the last move came to, in words, once it has been seen. */
function Story({ props }: { props: RaceProps }) {
  const { game, last, seats } = props;
  const { size } = game.o as O;
  const notes = last?.notes ?? [];
  const roll = notes.find((note) => note.kind === 'roll')?.data as { seat: number; pips: number[] } | undefined;
  const went = notes.find((note) => note.kind === 'move')?.data as Went | undefined;
  const sent = notes.flatMap((note) => (note.kind === 'capture' ? [note.data as Sent] : []));
  const seat = roll?.seat ?? went?.seat;
  if (seat === undefined) return <p class="story">{seats.length === 1 ? `Reach ${size} with as few rolls as you can.` : `First to ${size} wins.`}</p>;
  let text = '';
  if (went) {
    const stop = went.trail.at(-1)!;
    text = `${went.trail.includes(size) && stop !== size ? 'Bounces back to' : 'To'} ${stop}`;
    if (went.carried !== undefined) text += went.carried > stop ? `, up a ladder to ${went.carried}` : `, down a snake to ${went.carried}`;
    if (sent.length) text += `. ${sent.map((one) => nameOf(props, one.seat)).join(' and ')} back to the start`;
  } else if (notes.some((note) => note.kind === 'pass')) text = 'No move';
  const doneBy = (what: string) => lastSeen(props, courseOf(props)).find(({ kind }) => kind === what)?.done ?? 0;
  return (
    <p class="story" key={last!.n}>
      <b style={{ animationDelay: `${doneBy('roll')}ms` }}>{nameOf(props, seat)} {roll ? `rolled ${roll.pips.join(' and ')}` : `moved ${went!.trail.length}`}</b>
      {text && <span style={{ animationDelay: `${doneBy(went ? 'move' : 'roll')}ms` }}>{text}</span>}
    </p>
  );
}

function View(props: RaceProps) {
  const { game } = props;
  const o = game.o as O;
  const { size } = o;
  const layout = layoutOf(props);
  const kit = useKit();
  const { parts } = kit.skin;
  const keys = useRaceKeys(props);
  const cols = colsOf(size);
  const course = courseOf(props);
  const waiting = game.seats * o.pieces;

  const where = (at: At): readonly [number, number] => {
    if (typeof at === 'number') return squareAt(size, at);
    const [kind, seat, n] = at.split('-') as [string, string, string];
    const k = Number(seat) * o.pieces + Number(n);
    if (kind === 'yard') return [0.14 + k * Math.min(0.92, (cols - 1.28) / Math.max(1, waiting - 1)), SHELF];
    // Side by side on the last square, as far as there is room.
    const home = game.steps.flatMap((steps, one) => steps.flatMap((step, m) => (step === size ? [one * o.pieces + m] : [])));
    const at_ = home.indexOf(k);
    return [home.length > 1 && at_ >= 0 ? (at_ / (home.length - 1) - 0.5) * 0.5 : 0, 0];
  };
  const ways = waysOf(props);
  const choosing = ways.length > 0;

  // A climb or a slide is heard when it begins, not with the dice.
  const { last } = props;
  useEffect(() => {
    const all = lastSeen(props, course);
    const ride = all.find(({ kind }) => kind === 'climb' || kind === 'slip')?.kind;
    if (!ride) return;
    const timer = setTimeout(() => kit.sound(ride === 'climb' ? 'good' : 'bad'), still() ? 0 : all.find(({ kind }) => kind === 'move')!.landed);
    return () => clearTimeout(timer);
  }, [last?.n]);

  /** A tap on a marked square is as good as its button. */
  const idle = (at: At) => {
    if (!props.yourTurn) return;
    if (game.rolling) return kit.say('Tap the dice to roll');
    const square = typeof at === 'number' ? at : at.startsWith('home') ? size : 0;
    const led = ways.filter(({ stop, end }) => square > 0 && (stop === square || end === square));
    if (led.length === 1) void props.play(led[0]!.move);
    else if (choosing) kit.say(led.length ? 'Two ways lead there: use a button' : 'Choose with a button, or tap a marked square');
  };
  return (
    <div class="snakes" data-short={size === 50 || undefined} {...keys}>
      {/* First for those who play by keyboard or listen; style.css puts it under the board. */}
      <div class="foot" data-choosing={choosing || undefined}>
        <RaceDice props={props} plan={course} />
        <PassButton props={props} />
        <Story props={props} />
        {choosing && <Ways props={props} ways={ways} />}
      </div>
      <RaceBoard
        props={props} plan={course} cols={cols} rows={ROWS} frame={FRAME} art={size === 50 ? 'board-short' : 'board'} label="Snakes and ladders board" where={where}
        glide={(from, to) => (Number(to) > Number(from) ? [] : winding(size, [Number(from), Number(to)], 0.25).slice(1, -1).map(([x, y]) => [x - 0.5, y - 0.5] as const))}
        aims stop={(move) => ways.find((way) => way.move === move)?.stop} onIdle={idle}
        name={(square) => {
          const end = carried(layout, square);
          return `square ${square}${end > square ? `, ladder to ${end}` : end < square ? `, snake to ${end}` : ''}`;
        }}
        piece={(seat) => {
          const part = `piece-${seat + 1}`;
          const [w, h] = parts[part]?.size ?? [1, 1];
          const wide = 0.86, high = (wide * h) / w;
          // One that stands has its foot low in the square; one that lies is in the middle of it.
          return { part, label: `${props.seats[seat]!.name}’s piece`, size: [wide, high], dy: high > wide ? 0.5 - high / 2 : 0 };
        }}
        under={
          <>
            {waiting < cols - 2 && <text class="start" x={cols - 0.4} y={SHELF + 0.65}>Start</text>}
            <Things size={size} ladders={layout.ladders} snakes={layout.snakes} />
          </>
        }
        over={choosing && (
          <g class="stops">
            {ways.map(({ move, stop }) => {
              const [x, y] = squareAt(size, stop);
              return <rect key={`${move.piece}-${move.by}`} data-hint={(props.hint?.piece === move.piece && props.hint?.by === move.by) || undefined} x={x + 0.05} y={y + 0.05} width="0.9" height="0.9" rx="0.14" />;
            })}
          </g>
        )}
      />
    </div>
  );
}

/** Where a seat's pieces are. */
function Place({ props, of }: { props: RaceProps; of: number }) {
  const text = props.game.steps[of]!.map((step, _, all) => step || (all.length > 1 ? '–' : 'Start')).join(' · ');
  return <span class="at"><span class="heard">on </span>{useShown(props, courseOf(props), text)}</span>;
}

function status(props: RaceProps): string | null {
  const { game, yourTurn, seats } = props;
  const { pieces, dice } = game.o as O;
  const ways = waysOf(props);
  if (!yourTurn || !ways.length) return raceStatus(props);
  const who = seats.filter((one) => one.you).length > 1 ? `${seats[game.turn]!.name}: ` : '';
  const what = pieces > 1 && new Set(ways.map(({ move }) => move.piece)).size > 1 ? (dice === 'choose' ? 'choose a piece and a die' : 'choose a piece') : dice === 'choose' ? 'choose a die' : 'tap to move';
  return who + (who ? what : what[0]!.toUpperCase() + what.slice(1));
}

export default defineView<State, Move>({
  View, status, hint: true,
  ends: (props) => raceEnds(props, courseOf(props)),
  points: (rolls) => `${rolls} ${rolls === 1 ? 'roll' : 'rolls'}`,
  Extra: ({ of, ...props }) => (
    <>
      <Part name={`piece-${of + 1}`} />
      <Place props={props} of={of} />
      {props.seats.length === 1 && <span>in {props.game.rolls} {props.game.rolls === 1 ? 'roll' : 'rolls'}</span>}
    </>
  ),
});
