// The 42 faces, and what matches what. The rules and the page both use it.

/** A place without a tile, and a tile whose face nobody can see. */
export const GONE = -1;
export const HIDDEN = -2;

/** 0 to 8 dots, 9 to 17 bamboo, 18 to 26 characters, 27 to 30 winds, 31 to 33 dragons, 34 to 37 flowers, 38 to 41 seasons. */
export const FLOWERS = 34;
export const SEASONS = 38;
/** What a tile matches: its own face, but any flower goes with any flower, and any season with any season. */
export const kindOf = (face: number): number => (face < FLOWERS ? face : face < SEASONS ? FLOWERS : FLOWERS + 1);
export const KINDS = 36;

const NAMES = ['East wind', 'South wind', 'West wind', 'North wind', 'Red dragon', 'Green dragon', 'White dragon', 'Plum', 'Orchid', 'Chrysanthemum', 'Lotus', 'Spring', 'Summer', 'Autumn', 'Winter'];
export const nameOf = (face: number): string => (face < 27 ? `${['Dots', 'Bamboo', 'Characters'][Math.floor(face / 9)]} ${(face % 9) + 1}` : NAMES[face - 27]!);
