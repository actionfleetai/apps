import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, cardPart, type Card } from '../../kit/rules/index.ts';
import { start, testGame } from '../../kit/test/harness.ts';
import { game, type State } from './rules.ts';
import { builds, takes, type Move, type Pile } from './sums.ts';

testGame(game, import.meta.url, {
  // With very many cards on the table the moves are not listed: play as a child would.
  anyMove: (view, rng, seat) => game.bot(view, { seat, level: 1, options: view.o, moves: null, rng }),
});

/** "8c", "10d", "ks". */
const card = (name: string): Card => cardOf('cdhs'.indexOf(name.at(-1)!), ['a', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'j', 'q', 'k'].indexOf(name.slice(0, -1)));
const cards = (names: string): Card[] => (names ? names.split(' ').map(card) : []);
const lay = (names: string): Pile[] => cards(names).map((one, at) => ({ at, cards: [one], value: 0, by: -1, sets: 0 }));

/** A table with these cards. The first seat plays; the pack holds enough to deal again. */
function table(hands: string[], on: string, options = {}, change: Partial<State> = {}) {
  const at = start(game, options, { seats: hands.length });
  Object.assign(at.state, { hands: hands.map(cards), table: lay(on) }, change);
  return at;
}
const taken = (at: { state: State }, side = 0) => at.state.taken[side]!.map(cardPart).sort();
const listed = (at: { moves(): Move[] }, move: Move) => at.moves().some((one) => JSON.stringify(one) === JSON.stringify(move));

test('the deal: four each, four on the table, then four each until the pack is out', () => {
  for (const [seats, rounds] of [[2, 6], [3, 4], [4, 3]] as const) {
    const at = start(game, { to: 0 }, { seats });
    assert.equal(at.state.table.length, 4);
    assert.equal(at.state.stock.length, 48 - 4 * seats);
    let deals = 1;
    while (!at.over) {
      const before = at.state.stock.length;
      at.play({ card: at.state.hands[at.turn[0]!]![0]! });
      if (at.state.stock.length < before) {
        deals++;
        assert.ok(at.state.hands.every((hand) => hand.length === 4), 'and none to the table');
      }
      if (at.state.end) break;
    }
    assert.equal(deals, rounds);
  }
});

test('a card takes its rank, sums, and any of them together', () => {
  const at = table(['8c 2c', 'kc kd'], '8d 5h 3s 2d ad');
  assert.ok(listed(at, { card: card('8c'), take: [0] }));
  assert.ok(listed(at, { card: card('8c'), take: [1, 2] }));
  assert.ok(listed(at, { card: card('8c'), take: [1, 3, 4] }));
  at.refused({ card: card('8c'), take: [0, 1] });
  at.refused({ card: card('8c'), take: [2, 1] });
  at.refused({ card: card('8c'), take: [1, 1, 2] });
  at.refused({ card: card('8c'), take: [] });
  at.refused({ card: card('8h'), take: [0] });
  at.play({ card: card('8c'), take: [0, 1, 2] });
  assert.deepEqual(taken(at), ['clubs-8', 'diamonds-8', 'hearts-5', 'spades-3']);
  assert.deepEqual(at.state.table.map((pile) => pile.at), [3, 4]);
});

test('sets do not share a card', () => {
  assert.ok(!takes(card('8c'), lay('5h 3s 3d'), 'pair'));
  assert.ok(takes(card('8c'), lay('5h 3s 3d 5c'), 'pair'));
  assert.ok(takes(card('10c'), lay('6h 4s 5d 3d 2c 9s ah'), 'pair'));
});

test('a court card takes one, or all three, and nothing else', () => {
  const two = table(['kc 2c', '5c 6c'], 'kd kh 5d');
  assert.ok(listed(two, { card: card('kc'), take: [0] }));
  two.refused({ card: card('kc'), take: [0, 1] });
  two.refused({ card: card('kc'), take: [2] });
  const three = table(['kc 2c', '5c 6c'], 'kd kh ks');
  assert.ok(listed(three, { card: card('kc'), take: [0, 1, 2] }));
  assert.ok(!builds(card('jc'), 11, lay('jd'), 'pair'), 'and it cannot be built');
});

