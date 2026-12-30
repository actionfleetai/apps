import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardName, cardOf, CLUBS, DIAMONDS, HEARTS, JACK, rank, rngOver, seeded, SPADES, type Card } from '../../kit/rules/index.ts';
import { start, testGame, type Trial } from '../../kit/test/harness.ts';
import { counts, scoreOf, tally, total } from './count.ts';
import { game, type Move, type State } from './rules.ts';

testGame(game, import.meta.url, { longest: 2000, beats: 7 });

/** Cards by the number on them: 1 is an ace, 11 a jack, 12 a queen, 13 a king. */
const of = (suitOf: number) => (number: number): Card => cardOf(suitOf, number - 1);
const c = of(CLUBS), d = of(DIAMONDS), h = of(HEARTS), s = of(SPADES);

type At = Trial<State, Move>;
/** At the play, with these hands and this starter. Seat 0 deals, so seat 1 leads. */
function set(options: Record<string, number | string>, hands: Card[][], starter: Card, crib: Card[] = [c(2), d(4), h(6), s(12)]): At {
  const at = start(game, options, { seats: hands.length }) as At;
  Object.assign(at.state, {
    dealer: 0, phase: 'play', turn: 1, hands, left: hands.map((hand) => [...hand]), starter, extra: [], pegs: hands.map(() => [0, -1]),
    laid: hands.map((_, seat) => (seat ? crib.slice(seat + 1, seat + 2) : crib.slice(0, 2))),
  });
  at.state.laid[hands.length - 1]!.push(...crib.slice(hands.length + 1));
  at.notes = [];
  return at;
}
const scores = (at: At) => at.state.pegs.map((_, seat) => scoreOf(at.state, seat));
const cards = (at: At, ...played: Card[]) => played.reduce((all, card) => all.play({ card }), at);
/** Plays whatever is left, and on to the counting. */
function toShow(at: At): At {
  while (at.state.phase === 'play') at.play(at.moves()[0]!);
  at.state.pegs = at.state.pegs.map(() => [0, -1]);
  return at;
}
const kinds = (hand: Card[], starter: Card, crib = false) => tally(hand, starter, crib).map((line) => `${line.kind} ${line.points}`).sort();

test('hands of the books', () => {
  const worth: [Card[], Card, number][] = [
    [[h(5), s(5), c(5), d(11)], d(5), 29],
    [[h(5), s(5), c(5), d(11)], h(4), 14],
    [[c(4), d(4), h(5), s(5)], c(6), 24],
    [[c(7), d(7), h(8), s(8)], c(9), 24],
    [[c(7), d(8), h(8), s(9)], c(13), 12],
    [[c(1), d(2), h(3), s(3)], c(3), 15],
    [[c(2), d(4), h(6), s(8)], c(10), 0],
    [[c(3), d(3), h(3), s(3)], c(9), 24],
    [[c(6), d(7), h(8), s(9)], c(5), 9],
  ];
  for (const [hand, starter, points] of worth) assert.equal(total(tally(hand, starter)), points, [...hand, starter].map(cardName).join(' '));
});

test('each combination has a line of its own', () => {
  assert.deepEqual(kinds([h(5), s(5), c(5), d(11)], d(5)), [...Array(8).fill('fifteen 2'), 'nobs 1', 'pair 12']);
  assert.deepEqual(kinds([c(3), d(4), h(5), s(5)], c(13)), ['fifteen 2', 'fifteen 2', 'pair 2', 'run 3', 'run 3']);
  assert.deepEqual(kinds([c(1), d(2), h(3), s(4)], c(9)), ['fifteen 2', 'fifteen 2', 'run 4'], 'the runs of three in a run of four count for nothing');
  assert.deepEqual(kinds([c(12), d(13), h(1), s(2)], c(8)), [], 'an ace is low: no run goes round the corner');
});

