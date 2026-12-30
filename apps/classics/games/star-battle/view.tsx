import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Board, defineView, Part, useKit, type Piece, type PlayProps } from '../../kit/web/index.ts';
import type { PuzzleView } from '../../kit/rules/index.ts';
import type { Action, Sheet, Why } from './rules.ts';

type Props = PlayProps<PuzzleView<Sheet>, Action>;

const [OPEN, OUT, STAR] = [0, 1, 2];
/** The edge of the board picture round the cells, as a part of the board's width. */
const EDGE = 0.02;
/** Grounds that a region can be laid with: one for each on the largest board. And how many cells of one there are before it goes on from the start. */
const GROUNDS = 10;
const SPAN = 3;

const xy = (size: number, at: number) => ({ x: at % size, y: Math.floor(at / size) });
const cellsOf = ({ size, regions }: Sheet, area: number): number[] =>
  regions.flatMap((region, at) => (area < size ? Math.floor(at / size) === area : area < size * 2 ? at % size === area - size : region === area - size * 2) ? [at] : []);

/** A ground for each region, no two alike. Where to begin differs from board to board, so that small ones do not all look the same. */
function lay({ size, regions }: Sheet): number[] {
  const first = regions.reduce((sum, region, at) => sum + region * at, 0);
  return Array.from({ length: size }, (_, region) => 1 + ((first + region) % GROUNDS));
}

/** The regions as they lie: their grounds, the thin lines between cells, the walls, and posts where walls meet. */
function Land({ board }: { board: Sheet }) {
  const { size, regions } = board;
  const { skin } = useKit();
  return useMemo(() => {
    const laid = lay(board);
    const at = (x: number, y: number) => (x < 0 || y < 0 || x >= size || y >= size ? -1 : regions[y * size + x]!);
    const upTo = Array.from({ length: size + 1 }, (_, n) => n);
    const walls = upTo.flatMap((y) => upTo.flatMap((x) => [
      ...(x < size && at(x, y) !== at(x, y - 1) ? [{ x, y, down: false }] : []),
      ...(y < size && at(x, y) !== at(x - 1, y) ? [{ x, y, down: true }] : []),
    ]));
    const ends = new Map<string, boolean[]>();
    for (const { x, y, down } of walls) for (const k of [0, 1]) ends.set(`${x + (down ? 0 : k)} ${y + (down ? k : 0)}`, [...(ends.get(`${x + (down ? 0 : k)} ${y + (down ? k : 0)}`) ?? []), down]);
    const posts = [...ends].filter(([, met]) => met.length !== 2 || met[0] !== met[1]).map(([name]) => name.split(' ').map(Number) as [number, number]);
    const wide = 0.4;
    return (
      <g class="land">
        <defs>
          {laid.map((ground) => (
            <pattern key={ground} id={`ground-${ground}`} patternUnits="userSpaceOnUse" width={SPAN} height={SPAN}>
              <image href={skin.parts[`ground-${ground}`]?.url} width={SPAN} height={SPAN} preserveAspectRatio="none" />
            </pattern>
          ))}
        </defs>
        {laid.map((ground, region) => (
          <path key={region} fill={`url(#ground-${ground})`} d={regions.flatMap((one, cell) => (one === region ? [`M${xy(size, cell).x} ${xy(size, cell).y}h1v1h-1z`] : [])).join('')} />
        ))}
        {['dark', 'light'].map((kind) => <path key={kind} class={`rules ${kind}`} d={upTo.slice(1, -1).map((n) => `M${n} 0V${size}M0 ${n}H${size}`).join('')} />)}
        {walls.map(({ x, y, down }) => (
          <svg key={`${x} ${y} ${down}`} x={down ? x - wide / 2 : x} y={down ? y : y - wide / 2} width={down ? wide : 1} height={down ? 1 : wide} viewBox={down ? `0 ${y % SPAN} ${wide} 1` : `${x % SPAN} 0 1 ${wide}`}>
            <image href={skin.parts[down ? 'wall-down' : 'wall-across']?.url} width={down ? wide : SPAN} height={down ? SPAN : wide} preserveAspectRatio="none" />
          </svg>
        ))}
        {posts.map(([x, y]) => <image key={`${x} ${y}`} href={skin.parts.post?.url} x={x - 0.25} y={y - 0.25} width={0.5} height={0.5} />)}
      </g>
    );
  }, [size, String(regions), skin]);
}

