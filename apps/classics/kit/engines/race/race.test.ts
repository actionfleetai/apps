import assert from 'node:assert/strict';
import { test } from 'node:test';
import { start, type Trial } from '../../test/harness.ts';
import { arrowTo, AUTO, cubes, danger, marked, raceGame, ringPaths, timesOf, TUMBLE_MS, walkMs, type Move, type Plan, type Race, type Sent, type State, type Went } from './rules.ts';

/** A race of two on a ring of 20 with a lane of 3, with whatever else a test asks for. */
const race = (plan: Partial<Plan> = {}, hooks: Partial<Race> = {}): Race => ({
  options: { auto: AUTO }, seats: [1, 4],
  plan: (_o, seats) => ({ paths: ringPaths({ ring: 20, lane: 3, corners: [0, 2, 1, 3].slice(0, seats) }), pieces: 2, dice: cubes(), ...plan }),
  ...hooks,
});
/** A game with the pieces put where the test wants them, and these numbers to play. */
function set(one: Race, steps: number[][], left: number[], more: Partial<State> = {}, options = {}): Trial<State, Move> {
  const at = start(raceGame(one), options, { seats: steps.length }) as Trial<State, Move>;
  Object.assign(at.state, { steps: steps.map((one) => [...one]), left, rolling: left.length === 0, ...more });
  return at;
}
const by = (at: Trial<State, Move>) => at.moves().map((move) => `${move.piece}+${move.by}>${move.to}`);

test('a ring: each seat starts at its corner, and goes up its own lane', () => {
  const [one, two] = ringPaths({ ring: 20, lane: 3, corners: [0, 2] });
  assert.deepEqual([one![0], one![18], one![19], one!.length], [0, 18, 20, 22]);
  assert.deepEqual([two![0], two![18], two![19]], [10, 8, 26]);
});

test('a throw is a move of its own, and pieces that wait together are one', () => {
  const at = start(raceGame(race()), {}, { seats: 2 }) as Trial<State, Move>;
  assert.deepEqual(at.moves(), [{ roll: true }]);
  at.refused({ piece: 0, by: 1, to: 1 });
  at.play({ roll: true });
  assert.equal(at.moves().length, 1);
  assert.deepEqual(by(at), [`0+${at.state.left[0]}>${at.state.left[0]}`]);
  at.refused({ piece: 1, by: at.state.left[0]!, to: at.state.left[0]! });
  at.refused({ roll: true });
});

test('home takes the exact number, or any, or bounces', () => {
  assert.deepEqual(by(set(race(), [[20, 3], [1, 1]], [4])), ['1+4>7']);
  assert.deepEqual(by(set(race(), [[20, 23], [1, 1]], [3])), ['0+3>23']);
  assert.deepEqual(by(set(race({ finish: 'over' }), [[20, 3], [1, 1]], [4])), ['0+4>23', '1+4>7']);
  const at = set(race({ finish: 'bounce' }), [[20, 3], [1, 1]], [5]);
  assert.deepEqual(by(at), ['0+5>21', '1+5>8']);
  at.play(at.moves()[0]!);
  assert.deepEqual((at.notes.find((note) => note.kind === 'move')!.data as Went).trail, [21, 22, 23, 22, 21]);
});

test('landing on a rival sends it back, except where it is safe', () => {
  // Seat 1 stands on place 13, which is step 14 for seat 0.
  const at = set(race(), [[10, 0], [4, 0]], [4]);
  at.play({ piece: 0, by: 4, to: 14 });
  assert.deepEqual(at.state.steps, [[14, 0], [0, 0]]);
  assert.deepEqual(at.state.took, [1, 0]);
  assert.deepEqual(at.notes.find((note) => note.kind === 'capture')!.data as Sent, { seat: 1, piece: 0, from: 4, to: 0 });
  // One piece to a place: nobody can go there at all.
  assert.deepEqual(by(set(race({ safe: [13] }), [[10, 0], [4, 0]], [4])), ['1+4>4']);
  const both = set(race({ safe: [13], share: true }), [[10, 0], [4, 0]], [4]);
  both.play({ piece: 0, by: 4, to: 14 });
  assert.deepEqual(both.state.steps, [[14, 0], [4, 0]]);
});

test('your own piece is in the way, unless places are shared', () => {
  assert.deepEqual(by(set(race(), [[4, 1], [0, 0]], [3])), ['0+3>7']);
  assert.deepEqual(by(set(race({ share: true }), [[4, 1], [0, 0]], [3])), ['0+3>7', '1+3>4']);
});

