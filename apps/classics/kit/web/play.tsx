// The screen a game is played on: who plays, the game's own view, and what
// can be done besides moving. The same for a table here and one online.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { About } from '../rules/index.ts';
import { IDLE_MS, LEVELS, LIST_MS, type TableView } from '../rules/table.ts';
import type { Af } from './af.ts';
import { StatusContext, still, TableContext, useKit, useLate, useTicker, useWatch } from './context.ts';
import type { GameInfo } from './info.ts';
import { Fly } from './fly.tsx';
import { HereTable, type Rules, type Source } from './source.ts';
import { play as playSound } from './sound.ts';
import type { Tallies } from './tally.ts';
import { Button, Choice, clockText, Icon, Part, Sheet, timeText } from './ui.tsx';
import type { GameView, PlayProps } from './view.ts';

export interface ScreenProps {
  info: GameInfo;
  view: GameView;
  source: Source;
  rules: Rules;
  about: About;
  tallies: Tallies;
  /** Who is signed in here, or null. */
  member: string | null;
  signIn(): void;
  /** What the platform draws over the page, or null without it. */
  overlay: Af['overlay'] | null;
  /** You have a seat at an online table whose game is not over, or no longer: the start screen leads back to it. */
  onSeat(name: string | null): void;
  onLeave(): void;
  onSettings(): void;
  onHelp(): void;
}

const sideOf = (table: TableView): number => {
  const mine = table.seats.flatMap((seat, n) => (seat.you ? [n] : []));
  return mine.length > 1 ? mine[0]! : (table.seat ?? 0);
};

export function TableScreen(props: ScreenProps) {
  const { source, info, rules, about } = props;
  useWatch(source);
  const kit = useKit();
  const table = source.view;
  useEffect(() => {
    document.title = table?.phase === 'play' && table.yourTurn && source.online ? `Your turn · ${info.title}` : info.title;
    return () => void (document.title = info.title);
  }, [table?.yourTurn, table?.phase]);
  const seated = !!table && source.online && (table.phase === 'seating' || table.phase === 'play') && table.seats.some((seat) => seat.you);
  useEffect(() => {
    if (table && source.online) props.onSeat(seated ? table.name || info.title : null);
  }, [!table, seated]);

  if (source.missing || table?.phase === 'new') return <Nothing title="No table here" text="It may have been cleared away. Open a new one." onLeave={props.onLeave} />;
  if (!table) return <Nothing title="" text="Finding your table…" onLeave={props.onLeave} />;
  const send = async (name: string, args: unknown = {}) => {
    const said = await source.send(name, args);
    if (!said.ok && said.refusal !== 'stale') {
      kit.sound('refuse');
      kit.say(said.message);
    }
    return said;
  };
  return (
    <TableContext.Provider value={table}>
      {table.phase === 'seating' ? <Seating {...props} table={table} send={send} /> : table.game === null ? <Nothing title="Nobody is here" text="Everyone got up from this table." onLeave={props.onLeave} /> : <Lingering {...props} table={table} send={send} rules={rules} about={about} />}
    </TableContext.Provider>
  );
}

function Nothing({ title, text, onLeave }: { title: string; text: string; onLeave(): void }) {
  return (
    <div class="nothing">
      {title && <h1>{title}</h1>}
      <p>{text}</p>
      <Button onClick={onLeave}>Back to the start</Button>
    </div>
  );
}

type Send = (name: string, args?: unknown) => Promise<{ ok: boolean }>;
type Inner = ScreenProps & { table: TableView; send: Send };

/** A person's or a computer player's face. */
function Face({ name, bot }: { name: string; bot: number }) {
  const { skin } = useKit();
  const part = `face-${name.toLowerCase()}`;
  if (bot && skin.parts[part]) return <Part name={part} class="face" />;
  return <span class="face letter">{(name.trim()[0] ?? '?').toUpperCase()}</span>;
}

// ---------- waiting for players ----------

async function share(title: string, kit: ReturnType<typeof useKit>): Promise<void> {
  const url = location.href;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ title, text: `Play ${title} with me`, url });
      return;
    } catch (error) {
      if ((error as Error).name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    kit.say('Link copied');
  } catch {
    kit.say(url);
  }
}

