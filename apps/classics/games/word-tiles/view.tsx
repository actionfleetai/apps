// The board, your letters under it, and the play being laid. Until it is sent
// a play is the player's own: board.ts says what it would score, and the rules
// say whether its words are in the list.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Board, Button, defineView, Icon, Part, still, useKit, type Piece, type PlayProps } from '../../kit/web/index.ts';
import { bagOf, bonuses, middleOf, read, sum, valueOf, VALUES, WHOLE_RACK, type Bonus, type Laid, type Layout } from './board.ts';
import type { Move, Options, Turn, View as Game } from './rules.ts';

type Props = PlayProps<Game, Move>;

/** A letter in your hand. It keeps its number while it goes to the board and back. */
interface Tile {
  id: number;
  /** `?` for a blank. */
  letter: string;
}
interface Draft extends Laid {
  id: number;
}
/** Where the next letter goes. */
interface Cursor {
  at: number;
  /** 1 is across, the board's size is down. */
  step: number;
}

/** The rim of the board's picture, in squares. */
const RIM = 0.4;
/** On a phone the board comes nearer until a square is this wide, in px. */
const NEAR = 44;
const SIGNS: Record<Bonus, { part: string; said: string } | null> = {
  0: null, 1: { part: 'letter-2', said: 'letter counts twice' }, 2: { part: 'letter-3', said: 'letter counts three times' }, 3: { part: 'word-2', said: 'word counts twice' }, 4: { part: 'word-3', said: 'word counts three times' },
};
const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const list = (some: string[]) => (some.length > 1 ? `${some.slice(0, -1).join(', ')} and ${some.at(-1)}` : some[0]!);
/** Two of the same letter side by side are not cut from the same piece. */
const tileOf = (letter: string, n: number) => ['tile', 'tile-2', 'tile-3'][(letter.toLowerCase().charCodeAt(0) + n) % 3]!;

const Face = ({ letter, blank }: { letter: string; blank: boolean }) => (
  <>
    <b>{letter === '?' ? '' : letter.toUpperCase()}</b>
    {!blank && <small data-long={VALUES[letter]! > 9 || undefined}>{VALUES[letter]}</small>}
  </>
);

// ---------- your letters ----------

/** Your letters in your own order. New ones come at the end; those just played do not stay for others of the same kind. */
function useTiles(rack: string, spent: { current: Set<number> }): [Tile[], (tiles: Tile[]) => void] {
  const [, again] = useState(0);
  const held = useRef({ rack: '', next: 1, tiles: [] as Tile[] });
  const now = held.current;
  if (now.rack !== rack) {
    let left = rack;
    const kept = now.tiles.filter(({ id, letter }) => {
      if (spent.current.has(id) || !left.includes(letter)) return false;
      left = left.replace(letter, '');
      return true;
    });
    now.tiles = [...kept, ...[...left].map((letter) => ({ id: now.next++, letter }))];
    now.rack = rack;
    spent.current = new Set();
  }
  return [now.tiles, (tiles) => {
    now.tiles = tiles;
    again((n) => n + 1);
  }];
}

