import { useState } from 'preact/hooks';
import { Board, Button, defineView, Part, useKit, usePick, type At, type Piece, type PlayProps } from '../../kit/web/index.ts';
import { BOARDS, nameOf, type BoardId, type Shape } from './boards.ts';
import type { Move, Sheet, View as Seen } from './rules.ts';

type Props = PlayProps<Seen, Move>;

/** The picture of the board is a square with room for the holes inside a circle, and a groove round it for the pegs that are off. As parts of half its side: */
const FIELD = 0.805;
const GROOVE = 0.9;
const TRACK = 0.145;
/** The skin has six kinds of peg. They are for the eye only, and in this order few of a kind stand side by side, on any board. */
const ORDER = '32615346421523565434612';
const kind = (peg: number): string => `peg-${ORDER[peg % ORDER.length]}`;

interface Plan {
  /** Cells across the whole picture. */
  side: number;
  /** The top left corner of each hole, and of each place in the groove. */
  spots: Record<string, readonly [number, number]>;
  /** Cells wide, for a peg in the groove. */
  small: number;
}
function planOf(shape: Shape): Plan {
  const at = shape.holes.map(([x, y]) => (shape.slant ? [x - y / 2, (y * Math.sqrt(3)) / 2] : [x, y]) as [number, number]);
  const n = at.length;
  const mid = [0, 1].map((k) => at.reduce((sum, one) => sum + one[k]!, 0) / n);
  const far = Math.max(...at.map(([x, y]) => Math.hypot(x - mid[0]!, y - mid[1]!)));
  const half = (far + 0.52) / FIELD;
  const small = Math.min(0.8, TRACK * half, (2 * Math.PI * GROOVE * half) / n);
  const spots: Plan['spots'] = {};
  at.forEach(([x, y], hole) => (spots[hole] = [x - mid[0]! + half - 0.5, y - mid[1]! + half - 0.5]));
  for (let k = 0; k < n; k++) {
    // From the bottom, round to the left.
    const turn = Math.PI / 2 + (k * small) / (GROOVE * half);
    spots[`off-${k}`] = [half + Math.cos(turn) * GROOVE * half - small / 2, half + Math.sin(turn) * GROOVE * half - small / 2];
  }
  return { side: half * 2, spots, small };
}
const plans = new Map<BoardId, Plan>();
const planFor = (id: BoardId): Plan => plans.get(id) ?? plans.set(id, planOf(BOARDS[id])).get(id)!;

const pegsLeft = (sheet: Sheet): number => sheet.pegs.filter((peg) => peg >= 0).length;
const pegs = (many: number): string => (many === 1 ? 'one peg' : `${many} pegs`);
const stuck = ({ moves }: Props): boolean => moves !== null && moves.length === 1 && 'stop' in moves[0]!;

/** Why a tap on this place does nothing, to someone who has a peg in hand or not. */
function whyNot(sheet: Sheet, hole: number, held: boolean): string {
  if (sheet.choosing) return 'No answer is known from that hole. Take out a peg with a ring';
  if (held) return 'A peg lands two holes away, just past the peg it jumps over';
  return sheet.pegs[hole]! < 0 ? 'That hole is empty. Tap a peg with a ring first' : 'This peg cannot jump now: it needs a peg beside it, and an empty hole behind that one';
}

