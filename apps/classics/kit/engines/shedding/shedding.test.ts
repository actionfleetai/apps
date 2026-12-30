// Small games, made only to try what the engine offers. Each stands for a kind:
// climbing with combinations and two sides, beating card by card with a trump,
// and one that uses only the table, with a pile that nobody sees.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, choice, copy, flag, high, rank, rngOver, seeded, suit, type Card, type Game } from '../../rules/index.ts';
import { start, type Trial } from '../../test/harness.ts';
import { staysHidden } from '../../test/hidden.ts';
import { beatingGame, discard, leave, refill, takeUp, type Beating } from './beating.ts';
import { climbingGame, type Climb, type Climbing, type Move as Climbs } from './climbing.ts';
import { choices, forget, get, give, groups, isIn, lay, lying, nextIn, sets, shedGame, standing, type Move, type Step, type Table } from './game.ts';

const c = (number: number): Card => cardOf(0, number - 1), d = (number: number): Card => cardOf(1, number - 1);
const h = (number: number): Card => cardOf(2, number - 1), s = (number: number): Card => cardOf(3, number - 1);
const pack = (low: number) => Array.from({ length: 52 }, (_, card) => card).filter((card) => high(card) >= low);

// ---------- the games ----------

/** The smallest climbing game: the example in README.md. */
const smallest = climbingGame({
  options: {},
  seats: [2, 6],
  pack: () => pack(2),
  order: (_at, card) => high(card),
  plays: (_at, hand) => sets(hand, high).map((set) => ({ ...set, kind: String(set.cards.length) })),
  score: (at) => at.hands.map((_, seat) => at.seats - 1 - at.out.indexOf(seat)),
  over: (at) => (at.phase === 'count' ? { winners: [at.out[0]!], reason: 'First to run out of cards' } : null),
});

/** One against two: bids, runs and bombs, more plays than are listed, and the first out ends it. */
type Lord = { lord: number; bids: number[]; bombs: number };
type Bids = Climbs & { bid?: number };
const bidding: Step<Climb<any, Lord>, Bids> = {
  phase: 'bid',
  start: (at) => void (at.own = { lord: -1, bids: [], bombs: 0 }),
  turn: (at) => (at.own.lord < 0 ? [at.turn] : []),
  moves: (at) => [0, 1, 2, 3].filter((bid) => !bid || bid > Math.max(0, ...at.own.bids)).map((bid) => ({ bid })),
  play(at, seat, { bid }, ctx) {
    const { own } = at;
    own.bids.push(bid!);
    ctx.note('bid', { seat, bid });
    const most = Math.max(...own.bids);
    if (own.bids.length === 3 && !most) return void (at.phase = 'deal');
    at.turn = (seat + 1) % 3;
    if (own.bids.length < 3 && most < 3) return;
    own.lord = (at.no + own.bids.indexOf(most)) % 3;
    at.sides = at.sides.map((_, n) => (n === own.lord ? 0 : 1));
    get(at, own.lord, at.stock.splice(0), -1);
  },
  likes: (at, seat) => (move) => (move.bid ? at.hands[seat]!.filter((card) => high(card) > 13).length * 10 - 30 - move.bid : 0),
};
const landlord: Climbing<any, Climb<any, Lord>, Bids> = {
  options: { hands: choice('Hands', [[1, 'One'], [2, 'Two']], 2) },
  seats: [3, 3],
  pack: () => pack(8),
  order: (_at, card) => high(card),
  deal(at) {
    for (let n = 0; n < 24; n++) at.hands[n % 3]!.push(at.stock.pop()!);
  },
  steps: [bidding],
  begin: (at) => void (at.turn = at.own.lord),
  plays: (at, hand) => all(hand).flatMap((cards) => landlord.read!(at, cards) ?? []),
  read(_at, cards) {
    const by = groups(cards, high), power = by.at(-1)!.power;
    if (by.length === 1) return { cards, power, kind: cards.length === 4 ? 'bomb' : String(cards.length) };
    const run = by.length >= 5 && by.length === cards.length && by.every((one, n) => one.power === by[0]!.power + n);
    return run ? { cards, power, kind: `run-${by.length}` } : null;
  },
  beats: (_at, play, top) => (play.kind === top.kind ? play.power > top.power : play.kind === 'bomb'),
  played: (at, play) => void (play.kind === 'bomb' && at.own.bombs++),
  first: true,
  score: (at) => at.sides.map((side) => (side === at.sides[at.out[0]!] ? 1 : -1) * (side ? 1 : 2) * 2 ** at.own.bombs),
  worth: (at) => at.sides.map((side) => (at.out.length ? (side === at.sides[at.out[0]!] ? 100 : 0) : 50)),
  over(at) {
    if (at.phase !== 'count' || at.no + 1 < at.o.hands) return null;
    const best = Math.max(...at.scores);
    return { winners: at.scores.flatMap((score, seat) => (score === best ? [seat] : [])), reason: 'Most points', scores: at.scores };
  },
  say: (_before, _seat, move) => (move.bid === undefined ? null : `Bids ${move.bid}`),
};
/** Sets and runs. */
function all(hand: Card[]): Card[][] {
  const by = groups(hand, high), found = sets(hand, high).map((set) => set.cards);
  for (let from = 0; from < by.length; from++) for (let to = from + 4; to < by.length && by[to]!.power === by[from]!.power + to - from; to++) found.push(by.slice(from, to + 1).map((one) => one.cards[0]!));
  return found;
}
const landlordGame = climbingGame(landlord);

