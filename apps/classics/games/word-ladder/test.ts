import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rngOver, seeded, type Value } from '../../kit/rules/index.ts';
import { start, testGame, TestTable } from '../../kit/test/harness.ts';
import { answerWords, commonness, shortDictionary } from '../../kit/words/index.ts';
import { game, stepsOf, type Move, type View } from './rules.ts';
import { differ, netOf, shortest, stepsBetween } from './words.ts';

testGame(game, import.meta.url, {
  longest: 1500,
  anyMove(view: View, rng): unknown {
    const end = rng.pick(['start', 'goal'] as const);
    const from = view.board[end].at(-1)!;
    if (rng.chance(1, 40)) return { give: true };
    if (rng.chance(1, 8)) return { back: end };
    if (rng.chance(1, 8)) return rng.pick<unknown>([{ end, word: 'qqqq' }, { end, word: from }, { end: 'side', word: from }, { back: 1 }, { give: 1 }, {}]);
    const net = netOf(from.length);
    const near = net.next[net.place.get(from)!]!;
    return { end, word: net.words[rng.pick(near)] };
  },
});

/** A ladder whose two words are known. */
function between(from: string, to: string, options: Record<string, Value> = {}, seats = 1) {
  const least = stepsBetween(from, to);
  const at = start(game, { letters: from.length, steps: least, ...options }, { seats });
  for (const board of at.state.boards) Object.assign(board, { start: [from], goal: [to], way: shortest(from, to) });
  return at;
}
type Ladder = ReturnType<typeof between>;
const climb = (at: Ladder, words: string, seat = 0) => words.split(' ').forEach((word) => at.play({ end: 'start', word }, seat));
const down = (at: Ladder, words: string, seat = 0) => words.split(' ').forEach((word) => at.play({ end: 'goal', word }, seat));
const seen = (at: Ladder, seat: number | null = 0) => (at.view(seat) as View).board;

test('the words that lie between: known ways, and as few steps either way', () => {
  assert.equal(stepsBetween('cat', 'dog'), 3);
  assert.equal(stepsBetween('cold', 'warm'), 4);
  assert.equal(stepsBetween('warm', 'cold'), 4);
  const way = shortest('cold', 'warm');
  assert.equal(way.length, 5);
  way.forEach((word, n) => {
    assert.ok(shortDictionary().isWord(word), word);
    if (n) assert.equal(differ(word, way[n - 1]!), 1);
  });
});

test('every puzzle: the fewest steps by any words, and a way by common ones', () => {
  for (const letters of [3, 4, 5]) {
    for (const steps of [3, 4, 5, 6, 7]) {
      for (let seed = 1; seed <= 6; seed++) {
        const { state } = start(game, { letters, steps }, { seats: 1, seed });
        const { start: [from], goal: [to], least, most, way } = state.boards[0]!;
        const name = `${from} to ${to}`;
        assert.equal(least, steps);
        assert.equal(most, steps + 5);
        // Looked for here again, straight from the list of words.
        let reached = new Set([from!]);
        for (let n = 1; n <= steps; n++) {
          reached = new Set([...reached].flatMap((word) => [...word].flatMap((_, at) => [...'abcdefghijklmnopqrstuvwxyz'].map((letter) => word.slice(0, at) + letter + word.slice(at + 1)))).filter((word) => shortDictionary().isWord(word)));
          assert.equal(reached.has(to!), n === steps, `${name} after ${n}`);
        }
        assert.equal(way.length, steps + 1);
        for (const word of way) assert.ok(commonness(word) > 0, `${word}, from ${name}`);
        for (const word of [from!, to!]) assert.ok(answerWords(letters).includes(word), word);
      }
    }
  }
});

test('climbing: solved when one letter is all that parts the sides, and the steps are the score', () => {
  const at = between('cold', 'warm');
  climb(at, 'cord card');
  assert.equal(at.over, null);
  climb(at, 'ward');
  assert.deepEqual(at.over, { winners: [0], reason: 'No shorter way: 4 steps', scores: [4] });
  assert.deepEqual(at.turn, []);
  assert.equal(at.notes.at(-1)!.kind, 'chime');
});

