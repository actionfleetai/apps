import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, rank, type Card } from '../../kit/rules/index.ts';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { booksOf, game, type Move, type State, type View } from './rules.ts';

testGame(game, import.meta.url, { longest: 6000, beats: 6 });

/** Cards by the number on them: 1 is an ace, 13 a king. */
const of = (suit: number) => (number: number): Card => cardOf(suit, number - 1);
const c = of(0), d = of(1), h = of(2), s = of(3);
/** The rank as a move names it. */
const r = (number: number) => number - 1;
const sorted = (cards: Card[]) => [...cards].sort((a, b) => a - b);

/** A table as it is wanted: these hands, and this pond, its last card on top. The rest is laid down by nobody. */
function set(options: Record<string, number | string | boolean>, hands: Card[][], stock: Card[] = [c(12), c(13)]): Trial<State, Move> {
  const at = start(game, options, { seats: hands.length });
  Object.assign(at.state, { hands, stock, known: [], own: { books: [], last: null, fished: null, has: hands.map(() => Array(13).fill(0)), none: [], quiet: 0, end: '' } });
  return at;
}
const books = (at: Trial<State, Move>, seat: number) => booksOf(at.state, seat).map((book) => book.rank);

test('the deal: seven each for two or three, five for more, and always some left in the pond', () => {
  for (let seed = 1; seed < 40; seed++) {
    for (const seats of [2, 3, 4, 6]) {
      const { hands, stock, own } = start(game, {}, { seats, seed }).state as State;
      const each = seats <= 3 ? 7 : 5;
      hands.forEach((hand, seat) => assert.equal(hand.length + own.books.filter((book) => book.by === seat).length * 4, each));
      assert.equal(new Set([...hands.flat(), ...stock, ...own.books.flatMap((book) => book.cards)]).size, 52);
    }
    const short = start(game, { ranks: 7, set: 2 }, { seats: 3, seed }).state as State;
    assert.ok(short.hands.every((hand) => hand.length > 0), 'a hand that was all pairs is filled again');
    assert.ok(short.hands.flat().every((card) => rank(card) < 7));
  }
});

test('the pack says how many can play', () => {
  const most = (options: object) => (game.seats as (o: any) => [number, number])({ ...start(game).options, ...options })[1];
  assert.deepEqual([most({}), most({ cards: 7 }), most({ ranks: 10 }), most({ ranks: 10, cards: 7 }), most({ ranks: 7 }), most({ ranks: 7, cards: 7 })], [6, 6, 6, 4, 4, 3]);
});

test('ask for a rank you hold: you get all of them, and go again', () => {
  const at = set({}, [[c(7), c(9)], [d(7), h(7), h(2)], [s(9), s(3)]]);
  assert.deepEqual(at.moves(), [{ ask: r(7), of: 1 }, { ask: r(7), of: 2 }, { ask: r(9), of: 1 }, { ask: r(9), of: 2 }]);
  assert.match(at.refused({ ask: r(2), of: 1 }), /rank that you hold/);
  assert.match(at.refused({ ask: r(7), of: 0 }), /another player/);
  assert.match(at.refused({ ask: r(7), of: 5 }), /one player/);
  assert.match(at.refused({ ask: r(7), of: 1, suit: 1 }), /whole rank/);
  at.play({ ask: r(7), of: 1 });
  assert.deepEqual(sorted(at.state.hands[0]!), sorted([c(7), c(9), d(7), h(7)]));
  assert.deepEqual(at.state.hands[1], [h(2)]);
  assert.deepEqual(at.turn, [0]);
  assert.deepEqual(at.state.own.last!.got, [d(7), h(7)]);
});

test('go fish: draw one, and the next player has a turn', () => {
  const at = set({}, [[c(7)], [h(2)], [s(9)]], [c(12), c(13)]);
  at.play({ ask: r(7), of: 2 });
  assert.deepEqual(sorted(at.state.hands[0]!), [c(7), c(13)]);
  assert.deepEqual(at.turn, [1]);
  assert.equal(at.state.own.last!.fished, true);
  assert.deepEqual((at.view(0) as View).own.fished, { by: 0, card: c(13) });
  assert.equal((at.view(1) as View).own.fished, null, 'only the one who fished it sees it');
  assert.equal((at.view(null) as View).own.fished, null);
});

