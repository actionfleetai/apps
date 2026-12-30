import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ACE, cardOf, CLUBS, DIAMONDS, HEARTS, rank, SPADES, type Card } from '../../kit/rules/index.ts';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { game, power, type Move, type State, type View } from './rules.ts';

// Luck decides the first variant: nobody can play it better than another.
testGame(game, import.meta.url, { longest: 6000, beats: null });

/** Cards by the number on them: 1 is an ace, 11 a jack, 12 a queen, 13 a king. */
const of = (suit: number) => (number: number): Card => cardOf(suit, number - 1);
const c = of(CLUBS), d = of(DIAMONDS), h = of(HEARTS), s = of(SPADES);
const up: Move = { turn: true };

/** A table with these piles, each written from its top down. */
function set(options: Record<string, number | string | boolean>, piles: Card[][]): Trial<State, Move> {
  const at = start(game, options, { seats: piles.length }) as Trial<State, Move>;
  at.state.piles = piles.map((pile) => [...pile].reverse());
  at.state.hands = piles.map(() => []);
  return at;
}
/** Everyone whose turn it is turns up a card. */
const all = (at: Trial<State, Move>) => {
  for (const seat of [...at.turn]) at.play(up, seat);
  return at;
};
const later = (at: Trial<State, Move>) => at.wait(at.wakes - at.now);
const sizes = (at: Trial<State, Move>) => (at.view(null) as View).counts;
const kinds = (at: Trial<State, Move>) => at.notes.map((note) => note.kind);

test('the deal: even piles, and cards that do not go round put aside', () => {
  for (const [options, seats, each] of [[{}, 2, 26], [{}, 3, 17], [{}, 4, 13], [{ jokers: true }, 2, 27], [{ jokers: true }, 4, 13], [{ pack: 'short' }, 3, 10], [{ hand: true }, 2, 26]] as const) {
    const { state } = start(game, options, { seats }) as Trial<State, Move>;
    const cards = [...state.piles.flat(), ...state.hands.flat()];
    assert.equal(new Set(cards).size, seats * each);
    assert.deepEqual(state.piles.map((pile, n) => pile.length + state.hands[n]!.length), Array(seats).fill(each));
    if ('pack' in options) assert.ok(cards.every((card) => rank(card) === ACE || rank(card) >= 6));
  }
});

test('the highest card takes the others, and they go under the pile', () => {
  const at = all(set({}, [[s(9), c(2)], [d(13), c(3)], [h(10), c(4)]]));
  assert.equal(at.state.won, 1);
  assert.deepEqual(at.turn, [], 'the cards lie there for a moment');
  later(at);
  assert.deepEqual(sizes(at), [1, 4, 1]);
  assert.equal(at.state.piles[1]!.at(-1), c(3), 'the next card is the one that was next');
  assert.equal(at.state.battle, 2);
  assert.deepEqual(at.turn, [0, 1, 2]);
});

test('all turn at once, in any order, and nobody sees a card before the last is down', () => {
  const at = set({}, [[s(9), c(2)], [d(13), c(3)]]);
  at.play(up, 1);
  at.refused({ card: d(13) }, 0);
  assert.deepEqual(at.turn, [0]);
  for (const seat of [0, 1, null]) assert.equal((at.view(seat) as View).lanes[1]![0]!.up, null);
  at.play(up, 0);
  assert.equal((at.view(0) as View).lanes[1]![0]!.up, d(13));
});

test('aces are high, or low; a joker beats them all', () => {
  assert.equal(all(set({}, [[s(1), c(2)], [d(13), c(3)]])).state.won, 0);
  assert.equal(all(set({ aces: 'low' }, [[s(1), c(2)], [d(2), c(3)]])).state.won, 1);
  assert.equal(all(set({ jokers: true }, [[s(1), c(2)], [52, c(3)]])).state.won, 1);
  assert.equal(all(set({ jokers: true }, [[53, c(2)], [52, c(3)]])).state.round, 1, 'two jokers go to war');
});

test('a tie is a war: three down, one up, and the winner takes all ten', () => {
  const at = all(set({}, [[s(9), c(2), c(3), c(4), c(5), c(6)], [d(9), h(2), h(3), h(4), h(11), h(6)]]));
  assert.deepEqual([at.state.round, at.state.won, at.turn], [1, -1, [0, 1]]);
  assert.ok(kinds(at).includes('thud'));
  at.play(up, 0);
  const lay = (at.view(1) as View).lanes[0]!;
  assert.deepEqual(lay[1], { round: 1, down: [null, null, null], up: null });
  at.play(up, 1);
  assert.equal(at.state.won, 1);
  assert.deepEqual((at.view(0) as View).lanes[1]![1], { round: 1, down: [h(2), h(3), h(4)], up: h(11) }, 'then the stakes are shown');
  later(at);
  assert.deepEqual(sizes(at), [1, 11]);
});

