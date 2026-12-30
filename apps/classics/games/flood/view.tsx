import { useEffect, useRef } from 'preact/hooks';
import { Board, defineView, Part, useKit, type PlayProps } from '../../kit/web/index.ts';
import type { Board as Tiles, FloodView, Move } from './rules.ts';

type Props = PlayProps<FloodView, Move>;

/** The rim of the board picture round the tiles, as a part of its width. */
const RIM = 0.03;
/** The longest a wave takes to reach the last tile, in ms. */
const WAVE = 560;
const NAMES = ['circle', 'triangle', 'square', 'diamond', 'cross', 'star', 'moon'];
const count = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;

const beside = (at: number, size: number): number[] => [at % size ? at - 1 : -1, at % size < size - 1 ? at + 1 : -1, at >= size ? at - size : -1, at < size * (size - 1) ? at + size : -1];

/** Steps from where an area began to each of its tiles, through the area; -1 outside it. */
function stepsOf({ owner, homes }: Tiles, size: number): number[] {
  const steps: number[] = owner.map(() => -1);
  let ring = [...homes];
  for (const home of homes) steps[home] = 0;
  for (let far = 1; ring.length; far++) {
    ring = ring.flatMap((at) => beside(at, size).filter((next) => {
      if (next < 0 || steps[next] >= 0 || owner[next] !== owner[at]) return false;
      steps[next] = far;
      return true;
    }));
  }
  return steps;
}
/** The free tiles that an area wins with a colour, for the hint. */
function catchOf({ owner, cells }: Tiles, size: number, area: number, colour: number): Set<number> {
  const caught = new Set<number>();
  const ring = owner.flatMap((one, at) => (one === area ? [at] : []));
  while (ring.length) {
    for (const next of beside(ring.pop()!, size)) {
      if (next < 0 || owner[next] || cells[next] !== colour || caught.has(next)) continue;
      caught.add(next);
      ring.push(next);
    }
  }
  return caught;
}
/** The line round an area, a side of a tile at a time. */
const edgeOf = ({ owner }: Tiles, size: number, area: number): string =>
  owner.flatMap((one, at) => {
    if (one !== area) return [];
    const [x, y] = [at % size, Math.floor(at / size)];
    const sides = [`M${x} ${y}v1`, `M${x + 1} ${y}v1`, `M${x} ${y}h1`, `M${x} ${y + 1}h1`];
    return beside(at, size).flatMap((next, side) => (next < 0 || owner[next] !== area ? [sides[side]] : []));
  }).join('');

/** Several players at one device: they are called by name, and `seat` is whoever plays now. */
const shared = ({ seats }: Pick<Props, 'seats'>): boolean => seats.filter((one) => one.you).length > 1;

/** The hint a player still has before them, and the board it was asked for. */
let asked: { board: string; hint: Move } | null = null;
/**
 * The page forgets a hint at every move at the table. In a race most of those are
 * the rivals', so it stands here until the player's own board changes. The
 * status and the board both ask; the first of them may be either.
 */
function hintOf({ game: { o, board, all }, hint, yourTurn }: Props): Move | null {
  if (o.goal === 'duel' || all.length === 1) return hint;
  const now = `${board.homes}/${board.cells}`;
  if (hint) asked = { board: now, hint };
  else if (asked?.board !== now) asked = null;
  return yourTurn && asked ? asked.hint : null;
}

