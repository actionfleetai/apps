// The grid, and the list beside or under it, on one page. A word is marked by a
// sweep, or by two taps: which letters are under the finger is the player's
// own until it is sent.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Board, defineView, Part, still, useKit, useQueue, type At, type PlayProps } from '../../kit/web/index.ts';
import type { Clue, Seen, Sweep, View as Game } from './rules.ts';

type Props = PlayProps<Game, Sweep>;

/** As many colours as a skin has: alone each word gets the next, with others each player has one. */
const COLOURS = 6;
/** How long it says why a stroke is no word, in ms. */
const SAID = 1600;
/** How long a stroke is drawn, and how long the last one may be looked at, in ms. */
const DRAW = 420;
const ENDS = 1500;
/** And the same with a saying to read, which the result would cover. */
const READ = 5000;

/** The end of a straight line from one letter towards another: the nearest of eight directions, and no further than the grid. */
function straight({ cols, rows }: Seen, from: number, to: number): number {
  const [x, y] = [from % cols, Math.floor(from / cols)];
  const [across, down] = [(to % cols) - x, Math.floor(to / cols) - y];
  if (!across && !down) return from;
  const turn = (Math.round(Math.atan2(down, across) / (Math.PI / 4)) * Math.PI) / 4;
  const [dx, dy] = [Math.round(Math.cos(turn)), Math.round(Math.sin(turn))];
  const room = (at: number, step: number, most: number) => (step > 0 ? most - 1 - at : step < 0 ? at : Infinity);
  const far = Math.min(Math.max(Math.abs(across), Math.abs(down)), room(x, dx, cols), room(y, dy, rows));
  return from + far * (dx + dy * cols);
}
function lettersOf({ cols, letters }: Seen, { from, to }: Sweep): string {
  const across = (to % cols) - (from % cols), down = Math.floor(to / cols) - Math.floor(from / cols);
  const far = Math.max(Math.abs(across), Math.abs(down));
  return Array.from({ length: far + 1 }, (_, n) => letters[from + n * (Math.sign(across) + Math.sign(down) * cols)]).join('');
}
const cellsOf = (seen: Seen, { from, to }: Sweep): number[] => {
  const far = lettersOf(seen, { from, to }).length - 1;
  return Array.from({ length: far + 1 }, (_, n) => from + (far ? ((to - from) / far) * n : 0));
};

/** Whether what was swept can be one of the words that are left, as far as the list tells. */
function maybe(seen: Seen, sweep: Sweep): boolean {
  const text = lettersOf(seen, sweep);
  const ways = [text, [...text].reverse().join('')];
  return seen.clues.some((clue, n) => !seen.found.some((one) => one.clue === n) && (clue.word ? ways.includes(clue.word) : clue.length === text.length && (!clue.first || ways.some((way) => way[0] === clue.first))));
}

/** Why it is not taken. */
function why(seen: Seen, sweep: Sweep) {
  const ends = [sweep.from, sweep.to];
  const marked = seen.found.find((one) => ends.includes(one.from) && ends.includes(one.to));
  if (marked) return <><b>{seen.clues[marked.clue]!.word}</b> is marked already</>;
  const text = lettersOf(seen, sweep);
  // More than ten letters and the rest of the line do not fit beside each other on a small phone.
  return <>{text.length > 10 ? 'That' : <b>{text}</b>} {seen.clues.some((one) => !one.word) ? 'fits no word on the list' : 'is not on the list'}</>;
}

