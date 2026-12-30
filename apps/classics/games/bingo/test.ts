import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rngOver, seeded } from '../../kit/rules/index.ts';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { columnOf, game, missed, nameOf, nearest, PICTURES, waysOf, type Move, type State } from './rules.ts';

// Marks and "Next" by eight players, for up to ninety calls.
testGame(game, import.meta.url, { longest: 9000, beats: null });

type Table = Trial<State, Move>;
const open = (options: object = {}, how: { seats?: number; seed?: number } = {}): Table => start<State, Move>(game, options as never, { seats: 2, ...how });
/** Puts these numbers next in the deck. */
const stack = (one: Table, nums: number[]): Table => {
  one.state.deck = [...nums, ...one.state.deck.filter((n) => !nums.includes(n))];
  return one;
};
/** The numbers of a row of a seat's card. */
const row = (one: Table, seat: number, n = 0, cols = 5): number[] => one.state.hands[seat]![0]!.nums.slice(n * cols, n * cols + cols).filter(Boolean);
const next = (one: Table): void => void one.wait(one.wakes - one.now);
const ready = (one: Table, ...seats: number[]): Table => {
  for (const seat of seats) one.play({ next: one.state.called.length }, seat);
  return one;
};
const markAll = (one: Table, seat: number): void => {
  for (const move of missed(one.state.hands[seat]!, one.state.called)) one.play(move, seat);
};
/** Seats whose cards share no number, so that only one of them is served. */
const apart = (options: object, most = 400): Table => {
  for (let seed = 1; seed < most; seed++) {
    const one = open(options, { seed });
    if (!row(one, 0).some((n) => row(one, 1).includes(n))) return one;
  }
  throw new Error('none found');
};

test('5 × 5: numbers stand in their columns, once, round a free middle', () => {
  for (let seed = 1; seed < 40; seed++) {
    for (const { nums, dabs } of open({ cards: 4 }, { seed }).state.hands.flat()) {
      assert.equal(nums[12], 0);
      assert.equal(dabs, 1 << 12);
      nums.forEach((n, at) => at !== 12 && assert.equal(columnOf(75, n), at % 5));
      assert.equal(new Set(nums).size, 25);
    }
  }
  assert.deepEqual([1, 15, 16, 45, 46, 75].map((n) => nameOf(75, n)), ['B 1', 'B 15', 'I 16', 'N 45', 'G 46', 'O 75']);
});

test('3 × 9: five in each row, one to three in each column, rising', () => {
  for (let seed = 1; seed < 80; seed++) {
    for (const { nums } of open({ kind: 90, cards: 4 }, { seed }).state.hands.flat()) {
      for (const n of [0, 1, 2]) assert.equal(nums.slice(n * 9, n * 9 + 9).filter(Boolean).length, 5);
      for (let column = 0; column < 9; column++) {
        const down = [0, 9, 18].map((from) => nums[from + column]!).filter(Boolean);
        assert.ok(down.length >= 1);
        assert.deepEqual(down, [...down].sort((a, b) => a - b));
        assert.ok(down.every((n) => columnOf(90, n) === column));
      }
    }
  }
  assert.deepEqual([9, 10, 80, 90].map((n) => columnOf(90, n)), [0, 1, 8, 8]);
});

test('patterns: how many ways there are to each', () => {
  const flat = (many: number) => Array(many).fill(1);
  assert.deepEqual((['line', 'two', 'corners', 'cross', 'full'] as const).map((prize) => waysOf(75, flat(25), prize).length), [12, 66, 1, 1, 1]);
  assert.equal(waysOf(36, flat(16), 'line').length, 10);
  assert.equal(waysOf(30, flat(9), 'line').length, 8);
  assert.deepEqual(waysOf(30, flat(9), 'cross'), [0b101010101]);
  assert.deepEqual(waysOf(36, flat(16), 'corners'), [(1 << 0) | (1 << 3) | (1 << 12) | (1 << 15)]);
  const card = open({ kind: 90 }).state.hands[0]![0]!;
  assert.equal(waysOf(90, card.nums, 'line').length, 3, 'only rows are lines');
  assert.equal(waysOf(90, card.nums, 'two').length, 3);
  assert.equal(nearest({ kind: 90 } as never, card, 'corners').left, 4);
  assert.equal(nearest({ kind: 90 } as never, card, 'full').left, 15);
  assert.equal(PICTURES.length, 36);
  assert.equal(new Set(PICTURES).size, 36);
});