test('one down, or five', () => {
  for (const [down, left] of [[1, 6], [5, 2]] as const) {
    const pile = (card: Card, suit: (n: number) => Card) => [card, ...[2, 3, 4, 5, 6, 7, 8].map(suit)];
    const at = all(all(set({ down }, [pile(s(9), c), pile(d(9), h)])));
    assert.equal(at.state.lanes[0]![1]!.down.length, down);
    assert.equal(sizes(at)[0], left - 1);
  }
});

test('a war in a war', () => {
  const at = all(all(set({}, [[s(9), c(2), c(3), c(4), c(5), c(6), c(7), c(8), c(9), c(10)], [d(9), h(2), h(3), h(4), h(5), h(6), h(7), h(8), h(11), h(12)]])));
  assert.equal(at.state.round, 2);
  later(all(at));
  assert.deepEqual(sizes(at), [1, 19]);
});

test('with four players only the highest go to war, for the cards of all', () => {
  const at = all(set({}, [[s(12), c(2), c(3), c(4), c(8), c(6)], [s(5), d(6)], [d(12), h(2), h(3), h(4), h(5), h(6)], [h(11), d(7)]]));
  assert.deepEqual(at.turn, [0, 2]);
  at.refused(undefined as unknown as Move, 0);
  later(all(at));
  assert.deepEqual(sizes(at), [13, 1, 1, 1]);
});

test('short of cards in a war, the last one fights', () => {
  const at = all(all(set({}, [[s(9), c(2), c(13)], [d(9), h(2), h(3), h(4), h(5), h(6)]])));
  assert.deepEqual(at.state.lanes[0]![1], { round: 1, down: [c(2)], up: c(13) });
  assert.equal(at.state.won, 0);
});

test('out of cards in a war, the card already turned fights on', () => {
  const at = all(set({}, [[s(9)], [d(9), h(2), h(3), h(4), h(5), h(6)]]));
  assert.deepEqual(at.turn, [1]);
  all(at);
  assert.equal(at.state.won, 0, 'nine beats five');
  later(at);
  assert.deepEqual(sizes(at), [6, 1]);
});

test('out of cards and tied again, that card goes into the next war too', () => {
  const at = all(set({}, [[s(9)], [d(9), h(2), h(3), h(4), c(9), h(5), h(6), h(7), h(8)]]));
  all(at);
  assert.deepEqual([at.state.round, at.state.fight, at.turn], [2, [0, 1], [1]]);
  assert.deepEqual(all(at).over, { winners: [0], reason: 'Every card won', scores: [10, 0] });
});

test('nobody in the war has a card left: all take back their own', () => {
  const at = all(set({}, [[s(9)], [d(9)], [h(4), h(5)]]));
  assert.equal(at.state.back, true);
  assert.equal(at.over, null);
  later(at);
  assert.deepEqual(sizes(at), [1, 1, 2]);
  assert.ok(at.state.piles[2]!.includes(h(4)));
});

test('a player without cards is out, and the others play on', () => {
  const at = later(all(set({}, [[s(9)], [d(10), h(2)], [d(8), h(3)]])));
  assert.deepEqual(at.turn, [1, 2]);
  assert.equal(at.over, null);
});

test('every card won ends it at once', () => {
  assert.deepEqual(all(set({ battles: 0 }, [[s(9)], [d(10), h(2)]])).over, { winners: [1], reason: 'Every card won', scores: [0, 3] });
});

test('after the last battle the most cards win', () => {
  const at = set({}, [[s(9), c(2), c(3)], [d(10), h(2)]]);
  at.state.battle = 26;
  assert.deepEqual(all(at).over, { winners: [1], reason: 'Most cards after 26 battles', scores: [2, 3] });
});

test('level after the last battle: one more, and ten at most', () => {
  const level = (battle: number) => {
    const at = set({}, [[s(9), c(2), c(3), c(4)], [d(10), h(2)]]);
    at.state.battle = battle;
    return all(at);
  };
  assert.equal(level(26).over, null);
  assert.equal(level(35).over, null);
  assert.deepEqual(level(36).over, { winners: [], reason: 'Still level after 36 battles', scores: [3, 3] });
  const three = set({}, [[s(9), c(2), c(3), c(4)], [d(10)], [d(3)]]);
  three.state.battle = 36;
  assert.deepEqual(all(three).over!.winners, [0, 1], 'level leaders share it when others are behind');
  const four = set({}, [[s(9), c(2), c(3), c(4)], [d(10), h(2)], [d(3), h(3)], [d(4), h(4)]]);
  four.state.battle = 36;
  assert.equal(all(four).over!.winners.length, 1);
});

