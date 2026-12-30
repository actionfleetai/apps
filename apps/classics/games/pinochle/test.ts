import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, CLUBS, copy, DIAMONDS, HEARTS, SPADES, type Card, type Rng } from '../../kit/rules/index.ts';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { melds, nextMelds, points, sum, type Meld } from './cards.ts';
import { game, type Move, type State, type View } from './rules.ts';

/** Cards that change hands are too many to list: three for the widow, or as many as partners pass. */
const anyMove = (view: View, rng: Rng): Move => ({ give: rng.shuffle([...view.hand]).slice(0, view.phase === 'bury' ? 3 : view.o.passing) });
testGame(game, import.meta.url, { longest: 9000, anyMove, beats: 8 });

/** Cards by the number on them: 1 is an ace, 11 a jack, 12 a queen, 13 a king. `x` is the other one of the two. */
const of = (suit: number, deck = 0) => (number: number): Card => cardOf(suit, number - 1, deck);
const c = of(CLUBS), d = of(DIAMONDS), h = of(HEARTS), s = of(SPADES);
const cx = of(CLUBS, 1), dx = of(DIAMONDS, 1), hx = of(HEARTS, 1), sx = of(SPADES, 1);
const PASS = -1;
const ONES = { counting: 'ones', doubles: 'large' }, TENS = { counting: 'tens', doubles: 'large' };
type At = Trial<State, Move>;
const cards = (at: At) => at.moves().map((move) => move.card!);
const lay = (at: At, ...list: Card[]) => list.forEach((card) => at.play({ card }));
const names = (list: Meld[]) => list.map((one) => `${one.twice ? 'double ' : ''}${one.kind} ${one.points}`);

/** Four players after the melds: seat 0 made the bid with this trump. */
function set(hands: Card[][], { options = {}, bid = 20, trump = SPADES, meld = [], tricks, taken, scores, rest = [] }: { options?: Record<string, number | string | boolean>; bid?: number; trump?: number; meld?: number[]; tricks?: number[]; taken?: number[]; scores?: number[]; rest?: Card[] } = {}): At {
  const at = start(game, { players: hands.length, ...options }, { seats: hands.length });
  const none = hands.map(() => 0);
  Object.assign(at.state, copy({
    phase: 'play', turn: 0, trick: null, sure: [], hands, rest, trump, maker: 0, bids: hands.map((_, seat) => (seat ? PASS : bid)), tricks: tricks ?? none, taken: taken ?? none, scores: scores ?? none,
    own: { ...at.state.own, unread: [], melds: hands.map((_, seat) => (meld[seat] ? [{ kind: 'marriage', of: 0, twice: false, cards: [], points: meld[seat] }] : [])) },
  }));
  return at;
}

// ---------- melds ----------

test('every meld, and what it counts', () => {
  const run = [h(1), h(10), h(13), h(12), h(11)];
  assert.deepEqual(names(melds(run, HEARTS, ONES)), ['run 15'], 'its king and queen are not a marriage besides');
  assert.deepEqual(names(melds(run, SPADES, ONES)), ['marriage 2'], 'a run is only in trump');
  assert.deepEqual(names(melds([...run, hx(13), hx(12)], HEARTS, ONES)), ['run 15', 'marriage 4']);
  assert.deepEqual(names(melds([...run, hx(12)], HEARTS, ONES)), ['run 15']);
  assert.deepEqual(names(melds([...run, ...run.map((card) => card + 64)], HEARTS, ONES)), ['double run 150']);
  assert.deepEqual(names(melds([c(13), c(12), cx(13), cx(12)], HEARTS, ONES)), ['marriage 2', 'marriage 2']);
  assert.deepEqual(names(melds([s(12), d(11)], HEARTS, ONES)), ['pinochle 4']);
  assert.deepEqual(names(melds([s(12), d(11), sx(12)], HEARTS, ONES)), ['pinochle 4']);
  assert.deepEqual(names(melds([s(12), d(11), sx(12), dx(11)], HEARTS, ONES)), ['double pinochle 30']);
  assert.deepEqual(names(melds([h(9), hx(9), c(9)], HEARTS, ONES)), ['nine 1', 'nine 1']);
  for (const [number, much] of [[1, 10], [13, 8], [12, 6], [11, 4]] as const) {
    const four = [c(number), d(number), h(number), s(number)];
    assert.equal(sum(melds(four, HEARTS, ONES)), much);
    assert.equal(sum(melds([...four, cx(number)], HEARTS, ONES)), much);
    assert.equal(sum(melds([...four, ...four.map((card) => card + 64)], HEARTS, ONES)), much * 10);
    assert.equal(sum(melds([...four, ...four.map((card) => card + 64)], HEARTS, { ...ONES, doubles: 'plain' })), much * 2);
  }
  assert.equal(sum(melds([c(10), d(10), h(10), s(10)], HEARTS, ONES)), 0, 'tens make none');
  const round = [c, d, h, s].flatMap((one) => [one(13), one(12)]);
  assert.equal(sum(melds(round, HEARTS, ONES)), 24, 'a king and a queen of every suit');
  assert.equal(sum(melds(round, HEARTS, TENS)), 240);
});