test('more steps than needed are counted, those taken back are not', () => {
  const at = between('cold', 'warm');
  climb(at, 'bold bald');
  at.play({ back: 'start' });
  assert.deepEqual(seen(at).start, ['cold', 'bold']);
  climb(at, 'bald ball wall');
  at.play({ back: 'start' });
  at.play({ back: 'start' });
  climb(at, 'bard ward');
  assert.deepEqual(at.over, { winners: [0], reason: '1 more than the fewest: 5 steps', scores: [5] });
});

test('both ends: the step that joins the sides counts', () => {
  const at = between('cold', 'warm');
  down(at, 'ward');
  climb(at, 'cord');
  assert.equal(at.over, null);
  assert.equal(stepsOf(seen(at)), 2);
  down(at, 'card');
  assert.deepEqual(at.over, { winners: [0], reason: 'No shorter way: 4 steps', scores: [4] });
  assert.deepEqual([seen(at).start, seen(at).goal], [['cold', 'cord'], ['warm', 'ward', 'card']]);
});

test('a step back can join the sides, too', () => {
  const at = between('cold', 'warm');
  climb(at, 'bold');
  down(at, 'ward word cord');
  assert.equal(at.over, null);
  at.play({ back: 'start' });
  assert.deepEqual(at.over, { winners: [0], reason: 'No shorter way: 4 steps', scores: [4] });
  assert.equal(at.notes.at(-1)!.kind, 'chime');
});

test('a word that is on the ladder already: the loop falls away', () => {
  const at = between('cold', 'warm');
  climb(at, 'bold bald');
  climb(at, 'bold');
  assert.deepEqual(seen(at).start, ['cold', 'bold']);
  climb(at, 'cold');
  assert.deepEqual(seen(at).start, ['cold']);
  // On the other side, too: what lies past the word is not needed.
  down(at, 'ward card care');
  climb(at, 'cord card');
  assert.deepEqual([seen(at).start, seen(at).goal], [['cold', 'cord'], ['warm', 'ward', 'card']]);
  assert.deepEqual(at.over?.scores, [4]);
  // The last word itself, while the other side has gone elsewhere.
  const root = between('cold', 'warm');
  down(root, 'worm form');
  climb(root, 'cord card ward');
  assert.equal(root.over, null);
  climb(root, 'warm');
  assert.deepEqual(seen(root).goal, ['warm']);
  assert.deepEqual(root.over, { winners: [0], reason: 'No shorter way: 4 steps', scores: [4] });
});

test('what is refused', () => {
  const at = between('cold', 'warm');
  assert.match(at.refused({ end: 'start', word: 'cild' }), /not in the word list/);
  assert.match(at.refused({ end: 'start', word: 'card' }), /only one/);
  assert.match(at.refused({ end: 'start', word: 'cold' }), /only one/);
  assert.match(at.refused({ end: 'start', word: 'colds' }), /only one/);
  assert.match(at.refused({ back: 'start' }), /no step/);
  assert.match(at.refused({ back: 'goal' }), /no step/);
  for (const junk of [null, 'cord', {}, { end: 'top', word: 'cord' }, { end: 'start' }, { end: 'start', word: 5 }, { back: 'top' }, { give: 1 }, { word: 'cord' }]) at.refused(junk as never);
  at.play({ end: 'start', word: 'CORD' });
  assert.deepEqual(seen(at).start, ['cold', 'cord']);
});

test('no rung to spare: a step that leaves too few is refused, stepping back is not', () => {
  const at = between('cold', 'warm', { spare: 0 });
  assert.match(at.refused({ end: 'start', word: 'bold' }), /^BOLD needs more rungs than are left\.$/);
  climb(at, 'cord');
  down(at, 'ward');
  assert.match(at.refused({ end: 'start', word: 'lord' }), /more rungs/);
  at.play({ end: 'start', word: 'cold' });
  climb(at, 'cord word');
  assert.deepEqual(at.over?.scores, [4]);
});

