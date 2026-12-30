// Patiences that clear a layout: cards that nothing covers are taken two by
// two, or one by one onto the waste. Pyramid, TriPeaks, Golf and their
// relatives are values of `Clearing` and rows of numbers, not code.
import { cardName, isJoker, KING, rank, type Card } from '../../rules/index.ts';
import { CELL, change, DRAWN, fresh, HOME, STOCK, WASTE, type Ground, type Kind, type Pack, type Step } from './kind.ts';
import { bestRun } from './run.ts';

export interface Place {
  /** Where its middle is, in halves of a card from the left, and its row. */
  x: number;
  y: number;
  /** The places that cover it. */
  by: number[];
  /** Its card lies face down until nothing covers it. */
  closed: boolean;
}
/** A layout from its rows, each the places of its cards in halves of a card. A card lies on those of the row above that it touches. `closed` rows lie face down. */
export function spread(rows: readonly (readonly number[])[], closed = 0): Place[] {
  const starts = rows.map((_, y) => rows.slice(0, y).reduce((sum, row) => sum + row.length, 0));
  return rows.flatMap((row, y) => row.map((x) => ({ x, y, by: (rows[y + 1] ?? []).flatMap((on, k) => (Math.abs(on - x) < 2 ? [starts[y + 1]! + k] : [])), closed: y < closed })));
}

export interface Clearing extends Pack {
  places: Place[];
  /** Two free cards that go together leave the table; or one goes onto the waste, if it goes with the card there. */
  take: 'pairs' | 'waste';
  /** What goes together: two that make thirteen, where a king goes alone; or two next to each other in rank. A joker goes with any. */
  match: 'thirteen' | 'next';
  /** Ace and king are next to each other. */
  wrap: boolean;
  /** Nothing goes onto a king. */
  kings: boolean;
  /** Cards that begin on the waste. */
  start: number;
  /** Places to put a card aside. */
  cells: number;
  draw: number;
  /** The card just drawn lies beside the waste until the next draw, so that both can be played, also with each other. */
  hold: boolean;
  /** How often the stock may be gone through; 0 for no limit. */
  passes: number;
  /** The stock and the waste must go too. */
  all: boolean;
  /** Each card in a row, without drawing, is worth one point more than the last. */
  streaks: boolean;
  /** The most cards in the stock. The rest of the pack stay in the box. */
  stock: number;
  /** Jokers are never among the cards that stay in the box. */
  wild?: boolean;
  /** Points for a card at the top, which was covered and covers no other; the last of them brings as much again. */
  top: number;
  /** Points a draw costs. */
  cost: number;
}
/** A game says only what is different. */
export const clearing = (values: Partial<Clearing> & Pick<Clearing, 'places'>): Clearing => ({
  decks: 1, suits: 4, jokers: 0, take: 'waste', match: 'next', wrap: false, kings: false, start: 1, cells: 0, draw: 1, hold: false, passes: 1, all: false, streaks: false, stock: 104, top: 0, cost: 0, ...values,
});

export interface Board extends Ground<Clearing> {
  /** By place; null once it is taken. */
  cards: (Card | null)[];
  /** The card just drawn, where it lies beside the waste. */
  drawn?: Card | null;
  /** The cards that have left the table. */
  home: Card[];
  streak: number;
  points: number;
}

/** Nothing covers it, and it is there. */
export const free = ({ cards, how }: Board, place: number): boolean => cards[place] !== null && how.places[place]!.by.every((one) => cards[one] === null);

/** Whether two cards go together. `on` is the one that lies there, if one does. */
export function pair(how: Clearing, card: Card, on: Card): boolean {
  if (isJoker(card) || isJoker(on)) return true;
  if (how.match === 'thirteen') return rank(card) + rank(on) === 11;
  if (how.kings && rank(on) === KING) return false;
  const apart = Math.abs(rank(card) - rank(on));
  return apart === 1 || (how.wrap && apart === KING);
}

function steps(board: Board): Step[] {
  const { how, cards, cells, stock, waste, drawn } = board;
  const found: [worth: number, step: Step][] = [];
  /** How many cards it frees to take these. */
  const frees = (...taken: number[]) => how.places.filter(({ by }, n) => cards[n] !== null && by.some((one) => cards[one] !== null) && by.every((one) => cards[one] === null || taken.includes(one))).length;
  const here: [from: number, card: Card][] = [
    ...cards.flatMap((card, place): [number, Card][] => (card !== null && free(board, place) ? [[place, card]] : [])),
    ...cells.flatMap((card, n): [number, Card][] => (card !== null ? [[CELL + n, card]] : [])),
    ...(typeof drawn === 'number' ? [[DRAWN, drawn] as [number, Card]] : []),
  ];
  const played = waste.length + (typeof drawn === 'number' ? 1 : 0);
  const on = waste.at(-1);
  if (how.take === 'waste') {
    // A joker waits until nothing else will do.
    for (const [from, card] of here) if (on === undefined || pair(how, card, on)) found.push([(isJoker(card) ? 15 : 50) + 10 * frees(from), { from, to: WASTE, n: 1 }]);
  } else {
    const all: typeof here = on === undefined ? here : [...here, [WASTE, on]];
    all.forEach(([from, card], k) => {
      if (how.match === 'thirteen' && !isJoker(card) && rank(card) === KING) found.push([90 + 10 * frees(from), { from, to: HOME, n: 1 }]);
      for (const [to, other] of all.slice(k + 1)) if (pair(how, card, other)) found.push([50 + 10 * frees(from, to) - (to < CELL ? 5 : 0), { from, to, n: 2 }]);
    });
  }
  for (let cell = 0; cell < cells.length; cell++) {
    if (cells[cell] !== null) continue;
    for (const [from] of here) if (from < CELL || from === DRAWN) found.push([3 + frees(from), { from, to: CELL + cell, n: 1 }]);
    if (on !== undefined && how.take === 'pairs') found.push([2, { from: WASTE, to: CELL + cell, n: 1 }]);
  }
  if (stock.length) found.push([20, { from: STOCK, to: WASTE, n: Math.min(how.draw, stock.length) }]);
  else if (played && how.take === 'pairs' && (!how.passes || board.turned + 1 < how.passes)) found.push([10, { from: WASTE, to: STOCK, n: played }]);
  return found.sort((a, b) => b[0] - a[0]).map(([, step]) => step);
}