test('what cards count, and that all of them make 25 or 250 with the last trick', () => {
  const four = [c, d, h, s, cx, dx, hx, sx];
  const all = (o: typeof ONES) => [1, 10, 13, 12, 11, 9].map((number) => points(o, four[0]!(number)));
  assert.deepEqual(all(ONES), [1, 1, 1, 0, 0, 0]);
  assert.deepEqual(all(TENS), [11, 10, 4, 3, 2, 0]);
  assert.equal(all(ONES).reduce((x, y) => x + y) * 8 + 1, 25);
  assert.equal(all(TENS).reduce((x, y) => x + y) * 8 + 10, 250);
});

// ---------- the auction ----------

test('the auction goes round until one is left, who names the trump, shows melds and leads', () => {
  const at = start(game, {}, { seats: 4 });
  assert.ok(at.state.hands.every((hand) => hand.length === 12));
  assert.deepEqual(at.turn, [(at.state.dealer + 1) % 4]);
  assert.deepEqual(at.moves()[1], { bid: 20 });
  at.refused({ bid: 19 });
  const [a, b, e, f] = [0, 1, 2, 3].map((k) => (at.state.dealer + 1 + k) % 4) as [number, number, number, number];
  at.play({ bid: 20 }, a);
  at.refused({ bid: 20 }, b);
  at.play({ bid: 24 }, b);
  at.play({ bid: PASS }, e);
  at.play({ bid: PASS }, f);
  at.play({ bid: 25 }, a);
  at.play({ bid: PASS }, b);
  assert.deepEqual([at.state.phase, at.turn], ['trump', [a]]);
  at.play({ trump: HEARTS }, a);
  assert.deepEqual([at.state.phase, at.turn], ['meld', [0, 1, 2, 3]]);
  at.state.hands.forEach((hand, seat) => assert.deepEqual(at.view(null).own.melds[seat], melds(hand, HEARTS, ONES)));
  at.play({ go: true }, b);
  assert.deepEqual(at.turn.length, 3);
  at.play({ go: 'all' }, e);
  assert.deepEqual([at.state.phase, at.turn], ['play', [a]]);
});

test('when the others pass, the dealer has to bid', () => {
  for (const [options, least] of [[{ least: 25 }, 25], [{ counting: 'tens' }, 200], [{ players: 3, least: 15 }, 15]] as const) {
    const seats = 'players' in options ? 3 : 4;
    const at = start(game, options, { seats });
    for (let k = 1; k < seats; k++) at.play({ bid: PASS });
    assert.deepEqual(at.turn, [at.state.dealer]);
    assert.deepEqual(at.moves(), [{ bid: least }]);
  }
});

// ---------- cards that change hands ----------

