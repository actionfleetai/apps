import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, CLUBS, DIAMONDS, HEARTS, SPADES, copy, rngOver, seeded, type Card } from '../../kit/rules/index.ts';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { weigh } from './bot.ts';
import { isDone, isNatural, sumOf, total } from './hand.ts';
import { game, type Act, type Move, type State } from './rules.ts';

// Ten hands are few, and luck decides many of them.
testGame(game, import.meta.url, { longest: 6000, beats: 6 });

type Asked = Record<string, number | string | boolean>;
/** Cards by the number on them: 1 is an ace, 11 a jack, 12 a queen, 13 a king. */
const of = (suit: number) => (number: number): Card => cardOf(suit, number - 1);
const c = of(CLUBS), d = of(DIAMONDS), h = of(HEARTS), s = of(SPADES);
const PONTOON: Asked = { natural: 'two', tie: 'dealer', double: 'buy', five: true, least: 15, hole: 'both', words: 'twist' };

/** Cards of other packs, to lie under those that matter: so many that nothing is shuffled. */
const UNDER = [10, 11].flatMap((deck) => Array.from({ length: 52 }, (_, n) => deck * 64 + n));

/** A table with everyone's stake down, dealt these cards: one round of seats and dealer, a second, then as they are drawn. */
function dealt(cards: Card[], { options = {}, stakes = [10] }: { options?: Asked; stakes?: number[] } = {}): Trial<State, Move> {
  const at = start(game, { decks: 1, ...options }, { seats: stakes.length }) as Trial<State, Move>;
  at.state.shoe = [...UNDER, ...[...cards].reverse()];
  at.state.packs = 12;
  stakes.forEach((stake, seat) => at.play(at.state.o.count === 'wins' ? { ready: true } : { stake }, seat));
  return at;
}
const acts = (at: Trial<State, Move>) => at.moves().map((move) => move.act);
const ends = (at: Trial<State, Move>, seat = 0) => at.state.seats[seat]!.hands.map((hand) => hand.end);
const winners = (at: Trial<State, Move>) => at.over?.winners;
const points = (at: Trial<State, Move>) => at.state.seats.map((one) => one.score);

test('what cards count: an ace is 11 until that is too much', () => {
  const count = (...cards: Card[]) => total(sumOf(cards));
  assert.equal(count(h(1), h(6)), 17);
  assert.equal(count(h(1), h(6), c(9)), 16);
  assert.equal(count(h(1), c(1)), 12);
  assert.equal(count(h(1), c(1), c(9)), 21);
  assert.equal(count(h(13), c(12), c(11)), 30);
  assert.ok(isNatural([c(1), d(12)]) && !isNatural([c(1), d(9)]) && !isNatural([c(7), d(7), h(7)]));
});

test('the deal: two cards each, one of the dealer’s face up, the shoe hidden', () => {
  const at = start(game, {}, { seats: 3 }) as Trial<State, Move>;
  assert.deepEqual(at.turn, [0, 1, 2]);
  assert.deepEqual(at.moves(1), [{ stake: 4 }, { stake: 10 }, { stake: 20 }]);
  for (const seat of [2, 0, 1]) at.play({ stake: 10 }, seat);
  if (at.state.phase === 'play') {
    const seen = at.view(0);
    assert.equal(seen.dealer[1], null);
    assert.equal(seen.shoe, 52 - 8);
    assert.equal('packs' in seen, false);
  }
});

test('hit, stand, and the dealer draws to 17', () => {
  // 10 + 5 against 6 + 10; I draw a 4, the dealer a 3.
  const at = dealt([h(10), c(6), h(5), c(10), d(4), d(3)]);
  at.play({ act: 'hit' }).play({ act: 'stand' });
  assert.deepEqual(at.state.dealer, [c(6), c(10), d(3)]);
  assert.deepEqual(ends(at), ['tie']);
  assert.deepEqual(points(at), [100]);
});

test('over 21 loses at once, even when the dealer would go over too, who then does not draw', () => {
  const at = dealt([h(10), c(6), h(6), c(10), d(9), d(13)]);
  at.play({ act: 'hit' });
  assert.deepEqual(ends(at), ['over']);
  assert.equal(at.state.dealer.length, 2);
  assert.deepEqual(points(at), [90]);
});

test('21 needs no word: the hand stands by itself', () => {
  const at = dealt([h(10), c(6), h(5), c(10), d(6), d(5)], { stakes: [20] });
  at.play({ act: 'hit' });
  assert.equal(at.state.phase, 'stake');
  // The dealer has 21 as well, and that is a tie.
  assert.deepEqual(points(at), [100]);
});

