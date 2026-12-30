// What the rules and the page both need to know of a board: which pieces are
// one group, and what a group is worth.

export type Size = '10x10' | '8x12' | '15x10';
export type Scoring = 'square' | 'times';

/** For taking every piece. */
export const BONUS = 1000;

export function sizeOf(size: Size): { cols: number; rows: number } {
  const [cols, rows] = size.split('x').map(Number) as [number, number];
  return { cols, rows };
}
/** The cells beside each cell, by its sides. */
export function beside(size: Size): number[][] {
  const { cols, rows } = sizeOf(size);
  return Array.from({ length: cols * rows }, (_, at) => {
    const col = at % cols;
    return [...(col < cols - 1 ? [at + 1] : []), ...(at + cols < cols * rows ? [at + cols] : []), ...(col ? [at - 1] : []), ...(at >= cols ? [at - cols] : [])];
  });
}
/** What a tap on this cell would take, that cell first: nothing for an empty one, or for a piece on its own. */
export function groupAt({ size, cells }: { size: Size; cells: number[] }, at: number): number[] {
  if (!cells[at]) return [];
  const near = beside(size);
  const group = [at];
  for (const cell of group) for (const next of near[cell]!) if (cells[next] === cells[at] && !group.includes(next)) group.push(next);
  return group.length > 1 ? group : [];
}
export const worthOf = (scoring: Scoring, n: number): number => (scoring === 'square' ? (n - 2) * (n - 2) : n * (n - 1));
