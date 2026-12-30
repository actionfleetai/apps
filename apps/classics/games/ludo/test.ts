import assert from 'node:assert/strict';
import { test } from 'node:test';
import { start, testGame, TestTable } from '../../kit/test/harness.ts';
import type { Move, State } from './rules.ts';
import { BYWAY, catches, HOME, homeAt, plan, squareOf, TURN, turned, waitingAt } from './board.ts';
import { game } from './rules.ts';
import { status, whyNot } from './words.ts';

// Four play in the classic, and a die decides much: a player at random would win a quarter.
testGame(game, import.meta.url, { longest: 5000, beats: 5 });

/** A game with the pieces where the test wants them, and these numbers to play. */
function set(steps: number[][], left: number[], options: Record<string, number | string | boolean> = {}, more: Partial<State> = {}) {
  const at = start(game, options, { seats: steps.length });
  Object.assign(at.state, { steps: steps.map((one) => [...one]), left, rolling: false, ...more });
  return at;
}
const by = (moves: Move[]) => moves.map((move) => move.pass ? 'pass' : `${move.piece}+${move.by}>${move.to}`);
const YARD = [0, 0, 0, 0];

test('the board: 52 squares round, a lane of five for each, and nothing on top of anything', () => {
  const all = Array.from({ length: 72 }, (_, place) => String(squareOf(place)));
  assert.equal(new Set(all).size, 72);
  for (let place = 0; place < 52; place++) {
    const [[a, b], [c, d]] = [squareOf(place), squareOf((place + 1) % 52)];
    assert.ok(Math.max(Math.abs(a - c), Math.abs(b - d)) === 1, `square ${place} leads to the next`);
  }
  for (const seats of [2, 3, 4]) {
    for (const [seat, path] of plan(start(game, {}, { seats }).state.o, seats).paths.entries()) {
      assert.equal(path.length, BYWAY);
      const corner = seats === 2 ? seat * 2 : seat;
      assert.deepEqual(squareOf(path[0]!), turned([6, 13], corner));
      // From the end of its lane it is one square to the middle.
      assert.deepEqual(squareOf(path[TURN - 1]!), turned([7, 14], corner));
      assert.deepEqual(squareOf(path[HOME - 2]!), turned([7, 9], corner));
      assert.equal(waitingAt(corner, 0).length + homeAt(corner, 3).length, 4);
    }
  }
});

test('a six brings a piece out to its start, and rolls again', () => {
  assert.deepEqual(by(set([YARD, YARD], [6]).moves()), ['0+6>1']);
  const at = set([YARD, YARD], [6], {}, { again: true }).play({ piece: 0, by: 6, to: 1 });
  assert.deepEqual([at.state.steps[0], at.turn[0], at.moves()], [[1, 0, 0, 0], 0, [{ roll: true }]]);
  assert.deepEqual(by(set([[1, 0, 0, 0], YARD], [5]).moves()), ['0+5>6']);
  assert.deepEqual(by(set([[3, 0, 0, 0], YARD], [1], { out: 'ones' }).moves()), ['0+1>4', '1+1>1']);
  assert.deepEqual(by(set([YARD, YARD], [3], { out: 'any' }).moves()), ['0+3>1']);
});

test('rolls come from the die: a six keeps the turn, anything else with all in the yard passes it', () => {
  const at = start(game, {}, { seats: 2 });
  for (let n = 0; n < 60 && !at.over; n++) {
    const seat = at.turn[0]!;
    at.play({ roll: true });
    const [face] = at.state.faces;
    if (face !== 6) {
      assert.equal(at.turn[0], 1 - seat);
      continue;
    }
    assert.deepEqual([at.turn[0], at.moves()], [seat, [{ piece: 0, by: 6, to: 1 }]]);
    return;
  }
  assert.fail('no six in 60 rolls');
});

test('three sixes in a row lose the turn, unless that is off', () => {
  for (const burn of [true, false]) {
    // Look for a roll that is a six, with two sixes behind it.
    for (let seed = 1; ; seed++) {
      const at = start(game, { burn }, { seats: 2, seed });
      Object.assign(at.state, { run: 2 });
      at.play({ roll: true });
      if (at.state.faces[0] !== 6) continue;
      assert.equal(at.turn[0], burn ? 1 : 0);
      assert.equal(at.state.rolling, burn);
      break;
    }
  }
});

