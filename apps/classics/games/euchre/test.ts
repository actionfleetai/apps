import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, CLUBS, copy, DIAMONDS, face, HEARTS, SPADES, type Card } from '../../kit/rules/index.ts';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { game, THROWN, type Move, type State } from './rules.ts';

testGame(game, import.meta.url, { longest: 6000 });

/** Cards by the number on them: 1 is an ace, 11 a jack, 12 a queen, 13 a king. */
const of = (suitOf: number) => (number: number): Card => cardOf(suitOf, number - 1);
const c = of(CLUBS), d = of(DIAMONDS), h = of(HEARTS), s = of(SPADES), JOKER = 52;
const PASS = { bid: -1 };
type At = Trial<State, Move>;
type Options = Record<string, number | string | boolean>;
const cards = (at: At) => at.moves().map((move) => move.card!);
const lead = (at: At, ...list: Card[]) => list.forEach((card) => at.play({ card }));

/** A new deal with these cards. The first dealer is seat 3, so seat 0 speaks first. */
function dealt(hands: Card[][], turned: Card, options: Options = {}): At {
  const at = start(game, options, { seats: 4 });
  const pack = Array.from({ length: 53 }, (_, card) => card).filter((card) => (card === JOKER ? options.joker : card % 13 === 0 || card % 13 >= (options.pack === 32 ? 6 : 8)));
  const rest = pack.filter((card) => card !== turned && !hands.flat().includes(card));
  Object.assign(at.state, {
    hands: copy(hands), turned, rest: [...rest, turned], sure: [{ card: turned, seat: -1, by: -1 }],
    phase: turned === JOKER ? 'name' : 'order', own: { ...at.state.own, up: turned === JOKER ? -1 : (turned / 13) | 0 },
  });
  return at;
}
const HANDS = [[h(11), h(1), c(9), s(9), s(10)], [d(11), h(9), c(1), c(10), s(12)], [h(13), d(9), d(10), c(12), s(13)], [h(12), d(1), c(13), s(1), s(11)]];
/** One trick left: hearts are trump, `maker` made it, and `tricks` were taken. The first hand leads. */
function last(tricks: number[], { maker = 0, alone = false, scores = [0, 0, 0, 0], options = {} as Options } = {}): At {
  const at = dealt([[c(1)], [c(9)], [c(10)], [c(12)]], h(10), options);
  Object.assign(at.state, { phase: 'play', trump: HEARTS, maker, turn: 0, tricks, scores });
  at.state.own.alone = alone;
  if (alone) at.state.hands[(maker + 2) % 4] = [];
  while (at.turn.length && at.state.phase === 'play') at.play(at.moves()[0]!);
  return at;
}

test('five cards each from 24, 25, 32 or 33, and one turned up', () => {
  for (const [options, all] of [[{}, 24], [{ joker: true }, 25], [{ pack: 32 }, 32], [{ pack: 32, joker: true }, 33]] as [Options, number][]) {
    const at = start(game, options, { seats: 4 });
    assert.deepEqual(at.state.hands.map((hand) => hand.length), [5, 5, 5, 5]);
    const pack = [...at.state.hands.flat(), ...at.state.rest];
    assert.equal(new Set(pack).size, all);
    assert.equal(pack.length, all);
    assert.ok(pack.every((card) => face(card) === JOKER || card % 13 === 0 || card % 13 >= (all < 30 ? 8 : 6)));
    assert.equal(at.view(null).turned, at.state.rest.at(-1));
  }
});

