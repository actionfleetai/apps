import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, CLUBS, copy, DIAMONDS, HEARTS, SPADES, type Card, type Value } from '../../kit/rules/index.ts';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { game, type Move, type State } from './rules.ts';

// At the same pace the cards decide: what the hard computer has over the others is mostly how fast it sees.
// So it is measured against the clock, below.
testGame(game, import.meta.url, { longest: 4000, beats: null });

/** Cards by the number on them: 1 is an ace, 13 a king. */
const of = (suit: number) => (number: number): Card => cardOf(suit, number - 1);
const c = of(CLUBS), d = of(DIAMONDS), h = of(HEARTS), s = of(SPADES);
const JOKER = 52;
type At = Trial<State, Move>;
const some = (hand: (Card | null)[]) => hand.filter((card) => card !== null);
const all = ({ hands, stocks, spare, piles }: State): Card[] => [...hands.flatMap(some), ...stocks.flat(), ...spare, ...piles.flat()];

/** A game that is on, with these hands and these cards on top in the middle. */
function set(hands: Card[][], tops: Card[], { options = {}, stocks = [[c(9), c(9)], [d(9), d(9)]], spare = [s(3), s(6), s(9), s(12)] }: { options?: Record<string, Value>; stocks?: Card[][]; spare?: Card[] } = {}): At {
  const at = start<State, Move>(game, { piles: tops.length, ...options }) as At;
  Object.assign(at.state, { phase: 'play', ready: [true, true], hands, stocks, spare, piles: tops.map((card) => [card]), by: tops.map(() => -1) });
  return at;
}
const cards = (at: At, seat = 0) => [...new Set(at.moves(seat).map((move) => move.card))];
const begin = (at: At) => {
  at.play({ ready: true }, 0).play({ ready: true }, 1);
  return at.wait(5000);
};

test('the deal: twenty each, the rest to turn, nothing in the middle until both are ready', () => {
  for (const [options, packed] of [[{}, 52], [{ hand: 4, piles: 3 }, 52], [{ jokers: true, piles: 4 }, 54]] as const) {
    const at = start<State, Move>(game, options) as At;
    const { hands, stocks, piles, o } = at.state;
    for (const seat of [0, 1]) assert.deepEqual([hands[seat]!.length, stocks[seat]!.length], [o.hand, 20 - o.hand]);
    assert.ok(piles.every((pile) => !pile.length));
    assert.equal(new Set(all(at.state)).size, packed);
    at.play({ ready: true }, 0);
    assert.deepEqual(at.turn, [1]);
    at.refused({ ready: true }, 0);
    at.wait(60_000);
    assert.equal(at.state.phase, 'deal', 'nobody is hurried');
    at.play({ ready: true }, 1);
    assert.deepEqual(at.turn, []);
    at.wait(5000);
    assert.equal(piles.length, o.piles);
    assert.ok(at.state.piles.every((pile) => pile.length === 1));
    assert.equal(new Set(all(at.state)).size, packed);
  }
});

test('one up or one down, whatever the suit; ace and king are neighbours', () => {
  const at = set([[h(6), c(8), d(7), h(9)], [c(2)]], [s(7), s(13)]);
  assert.deepEqual(cards(at), [h(6), c(8)]);
  at.refused({ card: d(7), pile: 0 });
  at.refused({ card: h(6), pile: 1 });
  at.refused({ card: h(6), pile: 2 });
  at.refused({ card: h(6) });
  at.refused({ card: c(2), pile: 0 });
  at.refused({ card: h(6), pile: 0, ready: true });
  assert.deepEqual(cards(set([[h(1), h(12), h(2)], [c(5)]], [s(13), s(13)])), [h(1), h(12)]);
  assert.deepEqual(cards(set([[h(13), h(2), h(3)], [c(5)]], [s(1), s(1)])), [h(13), h(2)]);
});

