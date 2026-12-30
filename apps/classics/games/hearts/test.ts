import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, CLUBS, copy, DIAMONDS, HEARTS, SPADES, suit, type Card, type Rng } from '../../kit/rules/index.ts';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { game, type Move, type State, type View } from './rules.ts';

/** Passing is an arrangement of cards: too many to list. */
const anyMove = (view: View, rng: Rng): Move => ({ give: rng.shuffle([...view.hand]).slice(0, 3) });
testGame(game, import.meta.url, { longest: 6000, anyMove, beats: 8 });

/** Cards by the number on them: 1 is an ace, 11 a jack, 12 a queen, 13 a king. */
const of = (suitOf: number) => (number: number): Card => cardOf(suitOf, number - 1);
const c = of(CLUBS), d = of(DIAMONDS), h = of(HEARTS), s = of(SPADES);
type At = Trial<State, Move>;
const cards = (at: At) => at.moves().map((move) => move.card!);
/** A table in the middle of a hand: these cards, `turn` to lead, and what was taken before. */
function set(hands: Card[][], { options = {}, turn = 0, piles = hands.map((_, n) => (n ? [] : [c(9)])) }: { options?: Record<string, number | string | boolean>; turn?: number; piles?: Card[][] } = {}): At {
  const at = start(game, { pass: 'none', ...options }, { seats: hands.length });
  Object.assign(at.state, { hands: copy(hands), turn, piles: copy(piles), trick: null, taken: piles.map((pile) => pile.reduce((sum, card) => sum + (suit(card) === HEARTS ? 1 : card === s(12) ? (options.queen as number ?? 13) : 0), 0)) });
  return at;
}
const play = (at: At, ...list: Card[]) => list.forEach((card) => at.play({ card }));

test('everyone has as many cards, all points are in, and the two of clubs is there to lead', () => {
  for (const seats of [3, 4, 5, 6]) {
    const at = start(game, { pass: 'none' }, { seats, seed: seats });
    const all = at.state.hands.flat();
    assert.equal(all.length, { 3: 51, 4: 52, 5: 50, 6: 48 }[seats]);
    assert.equal(new Set(at.state.hands.map((hand) => hand.length)).size, 1);
    assert.equal(all.filter((card) => suit(card) === HEARTS).length, 13);
    assert.ok(all.includes(s(12)));
    assert.deepEqual(at.moves(), [{ card: c(2) }]);
    assert.ok(at.state.hands[at.turn[0]!]!.includes(c(2)));
  }
});

test('three cards go left, right, across, and then none', () => {
  const at = start(game, {}, { seats: 4 });
  const gives = at.state.hands.map((hand) => hand.slice(0, 3));
  assert.deepEqual(at.turn, [0, 1, 2, 3]);
  at.refused({ give: gives[0]!.slice(1) }, 0);
  at.refused({ give: [gives[0]![0]!, gives[0]![0]!, gives[0]![1]!] }, 0);
  at.refused({ give: gives[1]! }, 0);
  at.refused({ card: gives[0]![0]! }, 0);
  for (const seat of [2, 0, 3]) at.play({ give: gives[seat]! }, seat);
  assert.equal(at.state.phase, 'pass');
  assert.deepEqual(at.view(1).given, [[], null, [], []], 'who has passed is seen, and not what');
  assert.equal(at.view(1).hand.length, 13);
  at.play({ give: gives[1]! }, 1);
  assert.equal(at.state.phase, 'play');
  for (const seat of [0, 1, 2, 3]) assert.ok(gives[seat]!.every((card) => at.state.hands[(seat + 1) % 4]!.includes(card)));
  assert.deepEqual(at.view(1).got, gives[0]);
  // Whoever passed a card knows where it is, and nobody else does.
  assert.deepEqual(at.view(0).sure.map((one: { card: Card }) => one.card), gives[0]);
  assert.deepEqual(at.view(null).sure, []);
  const ways = (seats: number) => Array.from({ length: 5 }, (_, no) => {
    const one = start(game, {}, { seats });
    for (let k = 0; k < no; k++) {
      Object.assign(one.state, { phase: 'count', ready: [] });
      one.play({ go: 'all' }, 0);
    }
    return one.state.own.to;
  });
  assert.deepEqual(ways(4), [1, 3, 2, 0, 1]);
  assert.deepEqual(ways(3), [1, 2, 0, 1, 2]);
  assert.deepEqual(ways(5), [1, 4, 0, 1, 4]);
});

