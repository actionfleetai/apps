import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { arrange } from '../../kit/engines/melds/sets.ts';
import { Count, meldStatus, nameOf, Stock, type Face, type MeldProps } from '../../kit/engines/melds/view.tsx';
import { isJoker, rank, suit, type Card as Tile } from '../../kit/rules/cards.ts';
import { Button, Card, defineView, Part, useKit } from '../../kit/web/index.ts';
import { ACROSS, blocksIn, put, settle, sorted, stand, type Places, type Sort } from './rack.ts';
import type { Move, Own, View as Seen } from './rules.ts';
import { COLOURS, isWild, lawFor, meant, pairUp, tileName } from './tiles.ts';

type Props = MeldProps<Own, Move>;

// ---------- a tile ----------

/** A sign for each colour: moon, tulip, leaf, diamond. art.py cuts the same into the tiles of the cover. */
const SIGNS = {
  black: 'M16 3.2A9 9 0 1 0 20.8 15.2A7.5 7.5 0 1 1 16 3.2Z',
  red: 'M12 3C14 5 15 7 15.2 9.2C16.6 8.3 18.2 6.6 19 4.8C21.2 9 21 20 12 21C3 20 2.8 9 5 4.8C5.8 6.6 7.4 8.3 8.8 9.2C9 7 10 5 12 3Z',
  green: 'M20.5 3.5C21.5 13 17 20.5 8.5 19.2L5 22L3.2 20.2L5.6 16.8C2.5 8.5 11 3 20.5 3.5Z',
  blue: 'M12 2L20 12L12 22L4 12Z',
};
function Mark({ tile, shapes }: { tile: Tile; shapes: boolean }) {
  const colour = COLOURS[suit(tile)]!;
  return (
    <span class="mark" style={{ color: `var(--c-${colour})` }}>
      <b>{rank(tile) + 1}</b>
      {shapes && <svg viewBox="0 0 24 24" aria-hidden="true"><path d={SIGNS[colour]} /></svg>}
    </span>
  );
}
/** How each tile looks in this hand. A false joker shows the tile it counts as. */
const faceOf = ({ game: { own: { joker }, o } }: Props): Face => (tile) => ({
  part: isJoker(tile) ? 'false-joker' : isWild(tile, joker) ? 'joker' : 'tile',
  label: isJoker(tile) ? `false joker, counts as ${tileName(joker)}` : `${tileName(tile)}${isWild(tile, joker) ? ', a joker' : ''}`,
  class: isJoker(tile) ? 'false' : '',
  children: <Mark tile={meant(tile, joker)} shapes={o.shapes} />,
});

// ---------- the table ----------

/** What one player discarded: only the last tile can be seen. */
function Thrown({ of, face, drop, ...props }: Props & { of: number; face: Face; drop: Tile | null }) {
  const { game: { pile, from, turn, seats }, side, moves, play, hint } = props;
  const theirs = pile.flatMap((tile, n) => (from[n] === of ? [tile] : []));
  const top = theirs.at(-1);
  const take = (of + 1) % seats === turn ? moves?.find((move) => move.take) : undefined;
  const throws = of === side && drop !== null ? moves?.find((move) => move.throw === drop) : undefined;
  const move = take ?? throws;
  const who = nameOf(props, of);
  return (
    <div class="heap">
      <button
        type="button" class={`pile discards${hint?.take && take ? ' hinted' : ''}`} data-spot={`thrown-${of}`} data-place={`Discards of ${who}`} data-can={!!move || undefined} aria-disabled={!move}
        aria-label={`Discards of ${who}, ${theirs.length} tiles${top === undefined ? '' : `, ${face(top).label} on top`}`} onClick={() => move && void play(move)}
      >
        {theirs.slice(-2).map((tile, n, all) => (
          <Card key={tile} card={tile} {...face(tile)} from={`seat-${of}`} {...(turn !== side && { gone: `seat-${turn}` })} class={`${face(tile).class}${n < all.length - 1 ? ' under' : tile === pile.at(-1) ? ' latest' : ''}`} />
        ))}
      </button>
      <small>{who}</small>
    </div>
  );
}

