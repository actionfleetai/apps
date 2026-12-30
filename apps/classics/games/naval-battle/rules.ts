// Naval battle: two hidden fleets, and shots called square by square. Both lay
// out their ships at the same time, then they fire in turns until one side has
// nothing left afloat.
import { choice, defineGame, div, flag, refuse, type Refusal, type Rng, type Values } from '../../kit/rules/index.ts';
import { around, arrange, cellsOf, fits, FLEETS, inside, nameOf, sureWater, type FleetName, type Known, type Ship } from './sea.ts';

const options = {
  size: choice('Sea', [[8, '8 × 8'], [10, '10 × 10'], [12, '12 × 12']], 10),
  fleet: choice<FleetName>('Fleet', [['classic', 'Classic'], ['russian', 'Russian'], ['small', 'Small'], ['large', 'Large']], 'classic', 'Classic 5-4-3-3-2, Russian 4-3-3-2-2-2-1-1-1-1, small 4-3-2-2, large 5-4-4-3-3-3-2-2.'),
  touch: flag('Ships may touch', true, 'Off: at least one square of water between ships, corners too.'),
  shots: choice('Shots a turn', [['one', 'One'], ['again', 'Again after a hit'], ['salvo', 'One for each ship']], 'one', 'One for each ship: as many shots as you have ships afloat, all at once.'),
  sunk: flag('Sunk ships are told', true, 'Off: you hear of a hit, never that the ship went down.'),
  last: flag('Show the last shots', true, 'The newest shots at each sea are pointed out.'),
};
type O = Values<typeof options>;

export interface PlaceMove {
  ships: Ship[];
}
export interface FireMove {
  /** The squares fired at: as many as the turn has shots. */
  fire: number[];
}
export type Move = PlaceMove | FireMove;

/** One side's sea: its own ships, and the shots of the other side. */
interface Sea {
  ships: Ship[];
  /** Every square fired at, in order. */
  fired: number[];
  /** How many of those came with the last move. */
  fresh: number;
}
export interface State {
  o: O;
  /** A side is ready once its ships are where it wants them. */
  ready: boolean[];
  turn: number;
  /** Until a side is ready, `ships` is an arrangement dealt to it, to keep or to change. */
  seas: Sea[];
}

export interface SeaView {
  /** The ships you may see: all of yours, and those of the other side that sank. */
  ships: (Ship & { sunk: boolean })[];
  known: Known[];
  /** The squares of the last shots here. */
  last: number[];
  /** Lengths of the ships afloat, or null when that is not told. */
  afloat: number[] | null;
}
export interface View {
  o: O;
  ready: boolean[];
  turn: number;
  /** The shots of the side to fire: 0 while the fleets are laid out. */
  shots: number;
  seas: SeaView[];
}

const fleetOf = (o: O): readonly number[] => FLEETS[o.fleet];
const hitsOf = (sea: Sea, size: number): Set<number> => {
  const ships = new Set(sea.ships.flatMap((ship) => cellsOf(ship, size)));
  return new Set(sea.fired.filter((cell) => ships.has(cell)));
};
const isSunk = (ship: Ship, fired: readonly number[], size: number): boolean => cellsOf(ship, size).every((cell) => fired.includes(cell));
const afloatIn = (sea: Sea, size: number): Ship[] => sea.ships.filter((ship) => !isSunk(ship, sea.fired, size));
const firing = (state: State): boolean => state.ready[0]! && state.ready[1]!;

function shotsOf(state: State): number {
  if (!firing(state)) return 0;
  if (state.o.shots !== 'salvo') return 1;
  const { size } = state.o;
  // Late in a long salvo game there may be fewer squares left than shots.
  return Math.min(afloatIn(state.seas[state.turn]!, size).length, size * size - state.seas[1 - state.turn]!.fired.length);
}

/** The side whose fleet is sunk, or -1. */
const lostBy = (state: State): number => (firing(state) ? state.seas.findIndex((sea) => !afloatIn(sea, state.o.size).length) : -1);

