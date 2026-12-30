// What the number grids share on the screen: the board with its notes, the pad
// under the thumb, the keys, and hints in words. A game's view.tsx puts
// `NumberTable` on the page and draws its clues round it. `Tool`, `useKeys`
// and `Progress` serve any puzzle on a grid.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { PuzzleView } from '../../rules/puzzle.ts';
import { Board, Part, useKit, useTicker, type At, type Piece, type PlayProps } from '../../web/index.ts';
import { placeName } from './logic.ts';
import type { Action, Sheet, Why } from './rules.ts';

export type NumberProps<P = any> = PlayProps<PuzzleView<Sheet<P>>, Action>;

// ---------- for any puzzle on a grid ----------

const SIGNS = {
  back: 'M9 7L4 12l5 5M4 12h10a5 5 0 010 10h-3',
  notes: 'M4 20l1.200-4.200L16.500 4.500a2.100 2.100 0 013 3L8.200 18.800 4 20zM14.500 6.500l3 3',
  erase: 'M8.500 19.500H20M5 14.500l8.500-8.500a2 2 0 012.800 0l3.200 3.200a2 2 0 010 2.800L12 19.500H8.800L5 15.900a1 1 0 010-1.400zM9.500 10l5.500 5.500',
  all: 'M4 4h16v16H4zM8 8h.01M12 8h.01M16 8h.01M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01',
  check: 'M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l4.500 4.500M8.300 11.200l2 2 3.700-4.200',
};
/** A button of the pad: a sign and a word. `sign` is one of the names above, or a path of your own on 24 × 24. `on` for a switch. */
export function Tool({ sign, text, can, on, onTap }: { sign: string; text: string; can: boolean; on?: boolean; onTap(): void }) {
  return (
    <button type="button" class="tool" data-can={can || undefined} disabled={!can} aria-pressed={on} onClick={onTap}>
      <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={SIGNS[sign as keyof typeof SIGNS] ?? sign} /></svg>
      <span>{text}</span>
    </button>
  );
}

/** Keys for the whole page, not while a sheet is open. `press` says whether it took the key. */
export function useKeys(press: (event: KeyboardEvent, command: boolean) => boolean): void {
  const now = useRef(press);
  now.current = press;
  useEffect(() => {
    const on = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || document.querySelector('.sheet')) return;
      if (now.current(event, event.ctrlKey || event.metaKey)) event.preventDefault();
    };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, []);
}

const minutes = (ms: number): string => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
/** Beside a name: how far along each is; alone, the time, unless the kit shows it (`timed`). `slips`: so many mistakes of so many allowed. */
export function Progress({ game, of, table, over, now, slips, timed }: PlayProps<PuzzleView<unknown>> & { of: number; slips?: [made: number, most: number] | null; timed?: boolean }) {
  const { progress, out } = game;
  const alone = progress.length === 1 && !timed;
  useTicker(1000, alone && !over);
  const { done, of: all } = progress[of]!;
  return (
    <>
      {alone ? <span>{minutes(Math.max(0, (over ? table.since : now()) - table.began))}</span> : (
        <>
          <span class="along" aria-hidden="true"><i style={{ width: `${(100 * done) / all}%` }} /></span>
          <span>{out.includes(of) ? 'out' : `${done} of ${all}`}</span>
        </>
      )}
      {slips && (
        <span class="slips" role="img" aria-label={`${slips[0]} of ${slips[1]} mistakes`}>{Array.from({ length: slips[1] }, (_, n) => <i key={n} class={n < slips[0] ? 'made' : ''}>✕</i>)}</span>
      )}
    </>
  );
}

// ---------- number grids ----------

/** `Extra` for a number grid. */
export const NumberProgress = (props: NumberProps & { of: number; timed?: boolean }) => {
  const { board, shared } = props.game;
  return <Progress {...props} slips={board.mistakes === 'three' && (shared || props.of === props.side) ? [board.slips, 3] : null} />;
};