test('a build needs the card that takes it, and only whole does it go', () => {
  const at = table(['2c 9c 4c', '9d 3c 7s'], '7h 6d');
  at.refused({ card: card('2c'), build: 8, with: [1] });
  at.refused({ card: card('2c'), build: 9, with: [1] });
  at.play({ card: card('2c'), build: 9, with: [0] });
  assert.deepEqual(at.state.table.find((pile) => pile.sets), { at: 0, cards: cards('7h 2c'), value: 9, by: 0, sets: 1 });
  at.refused({ card: card('7s'), take: [0] });
  at.play({ card: card('9d'), take: [0] });
  assert.equal(at.state.taken[1]!.length, 3);
});

test('a build of two sets at once, with a card like the one in hand', () => {
  const at = table(['8c 8s 2h', '3c 4c 5c'], '8d 5h 3s');
  at.play({ card: card('8c'), build: 8, with: [0, 1, 2] });
  const build = at.state.table[0]!;
  assert.equal(build.sets, 3);
  assert.equal(build.cards.length, 4);
  // Nobody can raise it.
  at.refused({ card: card('3c'), build: 11, with: [0] });
});

test('a build is raised from the hand, by anyone, and changes hands', () => {
  const at = table(['2c 9c 4c', 'ad 10c 7s', '3h 4h 5h'], '7h 6d');
  at.play({ card: card('2c'), build: 9, with: [0] });
  at.refused({ card: card('ad'), build: 10, with: [0, 1] });
  at.play({ card: card('ad'), build: 10, with: [0] });
  assert.deepEqual(at.state.table.find((pile) => pile.sets), { at: 0, cards: cards('7h 2c ad'), value: 10, by: 1, sets: 1 });
  at.play({ card: card('3h') });
  // It is not the first player's any more, who may trail again.
  at.play({ card: card('4c') });
});

test('a build of two sets cannot be raised, one that is raised can have more sets', () => {
  const at = table(['2c 9c 4c', 'as 10d 7s'], '7h 9h 6d 4d');
  at.play({ card: card('2c'), build: 9, with: [0, 1] });
  assert.equal(at.state.table[0]!.sets, 2);
  at.refused({ card: card('as'), build: 10, with: [0] });
  const more = table(['2c 9c 4c', 'as 10d 7s'], '7h kh 6d 4d');
  more.play({ card: card('2c'), build: 9, with: [0] });
  more.play({ card: card('as'), build: 10, with: [0, 2, 3] });
  assert.deepEqual(more.state.table.map(({ value, sets }) => [value, sets]), [[0, 0], [10, 2]].sort((a, b) => b[0]! - a[0]!));
});

test('a build of a value that is there already joins it', () => {
  const at = table(['2c 9c 4c 9s', '6c 9d 7s 2h'], '7h 3d 5s');
  at.play({ card: card('2c'), build: 9, with: [0] });
  assert.match(at.refused({ card: card('6c'), build: 9, with: [1] }), /already/);
  at.play({ card: card('6c'), build: 9, with: [0, 1] });
  const build = at.state.table[0]!;
  assert.deepEqual([build.sets, build.by, build.cards.length], [2, 1, 4]);
});

test('with a build on the table you do not trail, nor give away its card', () => {
  const at = table(['2c 9c 4c kd', '3c 3s 5c 6h'], '7h 9d 4d qh');
  at.play({ card: card('2c'), build: 9, with: [0] }).play({ card: card('3c') });
  assert.match(at.refused({ card: card('kd') }), /build/);
  at.refused({ card: card('9c'), take: [1] });
  assert.ok(at.moves().every((move) => move.take || move.build));
  assert.ok(listed(at, { card: card('4c'), take: [2] }), 'it may take something else');
  at.play({ card: card('9c'), take: [0, 1] });
  assert.equal(at.state.taken[0]!.length, 4);
});

