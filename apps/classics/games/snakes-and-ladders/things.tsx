// The snakes and the ladders. A board has them wherever the rules put them, so
// each is laid out of small pictures of the skin's: beads along a winding line
// for a snake, and steps, one after another, for a ladder. The numbers are here
// too, for they lie between. In units of a square.
import { useMemo } from 'preact/hooks';
import { useKit } from '../../kit/web/index.ts';
import { squareAt, type Layout } from './board.ts';

type Point = readonly [number, number];
/** The skin has snakes of so many colours. */
const COATS = 3;
const middle = (size: number, square: number): Point => {
  const [col, row] = squareAt(size, square);
  return [col + 0.5, row + 0.5];
};
const round = (n: number) => Math.round(n * 1000) / 1000;

/** The line a snake lies along, from its head to its tail: points about `gap` apart, all the same. */
export function winding(size: number, [head, tail]: readonly [number, number], gap: number): Point[] {
  const [[x, y], b] = [middle(size, head), middle(size, tail)];
  // The head lies low in its square, so that the number can be read.
  const a: Point = [x + 0.11, y + 0.13];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const long = Math.hypot(dx, dy);
  const bends = Math.max(2, Math.round(long / 1.25));
  const wide = Math.min(0.36, long * 0.16) * (head % 2 ? 1 : -1);
  const at = (t: number): Point => {
    const off = wide * Math.sin(Math.PI * bends * t);
    return [a[0] + dx * t - (dy / long) * off, a[1] + dy * t + (dx / long) * off];
  };
  // Even steps along the curve, not along the straight line.
  const fine = Array.from({ length: bends * 24 + 1 }, (_, k) => at(k / (bends * 24)));
  const sums = [0];
  for (let k = 1; k < fine.length; k++) sums.push(sums[k - 1]! + Math.hypot(fine[k]![0] - fine[k - 1]![0], fine[k]![1] - fine[k - 1]![1]));
  const count = Math.max(2, Math.round(sums.at(-1)! / gap));
  let k = 0;
  return Array.from({ length: count + 1 }, (_, n) => {
    const want = (sums.at(-1)! * n) / count;
    while (k < sums.length - 2 && sums[k + 1]! < want) k++;
    const share = Math.min(1, (want - sums[k]!) / (sums[k + 1]! - sums[k]!));
    return [fine[k]![0] + (fine[k + 1]![0] - fine[k]![0]) * share, fine[k]![1] + (fine[k + 1]![1] - fine[k]![1]) * share];
  });
}
/** How thick a snake is, so far from its head: 0 to 1. */
const thick = (t: number): number => 0.42 * (t < 0.12 ? 0.8 + t * 1.67 : 1 - 0.62 * ((t - 0.12) / 0.88) ** 2);

/** How far a picture is turned, in degrees, to point from a to b: it points up as it is. */
const lean = (a: Point, b: Point): number => (Math.atan2(b[0] - a[0], a[1] - b[1]) * 180) / Math.PI;
const lineOf = (points: readonly Point[]) => points.map(([x, y], k) => `${k ? 'L' : 'M'}${round(x)} ${round(y)}`).join('');

export function Things({ size, ladders, snakes }: Layout & { size: number }) {
  const { parts } = useKit().skin;
  return useMemo(() => {
    const picture = (name: string, x: number, y: number, w: number, h: number, turn = 0) => (
      <image href={parts[name]?.url} x={round(-w / 2)} y={round(-h / 2)} width={round(w)} height={round(h)} preserveAspectRatio="none" transform={`translate(${round(x)} ${round(y)})${turn ? ` rotate(${round(turn)})` : ''}`} />
    );
    const lying = snakes.map((snake, n) => ({ snake, line: winding(size, snake, 0.1), coat: `snake-${(n % COATS) + 1}` }));
    return (
      <g class="things">
        {ladders.map((ladder) => {
          const [[ax, ay], [bx, by]] = [middle(size, ladder[0]), middle(size, ladder[1])];
          const far = Math.hypot(bx - ax, by - ay);
          // It stands a little below the middle of its foot, and leans a little over its top.
          const long = far + 0.5, steps = Math.round(long / 0.46), each = long / steps;
          return (
            <g key={`l${ladder}`} transform={`translate(${ax} ${ay}) rotate(${round(lean([ax, ay], [bx, by]))})`}>
              <path class="shade" d={`M-0.2 0.25V${round(0.25 - long)}M0.2 0.25V${round(0.25 - long)}`} />
              {Array.from({ length: steps }, (_, k) => (
                <g key={k}>{picture('ladder', 0, 0.25 - (k + 0.5) * each, 0.62, each + 0.012)}</g>
              ))}
            </g>
          );
        })}
        {lying.map(({ snake, line, coat }) => {
          const last = line.length - 1;
          return (
            <g key={`s${snake}`}>
              <path class="shade" d={lineOf(line)} />
              {/* From the tail up, so that each bead lies on the one behind it. Light falls on all of them from the same side: only the marks are turned. */}
              {line.map((_, k) => last - k).map((k) => {
                const wide = thick(k / last);
                return <g key={k}>{picture(`${coat}-${k % 6 < 3 ? 'body' : 'band'}`, line[k]![0], line[k]![1], wide, wide)}</g>;
              })}
              {line.map((_, k) => k).filter((k) => k % 6 === 1 && k > 5 && k < last - 5).map((k) => {
                const wide = thick(k / last) * 0.62;
                return <g key={`m${k}`}>{picture(`${coat}-mark`, line[k]![0], line[k]![1], wide, wide, lean(line[k - 1]!, line[k + 1]!))}</g>;
              })}
            </g>
          );
        })}
        {/* Over what crosses their squares, for every one has to be read, and under the heads, for a face is not written on. */}
        <g class="numbers">
          {Array.from({ length: size }, (_, k) => {
            const [x, y] = squareAt(size, k + 1);
            return <text key={k} x={x + 0.07} y={y + 0.29}>{k + 1}</text>;
          })}
        </g>
        {lying.map(({ snake, line, coat }) => <g key={`h${snake}`}>{picture(`${coat}-head`, line[0]![0], line[0]![1], 0.72, 1.01, lean(line[4]!, line[0]!))}</g>)}
      </g>
    );
  }, [size, ladders, snakes, parts]);
}
