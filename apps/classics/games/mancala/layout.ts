// Where everything lies on the board, in units: one unit is the width of a pit and
// the wood beside it. A wide screen has the board lying, your pits below and your
// store at the right. A tall one has it standing, your pits at the left, your store at
// the foot, so that the pits stay large. The seeds go round against the clock in both.
// art.py cuts the boards to these same measures.

/** Each end, with a store in it. */
const END = 1.35;
/** Across both rows. */
const WIDE = 4.2;
/** From the middle line to the middle of a pit, and to its number. */
const PIT = 0.8;
const PIT_COUNT = 1.79;
/** A store is not quite in the middle: its number stands beside it. */
const STORE = 0.24;
const STORE_COUNT = 1.52;
/** Half the length and half the width of a hollow. */
const PIT_SIZE = [0.41, 0.66] as const;
const STORE_SIZE = [0.47, 1.22] as const;
export const SEED = 0.37;

type XY = readonly [number, number];

export class Layout {
  readonly long: number;
  readonly pits: number;
  readonly side: number;
  readonly upright: boolean;

  constructor(pits: number, side: number, upright: boolean) {
    this.pits = pits;
    this.side = side;
    this.upright = upright;
    this.long = pits + 2 * END;
  }
  /** Across and down. */
  get size(): XY {
    return this.upright ? [WIDE, this.long] : [this.long, WIDE];
  }
  static fits(pits: number, side: number, width: number, height: number): Layout {
    const [lying, standing] = [false, true].map((upright) => new Layout(pits, side, upright)) as [Layout, Layout];
    const unit = ({ size }: Layout) => Math.min(width / size[0], height / size[1]);
    return unit(lying) > unit(standing) ? lying : standing;
  }

  /** `along` runs towards your store. `off` is the way from the middle line to your own side. */
  private spot(along: number, off: number): XY {
    return this.upright ? [WIDE / 2 - off, along] : [along, WIDE / 2 + off];
  }
  private store(place: number, off: number): XY {
    const mine = place - 2 * this.pits === this.side;
    // The picture of the board is turned over its corner to stand, and not round: so its stores lean the other way.
    const lean = (mine ? -off : off) * (this.upright ? -1 : 1);
    return this.spot(mine ? this.long - END / 2 : END / 2, lean);
  }
  private pit(place: number, off: number): XY {
    const mine = Math.floor(place / this.pits) === this.side;
    const k = place % this.pits;
    return this.spot(END + 0.5 + (mine ? k : this.pits - 1 - k), mine ? off : -off);
  }

  /** The middle of a hollow. */
  middle(place: number): XY {
    return place < 2 * this.pits ? this.pit(place, PIT) : this.store(place, STORE);
  }
  count(place: number): XY {
    return place < 2 * this.pits ? this.pit(place, PIT_COUNT) : this.store(place, -STORE_COUNT);
  }
  /** The width and height of a hollow. */
  hollow(place: number): XY {
    const [a, b] = place < 2 * this.pits ? PIT_SIZE : STORE_SIZE;
    return this.upright ? [2 * b, 2 * a] : [2 * a, 2 * b];
  }

  /** What a tap takes: a pit with its number and half the wood beside it, or a store. The box, and at which end of it the number is. */
  reach(place: number): { box: readonly [x: number, y: number, w: number, h: number]; out: 'left' | 'right' | 'top' | 'bottom' | null } {
    const [x, y] = this.middle(place);
    const [w, h] = this.hollow(place);
    if (place >= 2 * this.pits) return { box: [x - w / 2, y - h / 2, w, h], out: null };
    const mine = Math.floor(place / this.pits) === this.side;
    const [near, far] = [PIT - PIT_SIZE[1] - 0.04, WIDE / 2];
    const long = far - near;
    return this.upright
      ? { box: [mine ? 0 : WIDE - long, y - 0.5, long, 1], out: mine ? 'left' : 'right' }
      : { box: [x - 0.5, mine ? WIDE - long : 0, 1, long], out: mine ? 'bottom' : 'top' };
  }

  /** The middle of a seed: the `n`th to fall there. They lie as if dropped, and each stays where it fell. */
  seed(place: number, n: number, seed: number): XY {
    const [x, y] = this.middle(place);
    const [w, h] = this.hollow(place);
    const luck = (k: number) => ((Math.imul(seed * 31 + place * 7 + k, 2654435761) >>> 0) / 4294967296 - 0.5) * 0.09;
    const room = [w / 2 - SEED * 0.52, h / 2 - SEED * 0.52] as const;
    let dx: number, dy: number;
    if (place < 2 * this.pits) {
      // Nine side by side, and the next ones on top of them, nearer to the middle.
      const layer = Math.floor(n / 9);
      const far = Math.sqrt(((n % 9) + 0.55) / 9) * (layer ? 0.72 : 1);
      const angle = n * 2.39996 + place * 1.7 + layer;
      [dx, dy] = [Math.cos(angle) * far, Math.sin(angle) * far];
    } else {
      // Spread evenly along it, however many they are, and anyhow across it. Its ends are round.
      const along = 2 * ((0.37 + n * 0.618034) % 1) - 1;
      const off = luck(3) * 22 * Math.sqrt(1 - Math.max(0, Math.abs(along) - 0.6) * 2);
      [dx, dy] = this.upright ? [along, off] : [off, along];
    }
    return [x + dx * room[0] + luck(1), y + dy * room[1] + luck(2)];
  }
}