test('the partner hands over cards, and gets as many back', () => {
  for (const passing of [3, 4]) {
    const at = start(game, { passing }, { seats: 4 });
    const maker = at.turn[0]!, partner = (maker + 2) % 4;
    at.play({ bid: 20 });
    for (let k = 0; k < 3; k++) at.play({ bid: PASS });
    at.play({ trump: CLUBS });
    assert.deepEqual([at.state.phase, at.turn], ['give', [partner]]);
    const gives = at.state.hands[partner]!.slice(0, passing);
    at.refused({ give: gives.slice(1) });
    at.refused({ give: at.state.hands[maker]!.slice(0, passing) });
    at.play({ give: gives });
    assert.deepEqual([at.state.phase, at.turn, at.state.hands[maker]!.length], ['back', [maker], 12 + passing]);
    assert.deepEqual(at.view(maker).got, gives);
    assert.deepEqual(at.view((maker + 1) % 4).sure, [], 'nobody else knows which');
    // One of them goes straight back.
    const backs = [gives[0]!, ...at.state.hands[maker]!.filter((card) => !gives.includes(card)).slice(1, passing)];
    at.play({ give: backs });
    assert.equal(at.state.phase, 'meld');
    assert.ok(backs.every((card) => at.state.hands[partner]!.includes(card)));
    assert.ok(at.state.hands.every((hand) => hand.length === 12));
  }
  assert.match(game.check!({ ...start(game).options, players: 3, passing: 4 } as never)!, /four players/);
});

test('three players: the bidder takes the widow, and puts three cards away that nobody sees', () => {
  for (const widow of [true, false]) {
    const at = start(game, { players: 3, widow }, { seats: 3 });
    const maker = at.turn[0]!, other = (maker + 1) % 3;
    const three = [...at.state.rest];
    assert.deepEqual([three.length, at.state.hands[0]!.length], [3, 15]);
    at.play({ bid: 20 });
    at.play({ bid: PASS });
    at.play({ bid: PASS });
    assert.deepEqual(at.view(other).own.widow, widow ? three : []);
    assert.deepEqual(at.view(maker).got, three);
    at.play({ trump: SPADES });
    assert.deepEqual([at.state.phase, at.state.hands[maker]!.length], ['bury', 18]);
    at.refused({ give: three.slice(1) });
    at.refused({ give: at.state.hands[other]!.slice(0, 3) });
    const away = [three[0]!, ...at.state.hands[maker]!.filter((card) => !three.includes(card)).slice(0, 2)];
    at.play({ give: away });
    assert.equal(at.state.phase, 'meld');
    const seen = JSON.stringify(at.view(other).sure);
    assert.ok(!at.view(other).sure.some((one: { seat: number }) => one.seat < 0), seen);
    assert.equal(at.view(maker).sure.filter((one: { seat: number }) => one.seat < 0).length, 3);
  }
});

test('three players: what was put away counts for the bidder', () => {
  const at = set([[s(1)], [s(9)], [c(9)]], { bid: 5, rest: [h(1), h(10), h(12)] });
  lay(at, s(1), s(9), c(9));
  assert.deepEqual(at.state.taken, [4, 0, 0], 'an ace, the last trick, and an ace and a ten put away');
  assert.deepEqual(at.state.scores, [-5, 0, 0]);
});

// ---------- tricks ----------

test('follow and beat it if you can; else trump, over any trump before; tens beat kings', () => {
  const at = set([[c(13), h(9)], [c(9), c(10), h(1)], [s(9), s(12), h(1)], [s(11), s(13), sx(9)]]);
  lay(at, c(13));
  assert.deepEqual(cards(at), [c(10)]);
  assert.match(at.refused({ card: h(1) }), /suit that was led/);
  lay(at, c(10));
  assert.deepEqual(cards(at), [s(9), s(12)]);
  lay(at, s(12));
  assert.deepEqual(cards(at), [s(13)]);
  lay(at, s(13));
  assert.deepEqual([at.state.trick!.won, at.state.taken[3]], [3, 3]);
  const ruffed = set([[c(9)], [s(9)], [c(11), c(1)], [d(1), d(9)]]);
  lay(ruffed, c(9), s(9));
  assert.deepEqual(cards(ruffed), [c(11), c(1)], 'a trump cannot be beaten by following');
  lay(ruffed, c(1));
  assert.deepEqual(cards(ruffed), [d(1), d(9)], 'neither the suit nor a trump: any card');
  const twins = set([[c(9), d(9)], [c(1), d(1)], [cx(1), dx(1)], [cx(9), dx(9)]]);
  lay(twins, c(9), c(1), cx(1), cx(9));
  assert.equal(twins.state.trick!.won, 1, 'the first of two the same');
});

// ---------- the score ----------