function Seating({ table, info, source, send, onLeave, member, signIn }: Inner) {
  const kit = useKit();
  const [level, setLevel] = useState(2);
  const mine = table.seats.some((seat) => seat.you);
  const free = table.seats.some((seat) => !seat.who && !seat.bot);
  const others = table.seats.some((seat) => seat.who && !seat.you);
  // It stays in the list for as long as whoever opened it is looking at this page.
  const lists = table.yours && table.listed;
  useEffect(() => {
    if (!lists) return;
    const say = () => void (document.hidden || source.send('list'));
    if (!table.shown) say();
    const timer = setInterval(say, LIST_MS * 0.4);
    const back = () => void (source.view?.shown || say());
    document.addEventListener('visibilitychange', back);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', back);
    };
  }, [lists, source]);
  return (
    <div class="seating">
      <header class="bar">
        <div class="bar-title">
          <b>{info.title}</b>
          <span>{table.name}</span>
        </div>
      </header>
      <main>
        <h1>{mine ? 'Waiting for players' : 'Join this table'}</h1>
        <p>{mine ? `${table.listed ? 'Anyone can join from the start screen. Or send the link to whoever you want to play.' : 'Send the link to whoever you want to play: nobody else can find this table.'} It starts when every seat is taken.` : `${table.seats.find((seat) => seat.who)?.name ?? 'Someone'} is waiting for you.`}</p>
        <ol class="chairs">
          {table.seats.map((seat, n) => (
            <li key={n} class={seat.who || seat.bot ? 'taken' : 'free'}>
              {seat.who || seat.bot ? <Face name={seat.name} bot={seat.bot} /> : <span class="face empty" />}
              <span>
                {seat.who || seat.bot ? seat.name : 'Free seat'}
                {seat.you && ' (you)'}
                {seat.bot > 0 && <small>Computer, {LEVELS[seat.bot - 1]!.toLowerCase()}</small>}
              </span>
              {table.yours && !seat.who && (seat.bot ? <Button kind="quiet" icon="close" aria-label={`Send ${seat.name} away`} onClick={() => send('clear', { seat: n })} /> : <Button kind="quiet" onClick={() => send('fill', { seat: n, level })}>Add computer</Button>)}
            </li>
          ))}
        </ol>
        {table.yours && free && <Choice label="Computer players" value={level} options={LEVELS.map((label, n) => ({ value: n + 1, label }))} onChange={(one) => setLevel(one)} />}
        <div class="stack">
          {!mine && (member ? <Button kind="main" wide data-can onClick={() => send('sit')}>Sit down and play</Button> : <Button kind="main" wide onClick={signIn}>Sign in to join</Button>)}
          {mine && free && <Button kind="main" wide icon="share" onClick={() => share(info.title, kit)}>Share the link</Button>}
          {table.mayStart && free && <Button wide onClick={() => send('start')}>Start with {table.seats.filter((seat) => seat.who || seat.bot).length}</Button>}
          <Button kind="quiet" wide onClick={() => { if (mine) void send('leave'); onLeave(); }}>{!mine ? 'Not now' : others ? 'Get up' : 'Close the table'}</Button>
        </div>
      </main>
    </div>
  );
}

// ---------- playing ----------

/** How much longer something moves in there, in ms. What goes on for ever, such as a hint that glows, does not count. */
function movesFor(box: HTMLElement | null): number {
  if (!box || still()) return 0;
  const left = box.getAnimations({ subtree: true }).map((one) => (one.playState === 'running' ? Number(one.effect?.getComputedTiming().endTime ?? 0) - Number(one.currentTime ?? 0) : 0));
  return Math.max(0, ...left.filter(Number.isFinite));
}
/** Nothing waits longer than this for something to stop moving. */
const LONGEST_MOTION = 6000;

/** Whether move `n` can still be seen going on: what is said of the table waits for it. */
function useSettling(n: number, box: { current: HTMLElement | null }): boolean {
  const [settled, setSettled] = useState(n);
  useLayoutEffect(() => {
    const until = Date.now() + LONGEST_MOTION;
    let timer = 0;
    const look = (first = false) => {
      const left = Math.min(movesFor(box.current), until - Date.now());
      // Some things only start to move once they are drawn.
      if (left > 0 || (first && !still())) timer = window.setTimeout(look, Math.max(50, left));
      else setSettled(n);
    };
    look(true);
    return () => clearTimeout(timer);
  }, [n]);
  return settled !== n;
}