test('a flush: four in the hand, five with the starter, and only five in the crib', () => {
  const hand = [h(2), h(4), h(6), h(12)];
  assert.deepEqual(kinds(hand, s(8)), ['flush 4']);
  assert.deepEqual(kinds(hand, h(8)), ['flush 5']);
  assert.deepEqual(kinds(hand, s(8), true), []);
  assert.deepEqual(kinds(hand, h(8), true), ['flush 5']);
  assert.deepEqual(kinds([h(2), h(4), h(6), s(12)], h(8)), [], 'three and the starter do not count');
  assert.deepEqual(kinds([h(2), h(4), h(12)], s(8)), ['flush 3'], 'three cards are a whole hand in the game with five');
});

test('no hand has more lines than ten, and none comes to 19, 25, 26 or 27', () => {
  const luck = rngOver(seeded(1, 2, 3, 4));
  const pack = Array.from({ length: 52 }, (_, n) => n);
  const seen = new Set<number>();
  for (let n = 0; n < 20000; n++) {
    const [starter, ...hand] = luck.shuffle(pack).slice(0, 5) as [Card, ...Card[]];
    const lines = tally(hand, starter);
    assert.ok(lines.length <= 10);
    seen.add(total(lines));
  }
  for (const never of [19, 25, 26, 27]) assert.ok(!seen.has(never));
});

test('the deal: six each for two, five each and one for the crib for three; the lowest card cut deals', () => {
  for (let seed = 1; seed < 40; seed++) {
    for (const [options, seats, each, extra] of [[{}, 2, 6, 0], [{}, 3, 5, 1], [{ cards: 5 }, 2, 5, 0]] as const) {
      const { state } = start(game, options, { seats, seed }) as At;
      assert.ok(state.hands.every((hand) => hand.length === each));
      assert.equal(state.extra.length, extra);
      const all = [...state.hands.flat(), ...state.extra, ...state.stock];
      assert.equal(new Set(all).size, 52);
      const low = Math.min(...state.lots.map(rank));
      assert.equal(rank(state.lots[state.dealer]!), low);
      assert.equal(state.lots.filter((card) => rank(card) === low).length, 1);
    }
  }
});

test('everyone lays away at once, then a card is turned up and the dealer’s left leads', () => {
  const at = start(game, {}, { seats: 2, seed: 3 }) as At;
  const { dealer, hands } = at.state;
  assert.deepEqual(at.turn, [0, 1]);
  assert.equal(at.moves(0).length, 15);
  at.refused({ lay: [hands[0]![0]!] }, 0);
  at.refused({ lay: [hands[0]![0]!, hands[0]![0]!] }, 0);
  at.refused({ lay: [hands[0]![0]!, hands[1]![0]!] }, 0);
  at.play({ lay: hands[0]!.slice(0, 2) }, 0);
  assert.deepEqual(at.turn, [1]);
  assert.equal(at.view(1).cribbed, 2);
  assert.deepEqual(at.view(1).laid, [], 'the other does not see which');
  assert.equal(at.state.starter, -1);
  at.play({ lay: hands[1]!.slice(0, 2) }, 1);
  assert.ok(at.state.starter >= 0);
  assert.deepEqual(at.turn, [1 - dealer]);
  assert.equal(at.view(0).cribbed, 4);
});

test('three players lay one each, and the crib still has four', () => {
  const at = start(game, {}, { seats: 3, seed: 3 }) as At;
  for (const seat of [2, 0, 1]) at.play(at.moves(seat)[0]!, seat);
  assert.equal(at.view(0).cribbed, 4);
  assert.ok(at.state.hands.every((hand) => hand.length === 4));
  assert.deepEqual(at.turn, [(at.state.dealer + 1) % 3]);
});

