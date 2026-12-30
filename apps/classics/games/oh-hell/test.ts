import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, CLUBS, copy, DIAMONDS, HEARTS, SPADES, suit, type Card } from '../../kit/rules/index.ts';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { game, type Move, type State } from './rules.ts';

testGame(game, import.meta.url, { longest: 6000 });

/** Cards by the number on them: 1 is an ace, 11 a jack, 12 a queen, 13 a king. */
const of = (suitOf: number) => (number: number): Card => cardOf(suitOf, number - 1);
const c = of(CLUBS), d = of(DIAMONDS), h = of(HEARTS), s = of(SPADES);
type At = Trial<State, Move>;
type Options = Record<string, number | string | boolean>;
const bids = (at: At) => at.moves().map((move) => move.bid);
const cards = (at: At) => at.moves().map((move) => move.card);

/** On to a later hand of the river, as if the ones before had been played. */
function hand(no: number, options: Options = {}, seats = 4): At {
  const at: At = start(game, options, { seats });
  for (let k = 0; k < no; k++) {
    Object.assign(at.state, { phase: 'count', ready: [], sheet: [...at.state.sheet, Array(seats).fill(0)] });
    at.play({ go: 'all' }, 0);
  }
  return at;
}
/** These cards, with spades as trump, and seat 0 to lead; `said` are the bids, and `took` the tricks before. */
function set(hands: Card[][], said: number[], { options = {}, took = said.map(() => 0), trump = SPADES as number }: { options?: Options; took?: number[]; trump?: number } = {}): At {
  const at = hand(took.reduce((a, b) => a + b, 0) + hands[0]!.length - 1, options, hands.length);
  Object.assign(at.state, copy({ phase: 'play', turn: 0, hands, bids: said, tricks: took, trump, turned: -1, sure: [], trick: null }));
  return at;
}
const play = (at: At, ...list: Card[]) => list.forEach((card) => at.play({ card }));

test('the river: a card more in each hand and then one fewer, and one always stays over', () => {
  const river = (options: Options, seats: number) => start(game, options, { seats }).state.own.river;
  assert.deepEqual(river({}, 4), [1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1]);
  assert.deepEqual(river({ rounds: 'up', most: 5 }, 4), [1, 2, 3, 4, 5]);
  assert.deepEqual(river({ rounds: 'down' }, 7), [7, 6, 5, 4, 3, 2, 1]);
  assert.deepEqual([3, 4, 5, 6, 7].map((seats) => Math.max(...river({ most: 10 }, seats))), [10, 10, 10, 8, 7]);
  for (const seats of [3, 7]) {
    for (let no = 0; no < 13; no++) {
      const at = hand(no, {}, seats);
      assert.deepEqual(at.state.hands.map((cards) => cards.length), Array(seats).fill(at.state.own.river[no]));
      assert.ok(at.state.rest.length > 0);
    }
  }
});

test('the card turned up says what is trump, and nobody holds it', () => {
  const at = hand(4);
  const { turned, trump, hands, rest } = at.state;
  assert.equal(trump, suit(turned));
  assert.ok(rest.includes(turned) && !hands.flat().includes(turned));
  for (const seat of [0, null]) assert.equal(at.view(seat).turned, turned);
  const none = hand(4, { trump: 'none' });
  assert.deepEqual([none.state.turned, none.state.trump], [-1, -1]);
});

test('bids go round from the seat after the dealer, one each, and that seat leads', () => {
  const at = hand(2);
  assert.equal(at.state.dealer, 1);
  for (const seat of [2, 3, 0]) {
    assert.deepEqual(at.turn, [seat]);
    assert.deepEqual(bids(at), [0, 1, 2, 3]);
    at.refused({ bid: 4 });
    at.refused({ bid: -1 });
    at.refused({ card: at.state.hands[seat]![0]! });
    at.play({ bid: 0 });
  }
  assert.deepEqual([at.turn, at.state.phase], [[1], 'bid']);
  at.play({ bid: 1 });
  assert.deepEqual([at.turn, at.state.phase, at.state.bids], [[2], 'play', [0, 1, 0, 0]]);
  at.refused({ bid: 2 });
});