/** The last trick: seat 0 takes it with the ace of trump, and with it an ace, a king and the last trick: 4. */
const last = (more: Parameters<typeof set>[1]) => {
  const at = set([[s(1)], [c(1)], [c(9)], [c(13)]], more);
  lay(at, s(1), c(1), c(9), c(13));
  assert.equal(at.state.phase, 'count');
  return at;
};

test('the bidder’s side makes its bid with melds and tricks, or loses the bid', () => {
  const more = { meld: [6, 3, 2, 0], tricks: [4, 6, 0, 1], taken: [5, 11, 3, 2] };
  assert.deepEqual(last({ ...more, bid: 20 }).state.scores, [20, 16, 20, 16]);
  assert.deepEqual(last({ ...more, bid: 21 }).state.scores, [-21, 16, -21, 16]);
});

test('a side without a trick loses its melds', () => {
  assert.deepEqual(last({ bid: 20, meld: [2, 12, 0, 2], taken: [21, 0, 0, 0] }).state.scores, [27, 0, 27, 0]);
  const none = set([[c(9)], [s(1)], [c(1)], [c(13)]], { bid: 20, meld: [24, 0, 0, 0] });
  lay(none, c(9), s(1), c(1), c(13));
  assert.deepEqual(none.state.scores, [-20, 4, -20, 4], 'and the bidder the bid, though the melds were enough');
});

test('the bidder may give up when the melds are shown: the others keep theirs', () => {
  const at = start(game, {}, { seats: 4 });
  const maker = at.turn[0]!;
  at.play({ bid: 60 });
  for (let k = 0; k < 3; k++) at.play({ bid: PASS });
  at.play({ trump: DIAMONDS });
  at.refused({ quit: true }, (maker + 1) % 4);
  const shown = [1, 3].reduce((all, k) => all + sum(at.state.own.melds[(maker + k) % 4]!), 0);
  at.play({ quit: true }, maker);
  assert.equal(at.state.phase, 'count');
  assert.deepEqual(at.state.scores[maker], -60);
  assert.deepEqual(at.state.scores[(maker + 1) % 4], shown);
  at.play({ go: 'all' }, 0);
  assert.deepEqual([at.state.phase, at.state.no], ['bid', 1]);
});

test('to 150 or 1500; the bidder counts first; one hand; and thirty at most', () => {
  const more = { bid: 20, meld: [20, 20, 0, 0], tricks: [1, 1, 0, 0] };
  assert.equal(last({ ...more, scores: [125, 129, 125, 129] }).over, null);
  assert.deepEqual(last({ ...more, scores: [126, 149, 126, 149] }).over, { winners: [0, 2], reason: 'Played to 150 points', scores: [150, 169, 150, 169] });
  assert.deepEqual(last({ ...more, scores: [100, 130, 100, 130] }).over!.winners, [1, 3]);
  const tens = last({ bid: 200, meld: [200, 0, 0, 0], scores: [1300, 0, 1300, 0], options: { counting: 'tens' } });
  assert.deepEqual([tens.over!.reason, tens.state.scores[0]], ['Played to 1500 points', 1536]);
  assert.deepEqual(last({ ...more, options: { target: 0 } }).over, { winners: [0, 2], reason: 'One hand played', scores: [24, 20, 24, 20] });
  const long = set([[s(1)], [c(1)], [c(9)], [c(13)]], more);
  long.state.sheet = Array.from({ length: 29 }, () => [0, 0, 0, 0]);
  lay(long, s(1), c(1), c(9), c(13));
  assert.equal(long.over!.reason, '30 hands played');
});

// ---------- two players ----------

/** Two players with these cards, and twelve in the stock: more than enough to lay cards for. */
function two(hands: Card[][], { rest = [h(9), c(9), cx(9), d(9), dx(9), s(9)], turned = h(13), piles = [[], []] as Card[][] } = {}): At {
  const at = start(game, { players: 2, counting: 'tens' }, { seats: 2 });
  Object.assign(at.state, copy({ hands, rest: rest.length ? [turned, ...rest.slice(1)] : [], turned: rest.length ? turned : -1, trump: HEARTS, turn: 0, trick: null, piles, taken: [0, 0], sure: rest.length ? [{ card: turned, seat: -1, by: -1 }] : [], own: { ...at.state.own, melds: [[], []] } }));
  return at;
}

