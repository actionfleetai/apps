// The deals that can be won, by layout and suits. Made with
//   node kit/engines/patience/winnable.mjs games/spider-solitaire/rules.ts '{"layout":"spiderette"}'
// and so on: a bit for each deal number, four to a letter. For two packs in two
// suits or four, and for Spiderette in four, too few are found. Numbers 182 and
// 309 of Spider are left out: that way brings nothing for more than 160 moves in a row.
export const known: Record<string, string> = {
  'spider-1': 'f9f30c00776be570d745e1fae52b3d6db6065bd08ab7da5b075f7357cb1fb3c3376df2478272fc77abdbd81176d37ffed901749d679fb2b939770a46dff7f29f',
  'spiderette-1': '6e7ecbffffbb5fffefbffffff7fefdfffbe5effffebf6757fffe6efffeffffbff1cfffffffffffdfe6eafffeb7ffe6f7effdcffafffffffefffffef7bdffffef',
  'spiderette-2': 'e25a4a2a3c908112dc83388dc389ac20079ca5ef90346e5248f2422b24092d3e49184f15025266c40f2806b924dc8224b6a1cd6c12594e224a02b2803fc48c6b',
};
