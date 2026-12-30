// Forty Thieves, and the patiences that share its table: Josephine, Streets,
// Limited, Lucas, and Rank and File. All of it is values for the engine, and
// two things done to the deal: aces that begin at home, cards that lie closed.
import { ACE, choice, flag, rank, suit } from '../../kit/rules/index.ts';
import { BUILDING, building, type Board, type Building } from '../../kit/engines/patience/building.ts';
import { patience, winnable, type Patience } from '../../kit/engines/patience/patience.ts';
import { knownFor } from './deals.ts';

const options = {
  columns: choice('Columns', [[10, 'Ten of four'], [12, 'Twelve of three'], [13, 'Thirteen of three']], 10),
  build: choice('Build down in', [['suit', 'One suit'], ['colours', 'Red and black']], 'suit'),
  move: choice('Moving', [['one', 'One card'], ['run', 'Cards in order']], 'one', 'One card at a time, or as many as lie in order.'),
  passes: choice('Through the stock', [[1, 'Once'], [2, 'Twice']], 1),
  aces: flag('Aces at home', false, 'All eight aces begin on the foundations.'),
  closed: flag('Face down', false, 'In each column only the last card is open.'),
  auto: choice('Cards go home', [['off', 'By hand'], ['end', 'To finish'], ['safe', 'When safe']], 'safe', 'By themselves only when the rest is certain, or as soon as nothing can need them.'),
  winnable,
};

export const rules: Patience<typeof options, Building, Board> = {
  kind: BUILDING,
  options,
  how: ({ columns, build, move, passes, closed, auto }) => {
    const cards = columns === 10 ? 4 : 3;
    return building({ decks: 2, columns: Array.from({ length: columns }, () => [cards, closed ? cards - 1 : 0]), build, move, draw: 1, passes, auto });
  },
  dealt(board, { aces }) {
    if (!aces) return;
    const home = (card: number) => rank(card) === ACE;
    for (const card of board.pack.filter(home)) board.home.find((pile, n) => n % 4 === suit(card) && !pile.length)!.push(card);
    board.stock = board.stock.filter((card) => !home(card));
    // Each ace in the columns leaves its place to the next card of the stock.
    board.columns = board.columns.map((column) => column.map((card) => (home(card) ? board.stock.pop()! : card)));
  },
  known: knownFor,
  guesses: true,
  daily: { options: { winnable: true }, best: 'fastest' },
};
export const game = patience(rules);