/** The ships of a move, checked and put in the fleet's order. */
function fleetFrom(ships: unknown, o: O): Ship[] | Refusal {
  const fleet = fleetOf(o);
  if (!Array.isArray(ships) || ships.length !== fleet.length) return refuse('fleet', `Your fleet has ${fleet.length} ships.`);
  const out: Ship[] = [];
  for (const ship of ships as Ship[]) {
    if (!ship || !Number.isInteger(ship.at) || !Number.isInteger(ship.size) || typeof ship.down !== 'boolean') return refuse('fleet', 'That is not a ship.');
    if (!inside(ship, o.size)) return refuse('edge', 'A ship lies over the edge of the sea.');
    if (!fits(ship, out, o)) return refuse('room', o.touch ? 'Two ships lie on one square.' : 'Ships may not touch here, not even at a corner.');
    out.push({ at: ship.at, size: ship.size, down: ship.size > 1 && ship.down });
  }
  out.sort((a, b) => b.size - a.size || a.at - b.at);
  return out.every((ship, n) => ship.size === fleet[n]) ? out : refuse('fleet', `The ships are ${fleet.join('-')} squares long.`);
}

function seaView(sea: Sea, state: State, mine: boolean, over: boolean): SeaView {
  const { size, sunk: told } = state.o;
  const hits = hitsOf(sea, size);
  const down = sea.ships.filter((ship) => isSunk(ship, sea.fired, size));
  const known = Array<Known>(size * size).fill(0);
  for (const cell of sea.fired) known[cell] = hits.has(cell) ? 2 : 1;
  const all = mine || over;
  if (all || told) for (const ship of down) for (const cell of cellsOf(ship, size)) known[cell] = 3;
  return {
    ships: (all ? sea.ships : told ? down : []).map((ship) => ({ ...ship, sunk: down.includes(ship) })),
    known,
    last: sea.fresh ? sea.fired.slice(-sea.fresh) : [],
    afloat: all || told ? (firing(state) || mine ? afloatIn(sea, size).map((ship) => ship.size) : [...fleetOf(state.o)]) : null,
  };
}

/** Another fleet that would have given the same answers to every shot so far. The same one if none is found soon. */
function anotherFleet(sea: Sea, { size, touch, sunk: told }: O, rng: Rng): Ship[] {
  const hits = hitsOf(sea, size);
  const down = sea.ships.filter((ship) => isSunk(ship, sea.fired, size));
  let tries = 400;
  const lay = (ships: Ship[], left: number[]): Ship[] | null => {
    if (tries-- <= 0) return null;
    const covered = new Set(ships.flatMap((ship) => cellsOf(ship, size)));
    const open = [...hits].find((cell) => !covered.has(cell));
    // Some variants never say how many ships sank, but a salvo has a shot for each that did not.
    if (!left.length) return open === undefined && ships.filter((ship) => isSunk(ship, sea.fired, size)).length === down.length ? ships : null;
    const places: Ship[] = [];
    for (const length of open === undefined ? left.slice(0, 1) : new Set(left)) {
      for (let at = 0; at < size * size; at++) {
        for (const way of length > 1 ? [false, true] : [false]) {
          const ship = { at, size: length, down: way };
          if (!fits(ship, ships, { size, touch })) continue;
          const cells = cellsOf(ship, size);
          if (open !== undefined && !cells.includes(open)) continue;
          if (cells.some((cell) => sea.fired.includes(cell) && !hits.has(cell)) || (told && isSunk(ship, sea.fired, size))) continue;
          places.push(ship);
        }
      }
    }
    for (const ship of rng.shuffle(places)) {
      const rest = [...left];
      rest.splice(rest.indexOf(ship.size), 1);
      const all = lay([...ships, ship], rest);
      if (all) return all;
    }
    return null;
  };
  const left = sea.ships.map((ship) => ship.size);
  if (told) for (const ship of down) left.splice(left.indexOf(ship.size), 1);
  return lay(told ? down : [], left)?.sort((a, b) => b.size - a.size || a.at - b.at) ?? sea.ships;
}

// ---------- the computer player ----------