test('two together: safe, a wall for rivals, a bridge for all', () => {
  const two = [[10, 1], [4, 4]];
  assert.deepEqual(by(set(race({ share: true, blocks: 'none' }), two, [4])), ['0+4>14', '1+4>5']);
  assert.deepEqual(by(set(race({ share: true, blocks: 'safe' }), two, [4])), ['1+4>5']);
  assert.deepEqual(by(set(race({ share: true, blocks: 'safe' }), two, [5])), ['0+5>15', '1+5>6']);
  assert.deepEqual(by(set(race({ share: true, blocks: 'wall' }), two, [5])), ['1+5>6']);
  const own = [[5, 5, 1], [0, 0, 0]];
  assert.deepEqual(by(set(race({ share: true, blocks: 'wall' }), own, [6])), ['0+6>11', '2+6>7']);
  assert.deepEqual(by(set(race({ share: true, blocks: 'bridge' }), own, [6])), ['0+6>11']);
});

test('several dice: each is played once, or one of them is chosen', () => {
  const at = set(race({ dice: cubes(2) }), [[3, 0], [0, 0]], [2, 5]);
  assert.deepEqual(by(at), ['0+2>5', '1+2>2', '0+5>8', '1+5>5']);
  at.play({ piece: 0, by: 5, to: 8 });
  assert.deepEqual([at.turn[0], by(at)], [0, ['0+2>10', '1+2>2']]);
  const one = set(race({ dice: cubes(2), use: 'one' }), [[3, 0], [0, 0]], [2, 5]);
  one.play({ piece: 0, by: 5, to: 8 });
  assert.deepEqual([one.state.turn, one.state.rolling], [1, true]);
});

test('prizes: steps are played at once, by any piece, and lost when none can use them', () => {
  const at = set(race({ prize: { steps: 9 } }), [[10, 0], [4, 0]], [4]);
  at.play({ piece: 0, by: 4, to: 14 });
  assert.deepEqual(by(at), ['0+9>23', '1+9>9']);
  const none = set(race({ prize: { steps: 40 } }), [[10, 0], [4, 0]], [4]);
  none.play({ piece: 0, by: 4, to: 14 });
  assert.deepEqual([none.state.turn, none.state.extra], [1, []]);
  const again = set(race({ prize: { roll: true } }), [[10, 0], [4, 0]], [4]);
  again.play({ piece: 0, by: 4, to: 14 });
  assert.deepEqual([again.state.turn, again.state.rolling], [0, true]);
});

test('a place that gives another throw, and too many in a row', () => {
  const at = set(race({ more: [4] }), [[1, 0], [0, 0]], [4]);
  at.play({ piece: 0, by: 4, to: 5 });
  assert.deepEqual([at.state.turn, at.state.rolling], [0, true]);
  // Every throw gives another here, so the third loses the turn.
  const burnt = start(raceGame(race({ again: () => true, burn: 3 })), {}, { seats: 2 }) as Trial<State, Move>;
  for (let k = 0; k < 2; k++) burnt.play({ roll: true }).play(burnt.moves()[0]!);
  assert.equal(burnt.turn[0], 0);
  burnt.play({ roll: true });
  assert.deepEqual([burnt.state.turn, burnt.state.run, burnt.state.again, burnt.notes.at(-1)!.kind], [1, 0, false, 'bust']);
});

test('what plays by itself: nothing, passes, or only moves too', () => {
  const never = { enter: () => false };
  const nothing = set(race(never), [[0, 0], [0, 0]], [], {}, { auto: 'none' }).play({ roll: true });
  assert.deepEqual([nothing.turn[0], nothing.moves()], [0, [{ pass: true }]]);
  nothing.play({ pass: true });
  assert.equal(nothing.turn[0], 1);
  const passes = set(race(never), [[0, 0], [0, 0]], []).play({ roll: true });
  assert.equal(passes.turn[0], 1);
  assert.equal(set(race(), [[0, 0], [0, 0]], []).play({ roll: true }).turn[0], 0);
  const all = set(race(), [[0, 0], [0, 0]], [], {}, { auto: 'all' }).play({ roll: true });
  assert.deepEqual([all.turn[0], all.state.steps[0]![0]], [1, all.state.faces[0]]);
});