test('two players: any card, one meld for whoever takes the trick, then both draw', () => {
  const at = two([[c(1), d(13), d(12), s(13), s(12)], [c(13), h(9), d(1), d(10), s(1)]]);
  lay(at, c(1));
  assert.equal(at.moves().length, 5, 'nobody has to follow');
  lay(at, d(10));
  assert.deepEqual([at.state.phase, at.turn], ['draw', [0]]);
  assert.deepEqual(at.moves(), [{ meld: [s(13), s(12)] }, { meld: [d(13), d(12)] }, { meld: [] }]);
  at.refused({ card: d(13) });
  at.refused({ meld: [d(13)] });
  at.play({ meld: [d(13), d(12)] });
  assert.deepEqual(at.state.hands.map((hand) => hand.at(-1)), [s(9), dx(9)], 'the winner draws first');
  assert.deepEqual([sum(at.state.own.melds[0]!), at.turn, at.state.phase], [20, [0], 'play']);
  assert.deepEqual(at.view(1).sure.map((one: { card: Card }) => one.card), [h(13), d(13), d(12)], 'everyone sees them on the table');
  assert.equal(at.view(1).got[0], dx(9));
});

test('two players: a nine of trump is changed for the card turned up', () => {
  const at = two([[c(1), h(9), hx(9)], [c(13), d(1), s(1)]]);
  lay(at, c(1), c(13));
  assert.deepEqual([at.state.turned, at.state.rest[0]], [h(9), h(9)]);
  assert.ok(at.state.hands[0]!.includes(h(13)) && at.state.hands[0]!.includes(hx(9)));
  assert.equal(sum(at.state.own.melds[0]!), 20, 'both count');
  // Turned up at the deal, it counts for the dealer.
  for (let seed = 1; ; seed++) {
    const deal = start(game, { players: 2 }, { seats: 2, seed });
    if (deal.state.turned % 64 % 13 !== 8) continue;
    assert.deepEqual(deal.state.own.melds.map(sum), deal.state.dealer ? [0, 1] : [1, 0]);
    break;
  }
});

test('two players: what may be melded after what', () => {
  const hand = [h(13), h(12), h(1), h(10), h(11), hx(12), s(12), d(11), dx(11), sx(12)];
  const marriage: Meld = { kind: 'marriage', of: HEARTS, twice: false, cards: [h(13), h(12)], points: 40 };
  const run: Meld = { kind: 'run', of: HEARTS, twice: false, cards: [h(1), h(10), h(13), h(12), h(11)], points: 150 };
  const kinds = (laid: Meld[], cards = hand) => names(nextMelds(cards, laid, HEARTS, TENS));
  assert.deepEqual(kinds([]), ['double pinochle 300', 'run 150', 'pinochle 40', 'marriage 40']);
  assert.ok(kinds([marriage]).includes('run 150'), 'a marriage can grow into a run');
  assert.ok(!kinds([marriage]).includes('marriage 40'), 'another queen with the same king is none');
  assert.ok(!kinds([run]).includes('marriage 40'), 'nor is one out of a run');
  assert.ok(kinds([run], [...hand, hx(13)]).includes('marriage 40'), 'but with another king and queen it is');
  const one: Meld = { kind: 'pinochle', of: SPADES, twice: false, cards: [s(12), d(11)], points: 40 };
  const [after] = nextMelds(hand, [one], HEARTS, TENS).filter((meld) => !meld.twice && meld.kind === 'pinochle');
  assert.deepEqual(after!.cards, [sx(12), dx(11)]);
  assert.deepEqual(nextMelds([s(12), d(11)], [one], HEARTS, TENS), [], 'a meld needs a new card');
  const spades: Meld = { kind: 'marriage', of: SPADES, twice: false, cards: [s(13), s(12)], points: 20 };
  assert.deepEqual(nextMelds([s(13), s(12), sx(12), d(11)], [spades], HEARTS, TENS)[0]!.cards, [s(12), d(11)], 'the queen on the table is used again');
});

