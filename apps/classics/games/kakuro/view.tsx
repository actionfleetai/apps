import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { defineView, useKit } from '../../kit/web/index.ts';
import { NumberProgress, numberStatus, NumberTable, hintClues, type NumberProps } from '../../kit/engines/grids/view.tsx';
import type { Sheet } from './rules.ts';

type Props = NumberProps<Sheet['puzzle']>;
const SUM = 'The marked sum leaves';
const SEEN = { sum: SUM, fit: SUM, ways: SUM, two: 'The two marked sums leave' };
/** How wide the edge is in the pictures of the board, in cells, where nine go across. RIM in art.py. */
const FRAME = 0.2;
/** Several pictures of each kind of tile, so that no two side by side are the same. */
const KINDS = { cell: 3, clue: 2, blank: 2 };

interface Clue {
  way: 'across' | 'down';
  sum: number;
  run: number[];
  /** What the run holds so far, 0 for an empty cell and for a digit known to be wrong. */
  held: number[];
  done: boolean;
}
/** The sums on a wall, that to the right first. */
function cluesOn({ cells, cols, puzzle, wrong }: Sheet, wall: number): Clue[] {
  return ([['across', puzzle.right[wall]!, 1], ['down', puzzle.down[wall]!, cols]] as const).flatMap(([way, sum, by]) => {
    if (!sum) return [];
    const run: number[] = [];
    for (let at = wall + by; at < cells.length && cells[at]! >= 0 && (by > 1 || at % cols); at += by) run.push(at);
    const held = run.map((at) => (wrong.includes(at) ? 0 : cells[at]!));
    return [{ way, sum, run, held, done: held.every(Boolean) && new Set(held).size === held.length && held.reduce((all, digit) => all + digit, 0) === sum }];
  });
}
/** Every set of `n` digits, none twice, that makes the sum. */
function sets(sum: number, n: number, from = 1): number[][] {
  if (!n) return sum ? [] : [[]];
  return Array.from({ length: Math.max(0, 10 - from) }, (_, k) => k + from).flatMap((digit) => sets(sum - digit, n - 1, digit + 1).map((rest) => [digit, ...rest]));
}

function View(props: Props) {
  const { board } = props.game;
  const { cols, cells } = board;
  const rows = cells.length / cols;
  const { skin } = useKit();
  const [tapped, setAsked] = useState<number | null>(null);
  const asked = props.over ? null : tapped;
  /** A hint speaks of one sum, or of two; else the chosen cell has two. */
  const told = hintClues(props);
  const speaks = (run: number[], chosen: number | null) => (told.length ? told.some(({ by }) => by.every((at) => run.includes(at))) : chosen !== null && run.includes(chosen));
  const clues = asked === null ? [] : cluesOn(board, asked);
  const lowest = Math.max(0, ...clues.flatMap(({ run }) => run.map((at) => Math.floor(at / cols))));
  const higher = asked !== null && Math.floor(asked / cols) > rows - 1 - lowest;
  // What a clue can be made of lies beside its runs and never on them, though it may reach over what is round the board.
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.maxHeight = el.style.maxWidth = '';
    const room = el.parentElement!.getBoundingClientRect();
    const all = el.closest('.play')!.getBoundingClientRect();
    const place = (at: number) => el.parentElement!.querySelector(`[data-at="${at}"]`)!.getBoundingClientRect();
    const clue = place(asked!);
    const end = place(lowest * cols).bottom;
    const above = clue.top - all.top - 9, below = all.bottom - end - 9;
    // A phone on its side may have room for it neither above nor below: then it lies on the pad.
    const aside = Math.max(above, below) < el.offsetHeight && all.right - room.right > 190;
    if (aside) el.style.maxWidth = `${all.right - room.right - 9}px`;
    else el.style.maxHeight = `${Math.max(above, below)}px`;
    const [high, wide] = [el.offsetHeight, el.offsetWidth];
    const up = high <= above && high <= below ? higher : above > below;
    const top = aside ? Math.max(all.top + 7, Math.min(clue.top, all.bottom - high - 7)) : up ? clue.top - 7 - high : end + 7;
    el.style.top = `${top - room.top}px`;
    el.style.left = `${aside ? room.width + 7 : Math.max(0, Math.min(clue.left + clue.width / 2 - room.left - wide / 2, room.width - wide))}px`;
  });
  useEffect(() => {
    const close = () => setAsked(null);
    addEventListener('resize', close);
    return () => removeEventListener('resize', close);
  }, []);
  const tile = (at: number) => {
    const kind = cells[at]! >= 0 ? 'cell' : board.puzzle.right[at] || board.puzzle.down[at] ? 'clue' : 'blank';
    const row = Math.floor(at / cols);
    return <image key={at} href={skin.parts[`${kind}-${1 + ((at + row * row) % KINDS[kind])}`]?.url} x={at % cols} y={row} width={1} height={1} />;
  };
  return (
    <NumberTable
      {...props} label="Kakuro board" art={rows > cols ? 'board-tall' : 'board'} frame={(FRAME * cols) / 9} onWall={setAsked}
      below={
        <>
          {cells.map((_, at) => tile(at))}
          {clues.flatMap(({ way, run }) => run.map((at) => <rect key={`${way}${at}`} class="asked-run" x={at % cols} y={Math.floor(at / cols)} width={1} height={1} />))}
        </>
      }
      wall={(at, chosen) => {
        const own = cluesOn(board, at);
        return own.length ? {
          label: own.map(({ way, sum, held, done }) => `${sum} ${way} in ${held.length}${done ? ', done' : ''}`).join('; '), class: `clue${asked === at ? ' asked-clue' : ''}`,
          content: own.map(({ way, sum, run, done }) => <b key={way} class={`${way}${done ? ' done' : ''}${asked === at || speaks(run, chosen) ? ' speaks' : ''}`}>{sum}</b>),
        } : null;
      }}
    >
      {clues.length > 0 && (
        <div class="sets" ref={box} role="status" onClick={() => setAsked(null)}>
          {clues.map(({ way, sum, held }) => (
            <p key={way}>
              <b>{sum} {way}, {held.length} cells</b>
              {sets(sum, held.length).map((set) => (
                <span key={set.join('')} class={held.every((digit) => !digit || set.includes(digit)) ? '' : 'out'}>
                  {set.map((digit, n) => <>{n > 0 && ' '}<i class={held.includes(digit) ? 'in' : ''}>{digit}</i></>)}
                </span>
              ))}
            </p>
          ))}
        </div>
      )}
    </NumberTable>
  );
}

export default defineView<Props['game'], Parameters<Props['play']>[0]>({
  View, Extra: (props) => <NumberProgress {...props} timed />, status: (props) => numberStatus(props, SEEN), hint: true, timed: true,
});