test('to the end stops after 250 battles', () => {
  const at = set({ battles: 0 }, [[s(9), c(2), c(3)], [d(10), h(4)]]);
  at.state.battle = 249;
  assert.equal(all(at).over, null);
  later(at);
  assert.equal(all(at).over!.reason, 'Most cards after 250 battles');
});

test('rising stakes: after every 40 battles one more card face down', () => {
  const pile = (card: Card, suit: (n: number) => Card) => [card, ...[2, 3, 4, 5, 6, 7, 8, 10, 11].map(suit)];
  const battle = (number: number, options = {}) => {
    const at = set({ battles: 0, rising: true, ...options }, [pile(s(9), c), pile(d(9), h)]);
    at.state.battle = number;
    return at;
  };
  for (const [number, down] of [[1, 0], [40, 0], [41, 1], [80, 1], [81, 2], [241, 6]] as const) {
    const at = battle(number);
    assert.equal((at.view(0) as View).down, down);
    assert.equal(all(at).state.lanes[1]![0]!.down.length, down);
  }
  assert.equal(all(battle(241, { rising: false })).state.lanes[0]![0]!.down.length, 0);
  const at = all(battle(41));
  assert.deepEqual((at.view(0) as View).lanes[1]![0], { round: 0, down: [null], up: h(2) });
  assert.equal(at.state.round, 1);
  assert.equal((at.view(0) as View).down, 3, 'a war as ever');
  assert.equal((all(battle(161, { down: 1 })).view(0) as View).down, 4, 'but never for less than a battle');
  const short = set({ battles: 0, rising: true }, [[s(9)], [d(2), h(10), h(4)]]);
  short.state.battle = 81;
  assert.equal(all(short).state.won, 0, 'short of cards, the last one fights: nine beats four');
});

test('to the end, with rising stakes, nearly always goes to the end', () => {
  const ended = [2, 3, 4].flatMap((seats) => Array.from({ length: 40 }, (_, seed) => {
    const at = start(game, { battles: 0, rising: true, turning: 'fast' }, { seats, seed: seed + 1 }) as Trial<State, Move>;
    while (!at.over) at.turn.length ? all(at) : later(at);
    return at.over.reason;
  }));
  assert.ok(ended.filter((reason) => reason === 'Every card won').length >= 114, `${ended.filter((reason) => reason === 'Every card won').length} of 120`);
});

test('three in hand: choose one, and the next card takes its place', () => {
  const at = start(game, { hand: true }) as Trial<State, Move>;
  const [first, middle, last] = at.state.hands[0]!;
  const next = at.state.piles[0]!.at(-1)!;
  assert.deepEqual(at.moves(0), [first, middle, last].map((card) => ({ card })));
  at.refused({ turn: true }, 0);
  at.refused({ card: at.state.hands[1]![0]! }, 0);
  at.play({ card: middle! }, 0);
  assert.deepEqual(at.state.hands[0], [first, next, last]);
  assert.equal((at.view(0) as View).lanes[0]![0]!.up, middle, 'you know what you sent');
  assert.equal((at.view(1) as View).lanes[0]![0]!.up, null);
  assert.deepEqual((at.view(null) as View).hand, []);
});

test('three in hand: in a war the cards down come from the pile, and you choose the one that fights', () => {
  const at = set({ hand: true }, [[c(2), c(3), c(4), c(5), c(6)], [h(2), h(3), h(4), h(5), h(6)]]);
  at.state.hands = [[s(9), s(10), s(11)], [d(9), d(10), d(12)]];
  at.play({ card: s(9) }, 0).play({ card: d(9) }, 1);
  assert.deepEqual(at.state.hands[0], [c(2), s(10), s(11)]);
  at.play({ card: s(11) }, 0).play({ card: d(12) }, 1);
  assert.deepEqual(at.state.lanes[0]![1], { round: 1, down: [c(3), c(4), c(5)], up: s(11) });
  assert.equal(at.state.won, 1);
  later(at);
  assert.deepEqual(sizes(at), [3, 13]);
});

test('three in hand: with an empty pile, cards won come straight into the hand', () => {
  const at = set({ hand: true }, [[], [c(2)]]);
  at.state.hands = [[s(9)], [d(8), d(5), d(4)]];
  later(at.play({ card: s(9) }, 0).play({ card: d(8) }, 1));
  assert.deepEqual([...at.state.hands[0]!].sort(), [s(9), d(8)].sort());
});