test('two-sided dice: a throw of nothing passes', () => {
  const dice = marked('stick', [0, 0, 0]);
  const at = start(raceGame(race({ dice })), {}, { seats: 2 }).play({ roll: true });
  assert.equal(at.turn[0], 1);
  assert.deepEqual(marked('cowrie', [25, 10, 2]).read([1, 0]), [10]);
});

test('partners: whoever is home moves the other’s pieces, and they win together', () => {
  const sides = { sides: (_o: unknown, seats: number) => Array.from({ length: seats }, (_, n) => n % 2) };
  const at = set(race({}, sides), [[23, 23], [0, 0], [20, 23], [0, 0]], [3]);
  assert.deepEqual(by(at), ['0+3>23']);
  at.play(at.moves()[0]!);
  assert.deepEqual(at.over, { winners: [0, 2], reason: 'All pieces home', scores: [2, 0, 2, 0] });
});

test('hooks: ladders carry, a swap instead of the way back, going backwards', () => {
  const ladder = set(race({ hits: false, share: true }, { carry: (_at, _seat, step) => (step === 4 ? 12 : step) }), [[1, 0], [0, 0]], [3]);
  ladder.play({ piece: 0, by: 3, to: 12 });
  assert.deepEqual(ladder.notes.find((note) => note.kind === 'move')!.data, { seat: 0, piece: 0, from: 1, trail: [2, 3, 4], carried: 12 });
  // Both on the same path, as in senet.
  const path = Array.from({ length: 30 }, (_, n) => n);
  const senet = race({ paths: [path, path] }, {
    sent: (_at, _seat, _step, from) => from,
    choose: (_at, _seat, moves, reach) => (moves.length ? moves : reach(-2)),
  });
  const swap = set(senet, [[3, 20], [5, 9]], [2]);
  swap.play({ piece: 0, by: 2, to: 5 });
  assert.deepEqual(swap.state.steps, [[5, 20], [3, 9]]);
  const back = set({ ...senet, bars: (_at, _seat, from, trail) => trail[0]! > from }, [[3, 20], [5, 9]], [2]);
  assert.deepEqual(by(back), ['0+-2>1', '1+-2>18']);
  back.play(back.moves()[1]!);
  assert.deepEqual([back.state.steps[0], back.turn[0]], [[3, 18], 1]);
});

test('it always ends, and one can play alone', () => {
  const at = set(race({ limit: 1 }), [[9, 0], [4, 0]], [2], { count: 0 });
  at.play({ piece: 0, by: 2, to: 11 });
  assert.deepEqual(at.over, { winners: [0], reason: 'Furthest after 1 moves', scores: [0, 0] });
  const alone = start(raceGame(race()), {}, { seats: 1 }) as Trial<State, Move>;
  while (!alone.over) alone.play(alone.game.bot(alone.state, { seat: 0, level: 3, options: alone.options as never, moves: alone.moves(), rng: alone.ctx().rng })!);
  assert.deepEqual(alone.over.winners, [0]);
});

test('the computer player knows danger, hits when it can, and does not stand where it is hit', () => {
  const one = race();
  const at = set(one, [[14, 0], [1, 0]], [1]);
  // Seat 1 is three steps behind place 13 with one piece, and four with the one that waits.
  assert.equal(danger(one, at.state, 0, 13), 1000 - Math.trunc((834 * 834) / 1000));
  assert.equal(danger(race({ safe: [13] }), copyOf(at.state), 0, 13), 0);
  const ask = (trial: Trial<State, Move>) => trial.game.bot(trial.state, { seat: 0, level: 3, options: trial.options as never, moves: trial.moves(), rng: trial.ctx().rng });
  assert.deepEqual(ask(set(one, [[1, 10], [14, 0]], [3])), { piece: 0, by: 3, to: 4 });
  assert.deepEqual(ask(set(one, [[18, 2], [4, 0]], [2])), { piece: 0, by: 2, to: 20 });
});

test('the computer player: `likes` knows the level, and nobody comes to a byway by counting on', () => {
  const levels: number[] = [];
  const at = set(race({}, { likes: (_at, _seat, level) => { levels.push(level); return 0; } }), [[8, 1], [0, 0]], [3]);
  at.game.bot(at.state, { seat: 0, level: 3, options: at.options as never, moves: at.moves(), rng: at.ctx().rng });
  assert.deepEqual([...new Set(levels)], [3]);
  // Place 9 is the one that seat 1 leaves out: it is on its path only after home.
  const paths = ringPaths({ ring: 20, lane: 3, corners: [0, 2] }).map((path, seat) => [...path, -1, seat ? 9 : 19]);
  const byway = race({ paths, home: 23 });
  assert.equal(danger(byway, set(byway, [[10, 0], [21, 0]], [1]).state, 0, 9), 0);
});

