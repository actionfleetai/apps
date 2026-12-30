import { useLayoutEffect, useEffect, useRef, useState } from 'preact/hooks';
import { Button, defineView, Part, still, useKit, type PlayProps } from '../../kit/web/index.ts';
import { fit, lineUp, reach, rebend, type Room } from './layout.ts';
import { count, countWith, five, high, isDouble, low, other, tileWords, type Tile } from './tiles.ts';
import type { Move, View as Seen } from './rules.ts';

type Props = PlayProps<Seen, Move>;

const nameOf = ({ seats }: Pick<Props, 'seats'>, seat: number) => (seats[seat]!.you && seats.filter((one) => one.you).length === 1 ? 'You' : seats[seat]!.name);

// ---------- a tile ----------

/** Where the pips of each number are on an upright half, in steps from its middle. */
const DOTS: Record<number, readonly (readonly [number, number])[]> = (() => {
  const two = [[-1, -1], [1, 1]] as const, four = [...two, [1, -1], [-1, 1]] as const, six = [...four, [-1, 0], [1, 0]] as const, eight = [...six, [0, -1], [0, 1]] as const;
  const one = [[0, 0]] as const;
  return { 0: [], 1: one, 2: two, 3: [...two, ...one], 4: four, 5: [...four, ...one], 6: six, 7: [...six, ...one], 8: eight, 9: [...eight, ...one] };
})();
function Half({ pips, wide }: { pips: number; wide: boolean }) {
  const { parts } = useKit().skin;
  const name = parts[`pip-${pips}`] ? `pip-${pips}` : 'pip';
  return (
    <i class="half">
      {DOTS[pips]!.map(([x, y]) => <Part key={`${x}${y}`} name={name} style={{ '--x': wide ? -y : x, '--y': wide ? x : y }} />)}
    </i>
  );
}
/** `a` is the upper or the left half. */
function Bone({ a, b, wide = false }: { a: number; b: number; wide?: boolean }) {
  return (
    <span class="bone" data-wide={wide || undefined}>
      <Part name={wide ? 'tile-wide' : 'tile'} class="blank" />
      <Half pips={a} wide={wide} />
      <Half pips={b} wide={wide} />
    </span>
  );
}
/** Which way the higher half points, so that a tile turns as it flies from the hand to the line. */
const way = (a: number, b: number, wide: boolean) => (wide ? 90 : 0) + ((a > b) !== wide ? 0 : 180);

// ---------- motion ----------

interface Was {
  x: number;
  y: number;
  long: number;
  way: number;
}
/** Everything with `data-tile` flies, grows and turns from where it was; a new one comes from its `data-from`. */
function useFlights(root: { current: HTMLElement | null }, dropped: { current: { tile: Tile; x: number; y: number } | null }) {
  const was = useRef<{ shape: string; at: Map<string, Was> } | null>(null);
  useLayoutEffect(() => {
    const box = root.current!;
    const base = box.getBoundingClientRect();
    const shape = `${base.width}x${base.height}`;
    // A turned phone moves everything. That is not a move of the game's.
    const before = was.current?.shape === shape && !still() ? was.current.at : null;
    const now = new Map<string, Was>();
    let fresh = 0;
    for (const el of box.querySelectorAll<HTMLElement>('[data-tile]')) {
      for (const flight of el.getAnimations()) if (flight.id === 'tile') flight.cancel();
      const { left, top, width, height } = el.getBoundingClientRect();
      const to: Was = { x: left + width / 2 - base.left, y: top + height / 2 - base.top, long: Math.max(el.offsetWidth, el.offsetHeight), way: Number(el.dataset.way) };
      const name = el.dataset.tile!;
      now.set(name, to);
      if (!before) continue;
      let from = before.get(name);
      const isNew = !from;
      if (dropped.current && String(dropped.current.tile) === name && from) from = { ...from, x: dropped.current.x - base.left, y: dropped.current.y - base.top };
      if (!from) {
        const spot = box.closest('.table')?.querySelector(`[data-spot="${el.dataset.from}"]`)?.getBoundingClientRect();
        if (!spot?.width) continue;
        from = { x: spot.left + spot.width / 2 - base.left, y: spot.top + spot.height / 2 - base.top, long: to.long * 0.6, way: to.way };
      }
      const dx = from.x - to.x, dy = from.y - to.y;
      const turn = ((from.way - to.way + 540) % 360) - 180;
      const grown = from.long / to.long;
      if (Math.abs(dx) + Math.abs(dy) < 1 && !turn && Math.abs(grown - 1) < 0.01) continue;
      const played = isNew || !!turn;
      el.animate(
        [{ transform: `translate(${dx}px, ${dy}px) rotate(${turn}deg) scale(${grown})`, zIndex: played ? 40 : 1 }, { transform: 'none', zIndex: played ? 40 : 1 }],
        { id: 'tile', duration: Math.min(520, 260 + Math.hypot(dx, dy) * 0.35), delay: isNew ? fresh++ * 40 : 0, easing: 'cubic-bezier(.25,.1,.2,1)', fill: 'backwards' },
      );
    }
    dropped.current = null;
    was.current = { shape, at: now };
  });
}
function useSize(at: { current: HTMLElement | null }): { w: number; h: number } {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const measure = () => {
      const { clientWidth: w, clientHeight: h } = at.current!;
      setSize((now) => (now.w === w && now.h === h ? now : { w, h }));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(at.current!);
    return () => watch.disconnect();
  }, []);
  return size;
}

