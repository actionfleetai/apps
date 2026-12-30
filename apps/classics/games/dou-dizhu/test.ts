import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, rngOver, seeded, type Card, type Rng } from '../../kit/rules/index.ts';
import { start, testGame, type Trial } from '../../kit/test/harness.ts';
import { byPower, complete, find, hints, nameOf, power, read, readings, splitOf } from './combos.ts';
import { game, stake, type Move, type State, type View } from './rules.ts';

testGame(game, import.meta.url, {
  longest: 3000,
  // Now and then its partner is the random one, and three rounds are few.
  beats: 6,
  // Some play that goes, some that may not, and passing.
  anyMove(view: View, rng: Rng): Move {
    const ways = find(view.hand, view.closed ? null : view.pile.at(-1)!);
    if (rng.chance(1, 12)) return { cards: view.hand.filter(() => rng.chance(1, 4)) };
    return ways.length && !rng.chance(1, 4) ? { cards: rng.pick(ways).cards } : view.closed ? { cards: [view.hand[0]!] } : { pass: true };
  },
});

const SMALL = 53, BIG = 52;
/** Cards in short: "3 4 5", "77 88 9". 0 is a ten, 1 an ace, s and b the jokers. Each has the lowest suit that is free. */
function cards(text: string): Card[] {
  const seen = new Map<string, number>();
  return [...text.replaceAll(' ', '')].map((sign) => {
    if (sign === 's') return SMALL;
    if (sign === 'b') return BIG;
    const suit = seen.get(sign) ?? 0;
    seen.set(sign, suit + 1);
    return cardOf(suit, '1234567890jqk'.indexOf(sign));
  });
}
const kind = (text: string, top: string | null = null) => {
  const one = read(cards(text), top === null ? null : read(cards(top), null));
  return one && `${one.kind} ${one.power}`;
};

test('every kind of play', () => {
  const is: Record<string, string> = {
    '3': '1x1+0 3', '2': '1x1+0 15', s: '1x1+0 16', b: '1x1+0 17',
    '77': '2x1+0 7', '777': '3x1+0 7', '7773': '3x1+1 7', '77733': '3x1+2 7', '777b': '3x1+1 7',
    '34567': '1x5+0 7', '0jqk1': '1x5+0 14', '34567890jqk1': '1x12+0 14',
    '334455': '2x3+0 5', 'qqkk1100jj': '2x5+0 14',
    '333444': '3x2+0 4', '33344456': '3x2+1 4', '33344455': '3x2+1 4', '3334445566': '3x2+2 4', 'kkk1112s': '3x2+1 14',
    '333344': '4x1+1 3', '333345': '4x1+1 3', '33334455': '4x1+2 3', '33332s': '4x1+1 3',
    '7777': 'bomb 7', sb: 'rocket 17', '333444555777': '3x3+1 5',
  };
  for (const [text, what] of Object.entries(is)) assert.equal(kind(text), what, text);
});

test('what does not go together', () => {
  for (const text of ['34', '3456', '3344', 'jqk12', 'k123456', '112233', '111222', '77734', '33335', '3333sb', '333444sb', '33344434', '333444555566', '33334444', '3334445', '2s', '34567s', '3334445567']) assert.equal(kind(text), null, text);
});

test('cards that can be taken in two ways go on what lies there', () => {
  assert.equal(kind('333444555666'), '3x4+0 6', 'led, it is four in a row');
  assert.equal(kind('333444555666', '333444555789'), '3x3+1 6', 'and on three with extras it is that');
  assert.equal(kind('333444555666777j'), '3x4+1 7', 'the higher row, if there are two');
});

test('the same kind and higher, then bombs, then the rocket', () => {
  const goes = (text: string, top: string) => !!find(cards(text), read(cards(top), null)).length;
  assert.ok(goes('4', '3') && goes('2', '1') && goes('b', 's') && !goes('s', 'b') && !goes('3', '2'));
  assert.ok(goes('45678', '34567') && goes('456789', '34567'), 'a longer run has a shorter one in it');
  assert.ok(!goes('4567', '34567') && !goes('34567', '34567'));
  assert.ok(goes('4445', '3339') && !goes('444', '3339'));
  assert.ok(goes('3333', '222') && goes('3333', '0jqk1') && goes('3333', '222255') && goes('4444', '3333') && !goes('3333', '4444'));
  assert.ok(goes('sb', '2222') && !goes('2222', 'sb'));
  assert.equal(nameOf(find(cards('444455'), read(cards('33335566'), null))[0]!), 'Bomb of 4s', 'four with two are no bomb');
  assert.ok(goes('4444', '333355'));
});