/** Letters slide to their new place on the rack: from the board, from where they were let go, or out of the bag. */
function useSlides(root: { current: HTMLElement | null }, drafts: Draft[], dropped: { current: Map<number, DOMRect> }): void {
  const was = useRef<{ wide: number; boxes: Map<number, DOMRect> } | null>(null);
  useLayoutEffect(() => {
    const box = root.current!;
    const boxes = new Map<number, DOMRect>();
    const quiet = still() || !was.current || was.current.wide !== box.clientWidth;
    let fresh = 0;
    for (const el of box.querySelectorAll<HTMLElement>('.hold [data-tile]')) {
      for (const one of el.getAnimations()) if (one.id === 'slide') one.cancel();
      const id = Number(el.dataset.tile);
      const to = el.getBoundingClientRect();
      boxes.set(id, to);
      const isNew = !was.current?.boxes.has(id);
      const from = dropped.current.get(id) ?? was.current?.boxes.get(id) ?? box.querySelector('[data-spot="bag"]')?.getBoundingClientRect();
      if (quiet || !from) continue;
      const [dx, dy] = [from.left + from.width / 2 - to.left - to.width / 2, from.top + from.height / 2 - to.top - to.height / 2];
      if (Math.abs(dx) + Math.abs(dy) < 2) continue;
      el.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${from.width / to.width})`, zIndex: 9 }, { transform: 'none', zIndex: 9 }], { id: 'slide', duration: isNew ? 360 : 210, delay: isNew ? 250 + 70 * fresh++ : 0, easing: 'cubic-bezier(.25,.1,.2,1)', fill: 'backwards' });
    }
    for (const { id, at } of drafts) {
      const el = box.querySelector(`[data-at="${at}"]`);
      if (el) boxes.set(id, el.getBoundingClientRect());
    }
    dropped.current.clear();
    was.current = { wide: box.clientWidth, boxes };
  });
}

// ---------- what is said ----------

function tell(last: Turn, seats: Props['seats']): string {
  const mine = seats.filter((one) => one.you).length === 1;
  const who = (seat: number, first = true) => (mine && seats[seat]!.you ? (first ? 'You' : 'you') : seats[seat]!.name);
  if (last.did === 'pass') return `${who(last.seat)} passed`;
  if (last.did === 'swap') return `${who(last.seat)} swapped ${count(last.many, 'letter')}`;
  if (last.did === 'play') return `${who(last.seat)} laid ${list(last.words.map((one) => one.word.toUpperCase()))} for ${last.score}`;
  if (last.wrong.length) return `${list(last.wrong.map((one) => `“${one.toUpperCase()}”`))} ${last.wrong.length > 1 ? 'are no words' : 'is no word'}: ${who(last.of, false)} took it back`;
  return `${list(last.words.map((one) => `“${one.toUpperCase()}”`))} ${last.words.length > 1 ? 'are' : 'is'} right: ${who(last.seat, false)} lost the turn`;
}

/** Which letters are still to come: in the bag, or on the other racks. */
function Unseen({ game, tiles, onClose }: { game: Game; tiles: Tile[]; onClose?(): void }) {
  const left: Record<string, number> = {};
  for (const one of bagOf(game.o.size, game.o.blanks)) left[one] = (left[one] ?? 0) + 1;
  for (const cell of game.cells) if (cell) left[/[A-Z]/.test(cell) ? '?' : cell]!--;
  for (const { letter } of tiles) left[letter]!--;
  const others = game.counts.reduce((all, one) => all + one, 0) - tiles.length;
  return (
    <section class="unseen" aria-label="Letters still to come">
      <header>
        <b>Still to come</b>
        {onClose && <Button kind="quiet" icon="close" aria-label="Close" data-can onClick={onClose} />}
      </header>
      <ul>
        {Object.entries(left).filter(([letter]) => letter !== '?').map(([letter, many]) => (
          <li key={letter} data-none={!many || undefined} aria-label={`${letter}: ${many}`}><b>{letter.toUpperCase()}</b>{many}</li>
        ))}
        {game.o.blanks > 0 && <li class="wide" data-none={!left['?'] || undefined}><b>Blank</b>{left['?']}</li>}
      </ul>
      <p>{game.bag} in the bag{others > 0 && `, ${others} on ${game.counts.length > 2 ? 'the other racks' : 'the other rack'}`}</p>
    </section>
  );
}

/** What the letters that were left did to the points, once it is over. They count nothing when someone gave up. */
function Ending({ game, seats }: Props) {
  const { end, racks, scores } = game;
  return (
    <ol class="ending" aria-label="Letters left">
      {racks!.map((rack, seat) => {
        const change = end ? scores[seat]! - end.before[seat]! : 0;
        return (
          <li key={seat}>
            <b>{seats[seat]!.you && seats.filter((one) => one.you).length === 1 ? 'You' : seats[seat]!.name}</b>
            <span class="rest">{rack ? [...rack].map((letter, n) => <i key={n} class="small-tile"><Part name={tileOf(letter, n)} /><b>{letter === '?' ? '' : letter.toUpperCase()}</b></i>) : 'All letters laid'}</span>
            {end && <span class="num">{change > 0 ? `+${change}` : change < 0 ? `−${-change}` : '0'}</span>}
          </li>
        );
      })}
    </ol>
  );
}

// ---------- the table ----------

function View(props: Props) {
  const { game, seat, yourTurn, over, hint, seats, table } = props;
  const kit = useKit();
  const o = game.o as Options;
  const { size } = o;
  const bonus = bonuses(size, o.layout as Layout);
  const empty = game.cells.every((cell) => !cell);
  const plays = seat !== null && !over;

  const root = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const spent = useRef(new Set<number>());
  const dropped = useRef(new Map<number, DOMRect>());
  const [tiles, setTiles] = useTiles(game.rack, spent);
  const [laid, setLaid] = useState<Draft[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  const [chosen, setCursor] = useState<Cursor | null>(null);
  /** A blank that waits for its letter, and where it goes. */
  const [asking, setAsking] = useState<{ id: number; at: number } | null>(null);
  /** Letters to put back, while swapping. */
  const [back, setBack] = useState<number[] | null>(null);
  /** Alone, passing ends the game, so it is asked twice. */
  const [ending, setEnding] = useState(false);
  const [bag, setBag] = useState(false);
  const [refused, setRefused] = useState(false);
  const [near, setNear] = useState(false);

  // Letters may be tried out while others think. A word laid over them sends them back.
  const drafts = laid.every((one) => !game.cells[one.at] && tiles.some((tile) => tile.id === one.id)) ? laid : [];
  const cursor = !plays || back ? null : chosen && !game.cells[chosen.at] ? chosen : empty && !drafts.length && picked === null ? { at: middleOf(size), step: 1 } : null;
  const reading = useMemo(() => (drafts.length ? read(game.cells, size, bonus, drafts, o.rack) : null), [laid, game.cells, drafts.length]);
  const score = reading && typeof reading !== 'string' ? reading.score : null;
  const hold = tiles.filter((tile) => !drafts.some((one) => one.id === tile.id));
  useSlides(root, drafts, dropped);

  const change = (next: Draft[]) => {
    setLaid(next);
    setRefused(false);
    setPicked(null);
  };
  useEffect(() => {
    if (!drafts.length) {
      setLaid([]);
      setNear(false);
    }
    setBack(null);
    setEnding(false);
    setAsking(null);
    setRefused(false);
  }, [table.n]);

  // ---------- nearer, on a small screen ----------

  /** The width of a square with the whole board in sight. */
  const squareOf = () => {
    const el = field.current;
    return el ? Math.min(el.clientWidth, el.clientHeight) / (size + 2 * RIM) : NEAR;
  };
  const small = () => matchMedia('(pointer: coarse)').matches && squareOf() < 32;
  const view = useRef({ at: middleOf(size), near: false });
  const goNear = (at: number) => {
    if (!small()) return;
    view.current.at = at;
    setNear(true);
  };
  useLayoutEffect(() => {
    const el = field.current!;
    const whole = el.firstElementChild as HTMLElement;
    const from = view.current.near === near ? null : whole.getBoundingClientRect();
    view.current.near = near;
    whole.style.setProperty('--near', String(near ? Math.max(1, NEAR / squareOf()) : 1));
    if (!near) return el.scrollTo((el.scrollWidth - el.clientWidth) / 2, (el.scrollHeight - el.clientHeight) / 2);
    const unit = whole.querySelector('.board')!.clientWidth / (size + 2 * RIM);
    const board = whole.querySelector<HTMLElement>('.board')!.getBoundingClientRect();
    const now = whole.getBoundingClientRect();
    const x = board.left - now.left + (RIM + (view.current.at % size) + 0.5) * unit;
    const y = board.top - now.top + (RIM + Math.floor(view.current.at / size) + 0.5) * unit;
    if (from) el.scrollTo({ left: x - el.clientWidth / 2, top: y - el.clientHeight / 2 });
    else {
      // It follows only as far as it must.
      const edge = unit * 1.6;
      el.scrollTo({
        left: Math.min(Math.max(el.scrollLeft, x + edge - el.clientWidth), x - edge), top: Math.min(Math.max(el.scrollTop, y + edge - el.clientHeight), y - edge),
        behavior: still() ? 'instant' : 'smooth',
      });
    }
  }, [near, view.current.at]);

  // ---------- laying letters ----------

  const taken = (at: number, others = drafts) => !!game.cells[at] || others.some((one) => one.at === at);
  /** The next free square of a line, or null at the edge. */
  const onward = ({ at, step }: Cursor, others: Draft[]): Cursor | null => {
    for (let next = at + step; next < size * size && (step !== 1 || next % size); next += step) if (!taken(next, others)) return { at: next, step };
    return null;
  };
  const put = (id: number, at: number, as?: string) => {
    const tile = tiles.find((one) => one.id === id)!;
    const before = drafts.find((one) => one.id === id);
    const letter = tile.letter === '?' ? (as ?? before?.letter) : tile.letter;
    if (!letter) return setAsking({ id, at });
    const next = [...drafts.filter((one) => one.id !== id), { id, at, letter, ...(tile.letter === '?' && { blank: true }) }];
    change(next);
    setAsking(null);
    kit.sound('place');
    if (cursor?.at === at) {
      const on = onward(cursor, next);
      setCursor(on);
      if (on) goNear(on.at);
    } else goNear(at);
  };
  const takeBack = (ids: number[]) => {
    change(drafts.filter((one) => !ids.includes(one.id)));
    kit.sound('slide');
  };
  const tapSquare = (at: number) => {
    if (back) return;
    const own = drafts.find((one) => one.at === at);
    if (own) {
      takeBack([own.id]);
      return setCursor({ at, step: chosen?.step ?? 1 });
    }
    if (taken(at)) return;
    if (picked !== null) return put(picked, at);
    kit.sound('tap');
    setRefused(false);
    goNear(at);
    // The first tap on the middle only takes the arrow that lies there already.
    if (cursor?.at === at) return setCursor({ at, step: chosen && cursor.step === 1 ? size : 1 });
    // Beside a letter it goes the way that leads on from it.
    const under = at >= size && !!game.cells[at - size] && !(at % size && game.cells[at - 1]);
    const line = drafts.length > 1 && drafts.every((one) => one.at % size === drafts[0]!.at % size);
    setCursor({ at, step: under || line ? size : 1 });
  };
  const tapTile = (id: number) => {
    if (back) {
      kit.sound('tap');
      setEnding(false);
      return setBack(back.includes(id) ? back.filter((one) => one !== id) : [...back, id]);
    }
    if (cursor) return put(id, cursor.at);
    kit.sound('tap');
    setPicked(picked === id ? null : id);
  };
  const shuffle = () => {
    const mixed = [...tiles];
    for (let n = mixed.length - 1; n > 0; n--) {
      const k = Math.floor(Math.random() * (n + 1));
      [mixed[n], mixed[k]] = [mixed[k]!, mixed[n]!];
    }
    setTiles(mixed);
    kit.sound('slide');
  };
  const send = async (move: Move, gone: number[] = []) => {
    spent.current = new Set(gone);
    const said = await props.play(move);
    if (said) {
      setPicked(null);
      setCursor(null);
    } else {
      spent.current = new Set();
      setRefused(move.do === 'play');
    }
  };
  const playNow = () => void send({ do: 'play', laid: drafts.map(({ at, letter, blank }) => ({ at, letter, ...(blank && { blank }) })) }, drafts.map((one) => one.id));

  useEffect(() => {
    if (!hint) return;
    setBack(null);
    setEnding(false);
    setAsking(null);
    setNear(false);
    setCursor(null);
    if (hint.do !== 'play') {
      change([]);
      return kit.say({ swap: 'No good word: swap some letters', pass: 'Nothing fits: pass', challenge: 'That last word looks wrong', accept: 'The last word is right' }[hint.do]);
    }
    const free = [...tiles];
    change(hint.laid.map((one) => ({ ...one, id: free.splice(free.findIndex((tile) => tile.letter === (one.blank ? '?' : one.letter)), 1)[0]!.id })));
  }, [hint]);

  // A keyboard: letters go where the cursor is.
  const press = useRef<(event: KeyboardEvent) => void>(() => {});
  press.current = (event) => {
    if (!plays || back || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('.sheet')) return;
    const key = event.key.toLowerCase();
    if (asking) {
      if (/^[a-z]$/.test(key)) put(asking.id, asking.at, key);
      else if (key === 'escape') setAsking(null);
      return;
    }
    const on = document.activeElement as HTMLElement | null;
    if (/^[a-z]$/.test(key)) {
      if (!cursor) return kit.say('Choose a square first');
      // Else Enter would press the button that was clicked last, not play the word.
      if (!on?.closest('.field')) on?.blur();
      const tile = hold.find((one) => one.letter === key) ?? hold.find((one) => one.letter === '?');
      if (!tile) return kit.sound('refuse');
      put(tile.id, cursor.at, key);
    } else if (key === 'backspace' && drafts.length) {
      const last = drafts.at(-1)!;
      takeBack([last.id]);
      setCursor({ at: last.at, step: cursor?.step ?? chosen?.step ?? 1 });
    } else if (key === 'escape') {
      change([]);
      setCursor(null);
    } else if (key === 'enter' && score !== null && yourTurn && (on === document.body || on?.closest('.field'))) playNow();
    else return;
    event.preventDefault();
  };
  useEffect(() => {
    const down = (event: KeyboardEvent) => press.current(event);
    addEventListener('keydown', down);
    return () => removeEventListener('keydown', down);
  }, []);

  // ---------- dragging ----------

  const drag = useRef<{ id: number; x: number; y: number; pointer: number; on: boolean; square: number | null; edge: number } | null>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const skipClick = useRef(false);
  const [held, setHeld] = useState<number | null>(null);
  const lift = (event: PointerEvent) => (event.pointerType === 'touch' ? 34 : 0);
  /** The free square that a letter let go here falls on. */
  const squareAt = (x: number, y: number, id: number): number | null => {
    const inside = field.current!.getBoundingClientRect();
    if (x < inside.left || x > inside.right || y < inside.top || y > inside.bottom) return null;
    const box = field.current!.querySelector('.board')!.getBoundingClientRect();
    const unit = box.width / (size + 2 * RIM);
    const [px, py] = [(x - box.left) / unit - RIM - 0.5, (y - box.top) / unit - RIM - 0.5];
    let best: number | null = null;
    let least = 1;
    for (let row = Math.max(0, Math.floor(py)); row <= Math.min(size - 1, Math.ceil(py)); row++) {
      for (let col = Math.max(0, Math.floor(px)); col <= Math.min(size - 1, Math.ceil(px)); col++) {
        const far = Math.hypot(col - px, row - py);
        if (far < least && !taken(row * size + col, drafts.filter((one) => one.id !== id))) [best, least] = [row * size + col, far];
      }
    }
    return best;
  };
  const show = (square: number | null) => {
    for (const el of field.current!.querySelectorAll('[data-over]')) el.removeAttribute('data-over');
    if (square !== null) field.current!.querySelector(`[data-at="${square}"]`)?.setAttribute('data-over', '');
  };
  const down = (event: PointerEvent) => {
    skipClick.current = false;
    if (!plays || back || asking || event.button > 0) return;
    const on = event.target as HTMLElement;
    const tile = on.closest<HTMLElement>('[data-tile]')?.dataset.tile;
    const square = on.closest<HTMLElement>('.spot')?.dataset.at;
    const id = tile !== undefined ? Number(tile) : drafts.find((one) => one.at === Number(square ?? -1))?.id;
    if (id !== undefined) drag.current = { id, x: event.clientX, y: event.clientY, pointer: event.pointerId, on: false, square: null, edge: 0 };
  };
  /** Where a held letter rests at the edge of a board that is near, the board comes along. */
  const follow = (x: number, y: number) => {
    const one = drag.current;
    if (!one) return;
    cancelAnimationFrame(one.edge);
    const el = field.current!;
    const box = el.getBoundingClientRect();
    if (!near || x < box.left || x > box.right || y < box.top || y > box.bottom) return;
    const way = (at: number, from: number, to: number) => (at < from + 34 ? -1 : at > to - 34 ? 1 : 0);
    const [dx, dy] = [way(x, box.left, box.right), way(y, box.top, box.bottom)];
    if (!dx && !dy) return;
    // On its way in from the rack it only crosses the edge.
    const from = performance.now() + 260;
    const step = (now: number) => {
      if (drag.current !== one) return;
      if (now > from) {
        el.scrollBy(dx * 5, dy * 5);
        const square = squareAt(x, y, one.id);
        if (square !== one.square) show((one.square = square));
      }
      one.edge = requestAnimationFrame(step);
    };
    one.edge = requestAnimationFrame(step);
  };
  const move = (event: PointerEvent) => {
    const one = drag.current;
    if (!one || one.pointer !== event.pointerId) return;
    if (!one.on) {
      if (Math.hypot(event.clientX - one.x, event.clientY - one.y) < 7) return;
      one.on = true;
      root.current!.setPointerCapture(event.pointerId);
      setHeld(one.id);
      kit.sound('tap');
    }
    const box = root.current!.getBoundingClientRect();
    const y = event.clientY - lift(event);
    if (ghost.current) ghost.current.style.translate = `${event.clientX - box.left}px ${y - box.top}px`;
    const square = squareAt(event.clientX, y, one.id);
    if (square !== one.square) show((one.square = square));
    follow(event.clientX, y);
  };
  const up = (event: PointerEvent) => {
    const one = drag.current;
    if (!one || one.pointer !== event.pointerId) return;
    drag.current = null;
    if (!one.on) return;
    skipClick.current = true;
    setTimeout(() => (skipClick.current = false), 60);
    const y = event.clientY - lift(event);
    if (ghost.current) dropped.current.set(one.id, ghost.current.getBoundingClientRect());
    show(null);
    setHeld(null);
    if (event.type === 'pointercancel') return;
    if (one.square !== null) {
      if (picked !== null) setPicked(null);
      return put(one.id, one.square);
    }
    if (drafts.some((each) => each.id === one.id)) takeBack([one.id]);
    // Let go over the rack, it stays where it was put.
    const rest = tiles.filter((tile) => tile.id !== one.id);
    const before = [...root.current!.querySelectorAll<HTMLElement>('.hold [data-tile]')].find((el) => Number(el.dataset.tile) !== one.id && el.getBoundingClientRect().left + el.offsetWidth / 2 > event.clientX);
    if (y > root.current!.querySelector('.hold')!.getBoundingClientRect().top - 40) rest.splice(before ? rest.findIndex((tile) => tile.id === Number(before.dataset.tile)) : rest.length, 0, tiles.find((tile) => tile.id === one.id)!);
    else rest.splice(tiles.findIndex((tile) => tile.id === one.id), 0, tiles.find((tile) => tile.id === one.id)!);
    setTiles(rest);
  };

  // ---------- drawing ----------

  const last = game.last?.did === 'play' ? game.last : null;
  const face = (at: number, letter: string, blank: boolean, more: string): Piece => ({
    at, id: `on-${at}`, part: tileOf(letter, at), label: `${letter}, ${blank ? 'a blank' : count(VALUES[letter]!, 'point')}`, text: <Face letter={letter} blank={blank} />, class: `on ${blank ? 'blank ' : ''}${more}`,
  });
  const pieces: Piece[] = game.cells.flatMap((cell, at) => {
    const order = last ? last.cells.indexOf(at) : -1;
    return cell ? [{ ...face(at, cell.toLowerCase(), valueOf(cell) === 0, order >= 0 ? 'last' : ''), delay: Math.max(0, order) * 70 }] : [];
  });
  for (const one of drafts) if (one.id !== held) pieces.push(face(one.at, one.letter, !!one.blank, `draft${refused ? ' refused' : ''}`));
  const main = drafts.length ? (typeof reading === 'string' || refused ? undefined : reading!.words[0]!.cells) : last?.words[0]!.cells;
  if (main) {
    // The points lie on a free square by the word, so that they hide no letter.
    const step = main[1]! - main[0]!;
    const side = step === 1 ? size : 1;
    const beside = [...main].reverse().flatMap((at) => [[at, -side], [at, side]] as const);
    const free = (at: number, way: number) => {
      const to = at + way;
      return to >= 0 && to < size * size && (Math.abs(way) !== 1 || Math.floor(to / size) === Math.floor(at / size)) && !taken(to) && to !== cursor?.at;
    };
    // They are wider than a small square, so the squares left and right of them are best free too.
    const wide = ([at, way]: readonly [number, number]) => [-1, 1].every((one) => at === at + way + one || (at + way + one) % size === (one === 1 ? 0 : size - 1) || !taken(at + way + one));
    const spots = [[main.at(-1)!, step] as const, [main[0]!, -step] as const, ...beside].filter(([at, way]) => free(at, way));
    const [by, off] = spots.find((one) => wide(one) && !bonus[one[0] + one[1]]) ?? spots.find(wide) ?? spots[0] ?? [main.at(-1)!, 0];
    pieces.push({ at: by, id: drafts.length ? 'sum' : `sum-${table.n}`, class: `sum${drafts.length ? '' : ' told'}`, text: score ?? `+${last!.score}`, dx: Math.abs(off) === 1 ? off * 1.1 : 0, dy: Math.abs(off) === 1 ? 0 : Math.sign(off) });
  }

  const sign = chosen && cursor && !drafts.length ? SIGNS[bonus[cursor.at]!] : null;
  const line = ending ? 'Letters left count against you. Finish now?'
    : back ? back.length ? `${count(back.length, 'letter')} to put back` : game.maySwap ? `Tap the letters to put back, or ${seats.length === 1 ? 'finish' : 'pass'}` : `The bag has too few letters to swap`
    : typeof reading === 'string' ? reading
    : reading && refused ? 'Not in the word list. Change it, or clear it'
    : reading ? `${reading.words.map((one) => `${one.word.toUpperCase()} ${one.score}`).join(' + ')}${reading.whole ? ` + whole rack ${WHOLE_RACK}` : ''}${reading.words.length > 1 || reading.whole ? ` = ${reading.score}` : ''}`
    : picked !== null ? 'Tap the square it goes on'
    : sign ? `Here the ${sign.said}`
    : game.last ? `${tell(game.last, seats)}${game.open && game.bag && !yourTurn && game.last.seat === seat ? '. You draw when it stands' : ''}`
    : plays ? 'Tap your letters, or drag them' : '';
  // Letters tried out while others thought must not hide that the last word can be challenged.
  const mayChallenge = game.open && yourTurn;
  const challenge = (kind: 'main' | 'plain') => <Button kind={kind} data-can onClick={() => void send({ do: 'challenge' })}>Challenge</Button>;
  const heldTile = tiles.find((one) => one.id === held);
  const heldAs = drafts.find((one) => one.id === held)?.letter ?? heldTile?.letter;

  return (
    <div
      class="crossing" ref={root} data-size={size} data-over={!!over || undefined} data-seat={seat === null ? 'none' : undefined} style={{ '--rack': o.rack }}
      onPointerDown={(event) => {
        if (bag && !(event.target as HTMLElement).closest('.over, .bag')) setBag(false);
        down(event);
      }}
      onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onClickCapture={(event) => {
        if (!skipClick.current) return;
        event.stopPropagation();
        event.preventDefault();
      }}
    >
      <div class="field" ref={field} data-near={near || undefined}>
        <div class="whole">
          <Board
            label="The board" cols={size} rows={size} art={`board-${size}`} frame={RIM} pieces={pieces} onTap={(at) => tapSquare(at as number)}
            can={(at) => plays && !back && !game.cells[at as number]}
            spot={(at) => {
              const n = at as number;
              const sign = SIGNS[bonus[n]!];
              const here = cursor?.at === n;
              const part = sign?.part ?? (n === middleOf(size) ? 'middle' : null);
              return {
                label: `row ${Math.floor(n / size) + 1}, column ${(n % size) + 1}${sign ? `, ${sign.said}` : ''}${here ? `, letters go here, ${cursor!.step === 1 ? 'across' : 'down'}` : ''}`,
                class: `${here ? `next ${cursor!.step === 1 ? 'across' : 'down'}` : ''}${drafts.some((one) => one.at === n) ? ' own' : ''}`,
                content: part && !game.cells[n] ? <Part name={part} /> : undefined,
              };
            }}
          />
        </div>
      </div>
      {asking && (
        <div class="over" role="dialog" aria-label="Which letter is the blank?">
          <header><b>Which letter is it?</b><Button kind="quiet" icon="close" aria-label="Neither" data-can onClick={() => setAsking(null)} /></header>
          <div class="alphabet">{Object.keys(VALUES).filter((one) => one !== '?').map((one) => <button key={one} type="button" data-can onClick={() => put(asking.id, asking.at, one)}>{one.toUpperCase()}</button>)}</div>
        </div>
      )}
      {bag && <div class="over"><Unseen game={game} tiles={tiles} onClose={() => setBag(false)} /></div>}
      {!over && <div class="beside"><Unseen game={game} tiles={tiles} /></div>}
      <div class="line">
        <p data-wrong={typeof reading === 'string' || refused || undefined} aria-live="polite">{line}</p>
        {near && <button type="button" class="mini" data-can onClick={() => setNear(false)}>Whole board</button>}
        <button type="button" class="mini bag" data-spot="bag" data-can aria-label={`${count(game.bag, 'letter')} in the bag. See what is still to come`} aria-expanded={bag} onClick={() => setBag(!bag)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 7h8M9 7C8 5 7 4 6 3h12c-1 1-2 2-3 4M8 7c-3 3-5 6-5 9 0 3 2 5 5 5h8c3 0 5-2 5-5 0-3-2-6-5-9" /></svg>
          {game.bag}
        </button>
      </div>
      {over ? <Ending {...props} /> : seat !== null && (
        <>
          <div class="hold" role="group" aria-label="Your letters">
            <Part name="rack" class="ledge" />
            <div>
              {hold.map(({ id, letter }) => (
                <button
                  key={id} type="button" class="loose" data-tile={id} data-can data-held={id === held || undefined} data-picked={picked === id || back?.includes(id) || undefined} aria-pressed={picked === id || back?.includes(id)}
                  aria-label={letter === '?' ? 'blank' : `${letter}, ${count(VALUES[letter]!, 'point')}`} onClick={() => tapTile(id)}
                >
                  <Part name={tileOf(letter, id)} />
                  <Face letter={letter} blank={letter === '?'} />
                </button>
              ))}
            </div>
          </div>
          <div class="keys">
            {back ? (
              <>
                <Button onClick={() => { setBack(null); setEnding(false); }} data-can>Cancel</Button>
                <Button disabled={!yourTurn} data-can={yourTurn || undefined} onClick={() => (seats.length === 1 && !ending ? setEnding(true) : void send({ do: 'pass' }))}>{seats.length > 1 ? 'Pass' : ending ? 'Yes, finish' : 'Finish'}</Button>
                <Button kind="main" disabled={!yourTurn || !back.length || !game.maySwap} data-can={(yourTurn && back.length > 0 && game.maySwap) || undefined} onClick={() => void send({ do: 'swap', letters: tiles.filter((one) => back.includes(one.id)).map((one) => one.letter).join('') }, back)}>Swap{back.length ? ` ${back.length}` : ''}</Button>
              </>
            ) : (
              <>
                {drafts.length ? <Button icon="undo" data-can onClick={() => { takeBack(drafts.map((one) => one.id)); setCursor(null); }}>Clear</Button> : <Button icon="again" data-can disabled={hold.length < 2} onClick={shuffle}>Mix</Button>}
                {game.final && yourTurn ? <Button data-can onClick={() => void send({ do: 'accept' })}>Accept</Button> : mayChallenge && drafts.length ? challenge('plain') : <Button data-can={(yourTurn && !game.final) || undefined} disabled={!yourTurn || game.final} onClick={() => { change([]); setCursor(null); setNear(false); setBag(false); setBack([]); }}>Swap or pass</Button>}
                {mayChallenge && (!drafts.length || game.final) ? challenge('main') : <Button kind="main" data-can={(yourTurn && score !== null) || undefined} disabled={!yourTurn || score === null} onClick={playNow}>Play{score !== null ? ` ${score}` : ''}</Button>}
              </>
            )}
          </div>
        </>
      )}
      {heldTile && <div class="loose ghost" ref={ghost}><Part name={tileOf(heldTile.letter, held!)} /><Face letter={heldAs!} blank={heldTile.letter === '?'} /></div>}
    </div>
  );
}

/** Beside a name: the points, and how many letters are left. */
function Extra({ game, of }: Props & { of: number }) {
  const left = game.counts[of]!;
  if (game.counts.length === 1) return <><b class="points">{game.scores[0]}</b> of {game.o.goal}</>;
  return (
    <>
      <b class="points">{game.scores[of]}</b>
      {!game.end && left < game.o.rack && <span class="left">{count(left, 'letter')}</span>}
    </>
  );
}

function status({ game, yourTurn, seats }: Props): string | null {
  if (!yourTurn) return null;
  if (game.final) return 'Challenge the last word, or accept it';
  if (seats.length > 1 && game.dry >= seats.length) return 'Your turn. The game ends if nobody lays a word';
  return game.bag ? null : 'Your turn. The bag is empty';
}

export default defineView<Game, Move>({ View, Extra, status, hint: true });