// ---------- the line ----------

function Table(props: Props & { held: Tile | null; put(move: Move): void; onAway(): void }) {
  const { game, moves, held, last, hint } = props;
  const { line, o } = game;
  const pointed = hint?.tile === held ? hint : null;
  const area = useRef<HTMLDivElement>(null);
  const { w, h } = useSize(area);
  // Where the line bends, by how many tiles were laid: it stays the same while it can,
  // and a move taken back brings back the bends from before it.
  const kept = useRef<{ key: string; rooms: Room[] } | null>(null);
  // At the end of a hand the count takes some of the height, and the line needs no more places.
  const open = !game.end;
  const key = `${game.no}/${w}/${line.ends[2]! >= 0}/${open}`;
  const laidOut = () => {
    const tiles = line.laid.length;
    const before = tiles && kept.current?.key === key ? kept.current.rooms.slice(0, tiles + 1) : [];
    const room = rebend(line, before.at(-1) ?? reach(line, w, h, o.set), w, h, open);
    kept.current = { key, rooms: Object.assign(before, { [tiles]: room }) };
    return lineUp(line, room, open);
  };
  const laid = w && h ? laidOut() : null;
  const { unit, x, y } = laid ? fit(laid.tiles, laid.ends, w, h, Math.min(w > 600 ? 68 : 44, h / 5)) : { unit: 0, x: 0, y: 0 };
  const newest = line.laid.at(-1);
  const places = held === null || !moves ? [] : moves.filter((move) => move.tile === held);
  const coin = last?.notes.find((note) => note.kind === 'coin')?.data as { points: number } | undefined;
  const box = (one: { x: number; y: number; w: number; h: number }) => ({ left: `${x + (one.x - one.w / 2) * unit}px`, top: `${y + (one.y - one.h / 2) * unit}px`, width: `${one.w * unit}px`, height: `${one.h * unit}px` });
  const halves = line.ends.filter((half) => half >= 0);
  return (
    <div class="line" ref={area} data-spot="line" role="group" aria-label={line.laid.length ? `The line, ${line.laid.length} tiles, open at ${halves.join(' and ')}` : 'The table, empty'} style={{ '--u': `${unit}px` }} onClick={(event) => event.target === event.currentTarget && props.onAway()}>
      {laid?.tiles.map((one) => {
        const isNew = one.tile === newest?.tile;
        return (
          <div key={one.tile} class={`laid${isNew ? ' last' : ''}`} style={box(one)} data-tile={one.tile} data-way={way(one.a, one.b, one.w > 1)} data-from={isNew ? `seat-${last?.seat}` : undefined} role="img" aria-label={tileWords(one.tile)}>
            <Bone a={one.a} b={one.b} wide={one.w > 1} />
            {isNew && coin && <b class="coin" key={line.laid.length}>+{coin.points}</b>}
          </div>
        );
      })}
      {laid && places.map((move) => {
        if (!line.laid.length) {
          const upright = isDouble(held!);
          return (
            <button key="first" type="button" class={`slot${pointed ? ' hinted' : ''}`} data-can style={box({ x: 0, y: 0, w: upright ? 1 : 2, h: upright ? 2 : 1 })} aria-label={`Lay the ${tileWords(held!)} here`} onClick={() => props.put(move)}>
              <Bone a={low(held!)} b={high(held!)} wide={!upright} />
            </button>
          );
        }
        const end = laid.ends.find((one) => one.end === move.end)!;
        const place = isDouble(held!) ? end.double : end.single;
        const half = line.ends[move.end!]!;
        const outer = other(held!, half);
        const points = o.fives ? five(countWith(line, held!, move.end!, o.cross)) : 0;
        return (
          <button
            key={move.end} type="button" class={`slot${pointed?.end === move.end ? ' hinted' : ''}`} data-can data-end={move.end} style={box(place)}
            aria-label={`Lay the ${tileWords(held!)} at the ${half}, ${['left', 'right', 'above', 'below'][move.end!]}${points ? `, for ${points} points` : ''}`} onClick={() => props.put(move)}
          >
            <Bone a={place.a < 0 ? outer : place.a} b={place.b < 0 ? outer : place.b} wide={place.w > 1} />
            {points > 0 && <b class="coin">+{points}</b>}
          </button>
        );
      })}
    </div>
  );
}