/** The tile turned up, and the joker that follows from it. */
function Joker({ face, ...props }: Props & { face: Face }) {
  const { own, o } = props.game;
  const show = props.moves?.find((move) => move.twin);
  return (
    <div class="joker">
      <div class="heap">
        <Card card={own.up} {...face(own.up)} from="stock" class="small" />
        {show ? <Button data-can onClick={() => void props.play(show)}>Show twin</Button> : <small class={own.shown < 0 ? '' : 'who'}>{own.shown < 0 ? 'Turned up' : own.shown === props.side && props.seat !== null ? 'You had its twin' : `${nameOf(props, own.shown)} had its twin`}</small>}
      </div>
      <svg class="then" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" /></svg>
      <div class="heap">
        {/* It is the name of a tile and not one of them, so it does not fly. */}
        <div class="card" role="img" aria-label={`The joker is ${tileName(own.joker)}`}><Part name="joker" class="card-face" /><Mark tile={own.joker} shapes={o.shapes} /></div>
        <small>Joker</small>
      </div>
    </div>
  );
}

// ---------- the rack ----------

/** In places: where the first tile of each row stands on the picture of the rack, and where the line under it goes. */
const LEFT = 0.3, ROWS = [0.12, 1.81], LINES = [1.555, 3.265];
const spotOf = (n: number): { left: string; top: string } => ({ left: `calc(var(--cell) * ${LEFT + (n % ACROSS)})`, top: `calc(var(--cell) * ${ROWS[Math.floor(n / ACROSS)]})` });

interface ShelfProps {
  places: Places;
  joker: number;
  pairs: boolean;
  picked: Tile | null;
  fresh: readonly Tile[];
  face: Face;
  onPick(tile: Tile | null): void;
  onPut(tile: Tile, to: number): void;
  /** A tile was let go over a pile. */
  onDrop(tile: Tile, spot: string): void;
}
function Shelf({ places, joker, pairs, picked, fresh, face, onPick, onPut, onDrop }: ShelfProps) {
  const kit = useKit();
  const box = useRef<HTMLDivElement>(null);
  const [held, setHeld] = useState<{ tile: Tile; x: number; y: number; over: number } | null>(null);
  const drag = useRef<{ tile: Tile; x: number; y: number; dx: number; dy: number; on: boolean } | null>(null);
  const quiet = useRef(false);
  const now = places.join();
  // The kit flies tiles from where they last were. It has to hear of it when only the rack has changed.
  useEffect(() => kit.set({}), [now]);
  const blocks = useMemo(() => blocksIn(places, joker, pairs), [now, joker, pairs]);

  /** The place under a point, or -1. */
  const placeAt = (x: number, y: number): number => {
    const around = box.current!.getBoundingClientRect(), cell = around.width / (ACROSS + 2 * LEFT);
    const col = Math.floor((x - around.left) / cell - LEFT), down = (y - around.top) / around.height;
    return down < -0.05 || down > 1.1 ? -1 : (down < 0.5 ? 0 : ACROSS) + Math.max(0, Math.min(ACROSS - 1, col));
  };
  const move = (event: PointerEvent) => {
    const one = drag.current;
    if (!one || !places.includes(one.tile)) return;
    if (!one.on && Math.hypot(event.clientX - one.x, event.clientY - one.y) < 9) return;
    one.on = true;
    const around = box.current!.getBoundingClientRect();
    setHeld({ tile: one.tile, x: event.clientX - around.left - one.dx, y: event.clientY - around.top - one.dy, over: placeAt(event.clientX, event.clientY) });
  };
  const up = (event: PointerEvent) => {
    const one = drag.current;
    drag.current = null;
    if (!one?.on) return;
    // The click that follows is not a tap.
    quiet.current = true;
    setTimeout(() => (quiet.current = false), 50);
    const to = placeAt(event.clientX, event.clientY);
    const spot = document.elementsFromPoint(event.clientX, event.clientY).map((el) => (box.current!.contains(el) ? null : el.closest<HTMLElement>('[data-spot]'))).find(Boolean);
    // First where it is now, so that it flies from there.
    kit.set({});
    requestAnimationFrame(() => {
      setHeld(null);
      if (to >= 0) onPut(one.tile, to);
      else if (spot) onDrop(one.tile, spot.dataset.spot!);
      kit.set({});
    });
  };
  // The finger may leave the rack, so the window listens.
  const latest = useRef({ move, up });
  latest.current = { move, up };
  useEffect(() => {
    const on = (event: PointerEvent) => latest.current.move(event), off = (event: PointerEvent) => latest.current.up(event);
    const stop = () => {
      drag.current = null;
      setHeld(null);
    };
    addEventListener('pointermove', on);
    addEventListener('pointerup', off);
    addEventListener('pointercancel', stop);
    return () => {
      removeEventListener('pointermove', on);
      removeEventListener('pointerup', off);
      removeEventListener('pointercancel', stop);
    };
  }, []);

  return (
    <div class="shelf" ref={box} role="group" aria-label="Your rack" data-spot="hand">
      <Part name="rack" class="wood" />
      {blocks.map(({ at, length }) => <i key={at} class="whole" style={{ ...spotOf(at), top: `calc(var(--cell) * ${LINES[Math.floor(at / ACROSS)]})`, width: `calc(var(--cell) * ${length - 0.16})` }} />)}
      {held && held.over >= 0 && <i class="aim" style={spotOf(held.over)} />}
      {picked !== null && !held && places.map((tile, n) => tile === null && (
        <button key={`place-${n}`} type="button" class="place" style={spotOf(n)} data-can aria-label={`Row ${Math.floor(n / ACROSS) + 1}, place ${(n % ACROSS) + 1}: empty`} onClick={() => onPut(picked, n)} />
      ))}
      {places.map((tile, n) => tile !== null && (
        <span
          key={tile} class={held?.tile === tile ? 'held' : ''} style={held?.tile === tile ? { left: `${held.x}px`, top: `${held.y}px` } : spotOf(n)}
          onPointerDown={(event) => {
            if (event.button) return;
            const own = event.currentTarget.getBoundingClientRect();
            drag.current = { tile, x: event.clientX, y: event.clientY, dx: event.clientX - own.left, dy: event.clientY - own.top, on: false };
          }}
        >
          <Card card={tile} {...face(tile)} from="stock" can picked={picked === tile} class={`${face(tile).class}${fresh.includes(tile) ? ' fresh' : ''}`} onTap={() => !quiet.current && onPick(picked === tile ? null : tile)} />
        </span>
      ))}
    </div>
  );
}