test('no points fall on the first trick, unless there is nothing else', () => {
  const first = { piles: [[], [], []] };
  const at = set([[c(2), d(3)], [h(4), s(12), d(5)], [h(5), s(12)]], first);
  play(at, c(2));
  assert.deepEqual(cards(at), [d(5)]);
  assert.equal(at.refused({ card: h(4) }), 'No hearts on the first trick.');
  assert.equal(at.refused({ card: s(12) }), 'No queen of spades on the first trick.');
  at.play({ card: d(5) });
  assert.deepEqual(cards(at), [h(5), s(12)]);
  const may = set([[c(2), d(3)], [h(4), s(12), d(5)], [h(5), s(12)]], { ...first, options: { first: true } });
  play(may, c(2));
  assert.deepEqual(cards(may), [h(4), s(12), d(5)]);
});

test('hearts are not led before one was thrown, unless there is nothing else', () => {
  const at = set([[h(3), d(4)], [d(5), d(6)], [h(9), c(4)]]);
  assert.deepEqual(cards(at), [d(4)]);
  assert.equal(at.refused({ card: h(3) }), 'Hearts are not broken yet.');
  play(at, d(4), d(5), h(9));
  assert.deepEqual(at.turn, [1], 'the heart does not take the trick');
  assert.equal(at.state.taken[1], 1);
  play(at, d(6), c(4), h(3));
  const all = set([[h(3), h(4)], [d(5), d(6)], [d(9), c(4)]]);
  assert.deepEqual(cards(all), [h(3), h(4)]);
  const broken = set([[h(3), d(4)], [d(5), d(6)], [h(9), c(4)]], { piles: [[h(2)], [], []] });
  assert.deepEqual(cards(broken), [h(3), d(4)]);
});

/** The last trick of a hand, with these cards taken before it. */
function last(piles: Card[][], hands: Card[][], options = {}): State {
  const at = set(hands, { options, piles });
  play(at, ...hands.flat());
  assert.equal(at.state.phase, 'count');
  return at.state;
}
const hearts = Array.from({ length: 13 }, (_, n) => h(n + 1));

test('points: a heart is one, the queen of spades thirteen or five', () => {
  assert.deepEqual(last([hearts.slice(1), [], []], [[c(3)], [c(4)], [h(1)]]).scores, [12, 1, 0]);
  assert.deepEqual(last([hearts.slice(0, 5), hearts.slice(5), []], [[c(3)], [c(4)], [s(12)]]).scores, [5, 21, 0]);
  assert.deepEqual(last([hearts.slice(0, 5), hearts.slice(5), []], [[c(3)], [c(4)], [s(12)]], { queen: 5 }).scores, [5, 13, 0]);
});

test('every point: the others get them, or they come off your own, or nothing special', () => {
  const all = [[...hearts], [], []], end = [[c(5)], [c(4)], [s(12)]];
  assert.deepEqual(last(all, end).scores, [0, 26, 26]);
  assert.equal(last(all, end).own.moon, 0);
  assert.deepEqual(last(all, end, { moon: 'you' }).scores, [-26, 0, 0]);
  assert.deepEqual(last(all, end, { moon: 'you', queen: 5 }).scores, [-18, 0, 0]);
  assert.deepEqual(last(all, end, { moon: 'none' }).scores, [26, 0, 0]);
  assert.deepEqual(last([hearts.slice(1), [h(1)], []], end).own.moon, -1);
});

test('the jack of diamonds takes ten off, and has no part in the moon', () => {
  assert.deepEqual(last([hearts.slice(1), [d(11)], []], [[c(3)], [c(4)], [h(1)]], { jack: true }).scores, [12, -9, 0]);
  assert.deepEqual(last([[...hearts], [d(11)], []], [[c(5)], [c(4)], [s(12)]], { jack: true }).scores, [0, 16, 26]);
});

