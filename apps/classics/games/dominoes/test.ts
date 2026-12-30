import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rngOver, seeded } from '../../kit/rules/index.ts';
import { start, testGame, type Trial } from '../../kit/test/harness.ts';
import { clear, fit, lineUp, reach, rebend, type Place, type Room } from './layout.ts';
import { game, type Move, type State } from './rules.ts';
import { count, empty, lay, other, type Line, type Tile } from './tiles.ts';

testGame(game, import.meta.url, { longest: 9000, beats: null });

type Options = Record<string, number | string | boolean>;
/** A hand in the middle: a line, these hands, and this stock, its last tile drawn first. */
function set(options: Options, line: [Tile, number][], hands: Tile[][], stock: Tile[] = [], turn = 0): Trial<State, Move> {
  const at = start(game, options, { seats: hands.length }) as Trial<State, Move>;
  const made = empty();
  for (const [tile, end] of line) lay(made, tile, end, !!options.cross);
  Object.assign(at.state, { line: made, hands, stock, turn, opener: -1, scores: hands.map(() => 0) });
  return at;
}
const RIGHT = 1, LEFT = 0, UP = 2, DOWN = 3;

test('the deal: how many each, and every tile once', () => {
  for (const [options, seats, each, all] of [[{}, 2, 7, 28], [{}, 3, 5, 28], [{}, 4, 5, 28], [{ partners: true }, 4, 7, 28], [{ set: 9 }, 2, 9, 55], [{ set: 9 }, 4, 7, 55], [{ set: 9, partners: true }, 4, 10, 55], [{ each: 6 }, 4, 6, 28]] as [Options, number, number, number][]) {
    const { state } = start(game, options, { seats }) as Trial<State, Move>;
    assert.ok(state.hands.every((hand) => hand.length === each));
    assert.equal(new Set([...state.hands.flat(), ...state.stock]).size, all);
  }
  assert.equal(game.check!({ ...start(game, {}).options, each: 9, partners: true } as never), 'There are not enough tiles for that many each.');
});

test('the highest double starts, or else the heaviest tile', () => {
  let without = 0;
  for (let seed = 1; seed < 80; seed++) {
    const at = start(game, {}, { seats: 2, seed }) as Trial<State, Move>;
    const doubles = at.state.hands.flat().filter((tile) => tile % 11 === 0);
    const { opener } = at.state;
    if (doubles.length) assert.equal(opener, Math.max(...doubles));
    else {
      without++;
      const heavy = (tile: Tile) => ((tile / 10) | 0) + (tile % 10);
      assert.equal(heavy(opener), Math.max(...at.state.hands.flat().map(heavy)));
    }
    assert.deepEqual(at.moves(), [{ tile: opener, end: 0 }]);
    assert.ok(at.state.hands[at.turn[0]!]!.includes(opener));
    const another = at.state.hands[at.turn[0]!]!.find((tile) => tile !== opener)!;
    assert.match(at.refused({ tile: another, end: 0 }), /starts this hand/);
  }
  assert.ok(without > 0, 'some deal has no double');
});

test('by lot, any tile starts', () => {
  const starts = new Set<number>();
  for (let seed = 1; seed < 40; seed++) {
    const at = start(game, { first: 'lot' }, { seats: 4, seed });
    starts.add(at.turn[0]!);
    assert.equal(at.moves().length, 5);
  }
  assert.equal(starts.size, 4);
});

test('a tile goes where its halves match, and nowhere else', () => {
  const at = set({}, [[35, 0]], [[3, 45, 55, 12, 36], [11]]);
  // The line runs from 3 to 5.
  assert.deepEqual(at.moves(), [{ tile: 3, end: LEFT }, { tile: 45, end: RIGHT }, { tile: 55, end: RIGHT }, { tile: 36, end: LEFT }]);
  at.refused({ tile: 45, end: LEFT });
  at.refused({ tile: 12, end: RIGHT });
  at.refused({ tile: 11, end: RIGHT });
  at.refused({ tile: 3, end: UP });
  at.refused({ tile: 3 });
  at.refused({ draw: true });
  at.refused({ pass: true });
  at.refused({ deal: true });
  at.play({ tile: 3, end: LEFT });
  assert.deepEqual(at.state.line.ends, [0, 5, -1, -1]);
});

test('a tile that fits both ends may go to either', () => {
  const at = set({}, [[11, 0], [13, LEFT], [14, RIGHT]], [[34, 66], [44]]);
  assert.deepEqual(at.moves(), [{ tile: 34, end: LEFT }, { tile: 34, end: RIGHT }]);
});

