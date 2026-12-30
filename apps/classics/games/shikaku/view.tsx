import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Board, Button, defineView, Part, useKit, type Piece, type PlayProps } from '../../kit/web/index.ts';
import type { PuzzleView } from '../../kit/rules/index.ts';
import { between, cluesOn, fitting, type Action, type Patch, type Sheet } from './rules.ts';
import { cellsOf, holds, type Rect, type Why } from './logic.ts';

type Props = PlayProps<PuzzleView<Sheet>, Action>;

/** What is round the board, in cells. */
const RIM = 0.2;
/** How many `fill-N` a skin has. */
const FILLS = 7;

/**
 * What fills the patch of each number: seldom the same as one that may lie beside
 * it. Worked out from the numbers alone, so that it gives nothing away.
 */
function fillsOf({ cols, clues }: Sheet): Map<number, number> {
  const near = clues.map((a) =>
    clues.map((b) => {
      const far = Math.hypot((a.at % cols) - (b.at % cols), Math.floor(a.at / cols) - Math.floor(b.at / cols));
      return a === b ? 0 : 1 / Math.max(0.5, far - (Math.sqrt(a.area) + Math.sqrt(b.area)) / 2) ** 2;
    }),
  );
  const fills = clues.map((_, n) => (n % FILLS) + 1);
  for (let round = 0; round < 6; round++) {
    for (const n of clues.keys()) {
      const clash = (fill: number) => near[n]!.reduce((sum, much, k) => sum + (fills[k] === fill ? much : 0), 0);
      for (let fill = 1; fill <= FILLS; fill++) if (clash(fill) < clash(fills[n]!) - 1e-6) fills[n] = fill;
    }
  }
  return new Map(clues.map(({ at }, n) => [at, fills[n]!]));
}