// ---------- your tiles ----------

/** The fewest tiles to make a row for: they do not grow as the hand goes down, which would push the line about. */
const FULL = 7;
/** The largest tiles that show them all: how many in a row, and how wide one is. */
function spread(tiles: number, w: number, h: number): { row: number; wide: number } {
  let most = { row: tiles, wide: 0 };
  for (let rows = 1; rows <= 4; rows++) {
    const row = Math.ceil(tiles / rows);
    const wide = Math.min(w > 600 ? 68 : 60, w / (Math.max(row, FULL) * 1.14), (h * (rows > 1 ? 0.27 : w > h ? 0.24 : 0.2)) / (rows * 2.1));
    if (wide > most.wide * 1.05) most = { row, wide };
  }
  return most;
}

function Hand(props: Props & { size: { w: number; h: number }; held: Tile | null; pick(tile: Tile | null): void; put(move: Move): void; dropped: { current: { tile: Tile; x: number; y: number } | null } }) {
  const { game, moves, held, hint, size, pick, put, dropped } = props;
  const { hand } = game;
  const kit = useKit();
  const can = (tile: Tile) => !!moves?.some((move) => move.tile === tile);
  const some = hand.some(can);
  const { row, wide } = spread(hand.length, size.w, size.h);
  const least = 2.1 * spread(FULL, size.w, size.h).wide;
  const press = useRef<{ tile: Tile; x: number; y: number; moved: boolean; el: HTMLElement } | null>(null);
  const dragged = useRef(false);

  /** Why this tile cannot be played now. While others play, the page says so already. */
  const refused = (el: HTMLElement) => {
    if (!moves) return;
    kit.sound('wrong');
    if (!still()) el.animate({ translate: ['0', '-5px', '5px', '-3px', '0'] }, { duration: 240 });
    const ends = [...new Set(game.line.ends.filter((half) => half >= 0))];
    kit.say(moves[0]!.draw ? 'Nothing fits: draw a tile' : moves[0]!.pass ? 'Nothing fits: you miss this turn' : ends.length ? `That tile has no ${ends.join(' and no ')}` : `The ${tileWords(game.opener)} starts`);
  };
  const tap = (tile: Tile, el: HTMLElement, byKey: boolean) => {
    if (dragged.current) return void (dragged.current = false);
    const fits = moves?.filter((move) => move.tile === tile) ?? [];
    if (!fits.length) refused(el);
    if (fits.length === 1) put(fits[0]!);
    else pick(held === tile || !fits.length ? null : tile);
    // The places come before the hand in the page, where Tab would not find them.
    if (byKey && fits.length > 1) requestAnimationFrame(() => el.closest('.dominoes')?.querySelector<HTMLElement>('.slot')?.focus());
  };
  const move = (event: PointerEvent) => {
    const one = press.current;
    if (!one) return;
    const dx = event.clientX - one.x, dy = event.clientY - one.y;
    if (!one.moved) {
      if (Math.hypot(dx, dy) < 8) return;
      one.moved = true;
      one.el.setPointerCapture(event.pointerId);
      one.el.dataset.held = '1';
      if (can(one.tile)) pick(one.tile);
    }
    one.el.style.translate = `${dx}px ${dy}px`;
  };
  const up = (event: PointerEvent) => {
    const one = press.current;
    press.current = null;
    if (!one?.moved) return;
    dragged.current = true;
    // The click after a drag comes at once, or not at all.
    setTimeout(() => (dragged.current = false));
    const { el, tile } = one;
    const at = el.getBoundingClientRect();
    const x = at.left + at.width / 2, y = at.top + at.height / 2;
    const back = () => {
      el.style.translate = '';
      delete el.dataset.held;
      if (!still()) el.animate([{ translate: `${event.clientX - one.x}px ${event.clientY - one.y}px` }, { translate: '0 0' }], { duration: 200, easing: 'ease-out' });
    };
    const area = el.closest('.dominoes')!.querySelector('.line')!;
    const fits = moves?.filter((each) => each.tile === tile) ?? [];
    const slots = [...area.querySelectorAll<HTMLElement>('.slot')].map((slot) => {
      const box = slot.getBoundingClientRect();
      return { move: fits.find((each) => String(each.end) === (slot.dataset.end ?? '0')), far: Math.hypot(box.left + box.width / 2 - x, box.top + box.height / 2 - y) };
    }).sort((a, b) => a.far - b.far);
    const over = y < area.getBoundingClientRect().bottom;
    // One place to go: anywhere on the table will do. Several: the nearest, if it is clear which.
    const to = event.type === 'pointercancel' || !over ? undefined : fits.length === 1 ? fits[0] : slots[0] && slots[0].far < at.height * 1.5 ? slots[0].move : undefined;
    if (!to) {
      if (!over) pick(null);
      else if (!fits.length && event.type !== 'pointercancel') refused(el);
      return back();
    }
    dropped.current = { tile, x, y };
    void props.play(to).then((taken) => {
      if (!taken) {
        dropped.current = null;
        back();
      }
    });
  };
  return (
    <div class="tiles" role="group" aria-label="Your tiles" style={{ '--u': `${wide}px`, '--row': row, minHeight: `${least}px` }}>
      {hand.map((tile) => (
        <button
          key={tile} type="button" class={`mine-tile${held === tile ? ' picked' : ''}${some && !can(tile) ? ' dim' : ''}${hint?.tile === tile ? ' hinted' : ''}`} data-tile={tile} data-way={0} data-from="stock"
          data-can={can(tile) || undefined} aria-disabled={!can(tile)} aria-pressed={held === tile} aria-label={tileWords(tile)} onClick={(event) => tap(tile, event.currentTarget, event.detail === 0)}
          onPointerDown={(event) => event.button === 0 && (press.current = { tile, x: event.clientX, y: event.clientY, moved: false, el: event.currentTarget })}
          onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        >
          <Bone a={high(tile)} b={low(tile)} />
        </button>
      ))}
    </div>
  );
}

