import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Board, defineView, Lately, Part, usePick, useKit, type At, type Piece, type PlayProps } from '../../kit/web/index.ts';
import { between, BOARDS, shutIn } from './board.ts';
import type { Move, State } from './rules.ts';

type Props = PlayProps<State, Move>;
const TIGERS = 1;
/** The goats still to come wait here. It is a place like any other, so one can be dragged from it. */
const HERD = 'herd';
/** How much of it a finger can hit, in cells. */
const GRIP = 0.8;

/** From the outer points to the edge of the board, in cells: as art.py draws it. */
const EDGE = { square: 0.66, hill: 0.6 };
/** A beast's picture for each cell it stands in, and how far down it its feet are. */
const WIDE = 1.2;
const HIGH = (WIDE * 256) / 234;
const FEET = 0.7;
/** The herd that waits, and the pens for goats taken, are in a strip beside the board, this deep. */
const STRIP = { below: 1, beside: 1.35 };

/** Room over the board, for the horns of those in its first row. */
const HEAD = 0.16;

/** A picture this large with its feet at (x, y), counted from the corner of its place. */
const stand = (size: number, x: number, y: number) => ({ size: [WIDE * size, HIGH * size] as const, dx: x - (WIDE * size) / 2, dy: y - HIGH * FEET * size });