function View({ game, play, yourTurn, over, hint, last, seat, table }: Props) {
  const { board, shared } = game;
  const { size, stars, regions, ruled, wrong, answer } = board;
  const kit = useKit();
  const root = useRef<HTMLDivElement>(null);

  // Two quick taps make a star, faster than a table far away answers: what was
  // tapped shows at once, and moves go off one after another.
  const [ahead, setAhead] = useState<ReadonlyMap<number, number>>(new Map());
  const [answered, setAnswered] = useState(0);
  const queue = useRef<Action[]>([]);
  const waits = useRef(false);
  const latest = useRef(play);
  latest.current = play;
  const go = () => {
    const next = queue.current.shift();
    if (!next) return setAhead((now) => (now.size ? new Map() : now));
    waits.current = true;
    void latest.current(next).then(() => {
      waits.current = false;
      setAnswered((n) => n + 1);
    });
  };
  useEffect(() => void (waits.current || go()), [answered]);
  const send = (action: Action) => {
    queue.current.push(action);
    if (action.do === 'mark') setAhead((now) => new Map([...now, ...action.cells.map((at) => [at, action.as] as const)]));
    if (!waits.current) go();
  };
  useEffect(() => {
    queue.current = [];
    setAhead(new Map());
  }, [table.round]);

  const cells = board.cells.map((mark, at) => ahead.get(at) ?? mark);
  const [sweep, setSweep] = useState<{ cells: number[]; as: number } | null>(null);
  /** A cell that cannot be used, just tapped: the stars that rule it out show themselves. */
  const [barred, setBarred] = useState<{ at: number; n: number } | null>(null);
  useEffect(() => {
    if (!barred) return;
    const timer = setTimeout(() => setBarred(null), 900);
    return () => clearTimeout(timer);
  }, [barred]);

  const right = (at: number) => board.mistakes !== 'rules' && cells[at] === STAR && !wrong.includes(at) && !ahead.has(at);
  const free = (at: number) => !right(at) && !(ruled.includes(at) && cells[at] !== STAR);
  const put = (at: number, as: number) => {
    if (!yourTurn) return;
    if (!free(at)) {
      kit.sound('refuse');
      kit.say(right(at) ? 'That star is right. It stays' : whyNot(board, cells, at));
      return setBarred({ at, n: Date.now() });
    }
    if (cells[at] !== as) send({ do: 'mark', cells: [at], as });
  };
  const pointed = hint?.do === 'mark' ? hint : null;
  const tap = (at: number) => {
    // Where a hint points, a tap does what it says.
    if (yourTurn && pointed?.cells.includes(at)) return send({ do: 'mark', cells: pointed.cells, as: pointed.as });
    put(at, cells[at] === OPEN ? OUT : cells[at] === OUT ? STAR : OPEN);
  };

  // The board tells of a tap both as a sweep of one cell and, in some browsers, as a click too.
  const swept = useRef({ at: -1, when: 0 });
  const onSweep = (path: (number | string)[], done: boolean) => {
    const way = path as number[];
    if (way.length < 2) {
      setSweep(null);
      if (!done || !root.current?.dataset.pressed) return;
      swept.current = { at: way[0]!, when: performance.now() };
      return tap(way[0]!);
    }
    if (!yourTurn) return;
    const as = cells[way[0]!] === OUT ? OPEN : OUT;
    // A fast finger skips cells: those between two on its way count too.
    const all = way.flatMap((at, n) => {
      if (!n) return [at];
      const [a, b] = [xy(size, way[n - 1]!), xy(size, at)];
      const steps = Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
      return Array.from({ length: steps }, (_, k) => Math.round(a.y + ((b.y - a.y) * (k + 1)) / steps) * size + Math.round(a.x + ((b.x - a.x) * (k + 1)) / steps));
    });
    const met = [...new Set(all)].filter((at) => cells[at] === (as === OUT ? OPEN : OUT) && (as === OPEN || !ruled.includes(at)));
    setSweep(done ? null : { cells: met, as });
    if (done && met.length) send({ do: 'mark', cells: met, as });
  };

  const press = useRef<(event: KeyboardEvent) => void>(() => {});
  press.current = (event) => {
    if (event.defaultPrevented || event.altKey || document.querySelector('.sheet')) return;
    const here = document.activeElement as HTMLElement | null;
    const at = here?.dataset.at !== undefined && root.current?.contains(here) ? Number(here.dataset.at) : null;
    const key = event.key.toLowerCase();
    const way = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
    if (way) {
      // From the cell tapped last, which the board does not hear of when it was a sweep of one.
      const { x, y } = xy(size, at ?? 0);
      const [col, row] = [x + way[0]!, y + way[1]!];
      const next = at === null ? 0 : col < 0 || row < 0 || col >= size || row >= size ? at : row * size + col;
      root.current?.querySelector<HTMLElement>(`[data-at="${next}"]`)?.focus();
      event.stopPropagation();
    } else if (key === 'z') board.back && yourTurn && send({ do: 'back' });
    else if (event.ctrlKey || event.metaKey || at === null) return;
    else if (key === ' ' || key === 'enter') tap(at);
    else if (key === 's') put(at, STAR);
    else if (key === 'x') put(at, OUT);
    else if (key === 'backspace' || key === 'delete') put(at, OPEN);
    else return;
    event.preventDefault();
  };
  useEffect(() => {
    const on = (event: KeyboardEvent) => press.current(event);
    addEventListener('keydown', on, true);
    return () => removeEventListener('keydown', on, true);
  }, []);

  const square = (at: number, kind: string, inset = 0) => {
    const { x, y } = xy(size, at);
    return <rect key={`${kind}${at}`} class={kind} x={x + inset} y={y + inset} width={1 - 2 * inset} height={1 - 2 * inset} rx={inset ? 0.12 : 0} />;
  };
  const crosses = (at: number) => (sweep?.cells.includes(at) ? sweep.as === OUT : cells[at] === OUT);
  const pieces: Piece[] = cells.flatMap((mark, at): Piece[] => {
    if (mark === STAR) return [{ at, id: `star${at}`, part: 'star', class: `star${wrong.includes(at) ? ' wrong' : ''}${over && wrong.includes(at) ? ' spent' : ''}` }];
    if (answer?.includes(at)) return [{ at, id: `star${at}`, part: 'star', class: 'star missed' }];
    if (crosses(at)) return [{ at, id: `cross${at}`, part: 'cross', class: 'cross' }];
    return ruled.includes(at) ? [{ at, id: `cross${at}`, part: 'cross', class: 'cross ruled' }] : [];
  });
  if (pointed && pointed.as !== OPEN) for (const at of pointed.cells) if (cells[at] === OPEN) pieces.push({ at, id: `hint${at}`, part: pointed.as === STAR ? 'star' : 'cross', class: 'ghost' });

  const mine = last !== null && (shared || last.seat === seat);
  const told = (kind: string) => (mine ? last.notes.filter((note) => note.kind === kind).map((note) => note.data as { at?: number; cells?: number[] } | undefined) : []);
  const solved = answer !== null && answer.every((at) => cells[at] === STAR);
  const full = solved ? cells.map((_, at) => at) : told('full').flatMap((data) => data?.cells ?? []);
  const from = told('place')[0]?.at ?? 0;
  const theirs = shared && last && last.seat !== seat && last.seat >= 0 ? told('place')[0]?.at : undefined;
  const short = over ? undefined : shortOf(board);
  const cause = barred ? cells.flatMap((mark, at) => (mark === STAR && !wrong.includes(at) && rulesOut(board, cells, at, barred.at) ? [at] : [])) : [];

  return (
    <div
      class="star-battle" ref={root} style={{ '--n': size }}
      // A pointer that is taken away, as by a scroll or a second finger, is not a tap.
      onPointerDownCapture={(event) => void (event.currentTarget.dataset.pressed = '1')}
      onPointerCancelCapture={(event) => void delete event.currentTarget.dataset.pressed}
    >
      <Board
        label="Star battle board" cols={size} rows={size} art="board" frame={(size * EDGE) / (1 - 2 * EDGE)} class={over ? 'done' : ''}
        can={(at) => yourTurn && free(at as number)} onSweep={onSweep} onAlt={(at) => put(at as number, cells[at as number] === STAR ? OPEN : STAR)}
        onTap={(at) => (swept.current.at === at && performance.now() - swept.current.when < 500 ? undefined : tap(at as number))}
        pieces={pieces} under={<Land board={board} />}
        over={
          <g class="lit">
            {pointed?.why?.areas.flatMap((area) => cellsOf(board, area)).map((at, n) => <g key={n}>{square(at, 'shown')}</g>)}
            {short !== undefined && cellsOf(board, short).map((at) => square(at, 'short'))}
            {wrong.map((at) => square(at, 'bad', 0.07))}
            {theirs !== undefined && square(theirs, 'theirs', 0.06)}
            {pointed?.cells.map((at) => square(at, 'hinted', 0.07))}
            {cause.map((at) => <g key={`${barred!.n} ${at}`}>{square(at, 'cause', 0.05)}</g>)}
            {full.length > 0 && (
              <g key={last?.n}>
                {full.map((at) => {
                  const [a, b] = [xy(size, at), xy(size, from)];
                  return <g key={at} style={{ '--late': Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) }}>{square(at, 'full')}</g>;
                })}
              </g>
            )}
          </g>
        }
        spot={(place) => {
          const at = place as number;
          const { x, y } = xy(size, at);
          const what = cells[at] === STAR ? `star${wrong.includes(at) ? ', breaks a rule' : ''}` : cells[at] === OUT ? 'cross' : ruled.includes(at) ? 'ruled out' : 'empty';
          return { label: `row ${y + 1}, column ${x + 1}, region ${regions[at]! + 1}, ${what}` };
        }}
      />
      <div class="pad">
        <Tool sign="back" text="Undo" can={yourTurn && board.back} onTap={() => send({ do: 'back' })} />
        <Shelf board={board} cells={cells} stars={stars} />
        <Tool sign="clear" text="Clear" can={yourTurn && board.cells.some((mark, at) => mark && !right(at))} onTap={() => send({ do: 'clear' })} />
      </div>
    </div>
  );
}

