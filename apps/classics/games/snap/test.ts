import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, CLUBS, DIAMONDS, HEARTS, SPADES, type Card } from '../../kit/rules/index.ts';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { BEAT, game, LAND, LONGEST, matches, type Move, type State, type View } from './rules.ts';

testGame(game, import.meta.url, { longest: 6000 });

type At = Trial<State, Move>;
const of = (suitOf: number) => (number: number): Card => cardOf(suitOf, number - 1);
const c = of(CLUBS), d = of(DIAMONDS), h = of(HEARTS), s = of(SPADES);
const JOKER = 52;

/** A table with these stocks, the last card of each on top, just before the first card is turned. */
function set(options: Record<string, string | boolean>, stocks: Card[][]): At {
  const at = start<State, Move>(game, options, { seats: stocks.length });
  at.state.stocks = stocks;
  return at;
}
/** The next card falls by the clock, and lies there. */
function fall(at: At, cards = 1): At {
  for (let n = 0; n < cards; n++) {
    at.wait(at.wakes - at.now);
    if (at.state.phase === 'land') at.wait(LAND);
  }
  return at;
}
const snap = (at: At, seat: number) => at.play({ snap: at.state.k }, seat);
const held = (at: At) => at.state.stocks.map((stock) => stock.length);

test('what matches: rank, suit, either, and a joker on top', () => {
  const o = start<State, Move>(game).state.o;
  assert.ok(matches(o, [c(7), h(7)]));
  assert.ok(!matches(o, [c(7), c(8)]));
  assert.ok(!matches(o, [c(7)]));
  assert.ok(!matches(o, []));
  assert.ok(matches({ ...o, match: 'suit' }, [c(7), c(8)]));
  assert.ok(!matches({ ...o, match: 'suit' }, [c(7), h(7)]));
  assert.ok(matches({ ...o, match: 'either' }, [c(7), c(8)]) && matches({ ...o, match: 'either' }, [c(7), h(7)]));
  assert.ok(!matches({ ...o, match: 'either' }, [c(7), h(8)]));
  assert.ok(matches(o, [JOKER]) && matches(o, [c(7), JOKER]));
  assert.ok(!matches({ ...o, match: 'either' }, [JOKER, c(1)]), 'what falls on a joker does not match it');
});

test('the deal: every card, as evenly as it goes', () => {
  const deals: [Record<string, string | boolean>, number][] = [[{}, 52], [{ jokers: true }, 54], [{ cards: 'small' }, 24], [{ cards: 'small', jokers: true }, 26], [{ cards: 'two' }, 104], [{ cards: 'two', jokers: true }, 108]];
  for (const [options, size] of deals) {
    for (let seats = 2; seats <= 6; seats++) {
      const { state } = start<State, Move>(game, options, { seats });
      assert.equal(new Set(state.stocks.flat()).size, size);
      const counts = state.stocks.map((stock) => stock.length);
      assert.ok(Math.max(...counts) - Math.min(...counts) <= 1);
    }
  }
});

test('cards fall by the clock, round the table, and nobody snaps at one still in the air', () => {
  const at = set({}, [[c(1), c(2)], [d(4), d(5)], [h(8), h(9)]]);
  at.wait(at.wakes - at.now);
  assert.equal(at.state.phase, 'land');
  assert.deepEqual(at.turn, []);
  at.wait(LAND);
  assert.deepEqual(at.turn, [0, 1, 2], 'everyone may snap');
  assert.deepEqual(at.view(null).top, [c(2)]);
  assert.equal(at.wakes - at.now, BEAT.usual! - LAND);
  fall(at, 3);
  assert.deepEqual(at.view(1).top, [c(2), d(5), h(9), c(1)], 'the newest last');
  assert.deepEqual(held(at), [0, 1, 1]);
});

test('the first to snap takes the pile, and puts it under their own', () => {
  const at = fall(set({}, [[c(1), c(2)], [d(4), d(2)], [s(8), s(9)]]), 2);
  const late = at.state.k;
  snap(at, 2);
  assert.deepEqual(at.state.stocks[2], [d(2), c(2), s(8), s(9)]);
  assert.deepEqual(at.state.news, { what: 'take', seat: 2, cards: 2, top: [c(2), d(2)] });
  assert.deepEqual(at.moves(0), [{ hold: at.state.k }], 'nothing to do while it is taken');
  assert.match(at.refused({ snap: late }, 0), /Too late: the pile has gone/);
  assert.equal(at.state.pile.length, 0);
  fall(at);
  assert.equal(at.state.from, 2, 'the turn goes on round the table');
  assert.equal(at.state.news, null);
});

