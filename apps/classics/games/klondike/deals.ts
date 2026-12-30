// Which deals can be won, by layout, cards drawn and times through the stock:
// what kit/engines/patience/winnable.mjs found, four deals to a letter. They
// were won with kings only in empty columns and no card back from home.
//   node kit/engines/patience/winnable.mjs games/klondike/rules.ts '{"draw":3}'
export const known: Record<string, string> = {
  'klondike-1-0': '9dc9dfcf9facbefd2baea76f142e83bfbfd068fd41e87ef5a9ecda73fede6d63ffbd31c77ff3e79b795ba3baefcc9f9bdf87c8af55f7b34e665db9a34dccd65e',
  'klondike-1-3': '11481740b884be00a80a85a100808085312004041489242128800206da1a0801a00c8188306041583800621008c0930108ac00325d76a35e240d21450301c240',
  'klondike-1-1': '004002000280040822000080000080040000000001000400200002008000000000000180302021002000c01080000081808000020860005c004a3040430000008100022000000200110000002000000000000000000804000280100000400000',
  'klondike-3-0': '9d49dfffffad265dab97b769146c83febac04c99648f6c79ec8cba33fdde4d61ff7c91c4bdfbff9b1b1ff5f6bbdcbffb6bafe8a359b3935c8a1f98c14644f456',
  'klondike-3-3': '01008a2c010c36198991b620000411d0304000da084064400480022600d6082008041100104040c11840150d8251c200908cc0034c300b4e080f90d001214010',
  'yukon': 'f5b8d75ffed665bafb5d55ba51f7b2d9e7fbd675551d5e55255fbdee571c14febcfa94fc2fbcca7f1b6bcf5ade5d27af9d8dd9f8977fcf6def3fd3fa49fbf5b5',
  'double-1-0': 'ffeff7bbeffc27efffffefffbffdfdfffcbbfff5f6fffffffd7fefefd3dff37f',
  'double-3-0': 'e3eef9dffcefefdffefdfbf73faffffcbfa3fefdf15ffffff5bfef5ddfaf27bf',
};