test('the hook: the dealer may not make the bids add up to the tricks', () => {
  const at = hand(4);
  for (const bid of [1, 2, 0]) at.play({ bid });
  assert.deepEqual(at.turn, [at.state.dealer]);
  assert.deepEqual(bids(at), [0, 1, 3, 4, 5], 'three are bid, so not two of five');
  at.refused({ bid: 2 });
  const over = hand(4);
  for (const bid of [3, 3, 0]) over.play({ bid });
  assert.deepEqual(bids(over), [0, 1, 2, 3, 4, 5], 'too many are bid already');
  const all = hand(0);
  for (const bid of [1, 0, 0]) all.play({ bid });
  assert.deepEqual(bids(all), [1], 'there is always a bid left');
  const free = hand(4, { hook: false });
  for (const bid of [1, 2, 0]) free.play({ bid });
  assert.deepEqual(bids(free), [0, 1, 2, 3, 4, 5]);
});

test('follow suit; a trump beats the rest; without trump the suit that was led wins', () => {
  const hands = [[d(5), c(2)], [d(9), s(2)], [s(3), h(1)], [d(1), h(2)]];
  const at = set(hands, [0, 0, 1, 1]);
  play(at, d(5));
  assert.deepEqual(cards(at), [d(9)]);
  play(at, d(9));
  assert.deepEqual(cards(at), [s(3), h(1)], 'nothing to follow with: any card');
  play(at, s(3), d(1));
  assert.deepEqual([at.state.trick!.won, at.turn], [2, [2]]);
  const plain = set(hands, [0, 0, 1, 1], { options: { trump: 'none' }, trump: -1 });
  play(plain, d(5), d(9), s(3), d(1));
  assert.equal(plain.state.trick!.won, 3);
});

/** The score of a last trick that seat 0 takes: bids, and what was taken before it. */
function counted(said: number[], took: number[], options: Options = {}): number[] {
  const at = set([[c(9)], [c(3)], [c(4)], [c(5)]], said, { took, options });
  play(at, c(9), c(3), c(4), c(5));
  assert.equal(at.state.phase, 'count');
  return at.state.sheet.at(-1)!;
}
test('points: for exactly what you bid, and nothing for more or fewer', () => {
  assert.deepEqual(counted([3, 1, 0, 2], [2, 0, 0, 1]), [13, 0, 10, 0]);
  assert.deepEqual(counted([2, 1, 0, 1], [2, 0, 0, 1]), [0, 0, 10, 11]);
  assert.deepEqual(counted([3, 1, 0, 1], [2, 0, 0, 1], { made: 'five' }), [8, 0, 5, 6]);
  assert.deepEqual(counted([3, 1, 0, 1], [2, 0, 0, 1], { made: 'squares' }), [19, 0, 10, 11]);
  assert.deepEqual(counted([1, 2, 0, 1], [2, 0, 0, 1], { miss: 'minus' }), [-10, -10, 10, 11]);
  assert.deepEqual(counted([1, 2, 0, 3], [2, 0, 0, 1], { miss: 'tricks' }), [3, 0, 10, 1]);
});

test('who was right is kept for every hand, and one trick too many is told', () => {
  const at = set([[c(9)], [c(3)], [c(4)], [c(5)]], [0, 0, 1, 0]);
  play(at, c(9), c(3), c(4), c(5));
  assert.deepEqual(at.state.own.right, [[1, 3]]);
  assert.deepEqual(at.notes.filter((note) => note.kind === 'bust').map((note) => note.data), [{ seat: 0 }]);
  at.play({ go: 'all' }, 0);
  assert.deepEqual(at.state.own.right, [[1, 3]]);
});

