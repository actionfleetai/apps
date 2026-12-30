// The melds themselves, and small games made only to try what the engine
// offers. Each stands for a kind; the smallest is the example in README.md.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, CLUBS, DIAMONDS, HEARTS, isJoker, rank, refuse, rngOver, seeded, SPADES, suit, type Card } from '../../rules/index.ts';
import { start } from '../../test/harness.ts';
import { staysHidden } from '../../test/hidden.ts';
import { arrange, cardLaw, endsFor, extend, leftIn, meldGame, meldsIn, playedTo, sameCards, standsFor, type Law, type Melds, type Move, type State } from './rules.ts';

const of = (suit: number, deck = 0) => (n: number): Card => cardOf(suit, n - 1, deck);
const c = of(CLUBS), d = of(DIAMONDS), h = of(HEARTS), s = of(SPADES);
const JOKERS = [52, 53];
const worth = (card: Card) => (isJoker(card) ? 15 : Math.min(rank(card) + 1, 10));
const whole = (decks = 1, jokers = 0) => Array.from({ length: decks }, (_, deck) => Array.from({ length: 52 + jokers }, (_, face) => deck * 64 + face)).flat();

// ---------- melds ----------

/** The least left, by trying every way there is. */
function slowly(hand: Card[], law: Law): number {
  const total = hand.reduce((sum, card) => sum + law.worth(card), 0);
  // Which of two wild cards is no matter to `meldsIn`, so here each is tried.
  const melds = meldsIn(hand, law);
  const wild = hand.filter(law.wild);
  let best = total;
  const go = (from: number, used: Card[], wilds: number, left: number) => {
    best = Math.min(best, left);
    for (let n = from; n < melds.length; n++) {
      const real = melds[n]!.cards.filter((card) => !law.wild(card)), more = melds[n]!.cards.length - real.length;
      if (wilds + more > wild.length || real.some((card) => used.includes(card))) continue;
      go(n + 1, [...used, ...real], wilds + more, left - melds[n]!.cards.reduce((sum, card) => sum + law.worth(card), 0));
    }
  };
  go(0, [], 0, total);
  return best;
}

test('the best arrangement is the best there is', () => {
  const rng = rngOver(seeded(1, 2, 3, 4));
  const laws: [Law, Card[]][] = [[cardLaw({ worth }), whole()], [cardLaw({ worth, aces: 'both' }), whole(1, 2)], [cardLaw({ worth, aces: 'high', twins: true, wilds: 1 }), whole(2, 2)]];
  for (const [law, pack] of laws) {
    for (let n = 0; n < 150; n++) {
      // Few ranks, or little would ever fit.
      const hand = rng.shuffle(pack.filter((card) => isJoker(card) || rank(card) < 5 || rank(card) > 11)).slice(0, 10);
      const found = arrange(hand, law);
      assert.equal(found.left, slowly(hand, law), hand.join());
      assert.deepEqual([...found.melds.flatMap((meld) => meld.cards), ...found.dead].sort((a, b) => a - b), [...hand].sort((a, b) => a - b));
      for (const { cards } of found.melds) assert.ok(meldsIn(cards, law).some((meld) => sameCards(meld.cards, cards, law)), `${cards} is no meld`);
    }
  }
});

test('a hand of forty cards is arranged too', () => {
  const law = cardLaw({ worth, twins: true });
  const from = performance.now();
  const { melds, dead } = arrange(whole(2).filter((_, n) => n % 5 < 2), law);
  assert.ok(melds.length > 5 && dead.length < 20);
  assert.ok(performance.now() - from < 200);
});

test('where one more card fits, and what a wild card stands for', () => {
  const law = cardLaw({ worth, aces: 'both' });
  const [run] = arrange([h(2), h(3), h(4)], law).melds;
  assert.deepEqual([h(1), h(5), h(6), s(5), 52].map((card) => endsFor(run!, card, law)), [['low'], ['high'], [], [], ['high', 'low']]);
  extend(run!, 52, 'low');
  assert.deepEqual([standsFor(run!, 0), endsFor(run!, 53, law), endsFor(run!, h(13), law)], [0, ['high'], []]);
  const [set] = arrange([h(9), s(9), d(9)], law).melds;
  assert.deepEqual([endsFor(set!, c(9), law), endsFor(set!, h(9), law), endsFor(set!, 52, law)], [['high'], [], ['high']]);
});

