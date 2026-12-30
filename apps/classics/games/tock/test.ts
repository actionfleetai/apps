import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FULL, start, testGame } from '../../kit/test/harness.ts';
import { ACE, cardOf, JACK, KING, QUEEN, rngOver, seeded } from '../../kit/rules/index.ts';
import { doorOf, game, HOME, PART, startOf, YARD, type Move, type O } from './rules.ts';

testGame(game, import.meta.url, { longest: 6000 });

const [FOUR, FIVE, SEVEN, NINE] = [3, 4, 6, 8];
const JOKER = 52;
const card = (rank: number, suit = 0) => cardOf(suit, rank);
/** A game with the marbles and the hand of seat 0 put down by hand. Two alone, unless said; everyone else holds queens. */
function set(places: Record<number, number>, hand: number[], options: Partial<O> = {}, seats = 2) {
  const at = start(game, { sides: 'alone', give: false, ...options }, { seats });
  for (const [marble, place] of Object.entries(places)) at.state.at[Number(marble)] = place;
  at.state.hands = at.state.hands.map((_, seat) => (seat ? [card(QUEEN, 1), card(QUEEN, 2)] : [...hand]));
  return at;
}
const reach = (at: ReturnType<typeof set>, of: number) => at.moves().flatMap((move) => ('card' in move && move.card === of && move.to !== undefined ? [move.to] : []));
const START = startOf(2, 0), DOOR = doorOf(2, 0), ROUND = 4 * PART;

test('an ace or a king brings a marble out, and nothing else does', () => {
  for (const rank of [ACE, KING]) {
    const at = set({}, [card(rank), card(FIVE)]);
    assert.ok(at.moves().every((move) => 'card' in move && move.card === card(rank) && move.to === START));
    at.play({ card: card(rank), marble: 2, to: START });
    assert.equal(at.state.at[2], START);
  }
  const stuck = set({}, [card(FIVE), card(QUEEN)]);
  assert.deepEqual(stuck.moves(), [{ card: card(FIVE) }, { card: card(QUEEN) }], 'only throwing away is left');
  stuck.play({ card: card(FIVE) });
  assert.deepEqual(stuck.turn, [1]);
});

test('whoever can move has to', () => {
  const at = set({ 0: 10 }, [card(FIVE), card(QUEEN)]);
  at.refused({ card: card(FIVE) });
  at.play({ card: card(FIVE), marble: 0, to: 15 });
});

test('how far each card goes', () => {
  assert.deepEqual(reach(set({ 0: 10 }, [card(ACE)]), card(ACE)).sort((a, b) => a - b), [START, START, START, 11, 21]);
  assert.deepEqual(reach(set({ 0: 10 }, [card(QUEEN)]), card(QUEEN)), [22]);
  assert.deepEqual(reach(set({ 0: 10, 1: 20, 2: 30, 3: 40 }, [card(KING)]), card(KING)), [23, 33, 43, 53]);
  assert.deepEqual(reach(set({ 0: 10 }, [card(FOUR)]), card(FOUR)), [6], 'a four goes back');
  assert.deepEqual(reach(set({ 0: 10 }, [card(JACK)], { jack: 'steps' }), card(JACK)), [21]);
  assert.deepEqual(reach(set({ 0: 10 }, [card(SEVEN)], { seven: 'steps' }), card(SEVEN)), [17]);
});

test('landing on a marble sends it back, but never your own', () => {
  const at = set({ 0: 10, 4: 15 }, [card(FIVE)]);
  at.play({ card: card(FIVE), marble: 0, to: 15 });
  assert.equal(at.state.at[4], YARD + 4);
  assert.equal(at.state.done?.hit, 1);
  const own = set({ 0: 10, 1: 15 }, [card(FIVE)]);
  assert.deepEqual(reach(own, card(FIVE)), [20], 'only the one in front can go');
});

test('coming out bumps whoever stands on your start', () => {
  const at = set({ 5: START }, [card(ACE)]);
  at.play({ card: card(ACE), marble: 0, to: START });
  assert.equal(at.state.at[5], YARD + 5);
});

