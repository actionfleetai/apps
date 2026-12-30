import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FULL, start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { rngOver, seeded } from '../../kit/rules/index.ts';
import { Position, squaresOf } from './position.ts';
import { game, stateOf, type Move, type State } from './rules.ts';

testGame(game, import.meta.url, { games: FULL ? 40 : 4, longest: 1500 });

type Options = Partial<State['o']>;
const FLYING: Options = { flying: true, back: true, crown: 'man' };
const MOST: Options = { ...FLYING, take: 'most' };

/** A game from a position: `from('dark', '1 K5', '32')` has dark to move, with a man on 1 and a king on 5. */
function from(turn: 'dark' | 'light', dark: string, light: string, options: Options = {}): Trial<State, Move> {
  const at = start<State, Move>(game, options);
  const cells = at.state.cells.map(() => 0);
  for (const [side, list] of [dark, light].entries()) for (const one of list.split(' ').filter(Boolean)) cells[Number(one.replace('K', ''))] = side + 1 + (one[0] === 'K' ? 4 : 0);
  at.state = stateOf(at.state.o, cells, turn === 'dark' ? 0 : 1);
  return at;
}
const move = (text: string): Move => {
  const [a, b] = text.split(/[-x]/).map(Number);
  return { from: a!, to: b! };
};
/** Plays '11-15 22x18 18x11', a jump at a time; gives back what the list of moves says. */
const line = (at: Trial<State, Move>, moves: string): string[] =>
  moves.split(' ').flatMap((text) => {
    const said = game.say(at.state, at.turn[0]!, move(text));
    at.play(move(text));
    return said ? [said] : [];
  });
const can = (at: Trial<State, Move>): string => at.moves().map((one) => `${one.from}-${one.to}`).sort().join(' ');
const men = (at: Trial<State, Move>, piece: number): number[] => at.state.cells.flatMap((one, n) => (one === piece ? [n] : []));

// ---------- the moves ----------

/** Turns of that many moves each, counted. Chains that end alike count once. */
function count(at: Position, depth: number): number {
  let sum = 0;
  const seen = new Set<string>();
  const go = () => {
    for (const step of at.steps()) {
      at.make(step);
      const name = step.over ? `${at.low},${at.high}` : '';
      if (at.chain) go();
      else if (!seen.has(name)) {
        if (name) seen.add(name);
        sum += depth > 1 ? count(at, depth - 1) : 1;
      }
      at.back();
    }
  };
  go();
  return sum;
}
const COUNTS: [name: string, options: Options, numbers: number[]][] = [
  ['American', {}, [7, 49, 302, 1469, 7361, 36768, 179740, 845931]],
  ['International', { ...MOST, size: 10, first: 'light' }, [9, 81, 658, 4265, 27117, 167140, 1049442]],
  ['Russian', { ...FLYING, crown: 'king', first: 'light' }, [7, 49, 302, 1469, 7482, 37986, 190146]],
  ['Brazilian', { ...MOST, first: 'light' }, [7, 49, 302, 1469, 7473, 37628, 187302, 907830]],
];
for (const [name, options, numbers] of COUNTS) {
  test(`the count of moves is the known one: ${name}`, () => {
    const { state } = start<State, Move>(game, options);
    const at = new Position(state.o as never, state.cells, state.turn);
    const { low, high } = at;
    for (const [n, want] of numbers.entries()) if (FULL || want < 200_000) assert.equal(count(at, n + 1), want, `${n + 1} moves deep`);
    assert.deepEqual([at.low, at.high, at.cells], [low, high, state.cells], 'taking steps back leads to the same position');
  });
}

