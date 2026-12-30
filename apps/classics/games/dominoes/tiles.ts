// One domino, and the line the dominoes make. The rules and the page both use
// this, so that both read the ends of the line alike.

/** A domino is its two halves as one number, the lower first: 56 is the six-five, 0 the double blank. */
export type Tile = number;
export const low = (tile: Tile): number => (tile / 10) | 0;
export const high = (tile: Tile): number => tile % 10;
export const isDouble = (tile: Tile): boolean => low(tile) === high(tile);
export const pips = (tile: Tile): number => low(tile) + high(tile);
export const has = (tile: Tile, half: number): boolean => low(tile) === half || high(tile) === half;
export const other = (tile: Tile, half: number): number => (low(tile) === half ? high(tile) : low(tile));
/** "6-5". */
export const tileName = (tile: Tile): string => `${high(tile)}-${low(tile)}`;
const WORDS = ['blank', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
/** "six-five", "double six", for those who listen. */
export const tileWords = (tile: Tile): string => (isDouble(tile) ? `double ${WORDS[low(tile)]}` : `${WORDS[high(tile)]}-${WORDS[low(tile)]}`);

export interface Laid {
  tile: Tile;
  /** The end it was put at: 0 left, 1 right, 2 above the crossing double, 3 below it. 0 for the first. */
  end: number;
  /** The half that points away from the middle: what the next tile there has to match. */
  out: number;
}
export interface Line {
  /** In the order they were played. */
  laid: Laid[];
  /** What each end takes, or -1 when nothing can go there. */
  ends: number[];
  /** Which of `laid` is the crossing double, or -1. */
  cross: number;
}
export const ENDS = [0, 1, 2, 3] as const;
export const empty = (): Line => ({ laid: [], ends: [-1, -1, -1, -1], cross: -1 });

const played = (line: Line, end: number, from = 1): boolean => line.laid.some((one, n) => n >= from && one.end === end);

/** Puts a tile that fits at an end. With `cross`, the first double can be built on above and below too, once both its sides are taken. */
export function lay(line: Line, tile: Tile, end: number, cross: boolean): void {
  const { laid, ends } = line;
  if (!laid.length) {
    laid.push({ tile, end: 0, out: low(tile) });
    ends[0] = low(tile);
    ends[1] = high(tile);
  } else {
    const out = other(tile, ends[end]!);
    laid.push({ tile, end, out });
    ends[end] = out;
  }
  if (!cross) return;
  if (line.cross < 0 && isDouble(tile)) line.cross = laid.length - 1;
  if (line.cross < 0 || ends[2]! >= 0) return;
  const first = laid[line.cross]!;
  if (line.cross === 0 ? played(line, 0) && played(line, 1) : played(line, first.end, line.cross + 1)) ends[2] = ends[3] = first.out;
}

/** What the open ends add up to. A double at an end counts both its halves; the arms of a cross count once they are begun. */
export function count({ laid, ends }: Line): number {
  if (laid.length < 2) return laid.length ? pips(laid[0]!.tile) : 0;
  let all = 0;
  for (const end of ENDS) {
    let tip = end < 2 ? laid[0]! : null;
    for (let n = 1; n < laid.length; n++) if (laid[n]!.end === end) tip = laid[n]!;
    if (tip) all += isDouble(tip.tile) ? 2 * ends[end]! : ends[end]!;
  }
  return all;
}
/** What the ends would add up to with one more tile. */
export function countWith(line: Line, tile: Tile, end: number, cross: boolean): number {
  const next = { laid: [...line.laid], ends: [...line.ends], cross: line.cross };
  lay(next, tile, end, cross);
  return count(next);
}
/** The points for ends that add up to a multiple of five. */
export const five = (sum: number): number => (sum % 5 === 0 ? sum : 0);