test('three in hand has no cards that turn by themselves', () => {
  assert.ok(game.check!({ ...(start(game).options as State['o']), hand: true, turning: 'auto' }));
});

test('by itself: the table turns the cards, and a war waits for a tap', () => {
  const at = set({ turning: 'fast' }, [[s(9), c(10), c(2), c(3), c(4), c(5), c(6)], [d(8), h(10), h(2), h(3), h(4), h(13), h(6)]]);
  assert.deepEqual(at.turn, []);
  later(at);
  assert.equal(at.state.won, 0);
  later(at);
  assert.equal(at.state.battle, 2);
  later(at);
  assert.equal(at.state.round, 1);
  assert.deepEqual(at.turn, [0, 1]);
  assert.equal(at.wakes, 0);
  all(at);
  assert.equal(at.state.won, 1);
  assert.ok(at.wakes > 0);
});

test('cards are never lost or made', () => {
  for (let seed = 1; seed < 8; seed++) {
    const at = start(game, { battles: 0, down: 5, pack: 'short', jokers: true }, { seats: 3, seed }) as Trial<State, Move>;
    while (!at.over) {
      if (at.turn.length) all(at);
      else later(at);
      const { piles, hands, lanes } = at.state;
      const cards = [...piles.flat(), ...hands.flat(), ...lanes.flat().flatMap((lay) => [...lay.down, lay.up])];
      assert.equal(new Set(cards).size, 33);
      assert.equal(cards.length, 33);
    }
  }
});

test('what is said: only once the last card is down', () => {
  const at = set({}, [[s(9), c(2), c(3)], [d(10), h(2), h(3)]]);
  assert.equal(game.say(at.state, 0, up), '');
  at.play(up, 0);
  assert.equal(game.say(at.state, 1, up), '10♦ beats 9♠');
  at.state.piles[1]!.push(d(9));
  assert.equal(game.say(at.state, 1, up), 'War: 9♠ 9♦');
  at.state.piles[1]!.push(d(8));
  assert.equal(game.say(at.state, 1, up), '9♠ beats 8♦', 'the same words when the last one down loses');
  const four = set({}, [[s(9)], [d(10)], [h(3)], [c(13)]]);
  for (const seat of [3, 0, 1]) four.play(up, seat);
  assert.equal(game.say(four.state, 2, up), 'K♣ takes 4');
});

test('the computer player spends little on a battle, and its best on a war', () => {
  const at = set({ hand: true }, [[c(2), c(3), c(4), c(5), c(6)], [h(2), h(3), h(4), h(5), h(6)]]);
  at.state.hands = [[s(9), s(6), s(1)], [d(9), d(6), d(1)]];
  const choose = () => game.bot(at.view(0), { seat: 0, level: 3, options: at.state.o, moves: at.moves(0), rng: at.ctx().rng })!.card!;
  assert.notEqual(choose(), s(1));
  at.play({ card: s(9) }, 0).play({ card: d(9) }, 1);
  assert.equal(choose(), s(1));
});

test('three in hand: hard beats easy in the long run', () => {
  let points = 0;
  for (let seed = 1; seed <= 80; seed++) {
    const at = start(game, { hand: true }, { seed }) as Trial<State, Move>;
    const smart = seed % 2;
    while (!at.over) {
      const seat = at.turn[0];
      if (seat === undefined) later(at);
      else at.play(game.bot(at.view(seat), { seat, level: seat === smart ? 3 : 1, options: at.state.o, moves: at.moves(seat), rng: at.ctx().rng })!, seat);
    }
    points += at.over.winners.includes(smart) ? 2 : at.over.winners.length ? 0 : 1;
  }
  assert.ok(points > 88, `${points} of 160`);
});

test('a table: everyone at once, and the clock clears the battle', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 2 }).must(2, 'sit');
  assert.ok(table.view(1).yourTurn && table.view(2).yourTurn);
  table.must(2, 'move', { move: up, n: 0 });
  assert.equal(table.view(2).yourTurn, false);
  table.must(1, 'move', { move: up });
  const [a, b] = (table.view(1).game as View).lanes.map((lane) => lane[0]!.up!);
  assert.ok(a !== null && b !== null);
  assert.equal(table.send(1, 'undo').ok, false, 'a card once turned stays turned');
  assert.ok(table.tick());
  const seen = table.view(1).game as View;
  assert.equal(seen.lanes.flat().length, power(seen.o, a) === power(seen.o, b) ? 2 : 0);
});