const touches = (size: number, one: number, other: number): boolean => {
  const [a, b] = [xy(size, one), xy(size, other)];
  return Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2;
};
/** Why no star can go on a cell that is ruled out. */
function whyNot({ size, stars, wrong }: Sheet, cells: number[], at: number): string {
  const placed = cells.flatMap((mark, one) => (mark === STAR && !wrong.includes(one) ? [one] : []));
  if (placed.some((star) => touches(size, star, at))) return 'It would touch a star';
  const { x, y } = xy(size, at);
  const has = (same: (star: number) => boolean) => placed.filter(same).length >= stars;
  const kind = has((star) => xy(size, star).y === y) ? 'row' : has((star) => xy(size, star).x === x) ? 'column' : 'region';
  return `This ${kind} has its ${stars > 1 ? 'two stars' : 'star'}`;
}

/** Whether a star at `star` rules out `at`: it touches it, or fills up its row, column or region. */
function rulesOut({ size, stars, regions }: Sheet, cells: number[], star: number, at: number): boolean {
  if (touches(size, star, at)) return true;
  const b = xy(size, at);
  const full = (same: (one: number) => boolean) => same(star) && cells.filter((mark, one) => mark === STAR && same(one)).length >= stars;
  return full((one) => xy(size, one).y === b.y) || full((one) => xy(size, one).x === b.x) || full((one) => regions[one] === regions[at]);
}