/** Attack, and beat it card by card with a higher one of the suit or a trump, or take it all. */
type Trump = { trump: number; defender: number };
type Fights = Move & { card?: Card; take?: true; done?: true };
const attack: Beating<any, Table<any, Trump>, Fights> = {
  options: {},
  seats: [2, 5],
  pack: () => pack(6),
  order: (at, card) => high(card) + (suit(card) === at.own.trump ? 20 : 0),
  deal(at) {
    for (let n = 0; n < 6; n++) for (const hand of at.hands) hand.push(at.stock.pop()!);
    // The last card to be drawn lies face up under the stock.
    at.own = { trump: suit(at.stock[0]!), defender: 1 };
    at.known.push({ card: at.stock[0]!, by: -1 });
  },
  begin: (at) => void Object.assign(at.own, { defender: nextIn(at, at.turn) }),
  turn: (at) => [at.closed || lying(at).length % 2 === 0 ? at.turn : at.own.defender],
  moves(at, seat) {
    const cards = lying(at), hand = at.hands[seat]!;
    if (seat === at.own.defender) return [...hand.filter((card) => fends(at, card, cards.at(-1)!)).map((card) => ({ card })), { take: true as const }];
    const more = hand.filter((card) => !cards.length || cards.some((one) => rank(one) === rank(card))).map((card) => ({ card }));
    if (!cards.length) return more;
    return [...(at.hands[at.own.defender]!.length ? more : []), { done: true as const }];
  },
  play(at, seat, move, ctx) {
    const { defender } = at.own, attacker = at.turn;
    if (move.card !== undefined) {
      give(at, seat, [move.card]);
      lay(at, { by: seat, cards: [move.card] });
      return ctx.note('discard', { seat, card: move.card });
    }
    if (move.take) takeUp(at, seat, ctx);
    else discard(at, ctx);
    const order = [attacker, defender];
    refill(at, order, 6, ctx);
    leave(attack, at, order, ctx);
    at.turn = move.take || !isIn(at, defender) ? nextIn(at, defender) : defender;
    at.own.defender = nextIn(at, at.turn);
  },
  say: (_before, _seat, move) => (move.card !== undefined ? 'Plays' : move.take ? 'Takes' : 'Done'),
  likes: (at) => (move) => (move.card === undefined ? (move.take ? -60 : 0) : 20 - attack.order(at, move.card)),
};
const fends = (at: Table<any, Trump>, card: Card, on: Card) => (suit(card) === suit(on) ? high(card) > high(on) : suit(card) === at.own.trump);
const attackGame = beatingGame(attack);