/** What each hint has seen, up to "one digit here" or "one place for 5". A game adds the names of its own laws. */
const SEEN: Record<string, string> = { pair: 'The marked pair leaves', triple: 'The marked three leave' };
/** `status` for a number grid. `seen` has a few words for each `rule` of the game's laws: "The sign leaves", and for `two` clues together. */
export function numberStatus({ game, hint, last, seat, over }: NumberProps, seen: Record<string, string>): string {
  const { board, shared, progress, out } = game;
  if (hint && 'why' in hint && hint.why) {
    const { kind, area, rule, also, after } = hint.why;
    const digit = 'digit' in hint ? hint.digit : 0;
    if (kind === 'wrong') return 'This digit is wrong';
    const leaves = also ? (seen.two ?? 'The marked clues leave') : rule && (seen[rule] ?? SEEN[rule]!);
    const what = kind === 'cell' ? 'one digit' : `one place for ${digit}`;
    // Short enough for one line on a phone: a second would move the board.
    if (leaves && after) return `${after === 'notes' ? 'With all notes' : 'In a few steps'}, ${leaves[0]!.toLowerCase()}${leaves.slice(1)} ${kind === 'cell' ? what : `${digit} only here`}`;
    if (leaves) return `${leaves} ${what}${kind === 'cell' ? ' here' : ''}`;
    if (kind === 'cell') return 'Only one digit still fits here';
    return area.filter((at) => !board.cells[at]).length === 1 ? `The last cell of this ${kind}` : `${digit} has one place left in this ${kind}`;
  }
  if (seat !== null && !shared && out.includes(seat) && !over) return 'Three mistakes: you are out';
  // The line through the digit does not say what to do about it.
  if (board.mistakes !== 'ask' && !over && last && (shared || last.seat === seat) && last.notes.some((note) => note.kind === 'wrong')) return 'Not that digit: tap another, or Undo';
  if (board.mistakes === 'ask') {
    if (last?.notes.some((note) => note.kind === 'right')) return 'All right so far';
    if (board.wrong.length) return board.wrong.length === 1 ? 'One digit is wrong' : `${board.wrong.length} digits are wrong`;
    if (!board.cells.includes(0)) return 'Full, but something is wrong';
  }
  return progress[shared ? 0 : (seat ?? 0)]!.done === 0 && !board.back ? 'Tap a cell, or a digit, to begin' : '';
}
/** What a hint speaks of, for a game that marks its own clues: none, one, or two together. */
export function hintClues({ hint }: NumberProps): { rule: string | null; by: number[] }[] {
  const why = hint && 'why' in hint ? hint.why : undefined;
  return why?.rule ? [why, ...(why.also ? [why.also] : [])] : [];
}

export interface NumberTableProps extends NumberProps {
  /** What it is, for those who listen: "Futoshiki board". */
  label: string;
  /** Cells across and down, with what is drawn between and round them. The board's own, if left out. */
  size?: readonly [number, number];
  /** Where a cell is, if not row by row: its top left corner, in cells. For the game's `pieces`, too. */
  where?(at: At): readonly [number, number];
  /** The part of a digit, `given-5` or `own-5` if left out: for a game whose digits can be other things, too. */
  face?(whose: 'given' | 'own', digit: number): string;
  /** Clues drawn as pieces beside the cells: signs, numbers at the edge. */
  pieces?: Piece[];
  /** SVG in cells, under the digits and over them: cages, lines. */
  below?: ComponentChildren;
  above?: ComponentChildren;
  /** The picture under it all, by its name in skin.json, and its frame in cells. */
  art?: string;
  frame?: number;
  /** What stands in a WALL, and its name. `chosen` is the cell to write in, for a clue that speaks of it. */
  wall?(at: number, chosen: number | null): { label: string; class?: string; content?: ComponentChildren } | null;
  /** A wall was tapped, or null when something else was. Without it walls do nothing. */
  onWall?(at: number | null): void;
  /** The chosen cell, each time it changes: for a game that shows more about it, such as its cage. */
  onChoose?(at: number | null): void;
  /** Laid over the board, such as what a tapped clue says. */
  children?: ComponentChildren;
}