test('captures, and the squares where there are none', () => {
  // With two playing, seat 1 starts 26 squares on: its step 5 is step 31 of seat 0.
  const at = set([[28, 0, 0, 0], [5, 0, 0, 0]], [3]).play({ piece: 0, by: 3, to: 31 });
  assert.deepEqual([at.state.steps, at.turn[0]], [[[31, 0, 0, 0], YARD], 1]);
  const again = set([[28, 0, 0, 0], [5, 0, 0, 0]], [3], { prize: 'roll' }).play({ piece: 0, by: 3, to: 31 });
  assert.deepEqual([again.turn[0], again.moves()], [0, [{ roll: true }]]);
  // Its step 9 is a star: both stay.
  const star = (safe: string) => set([[32, 0, 0, 0], [9, 0, 0, 0]], [3], { safe }).play({ piece: 0, by: 3, to: 35 }).state.steps[1]![0];
  assert.deepEqual([star('stars'), star('starts'), star('none')], [9, 0, 0]);
  const home = (safe: string) => set([[24, 0, 0, 0], [1, 0, 0, 0]], [3], { safe }).play({ piece: 0, by: 3, to: 27 }).state.steps[1]![0];
  assert.deepEqual([home('starts'), home('none')], [1, 0]);
});

test('two together bar the way', () => {
  const steps = [[28, 0, 0, 0], [5, 5, 0, 0]];
  const can = (blocks: string, n: number) => by(set(steps, [n], { blocks }).moves());
  assert.deepEqual(can('wall', 3), ['pass']);
  assert.deepEqual(can('wall', 5), ['pass']);
  assert.deepEqual(can('wall', 2), ['0+2>30']);
  assert.deepEqual(can('safe', 3), ['pass']);
  assert.deepEqual(can('safe', 5), ['0+5>33']);
  assert.deepEqual(set(steps, [3], { blocks: 'none' }).play({ piece: 0, by: 3, to: 31 }).state.steps[1], YARD);
});

test('home by the exact number, and the last piece wins', () => {
  const at = set([[54, 57, 57, 57], YARD], [3]);
  assert.match(at.refused({ piece: 0, by: 3, to: 56 }), /cannot go/);
  at.play({ piece: 0, by: 3, to: HOME });
  assert.deepEqual(at.over, { winners: [0], reason: 'All pieces home', scores: [4, 0] });
  assert.deepEqual(set([[54, 57, 57, 57], YARD], [4]).moves(), [{ pass: true }]);
});

test('capture first: round again until there is one', () => {
  const at = set([[50, 0, 0, 0], YARD], [4], { blood: true });
  assert.deepEqual(by(at.moves()), ['0+4>2']);
  at.play(at.moves()[0]!);
  assert.deepEqual((at.notes.find((note) => note.kind === 'move')!.data as { trail: number[] }).trail, [TURN, BYWAY, 1, 2]);
  assert.deepEqual(by(set([[50, 0, 0, 0], YARD], [1], { blood: true }).moves()), ['0+1>51']);
  assert.deepEqual(by(set([[51, 0, 0, 0], YARD], [1], { blood: true }).moves()), ['0+1>58']);
  assert.deepEqual(by(set([[50, 0, 0, 0], YARD], [4], { blood: true }, { took: [1, 0] }).moves()), ['0+4>54']);
  assert.deepEqual(by(set([[BYWAY, 0, 0, 0], YARD], [4], { blood: true }, { took: [1, 0] }).moves()), ['0+4>4']);
  // A partner's capture counts for both.
  assert.deepEqual(by(set([[50, 0, 0, 0], YARD, YARD, YARD], [4], { blood: true, partners: true }, { took: [0, 0, 1, 0] }).moves()), ['0+4>54']);
});

test('partners: whoever is home plays for the other, and nobody hits a friend', () => {
  const home = [57, 57, 57, 57];
  const at = set([home, YARD, [54, 57, 57, 57], YARD], [3], { partners: true });
  assert.deepEqual(by(at.moves()), ['0+3>57']);
  assert.deepEqual(at.play(at.moves()[0]!).over?.winners, [0, 2]);
  const friends = set([[28, 0, 0, 0], YARD, [5, 0, 0, 0], YARD], [3], { partners: true }).play({ piece: 0, by: 3, to: 31 });
  assert.equal(friends.state.steps[2]![0], 5);
});