// ---------- what else there is to know ----------

/** The tiles lying face down. The top ones have names, so that each one drawn flies off to whoever took it. */
function Stock({ game, moves, play, hint, side }: Props) {
  const kit = useKit();
  const can = !!moves?.some((move) => move.draw);
  const { stock, o } = game;
  if (o.draw === 'none' && !stock) return null;
  const top = Array.from({ length: Math.min(3, stock) }, (_, n) => stock - Math.min(3, stock) + n);
  // The last two may have to stay where they are.
  const free = o.draw === 'none' ? 0 : Math.max(0, stock - o.leave);
  const said = free ? 'to draw' : 'not used';
  return (
    <button type="button" class={`stock${can ? ' must' : ''}${hint?.draw ? ' hinted' : ''}`} data-spot="stock" data-can={can || undefined} aria-disabled={!can} aria-label={`${free || stock} tiles face down, ${said}`} onClick={() => (can ? void play({ draw: true }) : moves && free > 0 && kit.say('Draw only when nothing fits'))}>
      <span class="heap">
        {top.map((n) => <span key={n} class="back" data-fly={`stock-${n}`} {...(game.turn !== side && { 'data-gone': `seat-${game.turn}` })}><Part name="back" /></span>)}
      </span>
      <span class="stock-text">{can ? <b>Draw a tile</b> : null}<span>{stock ? `${free || stock} ${can ? 'left' : said}` : 'None left'}</span></span>
    </button>
  );
}

