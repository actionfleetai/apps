import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rngOver, seeded } from '../../rules/index.ts';
import { BUILDING, type Board } from './building.ts';
import { CLEARING } from './clearing.ts';
import { planColumns, planPlaces, TALL, type Plan } from './layout.ts';
import { numbered } from './patience.ts';
import { HOME, STOCK, WASTE } from './kind.ts';
import { BUILDS, CLEARS } from './samples.ts';

/** What is left for the game on a phone, a small one, one on its side, and a wide screen. */
const ROOMS = { phone: [382, 570], small: [352, 400], side: [760, 200], wide: [900, 752] } as const;

const fits = (plan: Plan, where: string) => {
  const spots = [...plan.at.values(), ...plan.columns.flat()];
  for (const [x, y] of spots) assert.ok(x > -0.01 && y > -0.01 && x + 1 < plan.cols + 0.01 && y + TALL < plan.rows + 0.01, `${where}: a card at ${x.toFixed(2)}, ${y.toFixed(2)} of ${plan.cols.toFixed(2)} × ${plan.rows.toFixed(2)}`);
};
/** No two places in the rows above the columns, or beside each other in a layout, lie on one another. */
const apart = (spots: (readonly [number, number])[], where: string) => {
  for (const [n, [x, y]] of spots.entries()) for (const [u, v] of spots.slice(n + 1)) assert.ok(Math.abs(x - u) >= 0.99 || Math.abs(y - v) >= TALL - 0.01, `${where}: two on one another`);
};

for (const [name, how] of Object.entries(BUILDS)) {
  test(`${name}: every card is on the screen, all through a game`, () => {
    const rng = rngOver(seeded(4, 3, 2, 1));
    let board: Board = BUILDING.lay(how, numbered(how, 3));
    let longest = 0;
    for (let n = 0; n < 250; n++) {
      for (const [size, [width, height]] of Object.entries(ROOMS)) {
        for (const [beside, laid] of [[false], [true], [false, true]] as const) {
          if (laid && (how.draw === 'row' || !how.draw)) continue;
          const plan = planColumns(board, width, height, beside, laid);
          fits(plan, size);
          if (!n) apart([...plan.at.values(), ...plan.columns.map((column) => column[0]!)], size);
        }
      }
      const steps = BUILDING.steps(board);
      if (!steps.length) break;
      board = BUILDING.after(board, rng.pick(steps));
      longest = Math.max(longest, ...board.columns.map((column) => column.length));
    }
    assert.ok(longest > 3);
    const { cols } = planColumns(board, ...ROOMS.small);
    assert.ok(352 / cols > (how.columns.length > 10 ? 27 : 31), `cards ${Math.round(352 / cols)} px wide on a small phone`);
  });
}
test('with the rest beside them, long columns show more of each card on a wide screen', () => {
  const long: Board = { ...BUILDING.lay(BUILDS.yukon!, numbered(BUILDS.yukon!, 1)), columns: Array(7).fill(Array.from({ length: 16 }, (_, n) => n)), closed: Array(7).fill(4) };
  for (const [width, height] of [ROOMS.wide, [548, 366]] as const) {
    const [above, beside] = [false, true].map((way) => {
      const plan = planColumns(long, width, height, way);
      const [last, before] = [plan.columns[6]!.at(-1)!, plan.columns[6]!.at(-2)!];
      return ((last[1] - before[1]) * width) / plan.cols;
    }) as [number, number];
    assert.ok(beside > above * 1.2, `${beside.toFixed(1)} px of each card, and ${above.toFixed(1)} with the foundations above`);
  }
  assert.deepEqual(planColumns(long, ...ROOMS.phone, true), planColumns(long, ...ROOMS.phone), 'a phone held upright stays as it was');
});