test('two real cards at least, and no more wild ones than the law has', () => {
  assert.equal(meldsIn([h(9), ...JOKERS], cardLaw({ worth })).length, 0);
  assert.ok(meldsIn([h(9), s(9), ...JOKERS], cardLaw({ worth })).some((meld) => meld.cards.length === 4));
  assert.ok(meldsIn([h(9), s(9), ...JOKERS], cardLaw({ worth, wilds: 1 })).every((meld) => meld.cards.length === 3));
});

test('one real card and two wild ones, where the law has it', () => {
  const law = cardLaw({ worth, real: 1 });
  assert.equal(meldsIn([...JOKERS], law).length, 0);
  assert.equal(arrange([h(4), h(5), h(6), s(9), ...JOKERS], law).left, 0);
  assert.equal(arrange([h(4), h(5), h(6), s(9), ...JOKERS], cardLaw({ worth })).left, 9);
  const rng = rngOver(seeded(5, 6, 7, 8)), pack = [...whole(1), ...JOKERS];
  for (let n = 0; n < 60; n++) {
    const hand = [...rng.shuffle(pack.filter((card) => rank(card) < 6 && !isJoker(card))).slice(0, 7), ...JOKERS];
    assert.equal(arrange(hand, law).left, slowly(hand, law), hand.join());
  }
});

// ---------- the games ----------

/** The example in README.md. */
const small: Melds = {
  options: {},
  seats: [2, 4],
  law: () => cardLaw({ worth }),
  pack: () => whole(),
  each: () => 7,
  score(at) {
    const left = at.hands.map((_, seat) => leftIn(at, seat, cardLaw({ worth })));
    return left.map((_, seat) => (seat === at.end!.by ? left.reduce((sum, one) => sum + one, 0) : 0));
  },
  ends: (at) => playedTo(at, { to: 50, hands: 5 }),
};

/** Partners, sets of any size with twos and jokers in them, the whole pile or nothing, and a long meld to go out: as in canasta. */
const ranks = cardLaw({ worth, wild: (card) => isJoker(card) || rank(card) === 1, twins: true, runs: false, set: 99, wilds: 3 });
const pairs: Melds<any, { why: string }> = {
  options: {},
  seats: [4, 4],
  sides: () => [0, 1, 0, 1],
  law: () => ranks,
  pack: () => whole(2, 2),
  each: () => 11,
  dealt: (at) => void (at.own = { why: '' }),
  draws: () => 2,
  reach: () => 'all',
  barred: (at) => (ranks.wild(at.pile.at(-1)!) ? 'A wild card on top closes the pile.' : null),
  owed: (_, cards) => cards.at(-1)!,
  adds: (at, seat, to) => at.sides[to.seat] === at.sides[seat],
  out: (at, seat) => (at.table.some((meld) => at.sides[meld.seat] === at.sides[seat] && meld.cards.length > 5) ? 'any' : 'not'),
  goesOn: () => true,
  score: (at) => at.sides.map((side) => at.table.reduce((sum, meld) => sum + (at.sides[meld.seat] === side ? meld.cards.length : 0), 0)),
  ends: (at) => playedTo(at, { hands: 2 }),
};

/** One wild card that the deal chooses, fifteen for who starts, nothing on the table, and a move of its own to finish: as with tiles. */
type Last = Move & { finish?: Card };
const tiles: Melds<any, { wild: number }, Last> = {
  options: {},
  seats: [2, 4],
  law: (at) => cardLaw({ worth: () => 1, wild: (card) => card % 64 === at.own.wild, aces: 'both' }),
  name: (card) => `tile ${card}`,
  pack: () => whole(2),
  each: (at, seat) => (seat === (at.dealer + 1) % at.seats ? 15 : 14),
  bare: true,
  dealt(at) {
    at.own = { wild: at.stock.shift()! % 64 };
    at.phase = 'play';
  },
  lays: false,
  acts: {
    moves: (at, seat) => at.hands[seat]!.filter((card) => arrange(at.hands[seat]!.filter((one) => one !== card), tiles.law(at)).left === 0).map((finish) => ({ finish })),
    play: (at, seat) => void (at.end = { by: seat, how: 'out' }),
    say: () => 'finishes',
    quick: (_, __, moves) => moves.find((move) => move.finish !== undefined) ?? null,
  },
  score: (at) => at.hands.map((_, seat) => (seat === at.end!.by || at.end!.by < 0 ? 0 : -2)),
  ends: (at) => playedTo(at, { hands: 2 }),
};

