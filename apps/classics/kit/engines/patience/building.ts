// Patiences that build: columns of cards laid on one another, and foundations
// that fill from the ace up. Klondike, FreeCell, Spider, Yukon, Forty Thieves
// and their relatives are values of `Building`, not code.
import { cardName, isRed, KING, rank, suit, type Card } from '../../rules/index.ts';
import { CELL, change, fresh, HOME, isHome, STOCK, WASTE, type Ground, type Kind, type Pack, type Step, type Tell } from './kind.ts';
import { tidy } from './tidy.ts';

/** Which suits go together: red and black in turn, the same suit, or any. */
export type Match = 'colours' | 'suit' | 'any';

export interface Building extends Pack {
  /** The columns: how many cards each begins with, and how many of them lie face down. */
  columns: (readonly [cards: number, closed: number])[];
  /** Free cells, and how many of them begin with a card. */
  cells: number;
  filled: number;
  /** A card goes on one that is next above it in rank, if they match like this. */
  build: Match;
  /** Or on one that is next below it. */
  both: boolean;
  /** What moves as one: a single card; as many in order as the free cells and columns would let through one by one; a run in order; any open card with all that lies on it. */
  move: 'one' | 'free' | 'run' | 'group';
  /** How the cards of a run match, if not as they are built. */
  run: Match | null;
  /** What may go into an empty column. */
  empty: 'any' | 'king' | 'none';
  /** A whole column may change places with an empty one while the stock has rows: it matters then which card is dealt on it. */
  shift: boolean;
  /** Cards from the stock at a time, onto the waste; or a row, one onto each column. 0 for no stock. */
  draw: number | 'row';
  /** A row is dealt only when no column is empty. 'able': unless there are too few cards in the columns to fill them all. */
  full: boolean | 'able';
  /** How often the stock may be gone through; 0 for no limit. */
  passes: number;
  /** Foundations take a suit card by card, or whole runs from king to ace. */
  goal: 'cards' | 'runs';
  /** Cards may come back from the foundations. */
  back: boolean;
  /** When cards go home by themselves: as soon as nothing can need them, only once that is all there is left to do, or never. */
  auto: 'safe' | 'end' | 'off';
}
/** A game says only what is different. */
export const building = (values: Partial<Building> & Pick<Building, 'columns'>): Building => ({
  decks: 1, suits: 4, jokers: 0, cells: 0, filled: 0, build: 'colours', both: false, move: 'run', run: null, empty: 'any', shift: false,
  draw: 0, full: false, passes: 0, goal: 'cards', back: false, auto: 'end', ...values,
});

export interface Board extends Ground<Building> {
  columns: Card[][];
  /** How many cards of each column, from the top of the screen, lie face down. */
  closed: number[];
  /** The foundations. Number `n` takes suit `n % 4`, or any whole run. */
  home: Card[][];
}

// ---------- what goes where ----------

const matches = (how: Match, a: Card, b: Card): boolean => how === 'any' || (how === 'suit' ? suit(a) === suit(b) : isRed(a) !== isRed(b));
const next = (how: Building, match: Match, card: Card, on: Card): boolean => (rank(on) === rank(card) + 1 || (how.both && rank(on) === rank(card) - 1)) && matches(match, card, on);
/** Whether a card may be laid on another in a column. */
export const fits = (how: Building, card: Card, on: Card): boolean => next(how, how.build, card, on);
/** Whether the two move as one. */
const inRun = (how: Building, card: Card, on: Card): boolean => next(how, how.run ?? how.build, card, on);
/** The foundation that takes a card now, or -1. */
const homeOf = ({ how, home }: Board, card: Card): number => (how.goal === 'runs' ? -1 : home.findIndex((pile, n) => n % 4 === suit(card) && pile.length === rank(card)));
const homeCount = ({ home }: Board): number => home.reduce((sum, pile) => sum + pile.length, 0);

/** Nothing can need it any more: whatever could be laid on it is home, or is an ace by itself. */
function safe({ how, home }: Board, card: Card): boolean {
  // Going up as well, the next of its suit may want it, with all that lies there.
  if (how.both) return false;
  // Only where any card brings along what lies on it can an ace want a two.
  if (rank(card) <= 1 && how.move !== 'group') return true;
  return home.every((pile, n) => pile.length >= rank(card) || !matches(how.build, card, (n % 4) * 13));
}

// ---------- the steps ----------

