import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rngOver, seeded } from '../../kit/rules/index.ts';
import { FULL, start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { fieldOf } from './field.ts';
import { game, type Move, type State } from './rules.ts';

testGame(game, import.meta.url, { games: FULL ? 40 : 6, longest: 240 });

type Table = Trial<State, Move>;
type Options = Partial<State['o']>;
const cell = (name: string, { field }: State['o']) => (field === 'big' ? 56 - 7 * Number(name[1]) : 30 - 5 * Number(name[1])) + 'abcdefg'.indexOf(name[0]!);
/** A game from a position: "a2 e2 / a5 e5", with whoever is to move. */
function from(places: string, turn: 0 | 1 = 0, options: Options = {}): Table {
  const at = start<State, Move>(game, options);
  at.state.at = places.split(/[ /]+/).map((name) => cell(name, at.state.o));
  at.state.turn = turn;
  return at;
}
const move = (at: Table, text: string): Move => ({ from: cell(text.slice(0, 2), at.state.o), to: cell(text.slice(2), at.state.o) });
/** Plays "a2a3 e5d4", and gives back how the moves are written. */
const line = (at: Table, moves: string) =>
  moves.split(' ').map((text) => {
    const said = game.say(at.state, at.turn[0]!, move(at, text));
    at.play(move(at, text));
    return said;
  }).join(' ');
const refused = (at: Table, text: string) => at.refused(move(at, text));
const goes = (at: Table, of: string) => at.moves().filter((one) => one.from === cell(of, at.state.o)).map((one) => fieldOf(at.state.o).grid.name(one.to)).sort().join(' ');
const places = (at: Table) => at.state.at.map((one) => fieldOf(at.state.o).grid.name(one)).join(' ');

test('both sides start alike', () => {
  for (const field of ['small', 'big']) {
    for (const hedges of ['none', 'few', 'many']) {
      const one = fieldOf({ field, hedges, runners: 3 });
      const last = one.grid.size - 1;
      assert.deepEqual(one.start[0].map((at) => last - at), one.start[1]);
      assert.equal(last - one.flag[0], one.flag[1]);
      for (const at of [...one.start.flat(), ...one.flag]) assert.ok(!one.hedges.includes(at));
      assert.deepEqual(one.hedges.map((at) => last - at).sort(), [...one.hedges].sort());
    }
  }
});

test('a runner steps one square, eight ways, and not into the box round its own flag', () => {
  assert.equal(goes(from('a3 e2 / a5 e5'), 'a3'), 'a2 a4 b3 b4');
  assert.equal(goes(from('a3 e2 / a5 e5', 0, { steps: 'straight' }), 'a3'), 'a2 a4 b3');
  assert.match(refused(from('a3 e2 / a5 e5'), 'a3b2'), /box/);
  assert.match(refused(from('a3 e2 / a5 e5'), 'a3c4'), /Too far/);
  assert.match(refused(from('a3 e2 / a5 e5', 0, { steps: 'straight' }), 'a3b4'), /corner to corner/);
  assert.match(refused(from('a3 e2 / a5 e5'), 'a5a4'), /your own/);
});

test('take the flag, carry it home, win', () => {
  const at = from('b5 e2 / a4 e5');
  assert.equal(line(at, 'b5c6 a4a3'), 'b5–c6 flag a4–a3');
  assert.deepEqual(at.state.taken, [-1, 0]);
  assert.ok(at.notes.some((note) => note.kind === 'check'));
  assert.equal(line(at, 'c6b5 e5e4 b5c4 a3a4 c4c3 e4e5 c3b2 a4a5 b2a1').split(' ').at(-1), 'home');
  assert.deepEqual(at.over, { winners: [0], reason: 'The flag is home' });
});

test('only on your own half can you tag', () => {
  const at = from('b4 e2 / a5 c4');
  assert.match(refused(at, 'b4a5'), /own half/);
  line(at, 'e2e3');
  assert.equal(line(at, 'c4b4'), 'c4×b4');
  assert.equal(places(at), 'a2 e3 a5 b4', 'the tagged runner is back where it started');
});

test('a tagged runner whose place is taken goes to the nearest free one', () => {
  const at = from('b4 a2 / a5 c4', 1);
  line(at, 'c4b4');
  assert.equal(places(at), 'a1 a2 a5 b4');
});

test('tag the carrier and the flag is back on its stand', () => {
  const at = from('b5 e2 / a4 e5');
  line(at, 'b5c6 a4a3 c6d6');
  assert.equal(line(at, 'e5d6'), 'e5×d6');
  assert.deepEqual(at.state.taken, [-1, -1]);
  assert.equal(places(at), 'a2 e2 a3 d6');
});

test('whoever tagged inside its own box must leave it at once', () => {
  const at = from('c6 e2 / a4 d5', 1);
  at.state.taken = [-1, 0];
  line(at, 'd5c6 e2e3');
  // From the flag itself every way out leads through the box.
  assert.equal(goes(at, 'a4'), '');
  assert.equal(goes(at, 'c6'), 'b5 b6 c5 d6');
  assert.match(refused(at, 'a4a3'), /First leave the box/);
  line(at, 'c6c5 e3d3');
  assert.equal(goes(at, 'c5'), 'b4 c4 d4');
  line(at, 'c5c4 a2a3');
  assert.ok(goes(at, 'a4'));
});

test('a second rival in the box may be tagged from inside it', () => {
  const at = from('b5 d5 / a4 c5', 1);
  assert.equal(goes(at, 'c5'), 'b4 b5 c4 d4 d5');
});

test('with their flag in hand a runner may cross its own box', () => {
  const at = from('c4 e2 / a5 e5');
  at.state.taken = [-1, 0];
  line(at, 'c4c3 a5a4');
  assert.match(goes(at, 'c3'), /b2 .*c2 .*d2/);
  line(at, 'c3c2 a4a3');
  assert.ok(goes(at, 'e2'), 'and is not made to leave it');
  assert.equal(line(at, 'c2c1'), 'c2–c1 home');
});

test('nobody steps straight back', () => {
  const at = start<State, Move>(game);
  line(at, 'a2a3 a5a4');
  assert.match(refused(at, 'a3a2'), /straight back/);
  line(at, 'e2e3 e5e4 a3a2');
  assert.equal(places(at), 'a2 e3 e4 a4', 'a turn later it may');
});

test('nobody waits on an empty stand for the flag to come back', () => {
  const at = from('b5 d5 / a4 e4');
  line(at, 'b5c6 e4e3 c6b5 e3d3');
  assert.ok(!goes(at, 'd5').includes('c6'));
  assert.match(refused(at, 'd5c6'), /stand is empty/);
  line(at, 'd5d6 a4b5');
  assert.deepEqual(at.state.taken, [-1, -1]);
  assert.ok(goes(at, 'd6').includes('c6'), 'with the flag back, it may be taken');
});

test('no runner is shut in by the hedges', () => {
  for (const field of ['small', 'big']) {
    for (const hedges of ['none', 'few', 'many']) {
      for (const steps of ['all', 'straight']) {
        if (game.check!({ ...start<State, Move>(game).state.o, field, hedges, steps } as State['o'])) continue;
        const { grid, start: starts, box, hedges: shut, flag } = fieldOf({ field, hedges, runners: 3 });
        for (const first of starts[0]) {
          const seen = [first];
          for (const one of seen) seen.push(...grid.near(one, steps === 'all').filter((to) => !seen.includes(to) && !shut.includes(to) && !box[0][to]));
          assert.ok(seen.includes(flag[1]), `${field}, ${hedges}, ${steps}: from ${grid.name(first)}`);
        }
      }
    }
  }
});

test('the computer takes a draw only when it is not ahead', () => {
  const at = from('b3 e2 / a5 e5');
  Object.assign(at.state, { n: 60, taken: [-1, 0], takes: [1, 0] });
  assert.equal(game.agrees!(at.state, 0), false);
  assert.equal(game.agrees!(at.state, 1), true);
  at.state.score = [0, 1];
  assert.equal(game.agrees!(at.state, 1), false, 'a flag at home counts for more');
  at.state.n = 10;
  assert.equal(game.agrees!(at.state, 0), false, 'too soon');
});

test('a side that cannot move stands still', () => {
  const at = from('a5 a6 / b5 b6', 0, { steps: 'straight' });
  at.state.step = [{ from: cell('a4', at.state.o), to: cell('a5', at.state.o) }, null];
  assert.deepEqual(at.moves(), [move(at, 'a5a5')]);
  assert.equal(line(at, 'a5a5'), 'stays');
  assert.equal(at.turn[0], 1);
  line(at, 'b5b4');
  assert.equal(goes(at, 'a5'), 'a4 b5', 'a turn later it may go back');
});

test('a sprint: two squares in a line, on your own half, without the flag', () => {
  const sprint: Options = { sprint: true };
  assert.equal(goes(from('a3 e2 / a5 e5', 0, sprint), 'a3'), 'a1 a2 a4 b3 b4 c3');
  // Over the middle there is no sprint, nor through a runner.
  assert.equal(goes(from('a4 e2 / c6 e5', 0, sprint), 'a4'), 'a3 a5 b3 b4 b5');
  assert.equal(goes(from('a3 b3 / a5 e5', 0, sprint), 'a3'), 'a1 a2 a4 b4');
  // It tags nobody.
  assert.ok(!goes(from('a3 e2 / c3 e5', 0, sprint), 'a3').includes('c3'));
  const at = from('a3 e2 / a5 e5', 0, sprint);
  at.state.taken = [-1, 0];
  assert.ok(!goes(at, 'a3').includes('c3'));
});

test('nobody steps on a hedge', () => {
  const at = from('b3 e2 / a5 e5', 0, { hedges: 'few' });
  assert.deepEqual(fieldOf(at.state.o).hedges.map((one) => fieldOf(at.state.o).grid.name(one)), ['c4', 'c3']);
  assert.equal(goes(at, 'b3'), 'a2 a3 a4 b4');
  assert.match(refused(at, 'b3c3'), /go round it/);
});

test('more flags: after each all go back, and the other side starts', () => {
  const at = from('b3 e2 / a5 e5', 0, { flags: 2 });
  at.state.taken = [-1, 0];
  line(at, 'b3a2 a5a4 a2a1');
  assert.equal(at.over, null);
  assert.deepEqual([at.state.score, at.state.taken, places(at)], [[1, 0], [-1, -1], 'a2 e2 e5 a5']);
  assert.equal(at.state.was!.at[0], cell('a1', at.state.o), 'how it stood is kept for the page');
  assert.equal(at.turn[0], 1);
  at.state.at[0] = cell('b2', at.state.o);
  line(at, 'e5e4');
  assert.equal(at.state.was, null);
  at.state.taken = [-1, 0];
  line(at, 'b2b1');
  assert.deepEqual(at.over, { winners: [0], reason: 'Two flags brought home', scores: [2, 0] });
});

test('when the turns are up: more flags, then more often taken, then a draw', () => {
  const last = (change: Partial<State>, options: Options = {}) => {
    const at = start<State, Move>(game, { limit: 80, ...options });
    Object.assign(at.state, { n: 79, turn: 1, ...change });
    assert.equal(at.over, null);
    return at.play(at.moves()[0]!).over;
  };
  assert.deepEqual(last({}), { winners: [], reason: 'Level after 80 turns' });
  assert.deepEqual(last({ takes: [1, 2] }), { winners: [1], reason: 'Took the flag more often in 80 turns' });
  assert.deepEqual(last({ takes: [1, 2], score: [1, 0] }, { flags: 2 }), { winners: [0], reason: 'More flags in 80 turns', scores: [1, 0] });
});

test('a flag brought home on the last turn still counts', () => {
  const at = from('b2 e2 / a5 e5', 0, { flags: 3, limit: 80 });
  Object.assign(at.state, { n: 79, taken: [-1, 0] });
  line(at, 'b2b1');
  assert.deepEqual(at.over, { winners: [0], reason: 'More flags in 80 turns', scores: [1, 0] });
  assert.equal(at.state.was, null, 'nobody goes back when it is over');
});

test('the computer takes a flag home when it can, and tags a carrier', () => {
  const think = (at: Table, level: 2 | 3) => game.bot(at.state, { seat: at.turn[0]!, level, options: at.state.o, moves: at.moves(), rng: rngOver(seeded(1, 2, 3, 4)) });
  for (const level of [2, 3] as const) {
    const home = from('b2 e2 / a5 e5');
    home.state.taken = [-1, 0];
    assert.ok([25, 26, 27].includes(think(home, level)!.to));
    const tag = from('c6 e2 / a4 d5', 1);
    tag.state.taken = [-1, 0];
    assert.deepEqual(think(tag, level), move(tag, 'd5c6'));
  }
});

test('the harder computer wins', () => {
  for (const [strong, weak] of [[3, 2], [2, 1]] as const) {
    let points = 0;
    for (let k = 0; k < 6; k++) {
      const at = start<State, Move>(game, {}, { seed: k + 1 });
      const rng = rngOver(seeded(k, 4, 5, 6));
      while (!at.over) at.play(game.bot(at.state, { seat: at.turn[0]!, level: at.turn[0] === k % 2 ? strong : weak, options: at.state.o, moves: at.moves(), rng })!);
      points += at.over.winners.includes(k % 2) ? 1 : 0;
    }
    assert.ok(points >= 5, `level ${strong} won ${points} of 6 against ${weak}`);
  }
});

test('a table: the clock runs out, and a draw is agreed', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 2, clock: { base: 120_000, plus: 2000 } }).must(2, 'sit');
  table.must(1, 'move', { move: { from: 20, to: 15 }, n: 0 });
  assert.ok(table.tick());
  assert.deepEqual(table.view(1).result?.winners, [0]);
  table.must(1, 'again').must(2, 'again').must(1, 'draw').must(2, 'draw');
  assert.deepEqual(table.view(1).result?.winners, []);
});