/** With the keyboard: when what had the focus is gone, as a card that was played, what can be done next has it. */
function useNextFocus(box: { current: HTMLElement | null }, on: boolean): void {
  const had = useRef<Element | null>(null);
  useEffect(() => {
    const note = (event: Event) => void (had.current = (event.target as Element).matches(':focus-visible') ? (event.target as Element) : null);
    box.current!.addEventListener('focusin', note);
  }, []);
  useEffect(() => {
    if (!on || !had.current || had.current.isConnected || document.activeElement !== document.body) return;
    const next = box.current!.querySelector<HTMLElement>('.hand [data-can]') ?? box.current!.querySelector<HTMLElement>('[data-can]');
    if (!next) return;
    had.current = null;
    next.focus({ preventScroll: true });
  });
}

/** How long whoever moved sees what came of it, before the device goes to the next one. */
const LINGER = 1500;

/** One device, hidden cards: whoever moved sees what came of it, and only then the curtain falls. */
function Lingering(props: Inner) {
  const { table, source, about } = props;
  const n = table.last?.n ?? 0;
  const [done, setDone] = useState(n);
  const after = about.hidden && done !== n ? source.after : null;
  useEffect(() => {
    if (!after) return setDone(n);
    const until = Date.now() + LONGEST_MOTION;
    const look = () => {
      const left = Math.min(movesFor(document.querySelector('.play')), until - Date.now());
      if (left > 0) timer = window.setTimeout(look, left + 200);
      else setDone(n);
    };
    let timer = window.setTimeout(look, LINGER);
    return () => clearTimeout(timer);
  }, [n]);
  const seen = after ?? table;
  return <TableContext.Provider value={seen}><Playing {...props} table={seen} /></TableContext.Provider>;
}