test('no build is ever left when the hands are empty', () => {
  for (let seed = 1; seed < 30; seed++) {
    const at = start(game, { faces: seed % 2 ? 'high' : 'pair' }, { seats: 2 + (seed % 3), seed });
    const { rng } = at.ctx();
    for (let n = 0; n < 60 && !at.state.end; n++) {
      const all = at.moves();
      const wild = all.filter((move) => move.build);
      at.play(rng.pick(wild.length && rng.chance(2, 3) ? wild : all));
      if (at.state.hands.every((hand) => hand.length === 4)) assert.ok(at.state.table.every((pile) => !pile.sets));
    }
  }
});

test('without builds there are none', () => {
  const at = table(['2c 9c', '3c 5c'], '7h', { build: false });
  assert.match(at.refused({ card: card('2c'), build: 9, with: [0] }), /no builds/);
  assert.ok(at.moves().every((move) => !move.build));
});

test('royal: court cards add up, and an ace is 1 or 14', () => {
  const at = table(['kc 2c jd kh', '3c 4c 5c 6c'], 'kd 10h 3d js', { faces: 'high' });
  assert.ok(listed(at, { card: card('kc'), take: [0, 1, 2] }));
  at.play({ card: card('2c'), build: 13, with: [0, 3] });
  assert.equal(at.state.table.find((pile) => pile.sets)!.sets, 2);
  assert.ok(takes(card('ac'), lay('kd ah'), 'high'), 'king and ace are 14');
  assert.ok(takes(card('ac'), lay('kd ah ad'), 'high'), 'and the other ace is 14 alone');
  assert.ok(!takes(card('ac'), lay('kd ah'), 'count'));
  const ace = table(['ac ad', '3c 4c'], 'kd', { faces: 'high' });
  ace.play({ card: card('ac'), build: 14, with: [0] });
  ace.play({ card: card('3c') });
  ace.play({ card: card('ad'), take: [0] });
  assert.equal(ace.state.taken[0]!.length, 3);
});

test('royal: aces are built as 14 only, so that one ace never owes two builds', () => {
  const at = table(['ac ad as 5c', '3c 4c 5h 6c'], 'ah kd', { faces: 'high' });
  at.refused({ card: card('ac'), build: 1, with: [0] });
  at.play({ card: card('ac'), build: 14, with: [0] }).play({ card: card('3c') });
  at.play({ card: card('ad'), build: 14, with: [0, 1] }).play({ card: card('4c') });
  at.play({ card: card('as'), take: [0] });
  assert.equal(at.state.taken[0]!.length, 5);
  const plain = table(['ac ad 5c', '3c 4c 5h'], 'ah kd').play({ card: card('ac'), build: 1, with: [0] });
  assert.equal(plain.state.table[0]!.value, 1);
});

test('a table full of low cards is looked through in time', () => {
  const low = 'ac ad ah as 2c 2d 2h 2s 3c 3d 3h 3s 4c 4d 4h 4s 5c 5d 5h 5s 6c 6d 6h 6s 7c 7d 7h 7s 8c 8d 8h 8s 9c 9d';
  for (const many of [18, 26, 34]) {
    const on = low.split(' ').slice(0, many).join(' ');
    for (const faces of ['pair', 'high'] as const) {
      const at = table(['10c jd qd kh', '10s js qs ks'], on, { faces });
      const from = performance.now();
      at.moves();
      at.play(game.bot(at.view(0), { seat: 0, level: 3, options: at.options as never, moves: null, rng: at.ctx().rng })!);
      for (let k = 1; k < many; k++) takes(card('10c'), lay(on).slice(k), faces);
      assert.ok(performance.now() - from < 1500, `${many} cards, ${faces}: ${Math.round(performance.now() - from)} ms`);
    }
  }
});

