// The grid, the word being made over it, and the words found below or beside
// it. A word is made by sweeping, tapping or typing. It is the player's own
// until it is sent, and the rules say whether it counts.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, clockText, defineView, Part, still, useKit, useTicker, type PlayProps } from '../../kit/web/index.ts';
import { neighbours, trace } from './path.ts';
import type { Move, Shown, View as Game } from './rules.ts';

type Props = PlayProps<Game, Move>;

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const sumOf = (list: { points: number }[]) => list.reduce((sum, one) => sum + one.points, 0);
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const plenty = (list: string[]) => (list.length > 2 ? `${list.length} others` : list.join(' and '));
const inWords = (seconds: number) => (seconds === 60 ? '1 minute' : `${seconds / 60} minutes`);

/** What was just sent, for a moment. */
interface Told {
  n: number;
  word: string;
  path: number[];
  how: 'sent' | 'good' | 'bad';
  /** Why it does not count, when the page can tell without asking. */
  why?: string;
}

// ---------- the time ----------

/** What is left of your time. The table's timer is moved by a pause, so it is counted from that. */
function TimeLeft({ game, options, table, now, seat }: Props) {
  const kit = useKit();
  const whole = (options.time as number) * 1000;
  const mine = seat !== null && game.begun[seat]!;
  // The clocks of the table and of this device can differ by a little.
  const left = !mine ? whole : table.wakes ? Math.min(whole, Math.max(0, table.wakes + game.after - (table.paused || now()))) : 0;
  const low = mine && left < 10_000;
  useTicker(low ? 100 : 250, mine && !table.paused);
  const beat = low ? Math.ceil(left / 1000) : 0;
  useEffect(() => {
    if (beat > 0) kit.sound('tick');
  }, [beat]);
  return (
    <div class="time" data-low={low || undefined} role="timer" aria-label="Time left">
      <b>{mine ? clockText(left) : clockText(left, true)}</b>
      <i><span style={{ width: `${(left / whole) * 100}%` }} /></i>
    </div>
  );
}

// ---------- the grid ----------