/** What just happened that cannot be seen on the table. */
function news(props: Props): string {
  const { last, game } = props;
  for (const { kind, data } of last?.notes ?? []) {
    const { seat = 0, points = 0 } = (data ?? {}) as { seat?: number; points?: number };
    const you = nameOf(props, seat) === 'You';
    if (kind === 'coin') return `${nameOf(props, seat)} ${you ? 'score' : 'scores'} ${points}`;
    if (kind === 'pass') return `${nameOf(props, seat)} ${you ? 'have' : 'has'} no ${[...new Set(game.line.ends.filter((half) => half >= 0))].join(' and no ')}`;
    if (kind === 'draw') return `${nameOf(props, seat)} ${you ? 'draw' : 'draws'}`;
  }
  return '';
}

/** What the open ends take, and in fives what they add up to. */
function Ends({ game }: Props) {
  const { line, o } = game;
  if (!line.laid.length) return <span />;
  if (o.fives) return <p class="ends">Ends <b>{count(line)}</b></p>;
  return <p class="ends">Ends <b>{line.ends[0]}</b> <b>{line.ends[1]}</b></p>;
}

/** The end of a hand: what everyone still held, and what it was worth. */
function Tally(props: Props) {
  const { game, moves, play, over } = props;
  const { end, hands, scores, o } = game;
  const order = scores.map((_, seat) => seat).sort((a, b) => end!.won[b]! - end!.won[a]! || end!.left[a]! - end!.left[b]!);
  const counts = o.points > 0 || o.fives;
  return (
    <div class="tally" data-many={scores.length > 2 || undefined}>
      <table role="table">
        <thead>
          <tr>
            <th scope="col"><span class="heard">Player</span></th>
            <th scope="col">Tiles left</th>
            <th scope="col">Pips</th>
            {counts && <th scope="col">{o.points ? `Of ${o.points}` : 'Points'}</th>}
          </tr>
        </thead>
        <tbody>
          {order.map((seat) => (
            <tr key={seat} role="row" data-won={end!.winners.includes(seat) || undefined}>
              <th scope="row" role="rowheader">{nameOf(props, seat)}</th>
              <td role="cell">
                <div class="left-over">
                  {hands![seat]!.length ? hands![seat]!.map((tile) => <span key={tile} class="small-tile" data-tile={tile} data-way={0} data-from={`seat-${seat}`} role="img" aria-label={tileWords(tile)}><Bone a={high(tile)} b={low(tile)} /></span>) : 'None'}
                </div>
              </td>
              <td class="num" role="cell" data-unit={end!.left[seat] === 1 ? 'pip' : 'pips'}>{end!.left[seat]}</td>
              {counts && <td class="num" role="cell">{end!.won[seat]! > 0 && <small>+{end!.won[seat]}</small>} <b>{scores[seat]}</b></td>}
            </tr>
          ))}
        </tbody>
      </table>
      {!over && <Button kind="main" data-can={!!moves || undefined} disabled={!moves} onClick={() => void play({ deal: true })}>Deal the next hand</Button>}
    </div>
  );
}