test('draw until it fits, and then it must be played', () => {
  const at = set({}, [[35, 0]], [[12, 11], [66, 0]], [44, 45, 22, 26]);
  assert.deepEqual(at.moves(), [{ draw: true }]);
  at.refused({ pass: true });
  at.play({ draw: true });
  assert.deepEqual(at.turn, [0]);
  at.play({ draw: true });
  at.play({ draw: true });
  assert.deepEqual(at.moves(), [{ tile: 45, end: RIGHT }]);
  assert.deepEqual(at.state.did[0], { act: 'draw', n: 3 });
  at.play({ tile: 45, end: RIGHT });
  assert.deepEqual(at.turn, [1]);
});

test('an empty stock: pass, while someone else can play', () => {
  const at = set({}, [[35, 0]], [[12, 11], [36, 0]], [22]);
  at.play({ draw: true });
  assert.deepEqual(at.moves(), [{ pass: true }]);
  at.play({ pass: true });
  assert.deepEqual(at.turn, [1]);
});

test('draw one, then pass', () => {
  const at = set({ draw: 'one' }, [[35, 0]], [[12, 11], [36, 0]], [44, 22]);
  at.play({ draw: true });
  assert.deepEqual(at.moves(), [{ pass: true }]);
});

test('two tiles may be left lying', () => {
  const at = set({ leave: 2 }, [[35, 0]], [[12, 11], [36, 0]], [44, 45, 22]);
  at.play({ draw: true });
  assert.deepEqual(at.moves(), [{ pass: true }]);
});

test('Block: nobody draws', () => {
  const at = set({ draw: 'none' }, [[35, 0]], [[12, 11], [36, 0]], [44, 45, 22]);
  assert.deepEqual(at.moves(), [{ pass: true }]);
  assert.equal(at.refused({ draw: true }), 'There is no tile that you may draw.');
});

test('going out wins the pips of the others, and starts the next hand', () => {
  const at = set({ points: 100 }, [[35, 0]], [[12, 11], [36], [66, 1]], [44], 1);
  at.play({ tile: 36, end: LEFT });
  assert.equal(at.state.end!.how, 'out');
  assert.deepEqual(at.state.end!.left, [5, 0, 13]);
  assert.deepEqual(at.state.scores, [0, 18, 0]);
  assert.equal(at.over, null);
  assert.deepEqual(at.turn, [0, 1, 2]);
  at.play({ deal: true }, 2);
  assert.deepEqual(at.turn, [1], 'the winner starts');
  assert.equal(at.moves().length, 5, 'with any tile');
});

test('after a level first hand, the next seat after its starter starts', () => {
  for (let seed = 1; seed < 20; seed++) {
    const at = start(game, { draw: 'none', points: 50 }, { seats: 2, seed }) as Trial<State, Move>;
    const starter = at.turn[0]!;
    at.play(at.moves()[0]!);
    const line = empty();
    for (const [tile, end] of [[66, 0], [26, LEFT]] as const) lay(line, tile, end, false);
    Object.assign(at.state, { line, turn: 0, hands: [[25, 11], [2]] });
    at.play({ tile: 25, end: LEFT });
    assert.deepEqual(at.state.end!.winners, []);
    at.play({ deal: true }, 0);
    assert.deepEqual(at.turn, [1 - starter], `seed ${seed}`);
  }
});

test('the highest double can start every hand', () => {
  const at = set({ points: 100, first: 'every' }, [[35, 0]], [[36], [66]]);
  at.play({ tile: 36, end: LEFT }).play({ deal: true });
  assert.equal(at.moves().length, 1);
});

test('stuck: the fewest pips win the difference', () => {
  const at = set({ draw: 'none', points: 50 }, [[66, 0], [26, LEFT]], [[25, 11], [33, 44]]);
  at.play({ tile: 25, end: LEFT });
  assert.equal(at.state.end!.how, 'stuck');
  assert.deepEqual(at.state.end!.winners, [0]);
  assert.deepEqual(at.state.scores, [12, 0]);
});

test('stuck and level: nobody wins', () => {
  const one = set({ draw: 'none' }, [[66, 0], [26, LEFT]], [[25, 11], [2]], []);
  one.play({ tile: 25, end: LEFT });
  assert.deepEqual(one.over, { winners: [], reason: 'Nobody could play, and the fewest pips are shared' });
  const many = set({ draw: 'none', points: 50 }, [[66, 0], [26, LEFT]], [[25, 11], [2]], []);
  many.play({ tile: 25, end: LEFT });
  assert.equal(many.over, null);
  assert.deepEqual(many.state.scores, [0, 0]);
  assert.deepEqual(many.moves(0), [{ deal: true }]);
});