test('fishing what you asked for: show it and go again, unless that is off', () => {
  const at = set({}, [[c(7)], [h(2)], [s(9)]], [c(12), d(7)]);
  at.play({ ask: r(7), of: 1 });
  assert.deepEqual(at.turn, [0]);
  assert.equal(at.state.own.last!.wish, d(7));
  assert.ok((at.view(2) as View).hands[0]!.includes(d(7)), 'everyone saw it');
  const off = set({ again: false }, [[c(7)], [h(2)], [s(9)]], [c(12), d(7)]);
  off.play({ ask: r(7), of: 1 });
  assert.deepEqual([off.turn, off.state.own.last!.wish], [[1], null]);
  assert.ok(!(off.view(2) as View).hands[0]!.includes(d(7)));
  assert.equal(game.say(set({ again: false }, [[c(7)], [h(2)]], [d(7)]).state, 0, { ask: r(7), of: 1 }), 'Sevens: go fish', 'nor is it said');
});

test('after a miss it may be the turn of whoever was asked', () => {
  const at = set({ next: 'asked' }, [[c(7)], [h(2)], [s(9)]]);
  at.play({ ask: r(7), of: 2 });
  assert.deepEqual(at.turn, [2]);
});

test('four of a kind is a book, at once, whether asked for, fished or dealt', () => {
  const at = set({}, [[c(7), d(7), c(9)], [h(7), s(7), h(2)], [d(9), h(9), s(9), s(3)]], [c(2)]);
  at.play({ ask: r(7), of: 1 });
  assert.deepEqual(books(at, 0), [r(7)]);
  assert.deepEqual(at.turn, [0]);
  at.play({ ask: r(9), of: 2 });
  assert.deepEqual(books(at, 0), [r(7), r(9)]);
  assert.deepEqual(at.state.hands[0], [c(2)], 'out of cards: a new one from the pond');
  assert.deepEqual(at.state.own.last!.drew, [0]);
  assert.deepEqual(at.turn, [0], 'and it is still their turn');
  const fished = set({ again: false }, [[c(7), d(7), s(7), c(9)], [h(2)]], [h(7)]);
  fished.play({ ask: r(9), of: 1 });
  assert.deepEqual(books(fished, 0), [r(7)]);
});

test('pairs: two of a kind, and with three you keep one', () => {
  const at = set({ set: 2 }, [[c(7), c(9)], [d(7), h(2)], [s(7), h(5)]]);
  at.play({ ask: r(7), of: 1 });
  assert.deepEqual(books(at, 0), [r(7)]);
  assert.deepEqual(at.state.hands[0], [c(9)]);
  for (let seed = 1; seed < 30; seed++) {
    const { hands } = start(game, { set: 2 }, { seats: 3, seed }).state as State;
    for (const hand of hands) assert.equal(new Set(hand.map(rank)).size, hand.length, 'no pair stays in a hand');
  }
});

test('one exact card: only that one, of a rank you hold, and not one you have or that is laid down', () => {
  const at = set({ ask: 'card' }, [[c(7), c(9)], [d(7), h(7)], [s(9), s(3)]]);
  assert.equal(at.moves().length, 12);
  assert.match(at.refused({ ask: r(7), of: 1 }), /suit/);
  assert.match(at.refused({ ask: r(7), of: 1, suit: 0 }), /cannot ask/);
  at.play({ ask: r(7), of: 1, suit: 2 });
  assert.deepEqual(at.state.hands[1], [d(7)]);
  assert.deepEqual(at.turn, [0]);
  at.play({ ask: r(7), of: 1, suit: 3 });
  assert.deepEqual(at.turn, [1], 'another seven does not do');
  assert.equal(at.state.hands[1]!.length, 1);
  const lucky = set({ ask: 'card' }, [[c(7)], [d(7)], [s(9)]], [d(13), h(7)]);
  lucky.play({ ask: r(7), of: 1, suit: 3 });
  assert.deepEqual(lucky.turn, [1], 'nor from the pond');
  const pair = set({ ask: 'card', set: 2 }, [[c(7)], [h(7), h(2)], [s(9)]]);
  pair.state.own.books.push({ by: 2, rank: r(7), cards: [d(7), s(7)] });
  assert.deepEqual([...new Set(pair.moves().map((move) => move.suit))], [2]);
});