test('the board: numbers, men and corners', () => {
  const at = start<State, Move>(game);
  assert.deepEqual([men(at, 1).length, men(at, 2).length], [12, 12]);
  assert.deepEqual([men(at, 1).at(-1), men(at, 2)[0]], [12, 21]);
  for (const [size, each] of [[6, 6], [10, 20], [12, 30]] as const) assert.equal(men(start<State, Move>(game, { size }), 1).length, each);
  const left = squaresOf(8, 'left'), right = squaresOf(8, 'right');
  assert.deepEqual([left.col[1], left.row[1], left.col[29], left.row[29]], [1, 0, 0, 7]);
  assert.deepEqual([right.col[1], right.col[29], right.col[32]], [0, 1, 7]);
  assert.equal(can(start<State, Move>(game, { corner: 'right' })), '10-13 10-14 11-14 11-15 12-15 12-16 9-13');
});
test('dark goes first, or light', () => {
  assert.equal(can(start<State, Move>(game)), '10-14 10-15 11-15 11-16 12-16 9-13 9-14');
  assert.equal(can(start<State, Move>(game, { first: 'light' })), '21-17 22-17 22-18 23-18 23-19 24-19 24-20');
});
test('men step forwards only, kings both ways, one square', () => {
  assert.equal(can(from('dark', '14', '32')), '14-17 14-18');
  assert.equal(can(from('dark', 'K14', '32')), '14-10 14-17 14-18 14-9');
});
test('who can jump must, and only then', () => {
  const at = from('dark', '14 1', '18');
  assert.equal(can(at), '14-23');
  assert.match(at.refused(move('1-5')), /must jump/);
  assert.match(at.refused(move('14-17')), /must jump/);
  assert.match(at.refused(move('18-15')), /./);
  assert.match(from('dark', '14 1', '32').refused(move('14-30')), /cannot go/);
});
test('who need not jump may, but finishes a chain once begun', () => {
  const at = from('dark', '1 14', '18 27', { take: 'free' });
  assert.equal(can(at), '1-5 1-6 14-17 14-23');
  line(at, '14x23');
  assert.equal(can(at), '23-32');
});
test('men jump backwards only where that is the rule', () => {
  assert.equal(can(from('dark', '18', '14 32')), '18-22 18-23');
  assert.equal(can(from('dark', '18', '14 32', { back: true })), '18-9');
});

// ---------- chains ----------

test('a chain is one tap a jump, by the same side and the same piece', () => {
  const at = from('dark', '1 12', '6 15 32');
  assert.deepEqual(line(at, '1x10'), []);
  assert.deepEqual([at.turn, at.state.chain, can(at)], [[0], 10, '10-19']);
  assert.match(at.refused(move('12-16')), /same piece/);
  assert.deepEqual(line(at, '10x19'), ['1x19']);
  assert.deepEqual([at.turn, at.state.chain, at.state.last], [[1], 0, { path: [1, 10, 19], taken: [6, 15] }]);
  assert.deepEqual([men(at, 1), men(at, 2)], [[12, 19], [32]]);
  assert.deepEqual(at.notes.map((one) => one.kind), ['capture', 'capture']);
});
test('two ways to the same square are written with the squares between', () => {
  const at = from('dark', 'K2', '6 7 14 15 32');
  assert.deepEqual(line(at, '2x9 9x18'), []);
  assert.deepEqual(line(at, '18x11 11x2'), ['2x9x18x11x2']);
});
test('a king comes back over the square it left', () => {
  const at = from('light', '18 17 9 10', 'K22');
  line(at, '22x13 13x6 6x15 15x22');
  assert.deepEqual([men(at, 6), at.over?.reason], [[22], 'Every piece taken']);
});

// ---------- the last row ----------

test('a man is crowned on the last row, and its turn ends there, even if it could jump on', () => {
  const at = from('dark', '22', '26 27 11');
  assert.deepEqual(line(at, '22x31'), ['22x31']);
  assert.deepEqual([at.turn, men(at, 5)], [[1], [31]]);
  assert.ok(at.notes.some((one) => one.kind === 'promote'));
});
test('International: a man that jumps on from the last row goes on as a man', () => {
  const at = from('dark', '22', '26 27 9', MOST);
  line(at, '22x31');
  assert.deepEqual([at.state.chain, at.state.cells[31]], [31, 1]);
  assert.equal(can(at), '31-24');
  line(at, '31x24');
  assert.deepEqual([men(at, 1), men(at, 5)], [[24], []]);
});
test('Russian: it is a king at once, and goes on as one', () => {
  const at = from('dark', '22', '26 24 4', { ...FLYING, crown: 'king' });
  line(at, '22x31');
  assert.deepEqual([at.state.cells[31], can(at)], [5, '31-20']);
});