test('his heels: a jack turned up is 2 for the dealer, and can win the game', () => {
  let won = false;
  for (let seed = 1; seed < 200 && !won; seed++) {
    const at = start(game, {}, { seats: 2, seed }) as At;
    const { dealer } = at.state;
    at.state.pegs[dealer] = [119, 118];
    at.play(at.moves(0)[0]!, 0).play(at.moves(1)[0]!, 1);
    if (rank(at.state.starter) !== JACK) assert.deepEqual(scores(at)[dealer], 119);
    else {
      won = true;
      assert.deepEqual(at.over?.winners, [dealer]);
      assert.equal(scores(at)[dealer], 121);
    }
  }
  assert.ok(won);
});

test('the play: fifteen, pairs, three and four of a kind', () => {
  const at = set({}, [[c(8), d(1), c(1), c(13)], [h(7), h(1), s(1), h(13)]], c(9));
  cards(at, h(7), c(8));
  assert.deepEqual(scores(at), [2, 0], 'fifteen');
  cards(at, h(1), d(1));
  assert.deepEqual(scores(at), [4, 0], 'a pair');
  cards(at, s(1));
  assert.deepEqual(scores(at), [4, 6], 'three of a kind');
  cards(at, c(1));
  assert.deepEqual(scores(at), [16, 6], 'four of a kind');
});

test('the play: runs in any order, broken by a card that does not belong', () => {
  const at = set({}, [[c(4), d(6), c(3), c(12)], [h(5), h(2), s(9), h(13)]], c(9));
  cards(at, h(5), c(4));
  assert.deepEqual(scores(at), [0, 0]);
  cards(at, h(2));
  assert.deepEqual(scores(at), [0, 0], '5 4 2');
  cards(at, c(3));
  assert.deepEqual(scores(at), [4, 0], '5 4 2 3 is a run of four');
  cards(at, s(9), d(6));
  assert.deepEqual(scores(at), [5, 0], 'the nine is in the way: only the go');
});

test('a pair breaks a run, and tens of different ranks are no pair', () => {
  const at = set({}, [[c(3), d(3), c(11), c(2)], [h(4), h(5), h(13), h(12)]], c(9));
  cards(at, h(4), c(3), h(5));
  assert.deepEqual(scores(at), [0, 3]);
  cards(at, d(3));
  assert.deepEqual(scores(at), [2, 3], 'fifteen, and no run: there are two threes among the last four');
});

test('go: the other plays on as long as cards fit, takes 1, and whoever said go leads', () => {
  const at = set({}, [[c(10), c(4), d(2), s(8)], [h(13), h(12), h(9), s(7)]], c(9));
  cards(at, h(13), c(10));
  at.play({ card: s(7) });
  assert.equal(at.refused({ card: s(8) }), 'That goes past 31.');
  assert.deepEqual(at.turn, [0]);
  at.notes = [];
  at.play({ card: d(2) });
  assert.deepEqual(at.notes.filter((note) => note.kind === 'pass').map((note) => note.data), [{ seat: 1 }]);
  assert.deepEqual(at.turn, [1], 'nothing fits under 31 for either, and seat 0 played last');
  assert.deepEqual(scores(at), [1, 0]);
  assert.equal(at.state.count, 0);
});

test('the same seat plays again after a go', () => {
  const at = set({}, [[c(10), c(4), d(1), s(8)], [h(13), s(5), h(12), s(11)]], c(9));
  cards(at, h(13), c(10), s(5), c(4));
  assert.deepEqual(at.turn, [0], 'seat 1 said go at 29');
  assert.deepEqual(at.state.gone, [false, true]);
  assert.equal(at.state.lacks[1], 2);
  cards(at, d(1));
  assert.deepEqual(scores(at), [1, 0]);
  assert.deepEqual(at.turn, [1]);
});

test('31 is 2, and no go besides', () => {
  const at = set({}, [[c(10), c(1), d(2), s(8)], [h(13), h(12), h(9), s(7)]], c(9));
  cards(at, h(13), c(10), h(12), c(1));
  assert.deepEqual(scores(at), [2, 0]);
  assert.deepEqual(at.turn, [1]);
  assert.equal(at.state.count, 0);
});

