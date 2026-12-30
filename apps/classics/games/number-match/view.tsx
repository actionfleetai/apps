import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Button, defineView, Icon, Part, still, useKit, type PlayProps } from '../../kit/web/index.ts';
import type { PuzzleView } from '../../kit/rules/index.ts';
import type { Action, Sheet } from './rules.ts';

type Props = PlayProps<PuzzleView<Sheet>, Action>;
type Two = { a: number; b: number };

/** The picture of the bare sheet is so many cells wide and high, and is laid again below. */
const TILE = 9;
/** Digits that go together: these are all struck out together or not at all. */
const FAMILIES = [[1, 9], [2, 8], [3, 7], [4, 6], [5]];
/** Rows on a sheet, as in rules.ts. */
const LONGEST = 50;
/** What a digit left counts, as in rules.ts; a writing counts 1. */
const EACH = 100;

const goTogether = (one: number, two: number) => one === two || one + two === 10;
const countOf = (cells: number[], digits: number[]) => cells.filter((digit) => digits.includes(digit)).length;
const leftOf = (cells: number[]) => cells.filter((digit) => digit > 0).length;
const WORDS = ['', 'ones', 'twos', 'threes', 'fours', 'fives', 'sixes', 'sevens', 'eights', 'nines'];
const pairText = (one: number, two: number) => (one === two ? `Two ${WORDS[one]}` : `${one} and ${two} make ten`);

/** A row that is all struck out folds away. On a slant it is still in between, and stays. */
const folds = ({ cells, cols, diagonals }: Sheet, row: number) =>
  !diagonals && (row + 1) * cols <= cells.length && cells.slice(row * cols, (row + 1) * cols).every((digit) => digit < 0);

/** Why two digits that go together may not be struck, and which digits are to blame. */
function whyNot({ cells, cols, diagonals }: Sheet, { a, b }: Two): { text: string; at: number[] } {
  const down = Math.floor(b / cols) - Math.floor(a / cols);
  const over = (b % cols) - (a % cols);
  const slant = Math.abs(over) === down;
  if (down && over && !(slant && diagonals)) return { text: slant ? 'Corner to corner does not count here' : 'Those two are not next to each other', at: [a, b] };
  const step = down ? cols + Math.sign(over) : 1;
  const at: number[] = [];
  for (let on = a + step; on < b; on += step) if (cells[on]! > 0) at.push(on);
  return { text: at.length === 1 ? `The ${cells[at[0]!]} between them is in the way` : 'The digits between them are in the way', at };
}

/** How two digits see each other: straight, or along the writing. */
function wayOf({ cells, cols, diagonals }: Sheet, { a, b }: Two): 'straight' | 'along' {
  const down = Math.floor(b / cols) - Math.floor(a / cols);
  const over = (b % cols) - (a % cols);
  if (!down || !(over === 0 || (diagonals && Math.abs(over) === down))) return 'along';
  for (let at = a + cols + Math.sign(over); at < b; at += cols + Math.sign(over)) if (cells[at]! > 0) return 'along';
  return 'straight';
}