test('two players: the last draw, and then the duties; everyone keeps all they made', () => {
  const pile = [c, cx, d, dx, s].flatMap((one) => [9, 11, 12, 13].map(one)).slice(0, 11);
  const at = two([[c(1), s(9)], [c(10), s(13)]], { rest: [h(13), s(1)], piles: [pile, pile] });
  lay(at, c(1), c(10));
  assert.deepEqual([at.state.rest, at.state.turned], [[], -1]);
  assert.deepEqual(at.state.hands, [[s(9), s(1)], [s(13), h(13)]], 'the loser gets the card turned up');
  assert.deepEqual(at.view(0).sure, [{ card: h(13), seat: 1, by: -1 }]);
  lay(at, s(9));
  assert.deepEqual(cards(at), [s(13)], 'now a suit is followed');
  const free = two([[s(9), h(11)], [s(1), sx(9), h(1), hx(9)]], { rest: [], piles: [[...pile, pile[0]!], [...pile, pile[0]!]] });
  lay(free, s(9));
  assert.deepEqual(cards(free), [s(1), sx(9)], 'but it need not be beaten');
  lay(free, sx(9), h(11));
  assert.deepEqual(cards(free), [h(1)], 'only a trump that was led has to be');
  lay(free, h(1));
  const last = two([[h(1)], [h(9)]], { rest: [], piles: [[...pile, pile[0]!], [...pile, pile[0]!]] });
  last.state.own.melds = [[], [{ kind: 'marriage', of: CLUBS, twice: false, cards: [], points: 20 }]];
  lay(last, h(1), h(9));
  assert.deepEqual(last.state.scores, [21, 20], 'an ace and the last trick; and a meld without any trick');
  assert.equal(last.state.maker, -1);
});

// ---------- the computer player, and a table ----------

test('the computer player keeps its melds, helps its partner, and sees when a bid is lost', () => {
  const at = start(game, { passing: 4 }, { seats: 4 });
  const run = [h(1), h(10), h(13), h(12), h(11)];
  Object.assign(at.state, { phase: 'back', maker: 0, trump: HEARTS, turn: 0, bids: [20, PASS, PASS, PASS], given: [null, null, null, null] });
  const mine = [...run, c(1), d(1), s(1), h(9), c(9), c(11), d(9), d(12), s(9), s(11), cx(1)];
  const others = Array.from({ length: 128 }, (_, card) => card).filter((card) => card % 64 < 52 && [0, 8, 9, 10, 11, 12].includes(card % 64 % 13) && !mine.includes(card));
  at.state.hands = [mine, others.slice(0, 12), others.slice(12, 20), others.slice(20)];
  const ask = (seat: number, level: 2 | 3) => game.bot(at.view(seat), { seat, level, options: at.options as never, moves: null, rng: at.ctx().rng })!;
  const away = ask(0, 2).give!;
  assert.ok(away.every((card) => !run.includes(card) && card % 13 !== 0), 'neither the run nor an ace');
  Object.assign(at.state, { phase: 'meld', own: { ...at.state.own, unread: [0, 1, 2, 3], melds: [[], [], [], []] } });
  assert.deepEqual(ask(0, 2), { go: true });
  at.state.bids[0] = 40;
  assert.deepEqual(ask(0, 2), { quit: true });
  assert.deepEqual(ask(1, 2), { go: true });
});

test('a table: nobody sees a hand, and everyone looks at the melds before play', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 3, options: { players: 3 } }).must(2, 'sit').must(3, 'sit');
  const now = () => table.view(1).game as View;
  const act = (move: Move) => table.must([1, 2, 3].find((who) => table.view(who).yourTurn)!, 'move', { move });
  assert.equal(now().hands, null);
  act({ bid: 20 });
  act({ bid: PASS });
  act({ bid: PASS });
  act({ trump: CLUBS });
  const maker = [1, 2, 3].find((who) => table.view(who).yourTurn)!;
  act({ give: (table.view(maker).game as View).hand.slice(0, 3) });
  assert.equal(now().phase, 'meld');
  table.must(2, 'move', { move: { go: true } });
  assert.equal(table.view(2).yourTurn, false);
  table.must(1, 'move', { move: { go: true } });
  table.must(3, 'move', { move: { go: true } });
  assert.equal(now().phase, 'play');
});