function View({ game, play, yourTurn, over, hint, last, seat, table }: Props) {
  const { board, shared, progress } = game;
  const { cols, rows, clues, patches, mistakes } = board;
  const kit = useKit();
  /** The corner that was tapped, or that a drag began at, and the other end of it. */
  const [corner, setCorner] = useState<{ from: number; to: number; dragged: boolean } | null>(null);
  useEffect(() => setCorner(null), [table.round, yourTurn]);

  const patchAt = (at: number) => patches.find((patch) => holds(patch, cols, at));
  const lay = (from: number, to: number) => {
    const mine = { from, to, dragged: true };
    setCorner(mine);
    // It stays in sight until the rules have answered.
    void play({ do: 'lay', from, to }).finally(() => setCorner((now) => (now === mine ? null : now)));
  };
  // Where a drag may begin, the board holds on to the pointer, and a browser may keep
  // the click from the cell: so a press that ends where it began is a tap already, and
  // a click just after it is the same one. The keyboard only clicks.
  const tapped = useRef(-1e9);
  const moved = useRef(false);
  const tap = (at: number) => {
    if (!yourTurn) return;
    if (corner && !corner.dragged) return corner.from === at ? setCorner(null) : lay(corner.from, at);
    if (patchAt(at)) return void play({ do: 'lift', at });
    kit.sound('tap');
    setCorner({ from: at, to: at, dragged: false });
  };
  const sweep = (path: number[], done: boolean) => {
    if (!yourTurn) return;
    const [from, to] = [path[0]!, path.at(-1)!];
    if (from !== to) {
      moved.current = true;
      if (done) lay(from, to);
      else setCorner({ from, to, dragged: true });
    } else if (corner?.dragged || path.length > 1) setCorner(null); // Back where it began, it is let go.
    else if (!done) moved.current = false;
    else if (!moved.current) {
      tapped.current = performance.now();
      tap(from);
    }
  };

  const fills = useMemo(() => fillsOf(board), [JSON.stringify(clues)]);
  const drawn = corner && corner.from !== corner.to ? between(cols, corner.from, corner.to) : null;
  const hinted = hint?.do === 'lay' ? between(cols, hint.from, hint.to) : hint?.do === 'lift' ? patchAt(hint.at) : null;
  const look = hint?.do === 'lay' ? (hint.why?.cells ?? []) : [];
  const theirs = shared && last && last.seat !== seat && last.seat >= 0 ? (last.notes.find(({ kind }) => kind === 'place')?.data as { at: number } | undefined) : undefined;
  const solved = over?.reason === 'Solved' && progress[shared ? 0 : (seat ?? 0)]!.done === cols * rows;
  const filled = patches.filter((patch) => fitting(board, patch)).length;

  const outline = ({ x, y, w, h }: Rect, kind: string, inset = 0.05) => <rect class={kind} x={x + inset} y={y + inset} width={w - 2 * inset} height={h - 2 * inset} rx={0.12} />;
  const pieces: Piece[] = [
    ...patches.map((patch): Piece => ({
      at: patch.y * cols + patch.x, id: `${patch.x},${patch.y},${patch.w},${patch.h}`, size: [patch.w, patch.h], class: `laid${solved ? ' done' : ''}`,
      text: fitting(board, patch) ? <Filled rect={patch} fill={fills.get(cluesOn(board, patch)[0]!.at)!} /> : <Draft patch={patch} board={board} />,
    })),
    ...clues.map(({ at, area }): Piece => ({ at, id: `number-${at}`, part: 'marker', class: 'number', text: area })),
  ];

  return (
    <div
      class="shikaku" style={{ '--cols': cols, '--rows': rows, ...Object.fromEntries(['ground', 'edge', 'rim'].map((name) => [`--${name}`, `url("${new URL(kit.skin.parts[name]?.url ?? '', document.baseURI).href}")`])) }}
      onKeyDown={(event) => event.key === 'Escape' && setCorner(null)}
      // From a tapped corner, the patch follows the mouse and the arrow keys.
      onPointerOver={(event) => follow(event.target)}
      onFocusIn={(event) => follow(event.target)}
    >
      <Board
        label="Shikaku board" cols={cols} rows={rows} frame={RIM} pieces={pieces}
        onTap={(at) => performance.now() - tapped.current > 120 && tap(at as number)} onSweep={(path, done) => sweep(path as number[], done)} can={() => yourTurn}
        spot={(place) => {
          const at = place as number;
          const clue = clues.find((one) => one.at === at);
          const patch = patchAt(at);
          return {
            label: [
              `row ${Math.floor(at / cols) + 1}, column ${(at % cols) + 1}`, clue && `number ${clue.area}`,
              patch ? `${patch.w} by ${patch.h}, ${patch.bad ? 'wrong' : fitting(board, patch) ? 'fits' : 'does not fit'}` : 'bare', corner?.from === at && 'chosen corner',
            ].filter(Boolean).join(', '),
          };
        }}
        under={drawn && outline(drawn, 'inside')}
        over={
          <g class="drawn">
            {theirs && patchAt(theirs.at) && outline(patchAt(theirs.at)!, 'theirs')}
            {hinted && outline(hinted, 'hinted')}
            {patches.filter(({ bad }) => bad).map((patch) => <Wrong key={`${patch.x},${patch.y}`} {...patch} />)}
            {look.map((at) => <circle key={at} class="look" cx={(at % cols) + 0.5} cy={Math.floor(at / cols) + 0.5} r={0.42} />)}
            {corner && !drawn && outline(between(cols, corner.from, corner.from), 'corner')}
            {drawn && <>{outline(drawn, `now${fitting(board, drawn) ? ' fits' : ''}`)}<Size rect={drawn} board={board} up={Math.floor(corner!.to / cols) < Math.floor(corner!.from / cols)} /></>}
          </g>
        }
      />
      <div class="below">
        <p class="so-far" aria-live="off">{drawn ? <Sum rect={drawn} board={board} /> : corner ? 'Now the opposite corner' : <><b>{filled}</b> of {clues.length} filled in</>}</p>
        {mistakes === 'ask' && !over && <Button icon="check" data-can={(yourTurn && patches.length > 0) || undefined} disabled={!yourTurn || !patches.length} onClick={() => play({ do: 'check' })}>Check</Button>}
      </div>
    </div>
  );

  function follow(target: EventTarget | null): void {
    const at = (target as HTMLElement).dataset?.at;
    if (at !== undefined && corner && !corner.dragged && corner.to !== Number(at)) setCorner({ ...corner, to: Number(at) });
  }
}