/**
 * The board and the pad. A digit is the skin's part `given-5` or `own-5`, or
 * plain type where the skin has none. A cell has the class `cell`.
 */
export function NumberTable(props: NumberTableProps) {
  const { game, play, yourTurn, over, hint, last, seat, table, wall, onWall } = props;
  const { board, shared } = game;
  const { cols, top, areas, cells, givens, notes, wrong, mistakes, answer } = board;
  const rows = cells.length / cols;
  const kit = useKit();
  /** Over for this player, in a race maybe before it is for the others. */
  const done = !!over || (seat !== null && (game.done.includes(seat) || game.out.includes(seat)));
  /** The cell to write in, or the digit to write wherever a cell is tapped: one or the other. */
  const [at, setAt] = useState<number | null>(null);
  const [held, setHeld] = useState<number | null>(null);
  const [small, setSmall] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const choose = (cell: number | null, digit: number | null) => {
    // A finished board is seen as it is, with nothing lit.
    setAt(done ? null : cell);
    setHeld(done ? null : digit);
    onWall?.(null);
  };
  useEffect(() => {
    choose(null, null);
    setSmall(false);
  }, [table.round, done]);
  useEffect(() => {
    if (hint && 'at' in hint) choose(hint.at, null);
  }, [hint]);

  useEffect(() => props.onChoose?.(at), [at]);

  const isWall = (cell: number) => givens[cell]! < 0;
  /** Neither printed nor known to be right. */
  const free = (cell: number) => !givens[cell] && (!cells[cell] || mistakes === 'ask' || wrong.includes(cell));
  const write = (cell: number, digit: number, note = small) => {
    onWall?.(null);
    if (cells[cell] === digit) play({ do: 'clear', at: cell });
    else if (!note) play({ do: 'set', at: cell, digit });
    else if (cells[cell]) {
      kit.sound('refuse');
      kit.say('Notes go in empty cells.');
    } else play({ do: 'note', at: cell, digit });
  };
  const tapCell = (cell: number) => {
    if (isWall(cell)) {
      if (!onWall || !wall?.(cell, at)) return;
      kit.sound('tap');
      setAt(null);
      return onWall(cell);
    }
    if (held && yourTurn && (!cells[cell] || (cells[cell] === held && free(cell)))) return write(cell, held);
    kit.sound('tap');
    if (held && cells[cell]) return choose(null, cells[cell] === held ? null : cells[cell]!);
    choose(at === cell ? null : cell, null);
  };
  const tapDigit = (digit: number, note = small) => {
    if (at !== null && free(at)) return write(at, digit, note);
    kit.sound('tap');
    choose(null, held === digit ? null : digit);
  };
  const erasable = at !== null && free(at) && (cells[at]! > 0 || notes[at]! > 0);
  const erase = () => {
    if (erasable) play({ do: 'clear', at });
  };
  /** How often each digit comes, where every row has them all: then the pad counts them down. */
  const each = areas.every((area) => area.length === top) ? givens.filter((digit) => digit >= 0).length / top : 0;
  const left = (digit: number) => each - cells.filter((one, cell) => one === digit && !wrong.includes(cell)).length;
  const spent = (digit: number) => each > 0 && left(digit) <= 0 && mistakes !== 'ask';

  useKeys((event, command) => {
    const digit = Number(/^(?:Digit|Numpad)(\d)$/.exec(event.code)?.[1] ?? NaN);
    const key = event.key.toLowerCase();
    if (key.startsWith('arrow') && !command) {
      const start = at ?? cells.findIndex((_, cell) => !isWall(cell));
      const spot = root.current?.querySelector<HTMLElement>(`[data-at="${start}"]`);
      // The board goes on from the last cell tapped, not from what has the focus.
      if (!held) spot?.click();
      spot?.focus();
      choose(start, null);
    } else if (key === 'escape') choose(null, null);
    else if (!yourTurn) return false;
    else if (key === 'z') board.back && play({ do: 'back' });
    else if (command) return false;
    else if (key === 'n') setSmall(!small);
    else if (key === 'backspace' || key === 'delete' || digit === 0) erase();
    else if (digit > 0 && digit <= top) spent(digit) || tapDigit(digit, small !== event.shiftKey);
    else return false;
    return true;
  });

  const lit = held ?? (at === null ? 0 : cells[at]!);
  const why: Why | undefined = hint && 'why' in hint ? hint.why : undefined;
  // A hint lights only what it speaks of.
  const near = why ? why.area : at === null ? [] : [...new Set(areas.filter((area) => area.includes(at)).flat())].filter((cell) => cell !== at);
  const mine = last !== null && (shared || last.seat === seat);
  const told = (kind: string) => (mine ? last.notes.filter((note) => note.kind === kind).map((note) => note.data as { at?: number; cells?: number[] } | undefined) : []);
  const finished = over?.reason === 'Solved' ? cells.flatMap((_, cell) => (isWall(cell) ? [] : [cell])) : told('score').flatMap((data) => data?.cells ?? []);
  const theirs = shared && last && last.seat !== seat && last.seat >= 0 ? told('place')[0]?.at : undefined;

  const where = props.where ?? ((cell: At) => [(cell as number) % cols, Math.floor((cell as number) / cols)] as const);
  const square = (cell: number, kind: string, inset: number) => {
    const [x, y] = where(cell);
    return <rect key={`${kind}${cell}`} class={kind} x={x + inset} y={y + inset} width={1 - 2 * inset} height={1 - 2 * inset} rx={0.1} />;
  };
  const digits = Array.from({ length: top }, (_, n) => n + 1);
  const face = (whose: 'given' | 'own', digit: number): { part?: string; text?: number } => {
    const part = props.face?.(whose, digit) ?? `${whose}-${digit}`;
    return kit.skin.parts[part] ? { part } : { text: digit };
  };
  const [across, down] = props.size ?? [cols, rows];
  const keys = top <= 4 ? 2 : top <= 6 || top === 9 ? 3 : 4;

  return (
    <div
      class={`number-table${down > across * 1.15 ? ' tall' : ''}`} ref={root}
      style={{ '--n': top, '--keys': keys, '--key-rows': Math.ceil(top / keys), '--shape': across / down, '--small': top <= 4 ? 2 : 3 }}
      onFocusIn={(event) => {
        // The arrows move the focus, and the chosen cell goes with it. A tap chooses by itself.
        const cell = event.target as HTMLElement;
        if (cell.dataset.at && cell.matches(':focus-visible')) choose(isWall(Number(cell.dataset.at)) ? null : Number(cell.dataset.at), null);
      }}
    >
      <div class="number-board">
        <Board
          label={props.label} cols={across} rows={down} art={props.art} frame={props.frame} cells={cells.map((_, cell) => cell)} where={where}
          onTap={(cell) => tapCell(cell as number)} can={(cell) => yourTurn && (!isWall(cell as number) || (!!onWall && !!wall?.(cell as number, at)))}
          pieces={[
            ...(props.pieces ?? []),
            ...cells.flatMap((digit, cell): Piece[] => {
              const shown = digit || (answer?.[cell] ?? 0);
              const name = givens[cell] ? 'given' : 'own';
              return shown > 0 ? [{ at: cell, id: `${cell}-${shown}`, ...face(name, shown), class: `${name} ${!digit ? 'missed' : wrong.includes(cell) ? 'wrong' : ''}` }] : [];
            }),
          ]}
          under={props.below}
          over={
            <>
              {props.above}
              <g class="lit">
                {lit > 0 && cells.flatMap((digit, cell) => (digit === lit ? [square(cell, 'same', 0.06)] : []))}
                {[...new Set(hintClues(props).flatMap(({ by }) => by))].filter((cell) => cell !== at).map((cell) => square(cell, 'by', 0.1))}
                {theirs !== undefined && square(theirs, 'theirs', 0.05)}
                {at !== null && square(at, 'chosen', 0.045)}
                {wrong.map((cell) => {
                  const [x, y] = where(cell);
                  return <path key={`x${cell}`} class="strike" d={`M${x + 0.16} ${y + 0.8}L${x + 0.84} ${y + 0.2}`} />;
                })}
              </g>
            </>
          }
          spot={(place) => {
            const cell = place as number;
            if (isWall(cell)) {
              const look = wall?.(cell, at);
              return { ...look, label: look?.label ?? 'no cell', class: `wall ${look?.class ?? ''}` };
            }
            const noted = digits.filter((digit) => notes[cell]! & (1 << (digit - 1)));
            const turn = finished.indexOf(cell);
            const holds = cells[cell] ? `${cells[cell]}${givens[cell] ? ', printed' : ''}${wrong.includes(cell) ? ', wrong' : ''}` : noted.length ? `notes ${noted.join(' ')}` : 'empty';
            return {
              label: `${placeName(givens, cols, cell)}, ${holds}${at === cell ? ', chosen' : ''}`,
              class: `cell${givens[cell] ? ' printed' : ''}`,
              content: (
                <>
                  {near.includes(cell) && <i class="tint near" />}
                  {lit > 0 && cells[cell] === lit && <i class="tint same" />}
                  {cell === at && hint && 'at' in hint && hint.at === at && <i class="tint hinted" />}
                  {turn >= 0 && <i key={`finished${last?.n}`} class="tint finished" style={{ '--late': over ? (cell % cols) + Math.floor(cell / cols) : turn }} />}
                  {!cells[cell] && noted.length > 0 && (
                    <span class="notes">{digits.map((digit) => <i key={digit} class={digit === lit ? 'on' : ''}>{noted.includes(digit) ? digit : ''}</i>)}</span>
                  )}
                </>
              ),
            };
          }}
        />
        {props.children}
      </div>
      {/* A press here leaves the focus where it is, so that the arrows go on from the chosen cell. */}
      <div class={`pad${small ? ' small' : ''}`} onMouseDown={(event) => event.preventDefault()}>
        <div class="tools">
          <Tool sign="back" text="Undo" can={yourTurn && board.back} onTap={() => play({ do: 'back' })} />
          <Tool sign="all" text="All notes" can={yourTurn && cells.includes(0)} onTap={() => play({ do: 'notes' })} />
          {mistakes === 'ask' && <Tool sign="check" text="Check" can={yourTurn && cells.some((digit, cell) => digit !== givens[cell])} onTap={() => play({ do: 'check' })} />}
        </div>
        <div class="digits">
          {digits.map((digit) => {
            const can = yourTurn && !spent(digit);
            const noted = small && at !== null && (notes[at]! & (1 << (digit - 1))) > 0;
            const { part, text } = face('own', digit);
            return (
              <button
                key={digit} type="button" class="digit" data-can={can || undefined} disabled={!can} aria-pressed={held === digit || noted}
                aria-label={each ? `${digit}, ${Math.max(0, left(digit))} left` : String(digit)} onClick={() => tapDigit(digit)}
              >
                {part ? <Part name={part} /> : <b>{text}</b>}
                {each > 0 && <small>{left(digit) > 0 ? left(digit) : '✓'}</small>}
              </button>
            );
          })}
        </div>
        <div class="tools">
          <Tool sign="notes" text={small ? 'Notes on' : 'Notes'} can={yourTurn} on={small} onTap={() => setSmall(!small)} />
          <Tool sign="erase" text="Erase" can={yourTurn && erasable} onTap={erase} />
        </div>
      </div>
    </div>
  );
}