/** Every choice out of a small hand, one by one. */
function everything(hand: Card[], top: ReturnType<typeof read>): Set<string> {
  const found = new Set<string>();
  for (let mask = 1; mask < 1 << hand.length; mask++) {
    const some = hand.filter((_, n) => mask & (1 << n));
    for (const one of readings(some)) if (!top || one.kind === 'rocket' || (one.kind === top.kind ? one.power > top.power : one.kind === 'bomb' && top.kind !== 'rocket')) found.add(`${one.kind} ${one.power}`);
  }
  return found;
}
test('what is found in a hand is all there is, and can be played', () => {
  const luck = rngOver(seeded(1, 2, 3, 4));
  for (let k = 0; k < 60; k++) {
    // Few ranks, so that there is much to find.
    const from = luck.below(9);
    const pack = Array.from({ length: 54 }, (_, card) => card).filter((card) => power(card) >= 3 + from && power(card) <= 8 + from);
    const hand = luck.shuffle(pack).slice(0, 12);
    const led = luck.pick(find(luck.shuffle([...pack]).slice(0, 9), null));
    for (const top of [null, led]) {
      const ways = find(hand, top);
      for (const one of ways) {
        assert.ok(one.cards.every((card) => hand.includes(card)));
        assert.ok(readings(one.cards).some((is) => is.kind === one.kind && is.power === one.power), `${nameOf(one)} of ${one.cards}`);
      }
      assert.deepEqual([...new Set(ways.map((one) => `${one.kind} ${one.power}`))].sort(), [...everything(hand, top)].sort());
    }
  }
});

test('the fewest plays for a hand', () => {
  const turns = (text: string) => splitOf(cards(text)).turns;
  assert.equal(turns('34567'), 1);
  assert.equal(turns('3456789'), 1);
  assert.equal(turns('33344456'), 1);
  assert.equal(turns('3345567'), 3, 'a run, a three and a five');
  assert.equal(turns('33344455667788'), 2);
  assert.equal(turns('4444 sb 9'), 3, 'bombs are kept whole');
});

test('cards picked are finished with as few more as can be', () => {
  const done = (hand: string, picked: number[], top: string | null = null) => {
    const held = cards(hand), one = complete(held, picked.map((n) => held[n]!), top === null ? null : read(cards(top), null));
    return one && nameOf(one);
  };
  assert.equal(done('3456789', [1, 2]), 'Run 3 to 7');
  assert.equal(done('34567 99', [5], '44'), 'Pair of 9s');
  assert.equal(done('3445678', [0, 1, 2, 3, 4, 5]), 'Run 3 to 7', 'swept over one card too many');
  assert.equal(done('777 5 9', [0, 1, 4], '6663'), 'Three 7s and one');
  assert.equal(done('345 9', [0], '1'), null);
});

test('hints: the cheapest first, and bombs last', () => {
  const ways = hints(cards('5 88 9999 k sb'), read(cards('4'), null)).map(nameOf);
  assert.equal(ways[0], '5♣');
  assert.deepEqual(ways.slice(-2), ['Bomb of 9s', 'Rocket']);
});

// ---------- the course of a round ----------

const begin = (options: Record<string, number | string | boolean> = {}, seed = 1) => {
  const at = start(game, { rounds: 1, ...options }, { seats: 3, seed }) as Trial<State, Move>;
  at.state.own.start = at.state.turn = 0;
  return at;
};
/** Seat 0 is the landlord for so many points, and these are the hands. */
const set = (hands: string[], bid = 1, options = {}) => {
  const at = begin(options);
  at.play({ bid });
  if (bid < 3) at.play({ bid: 0 }).play({ bid: 0 });
  // One pack for all three, so that no card is there twice.
  const used = new Map<string, number>();
  at.state.hands = hands.map((text) => [...text.replaceAll(' ', '')].map((sign) => {
    const suit = used.get(sign) ?? 0;
    used.set(sign, suit + 1);
    return sign === 's' ? SMALL : sign === 'b' ? BIG : cardOf(suit, '1234567890jqk'.indexOf(sign));
  }));
  at.state.known = [];
  return at;
};
/** Plays the cards of these ranks from the hand of whoever is to play. */
const lay = (at: Trial<State, Move>, text: string) => {
  const by = byPower(at.state.hands[at.turn[0]!]!);
  return at.play({ cards: cards(text).map((card) => by[power(card)]!.shift()!) });
};
const pass = (at: Trial<State, Move>, times = 1) => {
  for (let n = 0; n < times; n++) at.play({ pass: true });
  return at;
};

test('17 cards each, and three that nobody sees until there is a landlord', () => {
  const at = begin();
  assert.deepEqual(at.state.hands.map((hand) => hand.length), [17, 17, 17]);
  assert.deepEqual(at.view(1).stock, [null, null, null]);
  const three = [...at.state.stock];
  at.play({ bid: 0 }).play({ bid: 2 }).play({ bid: 0 });
  assert.equal(at.state.own.lord, 1);
  assert.deepEqual(at.turn, [1], 'the landlord leads');
  assert.equal(at.state.hands[1]!.length, 20);
  assert.deepEqual([...at.view(0).own.three].sort(), three.sort());
  assert.equal(at.view(2).hands[1].filter((card: Card | null) => card !== null).length, 3, 'only those three are known');
  assert.deepEqual(at.state.sides, [1, 0, 1]);
});