test('one hand ends the game, and so does the last stuck draw', () => {
  const out = set({}, [[35, 0]], [[36], [66]]);
  out.play({ tile: 36, end: LEFT });
  assert.deepEqual(out.over, { winners: [0], reason: 'All tiles played' });
  const stuck = set({}, [[66, 0], [26, LEFT], [25, LEFT]], [[11], [33, 44]], [1]);
  stuck.play({ draw: true });
  assert.equal(stuck.over!.reason, 'Nobody could play, and the fewest pips win');
  assert.deepEqual(stuck.over!.winners, [0]);
});

test('played to a score, and past a tie at the top', () => {
  const at = set({ points: 50 }, [[35, 0]], [[36], [66]]);
  at.state.scores = [38, 50];
  at.play({ tile: 36, end: LEFT });
  assert.equal(at.over, null, 'level at 50: another hand');
  const won = set({ points: 50 }, [[35, 0]], [[36], [66]]);
  won.state.scores = [40, 49];
  won.play({ tile: 36, end: LEFT });
  assert.deepEqual(won.over, { winners: [0], reason: 'Played to 50 points', scores: [52, 49] });
});

test('partners share the score, and what a partner holds does not count', () => {
  const at = set({ partners: true, draw: 'none', points: 100 }, [[35, 0]], [[36], [66, 1], [55], [22]]);
  at.play({ tile: 36, end: LEFT });
  assert.deepEqual(at.state.scores, [17, 0, 17, 0]);
  assert.deepEqual(at.state.end!.winners, [0, 2]);
  assert.deepEqual(game.sides!(at.options as never, 4), [0, 1, 0, 1]);
  const stuck = set({ partners: true, draw: 'none' }, [[66, 0], [26, LEFT]], [[25, 11], [33], [44], [1]], []);
  stuck.play({ tile: 25, end: LEFT });
  assert.deepEqual(stuck.over!.winners, [1, 3], 'ten against seven');
});

test('All Fives: what the ends add up to', () => {
  const sum = (tiles: [Tile, number][]) => {
    const line = empty();
    for (const [tile, end] of tiles) lay(line, tile, end, true);
    return count(line);
  };
  assert.equal(sum([[55, 0]]), 10, 'a double alone counts once');
  assert.equal(sum([[46, 0]]), 10);
  assert.equal(sum([[55, 0], [45, RIGHT]]), 14, 'a double at the end counts both halves');
  assert.equal(sum([[55, 0], [45, RIGHT], [25, LEFT]]), 6);
  assert.equal(sum([[55, 0], [45, RIGHT], [25, LEFT], [35, UP]]), 9);
  assert.equal(sum([[55, 0], [45, RIGHT], [25, LEFT], [35, UP], [33, UP]]), 12);
  assert.equal(sum([[55, 0], [45, RIGHT], [25, LEFT], [35, UP], [5, DOWN]]), 9);
  assert.equal(sum([[34, 0], [44, RIGHT]]), 11);
});

test('All Fives: points as you play, and the hand rounded to five', () => {
  const at = set({ fives: true, cross: true, points: 150 }, [[55, 0]], [[5, 66], [35, 12, 1], [44]]);
  at.play({ tile: 5, end: LEFT });
  assert.deepEqual(at.state.scores, [10, 0, 0], 'a blank and a double five');
  at.play({ tile: 35, end: RIGHT });
  assert.deepEqual(at.state.scores, [10, 0, 0], 'a blank and a three');
  const out = set({ fives: true, cross: true }, [[55, 0]], [[5], [66, 1]]);
  out.play({ tile: 5, end: LEFT });
  assert.deepEqual(out.state.scores, [25, 0], 'ten, and thirteen rounded to fifteen');
  assert.deepEqual(out.over!.winners, [0]);
});

test('All Fives: one hand is won by points, not by going out', () => {
  const at = set({ fives: true }, [[35, 0]], [[36], [1]]);
  at.state.scores = [0, 40];
  at.play({ tile: 36, end: LEFT });
  assert.deepEqual(at.over!.winners, [1]);
});