/** One stroke over letters: a wash of colour and a line round it. A skin shows either, or both. */
function Stroke({ cols, line, colour, how = '' }: { cols: number; line: Sweep; colour: number; how?: string }) {
  const [x, y] = [(line.from % cols) + 0.5, Math.floor(line.from / cols) + 0.5];
  const [across, down] = [(line.to % cols) + 0.5 - x, Math.floor(line.to / cols) + 0.5 - y];
  const far = Math.hypot(across, down);
  // No two strokes of a hand are the same. This one stays as it is.
  const lean = (((line.from * 7 + line.to * 3) % 9) - 4) / 60;
  const end = far + 0.42;
  return (
    <g class={`stroke ${how}`} transform={`translate(${x} ${y}) rotate(${(Math.atan2(down, across) * 180) / Math.PI})`} style={{ '--wash': `var(--c-wash-${colour})`, '--loop': `var(--c-loop-${colour})` }}>
      <path class="shade" d={capsule(far, 0.41)} transform="translate(0.03 0.05)" />
      <path class="wash" d={`M${-0.3 - lean} -0.35Q${far / 2} ${-0.36 + lean} ${end - lean - 0.1} -0.35Q${end - lean} -0.35 ${end - lean * 0.7} -0.25L${end + lean * 0.7} 0.25Q${end + lean} 0.35 ${end + lean - 0.1} 0.35Q${far / 2} ${0.36 + lean} ${-0.3 + lean} 0.35Q${-0.4 + lean} 0.35 ${-0.4 + lean * 0.7} 0.25L${-0.4 - lean * 0.7} -0.25Q${-0.4 - lean} -0.35 ${-0.3 - lean} -0.35Z`} />
      <path class="loop" pathLength={1} d={capsule(far, 0.41)} />
    </g>
  );
}
const capsule = (far: number, r: number) => `M0 ${-r}L${far} ${-r}A${r} ${r} 0 0 1 ${far} ${r}L0 ${r}A${r} ${r} 0 0 1 0 ${-r}Z`;

/** A word on the list: itself, or a line for each letter that is not told. */
function Word({ clue }: { clue: Clue }) {
  if (clue.word) return <span class="word">{clue.word}</span>;
  return (
    <span class="word hidden">
      <span class="heard">{clue.first ? `${clue.first.toUpperCase()}, ` : ''}{clue.length} letters</span>
      <span class="slots" aria-hidden="true">
        {Array.from({ length: clue.length }, (_, n) => <i key={n}>{n ? '' : clue.first}</i>)}
      </span>
      <small aria-hidden="true">{clue.length}</small>
    </span>
  );
}