test('cowries: 2 to 6, 10 and 25; more than enough goes home', () => {
  const { dice } = plan(start(game, { dice: 'cowries' }).state.o, 2);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map((up) => dice.read(Array.from({ length: 6 }, (_, k) => (k < up ? 1 : 0)))[0]), [25, 10, 2, 3, 4, 5, 6]);
  assert.deepEqual(by(set([[56, 0, 0, 0], YARD], [10], { dice: 'cowries' }).moves()), ['0+10>57', '1+10>1']);
});

const spain = { dice: 'two', out: 'five', blocks: 'bridge', prize: 'steps' };
test('parchís: a five comes out, by one die or by both, and has to', () => {
  assert.deepEqual(by(set([[9, 0, 0, 0], YARD], [5, 2], spain).moves()), ['1+5>1']);
  const at = set([[9, 0, 0, 0], YARD], [1, 4], spain);
  assert.deepEqual(by(at.moves()), ['1+5>1']);
  at.play(at.moves()[0]!);
  assert.deepEqual([at.state.steps[0], at.turn[0]], [[9, 1, 0, 0], 1]);
  // Two of its own at the start: no room. A rival there has to go.
  assert.deepEqual(by(set([[1, 1, 0, 0], YARD], [5, 5], spain).moves()), ['0+5>6']);
  const rival = set([[1, 0, 0, 0], [27, 0, 0, 0]], [5, 2], spain).play({ piece: 1, by: 5, to: 1 });
  assert.deepEqual(rival.state.steps, [[1, 1, 0, 0], YARD]);
});

test('parchís: bridges stop everyone, and a double opens them', () => {
  assert.deepEqual(by(set([[9, 9, 7, 0], YARD], [3, 4], spain).moves()), ['0+3>12', '0+4>13']);
  assert.deepEqual(by(set([[9, 9, 20, 0], YARD], [4, 4], spain, { again: true }).moves()), ['0+4>13']);
  assert.deepEqual(by(set([[9, 9, 20, 0], YARD], [4], spain, { again: true }).moves()), ['0+4>13', '2+4>24']);
});

test('parchís: 20 steps for a capture, 10 for a piece home', () => {
  const at = set([[28, 3, 0, 0], [5, 0, 0, 0]], [3, 1], spain).play({ piece: 0, by: 3, to: 31 });
  assert.deepEqual(by(at.moves()), ['0+20>51', '1+20>23']);
  at.play({ piece: 1, by: 20, to: 23 });
  assert.deepEqual(by(at.moves()), ['0+1>32', '1+1>24']);
  const home = set([[54, 3, 0, 0], YARD], [3, 1], spain).play({ piece: 0, by: 3, to: HOME });
  assert.deepEqual(by(home.moves()), ['1+10>13']);
});

/** Seat 0 has thrown two doubles and throws the third, with this moved last. */
function third(steps: number[][], moved: Partial<{ seat: number; piece: number; roll: number }> | null, options = {}) {
  for (let seed = 1; ; seed++) {
    const at = start(game, { ...spain, ...options }, { seats: steps.length, seed });
    Object.assign(at.state, { steps: steps.map((one) => [...one]), run: 2, rolls: 8, x: moved && { seat: 0, piece: 1, roll: 8, ...moved } });
    at.play({ roll: true });
    if (at.state.faces[0] === at.state.faces[1]) return at;
  }
}
test('parchís: the third double in a row also sends back the piece moved last', () => {
  const at = third([[9, 20, 0, 0], YARD], {});
  assert.deepEqual([at.state.steps[0], at.turn[0], at.state.rolling], [[9, 0, 0, 0], 1, true]);
  assert.deepEqual(at.notes.map(({ kind, data }) => [kind, data]).slice(1), [['bust', { seat: 0 }], ['capture', { seat: 0, piece: 1, from: 20, to: 0 }]]);
  // A safe square does not help, but its lane and home do.
  const last = (step: number) => third([[9, step, 0, 0], YARD], {}).state.steps[0]![1];
  assert.deepEqual([1, 9, TURN, TURN + 1, HOME - 1, HOME].map(last), [0, 0, 0, TURN + 1, HOME - 1, HOME]);
  // Nothing moved in this turn: nothing goes back.
  assert.deepEqual(third([[9, 20, 0, 0], YARD], null).state.steps[0], [9, 20, 0, 0]);
  assert.deepEqual(third([[9, 20, 0, 0], YARD], { roll: 6 }).state.steps[0], [9, 20, 0, 0]);
  // Whoever plays for a partner loses the partner's piece.
  assert.deepEqual(third([[HOME, HOME, HOME, HOME], YARD, [9, 20, 0, 0], YARD], { seat: 2 }, { partners: true }).state.steps[2], [9, 0, 0, 0]);
  // Where it does not lose the turn, it costs nothing.
  assert.deepEqual(third([[9, 20, 0, 0], YARD], {}, { burn: false }).state.steps[0], [9, 20, 0, 0]);
});

