import assert from 'node:assert/strict';
import { test } from 'node:test';
import { start, testGame, TestTable } from '../../kit/test/harness.ts';
import { defaults } from '../../kit/rules/index.ts';
import { game, solver, type Move, type State } from './rules.ts';

testGame(game, import.meta.url, { longest: 60 });

type Options = NonNullable<Parameters<typeof start<State, Move>>[1]>;
const lostWith = (options: Options) => solver({ ...defaults(game.options), ...options } as State['o']);
const choose = (at: ReturnType<typeof start<State, Move>>, level: 1 | 2 | 3) => game.bot(at.state, { seat: at.turn[0]!, level, options: at.options as never, moves: at.moves(), rng: at.ctx().rng })!;
const sizes = (state: State) => state.heaps.map((heap) => heap.filter(Boolean).length);

test('any number from one heap, and the last one wins', () => {
  const at = start(game);
  assert.equal(at.moves().length, 12);
  at.refused({ heap: 0, take: 0 });
  at.refused({ heap: 0, take: 4 });
  at.refused({ heap: 3, take: 1 });
  at.refused({ heap: 0, take: 1, both: true });
  at.refused({ heap: 0, take: 1, at: 0 });
  at.play({ heap: 2, take: 5 });
  assert.deepEqual(sizes(at.state), [3, 4, 0]);
  assert.deepEqual(at.state.last, [[2, 0], [2, 1], [2, 2], [2, 3], [2, 4]]);
  at.refused({ heap: 2, take: 1 });
  at.play({ heap: 0, take: 3 }).play({ heap: 1, take: 3 }).play({ heap: 1, take: 1 });
  assert.deepEqual(at.over, { winners: [1], reason: 'Took the last one' });
});

test('the last one loses', () => {
  const at = start(game, { lose: true });
  at.play({ heap: 0, take: 3 }).play({ heap: 1, take: 4 }).play({ heap: 2, take: 4 });
  assert.equal(at.over, null);
  at.play({ heap: 2, take: 1 });
  assert.deepEqual(at.over, { winners: [0], reason: 'The other side had to take the last one' });
});

test('at most three', () => {
  const at = start(game, { heaps: '21', most: 3 });
  assert.deepEqual(at.moves(), [{ heap: 0, take: 1 }, { heap: 0, take: 2 }, { heap: 0, take: 3 }]);
  at.refused({ heap: 0, take: 4 });
  for (let n = 0; n < 7; n++) at.play({ heap: 0, take: 3 });
  assert.deepEqual(at.over?.winners, [0]);
});

test('from both heaps, the same number', () => {
  const at = start(game, { heaps: '5-8', from: 'both' });
  assert.equal(at.moves().length, 5 + 8 + 5);
  at.refused({ heap: 1, take: 2, both: true });
  at.refused({ heap: 0, take: 6, both: true });
  assert.equal(game.say(at.state, 0, { heap: 0, take: 4, both: true }), '5 · 8 → 1 · 4');
  at.play({ heap: 0, take: 4, both: true });
  assert.deepEqual(sizes(at.state), [1, 4]);
  at.play({ heap: 1, take: 3 }).play({ heap: 0, take: 1, both: true });
  assert.deepEqual(at.over?.winners, [0]);
});

test('pins: one, or two side by side, never over a gap', () => {
  const at = start(game, { heaps: '1-11', from: 'row' });
  assert.equal(at.moves().length, 1 + 11 + 10);
  at.refused({ heap: 0, take: 2, at: 0 });
  at.refused({ heap: 1, take: 3, at: 0 });
  at.refused({ heap: 1, take: 1 });
  assert.equal(game.say(at.state, 0, { heap: 1, take: 2, at: 4 }), '11 → 4 · 5');
  assert.equal(game.say(at.state, 0, { heap: 0, take: 1, at: 0 }), '1 → 0');
  at.play({ heap: 1, take: 1, at: 4 });
  at.refused({ heap: 1, take: 2, at: 3 });
  at.refused({ heap: 1, take: 1, at: 4 });
  at.play({ heap: 1, take: 2, at: 2 });
  assert.deepEqual(at.state.heaps[1], [1, 1, 0, 0, 0, 1, 1, 1, 1, 1, 1]);
});

