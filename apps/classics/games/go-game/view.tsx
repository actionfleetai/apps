import { useEffect, useState } from 'preact/hooks';
import { Board, Button, defineView, Lately, Part, usePick, type PlayProps } from '../../kit/web/index.ts';
import type { Move, State, Tally } from './rules.ts';

type Props = PlayProps<State, Move>;

/** As points are written: half points come as whole numbers, and 15 is "7½". */
const points = (halves: number) => `${halves === 1 ? '' : halves >> 1}${halves & 1 ? '½' : ''}`;
const COLOURS = ['Black', 'White'] as const;
/** No two shells have the same lines, and a set of stones has all kinds. */
const partOf = (colour: number, cell: number) => (colour === 1 ? `black${['', '-2'][(cell * 7 + (cell >> 2)) % 2]}` : `white${['', '-2', '-3'][(cell * 5 + (cell >> 3)) % 3]}`);

/** Whether a rule of CSS holds, such as the width of the screen. */
function useMedia(rule: string): boolean {
  const [holds, setHolds] = useState(() => matchMedia(rule).matches);
  useEffect(() => {
    const list = matchMedia(rule);
    const look = () => setHolds(list.matches);
    list.addEventListener('change', look);
    return () => list.removeEventListener('change', look);
  }, [rule]);
  return holds;
}

function Lines({ size, names, frame }: { size: number; names: boolean; frame: number }) {
  const near = size > 9 ? 3.5 : 2.5;
  const at = size > 9 ? [near, size / 2, size - near] : [near, size - near];
  const stars = [...at.flatMap((x) => at.map((y) => [x, y])), ...(size === 9 ? [[4.5, 4.5]] : [])].filter(([x, y]) => size !== 13 || (x === 6.5) === (y === 6.5));
  return (
    <g class="grid">
      {Array.from({ length: size }, (_, n) => (
        <path key={n} class={n % (size - 1) ? '' : 'edge'} d={`M${n + 0.5} 0.5V${size - 0.5}M0.5 ${n + 0.5}H${size - 0.5}`} />
      ))}
      {stars.map(([x, y]) => <circle key={`${x},${y}`} cx={x} cy={y} r={size === 9 ? 0.09 : 0.12} />)}
      {names && Array.from({ length: size }, (_, n) => (
        <g key={n}>
          <text x={n + 0.5} y={size + frame / 2 - 0.06}>{'ABCDEFGHJKLMNOPQRST'[n]}</text>
          <text x={-frame / 2 + 0.06} y={n + 0.5}>{size - n}</text>
        </g>
      ))}
    </g>
  );
}

function View({ game, moves, play, hint, last, turn }: Props) {
  const { size } = game.o;
  const small = useMedia('(max-width: 899px)');
  const names = size < 19 || !small;
  const frame = names ? 0.5 : 0.14;
  const counting = game.phase === 'count';
  const over = game.phase === 'over';
  const pick = usePick<Move>({
    moves: moves && moves.filter((move) => 'at' in move || 'dead' in move), play,
    hint: hint && 'at' in hint ? hint : null, to: (move) => ('at' in move ? move.at : 'dead' in move ? move.dead : -1),
  });
  const may = (what: 'pass' | 'agree' | 'resume') => moves?.some((move) => what in move) ?? false;
  const mid = (cell: number) => [(cell % size) + 0.5, Math.floor(cell / size) + 0.5] as const;
  const dead = new Set(game.dead);
  const taken = game.phase === 'play' ? (last?.notes ?? []).flatMap(({ kind, data }) => (kind === 'capture' ? (data as { at: number[] }).at : [])) : [];
  const cross = (cell: number, r: number) => {
    const [x, y] = mid(cell);
    return `M${x - r} ${y - r}L${x + r} ${y + r}M${x + r} ${y - r}L${x - r} ${y + r}`;
  };
  return (
    <div class="go">
      <Board
        label={`Go board, ${size} by ${size}`} class={`${counting ? 'counting' : game.turn ? 'white-next' : 'black-next'} by${size}`} cols={size} rows={size} frame={frame} art="board" pick={pick}
        pieces={game.cells.flatMap((colour, at) => (colour ? [{ at, id: `${colour}-${at}`, part: partOf(colour, at), label: `${COLOURS[colour - 1]!.toLowerCase()}${dead.has(at) ? ', dead' : ''}`, class: dead.has(at) ? 'dead' : '' }] : []))}
        under={
          <>
            <Lines size={size} names={names} frame={frame} />
            {taken.map((cell) => <circle key={cell} class="taken-at" cx={mid(cell)[0]} cy={mid(cell)[1]} r="0.3" />)}
            {game.ko >= 0 && !over && <rect class="ko" x={mid(game.ko)[0] - 0.24} y={mid(game.ko)[1] - 0.24} width="0.48" height="0.48" />}
          </>
        }
        over={
          <>
            {game.danger.map((cell) => <circle key={`d${cell}`} class="danger" cx={mid(cell)[0]} cy={mid(cell)[1]} r="0.44" />)}
            {game.last >= 0 && <circle class={`newest on-${game.cells[game.last]}`} cx={mid(game.last)[0]} cy={mid(game.last)[1]} r="0.22" />}
            {game.owner.map((colour, cell) => colour > 0 && <rect key={`o${cell}`} class={`land of-${colour}`} x={mid(cell)[0] - 0.17} y={mid(cell)[1] - 0.17} width="0.34" height="0.34" rx="0.05" />)}
            {game.dead.map((cell) => !game.owner[cell] && <path key={`x${cell}`} class="gone" d={cross(cell, 0.2)} />)}
          </>
        }
        spot={(at) => ({ label: `${'ABCDEFGHJKLMNOPQRST'[(at as number) % size]}${size - Math.floor((at as number) / size)}`, class: game.danger.includes(at as number) ? 'in-danger' : '' })}
      />
      <div class="beside">
        {game.tally && <Count o={game.o} tally={game.tally} />}
        <div class="acts" data-count={counting || undefined}>
          {counting ? (
            <>
              <Button data-can={may('resume') || undefined} disabled={!may('resume')} onClick={() => play({ resume: true })}>Play on</Button>
              <Totals tally={game.tally!} />
              <Button kind="main" class={hint && 'agree' in hint ? 'hinted' : ''} data-can={may('agree') || undefined} disabled={!may('agree')} onClick={() => play({ agree: true })}>{moves || turn.length === 2 ? 'Agree' : 'Agreed'}</Button>
            </>
          ) : over ? game.tally && <Totals tally={game.tally} /> : (
            <Button class={`pass ${hint && 'pass' in hint ? 'hinted' : ''}`} data-can={may('pass') || undefined} disabled={!may('pass')} onClick={() => play({ pass: true })}>Pass</Button>
          )}
        </div>
        {!game.tally && <Lately />}
      </div>
    </div>
  );
}