// ---------- flying kings ----------

test('a flying king goes as far as the way is clear, and jumps from afar', () => {
  assert.equal(can(from('dark', 'K29', '18', FLYING)), '29-11 29-15 29-4 29-8');
  assert.equal(can(from('dark', 'K29', '18 15', FLYING)), '29-22 29-25', 'two in a row cannot be jumped');
  assert.equal(can(from('dark', 'K29 22', '32', FLYING)), '22-25 22-26 29-25', 'nor its own man');
});
test('a flying king has to land where it can jump on', () => {
  assert.equal(can(from('dark', 'K29', '18 7', FLYING)), '29-11');
});
test('a refused jump is told why', () => {
  // The jump is a right one, but not the square behind it: from 11 it can go on over 7, from 15 it cannot.
  assert.match(from('dark', 'K29', '18 7', FLYING).refused(move('29-15')), /can jump on/);
  assert.match(from('dark', 'K29', '18 7', { ...FLYING, take: 'free' }).refused(move('29-15')), /can jump on/);
  const at = from('dark', 'K29 1', '18 7 6 32', FLYING);
  line(at, '29x11');
  assert.match(at.refused(move('1-10')), /same piece/);
});
test('what is taken lies there until the chain ends, is not jumped twice, and is in the way', () => {
  const at = from('dark', 'K29', '18 16 24 23', FLYING);
  line(at, '29x11 11x20');
  assert.deepEqual([at.state.cells[18], at.state.cells[16]], [10, 10]);
  assert.equal(can(at), '20-27 20-31');
  // With 18 gone from the board, 27 could go on over 23.
  assert.deepEqual(line(at, '20x27'), ['29x27']);
  assert.deepEqual([at.state.chain, men(at, 2), at.turn], [0, [23], [1]]);
});

// ---------- the most ----------

test('where the most must be taken, only that way is open', () => {
  assert.equal(can(from('dark', '1 12', '6 15 16')), '1-10 12-19');
  const at = from('dark', '1 12', '6 15 16', { take: 'most' });
  assert.equal(can(at), '1-10');
  assert.match(at.refused(move('12-19')), /most pieces/);
  assert.match(at.refused(move('12-15')), /must jump/);
});

// ---------- how it ends ----------