interface GridProps {
  size: number;
  /** null while it is face down. */
  grid: string[] | null;
  gold: number[];
  path: number[];
  told: Told['how'] | null;
  hint: number[];
  can: boolean;
  onDown?(at: number): void;
  /** The finger went on to another tile. */
  onOver?(at: number): void;
  onUp?(swept: boolean): void;
  onStop?(): void;
  children?: preact.ComponentChildren;
}
function Grid({ size, grid, gold, path, told, hint, can, onDown, onOver, onUp, onStop, children }: GridProps) {
  const box = useRef<HTMLDivElement>(null);
  const finger = useRef<{ x: number; y: number; at: number; swept: boolean } | null>(null);
  // The tiles turn over one after another when the time starts.
  const [opening, setOpening] = useState(false);
  const was = useRef(grid);
  if (grid && !was.current && !still() && !opening) setOpening(true);
  was.current = grid;
  useEffect(() => {
    if (!opening) return;
    const timer = setTimeout(() => setOpening(false), 900);
    return () => clearTimeout(timer);
  }, [opening]);

  /** The tile at a point. While sweeping only its middle counts, so that a way from corner to corner touches no other. */
  const tileAt = (x: number, y: number, near: number): number => {
    const { left, top, width } = box.current!.getBoundingClientRect();
    const u = width / size;
    const [col, row] = [Math.floor((x - left) / u), Math.floor((y - top) / u)];
    if (col < 0 || row < 0 || col >= size || row >= size) return -1;
    return Math.hypot(x - left - (col + 0.5) * u, y - top - (row + 0.5) * u) <= near * u ? row * size + col : -1;
  };
  const down = (event: PointerEvent) => {
    if (!can || event.button > 0 || finger.current) return;
    const at = tileAt(event.clientX, event.clientY, 0.71);
    if (at < 0) return;
    box.current!.setPointerCapture(event.pointerId);
    finger.current = { x: event.clientX, y: event.clientY, at, swept: false };
    onDown?.(at);
  };
  const move = (event: PointerEvent) => {
    const one = finger.current;
    if (!one) return;
    // A quick finger skips tiles between two events.
    const far = Math.hypot(event.clientX - one.x, event.clientY - one.y);
    const steps = Math.max(1, Math.ceil(far / 8));
    for (let k = 1; k <= steps; k++) {
      const at = tileAt(one.x + ((event.clientX - one.x) * k) / steps, one.y + ((event.clientY - one.y) * k) / steps, 0.4);
      if (at < 0 || at === one.at) continue;
      one.at = at;
      one.swept = true;
      onOver?.(at);
    }
    one.x = event.clientX;
    one.y = event.clientY;
  };
  const up = () => {
    const one = finger.current;
    finger.current = null;
    if (one) onUp?.(one.swept);
  };
  const cancel = () => {
    if (finger.current) onStop?.();
    finger.current = null;
  };

  const middle = (at: number) => `${(at % size) + 0.5},${Math.floor(at / size) + 0.5}`;
  const partOf = (at: number) => {
    if (!grid) return 'tile-back';
    const picked = path.includes(at);
    if (gold.includes(at)) return picked ? 'tile-gold-picked' : 'tile-gold';
    return picked ? 'tile-picked' : `tile-${1 + ((at * 7 + Math.floor(at / size) * 3) % 4)}`;
  };
  return (
    <div
      class="grid" ref={box} style={{ '--n': size }} data-told={told ?? undefined} data-opening={opening || undefined} data-can-sweep={can || undefined}
      onMouseDown={(event) => event.preventDefault()} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel}
    >
      {Array.from({ length: size * size }, (_, at) => {
        const col = at % size;
        const row = Math.floor(at / size);
        const letter = grid?.[at] ?? '';
        const step = path.indexOf(at);
        // Laid out by hand: no two quite straight.
        const place = { '--x': col, '--y': row, '--tilt': `${((at * 53 + 17) % 7) - 3}deg`, '--step': step };
        const look = `${step >= 0 ? ' on' : ''}${gold.includes(at) ? ' gold' : ''}${hint.includes(at) ? ' hinted' : ''}`;
        return [
          opening && <span key={`b${at}`} class="lay back" style={place}><Part name="tile-back" /></span>,
          <span key={`t${at}`} class={`lay front${look}`} style={place}><Part name={partOf(at)} /></span>,
          <button
            key={`l${at}`} type="button" class={`char${look}${letter.length > 1 ? ' two' : ''}`} style={place} data-can={can || undefined} disabled={!can}
            aria-label={letter ? `${letter}${gold.includes(at) ? ', gold' : ''}, row ${row + 1}, column ${col + 1}` : 'Face down'} aria-pressed={step >= 0}
            onClick={(event) => {
              // Fingers and mice are followed above. This is a key, or a screen reader.
              if (event.detail) return;
              onDown?.(at);
              onUp?.(false);
            }}
          >
            {letter}
          </button>,
        ];
      })}
      <svg viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        {path.length > 1 && <polyline points={path.map(middle).join(' ')} />}
      </svg>
      {children}
    </div>
  );
}

// ---------- the words ----------

/** A word on the list at the end. */
type Entry = Shown & { also?: number[]; struck?: boolean };

const others = ({ seats }: Props, list: number[]) => plenty(list.map((n) => (seats[n]!.you && seats.filter((one) => one.you).length === 1 ? 'you' : seats[n]!.name)));