test('hooks: `after` can note what happened, and `risk` says what a hit costs', () => {
  const splash = set(race({}, { after: (_at, went, _hits, note) => note('splash', { piece: went.piece }) }), [[1, 0], [0, 0]], [3]);
  splash.play({ piece: 0, by: 3, to: 4 });
  assert.deepEqual(splash.notes.at(-1), { kind: 'splash', data: { piece: 0 } });
  // On step 14 or on step 5: only one of them costs anything here, and so much that it is not chosen.
  const seen: number[] = [];
  const wary = (bad: number) => race({}, { risk: (_at, _seat, step, chance) => { seen.push(chance[1]!); return step === bad ? 5000 : 0; } });
  const ask = (one: Race) => { const at = set(one, [[10, 1], [1, 0]], [4]); return at.game.bot(at.state, { seat: 0, level: 3, options: at.options as never, moves: at.moves(), rng: at.ctx().rng }); };
  assert.equal(ask(wary(14))!.piece, 1);
  assert.equal(ask(wary(5))!.piece, 0);
  assert.equal(seen[0], 166);
});
/** The same state with options of its own: the engine keeps a plan for as long as the options are the same. */
const copyOf = (at: State): State => JSON.parse(JSON.stringify(at)) as State;

test('the arrow keys go round what can be done, and other keys do nothing', () => {
  assert.deepEqual(['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].map((key) => arrowTo(key, 0, 3)), [1, 1, 2, 2]);
  assert.deepEqual([arrowTo('ArrowRight', 2, 3), arrowTo('ArrowLeft', -1, 3)], [0, 0]);
  assert.deepEqual([arrowTo('Enter', 0, 3), arrowTo('ArrowRight', -1, 0)], [null, null]);
});

test('what else it costs when throws in a row lose the turn', () => {
  const at = set(race({ again: () => true, burn: 2 }, { burnt: (now, note) => { now.steps[now.turn]![0] = 0; note('capture'); } }), [[5, 3], [1, 1]], []);
  at.play({ roll: true });
  assert.deepEqual([at.state.steps[0], at.turn[0]], [[5, 3], 0]);
  at.play(at.moves()[0]!).play({ roll: true });
  assert.deepEqual([at.state.steps[0]![0], at.turn[0], at.notes.slice(-3).map((note) => note.kind)], [0, 1, ['roll', 'bust', 'capture']]);
});

test('when the last move has been seen: the throw, the walk, the ride, and whoever is hit', () => {
  const roll = { kind: 'roll', data: { seat: 0, pips: [3] } }, pass = { kind: 'pass', data: { seat: 0 } }, hit = { kind: 'capture', data: { seat: 1, piece: 0, from: 5, to: 0 } };
  const walk = (steps: number, carried?: number) => ({ kind: 'move', data: { seat: 0, piece: 0, from: 1, trail: Array.from({ length: steps }, (_, k) => k + 2), ...(carried !== undefined && { carried }) } });
  const ends = (notes: { kind: string; data?: unknown }[], put?: 'landed' | 'end') => Math.max(0, ...timesOf(notes, { carryMs: 700 }, put).map(({ done }) => done));
  assert.equal(ends([{ kind: 'begin' }]), 0);
  assert.equal(ends([roll, pass]), TUMBLE_MS);
  assert.equal(ends([walk(3)]), walkMs(3));
  // The dice lie there for a moment, then it walks and is carried on.
  const [, went] = timesOf([roll, walk(2, 9)], { carryMs: 700 });
  assert.ok(went!.at > TUMBLE_MS);
  assert.deepEqual([went!.landed - went!.at, went!.done - went!.landed], [walkMs(2), 700]);
  // Whoever is hit sets off as the other arrives, and is still on the way after that.
  const [one, other] = timesOf([walk(2), hit], {});
  assert.ok(other!.at < one!.done && other!.done > one!.done);
  // Put down by hand it has walked already; what plays by itself after that walks.
  assert.deepEqual([ends([walk(3, 9)], 'end'), ends([walk(3, 9)], 'landed')], [0, 700]);
  assert.equal(ends([walk(3), walk(2)], 'end'), walkMs(2));
});