test('nobody passes a marble on its own start, lands on it or swaps it', () => {
  const theirs = startOf(2, 1);
  const at = set({ 0: theirs - 3, 4: theirs }, [card(FIVE), card(2), card(JACK)]);
  assert.deepEqual(at.moves().length, 3);
  assert.ok(at.moves().every((move) => 'card' in move && move.to === undefined));
  const back = set({ 0: theirs + 2, 4: theirs }, [card(FOUR)]);
  assert.deepEqual(reach(back, card(FOUR)), [], 'not backwards either');
  const mine = set({ 0: START, 1: ROUND - 5 }, [card(QUEEN)]);
  assert.deepEqual(reach(mine, card(QUEEN)), [START + 12], 'your own is in the way too');
});

test('home by the exact number, and no jumping there', () => {
  const at = set({ 0: ROUND - 2 }, [card(FIVE), card(NINE)]);
  assert.deepEqual(reach(at, card(FIVE)).sort((a, b) => a - b), [3, HOME + 2], 'home, or on round the ring');
  assert.deepEqual(reach(at, card(NINE)), [7], 'nine is too many for home');
  at.play({ card: card(FIVE), marble: 0, to: HOME + 2 });
  assert.equal(at.state.done?.how, 'home');
  const full = set({ 0: DOOR, 1: HOME + 1 }, [card(1), card(2), card(ACE)]);
  assert.ok(!reach(full, card(2)).includes(HOME + 2), 'the second hollow is taken');
  assert.ok(reach(full, card(ACE)).includes(HOME));
  assert.ok(reach(full, card(1)).includes(HOME + 3), 'a marble goes further in');
});

test('back four from the start, and home is near', () => {
  const at = set({ 0: START }, [card(FOUR), card(FIVE)]);
  at.play({ card: card(FOUR), marble: 0, to: ROUND - 2 });
  at.play(at.moves()[0]!);
  assert.ok(reach(at, card(FIVE)).includes(HOME + 2));
});

test('a seven is shared out, every step of it', () => {
  const seven = card(SEVEN);
  const at = set({ 0: 10, 1: 20, 4: 13 }, [seven, card(QUEEN)]);
  at.play({ card: seven, marble: 0, to: 13 });
  assert.equal(at.state.at[4], YARD + 4, 'each share can bump');
  assert.deepEqual(at.turn, [0]);
  assert.equal(at.state.seven?.left, 4);
  assert.deepEqual(at.moves(), [{ card: seven, marble: 1, to: 24 }], 'the other marble has to take what is left');
  at.refused({ card: card(QUEEN), marble: 1, to: 32 });
  at.play({ card: seven, marble: 1, to: 24 });
  assert.deepEqual([at.state.seven, at.turn], [null, [1]]);

  const alone = set({ 0: 10 }, [seven]);
  assert.deepEqual(reach(alone, seven), [17], 'one marble takes all seven');
  const exact = set({ 0: ROUND - 2 }, [seven]);
  assert.deepEqual(reach(exact, seven), [5], 'three would do for home, but the rest has nowhere to go');
});

test('a jack swaps two marbles on the ring', () => {
  const jack = card(JACK);
  const at = set({ 0: 10, 4: 50, 5: HOME + 4 }, [jack]);
  assert.deepEqual(at.moves(), [{ card: jack, marble: 0, to: 50 }]);
  at.play({ card: jack, marble: 0, to: 50 });
  assert.deepEqual([at.state.at[0], at.state.at[4]], [50, 10]);
  assert.deepEqual(reach(set({ 0: 10 }, [jack]), jack), []);
});

test('a joker is any card, but has to say which', () => {
  const at = set({ 0: 10, 4: 50 }, [JOKER], { jokers: true });
  const of = new Set(at.moves().map((move) => ('card' in move ? move.as : -1)));
  assert.equal(of.size, 13);
  at.refused({ card: JOKER, marble: 0, to: 15 });
  assert.equal(game.say(at.state, 0, { card: JOKER, as: FIVE, marble: 0, to: 15 }), 'Joker 5 +5');
  at.play({ card: JOKER, as: SEVEN, marble: 0, to: 17 });
});