/** A patch that fits its number: every cell of it is filled. */
function Filled({ rect: { w, h }, fill }: { rect: Rect; fill: number }) {
  return (
    <span class="patch">
      <span class="fills" style={{ '--across': w, '--down': h }}>
        {Array.from({ length: w * h }, (_, n) => <span key={n} style={{ '--late': (n % w) + Math.floor(n / w) }}><Part name={`fill-${fill}`} /></span>)}
      </span>
    </span>
  );
}
/** One that does not: an outline, with its size where no number is. */
function Draft({ patch, board }: { patch: Patch; board: Sheet }) {
  const { x, y, w, h } = patch;
  const clear = cellsOf(patch, board.cols).filter((at) => !board.clues.some((clue) => clue.at === at)).at(-1);
  return (
    <span class="patch draft" style={{ '--across': w, '--down': h }}>
      {clear !== undefined && <b style={{ gridArea: `${Math.floor(clear / board.cols) - y + 1} / ${(clear % board.cols) - x + 1}` }}>{w * h}</b>}
    </span>
  );
}
function Wrong({ x, y, w, h }: Patch) {
  return (
    <g class="wrong">
      <rect x={x + 0.06} y={y + 0.06} width={w - 0.12} height={h - 0.12} rx={0.12} />
      <circle cx={x + w - 0.2} cy={y + 0.2} r={0.21} />
      <path d={`M${x + w - 0.28} ${y + 0.12}l0.16 0.16m0 -0.16l-0.16 0.16`} />
    </g>
  );
}
/** The size of what is being drawn, on the side where the finger is not. */
function Size({ rect, board, up }: { rect: Rect; board: Sheet; up: boolean }) {
  const { x, y, w, h } = rect;
  const good = fitting(board, rect);
  const tall = 0.36 + 0.032 * board.cols;
  const wide = tall * (good ? 1.9 : 1.35);
  const middle = Math.min(Math.max(x + w / 2, wide / 2), board.cols - wide / 2);
  const top = up ? y + h - tall * 0.3 : y - tall * 0.7;
  return (
    <g class={`size${good ? ' fits' : ''}`} transform={`translate(${middle - wide / 2} ${top})`}>
      <rect width={wide} height={tall} rx={tall / 2} />
      <text x={good ? wide * 0.36 : wide / 2} y={tall * 0.74} font-size={tall * 0.72}>{w * h}</text>
      {good && <path d={`M${wide * 0.62} ${tall * 0.52}l${tall * 0.15} ${tall * 0.16}l${tall * 0.3} ${tall * -0.32}`} />}
    </g>
  );
}
/** The same in words: "3 × 2 = 6, fits". */
function Sum({ rect, board }: { rect: Rect; board: Sheet }) {
  const { w, h } = rect;
  const on = cluesOn(board, rect);
  const said = !on.length ? 'no number' : on.length > 1 ? `${on.length} numbers` : on[0]!.area === w * h ? 'fits' : `needs ${on[0]!.area}`;
  return <>{w} × {h} = <b>{w * h}</b>, {said}</>;
}

// ---------- words ----------

const REASONS: Record<Why['kind'], (area: number, many: boolean) => string> = {
  only: (area) => `This ${area} fits in one way only`,
  cell: () => 'Only this one can cover the marked cell',
  reach: (_, many) => `No other number reaches the marked cell${many ? 's' : ''}`,
  taken: (_, many) => `A neighbour needs the marked cell${many ? 's' : ''} either way`,
  room: (_, many) => `Any other way, the marked cell${many ? 's are' : ' is'} left over`,
  steps: () => 'Rule out the others: look at the marked cells',
};

function status({ game, hint, last, over }: Props): string {
  const { board } = game;
  const { cols, rows, patches } = board;
  if (over) return '';
  if (hint?.do === 'lift') return 'This one is not right: tap to take it away';
  if (hint?.do === 'lay' && hint.why) return REASONS[hint.why.kind](cluesOn(board, between(cols, hint.from, hint.to))[0]!.area, hint.why.cells.length > 1);
  if (last?.notes.some(({ kind }) => kind === 'right')) return 'All right so far';
  const bad = patches.filter((patch) => patch.bad).length;
  if (bad) return bad === 1 ? 'One is wrong' : `${bad} are wrong`;
  if (patches.reduce((sum, { w, h }) => sum + w * h, 0) === cols * rows) return 'All covered, but not every one fits';
  return patches.length ? '' : 'Drag from corner to corner';
}

/** With others, how far along each is. */
function Extra({ game, of }: Props & { of: number }) {
  if (game.progress.length === 1) return null;
  const { done, of: all } = game.progress[of]!;
  return (
    <>
      <span class="along" aria-hidden="true"><i style={{ width: `${(100 * done) / all}%` }} /></span>
      <span>{Math.floor((100 * done) / all)}%</span>
    </>
  );
}

export default defineView<PuzzleView<Sheet>, Action>({ View, Extra, status, hint: true, timed: true, ends: 1600 });