/** Lay cards face down and say they are of the rank that is due. The next one may doubt, for a while. */
type Says = Move & { doubt?: true; trust?: true };
const liar = shedGame<any, Table<any, { due: number; open: boolean }>, Says>({
  options: { limit: flag('Timer', true) },
  seats: [2, 4],
  pack: () => pack(9),
  order: (_at, card) => high(card),
  own: () => ({ due: 0, open: false }),
  deal(at) {
    at.hands = at.hands.map((_, seat) => at.stock.filter((_card, n) => n % at.seats === seat));
    at.stock = [];
  },
  turn: (at) => (at.own.open ? [nextIn(at, at.turn)] : [at.turn]),
  moves: (at, seat) => (at.own.open ? [{ doubt: true }, { trust: true }] : choices(at.hands[seat]!, 1).map((cards) => ({ cards }))),
  play(at, seat, move, ctx) {
    if (move.cards) {
      give(at, seat, move.cards);
      lay(at, { by: seat, cards: move.cards });
      ctx.note('place', { seat, n: 1 });
      at.own.open = true;
      return ctx.wake(3000);
    }
    ctx.wake(0);
    const { by, cards } = at.pile.at(-1)!;
    if (move.doubt) {
      const loser = high(cards[0]!) - 9 === at.own.due ? seat : by;
      ctx.note('flip', { cards });
      const pile = lying(at);
      takeUp(at, loser, ctx);
      forget(at, pile);
      at.known.push(...cards.map((card) => ({ card, by: -1 })));
    }
    on(at);
  },
  wake: (at) => on(at),
  hide(view) {
    for (const play of view.pile) play.cards = play.cards.map(() => null as unknown as Card);
  },
  over: (at) => (at.out.length ? { winners: at.out, reason: 'First to run out of cards' } : at.turns > 600 ? { winners: [], reason: 'It went on too long' } : null),
  say: (_before, _seat, move) => (move.cards ? 'Lays a card' : move.doubt ? 'Doubts' : ''),
  likes: (at) => (move) => (move.cards ? (high(move.cards[0]!) - 9 === at.own.due ? 50 : 0) : move.doubt ? -5 : 0),
});
function on(at: Table<any, { due: number; open: boolean }>): void {
  if (!at.hands[at.turn]!.length) at.out.push(at.turn);
  at.own = { due: (at.own.due + 1) % 6, open: false };
  at.turn = nextIn(at, at.turn);
}

// ---------- what they show ----------

/** Computer players of these levels play to the end. */
function playOut(game: Game<any, any, any, any>, levels: (1 | 2 | 3)[], seed = 1): Trial<any, any> {
  const one = start(game, {}, { seats: levels.length, seed });
  const mind = rngOver(seeded(seed, 1, 2, 3));
  for (let n = 0; !one.over; n++) {
    assert.ok(n < 3000, 'it does not end');
    const seat = one.turn[0]!;
    const move = game.bot(copy(one.view(seat)), { seat, level: levels[seat]!, options: one.options as any, moves: game.moves(one.state, seat), rng: mind });
    one.play(move, seat);
    one.state = copy(one.state);
  }
  return one;
}
const kinds = { smallest: [smallest, 4], landlord: [landlordGame, 3], attack: [attackGame, 3], liar: [liar, 3] } as const;
for (const [name, [game, seats]] of Object.entries(kinds)) {
  test(`${name}: computer players play it to the end, and nothing hidden is told`, () => {
    for (let seed = 1; seed <= 4; seed++) {
      playOut(game, Array.from({ length: seats }, (_, n) => (n % 2 ? 1 : 2)), seed);
      staysHidden(game, {}, { seats, seed, longest: 400, anyMove: (view, rng) => ({ cards: rng.pick(all(view.hand)) }) });
    }
    playOut(game, [3, ...Array(seats - 1).fill(2)] as (2 | 3)[]);
  });
}

test('no card is lost or doubled on its way', () => {
  for (const [game, seats] of Object.values(kinds)) {
    const one = start(game as Game, {}, { seats, seed: 3 });
    const luck = rngOver(seeded(4, 4, 4, 4));
    const cards = () => [...one.state.hands.flat(), ...one.state.stock, ...one.state.gone, ...one.state.pile.flatMap((play: any) => play.cards)].sort((a, b) => a - b);
    const all = cards();
    for (let n = 0; n < 200 && !one.over; n++) {
      const seat = one.turn[0]!, list = game.moves(one.state, seat);
      one.play(list ? luck.pick(list as any[]) : game.bot(one.view(seat), { seat, level: 2, options: {} as any, moves: null, rng: luck }), seat);
      if (one.state.phase !== 'bid' && !one.state.turns) continue;
      assert.deepEqual(cards(), all);
    }
  }
});