function Playing(props: Inner) {
  const { table, info, view, source, send, rules, about, tallies, overlay, onLeave } = props;
  const kit = useKit();
  const [menu, setMenu] = useState(false);
  const [ask, setAsk] = useState<null | { title: string; text: string; yes: string; then(): void }>(null);
  const [hint, setHint] = useState<{ n: number; round: number; move: unknown } | null>(null);
  const [showResult, setShowResult] = useState(false);
  const mine = table.seats.flatMap((seat, n) => (seat.you ? [n] : []));
  const sameDevice = mine.length > 1;
  const side = sideOf(table);
  const over = table.phase === 'over';
  /** Other people are at this table. */
  const others = table.seats.some((seat) => seat.who && !seat.you);

  const board = useRef<HTMLElement>(null);
  const settling = useSettling(table.last?.n ?? 0, board);
  useNextFocus(board, table.yourTurn);

  // Sounds for what just happened.
  const heard = useRef(table.last?.n ?? 0);
  useEffect(() => {
    const last = table.last;
    if (!last || last.n === heard.current) return;
    heard.current = last.n;
    const kinds = new Map<string, number>();
    for (const note of last.notes) {
      const times = kinds.get(note.kind) ?? 0;
      if (times < 6) playSound(kit.skin, note.kind, { soft: last.seat >= 0 && !mine.includes(last.seat), after: times * 70 });
      kinds.set(note.kind, times + 1);
      if (note.kind === 'decline' && !mine.includes(last.seat)) kit.say(`${table.seats[last.seat]!.name} says no`);
      if (note.kind === 'leave') kit.say(`${(note.data as { name: string }).name} left${over ? '' : `. ${table.seats[last.seat]!.name} plays on for them`}`);
    }
  }, [table.last?.n]);

  // The end: a moment to see the last move, then who won. Counted once.
  const won = table.result?.winners.some((n) => mine.includes(n)) ?? false;
  const count = (how: 'won' | 'lost' | 'drawn') => {
    if (mine.length !== 1) return;
    const low = lowWins(table, about);
    const score = low === null ? undefined : table.result?.scores?.[mine[0]!];
    tallies.count({
      game: `${source.id}#${table.round}`, variant: table.day ? 'day' : (info.presets.find((one) => one.name === table.name)?.id ?? 'own'), result: how,
      ms: Math.max(0, table.since - table.began), ...(score !== undefined && { score }), ...(low && { lower: true }), ...(table.day && { day: table.day }),
    });
  };
  const [told, setTold] = useState(over);
  useEffect(() => {
    if (!over || !table.result) {
      setTold(false);
      return setShowResult(false);
    }
    const result = table.result;
    count(won ? 'won' : result.winners.length || about.alone ? 'lost' : 'drawn');
    const until = Date.now() + LONGEST_MOTION;
    const tell = () => {
      const left = Math.min(movesFor(board.current), until - Date.now());
      if (left > 0) return void (timer = window.setTimeout(tell, left + 100));
      kit.sound(won || sameDevice ? 'win' : result.winners.length ? 'lose' : 'even');
      setTold(true);
      setShowResult(true);
    };
    let timer = window.setTimeout(tell, still() ? 0 : ((typeof view.ends === 'function' ? view.ends(given) : view.ends) ?? 1100));
    return () => clearTimeout(timer);
  }, [over, table.round]);

  // One device, hidden cards: the next player says when they are looking.
  const [ready, setReady] = useState<number | null>(null);
  const passing = about.hidden && sameDevice && !over && table.seat !== ready;

  // Leaving the page stops the clock of a game for one. So does the platform's
  // panel over it, and there it goes on by itself.
  useEffect(() => {
    let held = false;
    let away = false;
    const stop = (): boolean => {
      const now = source.view;
      if (!now?.may.pause || now.paused || !(now.clock || now.wakes || view.timed)) return false;
      void source.send('pause');
      return true;
    };
    const hide = () => {
      if (document.hidden) return void (away = stop());
      // Where nothing happens before the player does, it goes on as soon as they look.
      if (away && source.view?.paused && !source.view.clock && !source.view.wakes) void source.send('resume');
      away = false;
    };
    document.addEventListener('visibilitychange', hide);
    const ends = [
      overlay?.on('pause', () => void (held = stop())),
      overlay?.on('resume', () => {
        if (held && source.view?.paused) void source.send('resume');
        held = false;
      }),
    ];
    return () => {
      document.removeEventListener('visibilitychange', hide);
      for (const end of ends) end?.();
    };
  }, [source]);

  const moving = useRef(false);
  // In a race the others play on boards of their own: what they do there takes away neither your hint nor what your own last move did.
  const own = useRef(table.last);
  if (!table.apart || !table.last || table.last.seat < 0 || mine.includes(table.last.seat)) own.current = table.last;
  const given: PlayProps = {
    game: table.game, options: table.options, seat: table.seat, side, moves: table.paused ? null : table.moves, yourTurn: table.yourTurn && !table.paused,
    play: (move) => {
      // One at a time: the first tap counts, also when it has to wait for a connection.
      if (moving.current) return Promise.resolve(false);
      moving.current = true;
      setHint(null);
      // What was said of the last one is over.
      kit.say('');
      return send('move', { move, n: table.n }).then((said) => said.ok).finally(() => (moving.current = false));
    },
    turn: table.turn, over: table.result, last: own.current, seats: table.seats, hint: hint && hint.round === table.round && (table.apart || hint.n === table.n) ? hint.move : null, table, now: () => source.now(),
  };
  const thinking = table.turn.length === 1 ? table.seats[table.turn[0]!] : undefined;
  const offline = useLate(source.offline, 1500);
  const slow = useLate(source.busy, 1200);
  const [asks, setAsks] = useState<string | null>(null);
  /** Whose turn it is and what they can do: said once the last move has been seen. */
  const turn = asks ?? view.status?.(given) ?? (sameDevice || mine.length === 0 ? (thinking ? `${thinking.name} to play` : '') : table.yourTurn ? (about.alone && table.seats.length === 1 ? '' : 'Your turn') : thinking ? (thinking.bot ? `${thinking.name} is thinking` : `${thinking.name}’s turn`) : 'Waiting for the others');
  const shown = useRef({ turn, seats: table.turn });
  if (!settling || asks !== null) shown.current = { turn, seats: table.turn };
  const status = offline ? (moving.current ? 'No connection. Your move is sent when it is back' : 'No connection. Trying again…') : slow ? 'Sending…' : over ? (told ? headline(table, mine, about, view) : '') : table.paused ? 'Paused' : shown.current.turn;
  // Round the table from the seat after yours.
  const round = Array.from({ length: table.seats.length - 1 }, (_, k) => (side + 1 + k) % table.seats.length);
  const seatProps = { turn: shown.current.seats, table, source, view, given, member: props.member };
  const alone = table.seats.length === 1;
  /** Offered by someone else, and not answered. */
  const asked = (offer: 'undo' | 'draw') => mine.length > 0 && table.offers[offer].length > 0 && !table.offers[offer].some((n) => mine.includes(n));
  const offer = over ? null : asked('undo') ? 'undo' : asked('draw') ? 'draw' : null;
  // Whoever the game waits for may be gone. Look again now and then: nothing else would draw this.
  const late = table.may.claim && source.now() - table.since > IDLE_MS;
  useTicker(5000, table.may.claim && !late);
  const resign = () => void send('resign').then((said) => said.ok && count('lost'));
  const leave = () => {
    // Alone with computer players it waits here until you are back.
    if (!over && source.online && mine.length && others) {
      return setAsk({ title: 'Leave the game?', text: table.seats.length > 2 ? 'A computer player takes your seat.' : 'You lose if you leave now.', yes: 'Leave', then: () => {
        void send('leave').then((said) => said.ok && count('lost'));
        onLeave();
      } });
    }
    // So that nobody waits for you to play again.
    if (over && source.online && mine.length && others) void send('leave');
    if (over && source instanceof HereTable) source.forget();
    onLeave();
  };
  const getHint = async () => {
    const move = await rules.ask<unknown>({ ask: 'hint', view: table.game, seat: table.seat!, options: table.options, moves: table.moves });
    if (move === null) kit.say('No hint for this one');
    else setHint({ n: table.n, round: table.round, move });
  };
  const place = useMemo(() => `${info.id}-play`, []);

  return (
    <div class={`table ${place}`} data-phase={table.phase} data-told={told || undefined} data-turn={table.yourTurn ? 'yours' : 'theirs'} data-alone={alone || undefined}>
      {kit.skin.parts.table && <Part name="table" class="table-top" />}
      <header class="bar">
        <div class="bar-title">
          <b>{info.title}</b>
          <span>{table.day ? 'Puzzle of the day' : table.name}{view.timed && <TimeSoFar table={table} source={source} />}</span>
        </div>
        <Button kind="quiet" icon="more" aria-label="Menu" onClick={() => setMenu(true)} />
      </header>
      {!alone && (
        <div class="others" data-count={round.length}>
          {round.map((n) => (
            <SeatChip key={n} n={n} {...seatProps} />
          ))}
        </div>
      )}
      <main class="play" ref={board} data-can-play={table.yourTurn || undefined}>
        <Fly class={table.paused && view.timed ? 'view covered' : 'view'}>
          {passing ? null : <StatusContext.Provider value={setAsks}><view.View {...given} /></StatusContext.Provider>}
        </Fly>
        {passing && (
          <div class="curtain">
            <h2>Pass to {table.seats[table.seat!]?.name}</h2>
            <p>The others look away.</p>
            <Button kind="main" data-can onClick={() => setReady(table.seat)}>I’m looking</Button>
          </div>
        )}
        {table.paused > 0 && (
          <div class="curtain">
            <h2>Paused</h2>
            <Button kind="main" icon="play" data-can onClick={() => send('resume')}>Go on</Button>
          </div>
        )}
      </main>
      <div class="mine">
        {alone ? <Extra {...seatProps} n={side} solo /> : <SeatChip n={side} {...seatProps} />}
        <p class="status" role="status" aria-live="polite">{status}</p>
      </div>
      <footer class="actions">
        {!over && mine.length > 0 && about.undo !== 'never' && <Button kind="quiet" icon="undo" disabled={!table.may.undo || table.offers.undo.some((n) => mine.includes(n))} aria-label="Take back" title="Take back" onClick={() => (setHint(null), send('undo')).then((said) => said.ok && others && !offer && kit.say('Asked to take it back'))} />}
        {!over && view.hint && !source.online && <Button kind="quiet" icon="hint" disabled={!table.yourTurn} aria-label="Hint" title="Hint" onClick={getHint} />}
        {table.may.pause && (table.clock || table.wakes > 0 || view.timed) && !table.paused && <Button kind="quiet" icon="pause" aria-label="Pause" title="Pause" onClick={() => send('pause')} />}
        {told && !showResult && <Button kind="main" onClick={() => setShowResult(true)}>Result</Button>}
      </footer>
      {table.log.length > 0 && <Moves table={table} pairs={view.pairs} />}

      {offer ? (
        <div class="offer" role="alertdialog" aria-label="An offer">
          <span>{table.seats[table.offers[offer][0]!]!.name} {offer === 'undo' ? 'wants to take back a move' : 'offers a draw'}</span>
          <Button onClick={() => send('decline')}>No</Button>
          <Button kind="main" onClick={() => send(offer)}>Agree</Button>
        </div>
      ) : late && (
        <div class="offer" role="alertdialog" aria-label="Someone is away">
          <span>{table.turn.length === 1 ? `${thinking!.name} has` : 'The others have'} not moved for a while</span>
          <Button kind="main" onClick={() => send('claim')}>{table.seats.length > 2 ? 'Go on without them' : 'Claim the win'}</Button>
        </div>
      )}
      {showResult && over && table.result && <ResultSheet {...props} won={won} mine={mine} onClose={() => setShowResult(false)} onLeave={leave} />}
      {menu && (
        <Sheet title={info.title} onClose={() => setMenu(false)}>
          <div class="menu" onClick={(event) => (event.target as HTMLElement).closest('button') && setMenu(false)}>
            <Button icon="help" wide onClick={props.onHelp}>How to play</Button>
            <Button icon="brush" wide onClick={props.onSettings}>Look and sound</Button>
            {source.online && <Button icon="share" wide onClick={() => share(info.title, kit)}>Share this table</Button>}
            {table.may.draw && source.online && <Button icon="half" wide disabled={table.offers.draw.some((n) => mine.includes(n))} onClick={() => send('draw').then((said) => said.ok && kit.say('Draw offered'))}>Offer a draw</Button>}
            {table.may.resign && !alone && <Button icon="flag" wide onClick={() => setAsk({ title: 'Give up?', text: others && table.seats.length > 2 ? 'A computer player takes your seat.' : 'The other side wins.', yes: 'Give up', then: resign })}>Give up</Button>}
            {!source.online && <Button icon="again" wide onClick={() => setAsk({ title: 'Start a new game?', text: 'This one ends here.', yes: 'New game', then: () => { (source as HereTable).forget(); onLeave(); } })}>New game</Button>}
            <Button icon="back" wide onClick={leave}>{source.online || over ? 'Leave the table' : 'Back to the start'}</Button>
          </div>
        </Sheet>
      )}
      {ask && (
        <Sheet title={ask.title} onClose={() => setAsk(null)} foot={<><Button wide onClick={() => setAsk(null)}>Keep playing</Button><Button kind="main" wide onClick={() => { setAsk(null); ask.then(); }}>{ask.yes}</Button></>}>
          <p>{ask.text}</p>
        </Sheet>
      )}
    </div>
  );
}

