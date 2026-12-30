import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, CLUBS, copy, DIAMONDS, HEARTS, SPADES, type Card } from '../../kit/rules/index.ts';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { game, type Mark, type Move, type State } from './rules.ts';

testGame(game, import.meta.url, { longest: 6000 });

/** Cards by the number on them: 1 is an ace, 11 a jack, 12 a queen, 13 a king. */
const of = (suit: number) => (number: number): Card => cardOf(suit, number - 1);
const c = of(CLUBS), d = of(DIAMONDS), h = of(HEARTS), s = of(SPADES);
const RED = 52, BLACK = 53, PASS = -1;
type At = Trial<State, Move>;
type Options = Record<string, number | string | boolean>;
const cards = (at: At) => at.moves().map((move) => move.card!);
const bids = (at: At) => at.moves().map((move) => move.bid!);
const lay = (at: At, ...list: Card[]) => list.forEach((card) => at.play({ card }));

/** A table where seat 0 won the bid, and nothing has been led. */
function set(hands: Card[][], { options = {}, bid = 2, scores }: { options?: Options; bid?: number; scores?: number[] } = {}): At {
  const at = start(game, options, { seats: hands.length });
  Object.assign(at.state, { phase: 'play', hands: copy(hands), turn: 0, maker: 0, bids: hands.map((_, seat) => (seat ? PASS : bid)) });
  if (scores) at.state.scores = scores;
  return at;
}
/** Plays a hand out, card by card as they are given: whoever is in turn plays the next. */
function hand(rows: Card[][], more: Parameters<typeof set>[1] = {}): State {
  const seats = rows[0]!.length;
  // Each row is a trick, in the order of the seats: they hold just these cards.
  const at = set(Array.from({ length: seats }, (_, seat) => rows.map((row) => row[seat]!)), more);
  for (const row of rows) for (let k = 0; k < seats; k++) at.play({ card: row[at.turn[0]!]! });
  assert.equal(at.state.phase, 'count');
  return at.state;
}
/** Who has which point: "high" → seat. */
const who = (at: State): Record<string, number> => Object.fromEntries(at.own.marks.map((mark: Mark) => [mark.of === 'joker' ? `joker-${mark.card}` : mark.of, mark.seat]));

// ---------- bids ----------

test('six cards each, for two to seven; partners are four', () => {
  for (const seats of [2, 3, 5, 7]) {
    const at = start(game, {}, { seats });
    assert.ok(at.state.hands.every((hand) => hand.length === 6));
    assert.equal(at.state.rest.length, 52 - 6 * seats);
    assert.equal(at.view(0).rest, 52 - 6 * seats, 'how many are left is seen, and not which');
  }
  assert.ok(!new TestTable(game).send(1, 'open', { seats: 3, options: { partners: true } }).ok);
  assert.ok(!new TestTable(game).send(1, 'open', { seats: 8 }).ok);
});

test('one bid each, and more than the one before; the highest bidder leads', () => {
  const at = start(game, {}, { seats: 4 });
  assert.deepEqual(at.turn, [0], 'the seat after the dealer');
  assert.deepEqual(bids(at), [PASS, 2, 3, 4]);
  at.refused({ bid: 1 });
  at.refused({ bid: 5 });
  at.play({ bid: 2 });
  assert.deepEqual(bids(at), [PASS, 3, 4]);
  at.refused({ bid: 2 });
  at.play({ bid: 3 });
  at.play({ bid: PASS });
  assert.deepEqual(bids(at), [PASS, 4]);
  at.play({ bid: PASS });
  assert.deepEqual([at.state.phase, at.state.maker, at.turn, at.state.trump], ['play', 1, [1], -1]);
});