test('a wrong snap: the top card goes under the pile, and there is one try for each card', () => {
  const at = fall(set({}, [[c(1), c(2)], [d(1), d(2)]]));
  snap(at, 1);
  assert.deepEqual(at.state.pile, [d(2), c(2)]);
  assert.deepEqual(at.view(0).top, [c(2)], 'the card paid does not count as the one under it, and is not shown');
  assert.deepEqual(at.turn, [0]);
  assert.match(at.refused({ snap: at.state.k }, 1), /One try/);
  fall(at);
  assert.deepEqual(at.view(0).top, [c(2), d(1)]);
  assert.deepEqual(at.turn, [0, 1], 'a new card, a new chance');
});

test('a snap for the card before comes too late, and costs nothing', () => {
  const at = fall(set({}, [[c(1), c(2)], [d(1), d(2)]]), 2);
  const seen = at.state.k;
  fall(at);
  assert.match(at.refused({ snap: seen }, 1), /Too late/);
  assert.deepEqual(held(at), [0, 1]);
});

test('all the cards: whoever has none may still snap, until someone else takes the pile', () => {
  const at = fall(set({}, [[c(1)], [d(3), d(4), d(1)], [s(8), s(9)]]), 2);
  assert.deepEqual(held(at), [0, 2, 2]);
  snap(at, 0);
  assert.deepEqual(held(at), [2, 2, 2], 'back in the game');
  const out = fall(set({}, [[c(1)], [d(3), d(4), d(1)], [s(8), s(9)]]), 2);
  snap(out, 1);
  assert.deepEqual(out.state.out, [true, false, false]);
  assert.equal(out.over, null);
  fall(out);
  assert.deepEqual(out.turn, [1, 2]);
});

test('all the cards: it is won when nobody else has any', () => {
  const at = fall(set({}, [[c(1)], [d(3), d(1)]]), 2);
  snap(at, 1);
  assert.deepEqual(at.over, { winners: [1], reason: 'Won all the cards', scores: [0, 3] });
});

test('all the cards: a wrong snap with nothing to pay puts you out', () => {
  const at = fall(set({}, [[c(1)], [d(3), d(4)]]), 1);
  snap(at, 0);
  assert.deepEqual(at.over, { winners: [1], reason: 'Everyone else is out', scores: [0, 2] });
});

test('for the most cards: with nothing to pay you wait for the next pile', () => {
  const at = fall(set({ target: 'twice' }, [[c(1)], [d(3), d(4), d(1), d(9)]]), 1);
  snap(at, 0);
  assert.equal(at.over, null);
  assert.deepEqual(at.turn, [1]);
  fall(at);
  assert.deepEqual(at.turn, [1], 'a new card does not bring them back');
  fall(at);
  at.state.pile.push(s(1));
  at.state.up++;
  snap(at, 1);
  fall(at);
  assert.deepEqual(at.turn, [0, 1], 'a new pile does');
  assert.equal(at.over, null);
});

test('nobody has a card left: the pile is shuffled and dealt out again', () => {
  const at = fall(set({}, [[c(1), c(2)], [d(5), d(6)], []]), 4);
  assert.deepEqual(held(at), [0, 0, 0]);
  assert.equal(at.turn.length, 3, 'the last card can be snapped like any other');
  at.wait(at.wakes - at.now);
  assert.deepEqual(at.state.news, { what: 'deal' });
  assert.deepEqual(held(at), [2, 1, 1]);
  assert.equal(at.state.pile.length, 0);
  fall(at);
  assert.equal(at.state.phase, 'open');
});

