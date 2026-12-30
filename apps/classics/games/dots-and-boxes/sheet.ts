// The sheet of dots, in numbers: which lines go round a box, and which boxes a
// line is between. Lines across come first, row by row, then the lines down.

export interface Sheet {
  /** Boxes along a side. */
  size: number;
  /** How many lines there are. */
  lines: number;
  /** For each box, row by row: its lines above, right, below and left. */
  round: number[][];
  /** For each line: the one or two boxes it is a side of. */
  beside: number[][];
  /** Sides of the whole sheet: above, right, below and left. */
  edge: { above: number[]; right: number[]; below: number[]; left: number[] };
}

const made = new Map<number, Sheet>();

export function sheetOf(size: number): Sheet {
  const known = made.get(size);
  if (known) return known;
  const across = (row: number, col: number) => row * size + col;
  const down = (row: number, col: number) => size * (size + 1) + row * (size + 1) + col;
  const steps = Array.from({ length: size }, (_, n) => n);
  const round = steps.flatMap((row) => steps.map((col) => [across(row, col), down(row, col + 1), across(row + 1, col), down(row, col)]));
  const lines = 2 * size * (size + 1);
  const beside = Array.from({ length: lines }, (): number[] => []);
  round.forEach((sides, box) => sides.forEach((line) => beside[line]!.push(box)));
  const sheet: Sheet = {
    size, lines, round, beside,
    edge: { above: steps.map((n) => across(0, n)), right: steps.map((n) => down(n, size)), below: steps.map((n) => across(size, n)), left: steps.map((n) => down(n, 0)) },
  };
  made.set(size, sheet);
  return sheet;
}

/** The two dots a line joins, each as [column, row] from the top left. */
export function dotsOf(size: number, line: number): [number, number, number, number] {
  const many = size * (size + 1);
  if (line < many) {
    const [col, row] = [line % size, (line / size) | 0];
    return [col, row, col + 1, row];
  }
  const [col, row] = [(line - many) % (size + 1), ((line - many) / (size + 1)) | 0];
  return [col, row, col, row + 1];
}
