import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Board, defineView, Part, still, useKit, type Piece, type PlayProps } from '../../kit/web/index.ts';
import type { PuzzleView } from '../../kit/rules/index.ts';
import { BONUS, groupAt, sizeOf, worthOf } from './groups.ts';
import type { Move, Sheet } from './rules.ts';

type Props = PlayProps<PuzzleView<Sheet>, Move>;

/** The rim of the board pictures, in cells. */
const RIM = 0.3;

// ---------- one tap or two: a choice of whoever plays on this device ----------

const KEPT = 'same-game:one-tap';
function useOneTap(): [boolean, () => void] {
  const [one, setOne] = useState(() => {
    try {
      return localStorage.getItem(KEPT) === '1';
    } catch {
      return false;
    }
  });
  return [one, () => {
    setOne(!one);
    try {
      localStorage.setItem(KEPT, one ? '0' : '1');
    } catch {}
  }];
}

// ---------- how a move is seen ----------

const POP = 170;
/** As a stone falls: four times as far takes twice as long. */
const falling = (far: number) => 115 * Math.sqrt(far);

/** The way one piece goes, in cells from where it ends: [ms, x, y, how it gets to the next]. */
type Way = [number, number, number, string][];
function run(el: HTMLElement, way: Way): void {
  const all = way.at(-1)![0];
  const frames = way.map(([ms, x, y, easing]) => ({ offset: ms / all, translate: `${x * 100}% ${y * 100}%`, easing }));
  // The board has begun a straight slide, or a fade for a new piece: this takes its place.
  const begun = el.getAnimations().at(-1);
  if (begun?.effect instanceof KeyframeEffect) {
    begun.effect.setKeyframes(frames);
    begun.effect.updateTiming({ duration: all, delay: 0, easing: 'linear', fill: 'backwards' });
  } else el.animate(frames, { duration: all, fill: 'backwards' });
}

interface Was {
  round: number;
  seat: number | null;
  taken: number;
  ids: number[];
}
/** A group pops, what was above it falls and lands, and then the columns close. */
function useFall(root: { current: HTMLElement | null }, { size, falls, ids, taken, last }: Sheet, round: number, seat: number | null): void {
  const kit = useKit();
  const before = useRef<Was | null>(null);
  useLayoutEffect(() => {
    const was = before.current;
    before.current = { round, seat, taken, ids };
    if (still()) return;
    const { cols, rows } = sizeOf(size);
    const piece = (id: number) => root.current?.querySelector<HTMLElement>(`.n${id}`);
    const xy = (at: number) => [at % cols, Math.floor(at / cols)] as const;

    if (!was || was.round !== round) {
      if (taken) return;
      // A new board is poured in, the lowest pieces first.
      ids.forEach((id, at) => {
        const [x, y] = xy(at);
        const late = (rows - 1 - y) * 26 + ((x * 7) % 5) * 14;
        const el = piece(id);
        if (el) run(el, [[0, 0, -y - 1.5, 'linear'], [late, 0, -y - 1.5, 'cubic-bezier(.33,0,.67,.33)'], [late + falling(y + 1.5), 0, 0, 'linear']]);
        el?.animate([{ opacity: 0 }, { opacity: 0, offset: 0.9 }, { opacity: 1 }], { duration: late + 90, fill: 'backwards' });
      });
      return;
    }
    if (was.seat !== seat || taken !== was.taken + 1 || !last) return;

    const from = new Map(was.ids.flatMap((id, at) => (id ? [[id, at] as const] : [])));
    const to = new Map(ids.flatMap((id, at) => (id ? [[id, at] as const] : [])));
    const [tx, ty] = xy(last.at);
    for (const [id, at] of from) {
      if (to.has(id)) continue;
      const [x, y] = xy(at);
      const gone = piece(id)?.getAnimations().at(-1);
      if (!(gone?.effect instanceof KeyframeEffect)) continue;
      gone.effect.setKeyframes([{ scale: '1', opacity: 1 }, { scale: '1.16', opacity: 1, offset: 0.4 }, { scale: '0.25', opacity: 0 }]);
      gone.effect.updateTiming({ delay: Math.min(110, Math.hypot(x - tx, y - ty) * 22), duration: 180, easing: 'linear' });
    }

    // New pieces come from outside the board, one above the other as they will lie.
    const upper = (at: number) => falls === 'down' || xy(at)[1] < rows / 2;
    const fresh = new Map<string, number>();
    const lane = (at: number) => `${at % cols}${upper(at)}`;
    for (const [id, at] of to) if (!from.has(id)) fresh.set(lane(at), (fresh.get(lane(at)) ?? 0) + 1);

    const moves = [...to].flatMap(([id, at]) => {
      const [x, y] = xy(at);
      const old = from.get(id);
      const [ox, oy] = old === undefined ? [x, y - (upper(at) ? 1 : -1) * fresh.get(lane(at))!] : xy(old);
      return ox !== x || oy !== y ? [{ id, dx: ox - x, dy: oy - y }] : [];
    });
    const landed = POP + Math.max(0, ...moves.map(({ dy }) => falling(Math.abs(dy))));
    for (const { id, dx, dy } of moves) {
      const el = piece(id);
      if (!el) continue;
      const way: Way = [[0, dx, dy, 'linear'], [POP, dx, dy, 'cubic-bezier(.33,0,.67,.33)']];
      if (dy) {
        const down = POP + falling(Math.abs(dy));
        way.push([down, dx, 0, 'ease-out'], [down + 50, dx, Math.sign(dy) * 0.07, 'ease-in'], [down + 100, dx, 0, 'linear']);
      }
      if (dx) {
        const start = landed + 90;
        if (way.at(-1)![0] < start) way.push([start, dx, 0, 'cubic-bezier(.4,0,.3,1)']);
        else way.at(-1)![3] = 'cubic-bezier(.4,0,.3,1)';
        way.push([start + 110 + Math.abs(dx) * 45, 0, 0, 'linear']);
      }
      run(el, way);
    }
    if (!moves.length) return;
    const timer = setTimeout(() => kit.sound('stone'), landed);
    return () => clearTimeout(timer);
  }, [taken, round, seat]);
}

