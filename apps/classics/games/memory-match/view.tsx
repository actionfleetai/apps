import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { defineView, Part, still, useKit, type PlayProps } from '../../kit/web/index.ts';
import type { Move, View as Game } from './rules.ts';

type Props = PlayProps<Game, Move>;

/** How long a card takes to turn over, and how long a match lies there before it goes to its player. */
const TURN = 340;
const ADMIRE = 620;
/** A miss is seen at least this long, also by a child who taps twice or cannot wait. */
const REGARD = TURN + 260;
/** A card is this much higher than wide, and this much of it is the gap to the next. */
const HIGH = 1.14;
const GAP = 0.09;

/** The columns that make the cards largest: 24 are 4 × 6 on a phone and 8 × 3 on a wide screen. */
function columns(count: number, width: number, height: number): number {
  let best = count;
  let size = 0;
  for (let cols = 3; cols * 3 <= count; cols++) {
    if (count % cols) continue;
    const card = Math.min(width / cols, height / (count / cols) / HIGH);
    if (card > size) [best, size] = [cols, card];
  }
  return best;
}

/** What a picture shows, in the words of the skin. */
const useNames = () => {
  const { parts } = useKit().skin;
  return (face: number) => parts[`picture-${face}`]?.about ?? `Picture ${face}`;
};

interface CardProps {
  face: number | null;
  /** Its number, the same wherever it moves. */
  id: number;
  label: string;
  state?: 'open' | 'miss' | 'match' | 'gone' | undefined;
  /** It has just changed places. */
  moved: boolean;
  can: boolean;
  tab: boolean;
  onTap(): void;
}
function Card({ face, id, label, state, moved, can, tab, onTap }: CardProps) {
  // Its picture stays until it has turned over; then nothing on the page knows it.
  const [kept, setKept] = useState(face);
  useEffect(() => {
    if (face !== null) return setKept(face);
    const timer = setTimeout(() => setKept(null), still() ? 0 : TURN);
    return () => clearTimeout(timer);
  }, [face]);
  const shows = face ?? kept;
  return (
    <button
      type="button" class="memory-card" data-card={id} data-state={state} data-up={face !== null || undefined} data-moved={moved || undefined}
      data-can={can || undefined} aria-disabled={!can} aria-hidden={state === 'gone' || undefined} aria-label={label} tabIndex={tab ? 0 : -1} onClick={() => can && onTap()}
    >
      <span class="memory-turn">
        <span class="memory-face">
          <Part name="front" />
          {shows !== null && <Part name={`picture-${shows}`} class="memory-picture" />}
        </span>
        <Part name="back" class="memory-back" />
      </span>
    </button>
  );
}

