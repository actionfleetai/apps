import { useRef, useState } from 'preact/hooks';
import { Board, Button, defineView, Lately, Part, useKit, usePick, type Piece, type PlayProps } from '../../kit/web/index.ts';
import { middle, nameOf, turnsAt, type Cell } from './lines.ts';
import type { Move, State } from './rules.ts';

type Props = PlayProps<State, Move>;

/** The first four discs are still being placed. */
const filling = ({ cells, o }: State): boolean => middle(o.size).some((at) => !cells[at]);

/** How wide the frame of a board picture is, in cells. */
const FRAME = 0.4;
const SIDES = ['dark', 'light'] as const;
const sideOf = (cell: Cell) => SIDES[cell - 1]!;

// ---------- discs that turn over ----------

interface Spin {
  /** Another number for each time it turns. */
  n: number;
  /** How far it is from the disc that turned it, in cells. */
  far: number;
  /** The line it turns about, square to the way from there. */
  x: number;
  y: number;
}
/** How each square's disc last turned over, found by what lay there a moment ago: so taking back turns them too. */
function useSpins({ cells, last, o }: State): (Spin | undefined)[] {
  const kept = useRef<{ cells: Cell[]; spins: (Spin | undefined)[] }>({ cells, spins: [] });
  const before = kept.current;
  if (before.cells !== cells) {
    const spins = cells.map((cell, at) => {
      const was = before.spins[at];
      if (!cell || cell === 3 || !before.cells[at]) return undefined;
      if (before.cells[at] === cell) return was;
      const x = last < 0 ? 0 : (at % o.size) - (last % o.size), y = last < 0 ? 0 : Math.floor(at / o.size) - Math.floor(last / o.size);
      // In a line from the last disc; anything else is a move taken back.
      const inLine = (x || y) && (!x || !y || Math.abs(x) === Math.abs(y));
      return { n: (was?.n ?? 0) + 1, far: inLine ? Math.max(Math.abs(x), Math.abs(y)) : 1, x: inLine ? -Math.sign(y) : 0, y: inLine ? Math.sign(x) : 1 };
    });
    kept.current = { cells, spins };
  }
  return kept.current.spins;
}
/** A disc; while it turns over, with the face that was above, and its edge for the moment it stands upright. */
function Disc({ cell, spin, last }: { cell: 1 | 2; spin: Spin | undefined; last: boolean }) {
  const [turned, setTurned] = useState(0);
  const turns = spin && spin.n !== turned;
  return (
    <span
      class={`disc ${turns ? 'spin' : ''}`} key={spin?.n} data-last={last || undefined} style={turns ? { '--far': spin.far, '--ax': spin.x, '--ay': spin.y, '--along': `${Math.atan2(spin.y, spin.x)}rad` } : undefined}
      onAnimationEnd={() => spin && setTurned(spin.n)}
    >
      <Part name={sideOf(cell)} />
      {turns && <Part name={sideOf((3 - cell) as Cell)} class="below" />}
      {turns && <i class="edge" />}
    </span>
  );
}

// ---------- the board ----------

function View(props: Props) {
  const { game, moves, play, hint } = props;
  const { size, counts } = game.o;
  const kit = useKit();
  const spins = useSpins(game);
  const [over, setOver] = useState<number | null>(null);
  const places = moves?.flatMap((move) => ('at' in move ? [move] : [])) ?? null;
  const pass = moves?.find((move) => 'pass' in move);
  const pick = usePick<{ at: number }>({ moves: places, play, hint: hint && 'at' in hint ? hint : null, to: (move) => move.at });
  const gain = new Map(counts && places ? places.map(({ at }) => [at, turnsAt(game.cells, size, game.turn, at)] as const) : []);
  /** The square under a mouse or a finger, to show what it would turn. */
  const point = (event: PointerEvent) => {
    const at = (event.target as HTMLElement).closest<HTMLElement>('[data-at]')?.dataset.at;
    setOver(at === undefined ? null : Number(at));
  };
  /** Why a square that was tapped cannot be used. */
  const refused = (at: number): string => {
    if (game.cells[at] === 3) return 'This square is blocked.';
    if (game.cells[at]) return 'There is a disc here already.';
    return filling(game) ? 'The first four discs go in the middle.' : 'A disc here would turn nothing over.';
  };
  const label = (n: number, text: string, x: number, y: number) => <text key={`${n}${text}`} x={x} y={y}>{text}</text>;
  return (
    <>
      <div class="hover" onPointerOver={point} onPointerLeave={() => setOver(null)}>
        <Board
          label="Reversi board" cols={size} rows={size} frame={FRAME} art={`board-${size}`} pick={pick}
          onTap={(at) => {
            if (!places?.length) return;
            kit.sound('refuse');
            kit.say(refused(at as number));
          }}
          pieces={game.cells.flatMap((cell, at): Piece[] => {
            if (!cell) return [];
            if (cell === 3) return [{ at, id: at, part: 'block', label: 'blocked' }];
            return [{ at, id: at, label: `${sideOf(cell)} disc`, text: <Disc cell={cell} spin={spins[at]} last={at === game.last} />, class: `on-${sideOf(cell)}` }];
          })}
          marks={[...(game.last >= 0 ? [{ at: game.last, kind: 'last' }] : []), ...game.turned.map((at) => ({ at, kind: 'turned' }))]}
          under={
            <g class="names">
              {Array.from({ length: size }, (_, n) => [label(n, 'abcdefghij'[n]!, n + 0.5, -FRAME / 2), label(n, String(n + 1), -FRAME / 2, n + 0.5)])}
            </g>
          }
          over={
            over !== null && gain.get(over)?.map((at) => <circle key={at} class="would" cx={(at % size) + 0.5} cy={Math.floor(at / size) + 0.5} r="0.43" />)
          }
          spot={(cell) => {
            const at = cell as number;
            const many = gain.get(at)?.length;
            return { label: nameOf(size, at) + (many ? `, turns ${many}` : ''), class: many ? 'counted' : '', content: many ? <b>{many}</b> : undefined };
          }}
        />
      </div>
      <Lately />
      {pass && (
        <div class="pass">
          <Button kind="main" data-can onClick={() => play(pass)}>Pass</Button>
        </div>
      )}
    </>
  );
}

function Extra({ game, of }: Props & { of: number }) {
  const many = game.cells.filter((cell) => cell === of + 1).length;
  return (
    <span class="score" role="img" aria-label={`${SIDES[of]}, ${many} ${many === 1 ? 'disc' : 'discs'}`}>
      <Part name={SIDES[of]!} />
      <b>{many}</b>
    </span>
  );
}

function status({ game, moves, yourTurn, seats, turn, last }: Props): string | null {
  if (!yourTurn || !moves) return null;
  const alone = seats.filter((seat) => seat.you).length === 1;
  const name = seats[turn[0]!]?.name;
  const goes = alone ? 'Your turn' : `${name} to play`;
  if (moves.some((move) => 'pass' in move)) return `${alone ? 'You have' : `${name} has`} nowhere to play`;
  if (filling(game)) return `${goes}: fill the middle`;
  if (game.passed && last) return `${seats[1 - turn[0]!]!.name} had to pass. ${goes}`;
  return game.o.goal === 'least' ? `${goes}. Fewest discs win` : null;
}

export default defineView<State, Move>({ View, Extra, status, ends: 1900, hint: true, sides: ['Dark', 'Light'] });
