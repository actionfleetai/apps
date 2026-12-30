// Which deals can be won, by layout and jokers: what
// kit/engines/patience/winnable.mjs found, four deals to a letter. They were won
// without ace and king joined, so they are won with that too.
//   node kit/engines/patience/winnable.mjs games/tripeaks/rules.ts '{"layout":"great","jokers":1,"wrap":false}' 256 30000
export const known: Record<string, string> = {
  'peaks-0': 'f3e28c82300ce6fb3c85e41da08a187ff5794fde770f537d96521a7ab57cf428',
  'peaks-1': '3e4cffae5fb1e8715bf3d935f9733ffde47d68f577be796d0df3ed7e77ebf73b',
  'peaks-2': 'fffd7ffdf73ffb9ff7f7ffdfeb9faffbffdffffeedfedffffcfffffffed7f7ef',
  'great-0': '55a096ac0004d293800c281da49218574b45213030c6525d98382136844c9970',
  'great-1': 'de69db0e62b36bf17ffb587f39faffdfcef579fd75277302dd910b72f3bffb23',
  'great-2': 'bd7f5f3d6734fddbff77fddccfb78fb5ff5a7d1faf3feef3f7fbfffffc9ff7f8',
  'towers-0': 'a9a5d6dc290cfab985ef2d2bb4fa387fcf552f7e3dc7973dbc5bf05ee168ed3c',
  'towers-1': 'fefbffceea9f6bf37fffbdfdf9feffdfe63d6cef773fdbded7fdeb77efeff71b',
  'towers-2': 'ff7fff3ff73efffffffffddeffd5bffdf7fe5ffeefeffffff7fffffffedffffe',
  'garden-0': 'b6f99fbf73bef7f2b8cdf58f97f87abffbf73e7eebeed7bfbf1ff37ecfdebb69',
  'garden-1': 'f7cfffdffff7fefbffff7fbdffebdfffd29e7fffffffbffdddbdfbfff7ffffff',
  'garden-2': 'fffffbfffffffff5ffff5fffffcfbfffbf7ffdfffffbdfffdfff7ffffffffffd',
  'hills-0': '743907d23704ce59a401a40090c03843c924206a0302335506b9501086080868',
  'hills-1': '2f8bd3e0ef72e0d54b073f75b3b15599cd554cb516b7a8740590446fd1d49ad6',
  'hills-2': 'bdf5ff29ebbfdfe97f7feeddffc2ff7fbfffbf4effbfbbffffff2ffbffdbd6fd',
};