test('the fewest points win once someone has a hundred; a tie is played on', () => {
  const at = set([[c(5)], [c(4)], [h(3)]], { piles: [hearts.filter((card) => card !== h(3)), [s(12)], []] });
  at.state.scores = [80, 90, 80];
  play(at, c(5), c(4), h(3));
  assert.deepEqual(at.over, { winners: [2], reason: 'Played to 100 points', scores: [93, 103, 80] });
  at.state.scores = [103, 80, 80];
  assert.equal(at.over, null);
  at.state.scores = [93, 80, 80];
  assert.equal(at.over, null);
  // With points taken off it could go on for ever: the fortieth hand is the last, and a tie is shared then.
  at.state.sheet = Array.from({ length: 39 }, () => [0, 0, 0]);
  assert.equal(at.over, null);
  at.state.sheet.push([0, 0, 0]);
  assert.deepEqual(at.over, { winners: [1, 2], reason: '40 hands played', scores: [93, 80, 80] });
  const one = set([[c(5)], [c(4)], [s(12)]], { options: { target: 0 }, piles: [hearts, [], []] });
  play(one, c(5), c(4), s(12));
  assert.deepEqual(one.over, { winners: [0], reason: 'One hand played', scores: [0, 26, 26] });
  const tie = set([[c(5)], [c(4)], [s(12)]], { options: { target: 0, moon: 'none' }, piles: [hearts, [], []] });
  play(tie, c(5), c(4), s(12));
  assert.deepEqual(tie.over, { winners: [1, 2], reason: 'One hand played', scores: [26, 0, 0] });
});

/** What the computer player does in seat 0 at every level above easy. */
const does = (at: At, level: 2 | 3) => game.bot(at.view(at.turn[0]!), { seat: at.turn[0]!, level, options: at.options as never, moves: game.moves(at.state, at.turn[0]!), rng: at.ctx().rng });

test('the computer player gets rid of the queen, ducks, and passes what is dangerous', () => {
  for (const level of [2, 3] as const) {
    const dump = set([[c(9), c(3)], [d(8), s(12)], [c(4), d(9)], [c(5), d(2)]], { turn: 0, piles: [[h(2)], [], [], []] });
    dump.play({ card: c(9) });
    assert.deepEqual(does(dump, level), { card: s(12) }, 'the queen goes on a trick that someone else takes');
    const duck = set([[c(12), d(4)], [c(13), c(11)], [c(4), h(9)], [c(5), h(3)]], { piles: [[h(2)], [], [], []] });
    duck.play({ card: c(12) });
    assert.deepEqual(does(duck, level), { card: c(11) });
    const pass = start(game, {}, { seats: 4 });
    const mine = [c(2), c(3), c(4), d(2), d(3), d(4), h(2), h(3), h(4), s(13), s(12), s(1), h(1)];
    const rest = Array.from({ length: 52 }, (_, card) => card).filter((card) => !mine.includes(card));
    pass.state.hands = [mine, rest.slice(0, 13), rest.slice(13, 26), rest.slice(26)];
    assert.ok(does(pass, level)!.give!.includes(s(12)));
  }
});

test('a table: nobody sees a hand, and the next one waits until everyone has read the score', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 3, options: { target: 50 } }).must(2, 'sit').must(3, 'sit');
  const seen = table.view(2);
  assert.ok(seen.yourTurn && seen.moves === null);
  assert.equal(seen.game.hands, null);
  assert.equal(seen.game.rest, 0);
  const luck = start(game).ctx().rng;
  for (let n = 0; n < 200 && table.view(1).game.phase !== 'count'; n++) {
    for (const who of [1, 2, 3]) {
      const { yourTurn, moves, game: at } = table.view(who);
      if (yourTurn && at.phase !== 'count') table.must(who, 'move', { move: moves ? luck.pick(moves) : anyMove(at, luck) });
    }
  }
  assert.equal(table.view(1).game.sheet.length, 1);
  table.must(1, 'move', { move: { go: true } });
  assert.equal(table.view(1).yourTurn, false);
  table.must(3, 'move', { move: { go: true } });
  assert.equal(table.view(1).game.phase, 'count');
  table.must(2, 'move', { move: { go: true } });
  assert.equal(table.view(1).game.phase, 'pass');
  assert.equal(table.view(1).game.own.to, 2);
});
