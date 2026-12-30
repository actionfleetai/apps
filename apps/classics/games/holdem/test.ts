import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FULL, start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { rngOver, seeded, type Card } from '../../kit/rules/index.ts';
import { five, FLUSH, FOUR, FULL_HOUSE, handName, inPack, kindOf, NOTHING, PAIR, score, STRAIGHT, STRAIGHT_FLUSH, THREE, TWO_PAIR, worth } from './hands.ts';
import { game, potsOf, type Move, type State } from './rules.ts';

// Chance decides a short match against someone who plays at random. How the levels stand to each other is tested below, over many.
testGame(game, import.meta.url, { longest: 6000, beats: null });

/** "As Kd 10c" as cards. */
const cards = (text: string): Card[] => text.split(' ').map((one) => 'cdhs'.indexOf(one.at(-1)!) * 13 + ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'].indexOf(one.slice(0, -1)));
const FOLD: Move = { do: 'fold' }, CHECK: Move = { do: 'check' }, CALL: Move = { do: 'call' }, NEXT: Move = { do: 'next' };
const to = (points: number): Move => ({ do: 'raise', to: points });
type At = Trial<State, Move>;

/** A new hand with these stacks. The button is at seat 0, so seat 1 has the small blind; of two, seat 0 has it. `hands` by seat, then the table. */
function rig(stacks: number[], options = {}, hands?: string[], board?: string): At {
  const at = start(game, options, { seats: stacks.length }) as At;
  Object.assign(at.state, { stacks: [...stacks], smallSeat: stacks.length === 2 ? 1 : 0, bigSeat: stacks.length === 2 ? 0 : 1, phase: 'end', turn: -1, actor: 0 });
  at.play(NEXT, 0).wait(5000);
  if (hands) at.state.cards = hands.map((hand) => (hand ? cards(hand) : []));
  if (board) at.state.deck = cards(board).reverse();
  return at;
}
const go = (at: At, ...moves: Move[]) => {
  for (const move of moves) at.play(move);
  return at;
};
/** The bets go to the pot, and the next cards come. */
const sweep = (at: At) => at.wait(5000);
const raises = (at: At) => at.moves().flatMap((move) => (move.do === 'raise' ? [move.to] : []));

// ---------- what a hand is worth ----------

const KINDS = [NOTHING, PAIR, TWO_PAIR, THREE, STRAIGHT, FLUSH, FULL_HOUSE, FOUR, STRAIGHT_FLUSH];
function count(pack: Card[], short: boolean) {
  const kinds = KINDS.map(() => 0);
  const seen = new Set<number>();
  const n = pack.length, hand = [0, 0, 0, 0, 0];
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++) for (let d = c + 1; d < n; d++) for (let e = d + 1; e < n; e++) {
    hand[0] = pack[a]!; hand[1] = pack[b]!; hand[2] = pack[c]!; hand[3] = pack[d]!; hand[4] = pack[e]!;
    const found = score(hand, short);
    seen.add(found);
    kinds[kindOf(found, short)]!++;
  }
  return { kinds, different: seen.size };
}
const whole = Array.from({ length: 52 }, (_, card) => card);

