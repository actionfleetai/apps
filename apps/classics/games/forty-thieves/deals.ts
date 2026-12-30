// Which deals can be won: what kit/engines/patience/winnable.mjs found, four
// deals to a letter. They were won in one pass through the stock, and the open
// ones by moving one card at a time: so they can be with more passes, or runs.
//   node kit/engines/patience/winnable.mjs games/forty-thieves/rules.ts '{"aces":true}' 512
// For the classic it looked at 200000 boards a deal.
interface Rules {
  columns: number;
  build: string;
  move: string;
  aces: boolean;
  closed: boolean;
}
const lists: (Omit<Rules, 'move'> & { known: string })[] = [
  { columns: 10, build: 'suit', aces: false, closed: false, known: '0002000101800000000002000000010000000008000000020000000002000040000000240400000000000000000000000000000000000040800000000000400000480000000080000000000020000000000000000000a00000000000200000000000000000008000000400000000040000002000000800000124000002000000' },
  { columns: 10, build: 'suit', aces: true, closed: false, known: '40102000018000810000610801000044401001000385000640c012001000002100000200800808b8000200042001006802002000004800ac2302400402000088' },
  { columns: 12, build: 'suit', aces: false, closed: false, known: '002c02818880040080006000020800409100000061801a24084886280c0140c0228400a000200000001041002aec2800' },
  { columns: 12, build: 'suit', aces: true, closed: false, known: '4890a0024204d2509040900350802240800140000100010208c2000100050101' },
  { columns: 13, build: 'suit', aces: false, closed: false, known: '0010000000000202100023000a91083400000080610008040800000824030000' },
  { columns: 13, build: 'suit', aces: true, closed: false, known: '402048400002900201000000000820000004402004000002000106000104000000010310010200041000804005080000' },
  { columns: 10, build: 'colours', aces: false, closed: false, known: '00280000000c080030000008e001405020222f40300100010100a0001000088000d60800041050001020412000015820021b1200000080080502084001036000' },
  { columns: 10, build: 'colours', aces: true, closed: false, known: '283198d132048a0883300a8cb98d79036b996c749285ca288c4af051b090484c' },
  { columns: 10, build: 'colours', aces: false, closed: true, known: '000848410aa400000002050858050020a000062012000800000040801018200c1080920986a2840468010a8029000424' },
  { columns: 10, build: 'colours', aces: true, closed: true, known: '09c87a01cc0a02080288c404608d4800830460a52e61480b0ecc52d96084141a' },
  { columns: 12, build: 'colours', aces: false, closed: false, known: '8838003108cc80004000a290d4016958800c843d4648024c' },
  { columns: 12, build: 'colours', aces: true, closed: false, known: '3e4f68015c0838091328e51461114211' },
  { columns: 13, build: 'colours', aces: false, closed: false, known: '08994050082401000100a51960818032' },
  { columns: 13, build: 'colours', aces: true, closed: false, known: '798c489874285b104109f51460911b9a' },
];
export const knownFor = (rules: Rules): string | undefined =>
  rules.closed && rules.move !== 'run' ? undefined : lists.find((one) => (['columns', 'build', 'aces', 'closed'] as const).every((name) => one[name] === rules[name]))?.known;
