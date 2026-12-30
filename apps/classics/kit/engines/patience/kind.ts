// What a kind of patience is. building.ts and clearing.ts are the two kinds:
// each says what a step is and what it does. The rest is the same for both and
// for every game: search.ts looks ahead, patience.ts makes it a game.
import type { Card } from '../../rules/index.ts';

/** Where cards lie. Columns, or the places of a layout, count from 0. DRAWN is for a card just drawn that does not lie on the waste yet. */
export const CELL = 100, HOME = 200, WASTE = 300, STOCK = 301, DRAWN = 302;
export const isCell = (place: number): boolean => place >= CELL && place < HOME;
export const isHome = (place: number): boolean => place >= HOME && place < WASTE;

/** `n` cards go from one place to another. From the stock is a draw; from the waste to the stock turns it over. */
export interface Step {
  from: number;
  to: number;
  n: number;
}
/** A copy of a list with one thing in it changed. */
export function change<T>(list: readonly T[], at: number, to: T): T[] {
  const copy = [...list];
  copy[at] = to;
  return copy;
}
/** Steps that only turn cards of the stock. */
export const draws = (step: Step): boolean => step.from === STOCK || step.to === STOCK;

/** Which cards are in it. */
export interface Pack {
  decks: number;
  /** 4, or fewer suits for as many cards: 1 is all spades, 2 is hearts and spades. */
  suits: number;
  jokers: number;
}

/** What lies on the table in every patience. Lists of cards have their top at the end. */
export interface Ground<H extends Pack = Pack> {
  how: H;
  /** Every card in the order it was dealt. A card's place in here is its id: it tells nothing of the card. */
  pack: Card[];
  stock: Card[];
  waste: Card[];
  cells: (Card | null)[];
  /** How often the waste was turned over. */
  turned: number;
  /** The most that was gained so far, the steps since then, and a mark for each table seen since then. */
  best: number;
  idle: number;
  been: number[];
  gave: boolean;
}
export const fresh = { turned: 0, best: 0, idle: 0, been: [] as number[], gave: false };

/** Says what a step did, for sound and motion: `ctx.note`. */
export type Tell = (kind: string, data?: unknown) => void;

/** Nothing in here changes a board: `after` gives a new one, which shares with the old what stayed the same. */
export interface Kind<H extends Pack, B extends Ground<H>> {
  lay(how: H, pack: Card[]): B;
  /** Every legal step, the best first: a tap plays the first from there. */
  steps(board: B): Step[];
  after(board: B, step: Step, tell?: Tell): B;
  /** The step in a few words: "7♥ to 8♠". */
  say(board: B, step: Step): string;
  /** Does what is left by itself, once nothing can go wrong any more. */
  finish?(board: B, tell: Tell): B;
  won(board: B): boolean;
  /** Why it is over then, for a race. */
  end: string;
  /** Cards home, or cleared, of all. */
  done(board: B): { done: number; of: number };
  /** Goes up when something comes of a step, and can only do so so often: a card home, a card turned up, one out of the stock. */
  gain(board: B): number;
  /** What a search tries from here, the best last: a step, or a few that belong together, and where they lead. */
  tries(board: B): [steps: Step[], board: B][];
  /** How far it looks from being won, 0 or more: the search follows the lowest. */
  cost(board: B): number;
  /** The same for tables that are as good as the same. */
  key(board: B): string;
  /** The next step for a player who does not know every card, if this kind has a better way than the best of `steps`. Looks at no more than `most` boards. */
  plan?(board: B, most: number): Step | null;
  /** The board with another card for each that lies face down, and for each in the stock until it was gone through once: then everyone has seen it. */
  veil(board: B, other: (card: Card) => Card): B;
}