test('both play at once, in any order', () => {
  const at = set([[h(6), h(5), h(4)], [c(8), c(9), c(3)]], [s(7), s(10)]);
  assert.deepEqual(at.turn, [0, 1]);
  at.play({ card: h(6), pile: 0 }, 0).play({ card: h(5), pile: 0 }, 0).play({ card: c(9), pile: 1 }, 1).play({ card: h(4), pile: 0 }, 0).play({ card: c(3), pile: 0 }, 1);
  assert.deepEqual(at.state.piles, [[s(7), h(6), h(5), h(4), c(3)], [s(10), c(9)]]);
  assert.deepEqual(at.state.by, [1, 1]);
});

test('too late: a card for a pile that has changed is refused, and says what lies there now', () => {
  const at = set([[h(6)], [c(8), c(5)]], [s(7), s(2)]);
  at.play({ card: c(8), pile: 0 }, 1);
  assert.match(at.refused({ card: h(6), pile: 0 }, 0), /8♣ now/);
  // It may still fit the new card: then the pile it was meant for takes it.
  const still = set([[h(8)], [c(8), c(5)]], [s(7), s(2)], { options: { doubles: true } });
  still.play({ card: c(8), pile: 0 }, 1).play({ card: h(8), pile: 0 }, 0);
});

test('a card that comes too late is refused as stale, which the page passes over without a word', () => {
  const code = (at: At, move: Move) => (game.play(copy(at.state), 0, move, at.ctx()) as { refuse: string }).refuse;
  const at = set([[h(6)], [c(8), c(5)]], [s(7), s(2)]);
  at.play({ card: c(8), pile: 0 }, 1);
  assert.equal(code(at, { card: h(6), pile: 0 }), 'stale', 'the pile has changed');
  assert.equal(code(at, { card: h(9), pile: 0 }), 'stale', 'played already');
  at.state.phase = 'turning';
  assert.equal(code(at, { card: h(6), pile: 0 }), 'stale', 'new cards are coming');
  assert.equal(code(at, { card: h(6), pile: 7 }), 'pile');
  assert.equal(code(at, { card: 'x' } as unknown as Move), 'card');
});

test('a table takes moves of both that were sent at the same time', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { options: {}, seats: 2, seat: 0 }).must(2, 'sit').must(1, 'move', { move: { ready: true } }).must(2, 'move', { move: { ready: true } });
  while (!table.view(1).turn.length) assert.ok(table.tick());
  const { n } = table.view(1);
  let sent = 0;
  for (const who of [1, 2]) {
    const view = table.view(who);
    if (!view.moves?.length) continue;
    const said = table.send(who, 'move', { move: view.moves[0], n: table.view(1).turn.length > 1 ? n : table.view(1).n });
    assert.ok(said.ok, JSON.stringify(said));
    sent++;
  }
  assert.ok(sent > 0);
});

test('a card played is replaced in its place, until the stock is empty', () => {
  const at = set([[h(6), h(12)], [c(2)]], [s(7), s(7)], { stocks: [[c(5)], [d(9)]] });
  at.play({ card: h(6), pile: 0 });
  assert.deepEqual(at.state.hands[0], [c(5), h(12)]);
  assert.deepEqual(at.state.stocks[0], []);
  at.play({ card: c(5), pile: 0 });
  assert.deepEqual(at.state.hands[0], [null, h(12)]);
});

test('doubles: a card goes on its own rank, only with that rule', () => {
  assert.deepEqual(cards(set([[h(7), h(2)], [c(6)]], [s(7), s(10)])), []);
  assert.deepEqual(cards(set([[h(7), h(2)], [c(6)]], [s(7), s(10)], { options: { doubles: true } })), [h(7)]);
});