test('sets: each number of each rank once, with the lowest suits', () => {
  assert.deepEqual(sets([h(9), c(9), s(4), d(9)], high).map((set) => set.cards), [[s(4)], [c(9)], [c(9), d(9)], [c(9), d(9), h(9)]]);
  assert.deepEqual(choices([5, 3, 9], 2), [[3, 5], [3, 9], [5, 9]]);
});

test('landlord: a hand that everyone passes is thrown in, and bids make the sides', () => {
  const at = start(landlordGame, {}, { seats: 3 }) as Trial<Climb<any, Lord>, Bids>;
  const { hands } = copy(at.state);
  at.play({ bid: 0 }).play({ bid: 0 }).play({ bid: 0 });
  assert.equal(at.state.phase, 'bid');
  assert.equal(at.state.no, 0);
  assert.notDeepEqual(at.state.hands, hands);
  at.play({ bid: 1 }).play({ bid: 3 });
  assert.deepEqual(at.state.sides, [1, 0, 1]);
  assert.equal(at.state.hands[1]!.length, 12);
  assert.equal(at.view(0).hands[1].filter((card: Card | null) => card !== null).length, 4, 'everyone saw what the landlord took');
});

test('landlord: any cards that go together are taken, though the moves are not listed', () => {
  const at = start(landlordGame, {}, { seats: 3 }) as Trial<Climb<any, Lord>, Bids>;
  at.play({ bid: 3 });
  Object.assign(at.state, { stock: [], hands: [[s(8), s(9), c(10), c(11), c(12), c(1)], [h(9), h(10), h(11), h(12), h(13)], [c(8), d(8), h(8), c(9), s(13)]] });
  assert.equal(landlordGame.moves(at.state, 0), null);
  assert.match(at.refused({ cards: [s(8), c(10)] }), /do not go together/);
  assert.match(at.refused({ cards: [h(9)] }), /from your hand/);
  assert.match(at.refused({ pass: true }), /You lead/);
  at.play({ cards: [c(12), s(8), s(9), c(10), c(11)] });
  assert.match(at.refused({ cards: [h(9)] }), /does not beat/);
  at.play({ cards: [h(9), h(10), h(11), h(12), h(13)] });
  assert.equal(at.state.phase, 'count', 'the first out ends it');
  assert.deepEqual(at.state.won, [-2, 1, 1]);
  at.play({ go: true }, 2);
  assert.equal(at.state.no, 1);
});

test('attack: the card under the stock is known until it is drawn, and after', () => {
  const at = start(attackGame, {}, { seats: 2 }) as Trial<Table<any, Trump>, Fights>;
  const trump = at.state.stock[0]!;
  assert.equal(at.view(1).stock[0], trump);
  assert.equal(at.view(1).stock[1], null);
  refill(at.state, [0], 6 + at.state.stock.length, at.ctx());
  assert.ok(at.view(1).hands[0].includes(trump));
});

test('attack: both out at once is a draw', () => {
  const at = start(attackGame, {}, { seats: 2 }) as Trial<Table<any, Trump>, Fights>;
  Object.assign(at.state, { stock: [], hands: [[c(9)], [c(10)]], turn: 0, own: { trump: 3, defender: 1 } });
  at.play({ card: c(9) }).play({ card: c(10) }).play({ done: true });
  assert.deepEqual(at.over, { winners: [], reason: 'Nobody is left with cards' });
});

test('a table that ended early shows everything, as one that is over does', () => {
  const at = start(liar, {}, { seats: 3 }), [card] = at.state.hands[0]!;
  at.play({ cards: [card!] });
  const seen = liar.view!(at.state, null, true);
  assert.deepEqual([seen.hands.map((hand) => hand.length), seen.hands.flat().includes(null)], [at.state.hands.map((hand) => hand.length), false]);
  assert.deepEqual(seen.pile, at.state.pile);
});