test('for the most cards: it stops when the pack has been through, and the last card can be snapped', () => {
  for (const [target, most] of [['once', 24], ['twice', 48]] as const) {
    const at = start<State, Move>(game, { target, cards: 'small' }, { seats: 3 });
    assert.equal(at.state.most, most);
    Object.assign(at.state, { turned: most - 2, stocks: [[c(1), c(2)], [d(2), d(3), d(5)], [h(1), h(2), h(3)]], next: 2 });
    fall(at, 2);
    assert.equal(at.state.next, -1);
    assert.equal(at.turn.length, 3);
    fall(at);
    assert.deepEqual(at.over, { winners: [1], reason: `The pack has been through ${target}, and the most cards win`, scores: [1, 3, 2] });
  }
});

test('equals: whoever took a pile last wins, and nobody if none was taken', () => {
  const end = (took: number[]) => {
    const at = start<State, Move>(game, { target: 'once' }, { seats: 3 });
    Object.assign(at.state, { turned: 51, stocks: [[c(1), c(2), c(3)], [d(1), d(2)], [h(1), h(2)]], took });
    return fall(at, 2).over!;
  };
  assert.match(end([0, 9, 5]).reason, /between equals/);
  assert.deepEqual(end([0, 9, 5]).winners, [1]);
  const none = end([0, 0, 0]);
  assert.deepEqual(none.winners, []);
  assert.match(none.reason, /everyone has the same/);
});

test('all the cards: it is stopped after 300', () => {
  const at = start<State, Move>(game);
  Object.assign(at.state, { turned: LONGEST - 1, stocks: [[c(1)], [d(2), d(3)]] });
  fall(at, 2);
  assert.deepEqual(at.over?.winners, [1]);
  assert.match(at.over!.reason, /300 cards/);
});

test('all the cards: whoever is out does not win when it is stopped', () => {
  const at = start<State, Move>(game, {}, { seats: 3 });
  Object.assign(at.state, { turned: LONGEST - 1, stocks: [[c(1)], [], []], out: [false, true, false], took: [3, 9, 0], next: 0 });
  fall(at, 2);
  assert.deepEqual(at.over?.winners, [0]);
});

test('by hand: only whose card is next may turn it, everyone may snap, and the clock helps out', () => {
  const at = fall(set({ turning: 'hand' }, [[c(1), c(2)], [d(1), d(2)]]));
  at.refused({ turn: at.state.k }, 0);
  at.play({ turn: at.state.k }, 1);
  assert.deepEqual(at.turn, []);
  at.wait(LAND);
  assert.deepEqual(at.view(0).top, [c(2), d(2)]);
  snap(at, 1);
  fall(at);
  // A wrong snap does not take the turn away.
  snap(at, 1);
  assert.deepEqual(at.moves(1), [{ turn: at.state.k }]);
  const turned = at.state.turned;
  at.wait(BEAT.hand! - LAND);
  assert.equal(at.state.turned, turned + 1);
});

test('by hand: when a wrong snap costs the last card, the game does not wait for it', () => {
  const at = fall(set({ turning: 'hand' }, [[c(1)], [d(1)], []]));
  assert.equal(at.state.next, 1);
  snap(at, 1);
  assert.equal(at.state.next, -1);
  fall(at);
  assert.equal(at.wakes - at.now, BEAT.usual! - LAND);
  fall(at);
  assert.deepEqual(at.state.news, { what: 'deal' });
});

test('by hand: when the turn passes for want of a card, a computer player takes it up at its own pace', () => {
  const at = fall(set({ turning: 'hand' }, [[c(1), c(2)], [d(1)], [h(7), h(8)]]));
  snap(at, 1);
  assert.equal(at.state.next, 2);
  assert.deepEqual(at.turn, [], 'so the table drops the time it had set for the computer players');
  fall(at);
  assert.equal(at.wakes - at.now, BEAT.hand! - LAND, 'and a person has the full time');
  assert.match(at.refused({ snap: at.state.k }, 1), /One try/);
  assert.ok(at.moves(2).some((move) => move.turn));
});

test('a wrong snap does not hold up the last card', () => {
  const at = fall(set({ cards: 'small', target: 'once' }, [[c(1), c(2)], [d(4), d(6)]]));
  at.state.turned = at.state.most;
  at.state.next = -1;
  at.wait(500);
  const { wakes } = at;
  snap(at, 1);
  assert.equal(at.wakes, wakes);
});

