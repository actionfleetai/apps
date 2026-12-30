// The tiles: what each is called, what goes together, and whether a hand is
// done. The page uses it too, so it stands apart from the rules.
//
// A tile is numbered as the kit's cards are, `copy * 64 + colour * 13 + number - 1`,
// with 52 for a false joker.
import { arrange, type Law } from '../../kit/engines/melds/sets.ts';
import { cardOf, face, isJoker, rank, suit, type Card } from '../../kit/rules/cards.ts';

export const COLOURS = ['black', 'red', 'green', 'blue'] as const;
/** Every tile there is: 106. */
export const TILES: Card[] = [0, 1].flatMap((copy) => Array.from({ length: 53 }, (_, n) => copy * 64 + n));

/** The joker, for the tile turned up: the next number of its colour, and 1 after 13. Both copies of it are wild. */
export const nextTo = (up: Card): number => face(cardOf(suit(up), (rank(up) + 1) % 13));
/** What a tile counts as, 0 to 51: a false joker is the tile that the jokers were. */
export const meant = (tile: Card, joker: number): number => (isJoker(tile) ? joker : face(tile));
export const isWild = (tile: Card, joker: number): boolean => face(tile) === joker;

/** "red 7", "false joker". */
export const tileName = (tile: Card): string => (isJoker(tile) ? 'false joker' : `${COLOURS[suit(tile)]} ${rank(tile) + 1}`);

/** Sets of three or four colours, and runs in which a 1 may come after the 13. */
const LAWS: Law[] = Array.from({ length: 52 }, (_, joker) => ({
  wild: (tile) => isWild(tile, joker),
  rank: (tile) => rank(meant(tile, joker)),
  suit: (tile) => suit(meant(tile, joker)),
  // All that counts is how many tiles fit nowhere. Ten each suits the engine's computer player.
  worth: () => 10,
  aces: 'both',
  real: 1,
}));
export const lawFor = (joker: number): Law => LAWS[joker]!;

interface Paired {
  pairs: Card[][];
  /** The tiles in none. */
  dead: Card[];
}
/** The pairs in a hand: two of the same tile, or any tile and a joker. */
export function pairUp(hand: readonly Card[], joker: number): Paired {
  const wild = hand.filter((tile) => isWild(tile, joker));
  const waits = new Map<number, Card>();
  const pairs: Card[][] = [];
  for (const tile of hand) {
    if (isWild(tile, joker)) continue;
    const kind = meant(tile, joker), twin = waits.get(kind);
    if (twin === undefined) waits.set(kind, tile);
    else {
      pairs.push([twin, tile]);
      waits.delete(kind);
    }
  }
  const dead = [...waits.values()];
  while (wild.length && dead.length) pairs.push([dead.shift()!, wild.pop()!]);
  if (wild.length === 2) pairs.push(wild.splice(0));
  return { pairs, dead: [...dead, ...wild] };
}

/** How fourteen tiles are a finished hand: seven pairs, or all in sets and runs. */
export function done(hand: readonly Card[], joker: number): 'pairs' | 'melds' | null {
  if (!pairUp(hand, joker).dead.length) return 'pairs';
  return arrange(hand, lawFor(joker)).dead.length ? null : 'melds';
}
