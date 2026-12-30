// The saying on a sheet, with its code under each letter, and a keyboard. The
// place that is chosen is the player's own; what is written comes from the game.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { defineView, Keyboard, Part, still, useKit, type PlayProps } from '../../kit/web/index.ts';
import type { PuzzleView } from '../../kit/rules/index.ts';
import { ENGLISH, nameOf } from './code.ts';
import { arrange, wordsOf, type Fit } from './fit.ts';
import type { Move, Seen } from './rules.ts';

type Props = PlayProps<PuzzleView<Seen>, Move>;

/** Every letter has hopped, and the seal is on the sheet: when it lands, and when all is seen, in ms. */
const SEAL = 950;
const ENDS = 3600;

/** What the player knows to be right. It cannot be changed, so nothing leads there. */
const settled = ({ found, given, wrong, shown }: Seen, code: number): boolean => given.includes(code) || (shown && !!found[code] && !wrong.includes(code));
const noted = (props: Props, ...kinds: string[]) => props.last?.notes.find((note) => kinds.includes(note.kind))?.data as { code: number; letter: string; from: number } | undefined;

/** The sheet unfolds by this much, in pixels, for whose words they are. Until then the letters have the room. */
const SIGNED = 38;

function useSize() {
  const on = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const look = () => {
      const { width, height: all } = on.current!.getBoundingClientRect();
      // Without what the desk gains when the sheet unfolds: the letters must stay where they are.
      const height = all - (on.current!.dataset.signed ? SIGNED : 0);
      setSize((was) => (was?.width === width && was.height === height ? was : { width, height }));
    };
    look();
    const watch = new ResizeObserver(look);
    watch.observe(on.current!);
    return () => watch.disconnect();
  }, []);
  return [on, size] as const;
}