test('a natural wins three for two, at once, and beats another 21', () => {
  const at = dealt([h(1), c(10), h(13), c(6), d(5)], { stakes: [10] });
  assert.deepEqual(ends(at), ['natural']);
  assert.deepEqual(points(at), [115]);
  // Nobody was left to draw against.
  assert.equal(at.state.dealer.length, 2);
  for (const [natural, won] of [['one', 4], ['three', 6], ['two', 8]] as const) assert.deepEqual(points(dealt([h(1), c(9), h(13), c(6)], { options: { natural }, stakes: [4] })), [100 + won]);
  const two = dealt([h(1), h(9), c(10), h(13), h(9), c(6), d(5)], { stakes: [10, 10] });
  assert.deepEqual(two.turn, [1]);
  two.play({ act: 'stand' });
  assert.deepEqual([ends(two, 0), ends(two, 1)], [['natural'], ['lost']]);
});

test('a natural of the dealer’s ends the hand before anyone plays; another ties with it', () => {
  const at = dealt([h(10), h(1), c(13), h(9), d(13), c(1)], { stakes: [20, 20] });
  assert.equal(at.state.phase, 'stake');
  assert.deepEqual([ends(at, 0), ends(at, 1)], [['lost'], ['tie']]);
  assert.deepEqual(points(at), [80, 100]);
});

test('double: one card, twice the stake, no more', () => {
  const at = dealt([h(6), c(6), h(5), c(10), d(10), d(10)]);
  assert.deepEqual(acts(at), ['stand', 'hit', 'double']);
  at.play({ act: 'double' });
  assert.equal(at.state.seats[0]!.hands[0]!.cards.length, 3);
  assert.deepEqual(points(at), [120]);
  assert.ok(!acts(dealt([h(6), c(6), h(6), c(10)], { options: { double: 'nine' } })).includes('double'));
  assert.ok(acts(dealt([h(6), c(6), h(3), c(10)], { options: { double: 'nine' } })).includes('double'));
  const after = dealt([h(2), c(6), h(3), c(10), d(2)]).play({ act: 'hit' });
  assert.deepEqual(acts(after), ['stand', 'hit']);
  after.refused({ act: 'double' });
});

test('double and split need the points', () => {
  const at = start(game, {}, { seats: 1 }) as Trial<State, Move>;
  at.state.seats[0]!.score = 18;
  assert.deepEqual(at.moves(), [{ stake: 4 }, { stake: 10 }]);
  assert.match(at.refused({ stake: 20 }), /do not have/);
  at.state.shoe = [...UNDER, c(10), h(8), c(6), d(8)];
  at.play({ stake: 10 });
  assert.deepEqual(acts(at), ['stand', 'hit']);
  assert.match(at.refused({ act: 'split' }), /points/);
});

test('split: two hands, a stake on each, a card on each; a ten on an ace is no natural', () => {
  const at = dealt([h(8), c(6), d(8), c(10), d(3), d(10), h(13), s(5)]);
  at.play({ act: 'split' });
  const [one, two] = at.state.seats[0]!.hands;
  assert.deepEqual([one!.cards, two!.cards], [[h(8), d(3)], [d(8), d(10)]]);
  // Double on the first: 21 with the king.
  at.play({ act: 'double' }).play({ act: 'stand' });
  assert.deepEqual(at.state.dealer, [c(6), c(10), s(5)]);
  assert.deepEqual(ends(at), ['tie', 'lost']);
  assert.deepEqual(points(at), [90]);

  const aces = dealt([h(1), c(6), d(1), c(10), d(13), d(5), h(12)]);
  aces.play({ act: 'split' });
  // One card each, and it is the dealer's turn: over.
  assert.equal(aces.state.phase, 'stake');
  assert.deepEqual(ends(aces), ['won', 'won']);
  assert.deepEqual(points(aces), [120]);
});

test('split again: up to four hands, or once, or never; a king and a queen count the same', () => {
  const cards = [h(8), c(6), d(8), c(10), c(8), s(8), h(2), h(3), h(4), h(5)];
  const at = dealt(cards, { stakes: [4] });
  at.play({ act: 'split' }).play({ act: 'split' });
  assert.equal(at.state.seats[0]!.hands.length, 3);
  at.play({ act: 'stand' }).play({ act: 'stand' });
  assert.ok(acts(at).includes('split'));
  at.play({ act: 'split' });
  assert.equal(at.state.seats[0]!.hands.length, 4);
  const once = dealt(cards, { options: { split: 1 }, stakes: [4] }).play({ act: 'split' });
  assert.ok(!acts(once).includes('split'));
  assert.ok(!acts(dealt(cards, { options: { split: 0 } })).includes('split'));
  assert.ok(acts(dealt([h(13), c(6), d(12), c(9)])).includes('split'));
});