test('bids go up, each player has one, and three ends it', () => {
  const at = begin();
  assert.deepEqual(at.moves(), [{ bid: 0 }, { bid: 1 }, { bid: 2 }, { bid: 3 }]);
  at.play({ bid: 1 });
  assert.deepEqual(at.moves(), [{ bid: 0 }, { bid: 2 }, { bid: 3 }]);
  at.refused({ bid: 1 });
  at.play({ bid: 2 }).play({ bid: 3 });
  assert.deepEqual([at.state.own.lord, stake(at.state)], [2, 3]);
  const quick = begin().play({ bid: 3 });
  assert.equal(quick.state.phase, 'play');
});

test('all pass: dealt again, the next one bids first, and the third time somebody has to', () => {
  const at = begin();
  const before = JSON.stringify(at.state.hands);
  at.play({ bid: 0 }).play({ bid: 0 }).play({ bid: 0 });
  assert.notEqual(JSON.stringify(at.state.hands), before);
  assert.deepEqual([at.state.phase, at.turn[0], at.state.no], ['bid', 1, 0]);
  for (let n = 0; n < 6; n++) at.play({ bid: 0 });
  assert.equal(at.state.phase, 'play');
  assert.deepEqual([at.state.own.lord, stake(at.state)], [2, 1]);
});

test('call and grab: each grab doubles, and whoever called has the last word', () => {
  const at = begin({ bidding: 'grab' });
  at.play({ bid: 1 }).play({ bid: 1 }).play({ bid: 1 });
  assert.deepEqual([at.turn[0], at.state.own.lord, at.state.own.bid], [0, 2, 4]);
  at.play({ bid: 1 });
  assert.deepEqual([at.state.phase, at.state.own.lord, stake(at.state)], ['play', 0, 8]);

  const left = begin({ bidding: 'grab' }).play({ bid: 1 }).play({ bid: 1 }).play({ bid: 0 }).play({ bid: 0 });
  assert.deepEqual([left.state.own.lord, stake(left.state)], [1, 2], 'the caller lets it go');
  const alone = begin({ bidding: 'grab' }).play({ bid: 0 }).play({ bid: 1 }).play({ bid: 0 });
  assert.deepEqual([alone.state.phase, alone.state.own.lord, stake(alone.state)], ['play', 1, 1], 'nobody grabbed it');
  const last = begin({ bidding: 'grab' }).play({ bid: 0 }).play({ bid: 0 }).play({ bid: 1 });
  assert.deepEqual([last.state.phase, last.state.own.lord], ['play', 2], 'whoever passed has no say any more');
});

test('higher or pass, and a pass is for one turn', () => {
  const at = set(['3 9 k', '5 0 2', '7 8 1']);
  assert.match(at.refused({ pass: true }), /You lead/);
  lay(at, '3');
  lay(at, '5');
  pass(at);
  lay(at, '9');
  assert.match(at.refused({ cards: [at.state.hands[2]![0]!] }), /from your hand/);
  lay(at, '0');
  assert.match(at.refused({ cards: [at.state.hands[2]![0]!] }), /does not beat/);
  lay(at, '1');
  assert.deepEqual(at.turn, [0]);
  pass(at, 2);
  assert.deepEqual([at.state.closed, at.turn[0]], [true, 2]);
});

test('the landlord goes out: twice the points, once from each farmer', () => {
  const at = set(['3 6', '5 0 2', '4 8 1'], 2);
  lay(at, '3');
  lay(at, '5');
  pass(at);
  lay(at, '6');
  assert.deepEqual(at.over, { winners: [0], reason: 'The landlord ran out of cards first', scores: [4, -2, -2] });
});

test('a farmer goes out: both have won', () => {
  const at = set(['3 6 6', '5', '4 8 1'], 3);
  lay(at, '3');
  at.state.own.plays[0] = 2;
  lay(at, '5');
  assert.deepEqual(at.over, { winners: [1, 2], reason: 'A farmer ran out of cards first', scores: [-6, 3, 3] });
});