test('every hand of five: as many of each kind as there are, and 7462 that differ', () => {
  assert.deepEqual(count(whole, false), { kinds: [1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 40], different: 7462 });
});
test('every hand of five in short deck', () => {
  const pack = whole.filter(inPack('short'));
  assert.equal(pack.length, 36);
  assert.deepEqual(count(pack, true).kinds, [122400, 193536, 36288, 16128, 6120, 480, 1728, 288, 24]);
});
test('every hand of seven: 133,784,560 of them', { skip: FULL ? false : 'only with FULL=1' }, () => {
  const kinds = KINDS.map(() => 0);
  const h = [0, 0, 0, 0, 0, 0, 0];
  for (h[0] = 0; h[0] < 52; h[0]++) for (h[1] = h[0] + 1; h[1] < 52; h[1]++) for (h[2] = h[1] + 1; h[2] < 52; h[2]++) for (h[3] = h[2] + 1; h[3] < 52; h[3]++)
    for (h[4] = h[3] + 1; h[4] < 52; h[4]++) for (h[5] = h[4] + 1; h[5] < 52; h[5]++) for (h[6] = h[5] + 1; h[6] < 52; h[6]++) kinds[score(h) >> 26]!++;
  assert.deepEqual(kinds, [23294460, 58627800, 31433400, 6461620, 6180020, 4047644, 3473184, 224848, 41584]);
});
test('seven cards are worth their best five, in any order', () => {
  const rng = rngOver(seeded(1, 2, 3, 4));
  for (const short of [false, true]) for (let n = 0; n < 4000; n++) {
    const hand = rng.shuffle(whole.filter(inPack(short ? 'short' : 'holdem'))).slice(0, 7);
    let best = 0;
    for (let a = 0; a < 7; a++) for (let b = a + 1; b < 7; b++) best = Math.max(best, score(hand.filter((_, k) => k !== a && k !== b), short));
    assert.equal(score(hand, short), best, hand.join(' '));
    const made = five(hand.slice(0, 2), hand.slice(2), short ? 'short' : 'holdem');
    assert.equal(score(made, short), best);
  }
});
test('the names of hands', () => {
  const name = (text: string, short = false) => handName(score(cards(text), short), short);
  assert.equal(name('10h Jh Qh Kh Ah 2c 2d'), 'Royal flush');
  assert.equal(name('Ah 2h 3h 4h 5h Kc Kd'), 'Straight flush, five high');
  assert.equal(name('6h 6c 6d 6s Kh 2c 3d'), 'Four sixes');
  assert.equal(name('Kh Kc Kd 5s 5h 2c 2d'), 'Full house, kings and fives');
  assert.equal(name('Kh Kc Kd 5s 5h 5c 2d'), 'Full house, kings and fives');
  assert.equal(name('Ah 9h 4h 3h 2h Kc Kd'), 'Flush, ace high');
  assert.equal(name('Ah 2c 3d 4s 5h Kc Kd'), 'Straight, five high');
  assert.equal(name('9h 9c 9d 4s 5h Kc 2d'), 'Three nines');
  assert.equal(name('9h 9c 4d 4s 5h 5c Kd'), 'Two pair, nines and fives');
  assert.equal(name('9h 9c 4d 3s 5h 7c Kd'), 'Pair of nines');
  assert.equal(name('Ah 9c 4d 3s 5h 7c Kd'), 'Ace high');
  assert.equal(name('Ah 6c 7d 8s 9h', true), 'Straight, nine high');
  assert.equal(name('Kh Kc Kd 7s 7h', true), 'Full house, kings and sevens');
  assert.equal(name('Kh Qh 9h 7h 6h', true), 'Flush, king high');
});
test('short deck: a flush beats a full house, a straight beats three of a kind', () => {
  assert.ok(score(cards('Kh Qh 9h 7h 6h'), true) > score(cards('Ah Ac Ad 7s 7h'), true));
  assert.ok(score(cards('Kh Qh 9h 7h 6h')) < score(cards('Ah Ac Ad 7s 7h')));
  assert.ok(score(cards('Ah 6c 7d 8s 9h'), true) > score(cards('Ah Ac Ad 7s 8h'), true));
});
test('Omaha: exactly two of your own, three of the table', () => {
  // One heart in hand is no flush, and four aces in hand are only two.
  assert.equal(kindOf(worth(cards('Ah Kc Qd 2s'), cards('3h 7h 9h Jh 5c'), 'omaha')), NOTHING);
  assert.equal(handName(worth(cards('Ah Ac Ad As'), cards('3h 7c 9d Jh Kc'), 'omaha')), 'Pair of aces');
  assert.equal(handName(worth(cards('Kh Kc 2d 3s'), cards('Kd 8c 8h 8s Ac'), 'omaha')), 'Full house, kings and eights');
  const made = five(cards('Ah 2h Kc Kd'), cards('3h 7h 9h Kh Ks'), 'omaha');
  assert.equal(made.filter((card) => cards('Ah 2h Kc Kd').includes(card)).length, 2);
});

