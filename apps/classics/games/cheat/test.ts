import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, rank, rngOver, seeded, type Card } from '../../kit/rules/index.ts';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { claims, game, said, type Move, type State } from './rules.ts';

testGame(game, import.meta.url, {
  longest: 9000,
  anyMove: (view, rng) => (view.own.asked.length ? { trust: true } : { cards: rng.shuffle([...view.hand]).slice(0, rng.roll(view.o.most)), as: rng.pick(claims(view)) }),
});

/** Cards by the number on them: 1 is an ace, 13 a king. */
const of = (suit: number) => (number: number): Card => cardOf(suit, number - 1);
const c = of(0), d = of(1), h = of(2), s = of(3);
const low = (cards: Card[]) => [...cards].sort((a, b) => a - b);
const ACES = 0, TWOS = 1, THREES = 2, KINGS = 12;

/** A table as it is wanted: these hands, and the rank said last. Seat 0 plays. */
function set(hands: Card[][], options: Record<string, number | string | boolean> = {}, last = -1): Trial<State, Move> {
  const at = start<State, Move>(game, options, { seats: hands.length });
  Object.assign(at.state, { hands, turn: 0 });
  at.state.own.last = last;
  return at;
}
const three = () => set([[c(1), d(1), c(9), c(10)], [c(2), d(2), d(9), d(10)], [c(3), d(3), h(9), h(10)]]);
/** Lets time pass until the cards that were shown are taken up. */
const settled = (at: Trial<State, Move>) => at.wait(at.wakes - at.now);

test('the deal: every card, as evenly as it goes, and who has one more begins', () => {
  for (let seats = 3; seats <= 8; seats++) {
    for (let seed = 1; seed < 20; seed++) {
      const { state } = start<State, Move>(game, {}, { seats, seed });
      const all = state.hands.flat();
      assert.equal(new Set(all).size, seats > 5 ? 104 : 52);
      const most = Math.max(...state.hands.map((hand) => hand.length));
      assert.ok(state.hands.every((hand) => hand.length >= most - 1));
      assert.equal(state.hands[state.turn]!.length, most);
      assert.equal(state.stock.length, 0);
    }
  }
});

test('the deal: some aside, two packs or one, and two players only with some aside', () => {
  const two = start<State, Move>(game, { deal: 13 }, { seats: 2 });
  assert.deepEqual(two.state.hands.map((hand) => hand.length), [13, 13]);
  assert.equal(two.state.stock.length, 26);
  assert.deepEqual(two.view(0).stock, Array(26).fill(null));
  assert.deepEqual(two.view(null).hand, []);
  const eight = start<State, Move>(game, { deal: 13, packs: 1 }, { seats: 8 }).state;
  assert.equal(eight.hands.flat().length, 52, 'too few for 13 each: all are dealt');
  assert.deepEqual((game.seats as Function)({ ...two.options, deal: 0 }), [3, 8]);
  assert.deepEqual((game.seats as Function)(two.options), [2, 8]);
});

test('aces first, then one up each time, and aces again after kings', () => {
  const at = three();
  assert.match(at.refused({ cards: [c(9)], as: TWOS }), /Say aces/);
  at.play({ cards: [c(9)], as: ACES }).play({ trust: true }, 1).play({ trust: true }, 2);
  assert.deepEqual(at.turn, [1]);
  assert.match(at.refused({ cards: [c(2)], as: ACES }), /Say twos/);
  assert.deepEqual(claims(set([[c(1)], [c(2)], [c(3)]], {}, KINGS).state), [ACES]);
});

test('same or up, and same, up or down', () => {
  assert.deepEqual(claims(set([[c(1)], [c(2)], [c(3)]], { ranks: 'next' }).state), [ACES], 'aces to begin with');
  assert.deepEqual(claims(set([[c(1)], [c(2)], [c(3)]], { ranks: 'next' }, KINGS).state), [KINGS, ACES]);
  assert.deepEqual(claims(set([[c(1)], [c(2)], [c(3)]], { ranks: 'near' }, ACES).state), [KINGS, ACES, TWOS]);
  const at = set([[c(5), c(9)], [c(2)], [c(3)]], { ranks: 'near' }, TWOS);
  assert.match(at.refused({ cards: [c(5)], as: 4 }), /Say aces or twos or threes/);
  at.play({ cards: [c(5)], as: ACES });
});

