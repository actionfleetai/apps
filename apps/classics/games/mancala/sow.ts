// One turn of sowing, on numbers alone. The rules play by it, the computer
// player searches with it, and the page asks it where a last seed would land.
//
// A board of n pits a side is a list of 2n + 2 counts. Pits 0 to n - 1 are the
// first player's, from their left to their right; n to 2n - 1 are the second's, from
// theirs. So they run round the board the way the seeds do. Then come the two stores.

export interface Kind {
  game: 'kalah' | 'oware' | 'relay';
  pits: number;
  capture: boolean;
  slam: 'none' | 'take';
}
export interface Turn {
  /** Where the last seed fell. */
  end: number;
  /** The pits it takes from, the first one first. */
  takes: number[];
  /** How many seeds that is. */
  took: number;
  /** Pits lifted: one, or more in a relay. */
  lifts: number;
  /** The last seed fell in the player's own store. */
  home: boolean;
}

export const storeOf = (o: Kind, seat: number): number => 2 * o.pits + seat;
export const sideOf = (o: Kind, pit: number): number => (pit < o.pits ? 0 : 1);
const across = (o: Kind, pit: number): number => 2 * o.pits - 1 - pit;

export function rowOf(o: Kind, at: number[], seat: number): number {
  let sum = 0;
  for (let pit = seat * o.pits; pit < (seat + 1) * o.pits; pit++) sum += at[pit]!;
  return sum;
}

/** Where the next seed goes after one in `place`. */
function next(o: Kind, place: number, seat: number, from: number): number {
  const n = o.pits;
  if (o.game === 'oware') {
    const to = (place + 1) % (2 * n);
    // A pit with twelve seeds or more goes round and misses itself.
    return to === from ? (to + 1) % (2 * n) : to;
  }
  if (place >= 2 * n) return seat === 0 ? n : 0;
  if (place === (seat + 1) * n - 1) return storeOf(o, seat);
  return (place + 1) % (2 * n);
}

/** Sows a pit that is not empty: changes `at`, and writes each place a seed falls to `path`. */
export function sow(o: Kind, at: number[], seat: number, pit: number, path?: number[]): Turn {
  const store = storeOf(o, seat);
  let place = pit;
  let lifts = 0;
  for (;;) {
    lifts++;
    let hand = at[place]!;
    const from = place;
    at[place] = 0;
    while (hand--) {
      place = next(o, place, seat, from);
      at[place]!++;
      path?.push(place);
    }
    // Relay: a last seed that falls among others lifts them all, on either side.
    if (o.game !== 'relay' || place >= 2 * o.pits || at[place]! === 1) break;
  }
  const home = place === store;
  const takes = home || !o.capture ? [] : o.game === 'oware' ? taken(o, at, seat, place) : pair(o, at, seat, place);
  let took = 0;
  for (const one of takes) {
    took += at[one]!;
    at[one] = 0;
  }
  at[store]! += took;
  return { end: place, takes, took, lifts, home };
}

/** Kalah: a last seed alone in a pit of your own takes itself and what lies across. */
function pair(o: Kind, at: number[], seat: number, end: number): number[] {
  const other = across(o, end);
  return sideOf(o, end) === seat && at[end] === 1 && at[other]! > 0 ? [other, end] : [];
}

/** Oware: twos and threes on the other side, going back from the last seed without a gap. */
function taken(o: Kind, at: number[], seat: number, end: number): number[] {
  const out: number[] = [];
  let sum = 0;
  for (let pit = end; pit >= 0 && sideOf(o, pit) !== seat && (at[pit] === 2 || at[pit] === 3); pit--) {
    out.push(pit);
    sum += at[pit]!;
  }
  return o.slam === 'none' && sum === rowOf(o, at, 1 - seat) ? [] : out;
}

/** The pits a seat may sow. In oware, a side without seeds must be given some, if that can be done. */
export function legal(o: Kind, at: number[], seat: number): number[] {
  const out: number[] = [];
  const feeds = o.game === 'oware' && rowOf(o, at, 1 - seat) === 0;
  for (let k = 0; k < o.pits; k++) {
    const seeds = at[seat * o.pits + k]!;
    if (seeds > 0 && (!feeds || seeds >= o.pits - k)) out.push(seat * o.pits + k);
  }
  return out;
}

// ---------- how long it is seen ----------

/** Between one seed and the next, in ms. A long relay goes faster, or nobody would wait for it. */
export const beat = (drops: number): number => Math.max(24, Math.min(140, Math.trunc(2400 / Math.max(1, drops))));
/** One seed's flight, when so many pits are lifted in the turn. */
export const flight = (lifts: number): number => Math.max(140, 320 - 20 * lifts);
/** From one taking to the next: they are lifted, and fly. */
export const TAKING = 600;
/** From the first seed lifted to the last at rest. A pit is only lifted when the seed before has landed. */
export const lasts = (drops: number, lifts: number, takings: number): number => (drops - lifts) * beat(drops) + lifts * flight(lifts) + takings * TAKING;
