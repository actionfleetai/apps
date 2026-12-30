// How cages are cut and coloured, in cells.
import type { Cage, Clues } from './cages.ts';

/**
 * The outline of a cage, `inset` inside its edge, with round corners. A cage
 * of four cells has no hole and never touches itself, so one line goes round.
 */
export function outline({ cells }: Cage, size: number, inset: number, round: number): string {
  const has = (x: number, y: number) => x >= 0 && x < size && cells.includes(y * size + x);
  /** By where it starts: each side of a cell with nothing beside it, the cage on its right. */
  const sides = new Map<string, readonly [number, number]>();
  for (const at of cells) {
    const [x, y] = [at % size, Math.floor(at / size)];
    if (!has(x, y - 1)) sides.set(`${x},${y}`, [1, 0]);
    if (!has(x + 1, y)) sides.set(`${x + 1},${y}`, [0, 1]);
    if (!has(x, y + 1)) sides.set(`${x + 1},${y + 1}`, [-1, 0]);
    if (!has(x - 1, y)) sides.set(`${x},${y + 1}`, [0, -1]);
  }
  const first = [cells[0]! % size, Math.floor(cells[0]! / size)] as const;
  const corners: { x: number; y: number; from: readonly [number, number]; to: readonly [number, number] }[] = [];
  let [x, y] = first;
  let from: readonly [number, number] = [0, -1];
  do {
    const to = sides.get(`${x},${y}`)!;
    // Inside is on the right of each side, so a corner moves in from both.
    if (to[0] !== from[0]) corners.push({ x: x - (from[1] + to[1]) * inset, y: y + (from[0] + to[0]) * inset, from, to });
    [x, y] = [x + to[0], y + to[1]];
    from = to;
  } while (x !== first[0] || y !== first[1]);
  const n = (value: number) => value.toFixed(3);
  return `${corners.map(({ x, y, from, to }, k) => `${k ? 'L' : 'M'}${n(x - from[0] * round)} ${n(y - from[1] * round)}Q${n(x)} ${n(y)} ${n(x + to[0] * round)} ${n(y + to[1] * round)}`).join('')}Z`;
}

/** The lines between the cells of one cage. */
export const folds = ({ cells }: Cage, size: number, inset: number): string =>
  cells
    .flatMap((at) => {
      const [x, y] = [at % size, Math.floor(at / size)];
      return [
        ...(x < size - 1 && cells.includes(at + 1) ? [`M${x + 1} ${y + inset}V${y + 1 - inset}`] : []),
        ...(cells.includes(at + size) ? [`M${x + inset} ${y + 1}H${x + 1 - inset}`] : []),
      ];
    })
    .join('');

/** A colour for each cage, 0 to 3, none beside its own kind. Four always do on a flat board. */
export function tints({ size, cages }: Clues): number[] {
  const home = new Map(cages.flatMap(({ cells }, n) => cells.map((at) => [at, n] as const)));
  const beside = cages.map(({ cells }, n) => [...new Set(cells.flatMap((at) => [at % size ? at - 1 : -1, at % size < size - 1 ? at + 1 : -1, at - size, at + size]).flatMap((at) => home.get(at) ?? []))].filter((other) => other !== n));
  const tint: number[] = cages.map(() => -1);
  const free = (n: number) => [0, 1, 2, 3].filter((one) => beside[n]!.every((other) => tint[other] !== one));
  const go = (): boolean => {
    const left = tint.flatMap((one, n) => (one < 0 ? [n] : []));
    if (!left.length) return true;
    // The one with the least choice first, so that it hardly ever has to go back.
    const n = left.reduce((best, one) => (free(one).length < free(best).length ? one : best));
    const often = (one: number) => tint.filter((other) => other === one).length;
    for (const one of free(n).sort((a, b) => often(a) - often(b))) {
      tint[n] = one;
      if (go()) return true;
    }
    tint[n] = -1;
    return false;
  };
  go();
  return tint;
}
