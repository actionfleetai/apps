import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Board, Button, defineView, Lately, usePick, type At, type Piece, type PlayProps } from '../../kit/web/index.ts';
import type { Man, Move, State } from './rules.ts';

type Props = PlayProps<State, Move>;
type Step = Exclude<Move, { claim: true }>;

const NAMES: Record<string, string> = { K: 'king', R: 'rook', B: 'bishop', G: 'gold', S: 'silver', N: 'knight', L: 'lance', P: 'pawn' };
/** Its picture's name in the skin. */
const partOf = (kind: string, side: number) => `${side ? 'white' : 'black'}-${NAMES[kind.at(-1)!]}${kind[0] === '+' ? '-up' : ''}`;
const GOLD = 'one step, but not diagonally back';
/** What it is called and how it goes, for whoever does not know the signs yet. */
const TOLD: Record<string, [string, string]> = {
  K: ['King', 'one step any way'], R: ['Rook', 'straight, as far as it is free'], B: ['Bishop', 'diagonally, as far as it is free'], G: ['Gold', GOLD], S: ['Silver', 'one step ahead or diagonally'],
  N: ['Knight', 'jumps two ahead, one aside'], L: ['Lance', 'ahead, as far as it is free'], P: ['Pawn', 'one step ahead'],
  '+R': ['Dragon', 'a rook, or one step any way'], '+B': ['Horse', 'a bishop, or one step any way'], '+S': ['Promoted silver', GOLD], '+N': ['Promoted knight', GOLD], '+L': ['Promoted lance', GOLD], '+P': ['Promoted pawn', GOLD],
};

// ---------- where everything lies ----------

/** The same measures as in art.py: how high a cell is, the edge of the board, and the trays for taken pieces. */
const HIGH = 1.04, EDGE = 0.3, GAP = 0.06;
const ROW = 1.14, BESIDE = [2.3, 4.5] as const;
/** The order in the tray: pawns, which are used most, nearest to a right thumb. */
const IN_TRAY: Record<number, string> = { 9: 'RBGSNLP', 5: 'RBGSP' };

interface Plan {
  cols: number;
  rows: number;
  board: { at: readonly [number, number]; size: readonly [number, number]; part: string };
  tray: { at: readonly [number, number]; size: readonly [number, number]; part: string };
  /** Black's place for a kind in the tray. White's is the same, seen from the other side. */
  slot(kind: string): readonly [number, number];
}
/** Trays above and below the board, or beside it: at the right hand of whoever they belong to, as on a real table. */
function planOf(size: number, beside: boolean): Plan {
  const across = size + 2 * EDGE, down = size * HIGH + 2 * EDGE;
  const kinds = IN_TRAY[size]!;
  const small = size === 5 ? '-5' : '';
  const board = { size: [across, down] as const, part: `board${small}` };
  if (beside) {
    const [w, h] = BESIDE;
    const at = [w + GAP + across + GAP, down - h] as const;
    const slot = (kind: string) => {
      const n = kinds.indexOf(kind);
      return [at[0] + w * (n % 2 ? 0.73 : 0.27) - 0.5, at[1] + (h * (0.5 + Math.floor(n / 2))) / 4 - HIGH / 2] as const;
    };
    return { cols: across + 2 * (w + GAP), rows: down, board: { ...board, at: [w + GAP, 0] }, tray: { at, size: BESIDE, part: 'tray-side' }, slot };
  }
  const top = ROW + GAP;
  const at = [0, top + down + GAP] as const;
  return {
    cols: across, rows: down + 2 * top, board: { ...board, at: [0, top] }, tray: { at, size: [across, ROW], part: `tray${small}` },
    slot: (kind) => [(across * (0.5 + kinds.indexOf(kind))) / kinds.length - 0.5, at[1] + (ROW - HIGH) / 2],
  };
}

/** Whether the board is larger with the trays beside it, in the room there is. */
function useBeside(size: number) {
  const room = useRef<HTMLDivElement>(null);
  const [beside, setBeside] = useState(false);
  useLayoutEffect(() => {
    // All there is, not what the board takes of it: that follows from the answer.
    const el = room.current!.parentElement!;
    const look = () => {
      const fits = ({ cols, rows }: Plan) => Math.min(el.clientWidth / cols, el.clientHeight / rows);
      setBeside(fits(planOf(size, true)) > fits(planOf(size, false)));
    };
    look();
    const watch = new ResizeObserver(look);
    watch.observe(el);
    return () => watch.disconnect();
  }, [size]);
  return [room, beside] as const;
}