function View({ game, moves, play, yourTurn, over, hint, last, seat, table }: Props) {
  const { board, shared } = game;
  const { cells, cols, from, most } = board;
  const kit = useKit();
  const [picked, setPicked] = useState<number | null>(null);
  /** The digit the arrow keys are on. */
  const [here, setHere] = useState(0);
  /** A word over the sheet, the digits it is about, and what it asks for a second tap on: the question goes when the word does. */
  const [said, setSaid] = useState<{ text: string; at: number[]; n: number; ask?: 'write' | 'stop' } | null>(null);
  const sure = said?.ask;
  const [more, setMore] = useState({ up: false, down: false });
  const [trace, setTrace] = useState<{ lines: string[]; kind: 'struck' | 'hint'; n: number } | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  /** Whether the sheet is played by keys: a digit that is struck out takes the focus with it. */
  const keyed = useRef(false);

  const say = (text: string, at: number[], ask?: 'write' | 'stop') => setSaid({ text, at, n: (said?.n ?? 0) + 1, ask });
  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(null), 3200);
    return () => clearTimeout(timer);
  }, [said]);

  const cellAt = (at: number) => scroll.current?.querySelector<HTMLElement>(`[data-at="${at}"]`) ?? null;
  /** How far down the whole sheet a digit stands: it is placed in its row, and the row in the sheet. */
  const downTo = (el: HTMLElement) => el.parentElement!.offsetTop + el.offsetTop;
  const look = () => {
    const box = scroll.current;
    if (box) setMore({ up: box.scrollTop > 6, down: box.scrollTop + box.clientHeight < box.scrollHeight - 6 });
  };
  /** Brings what lies between these two into sight: the later one, if both do not fit. */
  const show = (first: HTMLElement | null, end: HTMLElement | null) => {
    const box = scroll.current;
    if (!box || !first || !end) return;
    const top = downTo(first) - first.offsetHeight / 2;
    const foot = downTo(end) + end.offsetHeight * 1.5;
    if (top >= box.scrollTop && foot <= box.scrollTop + box.clientHeight) return;
    box.scrollTo({ top: foot - top > box.clientHeight ? foot - box.clientHeight : (top + foot - box.clientHeight) / 2, behavior: still() ? 'auto' : 'smooth' });
  };
  /** The way from one digit to the other, as it is read: down, on a slant, or along the writing. */
  const between = (two: Two): string[] => {
    const [one, other] = [cellAt(two.a), cellAt(two.b)];
    if (!one || !other) return [];
    const half = one.offsetWidth / 2;
    const middle = (el: HTMLElement) => [el.offsetLeft + half, downTo(el) + half] as const;
    const [x, y] = middle(one);
    const [u, v] = middle(other);
    if (y === v || wayOf(board, two) === 'straight') return [`M${x} ${y}L${u} ${v}`];
    return [`M${x} ${y}H${cols * half * 2}`, `M0 ${v}H${u}`];
  };

  const mine = last !== null && (shared || last.seat === seat);
  const told = <T,>(kind: string) => (mine ? (last.notes.find((note) => note.kind === kind)?.data as T | undefined) : undefined);
  const struck = told<Two>('capture');
  const fresh = told<{ from: number }>('deal');
  const hinted = hint?.do === 'strike' ? hint : null;
  const round = useRef(table.round);
  // By what is on the sheet and not by `table.n`: in a race that counts the others' moves, which take nothing from you.
  // On a shared sheet a choice outlasts what someone else does, unless it is about a digit they struck, or they wrote again.
  useEffect(() => {
    const theirs = yourTurn && round.current === table.round && last?.seat !== seat;
    const open = (at: number) => cells[at]! > 0;
    round.current = table.round;
    setPicked((at) => (theirs && at !== null && open(at) ? at : null));
    setSaid((one) => (theirs && !fresh && one?.at.every(open) ? one : null));
  }, [cells.join(), yourTurn, table.round]);
  useLayoutEffect(() => {
    setTrace(struck ? { lines: between(struck), kind: 'struck', n: last!.n } : null);
  }, [last?.n]);
  useLayoutEffect(() => {
    if (!hinted) return setTrace((one) => (one?.kind === 'hint' ? null : one));
    setPicked(null);
    setSaid(null);
    setTrace({ lines: between(hinted), kind: 'hint', n: 0 });
    show(cellAt(hinted.a), cellAt(hinted.b));
  }, [hint]);
  useLayoutEffect(() => {
    if (fresh) show(cellAt(fresh.from), cellAt(cells.length - 1));
    look();
  }, [last?.n, cells.length]);
  useEffect(() => {
    const watch = new ResizeObserver(look);
    watch.observe(scroll.current!);
    return () => watch.disconnect();
  }, []);

  /** Tab comes to one digit only, and the arrows go on from there. */
  const after = cells.findIndex((digit, at) => at >= here && digit > 0);
  const home = after < 0 ? cells.findIndex((digit) => digit > 0) : after;
  useEffect(() => {
    if (keyed.current && yourTurn && document.activeElement === document.body) cellAt(home)?.focus();
  }, [last?.n, yourTurn]);

  const strikes = moves?.filter((one) => one.do === 'strike') ?? [];
  const mayWrite = moves?.some((one) => one.do === 'write') ?? false;
  const stuck = yourTurn && !strikes.length;
  const left = leftOf(cells);
  const wrote = from.length - 1;
  const finished = seat !== null && (game.done.includes(seat) || game.out.includes(seat));

  const tap = (at: number) => {
    setHere(at);
    if (picked === null || picked === at) {
      kit.sound('tap');
      setSaid(null);
      return setPicked(picked === at ? null : at);
    }
    const [a, b] = [Math.min(picked, at), Math.max(picked, at)];
    const move = strikes.find((one) => one.a === a && one.b === b);
    if (move) return void play(move);
    const [one, two] = [cells[picked]!, cells[at]!];
    kit.sound('refuse');
    const no = goTogether(one, two) ? whyNot(board, { a, b }) : { text: `${one} and ${two} make ${one + two}, not ten`, at: [picked, at] };
    say(no.text, no.at);
    setPicked(at);
  };
  const write = () => {
    if (!mayWrite) return;
    if (strikes.length && sure !== 'write') {
      kit.sound('tap');
      return say('A pair is left. Tap again to write anyway', [], 'write');
    }
    void play({ do: 'write' });
  };
  /** It ends the sheet for good, and stands right beside the other button. */
  const stop = () => {
    if (mayWrite && sure !== 'stop') {
      kit.sound('tap');
      return say('This ends your sheet. Tap again to stop', [], 'stop');
    }
    void play({ do: 'stop' });
  };
  const keys = (event: KeyboardEvent) => {
    keyed.current = true;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[event.key];
    if (event.key.toLowerCase() === 'w' && !event.ctrlKey && !event.metaKey) write();
    else if (event.key === 'Escape') setPicked(null);
    else if (step) {
      let at = home + step;
      while (at >= 0 && at < cells.length && cells[at]! < 0) at += step;
      if (at >= 0 && at < cells.length) {
        setHere(at);
        cellAt(at)?.focus();
      }
    } else return;
    event.preventDefault();
  };

  const why = mayWrite ? `${left} more ${left === 1 ? 'digit' : 'digits'}${most ? `, ${most - wrote === 1 ? 'last time' : `${most - wrote} times left`}` : ''}` : most && wrote >= most ? 'none left' : cells.length + left > cols * LONGEST ? 'the sheet is full' : '';
  const paper = (row: number) => ({ backgroundImage: `url("${kit.skin.parts.sheet?.url}")`, backgroundPositionY: `calc(var(--cell) * ${-(row % TILE)})` });
  const rows = Array.from({ length: Math.ceil(cells.length / cols) }, (_, row) => row);

  return (
    <div class="take" data-skin={kit.skin.id} style={{ '--cols': cols }}>
      <div class="pad" data-up={more.up || undefined} data-down={more.down || undefined} style={{ borderImageSource: `url("${kit.skin.parts.frame?.url}")` }}>
        <div class="scroll" ref={scroll} role="grid" aria-label="The sheet" onScroll={look} onKeyDown={keys} onPointerDown={() => (keyed.current = false)}>
          {rows.map((row) => {
            const folded = folds(board, row);
            return (
              <div key={row} class="row" role="row" data-folded={folded || undefined} style={paper(row)}>
                {cells.slice(row * cols, (row + 1) * cols).map((digit, col) => {
                  const at = row * cols + col;
                  const now = struck && (struck.a === at || struck.b === at);
                  const isNew = fresh && at >= fresh.from;
                  const cell = {
                    'data-at': at, style: { '--tilt': `${(((at * 37) % 7) - 3) * 0.5}deg`, '--late': isNew ? `${Math.round(((at - fresh.from) * 900) / Math.max(18, cells.length - fresh.from))}ms` : '0ms' },
                  };
                  if (digit < 0) {
                    return (
                      <span key={col} class={`digit struck${now ? ' now' : ''}`} role="gridcell" aria-label={`${-digit}, struck`} {...cell}>
                        {now && <Part name={`digit-${-digit}`} class="was" />}
                        {(!folded || now) && <Part name={`struck-${-digit}`} class="line" />}
                      </span>
                    );
                  }
                  const chosen = picked === at || hinted?.a === at || hinted?.b === at;
                  return (
                    <button
                      key={col} type="button" class={`digit${isNew ? ' new' : ''}${said?.at.includes(at) ? ` no n${said.n % 2}` : ''}`} data-can={yourTurn || undefined} disabled={!yourTurn} aria-pressed={picked === at}
                      aria-label={`${digit}, row ${row + 1}, column ${col + 1}`} tabIndex={at === home ? 0 : -1} data-hint={(hinted && chosen) || undefined} onClick={() => tap(at)} {...cell}
                    >
                      <Part name={`digit-${digit}`} />
                      {chosen && <Part name="ring" class="ring" />}
                    </button>
                  );
                })}
              </div>
            );
          })}
          <div class="blank" style={paper(rows.length)} />
          {trace && <svg key={`${trace.kind}${trace.n}`} class={`trace ${trace.kind}`} aria-hidden="true">{trace.lines.map((d) => <path key={d} d={d} pathLength={1} />)}</svg>}
        </div>
        <p class="said" role="status" data-on={!!said || undefined}>{said?.text}</p>
      </div>
      <div class="desk">
        <ul class="families" aria-label="Digits left, by what goes together">
          {FAMILIES.map((family) => {
            const n = countOf(cells, family);
            return (
              <li key={family[0]} data-done={!n || undefined}>
                <span>{family.join(' · ')}</span>
                <b>{n || '✓'}</b>
              </li>
            );
          })}
        </ul>
        {!over && !finished && (
          <div class="acts">
            <button type="button" class={`act${(stuck && sure !== 'stop') || hint?.do === 'write' ? ' main' : ''}`} data-can={mayWrite || undefined} disabled={!mayWrite} data-sure={sure === 'write' || undefined} onClick={write}>
              <b>Write again</b>
              <small>{why}</small>
            </button>
            {stuck && (
              <button type="button" class={`act${mayWrite ? '' : ' main'}`} data-can data-sure={sure === 'stop' || undefined} onClick={stop}>
                <b>Stop here</b>
                <small>with {left} left</small>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function status({ game, moves, hint, over, yourTurn, table, seat, turn }: Props): string | null {
  const { board } = game;
  // Everyone plays at once, so whoever is done waits for the end, not for a turn.
  if (!over && !yourTurn && seat !== null && turn.length) return `Waiting for ${turn.length === 1 ? table.seats[turn[0]!]!.name : 'the others'} to finish`;
  if (over || !yourTurn) return null;
  if (hint?.do === 'strike') return pairText(board.cells[hint.a]!, board.cells[hint.b]!);
  if (hint) return hint.do === 'write' ? 'No pair left: write again' : 'Nothing better to be had: stop here';
  if (!moves?.some((one) => one.do === 'strike')) return moves?.some((one) => one.do === 'write') ? 'No pair left. Write again, or stop' : table.may.undo ? 'No pair left. Stop, or take back' : 'No pair left';
  return board.from.length === 1 && board.cells.every((digit) => digit > 0) ? 'Tap two neighbours, equal or making ten' : table.seats.length > 1 && !game.shared ? 'Clear your sheet' : '';
}

/** What is left on a sheet, and how often it was written again. */
function Extra({ game, of, side }: Props & { of: number }) {
  const { done, of: all, score } = game.progress[of]!;
  const left = all - done;
  const { most } = game.board;
  const wrote = (score ?? 0) - left * EACH;
  const race = game.progress.length > 1;
  if (race && game.out.includes(of)) return <span>stopped at {left}</span>;
  return (
    <>
      <span>{race && !left ? 'cleared' : `${left} left`}</span>
      <span class="wrote"><Icon name="brush" /><span class="heard">written again </span>{wrote}{most && of === side ? ` of ${most}` : ''}</span>
    </>
  );
}

/** A score in words: digits left come before how often it was written again. */
function points(score: number): string {
  const left = Math.floor(score / EACH), again = score % EACH;
  if (left) return `${left} left`;
  return again ? `Cleared, ${again} ${again === 1 ? 'refill' : 'refills'}` : 'Cleared, no refills';
}

export default defineView<PuzzleView<Sheet>, Action>({ View, Extra, status, points, hint: true, ends: 1300 });