test('a soft 17: the dealer stands, or hits', () => {
  const cards = [h(10), c(1), h(8), c(6), d(4)];
  const stands = dealt(cards).play({ act: 'stand' });
  assert.equal(stands.state.dealer.length, 2);
  assert.deepEqual(ends(stands), ['won']);
  const hits = dealt(cards, { options: { soft: 'hit' } }).play({ act: 'stand' });
  assert.equal(hits.state.dealer.length, 3);
  assert.deepEqual(ends(hits), ['lost']);
});

test('insurance: offered against an ace, half the stake, won back double', () => {
  const options = { insurance: true };
  const lucky = dealt([h(10), h(10), c(1), h(9), h(8), c(13)], { options, stakes: [20, 20] });
  assert.equal(lucky.state.phase, 'insure');
  assert.deepEqual(lucky.turn, [0, 1]);
  assert.deepEqual(lucky.view(0).dealer, [c(1), null]);
  lucky.play({ insure: false }, 1).play({ insure: true }, 0);
  assert.deepEqual(points(lucky), [100, 80]);
  const not = dealt([h(10), c(1), h(9), c(7)], { options });
  not.play({ insure: true });
  assert.equal(not.state.phase, 'play');
  not.play({ act: 'stand' });
  // 19 beats 18: the stake is won and the insurance is lost.
  assert.deepEqual(points(not), [105]);
  assert.equal(dealt([h(10), c(13), h(9), c(7)], { options }).state.phase, 'play');
  assert.ok(game.check!({ ...lucky.state.o, hole: 'both' }));
});

test('insurance is not offered to someone who cannot pay for it', () => {
  const at = start(game, { insurance: true }, { seats: 1 }) as Trial<State, Move>;
  at.state.seats[0]!.score = 4;
  at.state.shoe = [...UNDER, c(7), h(9), c(1), h(10)];
  at.play({ stake: 4 });
  assert.equal(at.state.phase, 'play');
});

test('what was paid for insurance cannot be staked again', () => {
  const at = start(game, { insurance: true }, { seats: 1 }) as Trial<State, Move>;
  at.state.seats[0]!.score = 24;
  at.state.shoe = [...UNDER, d(10), c(7), h(5), c(1), h(6)];
  at.play({ stake: 10 }).play({ insure: true });
  // 24 less 10 and 5 leaves 9: not enough for another 10.
  assert.deepEqual(acts(at), ['stand', 'hit']);
  assert.match(at.refused({ act: 'double' }), /points/);
});

test('pontoon: stick on 15 or more, nothing of the dealer’s shows, ties are lost', () => {
  const at = dealt([h(10), c(10), h(4), c(7), d(3)], { options: PONTOON });
  assert.deepEqual(at.view(0).dealer, [null, null]);
  assert.deepEqual(acts(at), ['hit', 'double']);
  assert.match(at.refused({ act: 'stand' }), /15/);
  at.play({ act: 'hit' }).play({ act: 'stand' });
  assert.deepEqual(ends(at), ['lost']);
  assert.deepEqual(points(at), [90]);
});

test('pontoon: buy and go on, but not after a twist, nor for a trick that is certain', () => {
  const at = dealt([h(2), c(10), h(3), c(7), d(3), d(2), d(4)], { options: PONTOON });
  at.play({ act: 'double' }).play({ act: 'double' });
  assert.equal(at.state.seats[0]!.hands[0]!.stake, 30);
  // 10 with four cards: the fifth cannot go over.
  assert.deepEqual(acts(at), ['hit']);
  at.play({ act: 'hit' });
  assert.deepEqual(ends(at), ['trick']);
  assert.deepEqual(points(at), [160]);
  const twisted = dealt([h(2), c(10), h(3), c(7), d(3)], { options: PONTOON }).play({ act: 'hit' });
  assert.deepEqual(acts(twisted), ['hit']);
});

test('pontoon: a natural beats a trick, a trick beats 21, and the dealer can have one', () => {
  assert.deepEqual(points(dealt([h(1), c(10), h(13), c(7)], { options: PONTOON })), [120]);
  // The dealer: 2 + 3 + 2 + 4 + 5 = 16, and stops at five cards.
  const at = dealt([h(10), c(2), h(5), c(3), d(6), d(2), d(4), d(5)], { options: PONTOON });
  at.play({ act: 'hit' });
  assert.equal(at.state.dealer.length, 5);
  assert.deepEqual(ends(at), ['lost']);
  const soft = dealt([h(1), c(10), h(2), c(7), d(3), d(5)], { options: PONTOON }).play({ act: 'hit' }).play({ act: 'hit' });
  // 21 with four cards, and a fifth cannot go over: there is still a choice.
  assert.deepEqual(acts(soft), ['stand', 'hit']);
});