test('only what was called can be marked, once', () => {
  const one = stack(open(), []);
  stack(one, row(one, 0));
  assert.match(one.refused({ card: 0, at: 0 }, 0), /has not been called/);
  next(one);
  one.play({ card: 0, at: 0 }, 0);
  assert.match(one.refused({ card: 0, at: 0 }, 0), /already/);
  one.refused({ card: 0, at: 12 }, 0);
  one.refused({ card: 1, at: 0 }, 0);
  one.refused({ card: 0, at: 25 }, 0);
});

test('a missed number can still be marked later, and bingo has to be marked before it is called', () => {
  const one = apart({});
  stack(one, row(one, 0));
  for (let n = 0; n < 5; n++) next(one);
  assert.match(one.refused({ bingo: true }, 0), /Not yet/);
  assert.ok(!one.moves(0).some((move) => 'bingo' in move));
  markAll(one, 0);
  assert.equal(one.view(1).left[0], 0, 'everyone sees that nothing is left');
  one.play({ bingo: true }, 0);
  assert.equal(one.over, null, 'the other may have it too');
  assert.deepEqual(one.turn, [1]);
  one.wait(3000);
  assert.deepEqual(one.over, { winners: [0], reason: 'A line on call 5' });
});

test('two who have it on the same call share the win', () => {
  const one = open();
  one.state.hands[1]![0]!.nums = [...one.state.hands[0]![0]!.nums];
  stack(one, row(one, 0));
  for (let n = 0; n < 5; n++) next(one);
  markAll(one, 0);
  markAll(one, 1);
  one.play({ bingo: true }, 1);
  one.play({ bingo: true }, 0);
  assert.deepEqual(one.over, { winners: [0, 1], reason: 'A line on call 5' });
});

test('a second caller ends the wait when the rest are ready', () => {
  const one = open({}, { seats: 3 });
  one.state.hands[1]![0]!.nums = [...one.state.hands[0]![0]!.nums];
  stack(one, row(one, 0));
  for (let n = 0; n < 5; n++) next(one);
  markAll(one, 0);
  markAll(one, 1);
  one.play({ bingo: true }, 0).play({ pass: true }, 2).play({ bingo: true }, 1);
  assert.deepEqual(one.over?.winners, [0, 1]);
});

test('the others can say at once that they do not have it', () => {
  const one = apart({});
  stack(one, row(one, 0));
  for (let n = 0; n < 5; n++) next(one);
  markAll(one, 0);
  ready(one, 1).play({ bingo: true }, 0);
  assert.deepEqual(one.turn, [1], 'whoever was ready looks again');
  one.play({ pass: true }, 1);
  assert.deepEqual(one.over?.winners, [0]);
});

test('the next call comes at once when all are ready, and by the clock when they are not', () => {
  const one = open({}, { seats: 3 });
  assert.equal(one.wakes - one.now, 3500, 'time to look at the cards first');
  ready(one, 0, 2);
  assert.equal(one.state.called.length, 0);
  one.refused({ next: 1 }, 1);
  ready(one, 1);
  assert.equal(one.state.called.length, 1);
  assert.deepEqual(one.turn, [0, 1, 2]);
  assert.equal(one.wakes - one.now, 6000);
  next(one);
  assert.equal(one.state.called.length, 2);
});

test('the clock stands still while someone asks it to wait, and runs again after', () => {
  const one = open();
  one.play({ wait: true }, 1);
  assert.equal(one.wakes, 0);
  one.refused({ wait: true }, 1);
  one.refused({ wait: false }, 0);
  ready(one, 0, 1);
  assert.equal(one.state.called.length, 1);
  assert.equal(one.wakes, 0);
  one.play({ wait: false }, 1);
  assert.equal(one.wakes - one.now, 6000);
  assert.equal(open({ speed: 0 }).wakes, 0, 'nor does it run where all have to be ready');
});