test('the waste laid out: eleven cards can be read, and the cards stay as large', () => {
  const how = BUILDS['forty thieves']!;
  const lain = BUILDING.lay(how, numbered(how, 1));
  for (const [width, height] of [ROOMS.phone, ROOMS.small, ROOMS.wide]) {
    const [plain, laid] = [false, true].map((way) => planColumns(lain, width, height, false, way)) as [Plan, Plan];
    assert.equal(laid.cols, plain.cols);
    assert.ok(laid.waste.shown >= 11);
    assert.ok(laid.at.get(WASTE)![0] + (laid.waste.shown - 1) * laid.waste.step + 1 <= laid.cols + 0.01);
  }
  assert.deepEqual(planColumns(lain, ...ROOMS.side, false, true), planColumns(lain, ...ROOMS.side, true), 'a phone on its side has no room for it');
});
test('more than ten columns go in two rows on a phone, and neither row lies on the other', () => {
  const how = BUILDS.limited!;
  const lain = BUILDING.lay(how, numbered(how, 1));
  for (const long of [3, 6, 14]) {
    const board: Board = { ...lain, columns: lain.columns.map((column, c) => (c === 2 ? lain.pack.slice(0, long) : column)) };
    const plan = planColumns(board, ...ROOMS.small, false, true);
    assert.ok(ROOMS.small[0] / plan.cols > 33);
    const floor = Math.max(...plan.columns.slice(0, 6).map((column) => column.at(-1)![1] + TALL));
    assert.ok(plan.columns.slice(6).every((column) => column[0]![1] >= floor));
    fits(plan, `${long} cards`);
  }
  assert.equal(new Set(planColumns(lain, ...ROOMS.wide).columns.map((column) => column[0]![1])).size, 1, 'one row on a wide screen');
});
test('roomy: more of each card where the screen is high, the same where it is not, and still on the screen', () => {
  const lain = BUILDING.lay(BUILDS.freecell!, numbered(BUILDS.freecell!, 1));
  const shows = (roomy: boolean, [width, height]: readonly [number, number]) => {
    const { columns } = planColumns(lain, width, height, false, false, roomy);
    return columns[0]![1]![1] - columns[0]![0]![1];
  };
  assert.ok(shows(true, ROOMS.phone) > shows(false, ROOMS.phone) * 1.2);
  assert.equal(shows(true, ROOMS.wide), shows(false, ROOMS.wide));
  const long: Board = { ...lain, columns: [lain.pack.slice(0, 19), ...lain.columns.slice(1)] };
  for (const [size, [width, height]] of Object.entries(ROOMS)) fits(planColumns(long, width, height, false, false, true), size);
});
test('the rows left in the stock can be counted, and none lies on a foundation', () => {
  for (const name of ['spider, one suit', 'spiderette', 'scorpion']) {
    const how = BUILDS[name]!;
    const lain = BUILDING.lay(how, numbered(how, 1));
    const rows = Math.ceil(lain.stock.length / lain.columns.length);
    for (const [width, height] of Object.values(ROOMS)) {
      const plan = planColumns(lain, width, height);
      assert.ok(plan.at.get(HOME)![0] >= plan.at.get(STOCK)![0] + 1 + (rows - 1) * plan.row![0]);
    }
  }
});

for (const [name, how] of Object.entries(CLEARS)) {
  test(`${name}: every place is on the screen`, () => {
    const board = CLEARING.lay(how, numbered(how, 3));
    for (const [size, [width, height]] of Object.entries(ROOMS)) {
      const plan = planPlaces(board, width, height);
      fits(plan, size);
      apart([...plan.at].filter(([at]) => at >= 100).map(([, spot]) => spot), size);
    }
  });
}
test('in the corners above a pyramid: larger where the room is wide, and nothing lies on it', () => {
  for (const cells of [0, 1, 2]) {
    const how = { ...CLEARS['pyramid, the drawn card beside the waste']!, cells };
    const board = CLEARING.lay(how, numbered(how, 3));
    for (const size of ['side', 'wide'] as const) {
      const [below, corners] = [false, true].map((way) => planPlaces(board, ROOMS[size][0], ROOMS[size][1], way)) as [Plan, Plan];
      fits(corners, size);
      const [pyramid, rest] = [[...corners.at.values()].slice(0, 28), [...corners.at.values()].slice(28)];
      assert.equal(rest.length, 4 + cells);
      apart(rest, size);
      for (const spot of rest) for (const card of pyramid) apart([spot, card], size);
      const shows = (plan: Plan) => ((plan.at.get(1)![1] - plan.at.get(0)![1]) * ROOMS[size][0]) / plan.cols;
      assert.ok(shows(corners) > shows(below) * 1.3, `${size}: ${shows(corners).toFixed(1)} px of a card, and ${shows(below).toFixed(1)}`);
    }
    assert.deepEqual(planPlaces(board, ...ROOMS.phone, true), planPlaces(board, ...ROOMS.phone), 'a phone held upright stays as it was');
  }
});