// ---------- all of it ----------

/** What a player did with the rack in this hand. */
interface Memory {
  /** How the rack sorts itself, until the player moves a tile. */
  sort: Sort | null;
  last: Places;
  /** The rack as it was for each hand: a move taken back brings the tiles back to their places. */
  seen: Map<string, Places>;
}
/** By side, and kept out here: where a device goes round, the table is taken away between two turns. */
const racks = new Map<number, Memory>();

/** One turn changes one tile, so a rack with less in common is that of another hand or another game. */
const recall = (side: number, hand: readonly Tile[], joker: number): Memory => {
  const old = racks.get(side);
  return old && old.last.filter((tile) => tile !== null && hand.includes(tile)).length >= 13 ? old : { sort: 'runs', last: stand(sorted(hand, 'runs', joker)), seen: new Map() };
};

const SORTS: [Sort, string][] = [['runs', 'Runs'], ['sets', 'Sets'], ['pairs', 'Pairs']];

function Table(props: Props) {
  const { game, moves, play, hint, side, seats } = props;
  const { hand, own: { joker }, o } = game;
  const kit = useKit();
  const [chosen, setPicked] = useState<Tile | null>(null);
  const [memory] = useState(() => recall(side, hand, joker));
  const { sort } = memory;
  const [, again] = useState(0);
  const face = faceOf(props);
  const picked = chosen !== null && hand.includes(chosen) ? chosen : null;
  const list: Move[] = moves ?? [];

  // A tile just drawn stands apart, and is sorted in once the turn is over.
  const name = [...hand].sort((a, b) => a - b).join();
  const places = memory.seen.get(name) ?? (sort && hand.length < 15 ? stand(sorted(hand, sort, joker)) : settle(memory.last, hand));
  useLayoutEffect(() => {
    memory.last = places;
    memory.seen.set(name, places);
    racks.set(side, memory);
  });

  useEffect(() => {
    const tile = hint?.finish ?? hint?.throw;
    if (tile !== undefined) setPicked(tile);
  }, [hint]);

  const finishes = list.filter((move) => move.finish !== undefined);
  // The tile picked, or else the best to finish with: a joker, where that counts double.
  const finish = finishes.find((move) => move.finish === picked) ?? (o.joker ? finishes.find((move) => isWild(move.finish!, joker)) : undefined) ?? finishes[0];
  const throws = picked === null ? undefined : list.find((move) => move.throw === picked);
  const stop = list.find((move) => move.stop);
  const over = Math.max(0, hand.length - 14);
  const fit = 14 - Math.max(0, arrange(hand, lawFor(joker)).dead.length - over);
  const pairs = Math.min(7, pairUp(hand, joker).pairs.length);
  const others = seats.map((_, n) => (side + n) % seats.length).slice(1);

  return (
    <div class="okey" data-watch={!hand.length || undefined}>
      <div class="across">{others.map((of) => <Thrown key={of} {...props} of={of} face={face} drop={null} />)}</div>
      <div class="middle">
        <div class="heap"><Stock {...props} /><small>Stock</small></div>
        <Joker {...props} face={face} />
        <Thrown {...props} of={side} face={face} drop={picked} />
      </div>
      {hand.length > 0 && (
        <>
          <p class="far"><span><b>{fit}</b> of 14 fit</span><span><b>{pairs}</b> of 7 pairs</span></p>
          <div class="does">
            <div class="sorts" role="group" aria-label="Sort the rack">
              {SORTS.map(([by, label]) => (
                <button
                  key={by} type="button" data-can aria-pressed={sort === by} aria-label={`Sort by ${by}`}
                  onClick={() => {
                    memory.seen = new Map([[name, stand(sorted(hand, by, joker))]]);
                    memory.sort = by;
                    again((n) => n + 1);
                    kit.sound('slide');
                  }}
                >{label}</button>
              ))}
            </div>
            <span class="acts">
              {stop && <Button data-can onClick={() => void play(stop)}>End the hand</Button>}
              {throws && <Button kind={finish ? 'plain' : 'main'} data-can onClick={() => void play(throws)}>Discard</Button>}
              {finish && <Button kind="main" data-can onClick={() => void play(finish)}>{isWild(finish.finish!, joker) ? 'Finish, joker last' : 'Finish'}</Button>}
            </span>
          </div>
          <Shelf
            places={places} joker={joker} pairs={sort === 'pairs'} picked={picked} fresh={game.got} face={face} onPick={setPicked}
            onPut={(tile, to) => {
              memory.seen.set(name, put(places, tile, to));
              memory.sort = null;
              setPicked(null);
              again((n) => n + 1);
            }}
            onDrop={(tile, spot) => {
              const move = spot === `thrown-${side}` ? list.find((one) => one.throw === tile) : spot === 'stock' ? list.find((one) => one.finish === tile) : undefined;
              if (move) void play(move);
            }}
          />
        </>
      )}
    </div>
  );
}