test('from hand to hand on one device there is no clock at all', () => {
  const one = open();
  one.play({ wait: true }, 1).play({ byHand: true }, 0);
  assert.equal(one.wakes, 0);
  one.refused({ byHand: true }, 1);
  one.refused({ wait: false }, 1);
  assert.deepEqual(game.bot(one.view(1), { seat: 1, level: 3, options: one.options as never, moves: null, rng: one.ctx().rng }), { next: 0 }, 'the hint is something to do');
  ready(one, 0, 1);
  assert.equal(one.state.called.length, 1);
  assert.equal(one.wakes, 0);
});

test('cards that mark themselves, and bingo that calls itself', () => {
  const one = open({ mark: true });
  stack(one, row(one, 0));
  next(one);
  assert.ok(one.state.hands[0]![0]!.dabs & 1);
  assert.equal(missed(one.state.hands[0]!, one.state.called).length, 0);
  const two = apart({ mark: true, call: false });
  stack(two, row(two, 0));
  for (let n = 0; n < 5; n++) next(two);
  assert.deepEqual(two.over, { winners: [0], reason: 'A line on call 5' });
  const three = apart({ call: false });
  stack(three, row(three, 0));
  for (let n = 0; n < 5; n++) next(three);
  assert.match(three.refused({ bingo: true }, 0), /called for you/);
  markAll(three, 0);
  assert.deepEqual(three.state.claims, [0]);
  three.wait(3000);
  assert.deepEqual(three.over?.winners, [0]);
});

test('a line, two lines, then the full card: the full card beats both lines', () => {
  const one = open({ kind: 90, win: 'all' });
  // Seat 0 has both lines first; seat 1 fills the card.
  const [mine, theirs] = [one.state.hands[0]![0]!, one.state.hands[1]![0]!];
  const [a, b, c] = [0, 1, 2].map((n) => row(one, 0, n, 9));
  const full = theirs.nums.filter(Boolean);
  const hold = c!.filter((n) => !full.includes(n));
  assert.ok(hold.length, 'the cards differ');
  stack(one, [...new Set([...a!, ...b!, ...full])]);
  let seen = 0;
  while (!one.over && one.state.called.length < 40) {
    next(one);
    for (const seat of [0, 1]) {
      if (!one.turn.includes(seat)) continue;
      markAll(one, seat);
      if (one.moves(seat).some((move) => 'bingo' in move) && (seat === 0 || one.state.prize === 2)) one.play({ bingo: true }, seat);
    }
    seen = Math.max(seen, one.state.won.length);
  }
  assert.ok(mine.dabs);
  assert.deepEqual(one.state.won.map(({ prize, seats }) => [prize, seats]), [['line', [0]], ['two', [0]], ['full', [1]]]);
  assert.deepEqual(one.over!.winners, [1]);
  assert.deepEqual(one.over!.scores, [3, 4]);
  assert.match(one.over!.reason, /^The full card on call \d+$/);
});

test('corners, an X and the full card of a 5 × 5', () => {
  for (const [win, many, reason] of [['corners', 4, 'Four corners on call 4'], ['cross', 8, 'An X on call 8'], ['full', 24, 'The full card on call 24'], ['two', 8, 'Two lines on call 8']] as const) {
    const one = open({ win });
    const { nums } = one.state.hands[0]![0]!;
    stack(one, waysOf(75, nums, win).map((way) => nums.filter((n, at) => n && (way >> at) & 1)).find((list) => list.length === many)!);
    for (let n = 0; n < many; n++) next(one);
    markAll(one, 0);
    one.play({ bingo: true }, 0).wait(3000);
    assert.deepEqual(one.over, { winners: [0], reason });
  }
  assert.throws(() => open({ kind: 90, win: 'cross' }), /square/);
});

test('it ends when everything was called and nobody says anything', () => {
  const one = open({ kind: 30 });
  for (let n = 0; n < 30; n++) next(one);
  assert.equal(one.over, null, 'there is a last look at the cards');
  next(one);
  assert.deepEqual(one.over, { winners: [], reason: 'Everything was called, and nobody called bingo' });
  // With a line won before, that line decides.
  const two = open({ kind: 30, win: 'line-full' });
  stack(two, row(two, 0, 0, 3));
  for (let n = 0; n < 3; n++) next(two);
  markAll(two, 0);
  two.play({ bingo: true }, 0);
  while (!two.over) next(two);
  assert.deepEqual(two.over, { winners: [0], reason: 'Everything was called', scores: [1, 0] });
});