interface ChipProps {
  n: number;
  /** Whose turn is shown. */
  turn: number[];
  table: TableView;
  source: Source;
  view: GameView;
  given: PlayProps;
  member: string | null;
}
function Extra({ n, view, given, solo }: ChipProps & { solo?: boolean }) {
  if (!view.Extra) return null;
  return <div class={`extra${solo ? ' solo' : ''}`}><view.Extra {...given} of={n} /></div>;
}
function SeatChip(props: ChipProps) {
  const { n, table, source } = props;
  const seat = table.seats[n]!;
  const on = props.turn.includes(n);
  const away = source.online && seat.who !== '' && source.here.length > 0 && !source.here.includes(seat.who);
  return (
    <div class="seat" data-spot={`seat-${n}`} data-on={on || undefined} data-won={table.result?.winners.includes(n) || undefined} data-away={away || undefined} data-place={seat.name}>
      <Face name={seat.name || '?'} bot={seat.bot} />
      <div class="seat-name">
        <b>{seat.you && table.seats.filter((one) => one.you).length === 1 ? 'You' : seat.name || 'Nobody'}</b>
        {away && <small>away</small>}
        <Extra {...props} />
      </div>
      {table.clock && <ClockFace n={n} table={table} source={source} />}
    </div>
  );
}