test('the ladder has an end: five more than the fewest', () => {
  const at = between('cat', 'dog');
  climb(at, 'can pan pin tin tip');
  assert.match(at.refused({ end: 'start', word: 'sip' }), /more rungs/);
  climb(at, 'top');
  assert.match(at.refused({ end: 'start', word: 'hop' }), /more rungs/);
  climb(at, 'tog');
  assert.deepEqual(at.over?.scores, [8]);
});

test('steps left are told when asked for, and only then', () => {
  const at = between('cold', 'warm');
  climb(at, 'bold');
  assert.equal(seen(at).left, null);
  const told = between('cold', 'warm', { left: true });
  climb(told, 'cord');
  assert.equal(seen(told).left, 3);
  climb(told, 'lord');
  assert.equal(seen(told).left, stepsBetween('lord', 'warm'));
});

test('steps left are not told by the way round either: how far along one is, is for the others', () => {
  const far = (at: Ladder, seat: number | null) => (at.view(seat) as View).progress.map(({ done }) => done);
  const alone = between('cold', 'warm');
  climb(alone, 'cord');
  assert.deepEqual([far(alone, 0), far(alone, null)], [[0], [0]]);
  const race = between('cold', 'warm', {}, 2);
  climb(race, 'cord', 0);
  assert.deepEqual([far(race, 0), far(race, 1)], [[0, 0], [1, 0]]);
  const together = between('cold', 'warm', { way: 'together' }, 2);
  climb(together, 'cord', 0);
  assert.deepEqual(far(together, 1), [0, 0]);
  const told = between('cold', 'warm', { left: true });
  climb(told, 'cord');
  assert.deepEqual(far(told, 0), [1]);
});

test('giving up shows a way, and before that nobody sees one', () => {
  const at = between('cold', 'warm');
  assert.equal(seen(at).way, null);
  at.play({ give: true });
  assert.deepEqual(at.over, { winners: [], reason: 'Given up: 4 steps would do' });
  assert.equal(seen(at).way!.length, 5);
});

test('a race: the same words for all, and nobody reads what another does', () => {
  const at = between('cold', 'warm', {}, 3);
  climb(at, 'cord', 0);
  climb(at, 'bold', 1);
  assert.deepEqual(seen(at, 1).start, ['cold', 'bold']);
  assert.ok(!/cord/.test(JSON.stringify([at.view(1), at.view(2), at.view(null)])));
  assert.ok(!/bold/.test(JSON.stringify([at.view(0), at.view(null)])));
  assert.deepEqual((at.view(2) as View).progress.map(({ done }) => done), [1, 0, 0]);
  assert.ok(at.notes.every((note) => note.only?.length === 1), 'nobody hears it either');
  assert.equal(game.say(at.state, 1, { end: 'start', word: 'bald' }), '', 'everyone reads the list of moves');
  assert.deepEqual((at.view(0) as View).everyone, []);
});

test('a race ends at once with a shortest way', () => {
  const at = between('cold', 'warm', {}, 3);
  climb(at, 'cord', 0);
  climb(at, 'cord card ward', 2);
  assert.deepEqual(at.over, { winners: [2], reason: 'No shorter way: 4 steps' });
  assert.deepEqual((at.view(0) as View).everyone.map((one) => one.start.length), [2, 1, 4]);
});

test('a race: with a longer way the others go on, the fewest steps win, and the first of two', () => {
  const longer = 'bold bald bard ward';
  const at = between('cold', 'warm', {}, 2);
  climb(at, longer, 1);
  assert.equal(at.over, null);
  assert.deepEqual(at.turn, [0]);
  climb(at, longer, 0);
  assert.deepEqual(at.over, { winners: [1], reason: '1 more than the fewest: 5 steps', scores: [5, 5] });
  const beaten = between('cold', 'warm', {}, 2);
  climb(beaten, longer, 1);
  climb(beaten, 'cord card ward', 0);
  assert.deepEqual(beaten.over?.winners, [0]);
});