test('ordered up: the dealer takes the card and puts another away, and the seat after the dealer leads', () => {
  const at = dealt(HANDS, h(10));
  assert.deepEqual(at.turn, [0]);
  assert.deepEqual(at.moves(), [PASS, { trump: HEARTS }, { trump: HEARTS, alone: true }]);
  at.refused({ trump: SPADES });
  at.play(PASS).play({ trump: HEARTS });
  assert.equal(at.state.maker, 1);
  assert.equal(at.state.phase, 'discard');
  assert.deepEqual(at.turn, [3]);
  assert.ok(at.state.hands[3]!.includes(h(10)));
  at.refused({ give: [h(10)] });
  at.refused({ give: [h(1)] });
  at.play({ give: [c(13)] });
  assert.equal(at.state.hands[3]!.length, 5);
  assert.deepEqual(at.turn, [0]);
  assert.equal(at.state.phase, 'play');
  // Only the dealer knows what was put away.
  const knows = (seat: number | null) => at.view(seat).sure.some((one: { card: Card }) => one.card === c(13));
  assert.deepEqual([0, 1, 2, 3, null].map(knows), [false, false, false, true, false]);
});

test('the second round: the card is turned down, and any other suit may be trump', () => {
  const at = dealt(HANDS, h(10));
  for (let k = 0; k < 4; k++) at.play(PASS);
  assert.equal(at.state.phase, 'call');
  assert.deepEqual(at.turn, [0]);
  at.refused({ trump: HEARTS });
  assert.equal(at.moves().length, 7);
  at.play(PASS).play({ trump: CLUBS });
  assert.equal(at.state.trump, CLUBS);
  assert.equal(at.state.phase, 'play');
  assert.ok(at.state.hands.every((hand) => hand.length === 5), 'nobody takes the card');
  assert.deepEqual(at.turn, [0]);
});

test('eight passes throw the hand in, and the next dealer deals', () => {
  const at = dealt(HANDS, h(10));
  for (let k = 0; k < 8; k++) at.play(PASS);
  assert.equal(at.state.phase, 'order');
  assert.equal(at.state.dealer, 0);
  assert.deepEqual(at.turn, [1]);
  assert.deepEqual(at.state.scores, [0, 0, 0, 0]);
  assert.equal(at.state.own.thrown, 1);
});

test('stick the dealer: the dealer has to make trump; so does the dealer after five hands thrown in', () => {
  const at = dealt(HANDS, h(10), { stick: true });
  for (let k = 0; k < 7; k++) at.play(PASS);
  assert.deepEqual(at.turn, [3]);
  at.refused(PASS);
  assert.equal(at.moves().length, 6);
  at.play({ trump: SPADES });
  assert.equal(at.state.maker, 3);

  const long = start(game, {}, { seats: 4 });
  for (let k = 0; k < THROWN * 8 + 7; k++) long.play(PASS);
  long.refused(PASS);
  long.play(long.moves()[0]!);
  assert.equal(long.state.own.thrown, 0);
});

test('the left bower is a trump: it follows trumps, and not the suit on it', () => {
  const at = dealt([[h(9), d(9)], [d(11), d(10)], [h(1), d(1)], [d(13), c(9)]], s(9));
  Object.assign(at.state, { phase: 'play', trump: HEARTS, maker: 0, turn: 0 });
  const second = copy(at.state);
  lead(at, h(9));
  assert.deepEqual(cards(at), [d(11)]);
  lead(at, d(11), h(1), d(13));
  assert.deepEqual(at.turn, [1], 'it beats the ace');
  at.state = second;
  lead(at, d(9));
  assert.deepEqual(cards(at), [d(10)]);
  assert.match(at.refused({ card: d(11) }), /suit that was led/);
});

test('the left bower that is led asks for trumps, and only the right one and the joker beat it', () => {
  const at = dealt([[d(11), c(9)], [h(9), d(1)], [h(11), h(1)], [JOKER, c(10)]], s(9), { joker: true });
  Object.assign(at.state, { phase: 'play', trump: HEARTS, maker: 0, turn: 0 });
  lead(at, d(11));
  assert.equal(at.state.trick!.led, HEARTS);
  assert.deepEqual(cards(at), [h(9)]);
  lead(at, h(9), h(11));
  assert.deepEqual(cards(at), [JOKER], 'the joker is a trump and has to follow');
  lead(at, JOKER);
  assert.deepEqual(at.turn, [3]);
  const right = dealt([[d(11)], [h(9)], [h(11)], [h(1)]], s(9));
  Object.assign(right.state, { phase: 'play', trump: HEARTS, maker: 0, turn: 0 });
  lead(right, d(11), h(9), h(11), h(1));
  assert.deepEqual(right.state.tricks, [0, 0, 1, 0]);
});

