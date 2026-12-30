// What a stroke does to the lines on the board. The rules play by it, and the
// page shows it while the finger is still down.

/**
 * What is drawn for one pair: the pieces of line that begin at its marks, each
 * a list of cells from the mark on. One piece that holds both marks joins them.
 */
export type Pieces = number[][];

export const joined = (pieces: Pieces, [a, b]: number[]): boolean => pieces.some((piece) => piece.includes(a) && piece.includes(b));

/** What is left of a pair's pieces once other cells are taken from them. A mark alone is no piece. */
function cut(pieces: Pieces, ends: number[], taken: ReadonlySet<number>): Pieces {
  // A whole line that is cut leaves a piece at each of its marks.
  const each = joined(pieces, ends) && pieces[0].some((at) => taken.has(at)) ? [pieces[0], [...pieces[0]].reverse()] : pieces;
  return each
    .map((piece) => {
      const end = piece.findIndex((at) => taken.has(at));
      return end < 0 ? piece : piece.slice(0, end);
    })
    .filter((piece) => piece.length > 1);
}

export interface Drawn {
  lines: Pieces[];
  pair: number;
  /** The pairs whose lines were cut. */
  crossed: number[];
}
/** The lines once `path` is drawn: cells from a mark on. The mark alone takes its piece away. */
export function draw(lines: Pieces[], ends: number[][], path: number[]): Drawn {
  const pair = ends.findIndex((two) => two.includes(path[0]));
  // The piece at the other mark stays. The one at this mark, or a whole line, is drawn anew.
  const other = joined(lines[pair], ends[pair]) ? [] : (lines[pair].find((piece) => piece[0] !== path[0]) ?? []);
  // Coming to the piece from the other mark joins the two, if the path then only follows it.
  const met = path.findIndex((at) => other.includes(at));
  const way = met < 0 ? [] : other.slice(0, other.indexOf(path[met])).reverse();
  const joins = met >= 0 && path.slice(met + 1).every((at, n) => at === way[n]);
  const line = joins ? [...path.slice(0, met + 1), ...way] : path;
  const taken = new Set(line);
  const crossed = lines.flatMap((pieces, n) => (n !== pair && pieces.some((piece) => piece.some((at) => taken.has(at))) ? [n] : []));
  const next = lines.map((pieces, n) => (n === pair ? [line, ...(joins ? [] : cut([other], ends[n], taken))].filter((piece) => piece.length > 1) : crossed.includes(n) ? cut(pieces, ends[n], taken) : pieces));
  return { lines: next, pair, crossed };
}