test('online: whoever is second to snap hears that the pile has gone', () => {
  const table = new TestTable(game).must(1, 'open', { seats: 2, options: { jokers: true, cards: 'small', match: 'either' } }).must(2, 'sit');
  const seen = () => table.view(1).game as View;
  while (seen().phase !== 'open' || !matches(seen().o, seen().top)) assert.ok(table.tick());
  const { k } = seen();
  table.must(2, 'move', { move: { snap: k } });
  const said = table.send(1, 'move', { move: { snap: k } });
  assert.match(JSON.stringify(said), /Too late: the pile has gone/);
});

test('one device: every seat says so, and then a snap says whose it is', () => {
  const table = new TestTable(game).must(1, 'open', { seats: 3, same: true });
  for (let n = 0; n < 3; n++) table.must(1, 'move', { move: { share: true } });
  let view = table.view(1);
  assert.equal((view.game as View).shared, true);
  table.tick();
  table.tick();
  view = table.view(1);
  assert.equal(view.seat, 0);
  const k = (view.game as View).k;
  table.must(1, 'move', { move: { snap: k, by: 2 } });
  assert.deepEqual((table.view(1).game as View).did, [0, 0, 2]);
  assert.equal(table.send(1, 'move', { move: { snap: k, by: 2 } }).ok, false);
  table.must(1, 'move', { move: { snap: k, by: 1 } });
});

test('one device: nobody online can snap for someone else', () => {
  const table = new TestTable(game).must(1, 'open', { seats: 2 }).must(2, 'sit');
  table.must(1, 'move', { move: { share: true } });
  assert.equal(table.send(1, 'move', { move: { share: true } }).ok, false);
  table.tick();
  table.tick();
  const { k, shared } = table.view(1).game as View;
  assert.equal(shared, false);
  // The table leaves out what is not in the list of moves: it is a snap of the sender's own.
  table.must(1, 'move', { move: { snap: k, by: 1 } });
  assert.deepEqual((table.view(1).game as View).did, [2, 0]);
});

test('computer players answer a pair in a human time, the better the sooner, and leave most cards alone', () => {
  const at = fall(set({ turning: 'slow' }, [[c(1), c(7)], [d(1), d(7)]]), 1);
  let quiet = 0;
  const means = [1, 2, 3].map((level) => {
    let sum = 0;
    at.state.pile = [c(7), d(7)];
    at.state.up = 2;
    for (let nerve = 0; nerve < 100; nerve++) {
      at.state.nerves = [nerve, nerve];
      const wait = game.pace!(at.state, 0, level);
      assert.ok(wait >= 380 && wait < 3300, `level ${level} waits ${wait}`);
      sum += wait;
    }
    at.state.pile = [c(7), d(2)];
    for (let nerve = 0; nerve < 100; nerve++) {
      at.state.nerves = [nerve, nerve];
      if (game.pace!(at.state, 0, level) > BEAT.slow!) quiet++;
    }
    return sum / 100;
  });
  assert.ok(means[0]! > means[1]! + 250 && means[1]! > means[2]! + 250, String(means));
  assert.ok(quiet >= 285);
});

test('an easy computer player catches a card now and then, however fast they fall', () => {
  for (const [turning, seats] of [['fast', 2], ['fast', 3], ['usual', 6]] as const) {
    const at = fall(start<State, Move>(game, { turning }, { seats }));
    at.state.pile = [c(7), d(7)];
    at.state.up = 2;
    let caught = 0;
    for (let nerve = 0; nerve < 100; nerve++) {
      at.state.nerves.fill(nerve);
      if (game.pace!(at.state, 0, 1) < BEAT[turning]! - LAND) caught++;
    }
    assert.ok(caught >= 5 && caught <= 40, `${turning}, ${seats} seats: ${caught} in a hundred`);
  }
});

test('a table where a person does nothing: the better computer player wins', () => {
  let wins = 0;
  for (let round = 0; round < 6; round++) {
    const table = new TestTable(game).must(1, 'open', { seats: 3, bots: [1, 3], options: { target: 'twice' } });
    // The same table deals the same cards: let it get older by some moves.
    for (let n = 0; n < round; n++) table.must(1, 'resign').must(1, 'again');
    while (table.view(1).phase === 'play') assert.ok(table.tick());
    const { result, seats } = table.view(1);
    if (result!.winners.some((seat) => seats[seat]!.bot === 3)) wins++;
  }
  assert.ok(wins >= 5, `${wins} of 6`);
});