test('liar: the timer lets it go, and nobody but the player ever saw the card', () => {
  const at = start(liar, {}, { seats: 3 });
  const card = at.state.hands[0]![0]!;
  at.play({ cards: [card] });
  assert.deepEqual(at.view(1).pile, [{ by: 0, cards: [null] }]);
  at.wait(3000);
  assert.deepEqual(at.turn, [1]);
});

test('standing: who is out first, then the fewest cards; as many share a place', () => {
  assert.deepEqual(standing({ seats: 4, out: [2], hands: [[1], [1, 2], [], [3]] } as unknown as Table), [50, 0, 100, 50]);
});

test('a game may bring its own computer player, and say that nothing is taken back', () => {
  const own = shedGame<any, Table, Move>({
    options: {}, seats: [2, 2], pack: () => pack(9), order: (_at, card) => high(card), undo: 'never',
    deal: (at) => void at.hands.forEach((_, seat) => get(at, seat, at.stock.splice(0, 3))),
    moves: (at, seat) => choices(at.hands[seat]!, 1).map((cards) => ({ cards })),
    play(at, seat, { cards }) {
      give(at, seat, cards!);
      at.turn = nextIn(at, seat);
    },
    over: (at) => (at.hands[1]!.length ? null : { winners: [1], reason: 'All cards played' }),
    say: () => 'Plays',
    bot: (view, { moves }) => moves!.find((move) => move.cards![0] === view.hand.at(-1))!,
  });
  const one = start(own, {}, { seats: 2 });
  for (const level of [1, 3] as const) assert.deepEqual(own.bot(one.view(0), { seat: 0, level, options: {}, moves: one.moves(), rng: one.ctx().rng }), { cards: [one.view(0).hand[2]] });
  assert.equal(own.undo, 'never');
});

test('fanned: hands keep their own order, and nobody is told where a card lies', () => {
  const drawing = shedGame<any, Table, Move & { at: number }>({
    options: {}, seats: [2, 2], pack: () => pack(9), order: (_at, card) => high(card), fanned: true,
    deal: (at) => void at.hands.forEach((_, seat) => get(at, seat, at.stock.splice(0, 3))),
    moves: (at, seat) => at.hands[1 - seat]!.map((_, n) => ({ at: n })),
    play(at, seat, move) {
      const card = at.hands[1 - seat]![move.at]!;
      give(at, 1 - seat, [card]);
      get(at, seat, [card], 1 - seat);
      at.turn = 1 - seat;
    },
    over: (at) => (at.turns < 6 ? null : { winners: [0], reason: 'Enough' }),
    say: () => 'Draws',
    bot: (_view, { moves, rng }) => rng.pick(moves!),
  });
  const one = start(drawing, {}, { seats: 2 });
  Object.assign(one.state, { hands: [[s(9), c(1), h(10)], [d(12), c(9), h(13)]] });
  one.play({ at: 1 });
  assert.deepEqual(one.view(0).hand, [s(9), c(1), h(10), c(9)]);
  assert.deepEqual(one.view(1).hands[0], [null, null, null, null], 'seat 1 knows of the nine, and not where it is');
  staysHidden(drawing, {}, { seats: 2 });
});

test('hard computer players do better than easy ones', () => {
  for (const [game, seats] of [[smallest, 2], [attackGame, 2]] as const) {
    let won = 0;
    for (let k = 0; k < 10; k++) won += playOut(game, k % 2 ? [3, 1] : [1, 3], 50 + k).over!.winners.includes((k + 1) % 2) ? 1 : 0;
    assert.ok(won >= 6, `${won} of 10 at ${seats} seats`);
  }
});

test('climbing: a thumb of the game’s own takes the place of the usual one', () => {
  const at = start(landlordGame, {}, { seats: 3 }) as Trial<Climb<any, Lord>, Bids>;
  at.play({ bid: 3 });
  const stubborn = climbingGame({ ...landlord, likes: () => (move) => (move.pass ? 50 : -(move.cards?.length ?? 0)) });
  const ask = { seat: 0, level: 2 as const, options: {} as any, moves: null, rng: at.ctx().rng };
  at.play({ cards: [at.view(0).hand[0]] });
  assert.deepEqual(stubborn.bot(at.view(1), { ...ask, seat: 1 }), { pass: true });
});
