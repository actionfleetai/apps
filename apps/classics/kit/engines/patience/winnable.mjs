// Finds deals that can be won, for a game's option `winnable`: it lets the
// search look for a way through deal after deal, far longer than there is time
// for in a game, and writes which numbers it won, four to a letter.
//   node kit/engines/patience/winnable.mjs games/klondike/rules.ts '{"draw":3}' [512] [60000]
// The rules file exports `rules`. The last two are how many deals to try, a
// multiple of four, and how many boards to look at for each.
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { defaults } from '../../rules/index.ts';
import { deal } from './patience.ts';
import { solve } from './search.ts';

const [file, asked = '{}', deals = 512, looks = 60_000] = process.argv.slice(2);
const { rules } = await import(pathToFileURL(join(process.cwd(), file)).href);
const options = { ...defaults(rules.options), ...JSON.parse(asked) };
let known = '';
let won = 0;
for (let n = 0; n < deals; n += 4) {
  let four = 0;
  for (let k = 0; k < 4; k++) {
    if (!solve(rules.kind, deal(rules, options, null, n + k), looks).won) continue;
    four |= 1 << k;
    won++;
  }
  known += four.toString(16);
}
console.log(known);
console.error(`${won} of ${deals}`);
