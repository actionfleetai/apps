import { defineView, useKit, type At, type Piece } from '../../kit/web/index.ts';
import { NumberProgress, numberStatus, NumberTable, hintClues, type NumberProps } from '../../kit/engines/grids/view.tsx';
import { sight } from './make.ts';
import type { Sheet } from './rules.ts';

type Props = NumberProps<Sheet['puzzle']>;
const SEEN = { sign: 'The marked sign leaves', line: 'The marked signs leave', rise: 'The marked clue leaves', towers: 'The marked clue leaves' };
/** Room between two cells, in cells: for a sign, or just to tell towers apart. */
const GAP = 0.36;
const LANE = 0.06;
/** A sign is a little wider than the room it lies in. */
const SIGN = 0.44;
/** The edge of the board round the cells. */
const RIM = 0.24;

function View(props: Props) {
  const kit = useKit();
  const { size, signs, edges } = props.game.board.puzzle;
  const towers = edges.length > 0;
  const gap = towers ? LANE : GAP;
  const pitch = 1 + gap;
  // Skyscrapers have a row of numbers all round.
  const margin = towers ? 0.8 : 0;
  const across = size * pitch - gap + 2 * margin;
  const cell = (at: number): [number, number] => [margin + (at % size) * pitch, margin + Math.floor(at / size) * pitch];
  const places = new Map<At, [number, number]>();
  const pieces: Piece[] = [];
  const put = (at: string, x: number, y: number, piece: Omit<Piece, 'at' | 'id'>) => {
    places.set(at, [x, y]);
    pieces.push({ at, id: at, ...piece });
  };
  // What a hint speaks of is marked: its signs, or the number at the edge.
  const clues = hintClues(props);
  const signed = (less: number, more: number) => clues.some(({ rule, by }) => (rule === 'sign' || rule === 'line') && by.includes(less) && by.includes(more));
  for (const [less, more] of signs) {
    const [[x1, y1], [x2, y2]] = [cell(less), cell(more)];
    // It points at the lesser.
    put(`s${less}-${more}`, (x1 + x2 + 1 - SIGN) / 2, (y1 + y2 + 1 - SIGN) / 2, { size: SIGN, class: signed(less, more) ? 'told' : '', part: `sign-${x1 < x2 ? 'left' : x1 > x2 ? 'right' : y1 < y2 ? 'up' : 'down'}` });
  }
  // Its cells are named as they are seen from there.
  const told = clues.flatMap(({ rule, by }) => (rule === 'towers' || rule === 'rise' ? [by.join()] : []));
  edges.forEach((clue, edge) => {
    if (!clue) return;
    const n = margin + (edge % size) * pitch, far = across - margin;
    const [x, y] = [[n, -0.1], [far - 0.1, n], [n, far - 0.1], [-0.1, n]][Math.floor(edge / size)]!;
    put(`e${edge}`, x!, y!, { class: `edge${told.includes(sight(size, edge).join()) ? ' told' : ''}`, text: clue });
  });
  return (
    <div class="wells" style={{ '--well': `url("${kit.skin.parts.well!.url}")` }}>
      <NumberTable
        {...props} label={towers ? 'Skyscrapers board' : 'Futoshiki board'} art="board" frame={towers ? 0 : RIM} size={[across, across]}
        pieces={pieces} where={(at) => places.get(at) ?? cell(at as number)} face={(whose, digit) => `${whose}${towers ? '-tower' : ''}-${digit}`}
      >
        <Clues {...props} />
      </NumberTable>
    </div>
  );
}
/** The clues in words, for those who listen. */
function Clues({ game }: Props) {
  const { size, signs, edges } = game.board.puzzle;
  const name = (at: number) => `row ${Math.floor(at / size) + 1}, column ${(at % size) + 1}`;
  return (
    <p class="heard">
      {[
        ...signs.map(([less, more]) => `${name(less)} is less than ${name(more)}`),
        ...edges.flatMap((clue, edge) => (clue ? [`${edge < size || (edge >= size * 2 && edge < size * 3) ? 'column' : 'row'} ${(edge % size) + 1} from the ${['top', 'right', 'bottom', 'left'][Math.floor(edge / size)]}: ${clue} seen`] : [])),
      ].join('; ')}
    </p>
  );
}

export default defineView<Props['game'], Parameters<Props['play']>[0]>({ View, Extra: (props) => <NumberProgress {...props} timed />, status: (props) => numberStatus(props, SEEN), hint: true, timed: true });