test('once every point is bid, nobody else is asked', () => {
  const at = start(game, {}, { seats: 5 });
  at.play({ bid: PASS });
  at.play({ bid: 4 });
  assert.deepEqual([at.state.phase, at.turn], ['play', [1]]);
  const more = start(game, { jokers: 2, off: true }, { seats: 4 });
  assert.deepEqual(bids(more), [PASS, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(bids(start(game, { jokers: 1 }, { seats: 4 })), [PASS, 2, 3, 4, 5]);
});

test('everyone passes: new cards from the next dealer', () => {
  const at = start(game, {}, { seats: 3 });
  const before = copy(at.state.hands);
  for (let k = 0; k < 3; k++) at.play({ bid: PASS });
  assert.deepEqual([at.state.phase, at.state.dealer, at.turn, at.state.sheet.length, at.state.own.again], ['bid', 0, [1], 0, true]);
  assert.notDeepEqual(at.state.hands, before);
  at.play({ bid: 2 });
  at.play({ bid: PASS });
  at.play({ bid: PASS });
  at.play(at.moves()[0]);
  assert.equal(at.state.own.again, false);
});

test('stick the dealer: when everyone else passes, the dealer must bid', () => {
  const at = start(game, { stick: true }, { seats: 3 });
  at.play({ bid: PASS });
  at.play({ bid: PASS });
  assert.deepEqual(at.turn, [at.state.dealer]);
  assert.deepEqual(bids(at), [2, 3, 4]);
  at.refused({ bid: PASS });
  const free = start(game, { stick: true }, { seats: 3 });
  free.play({ bid: 2 });
  free.play({ bid: PASS });
  assert.deepEqual(bids(free), [PASS, 3, 4], 'the dealer may pass once someone has bid');
});

// ---------- play ----------

test('the first card makes trump', () => {
  const at = set([[h(4), c(9)], [h(9), s(3)], [c(4), d(3)]]);
  assert.deepEqual(cards(at), [h(4), c(9)]);
  assert.deepEqual(at.state.own.marks, []);
  lay(at, h(4));
  assert.equal(at.state.trump, HEARTS);
  assert.deepEqual(cards(at), [h(9)], 'trump was led, and has to be followed');
});

test('follow suit or trump; without either, any card', () => {
  const at = set([[h(4), c(9)], [h(9), c(3)], [c(4), d(3), h(2)], [d(5), s(1)]]);
  Object.assign(at.state, { trump: HEARTS, hands: [[c(9)], [c(3), h(9), d(2)], [d(3), h(2)], [d(5), s(1)]] });
  at.state.own.marks = [];
  lay(at, c(9));
  assert.deepEqual(cards(at), [c(3), h(9)], 'you may trump though you could follow');
  assert.match(at.refused({ card: d(2) }), /or a trump/);
  lay(at, h(9));
  assert.deepEqual(cards(at), [d(3), h(2)]);
  lay(at, h(2));
  assert.deepEqual(cards(at), [d(5), s(1)]);
  lay(at, s(1));
  assert.equal(at.state.trick!.won, 1, 'the highest trump takes it');
});

test('a joker cannot be led to make trump; it is the lowest trump, and the first of two is higher', () => {
  const at = set([[h(4), RED], [h(2), BLACK], [c(4), d(3)]], { options: { jokers: 2 } });
  assert.deepEqual(cards(at), [h(4)]);
  assert.match(at.refused({ card: RED }), /joker cannot make trump/);
  lay(at, h(4));
  assert.deepEqual(cards(at), [h(2), BLACK], 'a joker follows trump');
  lay(at, h(2), c(4), RED, BLACK, d(3));
  assert.equal(at.state.trick!.won, 0);
  assert.deepEqual(who(at.state), { high: 0, low: 1, jack: -1, 'joker-52': 0, 'joker-53': 0, game: -1 });
  const two = set([[h(4), c(3)], [h(2), RED], [d(4), c(5)]], { options: { jokers: 1 } });
  lay(two, h(4), h(2), d(4), c(3), RED, c(5));
  assert.equal(two.state.trick!.won, 1, 'and beats every other suit');
  assert.equal(two.state.own.marks.find((mark) => mark.of === 'low')!.card, h(2), 'a joker is never low');
});

test('the off jack is trump, just under the jack', () => {
  const options = { off: true };
  const at = set([[h(10), c(2)], [d(11), d(2)], [h(11), c(3)], [d(9), c(4)]], { options });
  lay(at, h(10));
  assert.deepEqual(cards(at), [d(11)], 'the jack of diamonds follows hearts');
  lay(at, d(11));
  lay(at, h(11), d(9));
  assert.equal(at.state.trick!.won, 2);
  assert.deepEqual(who(at.state), { high: 2, low: 0, jack: 2, off: 2, game: 2 });
  const plain = set([[d(10), c(2)], [d(12), d(2)], [d(11), c(3)]], { options });
  Object.assign(plain.state, { trump: HEARTS });
  lay(plain, d(10));
  lay(plain, d(12));
  assert.deepEqual(cards(plain), [d(11), c(3)], 'it is no diamond, and need not follow one');
  lay(plain, d(11));
  assert.equal(plain.state.trick!.won, 2);
  // Without the option it is a diamond like any other.
  const none = set([[h(10), c(2)], [d(11), h(2)], [h(12), c(3)]]);
  lay(none, h(10));
  assert.deepEqual(cards(none), [h(2)]);
});

// ---------- points ----------

test('high, low, the jack and game', () => {
  const at = hand([
    [h(1), h(3), h(11), c(4)],
    [h(5), c(13), d(2), d(12)],
    [s(10), s(2), s(1), s(9)],
  ]);
  assert.deepEqual(who(at), { high: 0, low: 1, jack: 0, game: 2 });
  assert.deepEqual(at.taken, [10, 0, 14, 0]);
  assert.deepEqual(at.scores, [2, 1, 1, 0]);
});

test('low goes to whoever played it, or to whoever takes it', () => {
  const rows = [[h(1), h(3), c(9)], [d(2), d(3), d(4)]];
  assert.equal(who(hand(rows)).low, 1);
  assert.equal(who(hand(rows, { options: { low: 'taken' } })).low, 0);
});

test('the jack counts only when it was dealt, and only for whoever takes it', () => {
  const lost = hand([[h(11), h(12), h(4)], [d(2), d(3), d(4)]]);
  assert.equal(who(lost).jack, 1);
  assert.deepEqual(lost.own.marks[2], { of: 'jack', card: h(11), from: 0, seat: 1 });
  assert.deepEqual(hand([[h(9), h(12), h(4)], [d(2), d(3), d(4)]]).own.marks[2], { of: 'jack', card: h(11), from: -1, seat: -1 });
});

test('game: as many on two sides, and nobody has it', () => {
  const tie = hand([[h(1), h(3), c(9)], [s(3), s(1), s(2)]]);
  assert.deepEqual(tie.taken, [4, 4, 0]);
  assert.equal(who(tie).game, -1);
  assert.equal(who(hand([[h(5), h(3), c(9)], [d(4), d(3), s(2)]])).game, -1, 'no card that counts');
  const partners = hand([[h(5), h(3), c(10), h(2)], [d(4), d(10), d(13), d(3)]], { options: { partners: true } });
  assert.deepEqual(partners.taken, [10, 0, 13, 0]);
  assert.equal(who(partners).game, 2, 'partners add up, and it is shown with whoever has more of it');
});

test('one card can be high, low and the jack at once', () => {
  const at = hand([[h(11), c(3), c(9)], [d(4), d(3), d(2)]]);
  assert.deepEqual(who(at), { high: 0, low: 0, jack: 0, game: 0 });
  assert.deepEqual(at.scores, [4, 0, 0]);
});

test('set: the bidder loses the bid, and the others keep their points', () => {
  const rows = [[h(13), h(1), h(3)], [d(2), d(10), d(4)]];
  assert.deepEqual(hand(rows, { bid: 2 }).scores, [-2, 2, 1]);
  assert.deepEqual(hand([[h(1), h(13), h(3)], [d(2), d(4), c(4)]], { bid: 2 }).scores, [2, 0, 1], 'high and game are the two');
  assert.deepEqual(hand([[h(1), h(13), h(3)], [d(2), d(4), c(4)]], { bid: 3 }).scores, [-3, 0, 1]);
  assert.deepEqual(hand([[h(1), h(3), h(12), c(4)], [d(2), d(4), c(4), d(1)]], { bid: 4, options: { partners: true } }).scores, [-4, 1, -4, 1]);
});

// ---------- the end ----------

test('the target is reached: by one, or by the bidder first', () => {
  const rows = [[h(1), h(3), c(9)], [d(1), d(3), d(2)]];
  assert.deepEqual(hand(rows, { scores: [3, 9, 0] }) && game.over(hand(rows, { scores: [9, 3, 0] })), { winners: [0], reason: 'Played to 11 points', scores: [11, 4, 0] });
  assert.equal(game.over(hand(rows, { scores: [8, 9, 0] })), null);
  assert.deepEqual(game.over(hand(rows, { scores: [8, 10, 0] }))!.winners, [1]);
  assert.deepEqual(game.over(hand(rows, { scores: [9, 10, 0] })), { winners: [0], reason: 'More than one got to 11, and the bidder counts first', scores: [11, 11, 0] });
  assert.deepEqual(game.over(hand(rows, { scores: [5, 5, 0], options: { target: 7 } }))!.winners, [0]);
});

test('two others reach the target: high counts before low, low before the jack, the jack before game', () => {
  // Seat 0 bids 4 and is set. Seat 1 has high, seat 2 low.
  const rows = [[h(5), h(1), h(3)], [d(2), d(3), c(4)]];
  const at = game.over(hand(rows, { bid: 4, scores: [0, 10, 10] }))!;
  assert.deepEqual([at.winners, at.scores], [[1], [-4, 12, 11]]);
  assert.equal(at.reason, 'More than one got to 11, and high counts first, then the points in their order');
  // Seat 1 needs two, high and game; seat 2 one: low comes before game.
  assert.deepEqual(game.over(hand(rows, { bid: 4, scores: [0, 9, 10] }))!.winners, [2]);
  assert.deepEqual(game.over(hand(rows, { bid: 4, scores: [0, 8, 10] }))!.winners, [2]);
});

test('partners win together', () => {
  const at = hand([[h(1), h(3), h(12), c(4)], [d(1), d(4), c(4), d(2)]], { options: { partners: true }, scores: [9, 5, 9, 5] });
  assert.deepEqual(game.over(at), { winners: [0, 2], reason: 'Played to 11 points', scores: [11, 6, 11, 6] });
});

test('it ends after sixty hands, however slow, and the last one is played', () => {
  const at = start(game, {}, { seats: 3 });
  at.state.no = 59;
  at.play({ bid: PASS });
  at.play({ bid: PASS });
  assert.deepEqual(bids(at), [2, 3, 4], 'no new cards any more');
  const last = hand([[h(1), h(3), c(9)], [d(1), d(3), d(2)]], { scores: [1, 3, 3] });
  last.no = 59;
  assert.deepEqual(game.over(last), { winners: [1], reason: '60 hands dealt', scores: [3, 4, 3] });
  last.scores = [4, 4, 3];
  assert.deepEqual(game.over(last)!.winners, [0, 1]);
  last.no = 58;
  assert.equal(game.over(last), null);
});

// ---------- the computer player ----------

/** What the computer player does in the seat in turn. */
const does = (at: At, level: 2 | 3) => game.bot(at.view(at.turn[0]!), { seat: at.turn[0]!, level, options: at.options as never, moves: game.moves(at.state, at.turn[0]!), rng: at.ctx().rng })!;

test('the computer player bids on a strong suit, and passes without one', () => {
  const bid = (hand: Card[], level: 2 | 3) => {
    const at = start(game, {}, { seats: 4 });
    const rest = Array.from({ length: 52 }, (_, card) => card).filter((card) => !hand.includes(card));
    Object.assign(at.state, { hands: [hand, rest.slice(0, 6), rest.slice(6, 12), rest.slice(12, 18)], rest: rest.slice(18) });
    return does(at, level).bid!;
  };
  for (const level of [2, 3] as const) {
    assert.ok(bid([h(1), h(13), h(11), h(2), d(10), c(1)], level) >= 2);
    assert.equal(bid([h(9), d(8), c(7), s(6), d(5), c(4)], level), PASS);
  }
});

test('the computer player leads its suit from the top, saves the jack, and takes one', () => {
  for (const level of [2, 3] as const) {
    const first = set([[h(1), h(13), h(5), d(9), c(8), c(3)], [d(2), d(3), d(4), d(5), d(6), d(7)], [c(2), c(4), c(5), c(6), c(7), c(9)], [s(2), s(3), s(4), s(5), s(6), s(7)]]);
    assert.ok([h(1), h(13)].includes(does(first, level).card!));
    // The king is out; seat 1 holds the ace and may catch the jack.
    const take = set([[h(11), c(3)], [h(1), h(4)], [s(2), s(3)]]);
    take.state.trump = HEARTS;
    take.state.own.marks = [{ of: 'high', card: h(11), from: 0, seat: 0 }, { of: 'low', card: h(11), from: 0, seat: 0 }, { of: 'jack', card: h(11), from: -1, seat: -1 }, { of: 'game', card: -1, from: -1, seat: -1 }];
    lay(take, h(11));
    assert.deepEqual(does(take, level), { card: h(1) });
  }
});

test('a table: nobody sees another hand, and the next one waits until everyone has read the points', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 3 }).must(2, 'sit').must(3, 'sit');
  const seen = table.view(2).game;
  assert.deepEqual([seen.hand.length, seen.counts, seen.hands, seen.rest], [6, [6, 6, 6], null, 34]);
  const rng = start(game).ctx().rng;
  for (let n = 0; n < 60 && table.view(1).game.phase !== 'count'; n++) {
    for (const who of [1, 2, 3]) {
      const { yourTurn, moves, game: at } = table.view(who);
      // Somebody bids, so that the hand is played.
      if (yourTurn && at.phase !== 'count') table.must(who, 'move', { move: at.phase === 'bid' ? moves!.at(-1) : rng.pick(moves!) });
    }
  }
  assert.equal(table.view(1).game.sheet.length, 1);
  assert.equal(table.view(1).game.own.marks.length, 4);
  for (const who of [3, 1]) table.must(who, 'move', { move: { go: true } });
  assert.equal(table.view(1).game.phase, 'count');
  table.must(2, 'move', { move: { go: true } });
  assert.equal(table.view(1).game.phase, 'bid');
});