test('the piece moved last is known in parchís, and nothing is kept in other games', () => {
  const at = set([[9, 20, 0, 0], YARD], [3, 4], spain, { rolls: 5 });
  at.play({ piece: 1, by: 3, to: 23 });
  assert.deepEqual(at.state.x, { seat: 0, piece: 1, roll: 5 });
  at.play({ piece: 0, by: 4, to: 13 });
  assert.deepEqual(at.state.x, { seat: 0, piece: 0, roll: 5 });
  assert.equal(set([[9, 0, 0, 0], YARD], [3]).play({ piece: 0, by: 3, to: 12 }).state.x, null);
});

test('steps won are for pieces on the board: they bring none out', () => {
  for (const [out, options] of [['six', {}], ['any', {}], ['six', { dice: 'cowries' }]] as const) {
    const at = set([[54, 3, 0, 0], YARD], [3], { out, prize: 'steps', ...options }).play({ piece: 0, by: 3, to: HOME });
    assert.deepEqual(by(at.moves()), ['1+10>13']);
  }
});

test('four pieces cannot all start out where a square holds two', () => {
  const o = start(game, {}, { seats: 2 }).state.o;
  assert.match(game.check!({ ...o, begin: true, blocks: 'bridge' })!, /two/);
  assert.equal(game.check!({ ...o, begin: true, blocks: 'bridge', pieces: 2 }), null);
});

test('the page marks where somebody would be sent back', () => {
  const at = (steps: number[][], left: number[], options = {}) => {
    const { state, game: rules } = set(steps, left, options);
    return catches(plan(state.o, state.seats), state, rules.moves(state, 0)!);
  };
  assert.deepEqual(at([[28, 0, 0, 0], [5, 0, 0, 0]], [3]), [30]);
  assert.deepEqual(at([[32, 0, 0, 0], [9, 0, 0, 0]], [3]), []);
  // Seat 0 is home and moves its partner's piece, which is on its own way round.
  assert.deepEqual(at([[57, 57, 57, 57], [18, 0, 0, 0], [2, 0, 0, 0], YARD], [3], { partners: true }), [30]);
  // Coming in at a full start is the one capture on a safe square.
  assert.deepEqual(at([[1, 0, 0, 0], [27, 0, 0, 0]], [5, 2], spain), [0]);
  assert.deepEqual(at([YARD, [27, 0, 0, 0]], [5, 2], spain), []);
});

test('a table: the seat that rolled moves, and alone it can take back', () => {
  const table = new TestTable(game).must(1, 'open', { seats: 2, bots: 2, options: { begin: true, out: 'any' } });
  table.must(1, 'move', { move: { roll: true } });
  const view = table.view(1);
  assert.equal(view.moves!.length, 1);
  table.must(1, 'move', { move: view.moves![0] });
  table.must(1, 'undo');
  assert.deepEqual((table.view(1).game as State).faces, (view.game as State).faces, 'the same throw lies there again');
});