function View(props: Props) {
  const { game, play, yourTurn, over, hint, seats, side, options } = props;
  const kit = useKit();
  const seen = game.board;
  const { cols, rows, letters, clues, found, missed, saying } = seen;
  const count = seats.length;
  /** On one grid with others, a colour is a player. */
  const shared = game.shared && count > 1;
  const [live, setLive] = useState<Sweep | null>(null);
  /** The first of two taps. */
  const [first, setFirst] = useState<number | null>(null);
  /** A sweep that is no word, shown for a moment. */
  const [wrong, setWrong] = useState<Sweep | null>(null);
  /** Marked, and not answered yet: they stay where they are. A quick finger is ahead of a slow connection. */
  const [sent, setSent] = useState<Sweep[]>([]);
  // Strokes that were there as the page opened, and your own, are not drawn again.
  const drawn = useRef(new Set(found.map((one) => one.clue)));
  const colourOf = (n: number) => (shared ? found[n]!.seat % COLOURS : n % COLOURS) + 1;
  const next = (shared ? side : found.length % COLOURS) + 1;

  useEffect(() => {
    if (!wrong) return;
    const timer = setTimeout(() => setWrong(null), SAID);
    return () => clearTimeout(timer);
  }, [wrong]);
  useEffect(() => {
    if (!yourTurn) {
      setLive(null);
      setFirst(null);
    }
  }, [yourTurn]);

  const clueOf = (sweep: Sweep) => {
    const text = lettersOf(seen, sweep);
    return clues.findIndex((one) => one.word && (one.word === text || one.word === [...text].reverse().join('')));
  };
  const send = useQueue(async (sweep: Sweep) => {
    const clue = clueOf(sweep);
    if (clue >= 0) drawn.current.add(clue);
    const taken = await play(sweep);
    if (!taken) {
      drawn.current.delete(clue);
      setWrong(sweep);
    }
    setSent((now) => now.slice(1));
    return taken;
  });

  const mark = (sweep: Sweep) => {
    setLive(null);
    setFirst(null);
    if (!yourTurn || sent.some((one) => one.from + one.to === sweep.from + sweep.to && [one.from, one.to].includes(sweep.from))) return;
    if (maybe(seen, sweep)) {
      setSent((now) => [...now, sweep]);
      return send(sweep);
    }
    // A finger that slipped is no mistake: only what is long enough for a word is one.
    if (lettersOf(seen, sweep).length < 3) return;
    kit.sound('wrong');
    setWrong(sweep);
  };
  const tap = (at: number) => {
    if (!yourTurn) return;
    setWrong(null);
    if (first === null) {
      kit.sound('tap');
      return setFirst(at);
    }
    if (first === at) return setFirst(null);
    // Not in line with the first: it begins again here.
    if (straight(seen, first, at) !== at) {
      kit.sound('tap');
      return setFirst(at);
    }
    mark({ from: first, to: at });
  };

  // Not left to the board: it takes the first press of a key after a sweep for the end of that sweep.
  const press = (event: KeyboardEvent) => {
    const at = (event.target as HTMLElement).dataset.at;
    if (at === undefined || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    if (!event.repeat) tap(Number(at));
  };

  const now = live ?? wrong;
  const swept = new Set(now ? cellsOf(seen, now) : first === null ? [] : [first]);
  const inFound = new Set([...found, ...missed].flatMap((line) => cellsOf(seen, line)));
  // Only the letters left over stand out then. Whoever missed words wants to read those first.
  const spare = saying !== null && !missed.length;
  const blocks = kit.skin.parts['cell-1'] !== undefined;
  const pictures = Object.fromEntries(['page', 'cell-1', 'cell-2', 'cell-3', 'cell-4'].flatMap((name) => (kit.skin.parts[name] ? [[`--${name}`, `url("${new URL(kit.skin.parts[name].url, document.baseURI).href}")`]] : [])));
  const hinted = hint ? clueOf(hint) : -1;
  const lastFound = found.at(-1);
  const longest = Math.max(...clues.map((clue) => clue.length));
  const text = now && lettersOf(seen, now).length > 1 ? lettersOf(seen, now) : null;

  return (
    <div class="search" data-over={over ? '' : undefined} data-spare={spare || undefined} data-few={clues.length < 8 || undefined} data-many={clues.length > 12 || undefined} data-shared={shared || undefined} onKeyDownCapture={press} style={{ ...pictures, '--cols': cols, '--rows': rows, '--long': longest, '--longest': longest, '--many': clues.length, '--draw': `${DRAW}ms` }}>
      <header class="head">
        {wrong && !live ? (
          <output class="tip">{why(seen, wrong)}</output>
        ) : text ? (
          <output class="swept">{text}</output>
        ) : hint ? (
          <p class="tip">{hinted >= 0 ? <>Look here for <b>{clues[hinted]!.word}</b></> : 'A word begins or ends here'}</p>
        ) : first !== null ? (
          <p class="tip">Now tap the last letter of the word</p>
        ) : (
          <>
            <h2>{seen.about}</h2>
            <span class="tally" aria-label={`${found.length} of ${clues.length} words found`}>{found.length}<i>/</i>{clues.length}</span>
          </>
        )}
      </header>
      <Board
        class="letters" label={`Letters, ${rows} rows of ${cols}`} cols={cols} rows={rows}
        marks={[
          ...(blocks ? Array.from(letters, (_, at) => ({ at, kind: `cell cell-${((at * 7 + Math.floor(at / cols) * 3) % 4) + 1}` })) : []),
          ...(hint ? [{ at: hint.from, kind: 'here' }] : []),
          ...(first !== null && !now ? [{ at: first, kind: 'first' }] : []),
        ]}
        under={
          <>
            {found.map((line, n) => {
              const old = drawn.current.has(line.clue) || still();
              return <Stroke key={line.clue} cols={cols} line={line} colour={colourOf(n)} how={old ? '' : 'fresh'} />;
            })}
            {missed.map((line) => <Stroke key={line.clue} cols={cols} line={line} colour={next} how="missed" />)}
            {sent.map((line) => <Stroke key={`${line.from}-${line.to}`} cols={cols} line={line} colour={next} />)}
            {now && <Stroke key="now" cols={cols} line={now} colour={next} how={wrong && !live ? 'wrong' : 'live'} />}
          </>
        }
        spot={(at) => {
          const cell = at as number;
          return {
            label: `${letters[cell]!.toUpperCase()}, row ${Math.floor(cell / cols) + 1}, column ${(cell % cols) + 1}`,
            class: [swept.has(cell) ? 'swept' : '', inFound.has(cell) ? 'used' : 'spare'].join(' '),
            content: <Part name={`letter-${letters[cell]}`} />,
          };
        }}
        can={() => yourTurn}
        onTap={(at) => tap(at as number)}
        onSweep={(path: At[], done) => {
          if (!yourTurn) return;
          const sweep = { from: path[0] as number, to: straight(seen, path[0] as number, path.at(-1) as number) };
          if (sweep.from === sweep.to) return setLive(null);
          setWrong(null);
          if (done) mark(sweep);
          else setLive(sweep);
        }}
      />
      {!spare && (
        <ol class="list" aria-label="Words to find" data-list={String(options.list)}>
          {clues.map((clue, n) => {
            const k = found.findIndex((one) => one.clue === n);
            const by = shared && k >= 0 ? seats[found[k]!.seat]! : null;
            return (
              <li key={n} data-found={k >= 0 || undefined} data-missed={(over && k < 0) || undefined} data-hint={hinted === n || undefined} style={k >= 0 ? { '--wash': `var(--c-wash-${colourOf(k)})`, '--loop': `var(--c-loop-${colourOf(k)})` } : undefined}>
                {by && <i class="whose" aria-hidden="true">{by.you ? '★' : by.name[0]}</i>}
                <Word clue={clue} />
                {k >= 0 && <span class="heard">, found{by ? ` by ${by.you ? 'you' : by.name}` : ''}</span>}
              </li>
            );
          })}
        </ol>
      )}
      {saying && (
        <blockquote class="saying">
          <p>The letters left over say</p>
          <q>{saying.text.replaceAll("'", '’')}</q>
          <footer>{saying.by}</footer>
        </blockquote>
      )}
      <p class="heard" aria-live="polite">{lastFound ? `${clues[lastFound.clue]!.word} found. ${clues.length - found.length} to go.` : ''}</p>
    </div>
  );
}

/** Beside a name: the words that are theirs, or how far they are in a race. */
function Extra({ game, of, seats }: Props & { of: number }) {
  if (seats.length === 1) return null;
  const { done, of: all } = game.progress[of]!;
  if (!game.shared) return <><span class="bar-of" aria-hidden="true"><i style={{ width: `${(100 * done) / all}%` }} /></span><span>{done} of {all}</span></>;
  const own = game.board.found.filter((one) => one.seat === of).length;
  return <><i class="swatch" style={{ '--wash': `var(--c-wash-${(of % COLOURS) + 1})`, '--loop': `var(--c-loop-${(of % COLOURS) + 1})` }} aria-hidden="true" /><span>{own}<span class="unit"> {own === 1 ? 'word' : 'words'}</span></span></>;
}

function status({ game, yourTurn, table, seat }: Props): string | null {
  if (seat === null || !yourTurn) return null;
  const { found, clues } = game.board;
  if (!found.length) return 'Sweep over a word to mark it';
  const left = clues.length - found.length;
  return left === 1 ? 'One word to go' : table.seats.length > 1 ? `${left} words to go` : '';
}

export default defineView<Game, Sweep>({ View, Extra, status, ends: ({ game }) => (game.board.saying ? READ : ENDS), timed: true, hint: true });