test('the last card of all is 1, and the hands are open', () => {
  const at = set({}, [[c(10), c(4), d(2), s(8)], [h(13), h(12), h(9), s(7)]], c(9));
  while (at.state.phase === 'play') at.play(at.moves()[0]!);
  const last = at.notes.filter((note) => note.kind === 'score').at(-1)!.data as { lines: { kind: string }[] };
  assert.equal(last.lines.at(-1)!.kind, 'last');
  assert.equal(at.state.table.length, 8);
  assert.deepEqual(at.view(0).hands, at.state.hands);
  assert.equal(at.view(0).crib, null, 'the crib is not open yet');
});

test('three at the play: a go goes round, and the lead passes to the left of the last card', () => {
  const at = set({}, [[c(10), c(9), d(9), s(1)], [h(13), h(12), h(11), s(10)], [d(8), d(7), d(6), d(5)]], c(2));
  cards(at, h(13), d(8), c(10));
  assert.deepEqual(at.turn, [0], '28: seat 1 and 2 cannot, seat 0 has an ace');
  assert.deepEqual(at.state.gone, [false, true, true]);
  cards(at, s(1));
  assert.deepEqual(scores(at), [1, 0, 0]);
  assert.deepEqual(at.turn, [1]);
});

test('five cards: 3 points for whoever does not deal first, and the play ends at the first 31 or go', () => {
  const first = start(game, { cards: 5, to: 61 }, { seats: 2 }) as At;
  assert.equal(scores(first)[1 - first.state.dealer], 3);
  assert.equal(scores(first)[first.state.dealer], 0);
  const at = set({ cards: 5, to: 61 }, [[c(10), c(9), d(9)], [h(13), h(12), h(11)]], c(2));
  cards(at, h(13), c(10), h(12));
  assert.deepEqual(scores(at), [0, 1]);
  assert.equal(at.state.phase, 'show');
  assert.deepEqual(at.view(0).hands, at.state.hands, 'cards not played are laid open too');
  // Only once in a game.
  at.play({ count: true }).play({ count: true }).play({ count: true }).play({ deal: true });
  const before = scores(at);
  assert.ok(before.every((score) => score < 61));
  assert.equal(at.state.hands[0]!.length, 5);
});

test('the show: the dealer’s left, then the dealer, then the crib, and the deal passes on', () => {
  const at = toShow(set({}, [[c(5), d(5), c(11), c(12)], [h(1), h(2), h(3), s(9)]], h(10), [s(1), d(2), c(3), d(13)]));
  assert.deepEqual(at.turn, [0, 1]);
  assert.equal(counts(at.state), 1);
  at.play({ count: true }, 0);
  assert.deepEqual(scores(at), [0, 7]);
  at.play({ count: true });
  assert.equal(at.state.counted[1]!.seat, 0);
  assert.ok(at.view(1).crib, 'now the crib lies open');
  const before = scores(at)[0]!;
  at.play({ count: true });
  assert.equal(scores(at)[0]! - before, 7);
  assert.equal(at.state.counted[2]!.crib, true);
  assert.deepEqual(at.moves(), [{ deal: true }]);
  at.play({ deal: true });
  assert.equal(at.state.dealer, 1);
  assert.equal(at.state.phase, 'lay');
});

test('whoever counts first can win before the other counts', () => {
  const at = toShow(set({ to: 61 }, [[c(5), d(5), c(11), c(12)], [h(1), h(2), h(3), s(9)]], h(10)));
  at.state.pegs = [[60, 59], [55, 54]];
  at.play({ count: true });
  assert.deepEqual(at.over, { winners: [1], reason: 'First to 61', scores: [60, 61] });
  assert.deepEqual(at.turn, []);
});