test('a joker turned up: the dealer names its suit before seeing any card', () => {
  const at = dealt(HANDS, JOKER, { joker: true });
  assert.deepEqual(at.turn, [3]);
  assert.deepEqual(at.view(3).hand, []);
  assert.equal(at.view(0).hand.length, 5);
  assert.deepEqual(at.moves(), [{ up: 0 }, { up: 1 }, { up: 2 }, { up: 3 }]);
  at.play({ up: SPADES });
  assert.equal(at.view(3).hand.length, 5);
  assert.deepEqual(at.turn, [0]);
  at.play({ trump: SPADES });
  assert.ok(at.state.hands[3]!.includes(JOKER));
  at.play({ give: [c(13)] });
  assert.equal(at.state.trump, SPADES);
});

test('going alone: the partner has no cards, and tricks are of three', () => {
  const at = dealt(HANDS, h(10)).play({ trump: HEARTS, alone: true }).play({ give: [c(13)] });
  assert.deepEqual(at.state.hands.map((hand) => hand.length), [5, 5, 0, 5]);
  lead(at, h(11), h(9));
  assert.deepEqual(at.turn, [3]);
  lead(at, h(10));
  assert.deepEqual(at.state.tricks, [1, 0, 0, 0]);
  // The seat that would lead sits out: the next one does.
  const over = dealt(HANDS, h(10)).play(PASS).play(PASS).play({ trump: HEARTS, alone: true }, 2);
  assert.equal(over.state.hands[0]!.length, 0);
  over.play({ give: [c(13)] });
  assert.deepEqual(over.turn, [1]);
  // The dealer sits out: nobody takes the card.
  const none = dealt(HANDS, h(10)).play(PASS).play({ trump: HEARTS, alone: true });
  assert.equal(none.state.phase, 'play');
  assert.equal(none.state.hands[3]!.length, 0);
  assert.deepEqual(none.turn, [0]);
  assert.deepEqual(dealt(HANDS, h(10), { alone: false }).moves(), [PASS, { trump: HEARTS }]);
});

test('points: made, a march, alone, euchred', () => {
  assert.deepEqual(last([1, 1, 1, 1]).state.scores, [1, 0, 1, 0], 'three tricks');
  assert.deepEqual(last([2, 1, 1, 0]).state.scores, [1, 0, 1, 0], 'four');
  assert.deepEqual(last([3, 0, 1, 0]).state.scores, [2, 0, 2, 0], 'all five');
  assert.deepEqual(last([4, 0, 0, 0], { alone: true }).state.scores, [4, 0, 4, 0]);
  assert.deepEqual(last([3, 1, 0, 0], { alone: true }).state.scores, [1, 0, 1, 0]);
  assert.deepEqual(last([1, 2, 0, 1]).state.scores, [0, 2, 0, 2], 'euchred');
  assert.deepEqual(last([1, 2, 0, 1], { alone: true }).state.scores, [0, 2, 0, 2], 'euchred alone');
  assert.deepEqual(last([1, 1, 1, 1], { maker: 1 }).state.scores, [2, 0, 2, 0], 'the other side is euchred');
});

test('it ends at the target: 5, 10 or 11', () => {
  assert.deepEqual(last([1, 1, 1, 1], { scores: [9, 9, 9, 9] }).over, { winners: [0, 2], reason: 'Played to 10 points', scores: [10, 9, 10, 9] });
  assert.deepEqual(last([1, 2, 0, 1], { scores: [9, 8, 9, 8] }).over!.winners, [1, 3]);
  assert.equal(last([1, 1, 1, 1], { scores: [8, 9, 8, 9] }).over, null);
  assert.equal(last([1, 1, 1, 1], { scores: [9, 9, 9, 9], options: { target: 11 } }).over, null);
  assert.deepEqual(last([4, 0, 0, 0], { alone: true, scores: [8, 9, 8, 9], options: { target: 11 } }).over!.scores, [12, 9, 12, 9]);
  assert.deepEqual(last([3, 0, 1, 0], { scores: [3, 0, 3, 0], options: { target: 5 } }).over!.winners, [0, 2]);
});

