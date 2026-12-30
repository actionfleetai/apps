import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Board, defineView, Part, usePick, useKit, type At, type Pick, type PlayProps } from '../../kit/web/index.ts';
import { boardOf, nameOf } from './boards.ts';
import type { Move, State } from './rules.ts';

type Props = PlayProps<State, Move>;
const SIDES = ['light', 'dark'] as const;
const NAMES = ['Light', 'Dark'];

/** How wide the edge of the board is about its points, in cells: art.py has the same. */
const BORDER: Record<number, number> = { 7: 0.35, 5: 0.3, 3: 0.5 };
/** How wide a rack is, as a share of the board: art.py has the same. */
const RACK = 0.115;

const boardFor = ({ o }: State) => boardOf(o.men, o.diagonals);
const menLeft = (game: State, side: number) => game.cells.filter((man) => man === side + 1).length + game.hand[side]!;
const flies = (game: State, side: number) => game.o.fly && !game.hand[side] && menLeft(game, side) === 3;

/** Whether there is more room beside the board than above and below it; null until it has been measured. */
function useRoom() {
  const room = useRef<HTMLDivElement>(null);
  const [beside, setBeside] = useState<boolean | null>(null);
  useLayoutEffect(() => {
    const look = () => setBeside(room.current!.clientWidth > room.current!.clientHeight);
    look();
    const watch = new ResizeObserver(look);
    watch.observe(room.current!);
    return () => watch.disconnect();
  }, []);
  return { room, beside };
}

/** Where men may slide before all are down, a man that is picked up slides: the free points are not for the next one then. */
function slidesFirst(pick: Pick<Move>, moves: Move[] | null, play: (move: Move) => void): Pick<Move> {
  const { picked } = pick;
  if (picked === null) return pick;
  const slides = (moves ?? []).flatMap((move) => ('from' in move && move.from === picked ? [move] : []));
  return {
    ...pick,
    targets: new Set<At>(slides.map((move) => move.to)),
    can: (at) => pick.sources.has(at) || slides.some((move) => move.to === at),
    tap(at) {
      const slide = slides.find((move) => move.to === at);
      if (!slide) return pick.sources.has(at) ? pick.tap(at) : (pick.clear(), false);
      pick.clear();
      play(slide);
      return true;
    },
  };
}