function ClockFace({ n, table, source }: { n: number; table: TableView; source: Source }) {
  const runs = table.turn.includes(n) && !table.paused && table.phase === 'play';
  const now = table.paused || source.now();
  const left = table.left[n]! - (table.turn.includes(n) && table.phase === 'play' ? Math.max(0, now - table.since) : 0);
  useTicker(left < 10_000 ? 100 : 250, runs);
  const kit = useKit();
  const low = runs && left < 10_000 && table.seats[n]!.you;
  const beat = low ? Math.ceil(left / 1000) : 0;
  useEffect(() => {
    if (beat > 0) kit.sound('tick');
  }, [beat]);
  return <span class="clock" data-runs={runs || undefined} data-low={left < 10_000 || undefined} aria-label={`${table.seats[n]!.name}: ${timeText(left)} left`}>{clockText(left)}</span>;
}

/** How long the game has taken, without the time it was paused. */
function TimeSoFar({ table, source }: { table: TableView; source: Source }) {
  const runs = table.phase === 'play' && !table.paused;
  useTicker(1000, runs);
  return <> · {clockText((runs ? source.now() : table.paused || table.since) - table.began, true)}</>;
}

function Moves({ table, pairs }: { table: TableView; pairs: boolean | undefined }) {
  const end = useRef<HTMLOListElement>(null);
  useEffect(() => end.current?.scrollTo({ top: end.current.scrollHeight }), [table.log.length]);
  // The list may have lost its first ones.
  const before = table.n - table.log.length;
  // The same thing several times in a row is said once.
  const lines: { seat: number; text: string; times: number }[] = [];
  for (const { seat, text } of table.log) {
    const last = lines.at(-1);
    if (!pairs && last?.seat === seat && last.text === text) last.times++;
    else lines.push({ seat, text, times: 1 });
  }
  return (
    <ol class={`moves${pairs ? ' pairs' : ''}`} ref={end} aria-label="Moves so far" tabIndex={0}>
      {lines.map((line, n) => (
        <li key={n} data-seat={line.seat}>
          {pairs && line.seat === 0 && <i>{Math.floor((before + n) / 2) + 1}.</i>}
          <span>{table.seats[line.seat]?.you && table.seats.filter((one) => one.you).length === 1 ? 'You' : table.seats[line.seat]?.name}</span>
          <b>{line.text}{line.times > 1 && <small>× {line.times}</small>}</b>
        </li>
      ))}
    </ol>
  );
}