// ---------- the blinds ----------

test('two players: the button has the small blind, plays first before the flop and last after it', () => {
  const at = rig([500, 500]);
  assert.deepEqual([at.state.button, at.state.smallSeat, at.state.bigSeat], [0, 0, 1]);
  assert.deepEqual(at.state.bets, [5, 10]);
  assert.deepEqual(at.turn, [0]);
  go(at, CALL);
  // The big blind may still raise what was only called.
  assert.deepEqual(at.turn, [1]);
  assert.ok(raises(at).includes(20));
  sweep(go(at, CHECK));
  assert.equal(at.state.board.length, 3);
  assert.deepEqual(at.turn, [1]);
});
test('the big blind misses nobody when a player is out: the button goes to an empty place', () => {
  const at = rig([500, 500, 500, 500]);
  const places = () => [at.state.button, at.state.smallSeat, at.state.bigSeat];
  const next = (stacks: number[]) => {
    Object.assign(at.state, { stacks, phase: 'end', turn: -1 });
    at.play(NEXT, 0).wait(5000);
  };
  assert.deepEqual(places(), [0, 1, 2]);
  // Seat 2, who had the big blind, is out: no small blind this time.
  next([700, 700, 0, 600]);
  assert.deepEqual(places(), [1, 2, 3]);
  assert.deepEqual(at.state.bets, [0, 0, 0, 10]);
  assert.deepEqual(at.turn, [0]);
  next([700, 700, 0, 600]);
  assert.deepEqual(places(), [2, 3, 0]);
  next([900, 1100, 0, 0]);
  assert.deepEqual(places(), [0, 0, 1], 'of two, whoever has not the big blind has the button');
});
test('the blinds rise when the options say so', () => {
  const at = start(game, { rise: 4, hands: 0 }) as At;
  const seen: number[] = [];
  for (let hand = 1; hand <= 13; hand++) {
    seen.push(at.state.big);
    while (at.turn.length !== 2) at.turn.length ? at.play(at.moves()[0]!) : sweep(at);
    at.play(NEXT).wait(5000);
  }
  assert.deepEqual(seen, [10, 10, 10, 10, 20, 20, 20, 20, 30, 30, 30, 30, 40]);
});

// ---------- betting ----------