test('it ends when a side has nothing left, or no move', () => {
  const taken = from('dark', '14', '18');
  line(taken, '14x23');
  assert.deepEqual(taken.over, { winners: [0], reason: 'Every piece taken' });
  const shut = from('light', '21', 'K22 30');
  line(shut, '22-25');
  assert.deepEqual(shut.over, { winners: [1], reason: 'Dark has no move left' });
});
test('Give-away: the same, the other way round', () => {
  const given = from('dark', '14', '18', { lose: true });
  line(given, '14x23');
  assert.deepEqual(given.over, { winners: [1], reason: 'Every piece given away' });
  const shut = from('light', '21', 'K22 30', { lose: true });
  line(shut, '22-25');
  assert.deepEqual(shut.over, { winners: [0], reason: 'Dark has no move left' });
});
test('a draw: the same position three times', () => {
  const at = from('dark', 'K4 1', 'K29');
  line(at, '4-8 29-25 8-4 25-29 4-8 29-25 8-4');
  assert.equal(at.over, null);
  line(at, '25-29');
  assert.deepEqual(at.over, { winners: [], reason: 'The same position three times' });
});
test('a draw: many moves without a jump or a man moving', () => {
  for (const quiet of [15, 40]) {
    const at = from('dark', 'K4 1', 'K29', { quiet });
    at.state.quiet = quiet * 2 - 1;
    const man = from('dark', 'K4 1', 'K29', { quiet });
    man.state.quiet = quiet * 2 - 1;
    line(at, '4-8');
    assert.deepEqual(at.over, { winners: [], reason: `${quiet} moves each without a jump or a man's move` });
    line(man, '1-6');
    assert.deepEqual([man.over, man.state.quiet], [null, 0]);
  }
});
test('a draw: a lone king that holds out, where that is the rule', () => {
  const few = { ...MOST, few: true };
  const at = from('dark', 'K4 1 2', 'K28', few);
  assert.deepEqual(at.state.alone, { moves: 0, most: 32 });
  line(at, '2-7 28-24');
  assert.equal(at.state.alone.moves, 2, "a man's move does not begin it again");
  at.state.alone.moves = 31;
  line(at, '4-8');
  assert.deepEqual(at.over, { winners: [], reason: 'A lone king held out for 16 moves' });
  const less = from('light', 'K4 14 2', 'K23', few);
  less.state.alone.moves = 31;
  assert.equal(can(less), '23-5 23-9');
  line(less, '23-5');
  assert.deepEqual([less.over, less.state.alone], [null, { moves: 0, most: 10 }], 'against two it is another count');
  assert.equal(from('dark', 'K4 1 2', 'K29', MOST).state.alone.most, 0);
  assert.equal(from('dark', '1 2 3', 'K29', few).state.alone.most, 0, 'the others need a king');
});
test('at a table: time runs out, a draw is agreed, a jump is taken back', () => {
  const sit = () => new TestTable(game).must(1, 'open', { seats: 2, clock: { base: 60_000, plus: 0 } }).must(2, 'sit');
  const say = (table: TestTable, moves: string) => moves.split(' ').forEach((one, n) => table.must((n % 2) + 1, 'move', { move: move(one) }));
  const late = sit();
  say(late, '11-15 22-18');
  while (late.view(1).phase === 'play') assert.ok(late.tick());
  assert.deepEqual(late.view(1).result?.winners, [1]);
  const table = sit();
  say(table, '11-15 22-18 15x22 25x18');
  assert.deepEqual(table.view(1).log.map((one) => one.text), ['11-15', '22-18', '15x22', '25x18']);
  table.must(2, 'undo').must(1, 'undo');
  assert.equal(table.view(1).n, 3);
  say(table.must(2, 'move', { move: move('26x17') }), '9-13');
  table.must(1, 'draw').must(2, 'draw');
  assert.deepEqual(table.view(2).result, { winners: [], reason: 'Draw agreed' });
});

// ---------- the computer player ----------

test('the computer player agrees to a draw when it is not ahead, and not in the middle of an exchange', () => {
  const agrees = (at: Trial<State, Move>, seat: number, quiet = 0) => {
    at.state.quiet = quiet;
    return game.agrees!(at.state, seat);
  };
  const ahead = () => from('light', 'K14 K15 K10', 'K32');
  assert.deepEqual([agrees(ahead(), 0, 70), agrees(ahead(), 1)], [false, true]);
  const given = () => from('light', 'K14 K15 K10', 'K32', { lose: true });
  assert.deepEqual([agrees(given(), 0), agrees(given(), 1, 70)], [true, false]);
  const even = () => from('light', 'K1 K2', 'K31 K32');
  assert.deepEqual([agrees(even(), 0), agrees(even(), 0, 60), agrees(even(), 1, 60)], [false, true, true]);
  assert.equal(agrees(from('dark', '15 1', '18 19 32'), 0), false, 'it is about to jump');
});

const ask = (at: Trial<State, Move>, level: 1 | 2 | 3 = 3): string => {
  const { from: a, to: b } = game.bot(at.state, { seat: at.turn[0]!, level, options: at.options as never, moves: at.moves(), rng: rngOver(seeded(1, 2, 3, 4)) })!;
  return `${a}-${b}`;
};
test('the computer player gives a man to win at once', () => {
  // Light must take the man on 18, and stands then where 11 takes it.
  assert.equal(ask(from('dark', '15 11 3', '22')), '15-18');
});
test('the computer player wins with two kings against one', () => {
  const at = from('dark', 'K14 K15', 'K23');
  for (let n = 0; n < 120 && !at.over; n++) at.play(move(ask(at)));
  assert.deepEqual(at.over?.winners, [0]);
});
