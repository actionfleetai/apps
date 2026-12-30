// Which deals can be won: what kit/engines/patience/winnable.mjs found, four
// deals to a letter. A deal that was won stays won with more cells, and with any
// card in an empty column where it was won with kings only.
//   node kit/engines/patience/winnable.mjs games/freecell/rules.ts '{"cells":3}'
interface Rules {
  build: string;
  columns: number;
  filled: boolean;
  low: boolean;
  cells: number;
  empty: string;
}
const lists: (Rules & { known: string })[] = [
  { build: 'suit', columns: 8, filled: true, low: false, cells: 8, empty: 'king', known: 'ffffffdf7ffefffffffffefffefffffffffffffffffffffffffffdffffffffff' },
  { build: 'suit', columns: 8, filled: false, low: false, cells: 5, empty: 'king', known: '33029f696dd6fd2cacbff69bff94dcb65dd63febe8ddf25f099f87c99e8bbb4a' },
  { build: 'colours', columns: 8, filled: false, low: false, cells: 4, empty: 'king', known: 'b777efbb76bfbefedcf35febe7f7dfa9fbf7bfed7adefb7ffbbe7ffbfffbff7fbf7dbb6fe7effdf5feffffdf7febb7fdbd47dfdfcff7efe3fbedfbfeff1f7fa4' },
  { build: 'suit', columns: 8, filled: false, low: false, cells: 4, empty: 'any', known: 'bfafdf7fdd97df3e9dfcf0a8fb9f9cd6ffd6bfbd68c9ba6d83ddff79ae8afb4efff5d5ef25f1dfffdab277e5ffdb9fcc' },
  { build: 'suit', columns: 10, filled: true, low: false, cells: 4, empty: 'king', known: 'fbcf7f3efdfffffbfdf9ff3e7cdceff7ff6ffbeeadffbef7dbd6bbbfbf9fe375' },
  { build: 'colours', columns: 8, filled: false, low: false, cells: 3, empty: 'any', known: 'f7fffb7bbb9ffefffdfbff7ff9ff7ffef7fff4fdfaf7ef7fafdfffffbffbfb7ffe5737fff7f7fffddff7b7def7fff7dd' },
  { build: 'colours', columns: 8, filled: false, low: false, cells: 3, empty: 'king', known: 'b1bfcf6bded5bcb68ef3d00c61f452b073dfb08752c4e712201d7e7a8dba336f' },
  { build: 'colours', columns: 8, filled: false, low: false, cells: 2, empty: 'any', known: '614d0a78ee178c4688ba510e39451bc2f677b5b99266eb78128846774dfafb333215f36f43509e5ebbb3a45552d72dd8' },
  { build: 'colours', columns: 8, filled: false, low: true, cells: 2, empty: 'king', known: '8183800862042c1400b2480800b00c34105600211004810020800042089050081465114a20280150003000900cc305e8' },
  { build: 'colours', columns: 8, filled: false, low: false, cells: 1, empty: 'any', known: '00000010008200000080902008040800204080000000884000000402008180008000000e001004041010a0500020201800000000021120000820800800004000' },
];
export const knownFor = (rules: Rules): string | undefined =>
  lists.find((one) => (['build', 'columns', 'filled', 'low'] as const).every((name) => one[name] === rules[name]) && one.cells <= rules.cells && (one.empty === 'king' || rules.empty === 'any'))?.known;