test('one to four cards of your own, and no more than the table allows', () => {
  const at = set([[c(1), d(1), h(1), s(1), c(9), c(10)], [c(2)], [c(3)]]);
  for (const cards of [[], [c(2)], [c(1), c(1)], [c(1), d(1), h(1), s(1), c(9)], ['x'], null]) at.refused({ cards, as: ACES } as unknown as Move);
  at.refused({ cards: [c(1)] });
  at.refused({ doubt: true });
  at.play({ cards: [c(1), d(1), h(1), s(1)], as: ACES });
  assert.match(set([[c(1), d(1)], [c(2)], [c(3)]], { most: 1 }).refused({ cards: [c(1), d(1)], as: ACES }), /one card/);
});

test('after a play all the others may doubt or let it go, and nobody may play', () => {
  const at = three();
  at.play({ cards: [c(1)], as: ACES });
  assert.deepEqual(at.turn, [1, 2]);
  assert.deepEqual(at.moves(1), [{ doubt: true }, { trust: true }]);
  at.refused({ cards: [c(2)], as: TWOS }, 1);
  at.play({ trust: true }, 2);
  assert.deepEqual(at.turn, [1]);
  at.play({ trust: true }, 1);
  assert.deepEqual(at.turn, [1], 'now it is the turn of the next');
  assert.equal(at.moves(1).length, 0, 'too many to list');
});

test('a lie found out: whoever told it takes the pile, and the next one goes on', () => {
  const at = three();
  at.play({ cards: [c(1)], as: ACES }).play({ trust: true }, 1).play({ trust: true }, 2);
  at.play({ cards: [c(2), d(9)], as: TWOS }).play({ doubt: true }, 0);
  assert.deepEqual(at.state.own.shown, { doubter: 0, honest: false, loser: 1 });
  assert.deepEqual(at.turn, [], 'everyone looks');
  assert.equal(at.state.hands[1]!.length, 2);
  settled(at);
  assert.deepEqual(low(at.state.hands[1]!), low([c(1), c(2), d(2), d(9), d(10)]));
  assert.deepEqual(at.state.pile, []);
  assert.deepEqual(at.turn, [2]);
  assert.deepEqual(claims(at.state), [THREES], 'the ranks go on');
});

test('the truth doubted: whoever doubted takes the pile', () => {
  const at = three();
  at.play({ cards: [c(1), d(1)], as: ACES }).play({ doubt: true }, 2);
  settled(at);
  assert.equal(at.state.hands[2]!.length, 6);
  assert.equal(at.state.hands[0]!.length, 2);
  assert.deepEqual(at.turn, [1], 'the next after who played, not after who doubted');
});

test('time to doubt: the clock lets it go, once, and a doubt stops it', () => {
  const at = three();
  at.play({ cards: [c(9)], as: ACES });
  at.wait(4999);
  assert.deepEqual(at.turn, [1, 2]);
  at.play({ trust: true }, 1);
  assert.deepEqual(at.turn, [2], 'letting it go gives nobody more time');
  at.wait(1);
  assert.deepEqual(at.turn, [1]);
  assert.equal(at.wakes, 0);
  const free = set([[c(9), c(8)], [c(2), c(4)], [c(3)]], { time: 0 });
  free.play({ cards: [c(9)], as: ACES });
  assert.equal(free.wakes, 0, 'no limit');
  free.wait(1e6);
  assert.deepEqual(free.turn, [1, 2]);
});

test('the last cards: let go, true, a lie', () => {
  const last = () => set([[c(1)], [c(2), c(5)], [c(3), c(6)]]);
  const at = last().play({ cards: [c(1)], as: ACES });
  assert.equal(at.over, null, 'they may still doubt');
  at.wait(5000);
  assert.deepEqual(at.over, { winners: [0], reason: 'First to play every card' });
  assert.deepEqual(at.view(1).pile[0].cards, [c(1)], 'once it is over all is shown');

  const honest = last().play({ cards: [c(1)], as: ACES }).play({ doubt: true }, 1);
  assert.equal(honest.over, null, 'the cards are turned over first');
  assert.deepEqual(settled(honest).over?.winners, [0]);

  const lie = set([[c(7)], [c(2), c(5)], [c(3), c(6)]]).play({ cards: [c(7)], as: ACES }).play({ doubt: true }, 1);
  assert.equal(settled(lie).over, null);
  assert.deepEqual(lie.state.hands[0], [c(7)]);
  assert.deepEqual(lie.turn, [1]);
});

test('a game that goes round and round is stopped: the fewest cards win, but not in the middle of a doubt', () => {
  const at = three();
  at.state.own.plays = 299;
  at.play({ cards: [c(1), c(9)], as: ACES });
  assert.equal(at.over, null);
  at.wait(5000);
  assert.deepEqual(at.over, { winners: [0], reason: 'Fewest cards after 100 turns each' });
});