test('whoever gives their last card draws at once, one or five', () => {
  const at = set({}, [[c(7)], [d(7)], [s(9)]], [c(2), c(3)]);
  at.play({ ask: r(7), of: 1 });
  assert.deepEqual(at.state.hands[1], [c(3)]);
  const five = set({ fill: 5 }, [[c(7)], [d(7)], [s(9)]], [c(2), c(3), c(4), c(5), c(6), c(8)]);
  five.play({ ask: r(7), of: 1 });
  assert.equal(five.state.hands[1]!.length, 5);
});

test('with an empty pond a miss is only a miss, and whoever has no cards is out', () => {
  const at = set({}, [[c(7), c(9)], [d(7)], [s(9)]], []);
  at.play({ ask: r(7), of: 1 });
  assert.deepEqual(at.state.out, [1]);
  assert.match(at.refused({ ask: r(7), of: 1 }), /no cards left/);
  at.play({ ask: r(7), of: 2 });
  assert.equal(at.state.own.last!.fished, false);
  assert.deepEqual(at.turn, [2], 'over the seat that is out');
  assert.equal(game.say(at.state, 2, { ask: r(9), of: 0 }), 'Nines: got 1');
});

/** Books that are down already: these ranks, for one seat. */
const down = (at: Trial<State, Move>, by: number, numbers: number[]) => at.state.own.books.push(...numbers.map((number) => ({ by, rank: r(number), cards: [c(number), d(number), h(number), s(number)] })));

test('it ends when all books are down, and the most win', () => {
  const at = set({}, [[c(7), d(7)], [h(7), s(7)], []], []);
  down(at, 0, [1, 2, 3, 4]);
  down(at, 1, [5, 6, 8, 9, 10]);
  down(at, 2, [11, 12, 13]);
  at.play({ ask: r(7), of: 1 });
  assert.deepEqual(at.over, { winners: [0, 1], reason: 'All books are down', scores: [5, 5, 3] });
});

test('as many books for everyone is a draw', () => {
  const at = set({ ranks: 10 }, [[c(7), d(7)], [h(7), s(7)]], []);
  down(at, 0, [1, 2, 3, 4]);
  down(at, 1, [5, 6, 8, 9, 10]);
  at.play({ ask: r(7), of: 1 });
  assert.deepEqual(at.over, { winners: [], reason: 'All books are down', scores: [5, 5] });
});

test('it can end with the first empty hand, also of whoever gave the last card', () => {
  const at = set({ end: 'first' }, [[c(7), c(9)], [d(7)], [s(9), s(1)]]);
  down(at, 2, [4]);
  at.play({ ask: r(7), of: 1 });
  assert.deepEqual(at.over, { winners: [2], reason: 'One hand is empty', scores: [0, 0, 1] });
});

test('nothing caught for 20 questions each: it stops', () => {
  const at = set({}, [[c(7), d(7)], [c(9), d(9)], [h(7), s(7), h(9), s(9)]], []);
  down(at, 1, [1]);
  for (let n = 0; n < 60; n++) {
    assert.equal(at.over, null);
    // The third gives each question away: nobody ever asks the right one.
    at.play(at.turn[0] === 0 ? { ask: r(7), of: 1 } : at.turn[0] === 1 ? { ask: r(9), of: 0 } : { ask: at.state.turns % 2 ? r(7) : r(9), of: at.state.turns % 2 ? 1 : 0 });
  }
  assert.deepEqual(at.over, { winners: [1], reason: 'No new book for a long time', scores: [0, 1, 0] });
});