const kinds: [string, Melds, number][] = [['small', small, 3], ['pairs', pairs, 4], ['tiles', tiles as Melds, 2]];
for (const [name, rules, seats] of kinds) {
  const game = meldGame(rules);
  test(`${name}: random games end, the computer plays, and nothing hidden is told`, () => {
    for (const mind of [false, true]) {
      for (let seed = 1; seed < 4; seed++) {
        const at = start(game, {}, { seats, seed });
        const all = (state: any) => state.stock.length + state.pile.length + state.hands.flat().length + state.table.flatMap((meld: any) => meld.cards).length;
        const cards = all(at.state);
        let hand = 0;
        for (let n = 0; !at.over; n++) {
          assert.ok(n < 4000, 'it does not end');
          const { rng } = at.ctx();
          const seat = at.turn[0]!, moves = at.moves();
          assert.ok(moves.length, `${JSON.stringify(at.state.phase)}: no move`);
          at.play(mind ? game.bot(at.view(seat), { seat, level: ((n + seed) % 3) + 1 as 1, options: {}, moves, rng })! : rng.pick(moves));
          if (at.state.no === hand) assert.equal(all(at.state), cards, 'a card is lost');
          hand = at.state.no;
        }
      }
    }
    staysHidden(game, {}, { seats, longest: 600 });
  });
}

test('the whole pile: the top card has to be laid down, and a hand that may not go out keeps a card', () => {
  const at = start(meldGame(pairs), {}, { seats: 4 });
  Object.assign(at.state, { pile: [c(4), c(6), h(9)], from: [-1, 0, 1], turn: 0 });
  at.state.hands[0] = [c(9), d(9)];
  at.play({ take: 3 });
  assert.equal(at.state.owes, h(9));
  assert.match(at.refused({ throw: c(4) }), /First lay down/);
  at.play({ meld: [c(9), d(9), h(9)].sort((a, b) => a - b) }).play({ throw: c(4) });
  assert.equal(at.state.hands[0].length, 1);
  Object.assign(at.state, { pile: [c(2)], from: [0], turn: 0 });
  assert.match(at.refused({ take: 1 }), /wild card on top/);
  at.state.hands[0] = [s(9)];
  at.state.stock.push(c(12), of(CLUBS, 1)(9), s(5));
  at.play({ draw: true });
  assert.equal(at.state.hands[0].length, 3);
  at.play({ add: of(CLUBS, 1)(9), to: 0 });
  assert.ok(!at.moves().some((move) => move.add !== undefined), 'two cards have to stay');
});

test('an empty hand may be given more cards', () => {
  const game = meldGame({ ...small, emptied: (at, seat) => void (at.first[seat] !== 99 && (at.hands[seat] = at.stock.splice(-3), at.first[seat] = 99)) });
  const at = start(game, {}, { seats: 2 });
  at.state.hands[0] = [h(4), h(5)];
  at.state.stock.push(h(6));
  at.play({ draw: true }).play({ meld: [h(4), h(5), h(6)] });
  assert.deepEqual([at.state.hands[0].length, at.state.phase, at.turn], [3, 'play', [0]]);
});

test('a refusal of its own', () => {
  const game = meldGame({ ...tiles, acts: { ...tiles.acts!, play: () => refuse('no', 'Not today.') } } as Melds);
  const at = start(game, {}, { seats: 2 });
  at.state.own.wild = 51;
  at.state.hands[0] = [1, 2, 3, 4, 5, 14, 15, 16, 17, 18, 27, 28, 29, 30, 40];
  assert.equal(at.refused({ finish: 40 }), 'Not today.');
});