function View(props: Props) {
  const { game, moves, play, yourTurn, side, seat, seats, over, table } = props;
  const hint = hintOf(props);
  const { o, board, gains, limit, all } = game;
  const { size } = o;
  const duel = o.goal === 'duel';
  const kit = useKit();
  const mine = duel ? side + 1 : 1;
  // Whose colours are called yours: at one device, those of the player whose turn it is.
  const me = shared({ seats }) ? (seat ?? side) : side;
  const legal = new Set((moves ?? []).flatMap((move) => ('colour' in move ? [move.colour] : [])));
  const picking = !board.homes.length;
  const tried = hint && 'colour' in hint ? hint.colour : 0;

  const marked = !hint ? new Set<number>() : 'start' in hint ? new Set([hint.start]) : catchOf(board, size, duel ? seat! + 1 : 1, hint.colour);

  // The board as it was one move ago lies under the new one while the wave runs over it.
  const kept = useRef<{ key: string; board: Tiles; was: Tiles | null } | null>(null);
  const key = `${table.round}/${duel ? '' : seat}`;
  const before = kept.current;
  if (before?.key !== key || before.board.moves !== board.moves || before.board.homes.length !== board.homes.length) {
    const on = before?.key === key && (board.moves === before.board.moves + 1 || board.homes.length > before.board.homes.length);
    kept.current = { key, board, was: on ? before.board : null };
  }
  const was = kept.current!.was;
  const steps = stepsOf(board, size);
  const changed = (at: number) => was !== null && (was.cells[at] !== board.cells[at] || was.owner[at] !== board.owner[at]);
  const furthest = Math.max(1, ...steps.filter((_, at) => changed(at)));
  const late = (at: number) => Math.round(steps[at] * Math.min(38, WAVE / furthest));
  const stamp = `${key}/${board.homes.length}/${board.moves}`;

  const chosen = useRef({ colour: 0, at: 0 });
  const choose = (colour: number) => {
    if (legal.has(colour)) {
      chosen.current = { colour, at: Date.now() };
      void play({ colour });
      // The second tap of a quick double tap is no mistake to speak of.
    } else if (yourTurn && !(chosen.current.colour === colour && Date.now() - chosen.current.at < 700)) refuse(whyNot(colour));
  };
  const refuse = (why: string) => {
    kit.sound('refuse');
    kit.say(why);
  };
  const whyNot = (colour: number): string => {
    if (picking) return 'First tap the tile to start from';
    if (duel && all[1 - me].colour === colour) return 'The other side has that colour now';
    if (all[me].colour === colour) return 'Your area has that colour already';
    const name = NAMES[colour - 1];
    return gone(colour) ? `No ${name} is left on the board` : `No ${name} touches your area yet`;
  };
  const gone = (colour: number) => !board.cells.some((one, at) => one === colour && !board.owner[at]);
  const tap = (at: number) => {
    if (picking) void play({ start: at });
    else if (!board.owner[at]) choose(board.cells[at]);
    else if (yourTurn) refuse(duel && board.owner[at] !== me + 1 ? 'That tile is theirs to keep' : 'That tile is yours already. Tap a colour to add');
  };
  // At one device a race is played one after the other, and the board looks new again: say who it is for.
  const turnOf = useRef(seat);
  useEffect(() => {
    if (!duel && shared({ seats }) && seat !== null && seat !== turnOf.current && !over) kit.say(`${seats[seat].name}, it is your go`);
    turnOf.current = seat;
  }, [seat]);
  const press = useRef<(event: KeyboardEvent) => void>(() => {});
  press.current = (event) => {
    const colour = Number(/^(?:Digit|Numpad)([1-7])$/.exec(event.code)?.[1] ?? 0);
    if (!colour || colour > o.colours || event.altKey || event.ctrlKey || event.metaKey || document.querySelector('.sheet')) return;
    choose(colour);
  };
  useEffect(() => {
    const on = (event: KeyboardEvent) => press.current(event);
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, []);

  const picture = (from: Tiles, at: number) => `${from.owner[at] ? 'pool' : 'tile'}-${from.cells[at]}`;
  const areas = duel ? [3 - mine, mine] : [1];
  return (
    <div class="flood">
      <Board
        label="Flood board" cols={size} rows={size} art="board" frame={(size * RIM) / (1 - 2 * RIM)} flip={duel && side === 0}
        onTap={(at) => tap(at as number)} can={(at) => (picking ? yourTurn : !board.owner[at as number] && legal.has(board.cells[at as number]))}
        spot={(place) => {
          const at = place as number;
          const area = board.owner[at];
          const sign = NAMES[board.cells[at] - 1];
          return {
            label: `row ${Math.floor(at / size) + 1}, column ${(at % size) + 1}, ${sign}${area ? (area === (duel ? me + 1 : 1) ? ', yours' : ', theirs') : ''}`,
            class: marked.has(at) ? 'tried' : '',
            content: (
              <>
                {changed(at) && <Part name={picture(was!, at)} class="bit" />}
                {changed(at)
                  ? <Part key={stamp} name={picture(board, at)} class={`bit wet${was!.owner[at] ? '' : ' caught'}`} style={{ animationDelay: `${late(at)}ms` }} />
                  : <Part name={picture(board, at)} class={`bit${area ? ' wet' : ''}`} />}
              </>
            ),
          };
        }}
        over={
          <>
            <g key={stamp} class={was ? 'edges moving' : 'edges'}>
              {areas.map((area) => {
                const line = edgeOf(board, size, area);
                const old = was?.homes.length ? edgeOf(was, size, area) : line;
                const home = board.homes[area - 1];
                const [x, y] = [(home % size) + 0.5, Math.floor(home / size) + 0.5];
                return board.homes.length > 0 && (
                  <g key={area} class={area === mine ? 'edge' : 'edge theirs'}>
                    {old !== line && <g class="gone"><path class="under-edge" d={old} /><path d={old} /></g>}
                    <g class={old !== line || !was?.homes.length ? 'new' : ''}><path class="under-edge" d={line} /><path d={line} /></g>
                    <circle cx={x} cy={y} r="0.3" />
                    <circle class="eye" cx={x} cy={y} r="0.13" />
                  </g>
                );
              })}
            </g>
            {!duel && over && over.winners.length > 0 && (
              <svg width={size} height={size}>
                <linearGradient id="shine" y2="0.35">
                  <stop offset="0.25" stop-color="#fff" stop-opacity="0" />
                  <stop offset="0.5" stop-color="#fff" stop-opacity="0.5" />
                  <stop offset="0.75" stop-color="#fff" stop-opacity="0" />
                </linearGradient>
                <rect class="shine" x={-size} width={size} height={size} fill="url(#shine)" style={{ '--far': `${size * 2}px` }} />
              </svg>
            )}
          </>
        }
      />
      <div class="under-board">
        {duel ? <Balance game={game} side={side} /> : limit > 0 && (
          <div class="pips" aria-hidden="true" data-few={(!over && limit - board.moves <= 3) || undefined}>
            {Array.from({ length: limit }, (_, n) => <i key={n} class={n < board.moves ? 'spent' : ''} />)}
          </div>
        )}
        <div class="palette" role="group" aria-label="Colours" style={{ '--n': o.colours }}>
          {Array.from({ length: o.colours }, (_, n) => n + 1).map((colour) => {
            const holder = picking ? -1 : all.findIndex((one, n) => one.colour === colour && (duel || n === (seat ?? 0)));
            const can = legal.has(colour);
            const text = holder >= 0 ? (duel && holder !== me ? 'Theirs' : 'Yours') : gone(colour) ? 'Done' : can && gains[colour - 1] ? `+${gains[colour - 1]}` : picking || !yourTurn ? '' : '0';
            return (
              <button
                key={colour} type="button" class="colour" data-can={can || undefined} aria-disabled={!can} data-hint={colour === tried || undefined} data-taken={holder >= 0 || undefined}
                aria-label={`${NAMES[colour - 1]}${can ? `, wins ${count(gains[colour - 1], 'tile')}` : text && `, ${text.toLowerCase()}`}`} onClick={() => choose(colour)}
              >
                <Part name={`tile-${colour}`} />
                <small>{text}</small>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** A duel at a glance: your tiles from the left, theirs from the right, and the half to get past. */
function Balance({ game: { all, board }, side }: { game: FloodView; side: number }) {
  const part = ({ tiles, colour }: FloodView['all'][number]) => ({ width: `${(100 * tiles) / board.cells.length}%`, background: `var(--c-paint${colour})` });
  return (
    <div class="balance" aria-hidden="true">
      <i style={part(all[side])} />
      <i class="theirs" style={part(all[1 - side])} />
    </div>
  );
}

function status(props: Props): string | undefined {
  const { game: { o, board, all, limit, dullLeft }, seat, seats, over, yourTurn } = props;
  const hint = hintOf(props);
  if (over) return undefined;
  if (hint) return 'start' in hint ? 'Start from the marked tile' : `Try the ${NAMES[hint.colour - 1]}`;
  if (o.goal === 'duel') return dullLeft <= o.colours ? `It ends in ${count(dullLeft, 'turn')} unless someone wins a tile` : undefined;
  if (seat === null) return undefined;
  const best = Math.min(...all.filter((one) => one.state === 'done').map((one) => one.moves));
  if (all[seat].state === 'done') return `Filled in ${count(all[seat].moves, 'move')}. The others play on`;
  if (all[seat].state === 'out') return limit && all[seat].moves >= limit ? 'Out of moves. The others play on' : `Someone needed only ${best} moves`;
  const what = yourTurn && !board.homes.length ? 'Tap the tile to start from' : best < Infinity ? `${count(best, 'move')} to beat` : board.moves ? (all.length > 1 ? 'Fewest moves win' : '') : 'Tap a colour that touches your area';
  return shared(props) ? `${seats[seat].name}: ${what[0].toLowerCase()}${what.slice(1)}` : what;
}

function Extra({ game: { all, board, limit, o }, of }: Props & { of: number }) {
  const { tiles, moves, colour, state } = all[of];
  if (o.goal === 'duel') return <><Part name={`tile-${colour}`} /><b>{count(tiles, 'tile')}</b></>;
  if (all.length === 1) return <span class="tally"><span><b>{limit ? limit - moves : moves}</b> {(limit ? limit - moves : moves) === 1 ? 'move' : 'moves'}{limit > 0 && ' left'}</span><i>{tiles} of {board.cells.length} tiles</i></span>;
  return (
    <>
      <span class="along" aria-hidden="true"><i style={{ width: `${(100 * tiles) / board.cells.length}%` }} /></span>
      <span>{count(moves, 'move')}{state === 'done' ? ', filled' : state === 'out' ? ', out' : ''}</span>
    </>
  );
}

export default defineView<FloodView, Move>({ View, Extra, status, ends: 1500, hint: true, sides: ['First', 'Second'] });