test('the most points after the last hand win; the same number share it', () => {
  const last = (scores: number[]) => {
    const at = hand(4, { rounds: 'up', most: 5 });
    Object.assign(at.state, copy({ phase: 'play', turn: 0, hands: [[c(9)], [c(3)], [c(4)], [c(5)]], bids: [1, 0, 0, 0], tricks: [0, 2, 2, 0], trump: -1, trick: null, scores }));
    assert.equal(at.over, null);
    play(at, c(9), c(3), c(4), c(5));
    return at.over;
  };
  assert.deepEqual(last([40, 50, 20, 50]), { winners: [3], reason: '5 hands played', scores: [51, 50, 20, 60] });
  assert.deepEqual(last([49, 60, 20, 50]), { winners: [0, 1, 3], reason: '5 hands played', scores: [60, 60, 20, 60] });
  assert.equal(hand(3, { rounds: 'up', most: 5 }).over, null);
});

const does = (at: At, level: 2 | 3) => game.bot(at.view(at.turn[0]!), { seat: at.turn[0]!, level, options: at.options as never, moves: at.moves(), rng: at.ctx().rng });

test('the computer player bids what its cards are good for, and minds the hook', () => {
  for (const level of [2, 3] as const) {
    const deal = (mine: Card[], turned: Card) => {
      const at = hand(mine.length - 1);
      const rest = Array.from({ length: 52 }, (_, card) => card).filter((card) => !mine.includes(card) && card !== turned);
      const { state } = at;
      state.hands = state.hands.map((_, seat) => (seat === state.turn ? [...mine] : rest.splice(0, mine.length)));
      Object.assign(state, { rest: [...rest, turned], turned, trump: suit(turned), sure: [{ card: turned, seat: -1, by: -1 }] });
      return at;
    };
    assert.equal(does(deal([s(1)], s(4)), level)!.bid, 1);
    assert.equal(does(deal([c(2)], s(4)), level)!.bid, 0);
    assert.ok(does(deal([s(1), s(13), s(12), h(1), d(1)], s(4)), level)!.bid! >= 4);
    assert.ok(does(deal([c(2), d(3), h(2), h(4), c(5)], s(4)), level)!.bid! <= 1);
  }
});

test('the computer player takes what it needs, and no more', () => {
  for (const level of [2, 3] as const) {
    const lead = set([[c(9), h(3)], [c(3), d(2)], [c(4), d(3)], [c(12), c(2)]], [1, 0, 0, 1]);
    lead.state.turn = 1;
    play(lead, c(3), c(4));
    assert.deepEqual(does(lead, level), { card: c(12) }, 'it wants this trick');
    lead.state.bids[3] = 0;
    assert.deepEqual(does(lead, level), { card: c(2) }, 'it does not want it');
    const dump = set([[c(9), h(3)], [d(2), d(1)], [c(4), d(3)], [c(12), c(2)]], [1, 0, 0, 1]);
    play(dump, c(9));
    assert.deepEqual(does(dump, level), { card: d(1) }, 'the ace goes while it can do no harm');
  }
});

test('a table: hands stay hidden, bids are open, and the next hand waits for everyone', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 3, options: { rounds: 'up', most: 5 } }).must(2, 'sit').must(3, 'sit');
  table.must(1, 'move', { move: { bid: 1 } });
  const seen = table.view(2);
  assert.deepEqual(seen.game.bids, [1, null, null]);
  assert.deepEqual([seen.game.hand.length, seen.game.hands, seen.game.counts], [1, null, [1, 1, 1]]);
  table.must(2, 'move', { move: { bid: 0 } }).must(3, 'move', { move: { bid: 1 } });
  for (const who of [1, 2, 3]) table.must(who, 'move', { move: table.view(who).moves![0] });
  assert.equal(table.view(1).game.phase, 'count');
  for (const who of [2, 1]) table.must(who, 'move', { move: { go: true } });
  assert.equal(table.view(1).game.phase, 'count');
  table.must(3, 'move', { move: { go: true } });
  assert.deepEqual([table.view(1).game.no, table.view(1).game.hand.length, table.view(2).yourTurn], [1, 2, true]);
});