function View(props: Props) {
  const { game, moves, play, last, table, over, seats } = props;
  const kit = useKit();
  const name = useNames();
  const box = useRef<HTMLDivElement>(null);
  const count = game.faces.length;

  // The cards must never move about while someone remembers them: only another width lays them out anew.
  const [room, setRoom] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setRoom((now) => (now.width === el.clientWidth ? now : { width: el.clientWidth, height: el.clientHeight }));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const cols = room.width ? columns(count, room.width, room.height) : 4;
  const rows = count / cols;
  // Dealt along the short side: when a phone is turned, rows become columns, and neighbours stay neighbours.
  const across = cols > rows || (cols === rows && room.width > room.height);
  /** Which place is seen at a row and column, both counted together as one reads; and the other way round. */
  const placeAt = (n: number) => (across ? (n % cols) * rows + Math.floor(n / cols) : n);
  const readAt = (at: number) => (across ? (at % rows) * cols + Math.floor(at / rows) : at);

  // Cards that did not match may be turned down before the next one is turned up.
  const [shut, setShut] = useState(-1);
  const closed = shut === table.n;
  const shown = game.shown;
  const missed = shown && !shown.hit && !closed ? shown.at : [];
  const [focus, setFocus] = useState(0);
  const missedAt = useRef(0);
  useLayoutEffect(() => {
    if (shown && !shown.hit) missedAt.current = performance.now();
  }, [last?.n]);
  // Of several taps while a miss is still shown, the first is the one that counts.
  const waiting = useRef(false);
  const turnUp = async (at: number) => {
    if (waiting.current) return;
    const early = missed.length ? missedAt.current + REGARD - performance.now() : 0;
    if (early > 0) {
      waiting.current = true;
      await new Promise((done) => setTimeout(done, early));
      waiting.current = false;
    }
    void play({ at });
  };

  // A match lies there for a moment, then goes to whoever found it. `left` counts the moves whose cards have gone.
  const [left, setLeft] = useState(table.n);
  const from = useRef(last?.n ?? 0);
  useEffect(() => {
    if (!last || last.n === from.current) return;
    from.current = last.n;
    if (game.swap && !still()) swap(box.current!, game.swap.map((at) => game.cards[at]!));
    if (game.swap) kit.sound('slide');
    if (!last.notes.some((note) => note.kind === 'match')) return;
    const chime = setTimeout(() => kit.sound('good'), still() ? 0 : TURN);
    if (still()) return () => clearTimeout(chime);
    const cards = shown!.at.map((at) => box.current!.querySelector<HTMLElement>(`[data-card="${game.cards[at]!}"]`)!);
    const to = document.querySelector(`.table [data-spot="seat-${shown!.seat}"]`)?.getBoundingClientRect() ?? null;
    void Promise.allSettled(cards.map((card, k) => leave(card, to, k * 70))).then(() => setLeft(table.n));
    return () => clearTimeout(chime);
  }, [last?.n]);

  // Once it is over and the last cards have gone, everyone's are laid out.
  const [ended, setEnded] = useState(over !== null);
  useEffect(() => {
    if (!over) return setEnded(false);
    const timer = setTimeout(() => setEnded(true), still() ? 0 : TURN + ADMIRE + 500);
    return () => clearTimeout(timer);
  }, [over]);

  const stateOf = (at: number): CardProps['state'] => {
    if (game.by[at]! >= 0) return shown?.hit && shown.at.includes(at) && left < table.n ? 'match' : 'gone';
    return game.open.includes(at) ? 'open' : missed.includes(at) ? 'miss' : undefined;
  };
  const move = (event: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[event.key];
    if (!by) return;
    event.preventDefault();
    let to = readAt(focus) + by;
    while (to >= 0 && to < count && game.by[placeAt(to)]! >= 0) to += by;
    if (to < 0 || to >= count) return;
    const at = placeAt(to);
    setFocus(at);
    box.current!.querySelector<HTMLElement>(`[data-card="${game.cards[at]!}"]`)!.focus();
  };
  const where = (at: number) => `row ${Math.floor(readAt(at) / cols) + 1}, column ${(readAt(at) % cols) + 1}`;
  const able = new Set(moves?.flatMap((one) => ('at' in one ? [one.at] : [])));
  const first = game.by[focus]! < 0 ? focus : game.by.findIndex((who) => who < 0);
  const newest = game.open.at(-1) ?? shown?.at.at(-1);

  if (ended) return <Found {...props} />;
  return (
    <div class="memory" ref={box} role="group" aria-label="The cards" onKeyDown={move}>
      <div class="memory-cards" key={table.round} style={{ '--cols': cols, '--rows': rows, '--high': HIGH, '--gap': GAP, '--turn': `${TURN}ms` }} data-across={across || undefined}>
        {game.faces.map((seen, at) => {
          const state = stateOf(at);
          const face = game.looking && table.paused ? null : seen !== null && !game.looking && !over && !state ? null : seen;
          return (
            <Card
              key={game.cards[at]} id={game.cards[at]!} face={face} state={state} moved={game.swap?.includes(at) ?? false} tab={at === first}
              label={state === 'gone' ? 'gone' : `${face === null ? 'Face down' : name(face)}, ${where(at)}`} can={able.has(at)}
              onTap={() => {
                setFocus(at);
                if (missed.includes(at)) {
                  if (performance.now() - missedAt.current < REGARD) return;
                  setShut(table.n);
                  kit.sound('flip');
                } else void turnUp(at);
              }}
            />
          );
        })}
      </div>
      {game.looking && <Look key={table.round} props={props} />}
      <p class="heard" aria-live="polite">
        {newest !== undefined && game.faces[newest] ? `${name(game.faces[newest]!)}. ${shown ? (shown.hit ? `${seats[shown.seat]!.you ? 'You' : seats[shown.seat]!.name} found a match.` : 'No match.') : ''}` : ''}
        {game.swap && ` The cards at ${game.swap.map(where).join(' and ')} changed places.`}
      </p>
    </div>
  );
}

/** How much of the first look is left. */
function Look({ props: { options, table, now } }: { props: Props }) {
  const whole = (options.look as number) * 1000;
  const past = whole - Math.max(0, table.wakes - (table.paused || now()));
  return <i class="memory-look" data-held={table.paused ? '' : undefined} style={{ animationDuration: `${whole}ms`, animationDelay: `${-Math.max(0, past)}ms` }} />;
}

