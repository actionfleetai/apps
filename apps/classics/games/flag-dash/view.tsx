import { useEffect, useRef, useState } from 'preact/hooks';
import { Board, defineView, Lately, useKit, usePick, type At, type PlayProps } from '../../kit/web/index.ts';
import type { Grid } from '../../kit/rules/grid.ts';
import { fieldOf, other, type Side } from './field.ts';
import type { Move, State } from './rules.ts';
import { why } from './why.ts';

type Props = PlayProps<State, Move>;

const NAMES = ['Red', 'Blue'] as const;
const PARTS = ['red', 'blue'] as const;
const SIDES = [0, 1] as const;
const FRAME = 0.3;
/** Whatever stands is this wide and high, in cells, and its foot is a little below the middle of its cell. */
const TALL = [1.1, 1.6] as const;
const DX = -0.05;
const DY = -0.64;
/** How long everyone stays where they were when a flag came home, before they walk back. */
const LOOK = 1500;

/** While a flag that just came home is looked at: how all stood then. */
function useLastLook({ game, table, last }: Props): State['was'] {
  const seen = useRef(table.n);
  const [, again] = useState(0);
  const look = game.was !== null && seen.current !== table.n && last?.notes[0]?.kind !== 'undo';
  useEffect(() => {
    const over = () => {
      seen.current = table.n;
      again((n) => n + 1);
    };
    if (!look) return over();
    const timer = setTimeout(over, LOOK);
    return () => clearTimeout(timer);
  }, [table.n, look]);
  return look ? game.was : null;
}

/** Red's flag runs to a point and Blue's has a notch, here as on the field. */
function Flag({ side }: { side: Side }) {
  return (
    <svg class={`flag ${PARTS[side]}`} viewBox="0 0 20 22" aria-hidden="true">
      <path class="pole" d="M3 2v19" />
      <path d={side ? 'M3 3h15l-4 4.500 4 4.500H3z' : 'M3 2l16 5.500L3 13z'} />
    </svg>
  );
}

/** Points into the square of the hint, past the head of whoever goes there. */
function Arrow({ from, to, grid }: { from: number; to: number; grid: Grid }) {
  const [x, y] = [grid.col(from) + 0.5, grid.row(from) + 0.5];
  const [dx, dy] = [grid.col(to) - grid.col(from), grid.row(to) - grid.row(from)];
  const far = Math.hypot(dx, dy);
  return (
    <g class="arrow" transform={`translate(${x} ${y}) rotate(${(Math.atan2(dy, dx) * 180) / Math.PI})`}>
      <path d={`M${far - 0.45} -0.07H${far - 0.18}V-0.21L${far + 0.14} 0L${far - 0.18} 0.21V0.07H${far - 0.45}Z`} />
    </g>
  );
}