export const CLEARING: Kind<Clearing, Board> = {
  lay(how, pack) {
    let stock = [...pack];
    const cards = how.places.map(() => stock.pop()!);
    const waste = Array.from({ length: how.start }, () => stock.pop()!);
    const over = stock.length - how.stock;
    if (over > 0) {
      const box = stock.filter((card) => !(how.wild && isJoker(card))).slice(0, over);
      stock = stock.filter((card) => !box.includes(card));
      pack = pack.filter((card) => !box.includes(card));
    }
    return { how, pack, cards, stock, waste, cells: Array(how.cells).fill(null), home: [], streak: 0, points: 0, ...(how.hold && { drawn: null }), ...fresh };
  },
  steps,
  tries: (board) => steps(board).reverse().map((step) => [[step], CLEARING.after(board, step)]),
  after(board, { from, to, n }, tell) {
    const next = { ...board };
    const take = (at: number): Card => {
      let card: Card;
      if (at === WASTE) {
        card = board.waste.at(-1)!;
        next.waste = next.waste.slice(0, -1);
      } else if (at === DRAWN) {
        card = board.drawn!;
        next.drawn = null;
      } else if (at >= CELL) {
        card = board.cells[at - CELL]!;
        next.cells = change(next.cells, at - CELL, null);
      } else {
        card = board.cards[at]!;
        next.cards = change(next.cards, at, null);
        for (let place = 0; place < at; place++) if (tell && board.how.places[place]!.closed && board.how.places[place]!.by.includes(at) && free(next, place)) tell('flip', { at: place });
      }
      return card;
    };
    if (from === STOCK) {
      next.stock = board.stock.slice(0, -n);
      const open = [...board.waste, ...(typeof board.drawn === 'number' ? [board.drawn] : []), ...board.stock.slice(-n).reverse()];
      if (board.how.hold) next.drawn = open.pop()!;
      next.waste = open;
      next.streak = 0;
      next.points -= board.how.cost;
      tell?.('draw', { from, to });
    } else if (to === STOCK) {
      next.stock = [...board.waste, ...(typeof board.drawn === 'number' ? [board.drawn] : [])].reverse();
      next.waste = [];
      if (board.how.hold) next.drawn = null;
      next.turned++;
      tell?.('slide', { from, to });
    } else if (n === 1 && to >= CELL && to < HOME) {
      next.cells = change(next.cells, to - CELL, take(from));
      tell?.('play', { from, to });
    } else {
      const taken = n === 2 ? [take(from), take(to)] : [take(from)];
      if (to === WASTE && n === 1) next.waste = [...next.waste, ...taken];
      next.home = to === WASTE && n === 1 ? board.home : [...board.home, ...taken];
      next.streak++;
      next.points += board.how.streaks ? next.streak : taken.length;
      tell?.('play', { from, to });
      const { top, places } = board.how;
      const tops = (at: number) => places[at]!.by.length > 0 && !places.some(({ by }) => by.includes(at));
      if (top && n === 1 && from < CELL && tops(from)) {
        const points = next.cards.some((card, place) => card !== null && tops(place)) ? top : 2 * top;
        next.points += points;
        tell?.('score', { at: from, points });
      }
    }
    return next;
  },
  say({ cards, cells, waste, drawn }, { from, to, n }) {
    if (from === STOCK) return 'Draw';
    if (to === STOCK) return 'Turn over';
    const name = (at: number) => cardName(at === WASTE ? waste.at(-1)! : at === DRAWN ? drawn! : at >= CELL ? cells[at - CELL]! : cards[at]!);
    return n === 2 ? `${name(from)} with ${name(to)}` : `${name(from)}${to >= CELL && to < HOME ? ' to a cell' : ''}`;
  },
  plan: (board, most) => (board.how.take === 'waste' ? bestRun(CLEARING, board, most) : null),
  won: (board) => board.cards.every((card) => card === null) && (!board.how.all || board.home.length === board.pack.length),
  end: 'All is cleared',
  done: ({ cards, home, how, pack }) => (how.all ? { done: home.length, of: pack.length } : { done: cards.filter((card) => card === null).length, of: cards.length }),
  gain: ({ cards, home, pack, stock, turned }) => cards.filter((card) => card === null).length + home.length + (turned ? pack.length : pack.length - stock.length),
  cost: ({ cards, home, how, pack, stock }) => 4 * cards.filter((card) => card !== null).length + (how.all ? pack.length - home.length : 0) + (how.take === 'waste' ? pack.length - stock.length : 0),
  key: ({ how, cards, cells, waste, drawn, stock, turned }) => `${cards.map((card) => (card === null ? 0 : 1)).join('')}~${cells.join()}~${how.take === 'waste' ? waste.at(-1) : waste.join()}~${stock.length}~${how.passes ? turned : 0}${how.hold ? `~${drawn}` : ''}`,
  veil: (board, other) => ({ ...board, stock: board.turned ? board.stock : board.stock.map(other), cards: board.cards.map((card, n) => (card !== null && board.how.places[n]!.closed && !free(board, n) ? other(card) : card)) }),
};
