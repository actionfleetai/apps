import { useMemo, useState } from 'preact/hooks';
import { defineView, useKit } from '../../kit/web/index.ts';
import { NumberProgress, numberStatus, NumberTable, hintClues, type NumberProps } from '../../kit/engines/grids/view.tsx';
import { setsOf, signFor, signsOf, type Cage } from './cages.ts';
import type { Sheet } from './rules.ts';
import { folds, outline, tints } from './shapes.ts';

type Props = NumberProps<Sheet['puzzle']>;
const CAGE = 'The marked cage leaves';
const SEEN = { one: CAGE, cage: CAGE, ways: CAGE, holds: CAGE, line: 'The marked line leaves' };
/** The rim of the board picture, as a part of its width. */
const EDGE = 0.03;
/** What one line of a small phone has for the ways, in px. More are too many to read through as well. */
const LINE = 290;

function View(props: Props) {
  const { board } = props.game;
  const { puzzle, wrong } = board;
  /** A digit shown to be wrong rules out no way to fill its cage, and finishes none. */
  const cells = board.cells.map((digit, cell) => (wrong.includes(cell) ? 0 : digit));
  const { size, cages } = puzzle;
  const { skin } = useKit();
  const [at, setAt] = useState<number | null>(null);
  const cuts = useMemo(() => {
    const tint = tints(puzzle);
    return cages.map((cage, n) => ({ tint: tint[n]! + 1, edge: outline(cage, size, 0.03, 0.09), seam: outline(cage, size, 0.085, 0.07), folds: folds(cage, size, 0.13) }));
  }, [JSON.stringify(puzzle)]);
  const why = props.hint && 'why' in props.hint ? props.hint.why : undefined;
  const near = why ? why.area : at === null ? [] : board.areas.filter((area) => area.includes(at)).flat().filter((cell) => cell !== at);
  const home = (cell: number | null | undefined) => cages.findIndex((cage) => cage.cells.includes(cell ?? -1));
  // A hint outlines the cages it speaks of, not the cage of the cell it leads to. Of a line, those that lie in it.
  const clues = hintClues(props);
  const marked = [...new Set(clues.flatMap(({ rule, by }) => (rule === 'line' ? cages.flatMap(({ cells }, n) => (cells.length > 1 && cells.every((cell) => by.includes(cell)) ? [n] : [])) : rule! in SEEN ? [home(by[0])] : [])))];
  // The outline says it all where no line comes into it.
  const plain = clues.length > 0 && clues.every(({ rule }) => rule === 'one' || rule === 'cage' || rule === 'ways');
  const outlined = why ? marked : [home(at)].filter((n) => n >= 0);

  return (
    <div class={`cage-table of-${size}${plain ? ' plain' : ''}`}>
      <Ways size={size} cage={outlined.length === 1 ? cages[outlined[0]!] : undefined} cells={cells} />
      <div class="cage-room">
        <NumberTable
          {...props} label="Calcudoku board" art="board" frame={(size * EDGE) / (1 - 2 * EDGE)} onChoose={setAt}
          below={
            <g class="cages">
              {cages.map((cage, n) => {
                const { tint, edge, seam, folds } = cuts[n]!;
                return (
                  <g key={n}>
                    <clipPath id={`cage-${n}`}><path d={edge} /></clipPath>
                    <g class="cut"><image href={skin.parts[`cage-${tint}`]!.url} width={size} height={size} preserveAspectRatio="none" clip-path={`url(#cage-${n})`} /></g>
                    <g clip-path={`url(#cage-${n})`}>{cage.cells.map((cell) => near.includes(cell) && <rect key={cell} class="beside" x={cell % size} y={Math.floor(cell / size)} width="1" height="1" />)}</g>
                    <path class="rim" d={edge} />
                    <path class="fold" d={folds} />
                    <path class="seam" d={seam} />
                  </g>
                );
              })}
              {cages.map((cage, n) => {
                const held = cage.cells.map((cell) => cells[cell]!);
                const sign = held.every(Boolean) ? signFor(cage, held) : null;
                const first = cage.cells[0]!;
                return (
                  <text key={`clue${n}`} class={sign ? 'done' : ''} x={(first % size) + 0.125} y={Math.floor(first / size) + 0.115} style={{ fontSize: `${0.17 + 0.0135 * size}px` }}>
                    {cage.result}{cage.sign ?? (sign && cage.cells.length > 1 ? sign : '')}
                  </text>
                );
              })}
            </g>
          }
          above={outlined.map((n) => <path key={n} class="around" d={cuts[n]!.edge} />)}
        >
          <Clues {...props} />
        </NumberTable>
      </div>
    </div>
  );
}

/** What the outlined cage can be made of; those that its digits already rule out are struck. */
function Ways({ size, cage, cells }: { size: number; cage: Cage | undefined; cells: number[] }) {
  const lists = useMemo(() => (cage && cage.cells.length > 1 ? signsOf(cage).map((sign) => ({ sign, sets: setsOf(size, cage, sign) })).filter(({ sets }) => sets.length) : []), [cage && JSON.stringify(cage)]);
  if (!cage) return <p class="ways" />;
  const held = cage.cells.map((at) => cells[at]!).filter(Boolean);
  const fits = (set: string) => held.every((digit) => set.split(String(digit)).length > held.filter((one) => one === digit).length);
  const long = (some: typeof lists) => some.reduce((sum, { sets }) => sum + (sets.length && 24) + sets.length * (cage.cells.length * 11 + 14), 0);
  const left = long(lists) > LINE ? lists.map(({ sign, sets }) => ({ sign, sets: sets.filter(fits) })) : lists;
  return (
    <p class="ways" role="status">
      <b>{cage.result}{cage.sign}</b>
      {cage.cells.length === 1 ? <span>goes here</span> : long(left) > LINE ? <span>in {cage.cells.length} cells: {left.reduce((sum, { sets }) => sum + sets.length, 0)} ways</span> : left.map(({ sign, sets }) => sets.length > 0 && (
        <span key={sign} class="sets">
          {!cage.sign && <i>{sign}</i>}
          {sets.map((set) => <span key={set} class={`set${fits(set) ? '' : ' out'}`}>{[...set].join(' ')}</span>)}
        </span>
      ))}
    </p>
  );
}

/** The cages in words, for those who listen. */
const NAMES = { '+': 'plus', '−': 'minus', '×': 'times', '÷': 'divided' };
function Clues({ game }: Props) {
  const { size, cages } = game.board.puzzle;
  return <p class="heard">{cages.map(({ cells, result, sign }) => `${result}${sign ? ` ${NAMES[sign]}` : ''}: ${cells.map((at) => `row ${Math.floor(at / size) + 1} column ${(at % size) + 1}`).join(', ')}`).join('; ')}</p>;
}

export default defineView<Props['game'], Parameters<Props['play']>[0]>({ View, Extra: (props) => <NumberProgress {...props} timed />, status: (props) => numberStatus(props, SEEN), hint: true, timed: true });