test('the first double crosses, once both its sides are taken', () => {
  const at = set({ cross: true }, [[13, 0]], [[33, 34, 23, 35, 44], [36, 0, 22]], [66]);
  at.play({ tile: 33, end: RIGHT });
  assert.equal(at.state.line.cross, 1);
  assert.deepEqual(at.state.line.ends, [1, 3, -1, -1]);
  at.play({ tile: 36, end: RIGHT });
  assert.deepEqual(at.state.line.ends, [1, 6, 3, 3], 'its other side was taken before');
  at.play({ tile: 34, end: UP });
  assert.deepEqual(at.state.line.ends, [1, 6, 4, 3]);
  const plain = set({}, [[33, 0], [34, RIGHT], [23, LEFT]], [[13], [66]]);
  assert.deepEqual(plain.state.line.ends, [2, 4, -1, -1]);
});

test('nobody sees what others hold, nor the stock', () => {
  const at = start(game, {}, { seats: 3 });
  for (const seat of [0, 1, 2, null]) {
    const view = at.view(seat);
    assert.equal(view.stock, 13);
    assert.equal(view.hands, null);
    assert.deepEqual(view.hand, seat === null ? [] : (at.state as State).hands[seat]);
  }
});

test('what someone lacked is remembered, also once they drew and played', () => {
  const at = set({}, [[35, 0]], [[12, 11], [66, 0]], [44, 45, 22]);
  at.play({ draw: true }).play({ draw: true });
  at.play({ tile: 45, end: RIGHT });
  const luck = rngOver(seeded(1, 2, 3, 4));
  for (let k = 0; k < 50; k++) {
    const other = game.redeal!(at.state, 1, luck);
    assert.equal(other.hands[0]!.length, 3);
    assert.ok(!other.hands[0]!.some((tile) => /[35]/.test(String(tile))), `${other.hands[0]}`);
  }
});

test('a hard computer player beats an easy one, and mostly a medium one', () => {
  const luck = rngOver(seeded(4, 5, 6, 7));
  const match = (other: 1 | 2, games: number, options: Options): number => {
    let ahead = 0;
    for (let seed = 1; seed <= games; seed++) {
      const at = start(game, options, { seats: 2, seed }) as Trial<State, Move>;
      const hard = seed % 2;
      while (!at.over) {
        const seat = at.turn[0]!;
        at.play(game.bot(at.view(seat), { seat, level: seat === hard ? 3 : other, options: at.options as never, moves: at.moves(), rng: luck })!);
      }
      ahead += Math.sign(at.state.scores[hard]! - at.state.scores[1 - hard]!);
    }
    return ahead;
  };
  assert.ok(match(1, 30, { points: 50 }) > 12);
  assert.ok(match(1, 30, { points: 50, fives: true, cross: true }) > 12);
  assert.ok(match(2, 30, { points: 50 }) > 0);
});

// ---------- where the tiles lie ----------

/** A long line of any tiles, grown at random ends. */
function grow(tiles: number, cross: boolean, seed: number): Line {
  const luck = rngOver(seeded(seed, 1, 2, 3));
  const line = empty();
  const bag = luck.shuffle(Array.from({ length: 10 }, (_, a) => Array.from({ length: 10 - a }, (_, k) => a * 10 + a + k)).flat());
  lay(line, bag.pop()!, 0, cross);
  while (line.laid.length < tiles) {
    const moves = bag.flatMap((tile) => line.ends.flatMap((half, end) => (half >= 0 && other(tile, half) >= 0 && (tile % 10 === half || ((tile / 10) | 0) === half) ? [{ tile, end }] : [])));
    if (!moves.length) break;
    const { tile, end } = luck.pick(moves);
    bag.splice(bag.indexOf(tile), 1);
    lay(line, tile, end, cross);
  }
  return line;
}
const overlap = (a: Place, b: Place) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 0.01 && Math.abs(a.y - b.y) < (a.h + b.h) / 2 - 0.01;

test('the line bends without ever lying on itself, and fits a phone', () => {
  for (const cross of [false, true]) {
    for (let seed = 1; seed <= 150; seed++) {
      const line = grow(8 + (seed % 48), cross, seed);
      for (const [w, h] of [[366, 420], [336, 250], [860, 520]] as const) {
        const room = rebend(line, reach(line, w, h, 9), w, h);
        const { tiles, ends } = lineUp(line, room);
        assert.equal(tiles.length, line.laid.length);
        for (const [n, one] of tiles.entries()) for (const two of tiles.slice(n + 1)) assert.ok(!overlap(one, two), `${JSON.stringify(one)} is on ${JSON.stringify(two)}, seed ${seed}`);
        for (const end of ends) for (const one of tiles) for (const slot of [end.single, end.double]) assert.ok(!overlap(slot, one), `an end is on a tile, seed ${seed}`);
        const { unit } = fit(tiles, ends, w, h, 60);
        assert.ok(unit > (w > 400 ? 22 : h > 300 ? 15 : 12), `tiles are only ${unit} px, seed ${seed}, ${line.laid.length} tiles`);
      }
    }
  }
});