function View(props: Props) {
  const { game, play, yourTurn, over, hint, last, seat, table } = props;
  const { board, shared } = game;
  const { cells, found, kind, wrong, given, answer, quote } = board;
  const kit = useKit();
  const [space, size] = useSize();
  const [counts, setCounts] = useState(false);
  const [at, setAt] = useState(-1);
  const solved = quote !== null && !wrong.length && cells.every((one) => typeof one === 'string' || found[one]);
  const words = useMemo(() => wordsOf(cells), [cells.join()]);
  const fit = size && arrange(words, size.width, size.height);

  /** The next place without a letter, or with a wrong one; round to the start again. Where it is when there is none. */
  const next = (from: number, back = false): number => {
    const open = cells.flatMap((one, n) => (typeof one === 'number' && !settled(board, one) && (back || !found[one] || wrong.includes(one)) ? [n] : []));
    if (back) return open.filter((n) => n < from).at(-1) ?? open.at(-1) ?? from;
    return open.find((n) => n > from) ?? open[0] ?? from;
  };
  // A new text: begin at its first empty place.
  useEffect(() => {
    setAt(next(-1));
    typed.current = [];
  }, [table.round, words]);
  const code = typeof cells[at] === 'number' ? (cells[at] as number) : -1;

  // ---------- typing ----------

  /** What was typed faster than it could be sent, one after another. */
  const typed = useRef<string[]>([]);
  const busy = useRef(false);
  const [, again] = useState(0);
  const mine = last !== null && last.seat === seat;
  /** The move after which `at` has gone on. A letter that is typed waits for it, or it would land on the last place. Not by `table.n`: in a race that counts what the others do, while `last` stays your own. */
  const [seen, setSeen] = useState(last?.n);
  useEffect(() => {
    if (seen === last?.n) return;
    if (mine && noted(props, 'letter')?.code === code) setAt(next(at));
    if (mine && noted(props, 'wrong')) typed.current = [];
    setSeen(last?.n);
  }, [last?.n]);
  useEffect(() => {
    if (busy.current || seen !== last?.n || !typed.current.length) return;
    const letter = typed.current.shift()!;
    if (!yourTurn || code < 0) return void (typed.current = []);
    if (letter && found[code] === letter) {
      setAt(next(at));
      return again(performance.now());
    }
    busy.current = true;
    void play({ code, letter }).then((taken) => {
      busy.current = false;
      if (!taken) typed.current = [];
      again(performance.now());
    });
  });
  const press = (key: string) => {
    if (key === 'Backspace') {
      if (code >= 0 && found[code] && !settled(board, code)) typed.current.push('');
      else setAt(next(at, true));
    } else typed.current.push(key);
    again(performance.now());
  };
  useEffect(() => {
    if (hint && hint.code !== code) setAt(cells.indexOf(hint.code));
  }, [hint]);

  /** On a small screen the counts lie over the keys. Whoever has chosen a place wants to type. */
  const uncover = () => {
    if (root.current?.querySelector('.counts') && getComputedStyle(root.current.querySelector('.keyboard')!).visibility === 'hidden') setCounts(false);
  };
  useEffect(() => {
    if (hint) uncover();
  }, [hint]);

  const root = useRef<HTMLDivElement>(null);
  const choose = (to: number) => {
    setAt(to);
    root.current?.querySelector<HTMLElement>(`[data-at="${to}"]`)?.focus({ preventScroll: true });
  };
  const keys = useRef<(event: KeyboardEvent) => void>(() => {});
  keys.current = (event) => {
    if (!yourTurn || !fit || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('.sheet')) return;
    // Space on a button of the page presses that button.
    const on = document.activeElement;
    if (event.key === ' ' && on instanceof HTMLButtonElement && !on.dataset.at) return;
    const to = { ArrowRight: () => fit.beside(at, 1), ArrowLeft: () => fit.beside(at, -1), ArrowDown: () => fit.above(at, 1), ArrowUp: () => fit.above(at, -1), ' ': () => next(at), Delete: () => at }[event.key];
    if (!to) return;
    event.preventDefault();
    if (event.key === 'Delete') press('Backspace');
    else choose(to());
  };
  useEffect(() => {
    const on = (event: KeyboardEvent) => keys.current(event);
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, []);

  // ---------- the end ----------

  const was = useRef(solved);
  useEffect(() => {
    if (solved && !was.current && !still()) {
      const timer = setTimeout(() => kit.sound('thud'), SEAL);
      was.current = solved;
      return () => clearTimeout(timer);
    }
    was.current = solved;
  }, [solved]);

  const url = (part: string) => `url("${new URL(kit.skin.parts[part]?.url ?? '', document.baseURI).href}")`;
  const place = last && (shared || mine) ? noted(props, 'letter', 'wrong') : undefined;
  const whole = last && (shared || mine) ? ((last.notes.find((note) => note.kind === 'score')?.data as { cells: number[] } | undefined)?.cells ?? []) : [];

  const cell = (one: number, n: number) => {
    const ghost = hint?.code === one && found[one] !== hint.letter ? hint.letter : '';
    const missed = !found[one] || wrong.includes(one) ? (answer?.[one] ?? '') : '';
    const letter = ghost || missed || found[one]!;
    const state = [
      one === code && yourTurn && (n === at ? 'chosen' : 'lit'), given.includes(one) && 'gift', ghost ? 'ghost' : missed ? 'missed' : wrong.includes(one) && 'slip',
      (place?.code === one || !last) && 'fresh', whole.includes(n) && 'whole',
    ];
    const says = `${nameOf(kind, one)}${letter ? `, ${letter}${wrong.includes(one) ? ', wrong' : given.includes(one) ? ', given' : ''}` : ', empty'}`;
    return (
      <button key={n} type="button" class={`cell ${state.filter(Boolean).join(' ')}`} style={{ '--n': n }} data-at={n} data-can={yourTurn || undefined} disabled={!yourTurn} tabIndex={n === at ? 0 : -1} aria-label={says} aria-pressed={n === at} onClick={() => { kit.sound('tap'); setAt(n); uncover(); }}>
        <span class="over">{letter && <i key={letter} class="ink" style={{ '--stencil': url(`letter-${letter}`) }} />}</span>
        <small>{nameOf(kind, one)}</small>
      </button>
    );
  };

  return (
    <div class="crypt" ref={root} data-solved={solved || undefined} style={{ '--sheet': url('sheet'), '--key-face': url('key'), '--seal-at': `${SEAL}ms`, '--signed': `${SIGNED}px` }}>
      <div class="desk" ref={space} data-signed={quote ? true : undefined}>
        {fit && (
          <div class="page" style={{ width: fit.width, height: fit.height + (quote ? SIGNED : 0), marginTop: fit.top, '--text': `${fit.height - 2 * fit.edge}px`, '--w': `${fit.cell}px`, '--type': `${fit.type}px`, '--row': `${fit.row}px`, '--edge': `${fit.edge}px` }}>
            <div class="text" role="group" aria-label="The saying">
              {fit.lines.map((line, n) => (
                <div key={n} class="words">
                  {line.map((word) => (
                    <span key={word.start} class="word">
                      {word.signs.map((sign, k) => (typeof sign === 'number' ? cell(sign, word.start + k) : <span key={k} class="sign" data-sign={sign}>{sign === "'" ? '’' : sign}</span>))}
                    </span>
                  ))}
                </div>
              ))}
            </div>
            {quote && <p class="by"><b>{quote.by}</b>{quote.from && <i>{quote.from}</i>}</p>}
            {solved && <Part name="seal" class="seal" label="Sealed: solved" />}
          </div>
        )}
      </div>
      {counts && !quote && <Counts board={board} chosen={code} />}
      <div class="foot">
        {quote || over ? <Alphabet board={board} /> : (
          <>
            <button type="button" class="tally key" data-can={yourTurn || undefined} disabled={!yourTurn} aria-pressed={counts} aria-label="Count the codes" onClick={() => setCounts(!counts)}>
              <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20V5M10 20v-9M15 20v-6M20 20v-3" /></svg>
              <span>Count</span>
            </button>
            <Keyboard
              enter={false} disabled={!yourTurn} onKey={press} off={(letter) => found.some((one, n) => one === letter && settled(board, n))}
              mark={(letter) => (hint?.letter === letter ? 'hinted' : found.includes(letter) ? 'used' : undefined)}
            />
          </>
        )}
      </div>
    </div>
  );
}

/** How often each code comes in the text, the most common first, beside the order in English. */
function Counts({ board: { cells, kind, found }, chosen }: { board: Seen; chosen: number }) {
  const many = new Map<number, number>();
  for (const one of cells) if (typeof one === 'number') many.set(one, (many.get(one) ?? 0) + 1);
  const list = [...many].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  return (
    <div class="counts">
      <ol style={{ '--most': list[0]![1] }}>
        {list.map(([code, times]) => (
          <li key={code} class={code === chosen ? 'on' : ''} style={{ '--times': times }} aria-label={`${nameOf(kind, code)}: ${times}`}>
            <span>{times}</span><i /><b>{nameOf(kind, code)}</b><em>{found[code] || '·'}</em>
          </li>
        ))}
      </ol>
      <p>Most used in English: <b>{[...ENGLISH.slice(0, 12)].join(' ')}</b></p>
    </div>
  );
}

/** The whole code, once it is known. */
function Alphabet({ board: { kind, found, answer } }: { board: Seen }) {
  const known = answer ?? found;
  return (
    <dl class="alphabet" aria-label="The code">
      {[...ENGLISH].sort().map((letter) => {
        const code = known.indexOf(letter);
        return <div key={letter} class={code < 0 ? 'none' : ''}><dt>{letter}</dt><dd>{code < 0 ? '–' : nameOf(kind, code)}</dd></div>;
      })}
    </dl>
  );
}

function status(props: Props): string | null {
  const { game: { board, shared, progress, done }, seat, hint, last, seats, over, yourTurn } = props;
  const { kind, found, cells, wrong, given } = board;
  if (hint) return `${nameOf(kind, hint.code)} is ${hint.letter.toUpperCase()}: type it`;
  if (seat === null || over) return null;
  if (!yourTurn) return done.includes(seat) ? 'Solved' : null;
  const written = noted(props, 'letter', 'wrong');
  if (last && written && last.seat !== seat) return `${seats[last.seat]?.name} wrote ${written.letter.toUpperCase()} for ${nameOf(kind, written.code)}`;
  if (written?.letter === nameOf('letters', written?.code ?? 0).toLowerCase()) return 'No letter stands for itself';
  if (written && wrong.includes(written.code)) return `${nameOf(kind, written.code)} is not ${written.letter.toUpperCase()}`;
  const codes = [...new Set(cells)].filter((one): one is number => typeof one === 'number');
  if (codes.every((code) => found[code])) return wrong.length ? 'Change the letters that are crossed out' : 'Every letter is in, but not all are right';
  if (written && written.from >= 0 && last?.seat === seat) return `${written.letter.toUpperCase()} moved here from ${nameOf(kind, written.from)}`;
  if (codes.filter((code) => found[code]).length === given.length) return 'Tap a place, then type its letter';
  const { done: right, of } = progress[shared ? 0 : seat]!;
  return `${of - right} ${of - right === 1 ? 'letter' : 'letters'} to go`;
}

/** Beside a name in a race: how far each is. */
function Extra({ game: { progress, shared }, of }: Props & { of: number }) {
  if (shared) return null;
  const { done, of: all } = progress[of]!;
  return (
    <>
      <span class="along" aria-hidden="true"><i style={{ width: `${(100 * done) / all}%` }} /></span>
      <span>{done} of {all}</span>
    </>
  );
}

export default defineView<PuzzleView<Seen>, Move>({ View, Extra, status, ends: ENDS, hint: true, timed: true });