test('options that do not go together', () => {
  const all = defaults(game.options);
  assert.ok(game.check!({ ...all, from: 'both' }));
  assert.ok(game.check!({ ...all, from: 'row', most: 3 }));
  assert.equal(game.check!({ ...all, from: 'both', heaps: 'chance' }), null);
  // One heap without a limit is over with the first move.
  assert.ok(game.check!({ ...all, heaps: '21' }));
  assert.equal(game.check!({ ...all, heaps: '21', from: 'row' }), null);
});

test('surprise heaps: three or four, none alike; two when taking from both', () => {
  for (let seed = 1; seed < 40; seed++) {
    for (const from of ['one', 'both', 'row']) {
      const heaps = sizes(start(game, { heaps: 'chance', from }, { seed }).state);
      assert.equal(new Set(heaps).size, heaps.length);
      assert.ok(from === 'both' ? heaps.length === 2 : heaps.length === 3 || heaps.length === 4);
      assert.ok(heaps.every((size) => size >= 2 && size <= 9));
    }
  }
});

test('what the computer knows is what the books say', () => {
  const three = (each: (a: number, b: number, c: number) => void) => {
    for (let a = 0; a < 7; a++) for (let b = a; b < 7; b++) for (let c = b; c < 7; c++) each(a, b, c);
  };
  const [nim, avoid] = [lostWith({}), lostWith({ lose: true })];
  three((a, b, c) => {
    const at = [a, b, c].filter(Boolean);
    assert.equal(nim(at), (a ^ b ^ c) === 0, `${at}`);
    // With nothing but ones left, an odd number is bad. Until then it is the same as ever.
    assert.equal(avoid(at), c <= 1 ? (a + b + c) % 2 === 1 : (a ^ b ^ c) === 0, `${at}, the last one loses`);
  });
  const [few, fewAvoid] = [lostWith({ most: 3 }), lostWith({ most: 3, lose: true })];
  for (let n = 1; n <= 21; n++) {
    assert.equal(few([n]), n % 4 === 0);
    assert.equal(fewAvoid([n]), n % 4 === 1);
  }
  const both = lostWith({ from: 'both' });
  const cold = [[1, 2], [3, 5], [4, 7], [6, 10], [8, 13]].map(String);
  for (let a = 1; a <= 9; a++) for (let b = a; b <= 13; b++) assert.equal(both([a, b]), cold.includes(`${a},${b}`), `${a}, ${b}`);
  // How much each row is worth in a sum of rows, from the literature on Kayles.
  const worth = [0, 1, 2, 3, 1, 4, 3, 2, 1, 4, 2, 6];
  const pins = lostWith({ from: 'row' });
  for (let a = 1; a < worth.length; a++) for (let b = a; b < worth.length; b++) assert.equal(pins([a, b]), worth[a] === worth[b], `rows of ${a} and ${b}`);
});

test('hard wins every game that can be won, from any preset', () => {
  for (const options of [{}, { heaps: '1-3-5-7', lose: true }, { heaps: '21', most: 3 }, { heaps: '5-8', from: 'both' }, { heaps: '1-11', from: 'row' }, { heaps: '21', from: 'row', lose: true }, { heaps: 'chance' }] as Options[]) {
    for (let seed = 1; seed < 6; seed++) {
      const at = start(game, options, { seed });
      const first = !lostWith(options)(sizes(at.state).sort((a, b) => a - b));
      while (!at.over) at.play(choose(at, at.turn[0] === (first ? 0 : 1) ? 3 : 2));
      assert.deepEqual(at.over.winners, [first ? 0 : 1], JSON.stringify(options));
    }
  }
});

test('easy can be beaten, medium is between', () => {
  const won = (level: 1 | 2) => {
    let count = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const at = start(game, { heaps: '1-3-5-7', lose: true }, { seed });
      while (!at.over) at.play(at.turn[0] === seed % 2 ? choose(at, level) : at.ctx().rng.pick(at.moves()));
      if (at.over.winners[0] === seed % 2) count++;
    }
    return count;
  };
  const [easy, medium] = [won(1), won(2)];
  assert.ok(easy < 50 && medium > easy && medium > 45, `easy won ${easy} and medium ${medium} of 60`);
});

test('a table: the clock runs out, and taking back needs both', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 2, clock: { base: 60_000, plus: 0 } }).must(2, 'sit');
  table.must(1, 'move', { move: { heap: 2, take: 2 } });
  table.must(1, 'undo').must(2, 'undo');
  assert.equal(table.view(1).n, 0);
  assert.ok(table.tick());
  assert.deepEqual(table.view(1).result?.winners, [1]);
});