/** What the computer player does with the turn. */
const does = (at: At, level: 1 | 2 | 3) => game.bot(at.view(at.turn[0]!), { seat: at.turn[0]!, level, options: at.options as never, moves: at.moves(), rng: at.ctx().rng });

test('the computer player: makes trump with a strong hand, passes a weak one, goes alone with all of them', () => {
  for (const level of [2, 3] as const) {
    assert.deepEqual(does(dealt([[h(11), d(11), h(1), c(1), c(9)], [], [], []].map((hand, n) => (n ? HANDS[n]!.filter((card) => ![d(11), c(1)].includes(card)).concat([s(9), s(10)]).slice(0, 5) : hand)), h(10)), level)!.trump, HEARTS);
    assert.deepEqual(does(dealt([[c(9), c(10), d(9), s(9), s(10)], ...HANDS.slice(1)], h(1)), level), PASS);
    assert.deepEqual(does(dealt([[h(11), d(11), h(1), h(13), c(1)], [h(9), c(9), c(10), s(9), s(10)], [d(9), d(10), c(12), s(13), s(12)], [h(12), d(1), c(13), s(1), s(11)]], h(10)), level), { trump: HEARTS, alone: true });
  }
});

test('the computer player: the maker leads trump, and nobody trumps a trick their partner has', () => {
  for (const level of [2, 3] as const) {
    const at = dealt([[h(11), h(1), h(13), c(9), s(9)], [h(9), c(12), c(10), s(12), s(10)], [d(9), d(10), d(12), s(13), c(1)], [h(12), d(1), c(13), s(1), s(11)]], h(10));
    Object.assign(at.state, { phase: 'play', trump: HEARTS, maker: 0, turn: 0 });
    // Hard may see another way to the same three tricks.
    if (level === 2) assert.equal(does(at, level)!.card, h(11));
    const ours = dealt([[c(1), s(9)], [c(9), s(10)], [h(9), d(9)], [c(12), d(10)]], h(10));
    Object.assign(ours.state, { phase: 'play', trump: HEARTS, maker: 0, turn: 0 });
    lead(ours, c(1), c(9));
    // Every other trump is gone, so the ace is safe.
    ours.state.piles[0] = [h(11), h(1), h(13), h(12), d(11), h(10), c(10), c(13), c(11)];
    ours.state.rest = ours.state.rest.filter((card) => !ours.state.piles[0]!.includes(card));
    ours.state.sure = [];
    assert.equal(does(ours, level)!.card, d(9));
  }
});

test('a better computer player wins more games', () => {
  const won = (levels: [1 | 2 | 3, 1 | 2 | 3], games: number) => {
    let wins = 0;
    for (let seed = 1; seed <= games; seed++) {
      const at = start(game, { target: 5 }, { seats: 4, seed });
      while (!at.over) at.play(does(at, levels[at.turn[0]! % 2]!)!);
      if (at.over.winners.includes(0)) wins++;
    }
    return wins;
  };
  assert.ok(won([2, 1], 60) > 32);
});

test('a table: nobody sees a hand, and the next deal waits until all have read the score', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 4 }).must(2, 'sit').must(3, 'sit').must(4, 'sit');
  assert.equal(table.view(2).game.hands, null);
  const luck = start(game, {}, { seats: 4 }).ctx().rng;
  const phase = () => table.view(1).game.phase;
  for (let n = 0; n < 400 && phase() !== 'count'; n++) {
    for (const who of [1, 2, 3, 4]) {
      const { yourTurn, moves } = table.view(who);
      if (yourTurn && phase() !== 'count') table.must(who, 'move', { move: luck.pick(moves!) });
    }
  }
  for (const who of [1, 2, 3, 4]) {
    assert.equal(phase(), 'count');
    table.must(who, 'move', { move: { go: true } });
  }
  assert.notEqual(phase(), 'count');
});