/** Whether an empty column keeps the next row in the stock. */
const gap = ({ how: { full }, columns }: Board): boolean => !!full && columns.some((column) => !column.length) && (full !== 'able' || columns.reduce((sum, column) => sum + column.length, 0) >= columns.length);
/** The step that draws, or turns the waste over. */
function draw(board: Board): Step | null {
  const { how, stock, waste, turned, columns } = board;
  if (!how.draw) return null;
  if (stock.length) return how.draw !== 'row' ? { from: STOCK, to: WASTE, n: Math.min(stock.length, how.draw) } : gap(board) ? null : { from: STOCK, to: 0, n: Math.min(stock.length, columns.length) };
  return waste.length && (!how.passes || turned + 1 < how.passes) ? { from: WASTE, to: STOCK, n: waste.length } : null;
}

/** How many cards in order may move as one, onto another or into an empty column: one by one through the free cells, and twice as many for each empty column on the way. */
export function together({ how, cells, columns }: Board, empty = false): number {
  if (how.move !== 'free') return how.move === 'one' ? 1 : how.decks * 52;
  const ways = how.empty === 'any' ? columns.filter((column) => !column.length).length : 0;
  return (cells.filter((card) => card === null).length + 1) << Math.max(0, ways - (empty ? 1 : 0));
}

/** The steps with what each is worth. `brief` leaves out what a search need not try. */
function weigh(board: Board, brief: boolean): [worth: number, step: Step][] {
  const { how, columns, closed, cells, waste } = board;
  const found: [number, Step][] = [];
  const empty = columns.findIndex((column) => !column.length);
  const shift = how.shift && !brief && board.stock.length > 0;
  /** The first free cell, or all of them: which one makes no difference, but for the player who let go over it. */
  const into = cells.flatMap((card, n) => (card === null ? [n] : [])).slice(0, brief ? 1 : cells.length);
  const [onto, across] = [together(board), together(board, true)];

  /** Where a card may go, with those that lie on it. `more` is what it is worth to take it from where it is. */
  const send = (card: Card, from: number, n: number, more: number) => {
    const home = n === 1 && !isHome(from) ? homeOf(board, card) : -1;
    // To a search a two is as good as safe: to try both ways costs more deals than it wins.
    if (home >= 0) found.push([((brief && rank(card) <= 1) || safe(board, card) ? 300 : 80) + more, { from, to: HOME + home, n }]);
    for (let to = 0; to < columns.length; to++) {
      const column = columns[to]!;
      if (to === from || n > (column.length ? onto : across)) continue;
      if (column.length) {
        const on = column.at(-1)!;
        if (fits(how, card, on)) found.push([50 + more + (how.run && inRun(how, card, on) ? 25 : 0), { from, to, n }]);
      } else if ((how.empty === 'any' || (how.empty === 'king' && rank(card) === KING)) && (shift || from >= CELL || n < columns[from]!.length) && !(brief && to !== empty)) {
        found.push([12 + more, { from, to, n }]);
      }
    }
    if (n === 1 && (from < CELL || from === WASTE)) for (const cell of into) found.push([more < 0 ? 1 : 4, { from, to: CELL + cell, n }]);
  };

  columns.forEach((column, c) => {
    for (let k = column.length - 1; k >= closed[c]!; k--) {
      const n = column.length - k;
      if (n > 1 && (how.move === 'one' || (how.move !== 'group' && !inRun(how, column[k + 1]!, column[k]!)))) break;
      // Where it lies well already there is little to win, unless the card under it can go home.
      const well = k > closed[c]! && inRun(how, column[k]!, column[k - 1]!);
      if (brief && well && n > 1 && how.goal === 'cards' && homeOf(board, column[k - 1]!) < 0) continue;
      send(column[k]!, c, n, k === 0 ? 5 : k === closed[c] ? 20 + 2 * k : well ? -75 : 0);
    }
  });
  cells.forEach((card, n) => card !== null && send(card, CELL + n, 1, 10));
  if (waste.length) send(waste.at(-1)!, WASTE, 1, 20);
  if (how.back && !brief) {
    board.home.forEach((pile, n) => {
      const card = pile.at(-1);
      // What is safe at home would go straight back there by itself.
      if (card !== undefined && !(how.auto === 'safe' && safe(board, card))) send(card, HOME + n, 1, -75);
    });
  }
  const drawn = draw(board);
  if (drawn && !brief) found.push([how.draw === 'row' ? 8 : 20, drawn]);
  return found;
}
const steps = (board: Board): Step[] => weigh(board, false).sort((a, b) => b[0] - a[0]).map(([, step]) => step);

// ---------- what a step does ----------