test('no limit: a raise adds as much as the last one, at least', () => {
  const at = rig([1000, 1000, 1000]);
  assert.deepEqual(at.turn, [0]);
  assert.match(at.refused(to(19)), /least is 20/);
  assert.match(at.refused(CHECK), /10 to pay/);
  assert.match(at.refused(to(1001)), /most is 1000/);
  at.refused(to(20.5));
  go(at, to(50));
  assert.match(at.refused(to(89)), /least is 90/);
  go(at, to(90), FOLD);
  assert.match(at.refused(to(129)), /least is 130/);
  assert.match(at.refused(NEXT), /Fold, check/);
});
test('an all-in bet that is no full raise does not let those who have answered raise again', () => {
  const at = rig([1000, 125, 1000]);
  go(at, to(100), to(125));
  // The big blind has not played yet: it may raise by 90 or more.
  assert.equal(Math.min(...raises(at)), 215);
  go(at, CALL);
  assert.deepEqual(at.turn, [0]);
  assert.deepEqual(at.moves(), [FOLD, CALL]);
  assert.match(at.refused(to(500)), /cannot raise/);
});
test('two short all-in bets that together make a full raise do', () => {
  const at = rig([1000, 125, 200, 1000]);
  Object.assign(at.state, { turn: 3 });
  go(at, to(100), CALL, to(125), to(200));
  assert.deepEqual(at.turn, [3]);
  assert.equal(Math.min(...raises(at)), 290);
});
test('nobody can raise someone who has nothing left to answer with', () => {
  const at = rig([1000, 60]);
  go(at, to(60));
  assert.deepEqual(at.moves(), [FOLD, CALL]);
  const other = rig([60, 1000]);
  go(other, to(60));
  assert.deepEqual(other.moves(), [FOLD, CALL]);
});
test('a blind that is all in for less asks for no more than it has', () => {
  const at = rig([500, 3], {}, ['As Ad', 'Kc Qd'], '2c 3d 7h 9s Jc');
  // The small blind of 5 already covers the 3.
  assert.deepEqual(at.turn, []);
  sweep(at);
  assert.deepEqual(at.state.stacks, [503, 0]);
  assert.deepEqual(at.over?.winners, [0]);
});
test('pot limit: at most the pot, once the bet is called', () => {
  const at = rig([1000, 1000, 1000], { limit: 'pot' });
  assert.match(at.refused(to(36)), /most is 35/);
  go(at, to(35));
  // 35 + 5 + 10 in the pot, 30 to call: 80 more.
  assert.match(at.refused(to(116)), /most is 115/);
  sweep(go(at, to(115), FOLD, CALL));
  assert.equal(Math.max(...raises(at)), 240);
});
test('pot limit: the pot is listed once, to the point', () => {
  const at = rig([1000, 1000, 1000], { limit: 'pot' });
  go(at, to(33));
  // 33 + 5 + 10 in the pot, 28 to call: 76 more.
  assert.deepEqual(raises(at), [56, 70, 109]);
});
test('fixed bets: one size, twice that for the last two cards, and four bets a round', () => {
  const at = rig([1000, 1000, 1000], { limit: 'fixed' });
  assert.deepEqual(raises(at), [20]);
  at.refused(to(30));
  go(at, to(20), to(30), to(40));
  assert.deepEqual(at.moves(), [FOLD, CALL], 'the blind, and three raises');
  sweep(go(at, CALL, CALL));
  assert.deepEqual(raises(at), [10]);
  sweep(go(at, CHECK, CHECK, CHECK));
  assert.deepEqual(raises(at), [20]);
  const two = rig([1000, 1000], { limit: 'fixed' });
  go(two, to(20), to(30), to(40), to(50), to(60), to(70));
  assert.equal(two.state.bet, 70, 'two alone may go on for ever');
});
test('fixed bets: all in for less than half is made whole, half or more counts as a bet', () => {
  const less = rig([1000, 1000, 24], { limit: 'fixed' });
  go(less, to(20), CALL, to(24));
  assert.deepEqual(less.moves(), [FOLD, CALL], 'whoever answered the 20 may not raise again');
  const fresh = rig([1000, 24, 1000], { limit: 'fixed' });
  go(fresh, to(20), to(24));
  assert.deepEqual(raises(fresh), [30], 'made whole');
  const half = rig([1000, 25, 1000], { limit: 'fixed' });
  go(half, to(20), to(25));
  assert.deepEqual(raises(half), [35]);
  go(half, CALL);
  assert.deepEqual(raises(half), [35], 'and it may be raised again');
});
test('with nothing to pay you check, you do not fold', () => {
  const at = rig([500, 500]);
  go(at, CALL);
  assert.match(at.refused(FOLD), /Check instead/);
  assert.match(at.refused(CALL), /Check instead/);
});

// ---------- the pot ----------