test('hands won: no stakes, no doubling, no splitting; alone, more than are lost', () => {
  const at = dealt([h(8), c(6), d(8), c(10), d(2), d(9)], { options: { count: 'wins', hands: 5 } });
  assert.deepEqual(acts(at), ['stand', 'hit']);
  at.play({ act: 'stand' });
  assert.deepEqual(at.state.seats[0]!.score, 0);
  assert.deepEqual(at.state.seats[0]!.lost, 1);
  Object.assign(at.state, { no: 5 });
  assert.deepEqual(at.over, { winners: [], reason: 'Five hands played', scores: [0] });
  Object.assign(at.state.seats[0]!, { score: 2 });
  assert.deepEqual(winners(at), [0]);
});

test('the ways it ends: all hands played, one left with points, nobody left', () => {
  const at = dealt([h(10), h(10), c(6), h(9), h(9), c(13), c(13)], { stakes: [10, 20] }).play({ act: 'stand' }).play({ act: 'stand' });
  assert.equal(at.over, null);
  at.state.no = 10;
  assert.deepEqual(at.over, { winners: [1], reason: 'Ten hands played', scores: [110, 120] });
  at.state.seats[0]!.score = 120;
  assert.deepEqual(winners(at), [0, 1]);
  at.state.no = 4;
  at.state.seats[0]!.score = 2;
  assert.deepEqual(at.over, { winners: [1], reason: 'Nobody else has the points to play on', scores: [2, 120] });
  // Too little for a stake still counts as points.
  at.state.seats[1]!.score = 0;
  assert.deepEqual(at.over, { winners: [0], reason: 'Nobody has the points to play on', scores: [2, 0] });
  at.state.no = 10;
  assert.deepEqual(at.over, { winners: [0], reason: 'Ten hands played', scores: [2, 0] });
  at.state.seats[0]!.score = 0;
  assert.deepEqual(winners(at), []);
  const alone = dealt([h(10), c(6), h(9), c(10), c(10)]).play({ act: 'stand' });
  assert.equal(alone.over, null);
  alone.state.no = 10;
  assert.deepEqual(alone.over!.winners, [0]);
  alone.state.seats[0]!.score = 100;
  assert.deepEqual(alone.over!.winners, []);
  alone.state.seats[0]!.score = 3;
  alone.state.no = 3;
  assert.equal(alone.over!.reason, 'Too few points to play on');
});

test('someone without points sits out, and the others play on', () => {
  const at = start(game, {}, { seats: 3 }) as Trial<State, Move>;
  at.state.seats[1]!.score = 0;
  assert.deepEqual(at.turn, [0, 2]);
  at.play({ stake: 4 }, 0).play({ stake: 4 }, 2);
  assert.deepEqual(at.state.seats.map((one) => one.hands.length), [1, 0, 1]);
});

test('no card is on the table twice, and the cards never run out', () => {
  const luck = rngOver(seeded(1, 2, 3, 4));
  for (let seed = 1; seed < 40; seed++) {
    const at = start(game, { hands: 20, split: 3 }, { seats: 5, seed }) as Trial<State, Move>;
    if (seed % 2) at.state.shoe = [];
    while (!at.over) {
      const seat = luck.pick(at.turn);
      at.play(luck.pick(at.moves(seat)), seat);
      const all = [...at.state.dealer, ...at.state.seats.flatMap((one) => one.hands.flatMap((hand) => hand.cards)), ...at.state.shoe];
      assert.equal(new Set(all).size, all.length);
    }
  }
  const at = dealt([h(10), c(6), h(5), c(10)]);
  at.state.shoe = [];
  at.play({ act: 'hit' });
  assert.ok(at.state.shoe.length >= 45);
});