/** At the end: who found what, and what nobody saw. Each word shows where it lies. */
function AtTheEnd({ shown, onShow, ...props }: Props & { shown: Entry | null; onShow(word: Entry | null): void }) {
  const { game, side, seats, over } = props;
  const { lists, missed, all } = game.end!;
  const word = (one: Entry, struck = false, about = '') => (
    <li key={one.word}>
      <button type="button" class={struck ? 'struck' : ''} aria-pressed={shown?.word === one.word} title={about || undefined} onClick={() => onShow(shown?.word === one.word ? null : one)}>
        {one.word}<small>{struck ? 0 : one.points}</small>
        {about && <span class="heard">, {about}</span>}
      </button>
    </li>
  );
  const round = seats.map((_, k) => (side + k) % seats.length);
  const found = (n: number) => (
    <section key={n}>
      <h3>{seats.length === 1 || (n === side && seats.filter((one) => one.you).length === 1) ? 'You found' : `${seats[n]!.name} found`} <span>{count(lists[n]!.length, 'word')}, {count(over!.scores?.[n] ?? 0, 'point')}</span></h3>
      {lists[n]!.length > 0 && <ul class="words">{lists[n]!.map((one) => word(one, one.struck, one.also.length ? `also found by ${others(props, one.also)}` : ''))}</ul>}
    </section>
  );
  return (
    <div class="panel ended" tabIndex={0} aria-label="All the words">
      {found(round[0]!)}
      {missed.length > 0 && (
        <section>
          <h3>{seats.length > 1 ? 'Nobody saw' : 'You missed'} <span>{all} words were in the grid. Some good ones:</span></h3>
          <ul class="words">{missed.map((one) => word(one))}</ul>
        </section>
      )}
      {round.slice(1).map(found)}
    </div>
  );
}

function Panel({ game, options, table, seat, seats, onDone }: Props & { onDone(): void }) {
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!sure) return;
    const timer = setTimeout(() => setSure(false), 3000);
    return () => clearTimeout(timer);
  }, [sure]);
  const words = game.words;
  if (!words) return <div class="panel"><p>All the words are shown at the end</p></div>;
  const on = seat !== null && game.begun[seat]! && !game.done[seat]!;
  return (
    <div class="panel">
      <h3>
        <span>{!words.length ? (game.grid ? 'No words yet' : '') : seats.length === 1 ? count(words.length, 'word') : `${options.shared ? '' : 'Up to '}${count(sumOf(words), 'point')}`}</span>
        {on && !table.paused && <Button class={sure ? 'sure' : ''} data-can onClick={() => (sure ? onDone() : setSure(true))}>{sure ? 'Yes, finish' : 'Finish'}</Button>}
      </h3>
      <ul class="words" aria-label="Your words" tabIndex={0}>
        {[...words].reverse().map((one) => <li key={one.word}>{one.word}<small>{one.points}</small></li>)}
      </ul>
    </div>
  );
}

// ---------- all of it ----------