test('the fewest points win, where a game says so, and a tie is shared', () => {
  const at = { scores: [12, -3, 7], sides: [0, 1, 2], sheet: [[12, -3, 7]] };
  assert.equal(playedTo(at, { hands: 2, low: true }), null);
  assert.deepEqual(playedTo(at, { low: true }), { winners: [1], reason: 'One hand played', scores: [12, -3, 7] });
  assert.deepEqual(playedTo({ ...at, scores: [7, 12, 7] }, { low: true })!.winners, [0, 2]);
  assert.deepEqual(playedTo(at)!.winners, [0]);
});

test('a knock in place of a draw, one more turn for the others, and a seat that drops out', () => {
  const game = meldGame<any, { knocked: number }, Move & { knock?: true; pass?: true }>({
    options: {},
    seats: [3, 3],
    law: () => cardLaw({ worth }),
    pack: () => whole(),
    each: () => 3,
    lays: false,
    dealt: (at) => void (at.own = { knocked: -1 }),
    plays: (at, seat) => at.scores[seat]! > -1,
    opens: {
      moves: (at) => (at.own.knocked < 0 ? [{ knock: true }] : [{ pass: true }]),
      play(at, seat, move) {
        if (move.knock) at.own.knocked = seat;
        at.phase = 'next';
      },
      say: (_, __, move) => (move.knock ? 'knocks' : 'passes'),
    },
    turned: (at) => void (at.turn === at.own.knocked && (at.end = { by: at.turn, how: 'knock' })),
    // The last seat still in it loses.
    score: (at) => { const out = at.scores.lastIndexOf(0); return at.scores.map((_, seat) => (seat === out ? -1 : 0)); },
    ends: (at) => (at.scores.filter((score) => score === 0).length === 1 ? { winners: [at.scores.indexOf(0)], reason: 'One left' } : null),
    bot: (_, { moves }) => moves!.at(-1)!,
  });
  const at = start(game, {}, { seats: 3 });
  assert.deepEqual([at.state.dealer, at.turn], [2, [0]]);
  assert.equal(game.say(at.state, 0, { knock: true }), 'knocks');
  at.play({ draw: true }).play({ throw: at.state.hands[0][0] }).play({ knock: true }).refused({ knock: true });
  at.play({ pass: true }).play({ take: 1 }).play({ throw: at.state.hands[0][0] });
  assert.deepEqual([at.state.end, at.state.phase, at.turn], [{ by: 1, how: 'knock' }, 'count', [0, 1]], 'whoever is out has no score to read');
  at.play({ go: true }, 0).play({ go: true }, 1);
  assert.deepEqual(at.state.hands.map((hand) => hand.length), [3, 3, 0]);
  assert.deepEqual([at.state.dealer, at.turn], [0, [1]], 'the deal and the turn go past it');
  const { rng } = at.ctx();
  while (!at.over) at.play(game.bot(at.view(at.turn[0]!), { seat: at.turn[0]!, level: 1, options: {}, moves: at.moves(), rng })!);
  assert.deepEqual(at.over.winners, [0]);
  staysHidden(game, {}, { seats: 3 });
});

test('a deal that is over before it began', () => {
  const at = start(meldGame({ ...small, dealt: (at) => void (at.no === 0 && (at.end = { by: 1, how: 'dealt' })) }), {}, { seats: 2 });
  assert.deepEqual([at.state.phase, at.state.sheet.length], ['count', 1]);
  at.play({ go: 'all' });
  assert.deepEqual([at.state.phase, at.state.no], ['draw', 1]);
});

test('points that count against you: once someone has the target, the fewest win', () => {
  const at = { scores: [12, 3, 24], sides: [0, 1, 2], sheet: [[], []] };
  assert.equal(playedTo(at, { to: 25, low: true }), null);
  at.scores[2] = 26;
  assert.deepEqual(playedTo(at, { to: 25, low: true }), { winners: [1], reason: 'Played to 25 points', scores: [12, 3, 26] });
  at.scores[0] = 3;
  assert.equal(playedTo(at, { to: 25, low: true }), null, 'a tie is played on');
});

