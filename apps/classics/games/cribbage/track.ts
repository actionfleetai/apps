// Where the holes of the board are. 1 is from one hole to the next. art.py
// drills the same holes, so a change here is a change there. Five streets of
// twenty holes, and a bend of five from each to the next. The board to 61 has three,
// and begins in the middle of the first.

const STREET = 20, ROUND = 25;
/** From the end of a street to where its bend begins; and the wood around the outermost hole. */
const LEAD = 0.6, RIM = 0.95;
/** Along a street, with a little more room after every fifth hole. */
const along = (n: number): number => n + Math.floor(n / 5) * 0.5;
const LONG = along(STREET - 1);

/** How far apart two streets are, and two lanes of one street. */
const apart = (lanes: number): number => (lanes === 3 ? 3 : 2.4);
const PITCH = [0, 0, 0.84, 0.78];
/** How far a lane is from the middle of its street: above it is less than 0, on the way to the right. */
const offset = (lane: number, lanes: number): number => (lane - (lanes - 1) / 2) * PITCH[lanes]!;

/** The board, edge to edge, and where on it the first hole of the first street is. */
export function boardOf(to: number, lanes: number): { width: number; height: number; left: number; top: number } {
  const top = RIM - offset(0, lanes);
  const left = LEAD + apart(lanes) / 2 + top;
  return { width: LONG + 2 * left, height: (to === 121 ? 4 : 2) * apart(lanes) + 2 * top, left, top };
}

/** The middle of a hole, from the top left of the board. 0 and -1 are the two before the start. */
export function holeAt(hole: number, lane: number, to: number, lanes: number): [x: number, y: number] {
  const { left, top } = boardOf(to, lanes);
  const first = to === 121 ? 0 : 10;
  const from = Math.max(hole, 1) - 1 + first;
  const street = Math.floor(from / ROUND), n = from % ROUND;
  const right = street % 2 === 0;
  const across = offset(lane, lanes) * (right ? 1 : -1);
  const y = top + street * apart(lanes);
  if (hole === to) return [left + LONG + 1.6, top + (to === 121 ? 4 : 2) * apart(lanes)];
  if (hole < 1) return [left + along(first) - 1.25 + hole * 0.85, y + across];
  if (n < STREET) return [left + (right ? along(n) : LONG - along(n)), y + across];
  const turn = ((n - STREET + 0.5) / (ROUND - STREET)) * Math.PI, radius = apart(lanes) / 2 - across;
  const out = LEAD + radius * Math.sin(turn);
  return [left + (right ? LONG + out : -out), y + apart(lanes) / 2 - radius * Math.cos(turn)];
}