function View(props: Props) {
  const { game, options, yourTurn, seat, table, over, hint } = props;
  const kit = useKit();
  const { size, gold } = game;
  const shortest = options.shortest as number;
  // A pause hides the letters: it is no time to think.
  const grid = table.paused ? null : game.grid;
  const on = yourTurn && !!grid && !over;
  const [picked, setPicked] = useState<number[]>([]);
  const [typed, setTyped] = useState('');
  const [told, setTold] = useState<Told | null>(null);
  const [clue, setClue] = useState('');
  const [sweeping, setSweeping] = useState(false);
  const [shown, setShown] = useState<Entry | null>(null);
  const [late, setLate] = useState(false);
  const rang = props.last?.notes.some(({ kind, data }) => kind === 'alert' && (data as { seat: number }).seat === seat);
  useEffect(() => {
    if (rang) setLate(true);
    else if (!game.done[seat!]) setLate(false);
  }, [props.last?.n]);
  const latest = useRef(props);
  latest.current = props;

  const text = typed || picked.map((at) => grid?.[at] ?? '').join('');
  const path = typed ? (grid && trace(grid, size, typed, { begun: true, gold })) ?? [] : picked;
  const clear = () => {
    setPicked([]);
    setTyped('');
  };
  useEffect(() => {
    if (!on) clear();
  }, [on]);
  useEffect(() => {
    if (!told || told.how === 'sent') return;
    const timer = setTimeout(() => setTold(null), told.how === 'good' ? 1100 : told.why ? 1500 : 800);
    return () => clearTimeout(timer);
  }, [told]);
  // A hint is gone once anyone plays, and here the others play all the time: it is kept until it has been read.
  useEffect(() => {
    if (!hint) return;
    if ('word' in hint) setClue(hint.word);
    else if ('start' in hint) kit.say('Press Start, and the letters turn up');
    else if ('done' in hint) kit.say('You have found most of the words that people know');
  }, [hint]);
  useEffect(() => {
    if (!clue) return;
    const timer = setTimeout(() => setClue(''), 5000);
    return () => clearTimeout(timer);
  }, [clue]);

  // A quick player is ahead of the table: moves go one after another, each once the last is seen.
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const send = (move: Move): Promise<boolean> => {
    const next = line.current.then(async () => {
      if (!latest.current.yourTurn) return false;
      // The second of two quick taps.
      if ('start' in move && latest.current.game.begun[latest.current.seat!]) return true;
      const { n } = latest.current.table;
      const taken = await latest.current.play(move);
      for (let k = 0; taken && k < 40 && latest.current.table.n === n; k++) await wait(25);
      return taken;
    });
    line.current = next;
    return next;
  };
  const sent = useRef(0);
  const enter = async (word: string, way: number[]) => {
    clear();
    setClue('');
    const n = ++sent.current;
    const tell = (how: Told['how'], why?: string) => n === sent.current && setTold({ n, word, path: way, how, why });
    const why = word.length < shortest ? 'too short' : !way.length ? 'not joined' : game.words!.some((one) => one.word === word) ? 'found already' : '';
    if (why) {
      kit.sound('refuse');
      return tell('bad', why);
    }
    tell('sent');
    tell((await send({ word })) ? 'good' : 'bad');
  };

  /** The word as it is before the next tap or key, whichever way it was made. */
  const made = useRef<number[]>([]);
  made.current = path;
  const pick = (next: number[]) => {
    made.current = next;
    setTold(null);
    setTyped('');
    setPicked(next);
    kit.sound('tap');
  };
  /** What letting go does, when the finger stayed on its tile. */
  const tap = useRef<(() => void) | null>(null);
  const spell = (way: number[]) => way.map((at) => grid![at]).join('');
  const down = (at: number) => {
    const way = made.current;
    const step = way.indexOf(at);
    tap.current = null;
    if (step >= 0) {
      // The last one again sends the word; an earlier one goes back to it.
      tap.current = () => (step < way.length - 1 ? pick(way.slice(0, step + 1)) : spell(way).length >= shortest ? void enter(spell(way), way) : pick(way.slice(0, -1)));
    } else pick(way.length && neighbours(size)[way.at(-1)!]!.includes(at) ? [...way, at] : [at]);
  };
  const go = (at: number) => {
    setSweeping(true);
    const way = made.current;
    if (way.at(-2) === at) pick(way.slice(0, -1));
    else if (!way.includes(at) && neighbours(size)[way.at(-1)!]?.includes(at)) pick([...way, at]);
  };
  const up = (swept: boolean) => {
    setSweeping(false);
    if (swept) void enter(spell(made.current), made.current);
    else tap.current?.();
  };

  const key = useRef<(event: KeyboardEvent) => void>(() => {});
  key.current = (event) => {
    // Enter on a button reached by Tab is for that button; on a tile only when no word is typed.
    if (event.key === 'Enter' && (event.target as HTMLElement).matches?.(`.finding button${typed ? ':not(.char)' : ''}:focus-visible`)) return;
    if (!on || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('.sheet') || (event.target as HTMLElement).matches?.('input, textarea, select')) return;
    const type = (word: string) => {
      setTold(null);
      setPicked([]);
      setTyped(word);
    };
    if (/^[a-z]$/i.test(event.key) && text.length < 24) type(text + event.key.toLowerCase());
    else if (event.key === 'Backspace' && text) type(text.slice(0, -1));
    else if (event.key === 'Escape' && text) clear();
    else if (event.key === 'Enter' && text) void enter(text, path);
    else return;
    event.preventDefault();
  };
  useEffect(() => {
    const press = (event: KeyboardEvent) => key.current(event);
    addEventListener('keydown', press);
    return () => removeEventListener('keydown', press);
  }, []);

  const lit = text ? path : over ? (shown?.path ?? []) : (told?.path ?? []);
  const hinted = clue && on && !text ? (trace(grid!, size, clue, { gold }) ?? []).slice(0, 2) : [];
  const finished = seat !== null && game.done[seat]! && !over;
  const waiting = seat !== null && !game.begun[seat]! && !over;
  const points = told?.how === 'good' ? game.words?.find((one) => one.word === told.word)?.points : undefined;
  return (
    <div class="finding" data-over={!!over || undefined}>
      <div class="strip">
        {options.time !== 0 && !over && !finished && <TimeLeft {...props} />}
        <p class="making" data-how={text ? (path.length ? undefined : 'lost') : (told?.how ?? undefined)} data-long={(text || told?.word || '').length > 9 || undefined}>
          {text ? <b>{text}</b>
            : over ? (shown ? <><b>{shown.word}</b><span>{shown.struck ? `${others(props, shown.also!)} had it too` : count(shown.points, 'point')}</span></> : <span>Tap a word to see where it lies</span>)
            : told ? <><b>{told.word}</b>{points !== undefined && <span>+{points}</span>}{told.why && <span>{told.why}</span>}</>
            : finished ? <span>{late ? 'Your time is up' : 'You have finished'}</span>
            : hinted.length ? <span>A word of {clue.length} letters begins here</span>
            : on && !game.words!.length ? <span>Sweep over letters, or {matchMedia('(pointer: coarse)').matches ? 'tap' : 'type'}</span> : null}
        </p>
        {text && on && !sweeping && (
          <div class="enter">
            <Button kind="quiet" icon="close" aria-label="Clear the word" data-can onClick={clear} />
            {text.length >= shortest && <Button kind="main" icon="check" aria-label="Enter the word" data-can onClick={() => void enter(text, path)} />}
          </div>
        )}
      </div>
      <Grid size={size} grid={grid} gold={gold} path={lit} told={text ? null : (told?.how ?? null)} hint={hinted} can={on} onDown={down} onOver={go} onUp={up} onStop={() => { setSweeping(false); clear(); }}>
        {waiting && !table.paused && (
          <div class="ready">
            {yourTurn ? <Button kind="main" icon="play" data-can onClick={() => void send({ start: true })}>Start</Button> : <b>Waiting</b>}
            <span>{inWords(options.time as number)}, words of {shortest} letters or more</span>
          </div>
        )}
      </Grid>
      {over ? <AtTheEnd {...props} shown={shown} onShow={setShown} /> : <Panel {...props} onDone={() => void send({ done: true })} />}
      <p class="heard" aria-live="polite">{told?.how === 'good' ? `${told.word}, ${count(points ?? 0, 'point')}` : ''}</p>
    </div>
  );
}