/** Both sides' points, in a line. */
function Totals({ tally }: { tally: [Tally, Tally] }) {
  return (
    <p class="totals">
      {tally.map(({ total }, seat) => (
        <span key={seat}>
          <Part name={seat ? 'white' : 'black'} label={COLOURS[seat]} />
          <b>{points(total)}</b>
        </span>
      ))}
    </p>
  );
}

/** How the points add up, where there is room for it. */
function Count({ o, tally }: { o: State['o']; tally: [Tally, Tally] }) {
  const rows = [
    [o.scoring === 'area' ? 'Surrounded' : 'Territory', 'land'],
    [o.scoring === 'area' ? 'Stones' : 'Prisoners', 'stones'],
    [o.handicap && o.scoring === 'area' ? 'Komi and handicap' : 'Komi', 'extra'],
    ['Points', 'total'],
  ] as const;
  return (
    <table class="count-up">
      <thead><tr><td />{COLOURS.map((name, n) => <th key={name} scope="col"><Part name={n ? 'white' : 'black'} />{name}</th>)}</tr></thead>
      <tbody>
        {rows.map(([name, key]) => (key !== 'extra' || tally[1].extra > 0) && (
          <tr key={key} class={key === 'total' ? 'sum' : ''}><th scope="row">{name}</th>{tally.map((one, n) => <td key={n}>{points(one[key])}</td>)}</tr>
        ))}
      </tbody>
    </table>
  );
}

function Extra({ game, of }: Props & { of: number }) {
  const { goal, komi } = game.o;
  const took = game.taken[of]!;
  return (
    <>
      <span class="colour"><Part name={of ? 'white' : 'black'} />{COLOURS[of]}</span>
      {goal > 1 ? <b>{Math.min(took, goal)} of {goal}</b> : took > 0 && <span class="prisoners"><Part name={of ? 'black-2' : 'white-2'} /><b>{took}</b> taken</span>}
      {of === 1 && !goal && komi > 0 && <span class="komi">komi {points(komi)}</span>}
    </>
  );
}

function status({ game, yourTurn, moves, seats, seat }: Props): string | null {
  if (!moves || !yourTurn) return null;
  const alone = seats.filter((one) => one.you).length === 1;
  const who = alone ? 'You' : seats[seat!]!.name;
  if (game.phase === 'count') return alone ? 'Tap dead stones to mark them, then agree' : `${who}: mark dead stones, then agree`;
  const passed = game.passes === 1 ? `${COLOURS[1 - game.turn]} passed. ` : '';
  if (moves.length === 1) return `${who} can only pass`;
  if (passed) return alone ? `${passed}Play, or pass to count` : `${passed}${who} to play`;
  const [mine, theirs] = [game.turn + 1, 2 - game.turn].map((colour) => game.danger.filter((cell) => game.cells[cell] === colour).length);
  if (alone && theirs) return 'You can capture';
  if (alone && mine) return 'Your stones are in danger';
  if (game.played < 2 && game.o.size > 9 && matchMedia('(pointer: coarse)').matches) return alone ? 'Tap a point to aim, again to play' : null;
  return null;
}

export default defineView<State, Move>({ View, Extra, status, hint: true, sides: ['Black', 'White'], ends: 1800 });
