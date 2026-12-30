import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Board, defineView, Part, useKit, usePick, type PlayProps } from '../../kit/web/index.ts';
import { BOARDS, nameOf, overOf, QUIET } from './boards.ts';
import type { Go, Move, State } from './rules.ts';

type Props = PlayProps<State, Move>;

/** How much of the board's picture is outside the cells. art.py has the same. */
const FRAME = 0.16;
/** Moves with nothing taken, from which on the page says how many are left. */
const LATE = 24;
const SIDES = ['Light', 'Dark'];
const PARTS = ['light', 'dark'];

/** What a row of taken soldiers needs above the board, and below it, in px. */
const ROW = 48;

/** The room there is, in px: how the board lies and what goes beside it depend on it. */
function useRoom() {
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<readonly [number, number]>([0, 0]);
  useLayoutEffect(() => {
    const look = () => setRoom([box.current!.clientWidth, box.current!.clientHeight]);
    look();
    const watch = new ResizeObserver(look);
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  return [box, ...room] as const;
}

/** What one side has taken, laid out in a row, with a place for each that is still to take. The words are beside its name. */
function Row({ seat, game }: { seat: number; game: State }) {
  const net = BOARDS[game.o.board];
  const all = (net.at.length - net.empty) / 2;
  return (
    <div class="row" aria-hidden="true" style={{ '--all': all }}>
      {Array.from({ length: all }, (_, n) => <i key={n}>{n < game.taken[seat]! && <Part name={PARTS[1 - seat]!} />}</i>)}
    </div>
  );
}

const jumpsOnly = (game: State, moves: Move[]): boolean => game.o.capture === 'forced' && moves.every((move) => 'from' in move && overOf(BOARDS[game.o.board], move) >= 0);

function View({ game, moves, play, side, hint, turn }: Props) {
  const kit = useKit();
  const net = BOARDS[game.o.board];
  const [box, width, height] = useRoom();
  // Where there is more room across than down, a long board lies on its side.
  const lying = net.rows > net.cols && width > height * 1.05;
  const [cols, rows] = lying ? [net.rows, net.cols] : [net.cols, net.rows];
  const high = (rows + 2 * FRAME) / (cols + 2 * FRAME);
  const roomy = height - width * high >= 2 * ROW;
  const where = (point: number): readonly [number, number] => {
    const [x, y] = net.at[point]!;
    return lying ? [net.rows - 1 - y, x] : [x, y];
  };
  const goes = useMemo(() => moves && moves.filter((move): move is Go => 'from' in move), [moves]);
  const stops = moves !== null && moves.length > goes!.length;
  const pick = usePick<Go>({ moves: goes, play: (move) => void play(move), from: (move) => move.from, to: (move) => move.to, hint: hint && 'from' in hint ? hint : null });
  const prey = (goes ?? []).filter((move) => move.from === pick.picked).map((move) => overOf(net, move)).filter((over) => over >= 0);
  const mid = (point: number) => where(point).map((x) => x + 0.5).join(',');
  const { last } = game;
  /** Why a tap on a point does nothing. */
  const why = (point: number): string => {
    const one = game.cells[point];
    const { picked } = pick;
    if (point === picked) return '';
    if (game.jumping >= 0) return stops ? 'Only the soldier that jumped may go on' : 'The soldier that jumped must jump on';
    if (one === turn[0]! + 1) return jumpsOnly(game, moves!) ? 'That one cannot take. You must take now' : 'That soldier has no free point beside it';
    if (one) return picked === null ? 'That soldier is not yours' : prey.includes(point) ? 'To take it, tap the free point behind it' : 'You cannot take that one from there';
    if (picked === null) return 'First tap a soldier of your own';
    return jumpsOnly(game, moves!) ? 'You must take: tap a marked point' : 'It cannot go there. Tap a marked point';
  };
  return (
    <div class={`field ${lying ? 'lying' : ''} ${roomy ? 'roomy' : ''}`} ref={box} style={{ '--cols': net.cols + 2 * FRAME, '--rows': net.rows + 2 * FRAME, '--high': high }}>
      {roomy && <Row seat={1 - side} game={game} />}
      <Board
        label="Sixteen Soldiers board" cols={cols} rows={rows} frame={FRAME} flip={side === 1} art={`${game.o.board}-board`} pick={pick} arrow
        cells={net.at.map((_, point) => point)} where={(point) => where(point as number)}
        pieces={game.cells.flatMap((one, point) => {
          if (!one) return [];
          const may = stops && point === game.jumping;
          return [{ at: point, part: PARTS[one - 1]!, label: `${PARTS[one - 1]} soldier`, class: may && hint && 'stop' in hint ? 'hinted' : '', ...(may && { text: <span class="stop">Stop</span> }) }];
        })}
        marks={[
          ...(last ? [{ at: last.path[0]!, kind: 'last left' }, { at: last.path.at(-1)!, kind: 'last' }] : []),
          ...prey.map((at) => ({ at, kind: 'prey' })),
          ...(moves && jumpsOnly(game, moves) ? [...pick.sources].filter((at) => at !== pick.picked).map((at) => ({ at, kind: 'able' })) : []),
        ]}
        under={
          last && (
            <g class="way">
              <polyline points={last.path.map(mid).join(' ')} />
              {last.took.map((point) => {
                const [x, y] = where(point).map((one) => one + 0.5) as [number, number];
                return <path key={point} class="took" d={`M${x - 0.13} ${y - 0.13}l.26 .26m0-.26l-.26 .26`} />;
              })}
            </g>
          )
        }
        can={(point) => stops && point === game.jumping}
        onTap={(point) => {
          if (stops && point === game.jumping) {
            kit.sound('tap');
            void play({ stop: true });
          } else if (moves) kit.say(why(point as number));
        }}
        spot={(point) => ({ label: nameOf(net, point as number) + (stops && point === game.jumping ? ', stop here' : '') })}
      />
      {roomy && <Row seat={side} game={game} />}
    </div>
  );
}

/** The side, and what it has taken, laid in a row. */
function Extra({ game, of }: Props & { of: number }) {
  const took = game.taken[of]!;
  return (
    <>
      <span class="colour"><Part name={PARTS[of]!} /> {SIDES[of]}</span>
      <b class="score" key={took}>{took} taken</b>
    </>
  );
}

function status({ game, moves, yourTurn, seats, turn, table }: Props): string | null {
  if (!yourTurn || !moves) return null;
  const alone = seats.filter((seat) => seat.you).length === 1;
  const who = alone ? 'You' : seats[turn[0]!]!.name;
  if (game.jumping >= 0) return moves.some((move) => 'stop' in move) ? 'Jump again, or tap the soldier to stop' : `${who} must jump again`;
  if (jumpsOnly(game, moves)) return `${who} must take`;
  if (alone && table.n < 2) return 'Your turn. Tap a soldier, then a free point';
  if (game.seen.filter((one) => one === game.seen.at(-1)).length === 2) return `${alone ? 'Your turn' : who}. This position once more is a standstill`;
  if (game.quiet >= LATE) return `${alone ? 'Your turn' : who}. Standstill in ${QUIET - game.quiet} ${game.quiet === QUIET - 1 ? 'move' : 'moves'}`;
  return null;
}

export default defineView<State, Move>({ View, Extra, status, ends: 1300, hint: true, sides: SIDES });