test('a card in the play can win, and then every card is shown', () => {
  const at = set({}, [[c(8), d(1), c(1), c(13)], [h(7), h(1), s(1), h(13)]], c(9));
  at.state.pegs = [[120, 100], [100, 99]];
  cards(at, h(7), c(8));
  assert.deepEqual(at.over, { winners: [0], reason: 'First to 121', scores: [121, 100] });
  assert.ok(at.view(1).hands && at.view(1).crib);
});

test('a skunk, a double skunk, and none with three', () => {
  const reason = (to: number, other: number, seats = 2) => {
    const at = start(game, { to }, { seats }) as At;
    at.state.pegs = at.state.pegs.map((_, seat) => (seat ? [other, 0] : [to, to - 1]));
    at.state.out = 0;
    return at.over!.reason;
  };
  assert.equal(reason(121, 91), 'First to 121');
  assert.equal(reason(121, 90), 'First to 121, and a skunk');
  assert.equal(reason(121, 61), 'First to 121, and a skunk');
  assert.equal(reason(121, 60), 'First to 121, and a double skunk');
  assert.equal(reason(61, 31), 'First to 61');
  assert.equal(reason(61, 0), 'First to 61, and a skunk');
  assert.equal(reason(121, 10, 3), 'First to 121');
});

test('muggins: what you miss goes to the other, and what you say too much as well', () => {
  const make = () => toShow(set({ count: 'muggins' }, [[c(5), d(5), c(11), c(12)], [h(1), h(2), h(3), s(9)]], h(10)));
  const at = make();
  assert.deepEqual(at.turn, [1], 'each counts their own');
  at.refused({ count: true });
  at.refused({ say: 19 });
  at.refused({ say: 30 });
  at.play({ say: 5 });
  assert.deepEqual(scores(at), [2, 5]);
  const { said, points, taker } = at.state.counted[0]!;
  assert.deepEqual([said, points, taker], [5, 7, 0]);
  assert.deepEqual(scores(make().play({ say: 10 })), [3, 7]);
  assert.deepEqual(scores(make().play({ say: 7 })), [0, 7]);
});

test('muggins: nothing tells how good the hand is before it is said', () => {
  const at = toShow(set({ count: 'muggins' }, [[c(5), d(5), c(11), c(12)], [h(1), h(2), h(3), s(9)]], h(10)));
  const other = toShow(set({ count: 'muggins' }, [[c(5), d(5), c(11), c(12)], [h(2), h(4), h(6), s(8)]], h(10)));
  assert.deepEqual(at.moves(), other.moves());
  assert.equal(JSON.stringify(at.view(1)).includes('points'), false);
});

test('the pegs leapfrog: the one behind goes in front', () => {
  const at = set({}, [[c(8), d(1), c(1), c(13)], [h(7), h(1), s(1), h(13)]], c(9));
  cards(at, h(7), c(8));
  assert.deepEqual(at.state.pegs[0], [0, 2]);
  cards(at, h(1), d(1));
  assert.deepEqual(at.state.pegs[0], [4, 2]);
});

test('each level lays away better than the one below, on the same cards', () => {
  const luck = rngOver(seeded(5, 6, 7, 8));
  const got = [0, 0, 0];
  for (let seed = 1; seed <= 60; seed++) {
    const at = start(game, {}, { seats: 2, seed }) as At;
    const seat = 1 - at.state.dealer;
    for (const level of [1, 2, 3] as const) {
      const { lay } = game.bot(at.view(seat), { seat, level, options: at.options as never, moves: at.moves(seat), rng: luck })!;
      const hand = at.state.hands[seat]!.filter((card) => !lay!.includes(card));
      const rest = Array.from({ length: 52 }, (_, n) => n).filter((card) => !at.state.hands[seat]!.includes(card));
      got[level - 1]! += rest.reduce((sum, starter) => sum + total(tally(hand, starter)), 0) / rest.length;
    }
  }
  assert.ok(got[0]! < got[1]! && got[1]! <= got[2]! * 1.02, got.join(' '));
});