function View({ game, moves, play, side, hint }: Props) {
  const kit = useKit();
  const { room, beside } = useRoom();
  const board = boardFor(game);
  const { wide } = board;
  const border = BORDER[wide]!;
  const across = wide + 2 * border;
  const rack = across * RACK;
  const picking = usePick<Move>({
    moves, play, hint,
    from: (move) => ('from' in move ? move.from : null),
    to: (move) => ('take' in move ? move.take : 'at' in move ? move.at : move.to),
  });
  const pick = game.o.early ? slidesFirst(picking, moves, play) : picking;

  // Each side has a rack along the board: men still to come at one end, men it took at the other.
  // A man fills four fifths of his picture, and lies within the hollow.
  const small = rack * 0.92;
  const step = small * (game.o.men > 9 ? 0.56 : 0.7);
  const rackOf = (of: number): readonly [number, number] => (of === side ? (beside ? [wide + border, -border] : [-border, wide + border]) : beside ? [-border - rack, -border] : [-border, -border - rack]);
  const where = (at: At): readonly [number, number] => {
    if (typeof at === 'number') return board.points[at]!;
    const [, kind, of, n] = /^(hand|took)(\d)-(\d+)$/.exec(at)!;
    const along = kind === 'hand' ? Number(n) * step : across - small - Number(n) * step;
    const [x, y] = rackOf(Number(of));
    const middle = (rack - small) / 2;
    return beside ? [x + middle, y + along] : [x + along, y + middle];
  };
  const row = (name: string, count: number, of: number) => Array.from({ length: count }, (_, n) => ({ at: `${name}-${n}`, part: SIDES[of]!, size: small }));
  const mid = (at: number) => [board.points[at]![0] + 0.5, board.points[at]![1] + 0.5] as const;
  const size = { 7: 'nine', 5: 'six', 3: 'three' }[wide]!;
  const picture = (name: string) => <image href={kit.skin.parts[name]?.url} x={-border} y={-border} width={across} height={across} preserveAspectRatio="none" />;

  /** A tap that does nothing says why. */
  const why = (at: At) => {
    if (!moves) return;
    const man = game.cells[at as number];
    const mine = man === game.turn + 1;
    if (game.take) kit.say(man && !mine ? 'A man in a mill is safe while another stands free' : `Tap one of the ${SIDES[1 - game.turn]} men to take him`);
    else if (game.hand[game.turn] && !game.o.early) kit.say(mine ? 'First put all your men on the board' : 'That point is taken');
    else if (mine) pick.sources.has(at) || kit.say('That man has nowhere to go');
    else if (pick.picked !== null) kit.say(man ? 'That point is taken' : 'A man slides one step along a line');
    else kit.say(man ? 'Move one of your own men' : 'First tap the man you want to move');
  };

  return (
    <div class="room" ref={room}>
      {beside !== null && (
        <Board
          label="Morris board" cols={wide} rows={wide} pick={pick} where={where} cells={board.points.map((_, at) => at)} onTap={why}
          frame={beside ? [border, border + rack, border, border + rack] : [border + rack, border, border + rack, border]}
          class={game.take ? 'taking' : game.hand[game.turn] && pick.picked === null ? 'placing' : ''}
          pieces={[
            ...game.cells.flatMap((man, at) => (man ? [{ at, part: SIDES[man - 1]!, label: `${SIDES[man - 1]} man`, size: 1 }] : [])),
            ...[0, 1].flatMap((of) => [...row(`hand${of}`, game.hand[of]!, of), ...row(`took${of}`, game.taken[of]!, 1 - of)]),
          ]}
          under={
            <>
              {[0, 1].map((of) => {
                const [x, y] = rackOf(of);
                return <image key={of} href={kit.skin.parts[beside ? 'rack-side' : 'rack']?.url} x={x} y={y} width={beside ? rack : across} height={beside ? across : rack} preserveAspectRatio="none" />;
              })}
              <rect class="shade" x={-border} y={-border} width={across} height={across} />
              {picture('board')}
              {picture(`roads-${size}`)}
              {game.o.diagonals && picture(`corners-${size}`)}
              {game.last && <circle class="last" cx={mid(game.last.to)[0]} cy={mid(game.last.to)[1]} r="0.455" />}
              {game.last && game.last.from >= 0 && <circle class="last left" cx={mid(game.last.from)[0]} cy={mid(game.last.from)[1]} r="0.26" />}
              {game.closed.map((mill) => {
                const [[x1, y1], [x2, y2]] = [mid(mill[0]!), mid(mill[2]!)];
                return (
                  <g key={mill.join()} class="mill">
                    <line x1={x1} y1={y1} x2={x2} y2={y2} />
                    {mill.map((at) => <circle key={at} cx={mid(at)[0]} cy={mid(at)[1]} r="0.455" />)}
                  </g>
                );
              })}
            </>
          }
          spot={(at) => ({ label: nameOf(board, at as number) })}
        />
      )}
    </div>
  );
}

/** Which men are theirs, how many are left, and whether they fly. */
function Extra({ game, of }: Props & { of: number }) {
  return (
    <>
      <Part name={SIDES[of]!} />
      <span>{NAMES[of]}</span>
      {game.o.men > 3 && <b>{menLeft(game, of)} men{flies(game, of) ? ', flying' : ''}</b>}
    </>
  );
}

function status({ game, yourTurn, seats, turn }: Props): string | null {
  if (!yourTurn) return null;
  const now = game.turn;
  const what = game.take ? `Take ${['one', 'two', 'three'][game.take - 1]} of the ${SIDES[1 - now]} men`
    : game.hand[now] ? (game.o.early && game.cells.includes((now + 1) as 1 | 2) ? 'Put a man down, or slide one' : 'Put a man on a free point')
    : flies(game, now) ? 'Move a man to any free point'
    : 'Slide a man along a line';
  const text = game.take ? `A mill. ${what}` : what;
  return seats.filter((seat) => seat.you).length === 1 ? text : `${seats[turn[0]!]?.name}: ${text[0]!.toLowerCase()}${text.slice(1)}`;
}

export default defineView<State, Move>({ View, Extra, status, ends: 1500, hint: true, sides: NAMES });