// ---------- the board ----------

function View({ game, play, yourTurn, over, hint, seat, table }: Props) {
  const { board } = game;
  const { size, cells, ids, scoring, last, taken, colours } = board;
  const { cols, rows } = sizeOf(size);
  const kit = useKit();
  const root = useRef<HTMLDivElement>(null);
  const [oneTap, change] = useOneTap();
  const [lit, setLit] = useState<number | null>(null);
  /** The place under a mouse. */
  const [under, setUnder] = useState<number | null>(null);
  useLayoutEffect(() => {
    setLit(null);
    setUnder(null);
  }, [taken, table.round, seat]);
  useEffect(() => {
    if (hint) setLit(hint.at);
  }, [hint]);
  useFall(root, board, table.round, seat);

  const chosen = lit === null ? [] : groupAt(board, lit);
  const shown = !yourTurn ? [] : chosen.length ? chosen : under === null ? [] : groupAt(board, under);
  const worth = worthOf(scoring, shown.length);
  const tap = (at: number) => {
    if (!yourTurn) return;
    const group = groupAt(board, at);
    if (!group.length) {
      setLit(null);
      if (!cells[at]) return;
      kit.sound('refuse');
      return kit.say('No neighbour of its colour');
    }
    if (oneTap || chosen.includes(at)) return void play({ at });
    kit.sound('tap');
    setLit(at);
  };

  const [col, row] = [(at: number) => at % cols, (at: number) => Math.floor(at / cols)];
  /** Until the first group is taken, the label says how. */
  const learning = !taken && !oneTap && chosen.length > 0;
  /** What the group is worth, on a label above it: below, where there is no room. */
  const label = (): Piece[] => {
    if (!shown.length) return [];
    // Cells of the wide board are smaller on a phone, and the text is not.
    const wide = (learning ? 5 : 3) + (cols > 10 ? 2 : 0);
    const [top, low] = [Math.min(...shown.map(row)), Math.max(...shown.map(row))];
    const y = top > 0 ? top - 1 : low < rows - 1 ? low + 1 : 0;
    const beside = shown.filter((at) => row(at) === (top > 0 || low === rows - 1 ? top : low)).map(col);
    const middle = (Math.min(...beside) + Math.max(...beside) + 1) / 2;
    return [{ at: y * cols, id: 'worth', size: [wide, 1], dx: Math.max(0, Math.min(cols - wide, middle - wide / 2)), class: 'worth', text: <span class="tag"><b>+{worth}</b> for {shown.length}{learning && ' · tap again'}</span> }];
  };
  const clear = !cells.some(Boolean);
  /** What the last group gave, over the place it lay: a pair may give nothing, and then nothing is said. */
  const gain: Piece[] = last && taken && (clear || last.worth) ? [{ at: (clear ? Math.floor(rows / 2 - 1) : row(last.at)) * cols, id: `gain-${taken}`, size: clear ? [cols, 2] : [2, 1], dx: clear ? 0 : Math.max(0, Math.min(cols - 2, col(last.at) - 0.5)), class: 'gain', text: <span class={clear ? 'all' : ''}>+{clear ? BONUS + last.worth : last.worth}</span> }] : [];
  const joined = new Set(shown);

  return (
    <div class="same" ref={root} data-size={size}>
      <div
        class="same-board"
        onPointerOver={(event) => {
          if (event.pointerType !== 'mouse') return;
          const spot = (event.target as HTMLElement).closest<HTMLElement>('[data-at]');
          setUnder(spot ? Number(spot.dataset.at) : null);
        }}
        onPointerLeave={() => setUnder(null)}
      >
        <Board
          label={`Board, ${cols} across and ${rows} down`} cols={cols} rows={rows} art={`board-${size}`} frame={RIM}
          onTap={(at) => tap(at as number)} can={(at) => yourTurn && groupAt(board, at as number).length > 0}
          pieces={[
            ...cells.flatMap((colour, at): Piece[] => (colour ? [{ at, id: ids[at]!, part: `colour-${colour}`, label: kit.skin.parts[`colour-${colour}`]?.about, class: `n${ids[at]} ${joined.has(at) ? 'lit' : ''}` }] : [])),
            ...label(), ...gain,
          ]}
          under={
            <g class={`plate${chosen.length ? ' chosen' : ''}`}>
              {shown.map((at) => (
                <g key={at}>
                  <rect x={col(at)} y={row(at)} width="1" height="1" rx="0.3" />
                  {joined.has(at + 1) && col(at) < cols - 1 && <rect x={col(at) + 0.5} y={row(at)} width="1" height="1" />}
                  {joined.has(at + cols) && <rect x={col(at)} y={row(at) + 0.5} width="1" height="1" />}
                </g>
              ))}
            </g>
          }
          spot={(at) => {
            const many = groupAt(board, at as number).length;
            return { label: `row ${row(at as number) + 1}, column ${col(at as number) + 1}${many ? `, a group of ${many}` : ''}` };
          }}
        />
      </div>
      <div class="same-side">
        <ul class="counts" aria-label="Left on the board">
          {Array.from({ length: colours }, (_, n) => {
            const left = cells.filter((one) => one === n + 1).length;
            return (
              <li key={n} class={left ? '' : 'none'}>
                <Part name={`colour-${n + 1}`} label={kit.skin.parts[`colour-${n + 1}`]?.about} />
                <span>{left}</span>
              </li>
            );
          })}
        </ul>
        <button type="button" class="taps" data-can={!over || undefined} aria-pressed={oneTap} aria-label={oneTap ? 'One tap takes a group' : 'One tap lights a group, a second takes it'} title={oneTap ? 'One tap takes a group' : 'One tap lights a group, a second takes it'} onClick={change}>
          <i /><i class={oneTap ? 'off' : ''} />
          <span>{oneTap ? '1 tap' : '2 taps'}</span>
        </button>
      </div>
      <p class="heard" aria-live="polite">{chosen.length > 0 && `${chosen.length} chosen, worth ${worth}. Again to take them`}</p>
    </div>
  );
}