/** Takes `n` cards from a place. `board` is a new one, whose lists are still those of the old. */
function take(board: Board, from: number, n: number): Card[] {
  if (from === WASTE) {
    const cards = board.waste.slice(-n);
    board.waste = board.waste.slice(0, -n);
    return cards;
  }
  if (from >= CELL && from < HOME) {
    const card = board.cells[from - CELL]!;
    board.cells = change(board.cells, from - CELL, null);
    return [card];
  }
  const piles = isHome(from) ? 'home' : 'columns';
  const pile = board[piles][from % CELL]!;
  board[piles] = change(board[piles], from % CELL, pile.slice(0, -n));
  return pile.slice(-n);
}
function put(board: Board, to: number, cards: Card[]): void {
  if (to >= CELL && to < HOME) board.cells = change(board.cells, to - CELL, cards[0]!);
  else {
    const piles = isHome(to) ? 'home' : 'columns';
    board[piles] = change(board[piles], to % CELL, [...board[piles][to % CELL]!, ...cards]);
  }
}
/** Turns up a closed card that nothing lies on any more. */
function turnUp(board: Board, column: number, tell?: Tell): void {
  const shut = board.closed[column]!;
  if (!shut || shut !== board.columns[column]!.length) return;
  board.closed = change(board.closed, column, shut - 1);
  tell?.('flip', { at: column });
}
/** Sends one card home by itself, if one can go. */
function sendHome(board: Board, onlySafe: boolean, tell?: Tell): boolean {
  const { how, columns, cells, waste } = board;
  // Where several are drawn at a time, a card less in the waste changes which come up next: that is not safe.
  const shifts = onlySafe && how.draw !== 1 && draw(board) !== null;
  for (let n = 0; n <= columns.length + cells.length; n++) {
    const from = n < columns.length ? n : n - columns.length < cells.length ? CELL + n - columns.length : WASTE;
    const card = from === WASTE ? waste.at(-1) : from >= CELL ? cells[from - CELL] : columns[from]!.at(-1);
    if (card === undefined || card === null || card < 0 || (from === WASTE && shifts)) continue;
    const to = homeOf(board, card);
    if (to < 0 || (onlySafe && !safe(board, card))) continue;
    put(board, HOME + to, take(board, from, 1));
    tell?.('play', { id: board.pack.indexOf(card) });
    if (from < CELL) turnUp(board, from, tell);
    return true;
  }
  return false;
}
/** Takes whole runs off, from king to ace in one suit. */
function runsOff(board: Board, tell?: Tell): void {
  board.columns.forEach((column, c) => {
    const run = column.slice(-13);
    if (column.length - board.closed[c]! < 13 || !run.every((card, k) => rank(card) === KING - k && suit(card) === suit(run[0]!))) return;
    put(board, HOME + board.home.findIndex((pile) => !pile.length), take(board, c, 13));
    // The ace goes first.
    for (const card of run.reverse()) tell?.('play', { id: board.pack.indexOf(card) });
    tell?.('score', { from: c });
    turnUp(board, c, tell);
  });
}

function after(board: Board, step: Step, tell?: Tell): Board {
  const { from, to, n } = step;
  const on = { ...board };
  if (from === STOCK) {
    const cards = board.stock.slice(-n).reverse();
    on.stock = board.stock.slice(0, -n);
    if (to === WASTE) on.waste = [...board.waste, ...cards];
    else on.columns = board.columns.map((column, c) => (c < n ? [...column, cards[c]!] : column));
    tell?.(to === WASTE ? 'draw' : 'deal', { from, to, n });
  } else if (to === STOCK) {
    on.stock = [...board.waste].reverse();
    on.waste = [];
    on.turned++;
    tell?.('slide', { from, to });
  } else {
    put(on, to, take(on, from, n));
    if (from < CELL) turnUp(on, from, tell);
    tell?.('play', { from, to, n });
  }
  if (board.how.goal === 'runs') runsOff(on, tell);
  else if (board.how.auto === 'safe') while (sendHome(on, true, tell));
  return on;
}

// ---------- looking ahead ----------

function tries(board: Board): [Step[], Board][] {
  const found = weigh(board, true).sort((a, b) => a[0] - b[0]);
  // What is safe is done first: nothing else is worth a thought.
  const all = (found.length && found.at(-1)![0] > 200 ? found.slice(-1) : found).map(([, step]): [Step[], Board] => [[step], after(board, step)]);
  if (all.length < found.length) return all;
  let drawn = draw(board);
  if (drawn && board.how.draw === 'row') all.unshift([[drawn], after(board, drawn)]);
  if (board.how.draw === 'row') return all;
  // To draw is nothing by itself: go on to each card that can then be played.
  const drawing: Step[] = [];
  const seen = new Set<Card>();
  for (let at = board; drawn && drawing.length < 80; drawn = draw(at)) {
    at = after(at, drawn);
    drawing.push(drawn);
    const card = at.waste.at(-1);
    if (card === undefined) continue;
    if (seen.has(card)) break;
    seen.add(card);
    for (const [, step] of weigh(at, true)) if (step.from === WASTE) all.push([[...drawing, step], after(at, step)]);
  }
  return all;
}