test('a step says why a move of its own is refused', () => {
  const step = { moves: () => [{ draw: true }], play: () => {}, say: () => '', judge: (_: unknown, __: number, move: Move) => (move.throw === undefined ? undefined : 'Not in this step.') };
  const at = start(meldGame({ ...small, dealt: (one) => void (one.phase = 'first'), steps: { first: step } } as Melds), {}, { seats: 2 });
  assert.equal(at.refused({ throw: h(4) }), 'Not in this step.');
  assert.equal(at.refused({ take: 1 }), 'That is not a move you can make now.');
});

test('a discard may have to wait, and an act names one card for all of its rank', () => {
  const same = (list: Card[]): string => list.map(rank).sort().join();
  const lays = (at: State, seat: number): Card[][] => [at.hands[seat]!.filter((card) => rank(card) === 8).slice(0, 3)].filter((one) => one.length === 3);
  const game = meldGame<any, { why: string }, Move & { nines?: Card[] }>({
    ...pairs,
    lays: false,
    tied: (at, seat) => (at.table.some((meld) => meld.seat === seat) ? null : 'Lay down a meld first.'),
    acts: {
      moves: (at, seat) => lays(at, seat).map((nines) => ({ nines })),
      judge: (at, seat, move) => (!move.nines ? undefined : lays(at, seat).some((one) => same(one) === same(move.nines!)) ? null : 'Three nines, please.'),
      play(at, seat, { nines }) {
        at.table.push({ seat, cards: nines!, kind: 'set', low: 8, by: nines!.map(() => seat) });
        at.hands[seat] = at.hands[seat]!.filter((card) => !nines!.includes(card));
      },
      say: () => 'lays nines',
    },
  });
  const at = start(game, {}, { seats: 4 });
  at.state.hands[0] = [c(9), d(9), h(9), s(9), c(5), d(6)];
  at.state.phase = 'play';
  assert.equal(at.refused({ throw: c(5) }), 'Lay down a meld first.');
  assert.ok(at.moves().every((move: Move) => move.throw === undefined));
  assert.equal(at.refused({ nines: [c(9), d(9), c(5)] }), 'Three nines, please.');
  at.play({ nines: [s(9), h(9), d(9)] }).play({ throw: c(5) });
  assert.deepEqual(at.state.hands[0], [c(9), d(6)]);
});

test('cards kept back in the stock, and a hand that ends by itself', () => {
  const at = start(meldGame({ ...small, spare: () => 36 } as Melds), {}, { seats: 2 });
  at.play({ draw: true }).play({ throw: at.state.hands[at.turn[0]!]![0]! });
  assert.deepEqual([at.state.phase, at.state.stock.length], ['count', 36], 'one card of the 37 could be drawn');
  const long = start(meldGame({ ...small, longest: 2 }), {}, { seats: 2 });
  while (long.state.phase !== 'count') long.play({ draw: true }).play({ throw: long.state.hands[long.turn[0]!]![0]! });
  assert.deepEqual([long.state.turns, long.state.end], [4, { by: -1, how: 'long' }]);
});

test('a hand that is one meld, where the last card has to be thrown: the computer keeps one back', () => {
  const game = meldGame({ ...small, out: () => 'throw' });
  const at = start(game, {}, { seats: 2 });
  Object.assign(at.state, { phase: 'play', table: [] });
  at.state.hands[0] = [h(4), h(5), h(6), h(7)];
  for (const level of [1, 2, 3] as const) assert.equal(game.bot(at.view(0), { seat: 0, level, options: {}, moves: at.moves(), rng: at.ctx().rng })!.meld?.length, 3);
});

test('a patient player waits to go out all at once, until someone else nearly can', () => {
  const hard = (patient: boolean, theirs: number, mine: Card[]) => {
    const game = meldGame({ ...small, patient: () => patient });
    const at = start(game, {}, { seats: 2 });
    Object.assign(at.state, { phase: 'play', table: [] });
    at.state.hands = [mine, at.state.hands[1]!.slice(0, theirs)];
    return !!game.bot(at.view(0), { seat: 0, level: 3, options: {}, moves: at.moves(), rng: at.ctx().rng })!.meld;
  };
  const far = [h(4), h(5), h(6), s(9), c(13)], near = [h(4), h(5), h(6), s(9)];
  assert.deepEqual([hard(false, 7, far), hard(true, 7, far), hard(true, 3, far), hard(true, 7, near)], [true, false, true, true]);
});