/** Whether fewer points are better, as this game went; null where nothing tells. */
function lowWins({ result, seats }: TableView, about: About): boolean | null {
  if (!result?.scores) return null;
  if (about.daily && about.daily.best !== 'fastest') return about.daily.best === 'lowest';
  if (seats.length === 1) return false;
  const of = (won: boolean) => result.scores!.filter((_, n) => result.winners.includes(n) === won);
  const [best, rest] = [of(true), of(false)];
  if (!best.length || !rest.length) return null;
  const [high, low] = [Math.min(...best) >= Math.max(...rest), Math.max(...best) <= Math.min(...rest)];
  return high === low ? null : low;
}

/** A puzzle has an answer to find: other games for one just come to their end. */
const isPuzzle = (table: TableView, about: About) => 'way' in table.options || !!about.daily;
function headline(table: TableView, mine: number[], about: About, view: GameView): string {
  const winners = table.result?.winners ?? [];
  // Alone and for points, the points are what there is to say. Where fewer is better they count only once it is done.
  const [score] = table.seats.length === 1 ? (table.result?.scores ?? []) : [];
  const most = (about.daily?.best ?? 'highest') === 'highest';
  if (score !== undefined && (most || (view.points && winners.length))) return view.points?.(score) ?? `${score} ${score === 1 ? 'point' : 'points'}`;
  if (!winners.length) return table.apart ? 'Nobody solved it' : table.seats.length === 1 || 'way' in table.options ? 'Not this time' : 'A draw';
  if (mine.length === 1) {
    if (winners.includes(mine[0]!)) return table.seats.length === 1 ? (isPuzzle(table, about) ? 'Solved' : 'Finished') : winners.length > 1 ? (winners.length === table.seats.length ? 'You all did it' : 'Your side won') : 'You won';
    return `${winners.map((n) => table.seats[n]!.name).join(' and ')} won`;
  }
  return `${winners.map((n) => table.seats[n]!.name).join(' and ')} won`;
}

