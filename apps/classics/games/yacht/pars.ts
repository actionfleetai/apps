// What each box brings on average, in hundredths of a point: when it alone is
// played for in one turn, and over a whole game well played with three rolls.
// Found by letting the computer player play some hundred games against
// itself, with what it learnt from the games before.
export type Pars = Record<string, readonly [one: number, all: number]>;
export const PARS: Record<'yacht' | 'yatzy' | 'american' | 'six', Pars> = {
  yacht: { ones: [205, 125], twos: [415, 422], threes: [625, 728], fours: [835, 1043], fives: [1050, 1339], sixes: [1260, 1637], full: [693, 2040], four: [453, 1465], low: [588, 1896], high: [588, 1999], chance: [2330, 2374], all: [227, 1443] },
  yatzy: { ones: [205, 231], twos: [415, 554], threes: [625, 912], fours: [835, 1252], fives: [1050, 1612], sixes: [1260, 2050], pair: [1058, 1096], pairs: [1188, 1911], three: [951, 1609], four: [453, 1189], low: [293, 392], high: [391, 957], full: [693, 2046], chance: [2330, 2331], all: [227, 1645] },
  american: { ones: [205, 202], twos: [415, 521], threes: [625, 853], fours: [835, 1179], fives: [1050, 1534], sixes: [1260, 1894], three: [1516, 2242], four: [557, 1249], full: [905, 2214], low: [1843, 2945], high: [1041, 3343], chance: [2330, 2252], all: [227, 1590] },
  six: { ones: [246, 229], twos: [498, 625], threes: [750, 1007], fours: [1002, 1390], fives: [1260, 1829], sixes: [1512, 2219], pair: [1119, 1151], pairs: [1650, 2071], trio: [636, 1989], three: [1222, 1662], four: [815, 2004], five: [299, 1340], low: [652, 1280], high: [872, 1853], whole: [412, 1383], full: [1509, 2516], villa: [360, 1704], tower: [427, 2120], chance: [2796, 2876], all: [201, 1891] },
};
