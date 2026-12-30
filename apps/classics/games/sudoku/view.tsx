import { useEffect, useRef, useState } from 'preact/hooks';
import { Board, defineView, Part, useKit, useQueue, type PlayProps } from '../../kit/web/index.ts';
import type { PuzzleView } from '../../kit/rules/index.ts';
import type { Action, Sheet, Why } from './rules.ts';

type Props = PlayProps<PuzzleView<Sheet>, Action>;

/** The edge of the board picture round the cells, as a part of the board's width. */
const EDGE = 0.03;
const SIGNS = {
  back: 'M9 7L4 12l5 5M4 12h10a5 5 0 010 10h-3',
  notes: 'M4 20l1.200-4.200L16.500 4.500a2.100 2.100 0 013 3L8.200 18.800 4 20zM14.500 6.500l3 3',
  erase: 'M8.500 19.500H20M5 14.500l8.500-8.500a2 2 0 012.800 0l3.200 3.200a2 2 0 010 2.800L12 19.500H8.800L5 15.900a1 1 0 010-1.400zM9.500 10l5.500 5.500',
  all: 'M4 4h16v16H4zM8 8h.01M12 8h.01M16 8h.01M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01',
  check: 'M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l4.500 4.500M8.300 11.200l2 2 3.700-4.200',
};

/** The cells that may not hold the same digit as this one. */
function sharers({ size, boxes, extras }: Sheet, at: number): number[] {
  const row = Math.floor(at / size);
  return boxes.flatMap((box, one) =>
    one !== at && (Math.floor(one / size) === row || one % size === at % size || box === boxes[at] || extras.some((area) => area.includes(at) && area.includes(one))) ? [one] : [],
  );
}