/** Two cards change places: one goes over the other. */
function swap(box: HTMLElement, cards: number[]): void {
  const [a, b] = cards.map((card) => box.querySelector<HTMLElement>(`[data-card="${card}"]`)!) as [HTMLElement, HTMLElement];
  const dx = a.offsetLeft - b.offsetLeft, dy = a.offsetTop - b.offsetTop;
  const far = Math.hypot(dx, dy);
  const go = (el: HTMLElement, way: number) => {
    // A little out of the straight line, so that they pass and do not cross.
    const [sx, sy] = [(-dy / far) * el.offsetWidth * 0.35 * way, (dx / far) * el.offsetWidth * 0.35 * way];
    el.animate(
      [
        { translate: `${dx * way}px ${dy * way}px`, scale: '1', zIndex: 5 },
        { translate: `${dx * way}px ${dy * way}px`, scale: way > 0 ? '1.14' : '1.05', zIndex: 5, offset: 0.16 },
        { translate: `${(dx * way) / 2 + sx}px ${(dy * way) / 2 + sy}px`, scale: way > 0 ? '1.14' : '1.05', zIndex: 5, offset: 0.52 },
        { translate: '0 0', scale: way > 0 ? '1.14' : '1.05', zIndex: 5, offset: 0.88 },
        { translate: '0 0', scale: '1', zIndex: 5 },
      ],
      { duration: 1150, delay: 850, easing: 'ease-in-out', fill: 'backwards' },
    );
  };
  // Each comes from where the other lies now.
  go(b, 1);
  go(a, -1);
}

/** A matched card goes to its player's name, or, for one who plays alone, up and away. */
async function leave(card: HTMLElement, to: DOMRect | null, late: number): Promise<void> {
  const here = card.getBoundingClientRect();
  const way = to ? `${to.left + Math.min(to.width / 2, 60) - here.left - here.width / 2}px ${to.top + to.height / 2 - here.top - here.height / 2}px` : `0 ${-here.height * 0.5}px`;
  const flight = card.animate(
    [{ translate: '0 0', scale: '1', opacity: 1, zIndex: 9 }, { opacity: 1, offset: 0.7 }, { translate: way, scale: to ? '0.3' : '0.8', opacity: 0, zIndex: 9 }],
    { duration: 420, delay: TURN + ADMIRE + late, easing: 'cubic-bezier(.5,0,.7,.6)', fill: 'both' },
  );
  await flight.finished;
  card.dataset.state = 'gone';
  flight.cancel();
}

/** The table at the end: what each player found, or for one player all of it. */
function Found({ game, seats }: Props) {
  const name = useNames();
  const alone = seats.length === 1;
  const order = seats.map((_, seat) => seat).sort((a, b) => game.won[b]! - game.won[a]!);
  const sets = (seat: number) => [...new Set(game.faces.filter((_, at) => game.by[at] === seat))] as number[];
  const high = (seat: number, long: number) => Math.max(1, Math.ceil(sets(seat).length / long));
  const lines = (long: number) => order.reduce((sum, seat) => sum + high(seat, long), 0);
  // The one with the most stands first, so of two side by side the left is the higher.
  const beside = order.reduce((sum, seat, k) => sum + (k % 2 ? 0 : high(seat, 6)), 0);
  return (
    <div class="memory-found" style={{ '--names': alone ? 0 : seats.length, '--lines': lines(6), '--lines-few': lines(4), '--lines-beside': beside }} data-few={seats.length < 3 || undefined}>
      {order.map((seat) => (
        <section key={seat}>
          {!alone && (
            <h2>
              {seats[seat]!.name} <b>{game.won[seat]}</b>
            </h2>
          )}
          <div class="memory-row">
            {sets(seat).map((face) => (
              <span class="memory-mini" key={face} role="img" aria-label={name(face)}>
                <Part name="front" />
                <Part name={`picture-${face}`} class="memory-picture" />
              </span>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function Extra({ game, of, seats }: Props & { of: number }) {
  const what = game.match === 2 ? 'pairs' : 'threes';
  if (seats.length === 1) {
    return (
      <span class="memory-count">
        <span>Turns <b>{game.turns[of]}</b></span> <span>Found <b>{game.won[of]}</b> of {game.sets}</span>
      </span>
    );
  }
  return (
    <span class="memory-count" aria-label={`${game.won[of]} ${what}`}>
      <Part name="back" />
      <b>{game.won[of]}</b>
    </span>
  );
}

function status({ game, yourTurn, over, seats, turn }: Props): string | null {
  if (over) return null;
  if (game.looking) return 'Look well. They turn over soon';
  if (!yourTurn) return null;
  const mine = seats.filter((seat) => seat.you).length;
  // On a shared device the name matters more than the advice.
  const who = mine > 1 ? `${seats[turn[0]!]!.name}: ` : '';
  const say = (text: string) => (who ? who + text[0]!.toLowerCase() + text.slice(1) : text);
  if (game.open.length === 1) return say(game.match === 2 ? 'Now find its pair' : 'Now find the other two');
  if (game.open.length === 2) return say(game.faces[game.open[0]!] === game.faces[game.open[1]!] ? 'One more of the same' : 'No match. Turn a third card to see it');
  if (game.shown?.hit && game.shown.seat === turn[0]) return say('A match. Go again');
  if (seats.length === 1) return game.swap ? 'No match. Two cards change places' : game.shown && !game.shown.hit ? 'No match. Turn the next card' : 'Turn a card';
  return who ? say('Turn a card') : 'Your turn. Turn a card';
}

export default defineView<Game, Move>({ View, Extra, status, ends: TURN + ADMIRE + 1400 });