test('the hint is basic strategy', () => {
  // By the usual table for many packs, where the dealer stands on a soft 17: what to do against 2, 3 … 10, ace.
  const table: [string, Card[], string][] = [
    ['8', [h(5), c(3)], 'HHHHHHHHHH'], ['9', [h(5), c(4)], 'HDDDDHHHHH'], ['10', [h(6), c(4)], 'DDDDDDDDHH'], ['11', [h(6), c(5)], 'DDDDDDDDDH'],
    ['12', [h(10), c(2)], 'HHSSSHHHHH'], ['13', [h(10), c(3)], 'SSSSSHHHHH'], ['16', [h(10), c(6)], 'SSSSSHHHHH'], ['17', [h(10), c(7)], 'SSSSSSSSSS'],
    ['A2', [h(1), c(2)], 'HHHDDHHHHH'], ['A4', [h(1), c(4)], 'HHDDDHHHHH'], ['A6', [h(1), c(6)], 'HDDDDHHHHH'], ['A7', [h(1), c(7)], 'SDDDDSSHHH'], ['A8', [h(1), c(8)], 'SSSSSSSSSS'],
    ['22', [h(2), c(2)], 'PPPPPPHHHH'], ['33', [h(3), c(3)], 'PPPPPPHHHH'], ['44', [h(4), c(4)], 'HHHPPHHHHH'], ['55', [h(5), c(5)], 'DDDDDDDDHH'], ['66', [h(6), c(6)], 'PPPPPHHHHH'],
    ['77', [h(7), c(7)], 'PPPPPPHHHH'], ['88', [h(8), c(8)], 'PPPPPPPPPP'], ['99', [h(9), c(9)], 'PPPPPSPPSS'], ['TT', [h(10), c(13)], 'SSSSSSSSSS'], ['AA', [h(1), c(1)], 'PPPPPPPPPP'],
  ];
  const letter: Record<Act, string> = { hit: 'H', stand: 'S', double: 'D', split: 'P' };
  for (const [name, [one, two], want] of table) {
    [2, 3, 4, 5, 6, 7, 8, 9, 10, 1].forEach((up, n) => {
      const at = dealt([one!, d(up), two!, d(up === 1 ? 5 : up === 10 ? 6 : 10)], { options: { decks: 6 }, stakes: [4] });
      const moves = weigh(at.view(0), 0, at.moves());
      // Packs without end, as it reckons with, turn a few of the closest calls: they differ by less than a hundredth of a stake.
      const wanted = moves.find(({ move }) => letter[move.act!] === want[n])!;
      assert.ok(moves[0]!.worth - wanted.worth < 100, `${name} against ${up}: ${JSON.stringify(moves)}`);
    });
  }
});

test('the hint in pontoon: twist where a card cannot hurt, and go for five', () => {
  const at = dealt([h(10), c(10), h(6), c(7)], { options: PONTOON });
  const best = (one: Trial<State, Move>) => weigh(one.view(0), 0, one.moves())[0]!.move.act;
  assert.equal(best(at), 'stand');
  assert.equal(best(dealt([h(1), c(10), h(2), c(7), d(3), d(5)], { options: PONTOON }).play({ act: 'hit' }).play({ act: 'hit' })), 'hit');
  assert.equal(best(dealt([h(5), c(10), h(6), c(7)], { options: PONTOON })), 'double');
});

test('played well, the dealer’s edge is a small one', () => {
  const rng = rngOver(seeded(7, 7, 7, 7));
  let won = 0, staked = 0;
  for (let seed = 0; seed < 400; seed++) {
    const at = start(game, { decks: 6, hands: 20 }, { seats: 5, seed }) as Trial<State, Move>;
    // Every seat plays the same stake, whatever happened before.
    while (at.state.no < 10 || at.state.phase !== 'stake') {
      const seat = at.turn[0]!;
      const view = at.view(seat);
      if (at.state.phase === 'stake') {
        for (const one of at.state.seats) one.score = 100;
        at.play({ stake: 10 }, seat);
        if (at.state.phase !== 'stake' || !at.state.seats.some((one) => one.next)) staked += 50;
      } else at.play(game.bot(view, { seat, level: 3, options: at.options as never, moves: at.moves(), rng })!, seat);
      if (at.state.phase === 'stake' && at.state.seats.every((one) => one.next === null) && at.state.no) won += at.state.seats.reduce((all, one) => all + one.won, 0);
    }
  }
  assert.ok(Math.abs(won) * 100 < staked * 4, `${won} of ${staked}`);
});

test('a table: the dealer’s hidden card does not reach the page', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 2, bots: 2, options: {} });
  table.must(1, 'move', { move: { stake: 10 } });
  while (table.view(1).game.phase === 'stake') assert.ok(table.tick());
  const { game: seen } = table.view(1);
  if (!seen.shown) assert.equal(seen.dealer[1], null);
  assert.ok(isDone(seen.o, sumOf([h(10), c(1)])));
  assert.equal(table.send(1, 'undo').ok, false);
  assert.ok(copy(seen).seats.length === 2);
});