test('bombs and the rocket double, and a spring doubles once more', () => {
  const spring = set(['3333 sb 4', '5 0', '6 8'], 1);
  lay(spring, '3333');
  pass(spring, 2);
  lay(spring, 'sb');
  pass(spring, 2);
  lay(spring, '4');
  assert.equal(spring.state.own.spring, 'spring');
  assert.deepEqual(spring.over!.scores, [16, -8, -8]);

  const back = set(['3 4', '5 6', '7 8'], 1);
  lay(back, '3');
  lay(back, '5');
  pass(back, 2);
  lay(back, '6');
  assert.equal(back.state.own.spring, 'back', 'the landlord played only once');
  assert.deepEqual(back.over!.scores, [-4, 2, 2]);

  const plain = set(['3333 4', '5 0', '6 8'], 1, { doubles: false });
  lay(plain, '3333');
  pass(plain, 2);
  lay(plain, '4');
  assert.deepEqual(plain.over!.scores, [2, -1, -1]);
});

test('an open hand is seen by all, and nobody else’s', () => {
  const at = begin({ open: true });
  assert.ok(at.view(1).hands[0].every((card: Card | null) => card === null));
  at.play({ bid: 3 });
  for (const seat of [1, 2, null]) {
    assert.deepEqual([...at.view(seat).hands[0]].sort(), [...at.state.hands[0]!].sort());
    assert.ok(at.view(seat).hands[seat === 1 ? 2 : 1].every((card: Card | null) => card === null));
  }
});

test('three rounds: a new deal, the next one bids first, and the most points win', () => {
  const at = set(['3', '5 0', '6 8'], 1, { rounds: 3 });
  lay(at, '3');
  assert.equal(at.over, null);
  assert.deepEqual(at.state.won, [4, -2, -2]);
  at.play({ go: true }, 2);
  assert.deepEqual([at.state.phase, at.turn[0], at.state.own.bid, at.state.scores], ['bid', 1, 0, [4, -2, -2]]);
  Object.assign(at.state, { no: 2, phase: 'play', hands: [cards('3 4'), cards('5'), cards('6')], turn: 1, closed: true });
  Object.assign(at.state.own, { lord: 0, bid: 2, plays: [1, 2, 2], spring: '', bombs: 0 });
  at.state.sides = [0, 1, 1];
  lay(at, '5');
  assert.deepEqual(at.over, { winners: [1, 2], reason: 'Most points after 3 rounds', scores: [-4, 2, 2] });
});

test('all level at the end is a draw, and two farmers level at the top share it', () => {
  const end = (scores: number[]) => {
    const at = begin({ rounds: 3 });
    Object.assign(at.state, { no: 2, phase: 'count', scores });
    return at.over;
  };
  assert.deepEqual(end([0, 0, 0]), { winners: [], reason: 'All level after 3 rounds', scores: [0, 0, 0] });
  assert.deepEqual(end([-4, 2, 2])!.winners, [1, 2]);
});

test('the list of moves tells what was played, whatever was sent along with it', () => {
  const at = set(['3 6', '5 0 2', '4 8 1']);
  const [three] = at.state.hands[0]!;
  assert.equal(game.say(at.state, 0, { cards: [three!], bid: 9 }), '3♣');
  at.play({ cards: [three!], bid: 9 });
  assert.equal(game.say(at.state, 1, { pass: true, bid: 9 }), 'Passes');
  assert.equal(game.say(at.state, 1, { pass: true, cards: at.state.hands[1]! }), 'Passes', 'and not what is in the hand');
});

// ---------- the computer player ----------

const asks = (at: Trial<State, Move>, level: 1 | 2 | 3, seed = 1): Move => game.bot(at.view(at.turn[0]!), { seat: at.turn[0]!, level, options: at.options as never, moves: at.game.moves(at.state, at.turn[0]!), rng: rngOver(seeded(seed, 5, 6, 7)) })!;

test('a farmer leaves the other one in the lead, and lets them go out', () => {
  const at = set(['3 4 9 9 0 0 j', 'k 5 5 7 7', '2 6 6 8 8 1'], 1);
  lay(at, '3');
  lay(at, 'k');
  assert.deepEqual(asks(at, 2), { pass: true }, 'no two on the partner’s king');
  const feed = set(['3 0 0 j j q q', '4 5 8 8 1 1', '9'], 1);
  Object.assign(feed.state, { turn: 1 });
  for (const level of [2, 3] as const) assert.deepEqual(asks(feed, level).cards?.length, 1, 'one card, for a partner who has one');
});
test('no single card is led to a landlord who has one left, if there is a pair', () => {
  const at = set(['9', '3 4 5 5 8 8', '6 7 0 j j'], 1);
  Object.assign(at.state, { turn: 1 });
  for (const level of [2, 3] as const) assert.equal(asks(at, level).cards!.length, 2);
});
test('a good hand is bid for, and a poor one is not', () => {
  const at = begin();
  at.state.hands[0] = cards('2222 sb 11 kk qq jj 0 9 8');
  assert.equal(asks(at, 2).bid, 3);
  at.state.hands[0] = cards('3344668800jj5790k'.slice(0, 17));
  assert.equal(asks(at, 2).bid, 0);
});