function status({ game, over, seat, moves, turn, seats }: Props): string {
  const { board, shared, done, out } = game;
  if (over) return '';
  if (seat !== null && !shared && (done.includes(seat) || out.includes(seat))) return `You have finished. ${turn.length === 1 ? `${seats[turn[0]!]!.name} plays` : 'The others play'} on`;
  if (!board.last) return 'Tap a group of one colour';
  const { count, worth } = board.last;
  // As on the label of a lit group, and short: on a phone on its side it has one narrow line.
  return `${worth ? `+${worth} for ${count}` : `${count} taken`}${moves ? ` · ${moves.length} ${moves.length === 1 ? 'group' : 'groups'} left` : ''}`;
}

/** Points, and how much is left: pieces, or moves when the board refills. */
function Extra({ game, of }: Props & { of: number }) {
  const { progress, done, out, board } = game;
  const { score, done: gone, of: all } = progress[of]!;
  const left = all - gone;
  return (
    <>
      <b class="points">{score}</b>
      <span class="rest">{progress.length > 1 && !game.shared && (done.includes(of) || out.includes(of)) ? 'done' : board.refill ? `${left} ${left === 1 ? 'move' : 'moves'} left` : `${left} left`}</span>
    </>
  );
}

export default defineView<PuzzleView<Sheet>, Move>({ View, Extra, status, hint: true, ends: 1500 });