function ResultSheet({ table, info, view, about, source, send, member, signIn, won, mine, onClose, onLeave }: Inner & { won: boolean; mine: number[]; onClose(): void }) {
  const kit = useKit();
  const result = table.result!;
  const several = table.seats.length > 1;
  const order = table.seats.map((_, n) => n).sort((a, b) => Number(result.winners.includes(b)) - Number(result.winners.includes(a)) || (result.scores ? (result.scores[b]! - result.scores[a]!) * (lowWins(table, about) ? -1 : 1) : 0));
  const points = (score: number) => view.points?.(score) ?? String(score);
  const title = headline(table, mine, about, view);
  const time = timeText(table.since - table.began);
  // How long it took, where that counts: a puzzle solved alone, or a view that shows the time.
  const timed = (view.timed || (!several && !result.scores && isPuzzle(table, about))) && result.winners.length > 0;
  const agreed = table.offers.again.some((n) => mine.includes(n));
  const wants = table.offers.again.filter((n) => !mine.includes(n)).map((n) => table.seats[n]!.name);
  // Those whose yes is still missing.
  const slow = table.seats.filter((seat, n) => seat.who && !seat.you && !table.offers.again.includes(n));
  const gone = slow.filter((seat) => source.here.length > 0 && !source.here.includes(seat.who)).map((seat) => seat.name);
  // Someone left, and nobody else is here: the next game is against the computer.
  const deserted = !slow.length && !wants.length && table.seats.some((seat) => !seat.who && !seat.bot);
  return (
    <Sheet
      beside title={title} onClose={onClose}
      foot={
        <>
          <Button wide onClick={onLeave}>{source.online ? 'Leave' : 'Change the game'}</Button>
          {table.may.again && <Button kind="main" wide data-can disabled={agreed} onClick={() => send('again')}>{agreed ? 'Waiting…' : wants.length ? `Play ${wants[0]} again` : deserted ? 'Play the computer' : 'Play again'}</Button>}
          {table.may.sit && <Button kind="main" wide onClick={() => (member ? send('sit') : signIn())}>{member ? 'Sit down and play' : 'Sign in to play'}</Button>}
        </>
      }
    >
      <div class="result">
        {timed ? <p>{result.reason !== 'Solved' ? `${result.reason}. Time: ${time}.` : several ? `Solved in ${time}.` : `In ${time}.`}</p> : result.reason !== title && <p>{result.reason}.</p>}
        {(result.scores || table.round > 1 || table.seats.length > 2) && (
          <table>
            <tbody>
              {order.map((n) => {
                const { name, bot, you, wins } = table.seats[n]!;
                return (
                  <tr key={n} data-won={result.winners.includes(n) || undefined}>
                    <td><Face name={name || '?'} bot={bot} /></td>
                    <th scope="row">{you && mine.length === 1 ? 'You' : name}{several && result.winners.includes(n) && <Icon name="trophy" />}</th>
                    {result.scores && <td class="num">{points(result.scores[n]!)}</td>}
                    {several && table.round > 1 && <td class="num faint">{wins} {wins === 1 ? 'win' : 'wins'}</td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {agreed && gone.length > 0 && <p class="faint">{gone.join(' and ')} {gone.length > 1 ? 'are' : 'is'} not here now.</p>}
        {table.day && won && <Button icon="share" onClick={() => navigator.clipboard?.writeText(`${info.title} ${table.day}: ${about.daily?.best !== 'fastest' && result.scores ? points(result.scores[mine[0]!]!) : time}\n${location.origin}${location.pathname}`).then(() => kit.say('Result copied'))}>Copy your result</Button>}
      </div>
    </Sheet>
  );
}