test('others see how many are left, never the cards or what comes next, until it is over', () => {
  const one = open({ mark: true, call: false }, { seats: 3 });
  next(one);
  const seen = one.view(1);
  assert.deepEqual(seen.hands.map((hand: unknown[]) => hand.length), [0, 1, 0]);
  assert.equal(seen.deck, undefined);
  assert.equal(seen.rest, 74);
  assert.equal(seen.left.length, 3);
  assert.deepEqual(one.view(null).hands, [[], [], []]);
  while (!one.over) next(one);
  assert.deepEqual(one.view(1).hands.map((hand: unknown[]) => hand.length), [1, 1, 1]);
  assert.equal(one.view(1).deck, undefined);
});

test('what a player marks is told to nobody else', () => {
  const one = open();
  stack(one, row(one, 0));
  next(one);
  one.play({ card: 0, at: 0 }, 0);
  assert.deepEqual(one.notes.at(-1)!.only, [0]);
});

test('a "Next" that crosses with a call or a bingo is not taken for the one after it', () => {
  const one = apart({});
  stack(one, row(one, 0));
  next(one);
  const early = one.moves(1).find((move) => 'next' in move)!;
  next(one);
  assert.match(one.refused(early, 1), /came first/);
  assert.deepEqual(one.turn, [0, 1], 'they can still mark the new one');
  for (let n = 0; n < 3; n++) next(one);
  markAll(one, 0);
  const late = one.moves(1).find((move) => 'next' in move)!;
  one.play({ bingo: true }, 0);
  assert.match(one.refused(late, 1), /came first/);
  one.play({ pass: true }, 1);
  assert.deepEqual(one.over?.winners, [0]);
});

test('moves of the wrong shape are refused', () => {
  const one = open();
  stack(one, row(one, 0));
  next(one);
  for (const move of [{ card: '0', at: 0 }, { card: [0], at: 0 }, { card: 0, at: '0' }, { card: 0, at: 0.5 }, { card: -1, at: 0 }, { card: 0, at: 99 }, { bingo: 1 }, { next: true }, { next: 0 }, { pass: true }, { wait: 1 }, { byHand: false }, {}]) {
    one.refused(move as never, 0);
  }
});

test('a hint goes on helping someone the calls wait for', () => {
  const one = open();
  stack(one, row(one, 0));
  next(one);
  one.play({ wait: true }, 0);
  assert.deepEqual(game.bot(one.view(0), { seat: 0, level: 3, options: one.options as never, moves: null, rng: one.ctx().rng }), { card: 0, at: 0 });
});

test('an easy player overlooks some, a hard one nothing', () => {
  const late = (level: 1 | 3) => {
    const one = open({ win: 'full' }, { seed: 8 });
    const rng = rngOver(seeded(level, 2, 3, 4));
    let many = 0;
    while (one.state.called.length < 60) {
      if (!one.turn.includes(0)) {
        many += missed(one.state.hands[0]!, one.state.called).length;
        ready(one, 1);
      } else {
        const move = game.bot(one.view(0), { seat: 0, level, options: one.options as never, moves: one.moves(0), rng })!;
        one.play('bingo' in move ? { next: one.state.called.length } : move, 0);
      }
    }
    return many;
  };
  assert.equal(late(3), 0);
  assert.ok(late(1) > 0);
  const one = open();
  one.play({ wait: true }, 0);
  assert.deepEqual(game.bot(one.view(0), { seat: 0, level: 2, options: one.options as never, moves: null, rng: one.ctx().rng }), { wait: false }, 'a seat it took over does not hold up the calls');
});

test('a table: the clock calls, computer players mark, and someone wins', () => {
  const table = new TestTable(game).must(1, 'open', { bots: 3, seats: 4, options: { mark: true } });
  for (let n = 0; n < 2000 && table.view(1).phase === 'play'; n++) assert.ok(table.tick());
  const { result, game: end } = table.view(1);
  assert.match(result!.reason, /^A line on call \d+$/);
  assert.ok(!result!.winners.includes(0), 'nobody called it for the one who slept');
  assert.equal(end.hands.length, 4);
});