test('jokers go on anything, and anything goes on them', () => {
  const at = set([[JOKER, h(2)], [c(9)]], [s(7), s(5)], { options: { jokers: true } });
  assert.deepEqual(at.moves(0), [{ card: JOKER, pile: 0 }, { card: JOKER, pile: 1 }]);
  at.play({ card: JOKER, pile: 0 });
  assert.ok(at.moves(0).some((move) => move.card === h(2) && move.pile === 0));
  assert.ok(at.moves(1).some((move) => move.card === c(9) && move.pile === 0));
});

test('one who is stuck waits; when both are, new cards come by themselves', () => {
  const at = set([[h(6), h(12)], [c(2)]], [s(7), s(7)], { stocks: [[], []] });
  assert.deepEqual(at.turn, [0]);
  at.wait(60_000);
  assert.equal(at.state.turned, 0, 'not while someone can play');
  at.play({ card: h(6), pile: 0 });
  assert.deepEqual([at.state.phase, at.turn], ['turning', []]);
  assert.match(at.refused({ card: h(12), pile: 0 }, 0), /new cards/);
  at.wait(3000);
  assert.deepEqual(at.state.piles.map((pile) => pile.at(-1)), [s(12), s(9)]);
  assert.deepEqual([at.state.spare, at.state.by, at.state.turned], [[s(3), s(6)], [-1, -1], 1]);
});

test('with none left to turn, all but the tops are shuffled and used again', () => {
  const at = set([[h(6), h(13)], [c(13)]], [s(7), s(7)], { stocks: [[], []], spare: [d(6)] });
  at.state.piles = [[c(7), d(7), s(7)], [h(7), h(9)]];
  at.play({ card: h(6), pile: 0 });
  const before = all(at.state).sort();
  at.wait(3000);
  assert.deepEqual(all(at.state).sort(), before);
  assert.deepEqual(at.state.piles.map((pile) => [pile[0], pile.length]), [[h(6), 2], [h(9), 2]]);
  assert.equal(at.state.spare.length, 3);
});

test('the first to play all cards wins, though the other could play on', () => {
  const at = set([[h(6), null as unknown as Card], [c(8)]], [s(7), s(7)], { stocks: [[], [d(3)]] });
  at.play({ card: h(6), pile: 1 });
  assert.deepEqual(at.over, { winners: [0], reason: 'All cards played' });
  assert.deepEqual(at.turn, []);
});

test('a game that goes on for ever is stopped: the fewest cards win, then whoever played last', () => {
  for (const [mine, last, winner] of [[[h(6)], -1, 0], [[h(6), h(5), h(4)], -1, 1], [[h(6), h(5)], 1, 1], [[h(6), h(5)], 0, 0]] as const) {
    const at = set([[...mine], [c(8), c(9)]], [s(1), s(1)], { stocks: [[], []] });
    Object.assign(at.state, { phase: 'turning', turned: 60, last });
    at.wakes = 1;
    at.wait(1);
    assert.deepEqual(at.over!.winners, [winner]);
    assert.match(at.over!.reason, mine.length === 2 ? /too long, and whoever played last wins/ : /too long, and the fewest cards left win/);
  }
});

test('a match: games are dealt until someone has won most of them', () => {
  const at = start<State, Move>(game, { best: 3 }) as At;
  for (const [seat, wins] of [[0, [1, 0]], [1, [1, 1]], [0, [2, 1]]] as const) {
    begin(at);
    Object.assign(at.state, { phase: 'play', hands: seat ? [[c(2)], [h(6)]] : [[h(6)], [c(2)]], stocks: [[], []], piles: [[s(7)], [s(7)]] });
    at.play({ card: h(6), pile: 0 }, seat);
    assert.deepEqual(at.state.wins, wins);
    if (wins[0] < 2) {
      assert.equal(at.over, null);
      assert.deepEqual(at.turn, [0, 1]);
      assert.deepEqual(at.view(1).hands[0], at.state.hands[0], 'what was left is shown');
    }
  }
  assert.deepEqual(at.over, { winners: [0], reason: 'First to win 2 games', scores: [2, 1] });
});