test('partners pass a card across before the hand', () => {
  const at = start(game, {}, { seats: 4 });
  assert.deepEqual(at.turn, [0, 1, 2, 3]);
  const hands = at.state.hands.map((hand) => hand[0]!);
  for (const seat of [2, 0, 3]) at.play({ give: hands[seat]! }, seat);
  assert.deepEqual(at.turn, [1]);
  assert.equal(at.view(1).given, -1);
  assert.equal(at.view(0).given, hands[0]);
  assert.deepEqual(at.view(1).gave, [true, false, true, true]);
  at.play({ give: hands[1]! }, 1);
  assert.deepEqual([0, 1, 2, 3].map((seat) => at.state.hands[seat]!.includes(hands[(seat + 2) % 4]!)), [true, true, true, true]);
  assert.equal(at.view(0).got, hands[2]);
  assert.deepEqual(at.turn, [0]);
});

const home = (seat: number) => [0, 1, 2, 3].map((k) => [seat * 4 + k, HOME + seat * 4 + k] as const);

test('once your marbles are home you move your partner’s, also with the rest of a seven', () => {
  const seven = card(SEVEN);
  const at = set({ ...Object.fromEntries(home(0)), 3: ROUND - 1, 0: HOME + 1, 1: HOME + 2, 2: HOME + 3, 8: 40 }, [seven, card(FIVE)], { sides: 'two' }, 4);
  at.play({ card: seven, marble: 3, to: HOME });
  at.play({ card: seven, marble: 8, to: 45 });
  while (at.turn[0] !== 0) at.play(at.moves()[0]!);
  assert.ok(at.moves().every((move) => 'card' in move && move.marble === 8));
});

test('a pair wins when both are home', () => {
  const at = set({ ...Object.fromEntries([...home(0), ...home(2)]), 8: doorOf(4, 2) - 1, 9: HOME + 9 }, [card(1), card(FIVE)], { sides: 'two' }, 4);
  at.play({ card: card(1), marble: 8, to: HOME + 8 });
  assert.deepEqual(at.over, { winners: [0, 2], reason: 'All marbles are home' });
});

test('alone, the first one home wins', () => {
  const at = set({ ...Object.fromEntries(home(0)), 0: DOOR }, [card(ACE)]);
  at.play({ card: card(ACE), marble: 0, to: HOME });
  assert.deepEqual(at.over?.winners, [0]);
});

test('after the last hand the marbles furthest along win, and level is a draw', () => {
  for (const [places, winners] of [[{ 0: 30, 4: 50 }, [0]], [{}, []]] as const) {
    const at = set(places, [card(QUEEN, 3)]);
    at.state.no = 60;
    at.state.hands[1] = [];
    if (0 in places) at.play({ card: card(QUEEN, 3), marble: 0, to: 42 });
    else at.play({ card: card(QUEEN, 3) });
    assert.deepEqual(at.over?.winners, winners);
    assert.equal(at.over!.reason, `60 hands were played, and ${winners.length ? 'the marbles furthest along win' : 'the best are level'}`);
  }
});

test('hands of five, four and four use up a pack among four', () => {
  const at = start(game, { sides: 'alone' }, { seats: 4 });
  const sizes = [];
  for (let no = 0; no !== 4; ) {
    if (at.state.no !== no) {
      no = at.state.no;
      sizes.push([at.state.hands[0]!.length, at.state.stock.length, at.state.turn]);
    }
    at.play(at.moves()[0] as Move);
  }
  assert.deepEqual(sizes, [[5, 32, 0], [4, 16, 1], [4, 0, 2], [5, 32, 3]]);
});

test('the hard computer player beats the medium one', { skip: !FULL && 'only with FULL=1' }, () => {
  let won = 0;
  for (let k = 0; k < 40; k++) {
    const at = start(game, { sides: 'alone' }, { seats: 2, seed: 300 + (k >> 1) });
    const rng = rngOver(seeded(k, 41, 42, 43));
    while (!at.over) {
      const seat = at.turn[0]!;
      at.play(game.bot(at.view(seat), { seat, level: seat === k % 2 ? 3 : 2, options: at.state.o, moves: at.moves(), rng })!);
    }
    if (at.over.winners.includes(k % 2)) won++;
  }
  assert.ok(won >= 28, `it won ${won} of 40`);
});