/** Beside a name: how many words, and at the end the points. Alone: how far it is to the goal. */
function Extra({ game, over, of, seats }: Props & { of: number }) {
  if (over?.scores) return <>{count(over.scores[of]!, 'point')}{seats.length === 1 && `, goal ${game.goal}`}</>;
  if (seats.length === 1) {
    const points = sumOf(game.words ?? []);
    return <span class="goal" data-met={points >= game.goal! || undefined}><i style={{ '--done': Math.min(1, points / game.goal!) }} />{points >= game.goal! ? `${points} points, goal reached ✓` : `${points} of ${game.goal} points`}</span>;
  }
  if (!game.begun[of]) return <>Not started</>;
  return <span>{count(game.counts[of]!, 'word')}{game.done[of] && <span class="done">, finished</span>}</span>;
}

function status({ game, seat, seats, turn, yourTurn, options }: Props): string | null {
  if (seat === null) return game.begun.every(Boolean) ? 'Everyone is looking for words' : 'The grid shows once everyone has started';
  if (yourTurn) return game.begun[seat] ? `Words of ${options.shortest} letters or more` : 'Press Start when you are ready';
  return `Waiting for ${turn.length === 1 ? seats[turn[0]!]!.name : 'the others'}`;
}

export default defineView<Game, Move>({ View, Extra, status, ends: 900, hint: true });
