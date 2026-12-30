// How a shape is drawn: one sawn piece, whatever is left of it. The skin has the
// material, `block-1` to `block-5`; the outline is worked out here, so that a
// shape of which a line took a part has a clean new end.
import { useId, useMemo } from 'preact/hooks';
import { useKit } from '../../kit/web/index.ts';
import type { Laid, Piece } from './rules.ts';
import { TURNS } from './shapes.ts';

type Square = readonly [number, number];

/** From the edge of a cell to the edge of a shape, and how round corners are, outside and inside. */
const INSET = 0.035;
const ROUND = 0.17;
const NOOK = 0.09;
/** The width of the picture of a material, in cells. */
const SHEET = 5.4;
const WOODS = 5;

/** The outline round some squares, moved by `dx`, `dy`. */
function outline(squares: readonly Square[], dx = 0, dy = 0): string {
  const taken = new Set(squares.map(([x, y]) => `${x},${y}`));
  interface Edge { from: Square; way: Square; of: string }
  const edges: Edge[] = squares.flatMap(([x, y]) =>
    ([[0, -1, x, y, 1, 0], [1, 0, x + 1, y, 0, 1], [0, 1, x + 1, y + 1, -1, 0], [-1, 0, x, y + 1, 0, -1]] as const).flatMap(([ax, ay, fx, fy, wx, wy]) =>
      taken.has(`${x + ax},${y + ay}`) ? [] : [{ from: [fx, fy] as const, way: [wx, wy] as const, of: `${x},${y}` }],
    ),
  );
  const left = new Set(edges);
  let path = '';
  for (const first of edges) {
    if (!left.has(first)) continue;
    const loop: Edge[] = [];
    let edge: Edge | undefined = first;
    while (edge) {
      left.delete(edge);
      loop.push(edge);
      const { from, way, of }: Edge = edge;
      const on: Edge[] = [...left].filter((one) => one.from[0] === from[0] + way[0] && one.from[1] === from[1] + way[1]);
      // Two squares that only touch at a corner stay apart.
      edge = on.find((one) => one.of === of) ?? on[0];
    }
    const corners = loop.map((edge, n) => ({ edge, before: loop.at(n - 1)!.way })).filter(({ edge, before }) => edge.way[0] !== before[0]);
    path += corners
      .map(({ edge: { from, way }, before }, n) => {
        const out = before[0] * way[1] - before[1] * way[0] > 0;
        const round = out ? ROUND : NOOK;
        const x = from[0] + INSET * (-before[1] - way[1]) + dx, y = from[1] + INSET * (before[0] + way[0]) + dy;
        const at = (sign: number, [wx, wy]: Square) => `${(x + sign * wx * round).toFixed(3)} ${(y + sign * wy * round).toFixed(3)}`;
        return `${n ? 'L' : 'M'}${at(-1, before)}Q${x.toFixed(3)} ${y.toFixed(3)} ${at(1, way)}`;
      })
      .join('') + 'Z';
  }
  return path;
}

/** The squares of a shape, from its top left corner. */
export const squaresOf = ({ form, turn }: Pick<Piece, 'form' | 'turn'>): readonly Square[] => TURNS[form]![turn]!.squares;

interface BlockProps {
  piece: Piece;
  /** Those that are left, if not all. */
  squares?: readonly Square[];
  x?: number;
  y?: number;
  class?: string;
}
/** What lies under a shape: its shadow, and the side that looks at you. */
export function Foot({ piece, squares = squaresOf(piece), x = 0, y = 0 }: BlockProps) {
  const d = outline(squares);
  return (
    <g transform={`translate(${x} ${y})`}>
      <path class="cast" d={d} transform="translate(.035 .1)" />
      <path class={`side side-${(piece.n % WOODS) + 1}`} d={d} transform="translate(0 .055)" />
    </g>
  );
}
/** Its top. In cells, inside an SVG. */
export function Block({ piece, squares = squaresOf(piece), x = 0, y = 0, class: extra }: BlockProps) {
  const { skin } = useKit();
  const id = useId();
  const { wide, high } = TURNS[piece.form]![piece.turn]!;
  // Each is sawn from its own place on the plank, along the grain.
  const spare = (length: number, salt: number) => -((piece.n * salt) % 1) * (SHEET - length);
  const upright = high > wide;
  const sheet = upright ? `translate(${wide} 0) rotate(90) translate(${spare(high, 0.618)} ${spare(wide, 0.377)})` : `translate(${spare(wide, 0.618)} ${spare(high, 0.377)})`;
  const drawing = useMemo(() => {
    const d = outline(squares);
    const strip = (by: number) => d + outline(squares, by, by);
    return { d, light: [strip(0.022), strip(0.05)], dark: [strip(-0.022), strip(-0.05)], gloss: outline(squares, 0.12, 0.12) };
  }, [piece.form, piece.turn, squares.join(' ')]);
  return (
    <g transform={`translate(${x} ${y})`} class={extra}>
      <clipPath id={id}><path d={drawing.d} /></clipPath>
      <g clip-path={`url(#${id})`}>
        <image href={skin.parts[`block-${(piece.n % WOODS) + 1}`]?.url} width={SHEET} height={SHEET} transform={sheet} preserveAspectRatio="none" />
        {drawing.dark.map((d, n) => <path key={`d${n}`} class="dark" d={d} />)}
        {drawing.light.map((d, n) => <path key={`l${n}`} class="light" d={d} />)}
        <path class="gloss" d={drawing.gloss} />
      </g>
    </g>
  );
}

/** A shape by itself, as big as `--unit` says. */
export function Loose({ piece, class: extra }: { piece: Piece; class?: string }) {
  const { wide, high } = TURNS[piece.form]![piece.turn]!;
  return (
    <svg class={`loose ${extra ?? ''}`} viewBox={`0 0 ${wide} ${high}`} style={{ '--wide': wide, '--high': high }} aria-hidden="true">
      <Foot piece={piece} />
      <Block piece={piece} />
    </svg>
  );
}

/** The outline alone: where a shape would land. */
export const Outline = ({ piece, x, y }: { piece: Piece; x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <path class="land edge" d={outline(squaresOf(piece))} />
    <path class="land" d={outline(squaresOf(piece))} />
  </g>
);

/** A line that is about to clear. */
export const Ring = ({ squares }: { squares: readonly Square[] }) => <path class="would" d={outline(squares)} />;

/** What `cells` hold of these shapes, each in one piece. */
export function Blocks({ laid, cells, size, only, fresh }: { laid: Laid[]; cells: number[]; size: number; only?: ReadonlySet<number>; fresh?: number | undefined }) {
  const left = laid.map((piece) => {
    const x = piece.at % size, y = (piece.at - x) / size;
    return { piece, x, y, squares: squaresOf(piece).filter(([dx, dy]) => {
      const cell = piece.at + dy * size + dx;
      return cells[cell] === piece.n && (!only || only.has(cell));
    }) };
  }).filter(({ squares }) => squares.length);
  return (
    <>
      {left.map((one) => <Foot key={one.piece.n} {...one} />)}
      {left.map((one) => <Block key={one.piece.n} {...one} class={one.piece.n === fresh ? 'fresh' : ''} />)}
    </>
  );
}