test('side pots: each wins only what they matched', () => {
  assert.deepEqual(potsOf([50, 200, 500, 500, 20], [false, false, false, false, true]), [{ amount: 220, seats: [0, 1, 2, 3] }, { amount: 450, seats: [1, 2, 3] }, { amount: 600, seats: [2, 3] }]);
  const at = rig([100, 300, 1000], {}, ['As Ad', 'Ks Kd', '7c 2d'], 'Ac Kh 4d 9s 10c');
  sweep(go(at, to(100), to(300), CALL));
  // Aces take 300, kings the 400 of the side pot.
  assert.deepEqual(at.state.end?.won, [300, 400, 0]);
  assert.deepEqual(at.state.stacks, [300, 400, 700]);
  assert.equal(at.state.end?.from, 0);
});
test('what nobody answers comes back', () => {
  const at = rig([1000, 1000, 200], {}, ['7c 2d', 'As Ad', 'Ks Kd'], '3c 4d 8h 9s 10c');
  sweep(go(at, FOLD, to(1000), CALL));
  assert.deepEqual(at.state.stacks, [1000, 1200, 0]);
  assert.equal(at.state.end?.pots[0]?.amount, 400);
  const quiet = rig([500, 500]);
  sweep(go(quiet, to(200), FOLD));
  assert.deepEqual(quiet.state.stacks, [510, 490]);
  assert.equal(quiet.state.end?.how, 'fold');
});
test('equal hands share, and the point left over goes to the first after the button', () => {
  const at = rig([100, 105, 100], {}, ['As Kd', 'Ah Kc', '2c 3d'], 'Qc Jd 10h 4s 5c');
  go(at, CALL, FOLD, CHECK);
  sweep(at);
  while (at.turn.length === 1) go(at, CHECK), at.turn.length || sweep(at);
  // Seat 1 folded 5: the pot is 25, seat 0 has the best hand.
  assert.deepEqual(at.state.end?.won, [25, 0, 0]);
  const shared = rig([100, 100, 100], {}, ['As Kd', '2c 3d', 'Ah Kc'], 'Qc Jd 10h 4s 5c');
  go(shared, CALL, FOLD, CHECK);
  sweep(shared);
  while (shared.turn.length === 1) go(shared, CHECK), shared.turn.length || sweep(shared);
  assert.deepEqual(shared.state.end?.won, [12, 0, 13]);
});
test('points are neither made nor lost', () => {
  for (let seed = 1; seed <= (FULL ? 200 : 30); seed++) {
    const luck = rngOver(seeded(seed, 1, 1, 1));
    const seats = 2 + (seed % 5);
    const at = start(game, { stack: 20, hands: 0, rise: 4, limit: ['no', 'pot', 'fixed'][seed % 3]! }, { seats, seed }) as At;
    while (!at.over) {
      const { stacks, put, end } = at.state;
      assert.equal([...stacks, ...(end ? [] : put)].reduce((a, b) => a + b, 0), seats * 200);
      if (at.turn.length) at.play(luck.pick(at.moves()));
      else sweep(at);
    }
    assert.deepEqual([...at.over.scores!].sort((a, b) => b - a).slice(0, 2), [seats * 200, 0]);
  }
});

// ---------- the end, and what is seen ----------

