import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Board, defineView, Part, still, useKit, type PlayProps } from '../../kit/web/index.ts';
import type { PuzzleView } from '../../kit/rules/index.ts';
import { armsOf, besides, flow, turned, turnsTo } from './logic.ts';
import type { Action, Sheet } from './rules.ts';

type Props = PlayProps<PuzzleView<Sheet>, Action>;

const partOf = (arms: number, wet: boolean): string => `${wet ? 'wet' : 'dry'}-${['up', 'right', 'down', 'left'].filter((_, way) => arms & (1 << way)).join('-')}`;
/** How long water takes from one piece to the next, in ms. */
const STEP = 45;
/** How long a hint is pointed at before it turns. */
const POINT = 650;

/** What a player has asked for that the rules have not answered yet. */
interface Tap {
  at: number;
  /** Quarter turns, or 0 to lock or unlock it. */
  by: number;
  /** What `seen` said when this was sent. Once it says something else, the board has the change itself. */
  sent?: number;
}
const seen = (board: Sheet, { at, by }: Tap): number => (by ? board.turns : Number(board.locked[at]));

function View({ game, play, yourTurn, over, hint, last, seat, table }: Props) {
  const { board, shared } = game;
  const { cols, rows, wrap, source, fixed, limit } = board;
  const kit = useKit();

  // A piece turns under the finger at once, however far the rules are, and quick taps wait in line.
  const [taps, setTaps] = useState<Tap[]>([]);
  const waiting = taps.filter((tap) => tap.sent === undefined || tap.sent === seen(board, tap));
  const pieces = [...board.pieces];
  const locked = [...board.locked];
  for (const { at, by } of waiting) {
    if (by) pieces[at] = turned(pieces[at]!, by);
    else locked[at] = !locked[at];
  }
  const turns = board.turns + waiting.reduce((sum, { by }) => sum + by, 0);
  useEffect(() => setTaps([]), [table.round, !yourTurn]);
  const next = taps[0];
  useEffect(() => {
    if (!next || next.sent !== undefined || !yourTurn) return;
    const { at, by } = next;
    setTaps(([, ...rest]) => [{ at, by, sent: seen(board, next) }, ...rest]);
    // What was refused is forgotten, with all that came after it: it built on that.
    void play(by ? { do: 'turn', at, by } : { do: 'lock', at }).then((taken) => setTaps((now) => (taken ? now.slice(1) : [])));
  }, [next]);

  const able = (at: number) => yourTurn && !fixed[at] && !locked[at] && armsOf(pieces[at]!) < 4;
  const tap = (at: number) => {
    if (!yourTurn) return;
    if (!able(at)) {
      kit.sound('refuse');
      return kit.say(fixed[at] ? 'Bolted down: it is right as it is' : locked[at] ? 'Locked. Hold it to unlock it' : 'This one is the same all round');
    }
    if (limit && turns >= limit) return;
    setTaps((now) => {
      const end = now.at(-1);
      // The first in line is being sent, so only a later one can still grow.
      return now.length > 1 && end!.at === at && end!.by % 3 ? [...now.slice(0, -1), { at, by: end!.by + 1 }] : [...now, { at, by: 1 }];
    });
  };
  const lock = (at: number) => {
    if (yourTurn && !fixed[at]) setTaps((now) => [...now, { at, by: 0 }]);
  };

  // A hint is pointed at for a moment, and then it turns by itself: after a pause, if one came between.
  useEffect(() => {
    if (!hint || table.paused) return;
    const timer = setTimeout(() => void play(hint), POINT);
    return () => clearTimeout(timer);
  }, [hint, table.paused]);

  const beside = besides(board);
  const far = flow(pieces, beside, source);
  // Water that has just found a way fills one piece after the other.
  const before = useRef<number[]>([]);
  const fresh = far.flatMap((steps, at) => (steps >= 0 && (before.current[at] ?? 0) < 0 ? [steps] : []));
  const first = Math.min(...fresh);
  useEffect(() => void (before.current = far));

  const lastTurn = last?.notes.find((note) => note.kind === 'turn')?.data as { at: number; sure: boolean } | undefined;
  const theirs = shared && last && last.seat >= 0 && last.seat !== seat && !over ? lastTurn?.at : undefined;
  const pointed = hint ? hint.at : lastTurn?.sure && last?.seat === seat && !over ? lastTurn.at : undefined;
  const solved = over?.reason.startsWith('Solved') && far.every((steps) => steps >= 0);

  const edge = wrap ? 0.42 : 0.28;
  const round = Array.from({ length: (cols + 2) * (rows + 2) }, (_, n) => [(n % (cols + 2)) - 1, Math.floor(n / (cols + 2)) - 1] as const).filter(([x, y]) => x < 0 || y < 0 || x === cols || y === rows);

  return (
    <div
      class={`pipes${wrap ? ' round' : ''}${solved ? ' solved' : ''}`}
      style={{ '--edge': edge, '--frame': `url("${new URL(kit.skin.parts.frame?.url ?? '', document.baseURI).href}")` }}
      onKeyDown={(event) => {
        const at = (event.target as HTMLElement).dataset.at;
        if (event.key.toLowerCase() === 'l' && at !== undefined && !event.ctrlKey && !event.metaKey && !event.altKey) lock(Number(at));
      }}
    >
      <Board
        key={table.round} label="The pipes" cols={cols} rows={rows} frame={edge}
        onTap={(at) => tap(at as number)} onAlt={(at) => lock(at as number)} can={(at) => able(at as number)}
        under={wrap && (
          <>
            {round.map(([x, y]) => {
              const at = ((y + rows) % rows) * cols + ((x + cols) % cols);
              return ['tile', partOf(pieces[at]!, far[at]! >= 0)].map((name) => <image key={`${x},${y},${name}`} href={kit.skin.parts[name]?.url} x={x} y={y} width="1" height="1" />);
            })}
          </>
        )}
        over={wrap && <rect class="seam" x="0" y="0" width={cols} height={rows} />}
        spot={(place) => {
          const at = place as number;
          const wet = far[at]! >= 0;
          const ways = ['up', 'right', 'down', 'left'].filter((_, way) => pieces[at]! & (1 << way));
          return {
            label: [`row ${Math.floor(at / cols) + 1}, column ${(at % cols) + 1}`, at === source && 'the source', `opens ${ways.join(', ')}`, wet ? 'water' : 'dry', fixed[at] && 'bolted down', locked[at] && 'locked'].filter(Boolean).join(', '),
            class: [locked[at] && !over && 'sure', at === pointed && 'pointed', at === theirs && 'theirs'].filter(Boolean).join(' '),
            content: <Pipe arms={pieces[at]!} wet={wet} late={wet && fresh.length ? (far[at]! - first) * STEP : 0} far={far[at]!} source={at === source} fixed={fixed[at]!} locked={locked[at]! && !over} />,
          };
        }}
      />
    </div>
  );
}