function View(props: Props) {
  const { game, moves, play, side, hint, seats } = props;
  const field = fieldOf(game.o);
  const { grid, flag, box } = field;
  const { cols, rows } = grid;
  const flip = side === 1;
  const look = useLastLook(props);
  const { at, taken } = look ?? game;
  const pick = usePick<Move>({ moves: look ? null : moves, play, hint, from: (move) => move.from, to: (move) => move.to });
  const { last } = game;
  const kit = useKit();
  /** A tap that does nothing says why. */
  const tapped = (at: At) => {
    if (!moves?.length || look || at === pick.picked) return;
    const own = game.at.findIndex((one) => one === at);
    if (pick.picked !== null) kit.say(why(game, { from: pick.picked as number, to: at as number }, moves));
    else if (own >= 0 && (own < game.o.runners ? 0 : 1) === game.turn) kit.say(why(game, { from: at as number, to: at as number }, moves));
    else kit.say('First tap one of your runners, then where it goes.');
  };
  const scorer = last?.did === 'home' ? other(game.turn) : null;

  // Whoever is tagged waits to be reached before going back.
  const tag = last?.did === 'tag';
  const tall = { size: TALL, dx: DX, dy: flip ? 1 - TALL[1] - DY : DY };
  const pieces = [
    ...field.hedges.map((cell) => ({ at: cell, id: `hedge-${cell}`, part: 'hedge', label: 'hedge', ...tall })),
    ...SIDES.flatMap((of) => [
      { at: flag[of], id: `stand-${of}`, part: `${PARTS[of]}-stand`, ...tall },
      ...(taken[of] < 0 ? [{ at: flag[of], id: `flag-${of}`, part: `${PARTS[of]}-flag`, label: `${PARTS[of]} flag`, ...tall, delay: tag ? 240 : 0 }] : []),
    ]),
    ...at.map((cell, runner) => {
      const of: Side = runner < game.o.runners ? 0 : 1;
      const carries = taken[other(of)] === runner;
      return { at: cell, id: `runner-${runner}`, part: `${PARTS[of]}-${carries ? 'carrier' : 'runner'}`, label: `${PARTS[of]} runner${carries ? ` with the ${PARTS[other(of)]} flag` : ''}`, ...tall, delay: tag && of === game.turn ? 160 : 0 };
    }),
  ];
  // Whatever is nearer to you stands in front, and a runner in front of the stand it is on.
  const near = (piece: { at: number; id: string }) => (flip ? -1 : 1) * grid.row(piece.at) * 10 + ['stand', 'flag', 'hedge', 'runner'].indexOf(piece.id.split('-')[0]!);
  pieces.sort((a, b) => near(a) - near(b));

  const back = moves && !look ? game.step[game.turn] : null;
  const barred = back && pick.picked === back.to ? back.from : -1;
  const row = (of: Side) => <rect key={of} class={PARTS[of]} x="0.05" y={(of ? 0 : rows - 1) + 0.05} width={cols - 0.1} height="0.9" rx="0.05" />;
  const left = game.o.limit - game.n;
  const lead = game.score[0] - game.score[1] || game.takes[0] - game.takes[1];
  return (
    <>
      <Board
        label="Field" cols={cols} rows={rows} frame={FRAME} flip={flip} art={game.o.field} pick={pick}
        pieces={pieces}
        marks={[
          ...(last && last.from !== last.to && (look || !game.was) ? [{ at: last.from, kind: 'last' }, { at: last.to, kind: last.did === 'tag' ? 'tagged' : 'last' }] : []),
          ...SIDES.flatMap((of) => (taken[of] < 0 ? [] : [{ at: at[taken[of]]!, kind: 'carries' }])),
        ]}
        under={
          <>
            <g class="homes">{SIDES.map(row)}</g>
            <g class="names">
              {Array.from({ length: cols }, (_, n) => {
                const [x, y] = [n + 0.5, flip ? -FRAME / 2 : rows + FRAME / 2];
                return <text key={n} x={x} y={y} transform={flip ? `rotate(180 ${x} ${y})` : undefined}>{'abcdefg'[n]}</text>;
              })}
              {Array.from({ length: rows }, (_, n) => {
                const [x, y] = [flip ? cols + FRAME / 2 : -FRAME / 2, n + 0.5];
                return <text key={`r${n}`} x={x} y={y} transform={flip ? `rotate(180 ${x} ${y})` : undefined}>{rows - n}</text>;
              })}
            </g>
          </>
        }
        over={hint && !look ? <Arrow {...hint} grid={grid} /> : barred >= 0 && <path class="barred" d={`M${grid.col(barred) + 0.36} ${grid.row(barred) + 0.36}l0.28 0.28m0 -0.28l-0.28 0.28`} />}
        onTap={tapped}
        spot={(cell) => {
          const n = cell as number;
          const of = SIDES.find((one) => box[one][n]);
          return { label: `${grid.name(n)}${n === barred ? ', no stepping straight back' : of !== undefined ? `, box of the ${PARTS[of]} flag` : ''}` };
        }}
      />
      {look && scorer !== null && (
        <div class="scored" role="status">
          <Flag side={other(scorer)} />
          <span>{seats[scorer]!.name}: {game.score[scorer]} of {game.o.flags} flags home</span>
        </div>
      )}
      <div class="under-board">
        <p class={left <= 20 ? 'turns few' : 'turns'}>{left === 1 ? 'The last turn' : `${left} turns left`}{lead !== 0 && ` · ${NAMES[lead > 0 ? 0 : 1]} is ahead`}</p>
        <Lately />
      </div>
    </>
  );
}

/** Whose colour they play, the flags they have brought home, and how often they took one: that decides when the turns are up. */
function Extra({ game, of }: Props & { of: number }) {
  const side = of as Side;
  const { score, takes, o } = game;
  return (
    <>
      <span class="colour"><Flag side={side} />{NAMES[side]}</span>
      {o.flags > 1 && (
        <span class="home-flags" role="img" aria-label={`${score[side]} of ${o.flags} flags home`}>
          {Array.from({ length: o.flags }, (_, n) => <i key={n} data-on={n < score[side] || undefined}><Flag side={other(side)} /></i>)}
        </span>
      )}
      {takes[side] > 0 && <span class="takes">took {takes[side]}×</span>}
    </>
  );
}

function status({ game, moves, yourTurn, seats }: Props): string | null {
  if (!yourTurn || !moves?.length) return null;
  const { turn, taken, at, n } = game;
  const mine = fieldOf(game.o).box[turn];
  const { from, to } = moves[0]!;
  const what =
    from === to ? 'nobody can move, tap your runner to stay'
    : taken[other(turn)] !== at.indexOf(from) && moves.every((move) => mine[move.from]) ? 'leave the box round your flag'
    : taken[turn] >= 0 ? (taken[other(turn)] >= 0 ? 'both flags are out, run' : 'tag whoever has your flag')
    : taken[other(turn)] >= 0 ? `run the ${PARTS[other(turn)]} flag home`
    : n < 2 ? `go for the ${PARTS[other(turn)]} flag`
    : null;
  // On one device both read the same line.
  const shared = seats.filter((seat) => seat.you).length > 1;
  return what ? `${shared ? NAMES[turn] : 'Your turn'}: ${what}` : shared ? `${NAMES[turn]} to play` : null;
}

export default defineView<State, Move>({ View, Extra, status, ends: 1300, hint: true, sides: ['Red', 'Blue'] });