test('a race: who gives up is out, and the others play on', () => {
  const at = between('cold', 'warm', {}, 2);
  at.play({ give: true }, 0);
  assert.deepEqual([at.over, at.turn], [null, [1]]);
  assert.deepEqual([seen(at).way, seen(at, 1).way], [null, null], 'they could tell the others');
  at.play({ give: true }, 1);
  assert.deepEqual(at.over, { winners: [], reason: 'Nobody got there: 4 steps would do' });
});

test('together: one ladder, and all win', () => {
  const at = between('cold', 'warm', { way: 'together' }, 2);
  climb(at, 'cord', 0);
  down(at, 'ward', 1);
  assert.equal(game.say(at.state, 0, { back: 'goal' }), 'back to warm');
  assert.equal(game.say(at.state, 1, { end: 'start', word: 'Card' }), 'card');
  climb(at, 'card', 1);
  assert.deepEqual(at.over?.winners, [0, 1]);
});

const hint = (at: Ladder, level: 1 | 2 | 3 = 3) => game.bot(at.view(0), { seat: 0, level, options: at.options as never, moves: null, rng: at.ctx().rng })!;

test('a hint takes back what led nowhere, on either side, then goes the shortest way', () => {
  const at = between('cold', 'warm');
  climb(at, 'bold');
  assert.deepEqual(hint(at), { back: 'start' });
  at.play(hint(at));
  down(at, 'worm form');
  while (!at.over) at.play(hint(at));
  assert.deepEqual(at.over.scores, [4]);
  // A good step on the other side stays, whichever was the last to be taken.
  const mixed = between('cold', 'warm');
  climb(mixed, 'bold');
  down(mixed, 'ward');
  assert.deepEqual(hint(mixed), { back: 'start' });
  const turned = between('cold', 'warm');
  down(turned, 'worm form');
  climb(turned, 'cord');
  assert.deepEqual(hint(turned), { back: 'goal' });
});

test('a hint comes to the end from anywhere, by rare words too', () => {
  const luck = rngOver(seeded(1, 2, 3, 4));
  for (let seed = 1; seed <= 20; seed++) {
    const at = start(game, { letters: 5, steps: 5 }, { seats: 1, seed });
    for (let n = 0; n < 8 && !at.over; n++) {
      const end = luck.pick(['start', 'goal'] as const);
      const net = netOf(5);
      const word = net.words[luck.pick(net.next[net.place.get(at.state.boards[0]![end].at(-1)!)!]!)]!;
      const kept = JSON.stringify(at.state);
      if (game.play(at.state, 0, { end, word }, at.ctx())) at.state = JSON.parse(kept);
    }
    for (let n = 0; n < 30 && !at.over; n++) at.play(hint(at));
    assert.deepEqual(at.over?.scores, [5]);
  }
});

test('a harder computer player needs fewer steps, and the hard one the fewest', () => {
  const average = ([1, 2, 3] as const).map((level) => {
    let sum = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const at = start(game, {}, { seats: 1, seed });
      while (!at.over) at.play(hint(at, level));
      sum += at.over.scores![0]!;
    }
    return sum / 30;
  });
  assert.equal(average[2], 5);
  assert.ok(average[0]! > average[1]! + 0.3 && average[1]! > average[2]! + 0.3, average.join(', '));
});

test('the puzzle of the day is the same for everyone, and a step back is allowed there', () => {
  const day = (who: number) => {
    const table = new TestTable(game).must(who, 'open', { day: '2026-12-25' });
    const { board } = table.view(who).game as View;
    const net = netOf(4);
    const near = net.words[net.next[net.place.get(board.start[0]!)!]![0]!]!;
    table.must(who, 'move', { move: { end: 'start', word: near } satisfies Move }).must(who, 'move', { move: { back: 'start' } satisfies Move });
    assert.deepEqual((table.view(who).game as View).board.start, board.start);
    return board;
  };
  assert.deepEqual(day(1), day(2));
});

test('a race that the table ends, when someone gives up, shows every ladder and a way', () => {
  const at = between('cold', 'warm', {}, 2);
  climb(at, 'cord', 0);
  const seen = game.view!(at.state as never, 1, true) as View;
  assert.deepEqual(seen.everyone.map((one) => one.start.length), [2, 1]);
  assert.equal(seen.board.way?.length, 5);
});