interface PipeProps {
  arms: number;
  wet: boolean;
  /** Water gets here this much later, in ms. */
  late: number;
  far: number;
  source: boolean;
  fixed: boolean;
  locked: boolean;
}
function Pipe({ arms, wet, late, far, source, fixed, locked }: PipeProps) {
  const piece = useRef<HTMLSpanElement>(null);
  const was = useRef(arms);
  useLayoutEffect(() => {
    const by = turnsTo(was.current, arms);
    was.current = arms;
    // Added to a turn that is still on its way, so quick taps run into one.
    if (by && !still()) piece.current!.animate([{ rotate: `${-90 * by}deg`, zIndex: 2 }, { rotate: '0deg', zIndex: 2 }], { duration: 130 + 60 * by, easing: 'cubic-bezier(.3,.2,.3,1.2)', composite: 'add' });
  }, [arms]);
  return (
    <span class="pipe" style={{ '--late': late, '--far': Math.max(0, far) }}>
      <Part name="tile" class="ground" />
      <span class={`turns${wet ? ' wet' : ''}`} ref={piece}>
        <Part name={partOf(arms, false)} class="empty" />
        <Part name={partOf(arms, true)} class="full" />
        {fixed && <Part name="fixed" />}
      </span>
      {source && <Part name="source" class="source" />}
      {locked && <Part name="lock" class="lock" />}
    </span>
  );
}

// ---------- words ----------

function status({ game, hint, last, seat, over }: Props): string {
  const { board, shared, done, out } = game;
  if (hint) return board.locked[hint.at] ? 'This one was locked the wrong way round' : 'Look at this one';
  if (seat !== null && !shared && !over) {
    if (out.includes(seat)) return 'Out of turns';
    if (done.includes(seat)) return `Solved with ${board.turns} turns. Waiting for the others`;
  }
  const left = board.limit - board.turns;
  if (board.limit && left <= 5) return left === 1 ? 'One turn left' : `${left} turns left`;
  if (last?.seat === seat && last?.notes.some((note) => note.kind === 'turn' && (note.data as { sure: boolean }).sure)) return 'Set right, and locked';
  return board.turns ? '' : 'Bring water to every piece';
}

/** The turns, and how far the water runs. */
function Extra({ game, of, over, side }: Props & { of: number }) {
  const { board, progress, shared } = game;
  const own = of === side;
  const { done, of: all } = progress[of]!;
  return (
    <>
      {(own || !shared) && (
        <span class="reach" role="img" aria-label={`water in ${done} of ${all}`}>
          <span class="along"><i style={{ width: `${(100 * done) / all}%` }} /></span>
          {done}/{all}
        </span>
      )}
      {own && (
        <span>
          {board.turns}{board.limit > 0 && ` of ${board.limit}`} {board.turns === 1 && !board.limit ? 'turn' : 'turns'}
          {over && board.least !== null && board.least < board.turns && <span class="least">, {board.least} needed</span>}
        </span>
      )}
    </>
  );
}

export default defineView<PuzzleView<Sheet>, Action>({ View, Extra, status, timed: true, hint: true, ends: 1900 });