/** For each square, in how many ways the ships still afloat could lie on it. */
function chances(sea: SeaView, o: O): number[] {
  const { size } = o;
  const blocked = sea.known.map((known) => known === 1 || known === 3);
  for (const cell of sureWater(sea.known, o)) blocked[cell] = true;
  const worth = Array<number>(size * size).fill(0);
  const wounded = sea.known.includes(2);
  // Where sinking is not told, any ship may still be afloat, and a hit with
  // another beside it belongs to their line: it says nothing of a ship across.
  const across = (cell: number, down: boolean): boolean =>
    sea.afloat === null && (down ? (cell % size > 0 && sea.known[cell - 1] === 2) || (cell % size < size - 1 && sea.known[cell + 1] === 2) : sea.known[cell - size] === 2 || sea.known[cell + size] === 2);
  for (const length of sea.afloat ?? fleetOf(o)) {
    for (let at = 0; at < size * size; at++) {
      for (const down of length > 1 ? [false, true] : [false]) {
        const ship = { at, size: length, down };
        if (!inside(ship, size)) continue;
        const cells = cellsOf(ship, size);
        if (cells.some((cell) => blocked[cell])) continue;
        const hits = cells.filter((cell) => sea.known[cell] === 2 && !across(cell, down)).length;
        if (hits === length) continue;
        // A hit beside this ship would be another ship, touching it.
        if (!o.touch && wounded && around(cells, size).some((cell) => sea.known[cell] === 2)) continue;
        // Every hit it explains makes it far more likely than a ship in open water.
        const weight = [1, 40, 400, 2000, 8000][hits]!;
        for (const cell of cells) if (sea.known[cell] === 0) worth[cell]! += weight;
      }
    }
  }
  return worth;
}

/** Squares beside a hit whose ship has not sunk: those in line with two hits, or else all round. */
function follow(sea: SeaView, o: O): number[] {
  const { size } = o;
  const beside: number[] = [];
  const inLine: number[] = [];
  // Two hits side by side may be two ships, but only where ships may touch. Where
  // sinking is not told, the line may as well be a ship that sank: leave it.
  const twoShips = o.touch && sea.afloat !== null;
  sea.known.forEach((known, cell) => {
    if (known !== 2) return;
    const round = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => {
      const col = (cell % size) + dx!, row = div(cell, size) + dy!;
      return col < 0 || row < 0 || col >= size || row >= size ? -1 : row * size + col;
    });
    const alone = !round.some((at) => sea.known[at] === 2);
    round.forEach((at, n) => {
      if (sea.known[at] !== 0) return;
      if (alone || twoShips) beside.push(at);
      // n ^ 1 is the way back.
      if (sea.known[round[n ^ 1]!] === 2) inLine.push(at);
    });
  });
  return inLine.length ? inLine : beside;
}

function aim(sea: SeaView, o: O, level: number, rng: Rng): number {
  const open = sea.known.flatMap((known, cell) => (known === 0 ? [cell] : []));
  if (level < 3) {
    const near = follow(sea, o);
    // A beginner forgets to follow a hit five times in six.
    if (near.length && (level === 2 || rng.chance(1, 6))) return rng.pick(near);
    if (level === 1) return rng.pick(open);
    const water = new Set(sureWater(sea.known, o));
    const likely = open.filter((cell) => !water.has(cell));
    return rng.pick(likely.length ? likely : open);
  }
  const worth = chances(sea, o);
  const most = Math.max(...open.map((cell) => worth[cell]!));
  return rng.pick(open.filter((cell) => worth[cell] === most));
}

function volley(view: View, seat: number, level: number, rng: Rng): number[] {
  const sea = { ...view.seas[1 - seat]!, known: [...view.seas[1 - seat]!.known] };
  const fire: number[] = [];
  while (fire.length < view.shots) {
    const cell = aim(sea, view.o, level, rng);
    fire.push(cell);
    // The shots of a salvo spread out: the next is aimed as if this one had missed.
    sea.known[cell] = 1;
  }
  return fire;
}