test('nobody sees the other hand or the stocks', () => {
  const at = begin(start<State, Move>(game, {}) as At);
  assert.equal(at.view(0).hands[1], null);
  assert.deepEqual(at.view(null).hands, [null, null]);
  assert.deepEqual(at.view(0).stocks, [15, 15]);
  assert.equal(at.view(0).spare, 10);
});

test('one screen for two: seat 1 lends its hand, and nobody can take one', () => {
  const alone = begin(start<State, Move>(game, {}) as At);
  alone.refused({ lend: true }, 0);
  alone.refused({ lend: true }, 1);
  alone.refused({ ready: true, other: true }, 0);
  const at = start<State, Move>(game, {}) as At;
  at.refused({ lend: true }, 0);
  at.play({ lend: true }, 1);
  assert.deepEqual(at.turn, [0]);
  assert.deepEqual(at.view(0).hands[1], at.state.hands[1]);
  assert.equal(at.view(1).hands[0], null);
  at.play({ ready: true, other: true }).play({ ready: true });
  at.wait(5000);
  Object.assign(at.state, { phase: 'play', hands: [[c(2)], [h(6), h(10)]], piles: [[s(7)], [s(7)]] });
  assert.deepEqual(at.turn, [0], 'though only the other hand has a card to play');
  at.refused({ card: h(6), pile: 0 });
  at.play({ card: h(6), pile: 0, other: true });
  assert.equal(at.state.by[0], 1);
});

test('one screen for two at a table: the first seat speaks for both, to the end', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { options: {}, seats: 2, same: true });
  assert.equal(table.view(1).seat, 1);
  table.must(1, 'move', { move: { lend: true } });
  for (let n = 0; n < 2000 && table.view(1).phase === 'play'; n++) {
    const { moves, seat } = table.view(1);
    assert.equal(seat, 0);
    if (moves) table.must(1, 'move', { move: moves[n % moves.length] });
    else assert.ok(table.tick());
  }
  assert.equal(table.view(1).phase, 'over');
});

test('someone who plays a card every two seconds beats the easy computer, and loses to the hard one', () => {
  const won = (level: number, options: Record<string, Value> = {}): number => {
    const table = new TestTable(game);
    table.must(1, 'open', { options, seats: 2, seat: 0, bots: level }).must(1, 'move', { move: { ready: true } });
    let wins = 0, next = 0;
    for (let games = 0; games < 30; ) {
      const { phase, moves, result } = table.view(1);
      if (phase === 'over') {
        wins += Number(result!.winners[0] === 0);
        games++;
        if (games === 30) break;
        // Another table, so that the seats stay as they are.
        table.desk = new TestTable(game).desk;
        table.must(1, 'open', { options, seats: 2, seat: 0, bots: level }).must(1, 'move', { move: { ready: true } });
        next = 0;
        continue;
      }
      next = moves ? next || table.now + 2000 : 0;
      const due = table.desk.next();
      if (moves && (!due || due.at > next)) {
        table.now = next;
        next = 0;
        table.must(1, 'move', { move: moves[0] });
      } else table.tick();
    }
    return wins;
  };
  const [easy, medium, hard] = [won(1), won(2), won(3)];
  assert.ok(easy >= 22 && hard <= 8 && easy > medium && medium > hard, `won ${easy}, ${medium} and ${hard} of 30`);
  assert.ok(won(3, { pace: 'slow' }) > hard && won(1, { pace: 'quick' }) < easy, 'its speed is an option');
});

test('the hard computer plays the card that leads to more', () => {
  const at = set([[h(6), h(8), h(9), h(10)], [c(2)]], [s(7), s(2)]);
  const view = copy(at.view(0));
  const move = game.bot(view, { seat: 0, level: 3, options: at.options as never, moves: at.moves(0), rng: at.ctx().rng });
  assert.deepEqual(move, { card: h(8), pile: 0 });
});