/** How the hand ended, in a line. */
function title(props: Props): string {
  const { end, own } = props.game;
  if (!end || end.by < 0) return 'Nobody finished: the hand is dealt again';
  return `${nameOf(props, end.by)} finished${end.how === 'pairs' ? ' with seven pairs' : ''}${own.last ? `${end.how === 'pairs' ? ' and' : ' with'} a joker last` : ''}`;
}

function View(props: Props) {
  const { game } = props;
  const { own: { joker, shown }, end, hands } = game;
  // Another hand, or another player on the same device, has another rack.
  if (game.phase !== 'count') return <Table key={`${game.no} ${props.side}`} {...props} />;
  return (
    <div class="okey ended">
      <Count
        {...props} title={title(props)} face={faceOf(props)}
        outcome={(seat) => {
          const pairs = pairUp(hands![seat]!, joker), best = arrange(hands![seat]!, lawFor(joker));
          const twin = shown === seat ? 'showed the twin' : null;
          if (end!.by === seat) return { won: true, groups: end!.how === 'pairs' ? pairs.pairs : best.melds.map((meld) => meld.cards), dead: [], note: twin };
          const left = `${best.dead.length} left over`;
          return { won: false, groups: best.melds.map((meld) => meld.cards), dead: sorted(best.dead, 'sets', joker).flat(), note: twin ? `${left}, ${twin}` : left };
        }}
      />
    </div>
  );
}

function status(props: Props): string | null {
  const { game, moves, yourTurn } = props;
  if (!yourTurn || !moves) return meldStatus(props);
  const top = game.pile.at(-1);
  if (game.phase === 'draw') {
    if (moves.some((move) => move.stop)) return `The stock is empty: take the ${tileName(top!)}, or end the hand`;
    return moves.some((move) => move.take) ? `Draw a tile, or take the ${tileName(top!)}` : 'Draw a tile';
  }
  if (game.phase !== 'play') return meldStatus(props);
  return moves.some((move) => move.finish !== undefined) ? 'You can finish' : 'Discard a tile';
}

const Extra = ({ game, of }: Props & { of: number }) => (game.o.hands === 1 ? null : <span class="total" aria-label={`${game.scores[of]} points`}>{game.scores[of]! < 0 ? `−${-game.scores[of]!}` : game.scores[of]}<i> pts</i></span>);

export default defineView<Seen, Move>({ View, Extra, status, hint: true, ends: 3200 });