function View({ game, moves, play, hint, table }: Props) {
  const kit = useKit();
  const { o, cells, hand, taken, last } = game;
  const board = BOARDS[o.board];
  const edge = EDGE[o.board];
  const small = board.piece;
  const wide = Math.max(...board.spots.map(([x]) => x)) + 2 * edge;
  const high = Math.max(...board.spots.map(([, y]) => y)) + 2 * edge;

  // The strip goes where there is room: below on a phone, beside the board on a wide screen.
  const room = useRef<HTMLDivElement>(null);
  const [beside, setBeside] = useState(false);
  useLayoutEffect(() => {
    const see = () => setBeside(room.current!.clientWidth * high > room.current!.clientHeight * wide);
    see();
    const watch = new ResizeObserver(see);
    watch.observe(room.current!);
    return () => watch.disconnect();
  }, [wide, high]);
  const left = beside ? STRIP.beside : 0;

  const pick = usePick<Move>({ moves, play, hint, from: (move) => move.from ?? HERD, to: (move) => move.to });
  const point = (at: number) => board.spots[at]!;
  const middle = (at: number): readonly [number, number] => [point(at)[0] + edge + left, point(at)[1] + edge];

  // Pens for the goats the tigers need, and the herd still to come.
  const pens = Array.from({ length: o.need }, (_, n): readonly [number, number] => (beside
    ? [0.36 + (n % 2) * 0.56, high - 0.42 - Math.floor(n / 2) * 0.56]
    : [wide - 0.34 - (o.need - 1 - n) * 0.4, high + 0.68]));
  const half = Math.ceil(board.goats / 2);
  const herd = Array.from({ length: board.goats }, (_, n): readonly [number, number] => (beside
    ? [0.3 + (n % 4) * 0.23, 0.6 + Math.floor(n / 4) * 0.42]
    : [0.36 + ((n % half) * (wide - 1.1 - o.need * 0.4)) / (half - 0.5) + (n >= half ? 0.1 : 0), high + (n >= half ? 0.78 : 0.56)]));
  const aside = (at: string, [x, y]: readonly [number, number]): Piece => ({ at, part: 'goat', ...stand(0.56, x, y), class: 'aside' });
  // Only the last one can be picked up, so that it is under the finger.
  const next = herd[Math.max(0, hand - 1)]!;
  const herdAt = [next[0] - GRIP / 2, next[1] - GRIP * 0.6] as const;

  const over = game.end !== null;
  const stuck = shutIn(board, cells);
  // Those nearer to you stand in front.
  const order = cells.map((_, at) => at).sort((a, b) => point(a)[1] - point(b)[1]);
  const leaps = pick.picked === null || game.turn !== TIGERS ? [] : (moves ?? []).filter((move) => move.from === pick.picked && between(board, move) >= 0);
  const prey = leaps.map((move) => between(board, move));
  // A goat that could only go back cannot be picked up. Whoever tries is told why.
  const [asked, setAsked] = useState({ n: -1, from: -1 });
  const looking = pick.picked ?? (asked.n === table.n ? asked.from : null);
  const barred = moves ? game.barred.filter((move) => move.from === looking).map((move) => move.to) : [];
  /** A tap that no move fits: say why. */
  const explain = (at: At) => {
    if (!moves) return;
    const back = game.barred.find((move) => move.from === at || (move.from === looking && move.to === at));
    setAsked({ n: table.n, from: back ? back.from! : -1 });
    if (back) return kit.say('Goats may not go back to a board they made before.');
    if (at === HERD) return kit.say('Put a goat on a free point.');
    // Tapping the goat itself is as plain a wish as tapping the point behind it.
    const leap = leaps[prey.indexOf(at as number)];
    if (leap) return void play(leap);
    const cell = cells[at as number]!;
    const mine = game.turn === TIGERS ? 'tiger' : 'goat';
    if (!cell) return kit.say(pick.picked === null ? `Tap a ${mine} first.` : `One step along a line${mine === 'tiger' ? ', or a leap over one goat' : ''}.`);
    if ((cell === 2) !== (mine === 'tiger')) return kit.say(pick.picked === null || mine === 'goat' ? `It is the ${mine}s’ turn.` : 'No leap over that goat from here.');
    if (game.hand) return kit.say(`Goats move once all are down. Still to come: ${game.hand}.`);
    if (at !== pick.picked) kit.say(mine === 'tiger' ? 'This tiger is shut in.' : 'No free point next to this goat.');
  };

  return (
    <>
      <div class="ground" ref={room} data-board={o.board} style={{ '--left': left, '--wide': wide, '--high': high, '--head': HEAD }}>
        <Board
          label={o.board === 'hill' ? 'The hill' : 'The board'} cols={wide + left} rows={high + (beside ? 0 : STRIP.below)} frame={[HEAD, 0, 0, 0]} art={`${o.board}-board`} pick={pick} onTap={explain} can={(at) => prey.includes(at as number)}
          cells={[...cells.map((_, at) => at), ...(hand ? [HERD] : [])]}
          where={(at) => (at === HERD ? herdAt : typeof at === 'string' ? [0, 0] : [middle(at)[0] - small / 2, middle(at)[1] - small / 2])}
          pieces={[
            ...order.flatMap((at): Piece[] => {
              const cell = cells[at]!;
              if (!cell) return [];
              const tiger = cell === 2;
              const trapped = stuck.includes(at);
              return [{
                at, part: tiger ? 'tiger' : 'goat', label: tiger ? (trapped ? 'tiger, shut in' : 'tiger') : 'goat',
                ...stand(small * (tiger ? 1 : 0.9), small / 2, small / 2), class: trapped ? 'trapped' : '',
              }];
            }),
            ...herd.slice(0, hand).map((spot, n) => aside(HERD, [spot[0] - herdAt[0], spot[1] - herdAt[1]])),
            // The goat goes once the tiger has landed.
            ...pens.slice(0, taken).map((spot, n) => ({ ...aside(`pen-${n}`, spot), delay: last && last.took >= 0 && n === taken - 1 ? 260 : 0 })),
          ]}
          marks={[
            ...(last && !(over && stuck.length) ? [...(last.from >= 0 ? [{ at: last.from, kind: 'last left' }] : []), { at: last.to, kind: 'last' }] : []),
            ...(last && last.took >= 0 ? [{ at: last.took, kind: 'took' }] : []),
            ...stuck.map((at) => ({ at, kind: 'chain' })),
            ...prey.map((at) => ({ at, kind: 'prey' })),
            ...barred.map((at) => ({ at, kind: 'barred' })),
          ]}
          spot={(at) => (at === HERD ? { label: `${hand} goats still to come`, size: GRIP, class: 'herd' } : { label: `${board.names[at as number]}${barred.includes(at as number) ? ', closed: it would bring back a board from before' : prey.includes(at as number) ? ', can be taken' : ''}`, size: small })}
          under={
            <>
              {pens.map(([x, y], n) => <ellipse key={n} class="pen" cx={x} cy={y} rx="0.2" ry="0.15" />)}
              <g class="names" data-board={o.board}>
                {o.board === 'square'
                  ? [0, 1, 2, 3, 4].flatMap((n) => [
                      <text key={`c${n}`} x={left + edge + n} y={high - 0.2}>{'abcde'[n]}</text>,
                      <text key={`r${n}`} x={left + 0.19} y={edge + n}>{5 - n}</text>,
                    ])
                  : [0, 1, 7, 13, 19].map((at, n) => <text key={n} x={left + 0.2} y={middle(at)[1]}>{'abcde'[n]}</text>)}
              </g>
            </>
          }
        />
      </div>
      <Lately />
    </>
  );
}

/** What each side has done so far: goats taken, tigers shut in, goats still to come. */
function Extra({ game, of }: Props & { of: number }) {
  const board = BOARDS[game.o.board];
  const stuck = shutIn(board, game.cells).length;
  return of === TIGERS ? (
    <>
      <Part name="tiger" />
      <span>Tigers</span>
      <b>took {game.taken} of {game.o.need}</b>
    </>
  ) : (
    <>
      <Part name="goat" />
      <span>Goats</span>
      <b>shut in {stuck} of {board.tigers.length}</b>
      {game.hand > 0 && <small>{game.hand} to come</small>}
    </>
  );
}

function status({ game, moves, yourTurn, seats, turn }: Props): string | null {
  if (!yourTurn || !moves) return null;
  const alone = seats.filter((seat) => seat.you).length === 1;
  const what = game.turn === TIGERS ? 'move a tiger' : game.hand ? 'put down a goat' : 'move a goat';
  return alone ? `Your turn: ${what}` : `${seats[turn[0]!]!.name}: ${what}`;
}

export default defineView<State, Move>({ View, Extra, status, ends: 1500, hint: true, sides: ['Goats', 'Tigers'] });
