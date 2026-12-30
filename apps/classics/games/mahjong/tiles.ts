// The 144 tiles. A tile is one whole number that stays the same tile all game,
// so the page can follow it: four of each of the 34 kinds, then the flowers.

/** 0 to 8 dots, 9 to 17 bamboo, 18 to 26 characters, 27 to 30 winds, 31 to 33 dragons; 34 to 41 flowers and seasons. */
export type Kind = number;
export type Tile = number;

export const KINDS = 34;
export const WINDS = 27;
export const DRAGONS = 31;
/** Tiles from this one on are flowers and seasons, one of each. */
export const FLOWERS = 136;

export const isFlower = (tile: Tile): boolean => tile >= FLOWERS;
export const kindOf = (tile: Tile): Kind => (isFlower(tile) ? tile - FLOWERS + KINDS : tile >> 2);
export const isHonour = (kind: Kind): boolean => kind >= WINDS;
/** 0 dots, 1 bamboo, 2 characters, 3 winds and dragons. */
export const suitOf = (kind: Kind): number => (isHonour(kind) ? 3 : (kind / 9) | 0);
/** A one or a nine. */
export const isEnd = (kind: Kind): boolean => !isHonour(kind) && (kind % 9 === 0 || kind % 9 === 8);
/** Whose flower it is: 0 for East's to 3 for North's. */
export const ownerOf = (tile: Tile): number => (tile - FLOWERS) % 4;

export const WIND_NAMES = ['East', 'South', 'West', 'North'] as const;
export const SUIT_NAMES = ['dots', 'bamboo', 'characters'] as const;
const REST = ['red dragon', 'green dragon', 'white dragon', 'plum', 'orchid', 'chrysanthemum', 'lotus', 'spring', 'summer', 'autumn', 'winter'];
/** "3 of dots", "East wind", "red dragon". */
export const nameOf = (kind: Kind): string => (kind < WINDS ? `${(kind % 9) + 1} of ${SUIT_NAMES[suitOf(kind)]}` : kind < DRAGONS ? `${WIND_NAMES[kind - WINDS]} wind` : REST[kind - DRAGONS]!);
/** The same, with what it is for a flower: whose it is. */
export const wordsOf = (tile: Tile): string => `${nameOf(kindOf(tile))}${isFlower(tile) ? `, ${WIND_NAMES[ownerOf(tile)]}’s flower` : ''}`;
/** Its picture's name in a skin. */
export const partOf = (tile: Tile): string => `face-${kindOf(tile) + 1}`;

/** How many there are of each kind in these tiles. */
export function countsOf(tiles: readonly Tile[]): number[] {
  const counts: number[] = Array(KINDS).fill(0);
  for (const tile of tiles) if (!isFlower(tile)) counts[kindOf(tile)]++;
  return counts;
}