test('only whoever played them knows the cards, until they are shown to everyone', () => {
  const at = three();
  at.play({ cards: [c(9), d(1)], as: ACES });
  assert.deepEqual(at.view(0).pile[0].cards, low([c(9), d(1)]));
  for (const seat of [1, 2, null]) assert.deepEqual(at.view(seat).pile[0], { by: 0, cards: [null, null], as: ACES });
  at.play({ trust: true }, 1).play({ trust: true }, 2).play({ cards: [d(9)], as: TWOS });
  at.play({ doubt: true }, 2);
  for (const seat of [0, 1, 2, null]) assert.deepEqual(at.view(seat).pile[1].cards, [d(9)]);
  assert.deepEqual(at.view(2).pile[0].cards, [null, null], 'what lies under it stays hidden');
});

test('what was seen going into a hand is remembered, and playing it tells nobody', () => {
  const at = three();
  at.play({ cards: [c(9)], as: ACES }).wait(5000);
  at.play({ cards: [d(9)], as: TWOS }).play({ doubt: true }, 2);
  settled(at);
  const saw = (seat: number | null) => at.view(seat).own.glimpses.map((one: any) => [one.card, one.who, one.odds]);
  assert.deepEqual(saw(0), [[c(9), 1, 100], [d(9), 1, 100]], 'the one it laid there, and the one that was shown');
  assert.deepEqual(saw(2), [[d(9), 1, 100]]);
  at.play({ cards: [c(3)], as: THREES }).wait(5000).play({ cards: [d(1)], as: 3 }).wait(5000);
  const twin = structuredClone(at.state);
  at.play({ cards: [d(9)], as: 4 });
  const played = saw(2);
  at.state = twin;
  at.play({ cards: [c(2)], as: 4 });
  assert.deepEqual(saw(2), played, 'whichever card it was');
  assert.deepEqual(played, [[d(9), 1, 80]], 'one of five');
});

const ask = (at: Trial<State, Move>, seat: number, level: 1 | 2 | 3, seed = 1) => game.bot(at.view(seat), { seat, level, options: at.options as any, moves: null, rng: rngOver(seeded(seed, 2, 3, 4)) })!;

test('computer players: a lie they can count is doubted, and so is a last card', () => {
  const at = set([[c(5), c(6), c(7), c(8), c(9)], [c(1), d(1), h(1), d(6), d(7)], [d(5), d(8), d(9), d(10), d(11)]]);
  at.play({ cards: [c(5), c(6)], as: ACES });
  for (const level of [2, 3] as const) assert.deepEqual(ask(at, 1, level), { doubt: true }, 'it has three of the four aces');
  const last = set([[c(1)], [c(2), c(5)], [c(3), c(6)]]).play({ cards: [c(1)], as: ACES });
  for (const level of [2, 3] as const) assert.deepEqual(ask(last, 1, level), { doubt: true });
});

test('computer players: they tell the truth to win, keep a true card for the end, and bluff when they must', () => {
  assert.deepEqual(ask(set([[c(1), d(1)], [c(2)], [c(3)]]), 0, 1), { cards: [c(1), d(1)], as: ACES });
  // With three at the table seat 0 says aces, then fours.
  for (let seed = 1; seed < 20; seed++) assert.deepEqual(ask(set([[c(4), c(9)], [c(2)], [c(3)]]), 0, 3, seed), { cards: [c(9)], as: ACES });
  const lie = ask(set([[c(7), c(9), d(9), h(9)], [c(2)], [c(3)]]), 0, 2);
  assert.ok(lie.cards!.length >= 1 && lie.cards!.every((card) => rank(card) !== ACES));
});

test('a whole table: people doubt before a slow computer player, and time runs by itself', () => {
  const at = new TestTable(game);
  at.must(1, 'open', { options: { deal: 7 }, seats: 2 }).must(2, 'sit');
  const first = at.view(1).yourTurn ? 1 : 2, other = 3 - first;
  const { hand } = at.view(first).game;
  at.must(first, 'move', { move: { cards: [hand[0]], as: ACES } });
  assert.ok(at.view(other).yourTurn && !at.view(first).yourTurn);
  assert.equal(at.view(other).wakes, at.now + 5000);
  assert.ok(at.tick());
  assert.ok(at.view(other).yourTurn);
  assert.equal(at.view(other).moves, null);
  assert.equal(at.view(other).may.undo, false);
});

test('what is said, in words', () => {
  const at = three();
  assert.equal(game.say(at.state, 0, { cards: [c(9), c(10)], as: ACES }), 'Two aces');
  assert.equal(game.say(at.state, 0, { cards: [c(9)], as: 5 }), 'One six');
  assert.equal(game.say(at.state, 1, { doubt: true }), 'Doubts it');
  assert.equal(game.say(at.state, 1, { trust: true }), '');
  assert.equal(said(5), 'sixes');
});