test('cards are shown when the last bet is answered, and stay hidden when all others fold', () => {
  const at = rig([500, 500], {}, ['As Ad', 'Ks Kd'], '2c 3d 7h 9s Jc');
  assert.deepEqual(at.view(0).cards, [cards('As Ad'), [null, null]]);
  assert.equal(at.view(null).ask, null);
  sweep(go(at, to(50), FOLD));
  assert.deepEqual(at.view(1).cards[0], [null, null]);
  const shown = rig([500, 500], {}, ['As Ad', 'Ks Kd'], '2c 3d 7h 9s Jc');
  sweep(go(shown, to(500), CALL));
  assert.deepEqual(shown.view(null).cards, [cards('As Ad'), cards('Ks Kd')]);
  assert.equal(shown.state.end?.shown[0]?.name, 'Pair of aces');
});
test('whoever folded still sees their own cards, and what they gave up; nobody else does', () => {
  const at = rig([500, 500, 500], {}, ['As Ad', 'Ks Kd', 'Qs Qd'], 'Ac Ah 7h 9s Jc');
  sweep(go(at, FOLD, to(500), CALL));
  assert.deepEqual(at.view(0).cards[0], cards('As Ad'));
  assert.equal(at.view(0).mine, 'Four aces');
  for (const seat of [1, 2, null]) assert.deepEqual(at.view(seat).cards[0], [null, null]);
});
test('whoever is out may have the rest played fast; nobody else may ask for it', () => {
  const at = rig([500, 500, 100], {}, ['As Ad', 'Ks Kd', 'Qs Qd'], '2c 3d 7h 9s Jc');
  sweep(go(at, to(100), FOLD, CALL));
  assert.deepEqual(at.moves(2), [NEXT, { do: 'rush' }]);
  assert.deepEqual(at.moves(0), [NEXT]);
  assert.match(at.refused({ do: 'rush' }, 0), /whoever is out/);
  const slow = game.pace!(at.state, 0, 1);
  at.play({ do: 'rush' }, 2);
  assert.equal(at.state.hand, 3);
  at.wait(100);
  assert.equal(at.turn.length, 1);
  assert.ok(game.pace!(at.state, at.turn[0]!, 1) < 200);
  sweep(go(at, FOLD));
  assert.ok(game.pace!(at.state, 0, 1) < slow);
});
test('it ends when nobody else has points, or after the last hand', () => {
  const at = rig([500, 500], {}, ['As Ad', 'Ks Kd'], '2c 3d 7h 9s Jc');
  sweep(go(at, to(500), CALL));
  assert.deepEqual(at.over, { winners: [0], reason: 'Nobody else has any points left', scores: [1000, 0] });
  const five = start(game, { hands: 5 }) as At;
  for (let hand = 1; hand <= 5; hand++) {
    // Nobody bets, and the same cards for both: every pot is shared.
    const { bigSeat } = five.state;
    five.state.cards = [cards('As Kd'), cards('Ah Kc')];
    five.state.deck = cards('Qc Jd 10h 4s 5c');
    assert.notDeepEqual(five.turn, [bigSeat]);
    while (five.turn.length < 2 && !five.over) five.turn.length ? five.play(five.moves().find((move) => move.do === 'check' || move.do === 'call')!) : sweep(five);
    if (hand < 5) five.play(NEXT).wait(5000);
  }
  assert.deepEqual(five.over, { winners: [0, 1], reason: 'Most points after 5 hands', scores: [500, 500] });
});
test('to the last one, the blinds have to rise', () => {
  assert.match(game.check!({ cards: 'holdem', limit: 'no', stack: 50, rise: 0, hands: 0 }) ?? '', /rise/);
});
test('a table: anyone deals the next hand, and nothing is taken back', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 2 }).must(2, 'sit');
  const first = table.view(1).yourTurn ? 1 : 2, other = 3 - first;
  table.must(first, 'move', { move: FOLD });
  assert.equal(table.view(first).may.undo, false);
  assert.deepEqual(table.view(1).turn, []);
  assert.ok(table.tick());
  assert.equal(table.view(other).game.end.how, 'fold');
  assert.deepEqual([table.view(1).yourTurn, table.view(2).yourTurn], [true, true]);
  table.must(other, 'move', { move: NEXT });
  assert.equal(table.view(1).game.hand, 2);
  assert.ok(table.tick());
  assert.equal(table.view(1).turn.length, 1);
});
/** What the computer players do in the first hands of many tables of four, with 50 big blinds each. */
function watch(level: 1 | 2 | 3, hands: number) {
  const seen = { wars: 0, bets: 0, moves: 0, pairs: 0 };
  for (let seed = 1; seed <= hands; seed++) {
    const at = start(game, {}, { seats: 4, seed }) as At;
    const rng = rngOver(seeded(seed, 9, 4, 5));
    while (at.state.phase !== 'end') {
      if (!at.turn.length) {
        sweep(at);
        continue;
      }
      const [seat] = at.turn as [number];
      const { board } = at.state;
      const move = game.bot(at.view(seat), { seat, level, options: at.options as never, moves: at.moves(), rng })!;
      if (board.length) {
        seen.moves++;
        if (move.do === 'raise') {
          seen.bets++;
          if (kindOf(worth(at.state.cards[seat]!, board, 'holdem')) < TWO_PAIR) seen.pairs++;
        }
      }
      at.play(move);
    }
    if (at.state.end!.how === 'show' && at.state.put.filter((put, seat) => put === 500 && !at.state.folded[seat]).length > 1) seen.wars++;
  }
  return seen;
}
test('computer players seldom play for everything: under 5 hands in a hundred at Easy, under 3 above', () => {
  const hands = FULL ? 1000 : 300;
  for (const [level, most] of [[1, 5], [2, 3], [3, 3]] as const) {
    const { wars } = watch(level, hands);
    assert.ok(wars * 100 < most * hands, `level ${level}: ${wars} of ${hands}`);
  }
});
test('the easy computer player bets only two pair or better, and seldom', () => {
  const { bets, moves, pairs } = watch(1, 200);
  assert.equal(pairs, 0);
  assert.ok(bets * 100 < 15 * moves, `${bets} of ${moves}`);
});
test('no computer player pays all it has for one pair, or for ace and five', () => {
  for (const level of [1, 2, 3] as const) for (let luck = 1; luck <= 20; luck++) {
    const answer = (at: At) => {
      const [seat] = at.turn as [number];
      return game.bot(at.view(seat), { seat, level, options: at.options as never, moves: at.moves(), rng: rngOver(seeded(luck, 2, 3, 4)) });
    };
    const early = go(rig([500, 500, 500], {}, ['Ks Kd', 'As 5s', '7c 2d']), to(155));
    assert.notEqual((answer(early) as { to?: number }).to, 500);
    const after = rig([500, 500], {}, ['Js Jd', 'As 3c'], '3h 8d 6s 7c Jc');
    sweep(go(after, to(30), CALL));
    go(after, CHECK, to(470));
    assert.deepEqual(answer(after), FOLD);
  }
});
test('each level of computer player takes points from the one below', () => {
  // Two play each deal twice, once in each seat, so that good cards help both.
  const against = (strong: 1 | 2 | 3, weak: 1 | 2 | 3, deals: number): number => {
    let net = 0;
    for (let deal = 0; deal < deals; deal++) for (const seat of [0, 1]) {
      const at = start(game, {}, { seed: 700 + deal }) as At;
      const rng = rngOver(seeded(deal, 6, 7, 8));
      while (!at.over) {
        if (!at.turn.length) sweep(at);
        else {
          const [who] = at.turn as [number];
          at.play(game.bot(at.view(who), { seat: who, level: who === seat ? strong : weak, options: at.options as never, moves: at.moves(), rng })!);
        }
      }
      net += at.state.stacks[seat]! - 500;
    }
    return net;
  };
  assert.ok(against(2, 1, FULL ? 60 : 20) > 0);
  if (FULL) assert.ok(against(3, 2, 80) > 0);
});
test('going all in every time does not beat the computer players', () => {
  for (const level of [1, 2, 3] as const) {
    let net = 0;
    for (let deal = 0; deal < 100; deal++) for (const seat of [0, 1]) {
      const at = start(game, {}, { seed: 300 + deal }) as At;
      const rng = rngOver(seeded(deal, 5, 6, 7));
      while (!at.over) {
        if (!at.turn.length) sweep(at);
        else {
          const [who] = at.turn as [number];
          at.play(who === seat ? game.bot(at.view(who), { seat: who, level, options: at.options as never, moves: at.moves(), rng })! : at.moves().at(-1)!);
        }
      }
      net += at.state.stacks[seat]! - 500;
    }
    assert.ok(net > 0, `level ${level}: ${net}`);
  }
});