const placeOf = ({ at, side, kind }: Man): At => (at < 0 ? `${side}-${kind}` : at);

function View({ game, moves, play, side, hint, table }: Props) {
  const { size } = game.o;
  const flip = side === 1;
  const [room, beside] = useBeside(size);
  const plan = planOf(size, beside);
  const steps = useMemo(() => moves?.filter((move): move is Step => !('claim' in move)) ?? null, [moves]);
  const pick = usePick<Step>({
    moves: steps, play, hint: hint && !('claim' in hint) ? hint : null,
    from: (move) => ('drop' in move ? `${game.turn}-${move.drop}` : move.from), to: (move) => move.to,
    face: (move) => {
      const kind = 'drop' in move ? move.drop : game.men.find((man) => man.at === move.from)!.kind;
      return 'up' in move ? { part: partOf(`+${kind}`, game.turn), label: 'Promote' } : { part: partOf(kind, game.turn), label: 'Keep' };
    },
  });
  /** A piece somebody wants to know about, and the move at which they asked. */
  const [asked, setAsked] = useState<{ at: At; n: number } | null>(null);
  const about = pick.picked ?? (asked?.n === table.n ? asked.at : null);
  const man = game.men.find((one) => placeOf(one) === about);
  const told = man && TOLD[man.kind];
  // No dots, and nothing to say why: that would look like a fault.
  const idle = man && steps && man.side === game.turn && !pick.sources.has(about!);

  const held = (owner: number) => [...IN_TRAY[size]!].flatMap((kind) => {
    const count = game.men.filter((man) => man.at < 0 && man.side === owner && man.kind === kind).length;
    return count ? [{ at: `${owner}-${kind}`, count, kind }] : [];
  });
  const hands = [...held(0), ...held(1)];
  const across = (white: boolean, [x, y]: readonly [number, number], [w, h]: readonly [number, number]) => (white ? ([plan.cols - x - w, plan.rows - y - h] as const) : ([x, y] as const));
  const [left, top] = [plan.board.at[0] + EDGE, plan.board.at[1] + EDGE];
  const where = (at: At): readonly [number, number] => {
    if (typeof at === 'number') return [left + (at % size), top + Math.floor(at / size) * HIGH];
    if (at === 'board') return plan.board.at;
    const [owner, what] = at.split('-') as [string, string];
    return what === 'tray' ? across(owner === '1', plan.tray.at, plan.tray.size) : across(owner === '1', plan.slot(what), [1, HIGH]);
  };

  const ground: Piece[] = [
    { at: 'board', id: 'board', part: plan.board.part, size: plan.board.size, class: 'ground' },
    ...[0, 1].map((owner) => ({ at: `${owner}-tray`, id: `tray-${owner}`, part: plan.tray.part, size: plan.tray.size, class: 'ground' })),
  ];
  const lying = new Map<At, number>();
  const pieces = game.men.map((man, id): Piece => {
    const at = placeOf(man);
    const under = man.at < 0 ? hands.find((one) => one.at === at)!.count - 1 - (lying.get(at) ?? 0) : 0;
    lying.set(at, (lying.get(at) ?? 0) + 1);
    return {
      at, id, part: partOf(man.kind, man.side), size: [1, HIGH], turn: flip ? 180 : 0,
      // Those under the top one look out a little, on the side away from their number.
      dx: (man.side ? 1 : -1) * 0.05 * Math.min(3, under),
      label: under ? undefined : `${man.side ? 'white' : 'black'} ${TOLD[man.kind]![0].toLowerCase()}`,
    };
  });
  const upright = (x: number, y: number) => (flip ? `rotate(180 ${x} ${y})` : undefined);
  const tap = (at: At) => {
    const man = game.men.find((one) => placeOf(one) === at);
    setAsked(man ? { at, n: table.n } : null);
    // Dropping has rules that nobody guesses: let the page say which one stands in the way.
    if (!man && typeof at === 'number' && typeof pick.picked === 'string') void play({ drop: pick.picked.slice(2), to: at });
  };
  const claim = moves?.some((move) => 'claim' in move);
  return (
    <>
      <div class="room" ref={room} style={{ '--most': plan.rows / plan.cols }}>
        <Board
          key={String(beside)} label="Shogi board" cols={plan.cols} rows={plan.rows} flip={flip} pick={pick} arrow onTap={tap} where={where} class={game.turn ? 'white' : ''}
          cells={[...Array.from({ length: size * size }, (_, cell) => cell), ...hands.map((one) => one.at)]}
          pieces={[...ground, ...pieces]}
          marks={[
            ...(game.last ? [game.last.from, game.last.to].filter((at) => at >= 0).map((at) => ({ at, kind: 'last' })) : []),
            ...(game.check >= 0 ? [{ at: game.check, kind: 'check' }] : []),
          ]}
          spot={(at) => {
            if (typeof at === 'number') return { size: [1, HIGH], label: `${size - (at % size)}${'abcdefghi'[Math.floor(at / size)]}` };
            const one = hands.find((each) => each.at === at);
            return { size: [1, HIGH], label: `in hand, ${one?.count ?? 0}` };
          }}
          under={
            <g class="names">
              {Array.from({ length: size }, (_, n) => {
                const [x, y] = [left + n + 0.5, top - EDGE / 2];
                const [u, v] = [left + size + EDGE / 2, top + (n + 0.5) * HIGH];
                return [<text key={`c${n}`} x={x} y={y} transform={upright(x, y)}>{size - n}</text>, <text key={`r${n}`} x={u} y={v} transform={upright(u, v)}>{'abcdefghi'[n]}</text>];
              })}
            </g>
          }
          over={
            <g class="counts">
              {[0, 1].filter((owner) => !held(owner).length).map((owner) => {
                // An empty tray says what it is for, to whoever sits at it.
                const [w, h] = plan.tray.size;
                const [x, y] = across(owner === 1, plan.tray.at, plan.tray.size);
                const high = size === 5 ? 0.26 : 0.34;
                const lines = beside ? ['What you', 'take goes', 'here'] : ['What you take goes here'];
                return owner === side && (
                  <text key={owner} class="empty" style={{ fontSize: `${high}px` }} transform={upright(x + w / 2, y + h / 2)}>
                    {lines.map((line, n) => <tspan key={line} x={x + w / 2} y={y + h / 2 + (n - (lines.length - 1) / 2) * high * 1.3}>{line}</tspan>)}
                  </text>
                );
              })}
              {hands.filter((one) => one.count > 1).map((one) => {
                const [x, y] = where(one.at);
                // At the upper right of the piece, as its owner sees it, but where nothing hides it.
                const [cx, cy] = one.at[0] === '1' ? [x + 0.12, y + HIGH - 0.17] : [x + 0.88, y + 0.17];
                return (
                  <g key={one.at} transform={upright(cx, cy)}>
                    <rect x={cx - 0.23} y={cy - 0.2} width="0.46" height="0.4" rx="0.2" />
                    <text x={cx} y={cy}>{one.count}</text>
                  </g>
                );
              })}
            </g>
          }
        />
      </div>
      <div class={`tell ${beside ? 'beside' : ''}`} data-claim={claim || undefined} data-free={!held(1 - side).length || undefined} style={{ '--rows': plan.rows, '--cols': plan.cols, '--half': size / 2 + EDGE + GAP }}>
        {claim ? <Button kind="main" data-can onClick={() => play({ claim: true })}>Your king is through: win now</Button> : told ? <p><b>{told[0]}</b> {idle ? (game.check >= 0 ? 'cannot help the king out of check' : 'has no move now') : pick.picked !== null && man!.at < 0 ? 'goes on any dot' : told[1]}</p> : <Lately />}
      </div>
    </>
  );
}

const WITHOUT: Record<string, string> = { lance: 'no lance', bishop: 'no bishop', rook: 'no rook', two: 'no rook, no bishop' };

/** Which side a player has: filled for black, open for white, as in the diagrams of books. */
function Extra({ game, of }: Props & { of: number }) {
  return (
    <span class="colour">
      <svg viewBox="0 0 20 22" aria-hidden="true"><path class={of ? 'open' : ''} d="M10 1.5 17 5.5 18.5 20.500H1.500L3 5.500Z" /></svg>
      {of ? 'White' : 'Black'}
      {of === 1 && WITHOUT[game.o.handicap] && <small>{WITHOUT[game.o.handicap]}</small>}
    </span>
  );
}

function status({ game, moves, yourTurn, seats, turn }: Props): string | null {
  if (!yourTurn || !moves) return null;
  const alone = seats.filter((seat) => seat.you).length === 1;
  if (game.check >= 0) return alone ? 'You are in check' : `${seats[turn[0]!]?.name} is in check`;
  if (game.seen.filter((one) => one === game.seen.at(-1)).length === 3) return 'This position for the third time: a fourth ends the game';
  return null;
}

export default defineView<State, Move>({ View, Extra, status, ends: 1500, hint: true, sides: ['Black', 'White'] });