test('halves that touch have the same number', () => {
  /** The middle of each half, and its number. */
  const halves = ({ x, y, w, a, b }: Place) => (w > 1 ? [[x - 0.5, y, a], [x + 0.5, y, b]] : [[x, y - 0.5, a], [x, y + 0.5, b]]) as [number, number, number][];
  for (const cross of [false, true]) {
    for (let seed = 1; seed <= 60; seed++) {
      const line = grow(40, cross, seed);
      const { tiles } = lineUp(line, reach(line, 366, 420, 9));
      const at = new Map(tiles.map((one) => [one.tile, one]));
      const tips: (Tile | null)[] = [line.laid[0]!.tile, line.laid[0]!.tile, null, null];
      for (const { tile, end, out } of line.laid.slice(1)) {
        const before = tips[end] ?? line.laid[line.cross]!.tile;
        const near = halves(at.get(tile)!).some(([x, y, half]) => half === other(tile, out) && halves(at.get(before)!).some(([x2, y2, half2]) => half2 === half && Math.hypot(x - x2, y - y2) < 1.3));
        assert.ok(near, `${tile} does not touch ${before}, seed ${seed}`);
        tips[end] = tile;
      }
    }
  }
});

test('a tile once laid stays where it is while the line grows', () => {
  const line = grow(30, false, 3);
  const room = reach(empty(), 366, 420, 6);
  const whole = lineUp(line, room).tiles;
  const part = lineUp({ ...line, laid: line.laid.slice(0, 18) }, room).tiles;
  for (const one of part) assert.deepEqual(whole.find((two) => two.tile === one.tile), one);
});

/** A line grown a tile at a time, bent as the page bends it. `ends` says where each goes. */
function played(ends: number[], w: number, h: number): { line: Line; room: Room } {
  const line = empty();
  // The double six in the middle. What the halves are makes no difference to where the tiles lie.
  lay(line, 66, 0, true);
  let room = reach(line, w, h, 6);
  for (const [n, end] of ends.entries()) {
    const opened = line.ends[2]! >= 0;
    const half = line.ends[end]!;
    lay(line, n % 4 === 3 ? half * 11 : Math.min(half, (n + 1) % 6) * 10 + Math.max(half, (n + 1) % 6), end, true);
    if (line.ends[2]! >= 0 !== opened) room = reach(line, w, h, 6);
    room = rebend(line, room, w, h);
  }
  return { line, room };
}
/** How the tiles at one end lie: how large they are, how much of the width they use, and how often the line turns back. */
function arm(line: Line, room: Room, end: number, w: number, h: number): { unit: number; width: number; bends: number } {
  const laid = lineUp(line, room);
  assert.ok(clear(laid));
  const { unit } = fit(laid.tiles, laid.ends, w, h, 44);
  // The tiles of an arm come one after the other, after the double.
  const before = line.laid.filter((one, n) => n && one.end < end).length;
  const tiles = laid.tiles.slice(1 + before, 1 + before + line.laid.filter((one, n) => n && one.end === end).length);
  const width = (Math.max(...tiles.map((one) => one.x + one.w / 2)) - Math.min(...tiles.map((one) => one.x - one.w / 2))) * unit;
  return { unit, width: width / w, bends: laid.bends };
}

test('before the cross is open, a line built one way uses the whole table', () => {
  for (const end of [LEFT, RIGHT]) {
    const { line, room } = played(Array(14).fill(end), 366, 420);
    assert.equal(line.ends[UP], -1);
    const { unit, width, bends } = arm(line, room, end, 366, 420);
    assert.ok(unit >= 30 && width > 0.8 && bends <= 3, `${unit} px, ${width} of the width, ${bends} bends`);
  }
});

test('a long arm of a cross goes round its short neighbours, and makes no knot', () => {
  for (const [w, h, least] of [[366, 420, 26], [346, 260, 19]] as const) {
    for (const end of [LEFT, RIGHT, UP, DOWN]) {
      for (const more of [8, 11, 14]) {
        const { line, room } = played([LEFT, RIGHT, ...Array(more).fill(end)], w, h);
        const { unit, width, bends } = arm(line, room, end, w, h);
        assert.ok(unit >= least && width > 0.45 && bends <= 4, `end ${end} with ${more}, on ${w} × ${h}: ${unit} px, ${width} of the width, ${bends} bends`);
      }
    }
  }
});
