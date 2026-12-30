import { useEffect, useRef, useState } from 'preact/hooks';
import { Board, Button, defineView, Lately, Part, useKit, useStatus, type PlayProps } from '../../kit/web/index.ts';
import type { Move, State } from './rules.ts';

type Props = PlayProps<State, Move>;

const FRAME = 0.4;
/** Below this many pixels to a point, a finger aims before it plays. */
const TINY = 30;
/** Rows and columns with a dot where they cross. */
const DOTS: Record<number, number[]> = { 13: [3, 6, 9], 15: [3, 7, 11], 19: [3, 9, 15] };
const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
/** Nobody sews two buttons on quite alike. */
const askew = (at: number) => ((at * 37) % 25) - 12;
const stoneName = (stone: number) => (stone === 1 ? 'dark' : 'light');

function View({ game, moves, play, hint, table, yourTurn }: Props) {
  const { size } = game.o;
  const kit = useKit();
  const box = useRef<HTMLDivElement>(null);
  /** Where a finger aims, on a board too fine to tap at once. */
  const [aim, setAim] = useState<number | null>(null);
  const sliding = useRef(false);
  const lifted = useRef(0);
  useEffect(() => setAim(null), [table.n]);
  useStatus(aim === null ? null : 'Tap again to put it down');

  const points = new Set((moves ?? []).flatMap((move) => ('at' in move ? [move.at] : [])));
  const open = (at: number) => points.has(at);
  const xy = (at: number) => [(at % size) + 0.5, Math.floor(at / size) + 0.5] as const;
  const name = (at: number) => `${LETTERS[at % size]}${size - Math.floor(at / size)}`;
  const touch = matchMedia('(pointer: coarse)').matches;
  const tiny = () => touch && box.current!.querySelector('.board')!.clientWidth / (size + 2 * FRAME) < TINY;
  const put = (at: number) => {
    setAim(null);
    void play({ at });
  };
  const tap = (at: number) => {
    if (!yourTurn || game.phase === 'choose') return;
    // What cannot be played is sent at once too: the rules then say why.
    if (!open(at) || !tiny() || aim === at) return put(at);
    kit.sound('tap');
    setAim(at);
  };
  const slide = (path: number[], done: boolean) => {
    if (path.length > 1) sliding.current = true;
    const at = path.at(-1)!;
    if (sliding.current && open(at) && tiny()) setAim(at);
    if (!done) return;
    // A board that follows a finger gets no click from it in some browsers, and one in others.
    lifted.current = performance.now();
    if (!sliding.current) tap(at);
    sliding.current = false;
  };

  const { won, last } = game;
  const line = won?.line.length ? won.line : null;
  const mine = game.stone === 1 ? 'dark' : 'light';
  const dots = DOTS[size]!.flatMap((row) => DOTS[size]!.map((col) => ({ row, col }))).filter(({ row, col }) => size === 19 || (row === size >> 1) === (col === size >> 1));
  const middle = size >> 1;
  const hinted = hint && 'at' in hint ? hint.at : null;
  const far = game.o.opening === 'far' && game.count === 2;
  // The preview under a mouse is the skin's own stone.
  const stone = kit.skin.parts[mine];
  const look = stone && yourTurn && !touch ? { '--stone': `url("${new URL(stone.url, document.baseURI).href}")` } : {};
  const choices = game.phase === 'choose' && yourTurn ? (moves ?? []).flatMap((move) => ('take' in move ? [move.take] : [])) : [];

  return (
    <div class="set" ref={box} style={look}>
      <Board
        label={`Board of ${size} × ${size} points`} cols={size} rows={size} frame={FRAME} art="board"
        can={(at) => open(at as number)} onTap={(at) => performance.now() - lifted.current > 500 && tap(at as number)} onSweep={touch ? (path, done) => slide(path as number[], done) : undefined}
        pieces={[
          ...game.cells.flatMap((stone, at) => (stone ? [{ at, part: stoneName(stone), turn: askew(at), label: `${stoneName(stone)} stone` }] : [])),
          ...(aim !== null && open(aim) ? [{ at: aim, id: 'aim', part: mine, turn: askew(aim), class: 'aim' }] : []),
          ...(hinted !== null && hinted !== aim ? [{ at: hinted, id: 'hint', part: mine, turn: askew(hinted), class: 'aim' }] : []),
        ]}
        marks={[
          ...(hinted !== null ? [{ at: hinted, kind: 'hint' }] : []),
          // Not to be seen: the keyboard begins at the last one.
          ...(last.length ? last : [middle * size + middle]).map((at) => ({ at, kind: 'last' })),
        ]}
        under={
          <>
            <g class="threads">
              {Array.from({ length: size }, (_, n) => (
                <g key={n}>
                  <line x1={0.5} y1={n + 0.5} x2={size - 0.5} y2={n + 0.5} />
                  <line x1={n + 0.5} y1={0.5} x2={n + 0.5} y2={size - 0.5} />
                </g>
              ))}
            </g>
            <g class="knots">{dots.map(({ row, col }) => <circle key={`${row}-${col}`} cx={col + 0.5} cy={row + 0.5} r="0.11" />)}</g>
            <g class="names">
              {Array.from({ length: size }, (_, n) => [
                <text key={`c${n}`} x={n + 0.5} y={size + 0.16}>{LETTERS[n]}</text>,
                <text key={`r${n}`} x={-0.13} y={n + 0.5}>{size - n}</text>,
              ])}
            </g>
            {far && <rect class="near" x={middle - 2} y={middle - 2} width="5" height="5" rx="0.3" />}
            {game.barred.map((at) => {
              const [x, y] = xy(at);
              return <path key={at} class={`barred${game.stone === 1 ? '' : ' later'}`} d={`M${x - 0.2} ${y - 0.2}l.4 .4M${x + 0.2} ${y - 0.2}l-.4 .4`} />;
            })}
            {game.gone.map((at) => !game.cells[at] && <circle key={`gone${at}`} class="gone" cx={xy(at)[0]} cy={xy(at)[1]} r="0.34" />)}
            {aim !== null && <path class="aim" d={`M0 ${xy(aim)[1]}H${size}M${xy(aim)[0]} 0V${size}`} />}
          </>
        }
        over={
          <>
            {!line && last.map((at) => <circle key={at} class="last" cx={xy(at)[0]} cy={xy(at)[1]} r="0.455" />)}
            {line && <line key={line.join()} class="strike" pathLength="1" x1={xy(line[0]!)[0]} y1={xy(line[0]!)[1]} x2={xy(line.at(-1)!)[0]} y2={xy(line.at(-1)!)[1]} />}
          </>
        }
        spot={(at) => ({ label: `${name(at as number)}${game.barred.includes(at as number) ? ', barred to dark' : ''}` })}
      />
      {choices.length > 0 ? (
        <div class="choices" role="group" aria-label="Choose your colour">
          {choices.map((take) => (
            <Button key={take} data-can data-hint={(hint && 'take' in hint && hint.take === take) || undefined} onClick={() => play({ take })}>
              {take === 'more' ? <><Part name="light" /><Part name="dark" />Add two</> : <><Part name={take} />{take === 'dark' ? 'Dark' : 'Light'}</>}
            </Button>
          ))}
        </div>
      ) : moves?.some((move) => 'pass' in move) ? (
        <div class="choices"><Button data-can onClick={() => play({ pass: true })}>Pass</Button></div>
      ) : (
        <div class="below">
          {aim === null ? <Lately /> : <Button kind="main" class="put" data-can={open(aim) || undefined} onClick={() => put(aim)}>Put it here<span class="heard">, {name(aim)}</span></Button>}
        </div>
      )}
    </div>
  );
}