/** The weights were found by trying: with these the search wins the most deals of the most games. */
function cost({ how, columns, closed, cells, home, stock, waste, turned }: Board): number {
  const runs = how.goal === 'runs';
  // What was drawn for the last time lies as in a column, under all that came after it.
  const piles = how.passes && turned + 1 >= how.passes ? [...columns, waste] : columns;
  let sum = stock.length + waste.length;
  for (const pile of home) sum += (13 - pile.length) * 4;
  for (const shut of closed) sum += shut * (runs ? 6 : 3);
  for (const card of cells) if (card !== null) sum += 4;
  for (const pile of piles) {
    let least = 13;
    for (let k = 0; k < pile.length; k++) {
      const card = pile[k]!;
      if (runs) {
        // A loose card costs, and a run that is begun is worth much.
        if (k) sum += rank(pile[k - 1]!) !== rank(card) + 1 ? 3 : suit(pile[k - 1]!) !== suit(card) ? 0 : -4;
        continue;
      }
      if (least < rank(card)) sum += 2;
      else least = rank(card);
      // The next to go home, under all that lies on it.
      if (homeOf({ how, home } as Board, card) >= 0) sum += pile.length - 1 - k;
    }
  }
  return runs ? sum + 400 : sum;
}

export const BUILDING: Kind<Building, Board> = {
  lay(how, pack) {
    const stock = [...pack];
    const columns = how.columns.map(([cards]) => stock.splice(-cards).reverse());
    const cells = Array.from({ length: how.cells }, (_, n) => (n < how.filled ? stock.pop()! : null));
    return { how, pack, columns, closed: how.columns.map(([, closed]) => closed), cells, home: Array.from({ length: how.decks * 4 }, () => []), stock, waste: [], ...fresh };
  },
  steps,
  after,
  say({ columns, cells, home, waste }, { from, to, n }) {
    if (from === STOCK) return to === WASTE ? 'Draw' : 'Deal a row';
    if (to === STOCK) return 'Turn over';
    const card = from === WASTE ? waste.at(-1)! : isHome(from) ? home[from - HOME]!.at(-1)! : from >= CELL ? cells[from - CELL]! : columns[from]!.at(-n)!;
    const on = to < CELL ? columns[to]!.at(-1) : undefined;
    return `${cardName(card)} ${on !== undefined ? `to ${cardName(on)}` : to < CELL ? 'to an empty column' : isHome(to) ? 'home' : 'to a cell'}`;
  },
  finish(board, tell) {
    const { how, closed, stock, turned } = board;
    if (how.auto === 'off' || how.goal === 'runs' || closed.some(Boolean) || (stock.length && !turned)) return board;
    // It is tried first, and told only if it goes to the end.
    const told: Parameters<Tell>[] = [];
    let on = { ...board };
    for (let drawn = 0; !BUILDING.won(on); ) {
      if (sendHome(on, false, (...one) => told.push(one))) drawn = 0;
      else {
        const step = draw(on);
        if (!step || drawn++ > 2 * (on.stock.length + on.waste.length)) return board;
        on = after(on, step);
      }
    }
    for (const one of told) tell(...one);
    return on;
  },
  won: (board) => homeCount(board) === board.pack.length,
  end: 'Every card is home',
  done: (board) => ({ done: homeCount(board), of: board.pack.length }),
  plan: (board, most) => (board.how.goal === 'runs' && board.how.build === 'any' ? tidy(BUILDING, board, most) ?? draw(board) : null),
  gain: (board) => homeCount(board) + 2 * board.pack.length - board.closed.reduce((sum, n) => sum + n, 0) - board.waste.length - board.stock.length * (board.turned ? 1 : 2),
  tries,
  cost,
  key({ how, columns, closed, cells, home, stock, turned }) {
    const parts = columns.map((column, c) => String.fromCharCode(closed[c]!, ...column.map((card) => card & 63)));
    // Which column is which makes no difference. With a stock that can always be gone through one by one, neither does how far it is.
    return `${parts.sort().join('~')}~${cells.map((card) => (card === null ? 99 : card & 63)).sort().join()}~${home.map((pile) => pile.length).join()}~${how.draw === 1 && !how.passes ? '' : stock.length}~${how.passes ? turned : ''}`;
  },
  veil: (board, other) => ({ ...board, stock: board.turned ? board.stock : board.stock.map(other), columns: board.columns.map((column, c) => column.map((card, k) => (k < board.closed[c]! ? other(card) : card))) }),
};
