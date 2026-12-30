// What each trait in mind.ts is worth to the computer player, in hundred
// thousandths of the odds as a logarithm. Nobody chose these numbers: it played
// 120,000 games against itself, and after each move they shifted a little
// towards what the next position said. To teach it other habits, change a row.

/** [what it counts, for the side that has just moved, for the side about to roll]. The order is that of `traits`. */
const MEET: readonly (readonly [string, number, number])[] = [
  ['how far all have come, in steps', 938, 951],
  ['borne off', 6930, 6860],
  ['on the bar', -4399, -2814],
  ['on the bar, for each point the others hold at home', -1716, -1696],
  ['rolls that hit one alone, by the steps it would lose', -30, 0],
  ['the same, by the points the others hold at home', -74, -40],
  ['holds the 6-point', 10984, 8576],
  ['holds the 5-point', 9488, 8050],
  ['holds the 4-point', 6891, 5767],
  ['holds the 3-point', 3773, 2584],
  ['holds the 2-point', 6219, 5839],
  ['holds the 1-point', 2596, 2093],
  ['holds the bar point, 7', 171, 106],
  ['holds the 8-point', 2660, 2208],
  ['holds the 9-point', 999, 763],
  ['holds the 10-point', 1450, 627],
  ['holds the 11-point', 2539, 1647],
  ['holds the 12-point', -943, -1780],
  ['holds the 13-point', 5554, 5084],
  ['holds the 24-point, an anchor', -9999, -5945],
  ['holds the 23-point, an anchor', -12311, -8477],
  ['holds the 22-point, an anchor', -4598, -2231],
  ['holds the 21-point, an anchor', -1097, 917],
  ['holds the 20-point, an anchor', 165, 1840],
  ['holds the 19-point, an anchor', -146, 855],
  ['points held from 18 to 14', -2846, -4476],
  ['checkers in the far home board', 24, -1043],
  ['any there at all', -3180, -6370],
  ['more than three in one place', -600, -654],
  ['on the 2- and 1-point', -2819, -3090],
  ['spare ones near home', 628, 816],
  ['a wall of three', 44, -304],
  ['a wall of four', 5503, 4359],
  ['a wall of five', 16109, 12651],
  ['a wall of six, which nobody passes', 32268, 22614],
  ['checkers held behind the wall, by its length', 472, 394],
  ['points held at home, squared', -538, -474],
  ['points held at home, for each of theirs on the bar', 1696, 1716],
];
/** The same for a race, in the order of `racing`. */
const RUN: readonly (readonly [string, number, number])[] = [
  ['steps to go', -374, -1125],
  ['borne off', 13729, 13347],
  ['empty points at home', -15907, -12932],
  ['still outside', -7915, -6222],
  ['on the 1-point', -22899, -25096],
  ['on the 2-point', -10925, -11890],
  ['on the 3-point', -5259, -6059],
];
export const WAITS = MEET.map(([, waits]) => waits);
export const MOVES_NEXT = MEET.map(([, , rolls]) => rolls);
/** What it is worth to have just moved, whatever the position. */
export const EVEN = -9604;
export const RACE = { waits: RUN.map(([, waits]) => waits), rolls: RUN.map(([, , rolls]) => rolls), lead: 3470, even: -103568 };