test('a build is found however many cards lie on the table', () => {
  const on = Array.from({ length: 35 }, (_, n) => (n % 13 === 9 ? 51 : n));
  const piles: Pile[] = [...on.map((one, at) => ({ at, cards: [one], value: 0, by: -1, sets: 0 })), { at: 35, cards: cards('8s 2s'), value: 10, by: 0, sets: 1 }];
  const at = table(['10c', 'ks'], '', {}, { table: piles });
  at.play(game.bot(at.view(0), { seat: 0, level: 2, options: at.options as never, moves: null, rng: at.ctx().rng })!);
  assert.ok(at.state.table.every((pile) => !pile.sets));
});

test('each move that is listed is one that play takes, and no other', () => {
  for (let seed = 1; seed < 12; seed++) {
    const at = start(game, { faces: ['pair', 'count', 'high'][seed % 3]! }, { seed });
    for (let n = 0; n < 20 && !at.state.end; n++) {
      const all = new Set(at.moves().map((move) => JSON.stringify(move)));
      const { state } = at;
      if (state.table.length > 7) break;
      for (const one of state.hands[state.turn]!) {
        for (let bits = 1; bits < 1 << state.table.length; bits++) {
          const places = state.table.flatMap((pile, k) => (bits & (1 << k) ? [pile.at] : []));
          for (const move of [{ card: one, take: places }, ...Array.from({ length: 14 }, (_, v) => ({ card: one, build: v + 1, with: places }))]) {
            const copy = JSON.parse(JSON.stringify(state)) as State;
            const said = game.play(copy, state.turn, move, at.ctx());
            assert.equal(!said, all.has(JSON.stringify(move)), JSON.stringify({ move, table: state.table, hand: state.hands[state.turn], said }));
          }
        }
      }
      at.play(at.ctx().rng.pick(at.moves()));
    }
  }
});

test('sweeps: a point for clearing the table, but not for the last cards', () => {
  const at = table(['8c 2c', '2d kc'], '5h 3s', { sweeps: true, to: 0 }, { stock: [] });
  at.play({ card: card('8c'), take: [0, 1] });
  assert.deepEqual([at.state.sweeps, at.state.did!.sweep], [[1, 0], true]);
  at.play({ card: card('2d') }).play({ card: card('2c'), take: [0] }).play({ card: card('kc') });
  assert.deepEqual(at.state.sweeps, [2, 0]);
  assert.deepEqual(at.state.did!.rest.map((pile) => pile.cards), [cards('kc')]);
  assert.equal(at.state.end![0]!.sweeps, 2);
  const off = table(['8c 2c', '2d kc'], '5h 3s', { to: 0 }, { stock: [] }).play({ card: card('8c'), take: [0, 1] });
  assert.deepEqual(off.state.sweeps, [0, 0]);
});

test('whoever took last has what is left', () => {
  const at = table(['4c', '5c'], '4d 9s js', { to: 0 }, { stock: [], took: -1 });
  at.play({ card: card('4c'), take: [0] }).play({ card: card('5c') });
  assert.equal(at.state.taken[0]!.length, 5);
  assert.deepEqual(at.state.table, []);
});

/** The last card of a deal, after which the first side has these cards and the second those. */
function last(first: string, second: string, options = {}, change: Partial<State> = {}) {
  return table(['4c', ''], '', options, { stock: [], took: 0, taken: [cards(first), cards(second)], ...change }).play({ card: card('4c') });
}
test('the count: cards 3, spades 1, big casino 2, little casino 1, aces 1', () => {
  const at = last('10d 2s ac as 5s', 'ad ah 3d', { to: 0 });
  const [a, b] = at.state.end!;
  assert.deepEqual(a, { cards: 6, spades: 3, big: true, little: true, aces: 2, sweeps: 0, most: true, mostSpades: true, points: 9 });
  assert.equal(b!.points, 2);
  assert.deepEqual(at.over, { winners: [0], reason: 'Most points in one deal', scores: [9, 2] });
});
test('level in cards or spades: nobody has the points', () => {
  const at = last('3s', '5s 6d', { to: 0 });
  assert.deepEqual(at.state.end!.map((line) => line.points), [0, 0]);
  assert.deepEqual(at.over, { winners: [], reason: 'The points are level', scores: [0, 0] });
});