test('what everyone knows: who asked, who gave, and who had none', () => {
  const at = set({}, [[c(7), c(2)], [d(7), h(7), h(5)], [s(9), h(9)]], [c(12), d(12), c(13)]);
  at.play({ ask: r(7), of: 1 });
  assert.deepEqual([at.state.own.has[0]![r(7)], at.state.own.has[1]![r(7)]], [3, 0]);
  at.play({ ask: r(2), of: 2 });
  assert.equal(at.state.own.has[0]![r(2)], 1);
  at.play({ ask: r(5), of: 2 });
  assert.deepEqual(at.state.own.none.map(({ seat, what, since }) => [seat, what, since]), [[1, r(7), 1], [2, r(2), 0], [2, r(5), 0]], 'the second has fished since');
});

test('the computer player remembers at hard, and asks whoever must have it', () => {
  const at = set({}, [[c(7), c(2)], [d(7), h(5)], [s(9), h(9), s(4), s(5), s(6), s(8)]], [c(12), d(12), c(13), d(13)]);
  at.state.turn = 1;
  at.play({ ask: r(7), of: 2 }).play({ ask: r(9), of: 1 });
  const ask = (level: 1 | 2 | 3, seed: number) => game.bot(at.view(0), { seat: 0, level, options: at.options as never, moves: at.moves(), rng: start(game, {}, { seats: 2, seed }).ctx().rng })!;
  for (let seed = 1; seed < 20; seed++) assert.deepEqual(ask(3, seed), { ask: r(7), of: 1 });
  assert.ok(Array.from({ length: 30 }, (_, seed) => ask(1, seed)).some((move) => move.of !== 1), 'easy asks anyone');
});

test('at hard one exact card that was handed over in sight is asked back', () => {
  const at = set({ ask: 'card' }, [[c(7), h(7)], [d(7), h(3)], [s(9), h(9), s(4)]], [c(12), d(12), c(13), d(13)]);
  at.state.turn = 1;
  at.play({ ask: r(7), of: 0, suit: 2 }).play({ ask: r(3), of: 0, suit: 0 }).play({ ask: r(9), of: 1, suit: 0 });
  const move = game.bot(at.view(0), { seat: 0, level: 3, options: at.options as never, moves: at.moves(), rng: at.ctx().rng })!;
  assert.equal(move.of, 1);
  assert.ok([1, 2].includes(move.suit!));
});

test('at hard one exact card that was just refused is not asked for again', () => {
  const at = set({ ask: 'card' }, [[c(7)], [s(7), h(3)], [d(9), h(9)]], Array.from({ length: 12 }, (_, n) => cardOf(n % 2, r(13 - (n >> 1)))));
  at.state.turn = 1;
  // They hold a seven, and it is not the seven of hearts.
  at.play({ ask: r(7), of: 2, suit: 2 }).play({ ask: r(9), of: 0, suit: 0 });
  assert.ok(at.state.own.none.some(({ seat, what }) => seat === 1 && what === h(7)), 'nobody asks for a card that they hold');
  at.play({ ask: r(7), of: 1, suit: 2 });
  at.state.turn = 0;
  at.state.hands[0] = [c(7)];
  for (let seed = 1; seed < 20; seed++) {
    const move = game.bot(at.view(0), { seat: 0, level: 3, options: at.options as never, moves: at.moves(), rng: start(game, {}, { seats: 2, seed }).ctx().rng })!;
    assert.equal(move.of, 1);
    assert.notEqual(move.suit, 2);
  }
});

test('hard beats medium, also with two players', () => {
  const games = 400;
  let won = 0;
  for (let seed = 1; seed <= games; seed++) {
    const at = start(game, {}, { seats: 2, seed }) as Trial<State, Move>;
    const { rng } = start(game, {}, { seats: 2, seed: seed + games }).ctx();
    while (!at.over) {
      const seat = at.turn[0]!;
      at.play(game.bot(at.view(seat), { seat, level: seat === seed % 2 ? 3 : 2, options: at.options as never, moves: at.moves(), rng })!);
    }
    won += Number(at.over.winners.includes(seed % 2));
  }
  assert.ok(won > games * 0.55, `it won ${won} of ${games}`);
});

test('at a table nothing is taken back: what was said was heard', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 3, bots: 2 });
  assert.equal(table.view(1).game.hand.length, 7);
  table.must(1, 'move', { move: table.view(1).moves![0] });
  assert.equal(table.send(1, 'undo').ok, false);
  assert.equal(table.view(2).game.hand.length, 0);
});