/** A player's colour, and the pairs they have taken. */
function Extra({ game, of }: Props & { of: number }) {
  if (game.phase !== 'play') return game.turn === of ? <span class="colour">{game.phase === 'lay' ? 'laying the opening' : 'choosing a colour'}</span> : null;
  const stone = game.dark === of ? 1 : 2;
  const pairs = game.pairs[stone - 1]!;
  return (
    <>
      <Part name={stoneName(stone)} />
      <span class="colour">{stone === 1 ? 'Dark' : 'Light'}</span>
      {game.o.captures && (
        <span class="pairs" role="img" aria-label={`${pairs} of 5 pairs taken`}>
          {[0, 1, 2, 3, 4].map((n) => (n < pairs ? <Part key={n} name={stoneName(3 - stone)} /> : <i key={n} />))}
        </span>
      )}
    </>
  );
}

function status({ game, moves, yourTurn, seats, turn, last }: Props): string | null {
  if (!yourTurn || !moves) return null;
  const who = seats.filter((seat) => seat.you).length > 1 ? `${seats[turn[0]!]?.name}: ` : '';
  const say = (text: string) => (who ? who + text[0]!.toLowerCase() + text.slice(1) : text);
  const { o, phase, count, left } = game;
  if (phase === 'choose') return say(o.opening === 'swap2' && count === 3 ? 'Take a colour, or add two stones' : 'Take a colour. Light plays next');
  if (phase === 'lay') return say(`Lay a ${game.stone === 1 ? 'dark' : 'light'} stone, ${left} to go`);
  if ('pass' in moves[0]!) return say('Every free point is barred to you');
  if (moves.length === 1 && count === 0) return say('Start in the middle');
  if (o.opening === 'far' && count === 2) return say('Play outside the small square');
  // After a swap the colours may have changed hands.
  if (last?.notes.some(({ kind }) => kind === 'bid')) return say('You are light, and play next');
  if (o.six && count > 0) return say(left === 2 ? 'Put down two stones' : 'One more stone');
  return null;
}

export default defineView<State, Move>({ View, Extra, status, ends: 1600, hint: true });