test('played to 21: the most points win, and level at the top there is another deal', () => {
  const on = last('10d', 'ad', {}, { scores: [15, 15] });
  assert.equal(on.over, null);
  assert.deepEqual(on.turn, [0, 1]);
  on.refused({ card: 3 });
  on.play({ deal: true }, 1);
  assert.equal(on.turn[0], 1, 'the other one begins');
  assert.match(on.refused({ deal: true }, 1), /has begun/);
  assert.deepEqual([on.state.hands[0]!.length, on.state.table.length, on.state.scores], [4, 4, [20, 16]]);
  const both = last('10d 3d 5d', 'ad ac', {}, { scores: [20, 22] });
  assert.deepEqual(both.over, { winners: [0], reason: 'Played to 21 points', scores: [25, 24] });
  const level = last('10d', 'ad', { to: 11 }, { scores: [10, 14] });
  assert.equal(level.over, null);
});

test('level for thirty deals, the win is shared', () => {
  const at = table(['4c', '', ''], '', {}, { stock: [], took: 0, no: 29, scores: [18, 21, 3], taken: [cards('3d'), [], []] }).play({ card: card('4c') });
  assert.deepEqual(at.over?.winners, [0, 1]);
});

test('it ends after thirty deals even if nobody ever takes a card', () => {
  const on = (scores: number[], no = 29) => table(['4c', ''], '9d', {}, { stock: [], took: -1, no, scores }).play({ card: card('4c') });
  assert.equal(on([0, 0], 28).over, null);
  assert.deepEqual(on([0, 0]).over, { winners: [], reason: 'The points are level', scores: [0, 0] });
  assert.deepEqual(on([7, 5]).over, { winners: [0], reason: 'Most points in 30 deals', scores: [7, 5] });
});

test('partners count together, unless each plays alone', () => {
  const at = table(['8c 2c', '3c 4c', '5c 6c', '7c 9c'], '8d', { four: 'partners' });
  at.play({ card: card('8c'), take: [0] });
  assert.equal(at.state.taken.length, 2);
  at.play({ card: card('3c') }).play({ card: card('5c') }).play({ card: card('7c') });
  assert.deepEqual(game.sides!(at.options as never, 4), [0, 1, 0, 1]);
  assert.equal(start(game, { four: 'each' }, { seats: 4 }).state.taken.length, 4);
  assert.equal(start(game, { four: 'partners' }, { seats: 3 }).state.taken.length, 3);
});
test('partners win together', () => {
  const at = table(['4c', '', '', ''], '', { to: 0 }, { stock: [], took: 2, taken: [cards('10d'), cards('ad')] }).play({ card: card('4c') });
  assert.deepEqual(at.over, { winners: [0, 2], reason: 'Most points in one deal', scores: [5, 1, 5, 1] });
});

test('a seat sees its own hand, and only how many cards the others hold', () => {
  const at = start(game, {}, { seats: 3 });
  const view = at.view(1);
  assert.equal(view.hand.length, 4);
  assert.deepEqual([view.left, view.stock], [[4, 4, 4], 36]);
  assert.ok(!('hands' in view));
  assert.deepEqual(at.view(null).hand, []);
});

test('each level of computer player is better than the one below', () => {
  const won = (strong: 1 | 2 | 3, weak: 1 | 2 | 3) => {
    let ahead = 0;
    for (let seed = 0; seed < 24; seed++) {
      const at = start(game, { to: 0 }, { seed: 70 + seed });
      while (!at.over) {
        const seat = at.turn[0]!;
        at.play(game.bot(at.view(seat), { seat, level: seat === seed % 2 ? strong : weak, options: at.options as never, moves: null, rng: at.ctx().rng })!);
      }
      ahead += at.over.scores![seed % 2]! - at.over.scores![1 - (seed % 2)]!;
    }
    return ahead;
  };
  assert.ok(won(2, 1) > 0);
  assert.ok(won(3, 2) > 0);
});