test('why a piece stays where it is', () => {
  const why = (steps: number[][], left: number[], piece: number, options = {}, more = {}) => {
    const { state, game: rules } = set(steps, left, options, more);
    return whyNot(plan(state.o, state.seats), state, piece, rules.moves(state, 0)!.flatMap((move) => (move.piece === undefined ? [] : [state.steps[0]![move.piece]!])));
  };
  assert.match(why([[9, 0, 0, 0], YARD], [4], 1), /takes a six/);
  assert.match(why([[9, 0, 0, 0], YARD], [4], 1, { out: 'ones' }), /a one or a six/);
  assert.match(why([[HOME, 9, 0, 0], YARD], [4], 0), /is home/);
  assert.equal(why([[54, 9, 0, 0], YARD], [4], 0), 'Too far: home is 3 steps away');
  // A wall two steps ahead: seat 1 of two starts 26 squares on.
  assert.match(why([[2, 9, 0, 0], [30, 30, 0, 0]], [4], 0), /bar the way/);
  assert.match(why([[1, 1, 0, 0], YARD], [5, 2], 2, spain), /block your start/);
  assert.match(why([[9, 0, 0, 0], YARD], [5, 2], 0, spain), /five has to/);
  assert.match(why([[9, 9, 20, 0], YARD], [4, 4], 2, spain, { again: true }), /open a bridge/);
});

test('what is said above the board: who did what, then what to do, and no name twice', () => {
  /** What the players see after this, `you` being those at this device. */
  const said = (at: ReturnType<typeof set>, seat: number, you: number[]) => {
    const seats = at.state.steps.map((_, n) => ({ name: `Player ${n + 1}`, you: you.includes(n) }));
    const yourTurn = you.includes(at.turn[0]!);
    return status({ game: at.state, seats, last: { seat, notes: at.notes }, yourTurn, moves: yourTurn ? at.moves() : null } as unknown as Parameters<typeof status>[0]);
  };
  const all = [0, 1];
  // At the start nobody has moved.
  assert.equal(said(start(game, {}, { seats: 2 }), -1, all), 'Player 1: roll');
  assert.equal(said(start(game, {}, { seats: 2 }), -1, [0]), 'Your turn: roll');
  assert.equal(said(set([[9, 0, 0, 0], YARD], [4]), 0, all), 'Player 1: move 4');
  assert.equal(said(set([[9, 0, 0, 0], YARD], [4]), 0, [0]), 'Move 4');
  assert.equal(said(set([[9, 0, 0, 0], YARD], [4]), 0, [1]), null);
  assert.equal(said(set([YARD, YARD], [6]), 0, all), 'Player 1: bring a piece out');
  // Steps won, by a capture and by a piece home.
  const hit = () => set([[28, 3, 0, 0], [5, 0, 0, 0]], [3, 1], spain).play({ piece: 0, by: 3, to: 31 });
  assert.equal(said(hit(), 0, all), 'Player 1 sent Player 2 back. Move 20 more');
  assert.equal(said(hit(), 0, [0]), 'You sent Player 2 back. Move 20 more');
  assert.equal(said(hit(), 0, [1]), 'Player 1 sent you back.');
  assert.equal(said(set([[54, 3, 0, 0], YARD], [3, 1], spain).play({ piece: 0, by: 3, to: HOME }), 0, all), 'Player 1: move the 10 steps won');
  // A capture that gives another roll, and one that ends the turn.
  const roll = (prize: string) => set([[28, 0, 0, 0], [5, 0, 0, 0]], [3], { prize }, { by: 0 }).play({ piece: 0, by: 3, to: 31 });
  assert.equal(said(roll('roll'), 0, all), 'Player 1 sent Player 2 back. Roll again');
  assert.equal(said(roll('none'), 0, all), 'Player 1 sent Player 2 back. Player 2: roll');
  // Nothing could move, with the turn lost and with another roll.
  const none = (steps: number[][], again: boolean) => {
    const at = set(steps, [6], { auto: 'none' }, { again, by: 0 });
    return at.play({ pass: true });
  };
  assert.equal(said(none([[55, 57, 57, 57], YARD], true), 0, all), 'Player 1 has no move. Roll again');
  assert.equal(said(none([[55, 57, 57, 57], YARD], false), 0, all), 'Player 1 has no move. Player 2: roll');
  const yard = set([YARD, YARD], [3], { auto: 'none' }).play({ pass: true });
  assert.equal(said(yard, 0, all), 'Player 1 needs a six. Player 2: roll');
  assert.equal(said(yard, 0, [0]), 'You need a six.');
  assert.equal(said(yard, 0, [1]), 'Player 1 needs a six. Your turn: roll');
  assert.equal(said(third([[9, 20, 0, 0], YARD], {}), 0, all), 'A third double sent Player 1 back. Player 2: roll');
  assert.equal(said(third([[9, 20, 0, 0], YARD], null), 0, [0]), 'You lose the turn.');
});