function View(props: Props) {
  const { game, moves, play, hint, over, table } = props;
  const kit = useKit();
  const [no, setNo] = useState({ hole: -1, n: -1, times: 0 });
  const sheet = game.board;
  const shape = BOARDS[sheet.board];
  const plan = planFor(sheet.board);
  const pick = usePick<Move>({
    moves: stuck(props) ? null : moves, play, hint,
    from: (move) => ('from' in move ? move.from : null),
    to: (move) => ('from' in move ? move.to : 'lift' in move ? move.lift : -1),
  });
  const refuse = (at: At) => {
    // A tap on the peg in hand puts it down, and when no jump is left the line below has said so.
    if (!moves || stuck(props) || at === pick.picked) return;
    kit.say(whyNot(sheet, at as number, pick.picked !== null));
    setNo({ hole: at as number, n: table.n, times: no.times + 1 });
  };
  const [from, , to] = sheet.last;
  const middle = (hole: number) => plan.spots[hole]!.map((x) => x + 0.5);
  const done = over !== null && pegsLeft(sheet) === 1;
  const pieces: Piece[] = [
    ...sheet.pegs.flatMap((peg, hole): Piece[] => (peg < 0 ? [] : [{
      at: hole, id: peg, part: kind(peg), label: 'peg',
      // Two names for one motion, so that a peg that jumps twice is seen to jump twice.
      class: `${hole === to ? `hops-${sheet.out.length % 2}` : ''}${done ? ' alone' : ''}${hole === no.hole && table.n === no.n ? ` stays-${no.times % 2}` : ''}`,
    }])),
    // What was jumped over waits until it has been.
    ...sheet.out.map((peg, k): Piece => ({ at: `off-${k}`, id: peg, part: kind(peg), size: plan.small, class: 'off', delay: k === sheet.out.length - 1 ? 150 : 0 })),
  ];
  return (
    <>
      <Board
        class={sheet.choosing ? 'choosing' : ''} label={`${shape.name}. ${pegsLeft(sheet)} on the board`} art="board" cols={plan.side} rows={plan.side} cells={shape.holes.map((_, hole) => hole)}
        where={(at: At) => plan.spots[at]!} pieces={pieces} pick={pick} onTap={refuse}
        under={from !== undefined && pick.picked === null && <line class="trail" x1={middle(from)[0]} y1={middle(from)[1]} x2={middle(to!)[0]} y2={middle(to!)[1]} />}
        spot={(at) => ({ label: `${nameOf(shape, at as number)}${at === sheet.goal ? ', the last peg goes here' : ''}`, class: at === sheet.goal ? 'goal' : '', content: <Part name={at === sheet.goal ? 'goal' : 'hole'} class="hole" /> })}
      />
      <div class="stuck">
        {stuck(props) && <Button kind="main" data-can onClick={() => play({ stop: true })}>Finish with {pegs(pegsLeft(sheet)).replace(' ', '\u00a0')}</Button>}
      </div>
    </>
  );
}

function status(props: Props): string {
  const { game: { board: sheet, shared, out }, hint, over, seat, table } = props;
  if (over) return '';
  if (seat !== null && !shared && out.includes(seat)) return `Done, with ${pegs(pegsLeft(sheet))} left${table.may.undo ? '. Or take back and try on' : ''}`;
  if (stuck(props) && hint) return 'Take back a few jumps, then ask again';
  if (stuck(props)) return `${pegsLeft(sheet) === 1 ? 'Not in the marked hole' : 'No jumps left'}${table.may.undo ? '. Take back, or finish' : ''}`;
  if (hint && 'from' in hint && hint.best !== undefined) {
    if (hint.best > 1) return hint.sure ? `From here ${pegs(hint.best)} is the best there is` : `The best way found leaves ${pegs(hint.best)}`;
    return hint.sure ? 'The marked hole is out of reach now' : 'No way to the marked hole found';
  }
  if (sheet.choosing) return 'Take out any peg with a ring to begin';
  if (!sheet.last.length) return sheet.goal >= 0 ? 'Leave one peg, in the hole with four dots' : 'Jump over a peg to take it off';
  return '';
}

/** How many pegs are left, for each player. */
function Extra({ game, of }: Props & { of: number }) {
  const many = game.progress[of]!.score!;
  if (game.progress.length === 1) return <span class="pegs-left"><b>{many}</b> {many === 1 ? 'peg' : 'pegs'} left</span>;
  const done = !game.shared && game.out.includes(of);
  return <span class="pegs-of" role="img" aria-label={`${pegs(many)} left${done ? ', done' : ''}`}><Part name="peg-1" /> {many}{done && ' ✓'}</span>;
}

export default defineView<Seen, Move>({ View, Extra, status, hint: true, ends: 1300 });