export const game = defineGame<typeof options, State, Move, View>({
  options,
  seats: [2, 2],
  setup: (o, _seats, ctx) => ({
    o,
    ready: [false, false],
    turn: 0,
    seas: [0, 1].map(() => ({ ships: arrange(fleetOf(o), o, ctx.rng.below), fired: [], fresh: 0 })),
  }),
  turn: (state) => (firing(state) ? [state.turn] : [0, 1].filter((seat) => !state.ready[seat])),
  moves(state) {
    // A fleet lies in millions of ways, and so do the shots of a salvo.
    if (shotsOf(state) !== 1) return null;
    const { fired } = state.seas[1 - state.turn]!;
    return Array.from({ length: state.o.size ** 2 }, (_, cell) => cell).filter((cell) => !fired.includes(cell)).map((cell) => ({ fire: [cell] }));
  },
  play(state, seat, move, ctx) {
    const { o } = state;
    if (!firing(state)) {
      const ships = fleetFrom((move as PlaceMove).ships, o);
      if (!Array.isArray(ships)) return ships;
      state.seas[seat]!.ships = ships;
      state.ready[seat] = true;
      return ctx.note('place');
    }
    const { fire } = move as FireMove;
    const shots = shotsOf(state);
    if (!Array.isArray(fire) || fire.length !== shots) return refuse('shots', shots === 1 ? 'Fire at one square.' : `Choose ${shots} squares.`);
    const sea = state.seas[1 - seat]!;
    if (fire.some((cell) => !Number.isInteger(cell) || cell < 0 || cell >= o.size * o.size)) return refuse('square', 'That is not on the sea.');
    if (new Set(fire).size !== fire.length || fire.some((cell) => sea.fired.includes(cell))) return refuse('square', 'You have fired at that square already.');
    let hits = 0;
    for (const cell of fire) {
      sea.fired.push(cell);
      const ship = sea.ships.find((one) => cellsOf(one, o.size).includes(cell));
      if (ship) hits++;
      ctx.note(!ship ? 'splash' : o.sunk && isSunk(ship, sea.fired, o.size) ? 'sink' : 'thud', { sea: 1 - seat, at: cell });
    }
    sea.fresh = fire.length;
    if (!(o.shots === 'again' && hits)) state.turn = 1 - seat;
  },
  over(state) {
    const lost = lostBy(state);
    if (lost < 0) return null;
    return { winners: [1 - lost], reason: `The whole fleet sunk with ${state.seas[lost]!.fired.length} shots` };
  },
  view(state, seat) {
    const over = lostBy(state) >= 0;
    return { o: state.o, ready: state.ready, turn: state.turn, shots: shotsOf(state), seas: state.seas.map((sea, n) => seaView(sea, state, n === seat, over)) };
  },
  redeal(state, seat, rng) {
    const sea = state.seas[1 - seat]!;
    sea.ships = anotherFleet(sea, state.o, rng);
    return state;
  },
  bot(view, { seat, level, rng }) {
    if (!view.shots) return { ships: arrange(fleetOf(view.o), view.o, rng.below) };
    return { fire: volley(view, seat, level, rng) };
  },
  // Long enough to see where the last shots fell.
  pace: (state, seat) => (firing(state) ? 1100 + 130 * Math.max(state.seas[seat]!.fresh, 1) : 700),
  say(before, seat, move) {
    if (!firing(before)) return 'Fleet ready';
    const { size, sunk: told } = before.o;
    const { fire } = move as FireMove;
    const sea = before.seas[1 - seat]!;
    const fired = [...sea.fired, ...fire];
    const hits = hitsOf({ ...sea, fired: fire }, size).size;
    const sank = told ? afloatIn(sea, size).filter((ship) => isSunk(ship, fired, size)).length : 0;
    if (fire.length === 1) return `${nameOf(fire[0]!, size)} ${sank ? 'sunk' : hits ? 'hit' : 'miss'}`;
    return `${fire.length} shots, ${hits} ${hits === 1 ? 'hit' : 'hits'}${sank ? `, ${sank} sunk` : ''}`;
  },
  undo: 'never',
  clock: true,
  hidden: true,
});