function View({ game, play: send, yourTurn, over, hint, last, seat, table }: Props) {
  const { board, shared, out } = game;
  const { size, cells, givens, notes, wrong, mistakes, answer } = board;
  const kit = useKit();
  /** The cell to write in, or the digit to write wherever a cell is tapped: one or the other. */
  const [at, setAt] = useState<number | null>(null);
  const [held, setHeld] = useState<number | null>(null);
  const [small, setSmall] = useState(false);
  /** That a digit can be held is said once. */
  const told = useRef(false);
  const root = useRef<HTMLDivElement>(null);
  /** Over, for everyone or for you. */
  const ended = over !== null || (seat !== null && out.includes(seat));
  // Then there is nothing left to choose, and the whole board is there to look at.
  useEffect(() => {
    setAt(null);
    setHeld(null);
    setSmall(false);
  }, [table.round, ended]);
  useEffect(() => {
    if (!hint || !('at' in hint)) return;
    setAt(hint.at);
    setHeld(null);
  }, [hint]);

  // Quick fingers and keys wait in line, or a digit would be lost.
  const play = useQueue(send);

  /** Neither printed nor known to be right. */
  const free = (cell: number) => !givens[cell] && (!cells[cell] || mistakes === 'ask' || wrong.includes(cell));
  const write = (cell: number, digit: number, note = small) => {
    if (cells[cell] === digit) play({ do: 'clear', at: cell });
    else if (!note) play({ do: 'set', at: cell, digit });
    else if (cells[cell]) kit.sound('refuse');
    else play({ do: 'note', at: cell, digit });
  };
  const left = (digit: number) => size - cells.filter((one, cell) => one === digit && !wrong.includes(cell)).length;
  const spent = (digit: number) => left(digit) <= 0 && mistakes !== 'ask';
  const tapCell = (cell: number) => {
    // The last one of a digit is written: the next cell is only chosen, or it would be a mistake.
    if (held && !spent(held) && yourTurn && (!cells[cell] || (cells[cell] === held && free(cell)))) return write(cell, held);
    kit.sound('tap');
    if (held && cells[cell]) return setHeld(cells[cell] === held ? null : cells[cell]!);
    setHeld(null);
    setAt(at === cell ? null : cell);
  };
  const tapDigit = (digit: number, note = small) => {
    if (at !== null && free(at)) return write(at, digit, note);
    kit.sound('tap');
    setAt(null);
    setHeld(held === digit ? null : digit);
    if (told.current) return;
    told.current = true;
    kit.say(`Now tap where ${digit} goes`);
  };
  const erasable = at !== null && free(at) && (cells[at]! > 0 || notes[at]! > 0);
  const erase = () => erasable && play({ do: 'clear', at: at! });
  const mayBack = seat !== null && board.back.includes(seat);

  const press = useRef<(event: KeyboardEvent) => void>(() => {});
  press.current = (event) => {
    if (event.defaultPrevented || event.altKey || document.querySelector('.sheet')) return;
    const digit = Number(/^(?:Digit|Numpad)(\d)$/.exec(event.code)?.[1] ?? NaN);
    const command = event.ctrlKey || event.metaKey;
    if (event.key.startsWith('Arrow') && !command) root.current?.querySelector<HTMLElement>(`[data-at="${at ?? 0}"]`)?.focus();
    else if (!yourTurn) return;
    else if (event.key.toLowerCase() === 'z') mayBack && play({ do: 'back' });
    else if (command) return;
    else if (event.key.toLowerCase() === 'n') setSmall(!small);
    else if (event.key === 'Backspace' || event.key === 'Delete' || digit === 0) erase();
    else if (digit > 0 && digit <= size) spent(digit) || tapDigit(digit, small !== event.shiftKey);
    else if (event.key === 'Escape') {
      setAt(null);
      setHeld(null);
    } else return;
    event.preventDefault();
  };
  useEffect(() => {
    const on = (event: KeyboardEvent) => press.current(event);
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, []);

  const why = hint && 'why' in hint ? hint.why : undefined;
  // For a hint, those that keep its digit out of the other places.
  const lit = held ?? (why && 'digit' in hint! && why.kind !== 'cell' ? hint.digit : at === null ? 0 : cells[at]!);
  // A hint lights only what it speaks of.
  const near = at === null || why?.area.length ? [] : sharers(board, at);
  const mine = last !== null && (shared || last.seat === seat);
  const heard = (kind: string) => (mine ? last.notes.filter((note) => note.kind === kind).map((note) => note.data as { at?: number; cells?: number[] } | undefined) : []);
  const solved = answer !== null && cells.every((digit, cell) => digit === answer[cell]);
  const finished = solved ? cells.map((_, cell) => cell) : heard('score').flatMap((data) => data?.cells ?? []);
  const theirs = shared && last && last.seat !== seat && last.seat >= 0 ? heard('place')[0]?.at : undefined;

  // Light on paper leaves the ink as dark as it was. On a dark board, or on tiles, it lies over all.
  const bright = Number.parseInt(kit.skin.colors.board!.slice(3, 5), 16) > 127;
  const xy = (cell: number) => ({ x: cell % size, y: Math.floor(cell / size) });
  const square = (cell: number, kind: string, inset = 0) => {
    const { x, y } = xy(cell);
    return <rect key={`${kind}${cell}`} class={kind} x={x + inset} y={y + inset} width={1 - 2 * inset} height={1 - 2 * inset} rx={inset ? 0.1 : 0} />;
  };
  // Lines are pictures too: one of a thin line and one of a thick, laid across the board and down it.
  const corner = board.boxes.lastIndexOf(0);
  const line = (part: 'line' | 'wall', n: number, down: boolean) => {
    const thick = size * (part === 'line' ? 0.012 : 0.022);
    // So far over the end that two of them close a corner.
    const over = part === 'wall' ? thick * 0.3 : 0;
    return <image key={`${part}${n}${down}`} href={kit.skin.parts[part]?.url} x={(down ? -size : 0) - over} y={n - thick / 2} width={size + 2 * over} height={thick} preserveAspectRatio="none" transform={down ? 'rotate(-90)' : undefined} />;
  };
  const upTo = Array.from({ length: size + 1 }, (_, n) => n);
  const lines = [false, true].flatMap((down) => upTo.map((n) => ({ n, down, part: n % ((down ? corner % size : Math.floor(corner / size)) + 1) ? ('line' as const) : ('wall' as const) })));

  return (
    <div
      class={`sudoku${bright ? ' bright' : ''}`} ref={root} style={{ '--n': size, '--rows': size === 4 ? 2 : size / 3, '--cols': size === 4 ? 2 : 3 }}
      onFocusIn={(event) => {
        // The arrows move the focus, and the chosen cell goes with it. A tap chooses by itself.
        const cell = event.target as HTMLElement;
        if (!cell.dataset.at || !cell.matches(':focus-visible')) return;
        setAt(Number(cell.dataset.at));
        setHeld(null);
      }}
    >
      <Board
        label="Sudoku board" cols={size} rows={size} art="board" frame={(size * EDGE) / (1 - 2 * EDGE)} onTap={(cell) => tapCell(cell as number)} can={() => yourTurn}
        pieces={cells.flatMap((digit, cell) => {
          const shown = digit || (answer?.[cell] ?? 0);
          return shown ? [{ at: cell, id: `${cell}-${shown}`, part: `${givens[cell] ? 'given' : 'own'}-${shown}`, class: digit ? (wrong.includes(cell) ? 'wrong' : '') : 'missed' }] : [];
        })}
        marks={[...new Set(board.extras.flat())].map((cell) => ({ at: cell, kind: 'extra' }))}
        under={
          <>
            {lines.filter(({ part }) => part === 'line').map(({ n, down }) => line('line', n, down))}
            {lines.filter(({ part }) => part === 'wall').map(({ n, down }) => line('wall', n, down))}
          </>
        }
        over={
          <g class="lit">
            {near.map((cell) => square(cell, 'near'))}
            {why?.area.map((cell) => square(cell, 'near'))}
            {lit > 0 && cells.flatMap((digit, cell) => (digit === lit ? [square(cell, 'same', 0.06)] : []))}
            {why?.by.map((cell) => square(cell, 'by', 0.1))}
            {theirs !== undefined && square(theirs, 'theirs', 0.05)}
            {at !== null && square(at, `chosen${hint && 'at' in hint && hint.at === at ? ' hinted' : ''}`, 0.025)}
            {wrong.map((cell) => {
              const { x, y } = xy(cell);
              return <path key={`x${cell}`} class="strike" d={`M${x + 0.16} ${y + 0.8}L${x + 0.84} ${y + 0.2}`} />;
            })}
            {finished.length > 0 && <g key={last?.n}>{finished.map((cell, n) => <g key={n} style={{ '--late': over ? xy(cell).x + xy(cell).y : n % size }}>{square(cell, 'finished')}</g>)}</g>}
          </g>
        }
        spot={(place) => {
          const cell = place as number;
          const { x, y } = xy(cell);
          const digits = upTo.slice(1).filter((digit) => notes[cell]! & (1 << (digit - 1)));
          const label = [`row ${y + 1}, column ${x + 1}`, cells[cell] ? `${cells[cell]}${givens[cell] ? ', printed' : ''}${wrong.includes(cell) ? ', wrong' : ''}` : digits.length ? `notes ${digits.join(' ')}` : 'empty', at === cell ? 'chosen' : ''];
          return {
            label: label.filter(Boolean).join(', '),
            content: !cells[cell] && digits.length > 0 && (
              <span class="notes">
                {upTo.slice(1).map((digit) => digits.includes(digit) ? <i key={digit} class={digit === lit ? 'on' : ''}>{digit}</i> : <i key={digit} />)}
              </span>
            ),
          };
        }}
      />
      {/* A press here leaves the focus where it is, so that the arrows go on from the chosen cell. */}
      <div class={`pad${small ? ' small' : ''}`} onMouseDown={(event) => event.preventDefault()}>
        <div class="tools">
          <Tool sign="back" text="Undo" can={yourTurn && mayBack} onTap={() => play({ do: 'back' })} />
          <Tool sign="all" text="All notes" can={yourTurn && cells.includes(0)} onTap={() => play({ do: 'notes' })} />
          {mistakes === 'ask' && <Tool sign="check" text="Check" can={yourTurn && cells.some((digit, cell) => digit !== givens[cell])} onTap={() => play({ do: 'check' })} />}
        </div>
        <div class="digits">
          {upTo.slice(1).map((digit) => {
            const can = yourTurn && !spent(digit);
            const inCell = small && at !== null && (notes[at]! & (1 << (digit - 1))) > 0;
            return (
              <button
                key={digit} type="button" class="digit" data-can={can || undefined} disabled={!can} aria-pressed={held === digit || inCell}
                aria-label={`${digit}, ${Math.max(0, left(digit))} left`} onClick={() => tapDigit(digit)}
              >
                <Part name={`own-${digit}`} />
                <small>{left(digit) > 0 ? left(digit) : '✓'}</small>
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

function Tool({ sign, text, can, on, onTap }: { sign: keyof typeof SIGNS; text: string; can: boolean; on?: boolean; onTap(): void }) {
  return (
    <button type="button" class="tool" data-can={can || undefined} disabled={!can} aria-pressed={on} onClick={onTap}>
      <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={SIGNS[sign]} /></svg>
      <span>{text}</span>
    </button>
  );
}

// ---------- words ----------

const SEEN = { locked: 'cells leave', pair: 'pair leaves', triple: 'three leave', cross: 'cross leaves', wing: 'three leave', chain: 'chain leaves' };
function reason({ kind, last, rule, more }: Why, digit: number): string {
  if (kind === 'wrong') return 'This digit is wrong';
  if (rule && more) return `After a few steps the marked ${SEEN[rule]} ${digit} here`;
  if (rule) return `The marked ${SEEN[rule]} one ${kind === 'cell' ? 'digit here' : `place for ${digit}`}`;
  if (kind === 'cell') return 'Only one digit still fits here';
  return last ? `The last cell of this ${kind}` : `${digit} has one place left in this ${kind}`;
}

/** Why a digit is wrong, where the board shows it. */
function clash(board: Sheet, at: number): string {
  const { size, cells, boxes, extra } = board;
  const digit = cells[at]!;
  const one = `${digit === 8 ? 'an' : 'a'} ${digit}`;
  const other = sharers(board, at).find((cell) => cells[cell] === digit && !board.wrong.includes(cell));
  if (other === undefined) return `${one[0]!.toUpperCase()}${one.slice(1)} does not go there`;
  const area = Math.floor(other / size) === Math.floor(at / size) ? 'row' : other % size === at % size ? 'column' : boxes[other] === boxes[at] ? 'box' : extra === 'diagonals' ? 'diagonal' : 'window';
  return `There is ${one} in this ${area} already`;
}

function status({ game, hint, last, seat, over }: Props): string {
  const { board, shared, progress, out } = game;
  if (hint && 'why' in hint && hint.why) return reason(hint.why, 'digit' in hint ? hint.digit : 0);
  if (seat !== null && !shared && out.includes(seat) && !over) return 'Three mistakes: you are out';
  if (board.mistakes === 'ask') {
    if (last?.notes.some((note) => note.kind === 'right')) return 'All right so far';
    if (board.wrong.length) return board.wrong.length === 1 ? 'One digit is wrong' : `${board.wrong.length} digits are wrong`;
    if (!board.cells.includes(0)) return 'Full, but something is wrong';
  } else if (board.wrong.length && !over) {
    const made = last?.seat === seat ? (last.notes.find((note) => note.kind === 'wrong')?.data as { at: number } | undefined) : undefined;
    return made || board.wrong.length === 1 ? clash(board, made?.at ?? board.wrong[0]!) : `${board.wrong.length} digits are wrong`;
  }
  const { done } = progress[shared ? 0 : (seat ?? 0)]!;
  return done === 0 && !board.back.length ? 'Tap a cell, then a digit' : '';
}

/** How far along each is, or all together. With three and out, the mistakes too. */
function Extra({ game, of, side }: Props & { of: number }) {
  const { progress, shared, out, board } = game;
  const { done, of: all } = progress[of]!;
  return (
    <>
      {progress.length > 1 && (!shared || of === side) && (
        <>
          <span class="along" aria-hidden="true"><i style={{ width: `${(100 * done) / all}%` }} /></span>
          <span class="count-of">{out.includes(of) ? 'out' : `${done} of ${all}`}</span>
        </>
      )}
      {board.mistakes === 'three' && (shared || of === side) && (
        <>
          {progress.length === 1 && <span>Mistakes</span>}
          <span class="slips" role="img" aria-label={`${board.slips} of 3 mistakes`}>{[0, 1, 2].map((n) => <i key={n}>{n < board.slips && '✕'}</i>)}</span>
        </>
      )}
    </>
  );
}

export default defineView<PuzzleView<Sheet>, Action>({ View, Extra, status, hint: true, timed: true });