function View(props: Props) {
  const { game, moves, play, hint, last, seats, table } = props;
  const kit = useKit();
  const root = useRef<HTMLDivElement>(null);
  const dropped = useRef<{ tile: Tile; x: number; y: number } | null>(null);
  const size = useSize(root);
  const [picked, setPicked] = useState<{ n: number; tile: Tile } | null>(null);
  // What the player picks up comes before what the hint points at.
  const held = !moves ? null : picked?.n === table.n ? picked.tile : (hint?.tile ?? null);
  useFlights(root, dropped);

  // When there is nothing left to do but pass, it happens by itself, once that
  // was seen. Not on a shared device, nor after taking back.
  const passes = !!moves?.[0]?.pass;
  const alone = seats.filter((one) => one.you).length === 1 && !last?.notes.some((note) => note.kind === 'undo');
  useEffect(() => {
    if (!passes || !alone) return;
    const timer = setTimeout(() => void play({ pass: true }), 2200);
    return () => clearTimeout(timer);
  }, [passes && alone, table.n]);

  const pick = (tile: Tile | null) => {
    if (tile !== null) kit.sound('tap');
    setPicked(tile === null ? null : { n: table.n, tile });
  };
  const putBack = () => {
    setPicked(null);
    root.current!.querySelector<HTMLElement>('.mine-tile.picked')?.focus();
  };
  const put = (move: Move) => void play(move);
  return (
    <div class={`dominoes${game.end ? ' ended' : ''}`} ref={root} onKeyDown={(event) => event.key === 'Escape' && putBack()}>
      <Table {...props} held={held} put={put} onAway={() => setPicked(null)} />
      {game.end ? (
        <Tally {...props} />
      ) : (
        <>
          <div class="strip">
            <Stock {...props} />
            {passes ? <Button kind="main" data-can onClick={() => put({ pass: true })}>Pass</Button> : <p class="news" key={last?.n}>{news(props)}</p>}
            <Ends {...props} />
          </div>
          {game.hand.length > 0 && <Hand {...props} size={size} held={held} pick={pick} put={put} dropped={dropped} />}
        </>
      )}
    </div>
  );
}

/** Tiles left, points, and whether they drew or passed last. */
function Extra({ game, of, side }: Props & { of: number }) {
  const left = game.counts[of]!;
  const did = game.did[of];
  const partner = game.o.partners && of === (side + 2) % 4;
  return (
    <>
      <span class={`left${left === 1 && !game.end ? ' one' : ''}`} aria-label={left === 1 ? '1 tile' : `${left} tiles`}><Part name="back" />{left}</span>
      {/* A partner's points are your own, and stand beside your name. */}
      {!partner && (game.o.points > 0 || game.o.fives) && <span class="points" aria-label={`${game.scores[of]} points`}>{game.scores[of]} pts</span>}
      {partner && <span class="partner">partner</span>}
      {did && !game.end && <span class="did">{did.act === 'draw' ? `+${did.n}` : 'pass'}</span>}
    </>
  );
}

function status(props: Props): string | null {
  const { game, moves } = props;
  if (game.end) {
    const { how, winners } = game.end;
    const who = winners.map((seat) => nameOf(props, seat)).join(' and ');
    if (!winners.length) return 'Stuck, and the fewest pips are shared';
    return `${who} won this hand${how === 'stuck' ? ' with the fewest pips' : ''}`;
  }
  if (!moves) return null;
  if (moves[0]!.pass) return 'Nothing fits: you miss this turn';
  if (moves[0]!.draw) return game.drawn ? 'Not that one: draw again' : 'Nothing fits: draw a tile';
  if (!game.line.laid.length) return game.opener >= 0 ? `Start with the ${tileWords(game.opener)}` : 'Start with any tile';
  return game.drawn ? 'It fits: play it' : null;
}

export default defineView<Seen, Move>({ View, Extra, status, hint: true, ends: 2600 });
