import { useEffect, useState } from 'preact/hooks';
import { type At, Board, defineView, Lately, Part, usePick, useStatus, type PlayProps } from '../../kit/web/index.ts';
import type { Move, State } from './rules.ts';

type Props = PlayProps<State, Move>;

const PARTS = ['', 'attacker', 'defender', 'king'] as const;
/** Half of these attackers makes the defenders. */
const ATTACKERS: Record<number, number> = { 7: 8, 9: 16, 11: 24 };
/** Pieces stand taller than their square, by this many cells. */
const TALL = 0.3;
/** The frame in the picture of each board: as in art.py. */
const FRAMES: Record<number, number> = { 7: 0.34, 9: 0.36, 11: 0.36 };

// The board is not turned for the defenders: both sides stand on all four sides
// of it, so nobody has a near one, and the names of the squares stay where they are.
function View({ game, moves, play, hint }: Props) {
  const { board: size, escape } = game.o;
  const frame = FRAMES[size]!;
  const last = size - 1;
  const throne = (game.cells.length - 1) / 2;
  const pick = usePick<Move>({ moves, play, hint, from: (move) => move.from, to: (move) => move.to });
  const name = (cell: number) => `${'abcdefghijk'[cell % size]}${size - Math.floor(cell / size)}`;
  const exit = (cell: number) => {
    const x = cell % size, y = Math.floor(cell / size);
    const sides = [y === 0, x === last, y === last, x === 0];
    if (escape === 'corner') return sides.filter(Boolean).length === 2 ? <Part name="corner" /> : null;
    const way = sides.indexOf(true);
    if (way < 0) return null;
    const slant = sides.filter(Boolean).length === 2 ? (x === 0 ? (y === 0 ? -45 : -135) : y === 0 ? 45 : 135) : way * 90;
    return <span class="gate" style={{ rotate: `${slant}deg` }}><Part name="gate" /></span>;
  };
  /** Said in place of whose turn it is, until the next piece is picked up or a moment has gone by. */
  const [said, say] = useState('');
  useStatus(said || null);
  useEffect(() => say(''), [moves]);
  useEffect(() => void (pick.picked !== null && say('')), [pick.picked]);
  useEffect(() => {
    const timer = setTimeout(() => say(''), 3500);
    return () => clearTimeout(timer);
  }, [said]);
  /** Why nothing came of a tap, for whoever is still learning. */
  const why = (at: At): string => {
    const cell = at as number;
    const man = game.cells[cell]!;
    if (pick.picked === at) return '';
    if (man) {
      if ((man === 1) !== (game.turn === 0)) return pick.picked !== null ? 'To take a piece, close it in from two sides' : game.turn ? 'The king’s side moves now' : 'The attackers move now';
      return man === 3 ? 'The king has no room to move' : 'That piece has no room to move';
    }
    if (pick.picked === null) return `Tap ${game.turn ? 'the king or a defender' : 'an attacker'} first`;
    if (game.cells[pick.picked as number] !== 3) {
      if (cell === throne) return 'Only the king may stop on the throne';
      if (escape === 'corner' && exit(cell)) return 'Only the king may stop on a corner';
    }
    return 'Pieces go straight, and not past another';
  };
  const king = game.cells.indexOf(3);
  const caught = game.end?.winners[0] === 0 && game.last !== null;
  const out = game.end?.winners[0] === 1;
  return (
    <>
      <Board
        label="Tafl board" cols={size} rows={size} frame={frame} art={`board-${size}`} pick={pick} arrow
        onTap={(at) => moves && say(why(at))}
        pieces={game.cells.flatMap((man, at) => (man ? [{ at, part: PARTS[man], label: PARTS[man], size: [1, 1 + TALL] as const, dy: -TALL, class: `${PARTS[man]} ${man === 3 && caught ? 'fallen' : ''}` }] : []))}
        marks={[
          ...(game.last ? [{ at: game.last.from, kind: 'last' }, { at: game.last.to, kind: 'last' }] : []),
          ...game.taken.map((at) => ({ at, kind: 'struck' })),
          ...(game.danger || caught ? [{ at: king, kind: 'check' }] : []),
          ...(out ? [{ at: king, kind: 'win' }] : []),
          ...(game.end ? [] : game.ways.map((at) => ({ at, kind: 'way' }))),
        ]}
        under={
          <g class="names">
            {Array.from({ length: size }, (_, n) => [
              <text key={`x${n}`} x={n + 0.5} y={size + frame * 0.56}>{'abcdefghijk'[n]}</text>,
              <text key={`y${n}`} x={-frame * 0.52} y={n + 0.5}>{size - n}</text>,
            ])}
          </g>
        }
        spot={(cell) => {
          const at = cell as number;
          const way = exit(at);
          return { label: `${name(at)}${at === throne ? ', throne' : way ? ', way out' : ''}`, content: at === throne ? <Part name="throne" /> : way, class: at === throne || (way && escape === 'corner') ? 'royal' : '' };
        }}
      />
      <Lately />
    </>
  );
}

/** Which side a player has, and how many men it has left. */
function Extra({ game, of }: Props & { of: number }) {
  const left = game.cells.filter((man) => man === of + 1).length;
  const all = ATTACKERS[game.o.board]! / (of + 1);
  return (
    <span class="men" role="img" aria-label={`${of ? 'Defenders: the king and' : 'Attackers:'} ${left} of ${all} men left`}>
      <Part name={of ? 'king' : 'attacker'} />
      {of ? 'Defenders' : 'Attackers'}
      <b>{left}<small>/{all}</small></b>
    </span>
  );
}

function status({ game, moves, yourTurn, seats, turn, table }: Props): string | null {
  if (!yourTurn || !moves) return null;
  const seat = turn[0]!;
  const alone = seats.filter((one) => one.you).length === 1;
  const whose = alone ? 'Your king' : 'The king';
  if (seat === 1 && game.ways.length) return `${whose} can get out now`;
  if (seat === 1 && game.danger) return `${whose} is in danger`;
  if (seat === 0 && game.danger) return 'You can take the king now';
  if (seat === 0 && game.ways.length) return game.ways.length > 1 ? `The king has ${game.ways.length} ways out` : 'The king has a way out: shut it';
  // The first move of each side: what it is all about.
  if (alone && table.n < 2) {
    const edge = game.o.escape === 'edge';
    return seat ? `Bring the king to ${edge ? 'the edge' : 'a corner'}` : `Keep the king from the ${edge ? 'edge' : 'corners'}`;
  }
  const now = game.seen.at(-1);
  if (game.seen.filter((one) => one === now).length === 2) return 'The same position again: a third time ends the game';
  if (game.seen.length > 80) return `Nothing taken for long: a draw in ${101 - game.seen.length} moves`;
  return null;
}

export default defineView<State, Move>({ View, Extra, status, ends: 1500, hint: true, pairs: true, sides: ['Attackers', 'Defenders'] });