/** The area with too little room to tell of: a region if there is one, for it stands out most. */
const shortOf = ({ short }: Sheet): number | undefined => short.at(-1);

/** The stars of this board in a row: those that are down, and a place for each that is still to come. */
function Shelf({ board, cells, stars }: { board: Sheet; cells: number[]; stars: number }) {
  const all = board.size * stars;
  const down = Math.min(all, cells.filter((mark, at) => mark === STAR && !board.wrong.includes(at)).length);
  return (
    <div class="shelf" role="img" aria-label={`${down} of ${all} stars`} style={{ '--row': all > 10 ? all / 2 : all }}>
      {Array.from({ length: all }, (_, n) => <Part key={n} name="star" class={n < down ? 'down' : 'to-come'} />)}
    </div>
  );
}

const SIGNS = { back: 'M9 7L4 12l5 5M4 12h10a5 5 0 010 10h-3', clear: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5' };
function Tool({ sign, text, can, onTap }: { sign: keyof typeof SIGNS; text: string; can: boolean; onTap(): void }) {
  return (
    <button type="button" class="tool" data-can={can || undefined} disabled={!can} onClick={onTap}>
      <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={SIGNS[sign]} /></svg>
      <span>{text}</span>
    </button>
  );
}

// ---------- words ----------

const NUMBERS = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
const kindOf = (size: number, area: number): string => (area < size ? 'row' : area < size * 2 ? 'column' : 'region');
function reason({ rule, areas }: Why, { size, stars, cells }: Sheet, at: number[]): string {
  if (rule === 'wrong') return cells[at[0]!] === STAR ? 'This star is wrong' : at.length > 1 ? 'These crosses are wrong' : 'This cross is wrong';
  if (rule === 'rest') return 'Stars rule these cells out';
  if (rule === 'answer') return 'A star goes here';
  const kind = kindOf(size, areas[0]!);
  if (rule === 'last') return `The marked ${kind} needs a star here`;
  if (rule === 'room') return `A star here leaves the marked ${kind} no room`;
  if (rule === 'chain') return `With a star here, a ${kind} runs out of room`;
  const lines = areas.filter((area) => area < size * 2).length;
  const held = areas.length - lines;
  if (lines > 1 && held > 1) return `${NUMBERS[held]} regions fill up these ${NUMBERS[lines]!.toLowerCase()} ${kind}s`;
  return `One region takes the ${stars > 1 ? 'stars' : 'star'} of ${lines > 1 ? `these ${kind}s` : `this ${kind}`}`;
}

function status({ game, hint, seat, over }: Props): string {
  const { board, shared, out, progress } = game;
  if (hint?.do === 'mark' && hint.why) return reason(hint.why, board, hint.cells);
  if (seat !== null && !shared && out.includes(seat) && !over) return 'Three wrong stars: you are out';
  if (board.over.length) return `Too many stars in one ${kindOf(board.size, board.over.at(-1)!)}`;
  if (board.wrong.length) return board.mistakes === 'rules' ? 'Two stars touch' : board.wrong.length > 1 ? 'The ringed stars are wrong' : 'That star is wrong';
  const short = shortOf(board);
  if (short !== undefined) return `One ${kindOf(board.size, short)} has no room left for ${board.stars > 1 ? 'its stars' : 'a star'}`;
  const { done } = progress[shared ? 0 : (seat ?? 0)]!;
  if (done > 0 || seat === null || over) return '';
  return board.back ? `${board.stars > 1 ? 'Two stars' : 'One star'} in each row, column and region` : 'Tap once for a cross, twice for a star';
}

/** With others, how far along each is. With three and out, the wrong stars too. */
function Extra({ game, of, side }: Props & { of: number }) {
  const { progress, shared, out, board } = game;
  const { done, of: all } = progress[of]!;
  return (
    <>
      {progress.length > 1 && (
        <>
          <span class="along" aria-hidden="true"><i style={{ width: `${(100 * done) / all}%` }} /></span>
          <span>{out.includes(of) ? 'out' : `${done} of ${all}`}</span>
        </>
      )}
      {board.mistakes === 'three' && (shared || of === side) && (
        <span class="slips" role="img" aria-label={`${board.slips} of 3 wrong stars`}>{[0, 1, 2].map((n) => <i key={n} class={n < board.slips ? 'made' : ''}>✕</i>)}</span>
      )}
    </>
  );
}

export default defineView<PuzzleView<Sheet>, Action>({ View, Extra, status, hint: true, timed: true, ends: 1500 });
