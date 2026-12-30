import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rngOver, seeded } from '../../kit/rules/index.ts';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { awayFrom, helpful, worthOf, type Setting } from './hands.ts';
import { game, tilesOf, type State } from './rules.ts';
import { outlook, spare, waitsOf, widest, type Move } from './table.ts';
import { countsOf, FLOWERS, isFlower, kindOf, nameOf, type Tile } from './tiles.ts';

// Players at random never win, so every dealer deals three times: a full game is long.
testGame(game, import.meta.url, { longest: 9000 });

// ---------- hands written down: "d123 b55 c789 ew rg" ----------

const SIGNS: Record<string, number> = { e: 27, s: 28, w: 29, n: 30, r: 31, g: 32, h: 33 };
/** Kinds: dots, bamboo and characters as d, b and c with their numbers; winds e s w n; dragons r g h (white). */
const kinds = (words: string): number[] =>
  words.split(' ').filter(Boolean).flatMap((word) => {
    const suit = 'dbc'.indexOf(word[0]!);
    return suit >= 0 && word.length > 1 ? [...word.slice(1)].map((n) => suit * 9 + Number(n) - 1) : [...word].map((sign) => SIGNS[sign]!);
  });
const counts = (words: string): number[] => countsOf(kinds(words).map((kind) => kind * 4));
const FREE = { groups: 4, chows: true, pairs: true };
const PLAIN: Setting = { own: 3, round: 0, self: false, last: false, kong: false, robbed: false, flowers: null, closed: false, chows: true, pairs: true };
const fanOf = (words: string, at: Partial<Setting> = {}, melds: { chow: boolean; kind: number }[] = []) => {
  const found = worthOf(counts(words), melds, { ...PLAIN, ...at });
  return found && { fan: found.fan, names: found.fans.map((one) => one.name) };
};

/**
 * A table with these hands, seat 0 East and to move. What is left makes the
 * wall, with `next` drawn first.
 */
function table(hands: string[], { options = {}, next = '', drawn = '' }: { options?: Record<string, number | string | boolean>; next?: string; drawn?: string } = {}): Trial<State, Move> {
  const at = start(game, options, { seats: hands.length });
  const rest = tilesOf(at.state.o, hands.length);
  const pick = (kind: number): Tile => {
    const n = rest.findIndex((tile) => kindOf(tile) === kind && !isFlower(tile));
    assert.ok(n >= 0, `too many of ${nameOf(kind)}`);
    return rest.splice(n, 1)[0]!;
  };
  const all = hands.map((words) => kinds(words).map(pick));
  for (const hand of all) assert.equal(hand.length, 13);
  const last = drawn ? pick(kinds(drawn)[0]!) : rest.splice(rest.findIndex((tile) => !isFlower(tile)), 1)[0]!;
  const first = kinds(next).map(pick);
  all[0]!.push(last);
  Object.assign(at.state, { hands: all, drawn: last, wall: [...rest, ...first.reverse()], flowers: hands.map(() => []), offer: null, may: [], said: [], end: null, turn: 0, after: 'draw' });
  return at;
}
/** Throws away a tile of this kind. */
const away = (at: Trial<State, Move>, word: string): void => {
  const seat = at.state.turn;
  const tile = at.state.hands[seat]!.find((one) => kindOf(one) === kinds(word)[0]);
  assert.ok(tile !== undefined, `seat ${seat} has no ${word}`);
  at.play({ discard: tile }, seat);
};
// Nobody can claim these from one another, but where a test says so.
const DULL = ['d147 b147 c147 eswn', 'd147 b147 c147 wsgh', 'd258 b258 c258 rghn', 'd369 b369 c369 rgws'];

// ---------- how far away ----------

test('how far a hand is from being complete', () => {
  assert.equal(awayFrom(counts('d123 d456 d789 b11 c123'), FREE), 0);
  assert.equal(awayFrom(counts('d123 d456 d789 b11 c12'), FREE), 1);
  assert.equal(awayFrom(counts('d123 d456 d789 b1 c123'), FREE), 1, 'one tile makes the pair');
  assert.equal(awayFrom(counts('d11223344556677'), FREE), 0, 'seven pairs in one suit');
  assert.equal(awayFrom(counts('d11 d33 b55 b77 c11 c99 ee'), FREE), 0);
  assert.equal(awayFrom(counts('d11 d33 b55 b77 c11 c99 ee'), { ...FREE, pairs: false }) > 1, true);
  assert.equal(awayFrom(counts('d1111 d33 b77 c11 c99 ee'), FREE), 0, 'four alike are two pairs');
  assert.equal(awayFrom(counts('d19 b19 c19 eswn rgh e'), FREE), 0, 'thirteen orphans');
  assert.equal(awayFrom(counts('d19 b19 c19 eswn rgh'), FREE), 1);
  assert.equal(awayFrom(counts('d123 d456 b11'), { ...FREE, groups: 2 }), 0, 'two groups lie on the table');
  assert.equal(awayFrom(counts('d123 d456 d789 b11 c123'), { ...FREE, chows: false }) > 2, true);
  assert.equal(awayFrom(counts('esw'), { groups: 1, chows: true, pairs: false }) > 0, true, 'winds are no chow');
});

test('every wait is found: the nine gates wait for all nine', () => {
  assert.deepEqual(helpful(counts('d1112345678999'.slice(0, 14)), FREE), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(helpful(counts('d23 b456 b789 c55 eee'), FREE), kinds('d14'));
});

test('a fast count agrees with one that tries everything', () => {
  // A hand one away is complete with some tile, one that is complete has a layout.
  const rng = rngOver(seeded(3, 1, 4, 1));
  const aim = { groups: 2, chows: true, pairs: false };
  const whole = (hand: number[]) => worthOf(hand, [{ chow: true, kind: 0 }, { chow: true, kind: 0 }], { ...PLAIN, pairs: false }) !== null;
  for (let n = 0; n < 1500; n++) {
    const hand: number[] = Array(34).fill(0);
    // From few kinds, so that many are near.
    for (let k = 0; k < 7;) {
      const kind = 9 + rng.below(7);
      if (hand[kind]! < 4) [hand[kind], k] = [hand[kind]! + 1, k + 1];
    }
    const one = hand.map((_, kind) => kind).filter((kind) => {
      if (hand[kind]! >= 4) return false;
      const more = [...hand];
      more[kind]++;
      return whole(more);
    });
    const far = awayFrom(hand, aim);
    assert.equal(far, Math.max(1, far));
    if (one.length) {
      assert.equal(far, 1);
      assert.deepEqual(helpful([...hand], aim), one);
    } else if (far === 1) assert.deepEqual(helpful([...hand], aim), [], 'it waits only for a fifth tile');
  }
});

// ---------- fan ----------

test('what a hand is worth', () => {
  assert.deepEqual(fanOf('d123 d456 b789 c22 c456'), { fan: 1, names: ['All chows'] });
  assert.deepEqual(fanOf('d123 d456 b777 c22 c456'), { fan: 0, names: ['A plain hand'] });
  assert.deepEqual(fanOf('d123 d456 b777 c22 c456', { closed: true, self: true }), { fan: 2, names: ['Concealed hand', 'Self-drawn'] });
  assert.deepEqual(fanOf('d111 d444 b777 c22 c666'), { fan: 3, names: ['All pungs'] });
  assert.deepEqual(fanOf('d123 d456 d789 ee sss'), { fan: 3, names: ['One suit with honours'] });
  assert.deepEqual(fanOf('d123 d456 d789 ee nnn'), { fan: 4, names: ['One suit with honours', 'Pung of own wind'] });
  assert.deepEqual(fanOf('d123 d456 b789 c22 eee', { own: 0 }), { fan: 2, names: ['Pung of own wind', 'Pung of the round’s wind'] });
  assert.deepEqual(fanOf('d123 d456 d789 d22 d555'), { fan: 7, names: ['One suit, no honours'] });
  assert.deepEqual(fanOf('d123 d456 b789 c22 rrr'), { fan: 1, names: ['Pung of red dragons'] });
  assert.deepEqual(fanOf('d123 b456 rrr ggg hh'), { fan: 5, names: ['Three small dragons'] });
  assert.deepEqual(fanOf('d123 b44 rrr ggg hhh'), { fan: 8, names: ['Three great dragons'] });
  assert.deepEqual(fanOf('d123 eee sss www nn'), { fan: 9, names: ['One suit with honours', 'Four small winds'] });
  assert.equal(fanOf('d11 eee sss www nnn')!.fan, 10, 'never more than ten');
  assert.ok(fanOf('d11 eee sss www nnn')!.names.includes('Four great winds'));
  assert.ok(fanOf('rrr eee sss www gg')!.names.includes('All winds and dragons'));
  assert.deepEqual(fanOf('d19 b19 c19 eswn rgh r', { closed: true }), { fan: 10, names: ['Thirteen orphans'] });
  assert.deepEqual(fanOf('d11 d33 b55 b77 c11 c99 ee', { closed: true }), { fan: 4, names: ['Seven pairs'] });
  assert.equal(fanOf('d11 d33 b55 b77 c11 c99 ee', { pairs: false }), null);
  assert.equal(fanOf('d11 d33 b55 b77 c11 c99 es'), null);
});

test('the better of two readings counts', () => {
  // Three chows, or three pungs of the same tiles.
  assert.deepEqual(fanOf('d111222333 b55 c777')!.names, ['All pungs']);
  // Two chows twice over and a pair are seven pairs too.
  assert.deepEqual(fanOf('d112233 b778899 c55', { closed: true }), { fan: 4, names: ['Seven pairs'] });
});

test('luck, and flowers', () => {
  assert.deepEqual(fanOf('d123 d456 b777 c22 c456', { last: true, kong: true, robbed: true })!.names, ['After a kong', 'Robbing the kong', 'Last tile']);
  const own = (flowers: Tile[]) => fanOf('d123 d456 b777 c22 c456', { own: 1, flowers })!;
  assert.deepEqual(own([]), { fan: 1, names: ['No flowers'] });
  assert.deepEqual(own([FLOWERS]), { fan: 0, names: ['A plain hand'] }, 'East’s flower is nothing to South');
  assert.deepEqual(own([FLOWERS + 1]), { fan: 1, names: ['Own flower'] });
  assert.deepEqual(own([136, 137, 138, 139, 141]), { fan: 4, names: ['Both own flowers', 'All four flowers'] });
});

// ---------- claims ----------

test('nobody can use it: the next player draws at once', () => {
  const at = table(DULL);
  away(at, 'n');
  assert.equal(at.state.offer, null);
  assert.deepEqual(at.turn, [1]);
  assert.equal(at.state.hands[1]!.length, 14);
  assert.equal(at.state.rivers[0]!.length, 1);
});

test('only those who can claim are asked, and only the next may chow', () => {
  const at = table(['d5 b147 c147 eeswnn', 'd46 b147 c147 eswrr', 'd46 b258 c2588 rghh', 'd369 b369 c369 gghh']);
  away(at, 'd5');
  assert.deepEqual(at.turn, [1], 'seat 2 has the same tiles, but is not next');
  assert.deepEqual(at.moves(1), [{ chow: 3 }, { pass: true }]);
  assert.ok(at.notes.some((note) => note.kind === 'tap' && note.only?.length === 1 && note.only[0] === 1));
  at.play({ chow: 3 }, 1);
  assert.deepEqual(at.turn, [1]);
  assert.equal(at.state.melds[1]![0]!.kind, 3);
  assert.equal(at.state.rivers[0]!.length, 0, 'a claimed tile is no longer among those thrown away');
  assert.ok(at.moves().every((move) => move.discard !== undefined), 'after a claim, only a tile thrown away');
  assert.equal(at.moves().length, 11);
});

test('a tile can end a chow, stand in its middle or begin it', () => {
  const at = table(['d5 b147 c147 eeswnn', 'd3467 b147 c147 esw', 'd1289 b258 c258 rgh', 'd369 b369 c369 gghh']);
  away(at, 'd5');
  assert.deepEqual(at.moves(1).slice(0, -1), [{ chow: 2 }, { chow: 3 }, { chow: 4 }]);
  assert.equal(at.state.o.chows, true);
  const none = table(['d5 b147 c147 eeswnn', 'd3467 b147 c147 esw', 'd1289 b258 c258 rgh', 'd369 b369 c369 gghh'], { options: { chows: false } });
  away(none, 'd5');
  assert.deepEqual(none.turn, [1]);
  assert.equal(none.state.offer, null, 'without chows nobody is asked');
});

const RIVALS = ['d5 b147 c147 eeswnn', 'd46 b147 c147 sswrr', 'd55 b258 c258 rgghh', 'd34 b345 b678 c456 ee'];
test('a pung goes before a chow, and a win before both', () => {
  const at = table(RIVALS);
  away(at, 'd5');
  assert.deepEqual(at.turn, [1, 2, 3]);
  at.play({ chow: 3 }, 1);
  assert.deepEqual(at.turn, [2, 3], 'the others may still go before it');
  at.play({ pung: true }, 2);
  assert.deepEqual(at.turn, [3]);
  at.play({ win: true }, 3);
  assert.equal(at.over, null, 'an East round goes on');
  assert.equal(at.state.end!.seat, 3);
  assert.equal(at.state.end!.from, 0);

  const pung = table(RIVALS);
  away(pung, 'd5');
  pung.play({ pass: true }, 3).play({ chow: 3 }, 1).play({ pung: true }, 2);
  assert.equal(pung.state.turn, 2);
  assert.equal(pung.state.melds[2]![0]!.chow, false);
  assert.equal(pung.state.melds[1]!.length, 0);
  assert.equal(pung.state.hands[1]!.length, 13, 'nothing was taken for the chow');

  const quick = table(RIVALS);
  away(quick, 'd5');
  quick.play({ win: true }, 3);
  assert.ok(quick.state.end, 'nobody can go before a win, so nobody is waited for');
});

test('two can win: the nearer in turn does', () => {
  const at = table(['d5 b147 c147 eeswnn', 'd46 b123 b678 c456 ss', 'd55 b258 c258 rgghh', 'd34 b345 b678 c456 ee']);
  away(at, 'd5');
  at.play({ win: true }, 3);
  assert.equal(at.state.end, null, 'the next player may win too');
  at.play({ win: true }, 1);
  assert.equal(at.state.end!.seat, 1);
});

test('whoever does not answer in time passes', () => {
  const at = table(RIVALS, { options: { claim: 8 } });
  away(at, 'd5');
  at.play({ chow: 3 }, 1);
  at.wait(7000);
  assert.ok(at.state.offer);
  at.wait(1000);
  assert.equal(at.state.offer, null);
  assert.equal(at.state.turn, 1, 'the chow stands');
  const free = table(RIVALS, { options: { claim: 0 } });
  away(free, 'd5');
  assert.equal(free.wakes, 0);
});

test('an answer stays secret until it counts', () => {
  const at = table(RIVALS);
  away(at, 'd5');
  assert.equal(game.say(at.state, 1, { chow: 3 }), '');
  assert.equal(game.say(at.state, 3, { win: true }), 'Mahjong');
  at.play({ chow: 3 }, 1);
  assert.equal(JSON.stringify(at.view(2)).includes('may'), false);
  assert.equal(JSON.stringify(at.view(2)).includes('said'), false);
});

// ---------- kongs ----------

test('a kong thrown away, four in the hand, and one added', () => {
  const at = table(['d5 b147 c147 eeswnn', 'd1 b147 c147 eswrrg', 'd555 b258 c258 gghh', 'd369 b369 c369 rrgh']);
  away(at, 'd5');
  assert.deepEqual(at.moves(2), [{ kong: 4 }, { pung: true }, { pass: true }]);
  const end = at.state.wall[0]!;
  at.play({ kong: 4 }, 2);
  assert.equal(at.state.drawn, end, 'it is replaced from the other end of the wall');
  assert.equal(at.state.melds[2]![0]!.tiles.length, 4);
  assert.equal(at.state.hands[2]!.length, 11);

  const own = table(['eeee b147 c147 swn', ...DULL.slice(1)]);
  own.play({ kong: 27 });
  assert.equal(own.state.melds[0]![0]!.from, -1);
  assert.equal(own.state.after, 'kong');
  assert.equal(own.state.offer, null, 'nobody can take a tile from four that were in the hand');
});

const ROB = ['d5 b147 c147 eeswnn', 'd1 b147 c147 sswrrg', 'd55 b258 c258 rgghh', 'd34 b345 b678 c456 ee'];
test('the fourth tile added to a pung can be taken to win', () => {
  const at = table(ROB, { next: 'n' });
  // The last player passes on the first one.
  away(at, 'd5');
  at.play({ pass: true }, 3).play({ pung: true }, 2);
  const five = at.state.wall.find((tile) => kindOf(tile) === 4);
  assert.ok(five !== undefined);
  at.state.hands[2]![0] = five;
  at.state.wall.splice(at.state.wall.indexOf(five), 1);
  at.state.after = 'draw';
  at.state.drawn = five;
  at.play({ kong: 4 }, 2);
  assert.deepEqual(at.turn, [3]);
  assert.deepEqual(at.moves(3), [{ win: true }, { pass: true }]);
  assert.equal(at.view(2).drawn, -1, 'the tile lies on the pung, and no longer in the hand too');
  const passed = JSON.parse(JSON.stringify(at.state));
  at.play({ win: true }, 3);
  assert.ok(at.state.end!.fans.some((one) => one.name === 'Robbing the kong'));
  assert.equal(at.state.melds[2]![0]!.tiles.length, 3);
  assert.equal(at.state.end!.from, 2);
  at.state = passed;
  at.play({ pass: true }, 3);
  assert.equal(at.state.turn, 2, 'nobody took it: the kong is replaced');
  assert.equal(at.state.after, 'kong');
});

// ---------- the end of a hand ----------

test('winning by oneself: everyone pays double', () => {
  const at = table(['d123 d456 b789 c2 eee', ...DULL.slice(1)], { drawn: 'c2' });
  at.play({ win: true });
  const { fan, won, from } = at.state.end!;
  // Self-drawn, concealed, and East twice in the East round.
  assert.equal(fan, 4);
  assert.equal(from, -1);
  assert.deepEqual(won, [96, -32, -32, -32]);
  assert.deepEqual(at.state.scores, won);
});

test('winning with a tile thrown away: who pays is an option', () => {
  for (const [pays, won] of [['all', [-8, -4, -4, 16]], ['one', [-16, 0, 0, 16]]] as const) {
    const at = table(RIVALS, { options: { pays, length: 'hand' } });
    away(at, 'd5');
    at.play({ win: true }, 3);
    assert.deepEqual(at.state.end!.fans.map((one) => one.name), ['Concealed hand', 'All chows']);
    assert.deepEqual(at.state.end!.won, won);
    assert.deepEqual(at.over, { winners: [3], reason: 'Mahjong with 2 fan', scores: won });
  }
});

test('too cheap a hand may not win, and the page can say why', () => {
  const at = table(RIVALS, { options: { least: 3 } });
  away(at, 'd5');
  assert.deepEqual(at.turn, [1, 2]);
  const own = table(['d123 d456 b777 c2 c999', ...DULL.slice(1)], { drawn: 'c2', options: { least: 3 } });
  assert.equal(own.refused({ win: true }), 'This hand has 2 fan, and needs 3.');
  const open = table(DULL);
  assert.equal(open.refused({ win: true }), 'The hand is not complete.');
});

test('the wall runs out: nobody wins, and the last tile can only be won with', () => {
  const at = table(['d5 b147 c147 eeswnn', 'd46 b147 c147 sswrr', 'd55 b258 c258 rgghh', 'd34 b345 b678 c456 ee'], { options: { length: 'hand' } });
  at.state.wall = [];
  away(at, 'd5');
  assert.deepEqual(at.turn, [3], 'no chow and no pung any more');
  const wins = JSON.parse(JSON.stringify(at.state));
  at.play({ pass: true }, 3);
  assert.deepEqual(at.over, { winners: [], reason: 'The wall is empty, and nobody won', scores: [0, 0, 0, 0] });
  at.state = wins;
  at.play({ win: true }, 3);
  assert.ok(at.state.end!.fans.some((one) => one.name === 'Last tile'));
});

test('no kong when nothing is left to replace it', () => {
  const at = table(['eeee b147 c147 swn', ...DULL.slice(1)]);
  at.state.wall = [];
  assert.ok(at.moves().every((move) => move.kong === undefined));
});

// ---------- flowers ----------

test('flowers are laid down and replaced, from the other end of the wall', () => {
  const at = table(DULL, { options: { flowers: true } });
  const { wall } = at.state;
  const flowers = wall.filter(isFlower);
  assert.equal(flowers.length, 8);
  at.state.wall = [...wall.filter((tile) => !isFlower(tile)).slice(0, 5), flowers[0]!, flowers[1]!].reverse();
  // Drawn: the last of the list, which is no flower; put one there, and one to replace it.
  at.state.wall = [flowers[2]!, ...at.state.wall.filter((tile) => !isFlower(tile)), flowers[3]!];
  away(at, 'n');
  assert.deepEqual(at.state.flowers[1], [flowers[3], flowers[2]]);
  assert.equal(at.state.hands[1]!.length, 14);
  assert.ok(at.state.hands.flat().every((tile) => !isFlower(tile)));
  for (let seed = 1; seed < 20; seed++) {
    const fresh = start(game, { flowers: true }, { seats: 4, seed });
    assert.deepEqual(fresh.state.hands.map((hand) => hand.length), [14, 13, 13, 13]);
    assert.ok(fresh.state.hands.flat().every((tile) => !isFlower(tile)));
    assert.equal(fresh.state.hands.flat().length + fresh.state.flowers.flat().length + fresh.state.wall.length, 144);
  }
});

test('a flower as the last tile ends the hand', () => {
  const at = table(DULL, { options: { flowers: true } });
  at.state.wall = [at.state.wall.find(isFlower)!];
  away(at, 'n');
  assert.equal(at.state.end!.seat, -1);
});

// ---------- rounds ----------

/** Ends the hand at once: `seat` wins, or the wall runs out. */
const finish = (at: Trial<State, Move>, seat: number): void => {
  at.state.offer = null;
  at.state.may = [];
  if (seat < 0) {
    at.state.wall = [];
    at.state.drawn = -1;
    at.state.hands[at.state.turn] = kinds('d147 b147 c147 eswnr').map((kind) => kind * 4);
    at.state.hands = at.state.hands.map((hand, n) => (n === at.state.turn ? hand : kinds('d258 b258 c258 rghe').map((kind) => kind * 4 + 1)));
    at.play({ discard: at.state.hands[at.state.turn]![12]! });
  } else {
    at.state.turn = seat;
    at.state.hands[seat] = kinds('d123 d456 b789 c22 c456').map((kind, n) => kind * 4 + (n % 4));
    Object.assign(at.state, { after: 'draw', drawn: at.state.hands[seat]![13] });
    at.play({ win: true }, seat);
  }
  assert.ok(at.state.end);
};
const goOn = (at: Trial<State, Move>, seat: number): void => {
  finish(at, seat);
  assert.deepEqual(at.turn, [0, 1, 2, 3].slice(0, at.state.seats), 'anyone may deal the next hand');
  at.play({ next: true }, 2);
};

test('the deal moves on, but East stays after winning or when nobody wins, twice at most', () => {
  const at = start(game, {}, { seats: 4 });
  goOn(at, 0);
  assert.deepEqual([at.state.dealer, at.state.stayed], [0, 1]);
  goOn(at, -1);
  assert.deepEqual([at.state.dealer, at.state.stayed], [0, 2]);
  goOn(at, 0);
  assert.deepEqual([at.state.dealer, at.state.stayed, at.state.turn], [1, 0, 1], 'three hands running are enough');
  goOn(at, 0);
  goOn(at, 0);
  finish(at, 3);
  assert.equal(at.over, null, 'East won, and stays');
  at.play({ next: true }, 0);
  finish(at, 1);
  assert.equal(at.over!.reason, 'The East round is over');
  assert.equal(at.over!.scores!.reduce((a, b) => a + b, 0), 0, 'what one wins the others pay');
  assert.deepEqual(at.over!.winners, [0]);
});

test('a full game has a round for each wind, and the round’s wind counts', () => {
  for (const seats of [3, 4]) {
    const at = start(game, { length: 'full', stay: false }, { seats });
    for (let n = 0; n < seats * seats - 1; n++) {
      assert.deepEqual([at.state.round, at.state.dealer], [Math.floor(n / seats), n % seats]);
      goOn(at, n % seats);
    }
    finish(at, 0);
    assert.equal(at.over!.reason, 'Every round has been played');
  }
});

test('nobody won anything: a draw', () => {
  const at = start(game, { stay: false }, { seats: 3 });
  goOn(at, -1);
  goOn(at, -1);
  finish(at, -1);
  assert.deepEqual(at.over!.winners, []);
});

test('three players: a shorter wall, and three winds', () => {
  const at = start(game, {}, { seats: 3 });
  assert.equal(at.state.hands.flat().length + at.state.wall.length, 108);
  assert.ok([...at.state.hands.flat(), ...at.state.wall].every((tile) => kindOf(tile) < 19 || kindOf(tile) > 25));
});

// ---------- help ----------

test('what a hand waits for, how many are left and what it would be worth', () => {
  const at = table(['d23 b456 b789 c55 eee', ...DULL.slice(1)], { drawn: 'n' });
  away(at, 'n');
  // Seats 1 and the first of the wall hold some ones and fours, but only what lies open counts.
  assert.deepEqual(waitsOf(at.view(0), 0, at.state.hands[0]!), [{ kind: 0, left: 4, fan: 3, drawn: 4 }, { kind: 3, left: 4, fan: 3, drawn: 4 }]);
  const best = outlook(at.view(1), 1, at.state.hands[1]!);
  assert.equal(best.length, new Set(at.state.hands[1]!.map(kindOf)).size);
});

test('a wait for tiles that are all gone is no good advice', () => {
  assert.deepEqual(widest([{ kind: 1, away: 1, help: 0 }, { kind: 2, away: 2, help: 9 }, { kind: 3, away: 2, help: 9 }, { kind: 4, away: 2, help: 5 }]), [2, 3]);
  assert.deepEqual(widest([{ kind: 1, away: 1, help: 1 }, { kind: 2, away: 2, help: 9 }]), [1], 'nearer goes first');
  assert.deepEqual(widest([{ kind: 1, away: 1, help: 0 }]), [1]);
  const alike = [0, 1, 20, 33].map((kind) => ({ kind, away: 5, help: 40 }));
  assert.deepEqual(spare(alike, [0, 4, 80, 132, 133]), [20], 'of equals, the one with nothing beside it, and no pair');
});

test('a hand too cheap to claim for can be good enough when the tile is drawn', () => {
  const at = table(['d23 b456 b777 c55 c678', ...DULL.slice(1)], { drawn: 'n', options: { least: 1 } });
  away(at, 'n');
  const waits = (melds: State['melds'][number]) => waitsOf({ ...at.view(0), melds: [melds, [], [], []] }, 0, at.state.hands[0]!.filter((tile) => !melds.length || kindOf(tile) !== kinds('b7')[0]));
  assert.deepEqual(waits([]).map((one) => [one.fan, one.drawn]), [[1, 2], [1, 2]]);
  const pung = { chow: false, kind: kinds('b7')[0]!, tiles: at.state.hands[0]!.filter((tile) => kindOf(tile) === kinds('b7')[0]), claimed: 60, from: 1 };
  assert.deepEqual(waits([pung]).map((one) => [one.fan, one.drawn]), [[0, 1], [0, 1]]);
});

// ---------- the computer player ----------

test('it wins when it can, and keeps a hand that waits', () => {
  for (const level of [1, 2, 3] as const) {
    const at = table(RIVALS);
    away(at, 'd5');
    assert.deepEqual(game.bot(at.view(3), { seat: 3, level, options: at.options as never, moves: at.moves(3), rng: at.ctx().rng }), { win: true });
  }
  const at = table(['d23 b456 b789 c55 eee', ...DULL.slice(1)], { drawn: 'n' });
  const move = game.bot(at.view(0), { seat: 0, level: 3, options: at.options as never, moves: at.moves(0), rng: at.ctx().rng })!;
  assert.equal(kindOf(move.discard!), kinds('n')[0]);
});

test('levels: hard beats easy by far', () => {
  let hard = 0, easy = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const at = start(game, { length: 'hand' }, { seats: 4, seed });
    const rng = rngOver(seeded(seed, 1, 2, 3));
    while (!at.over) {
      const seat = at.turn[0]!;
      at.play(game.bot(at.view(seat), { seat, level: (seat + seed) % 2 ? 3 : 1, options: at.options as never, moves: at.moves(seat), rng })!, seat);
    }
    const { winners } = at.over;
    if (winners.length) (winners[0]! + seed) % 2 ? hard++ : easy++;
  }
  assert.ok(hard > easy * 2, `hard won ${hard}, easy ${easy}`);
});

test('a table: the clock passes for whoever is away, and the next hand is dealt', () => {
  const at = new TestTable(game);
  assert.ok(at.send(1, 'open', { seats: 4, bots: 2, options: { length: 'hand', claim: 8 } }).ok);
  for (let n = 0; n < 2000 && at.view(1).phase === 'play'; n++) {
    const view = at.view(1);
    if (view.yourTurn && !view.game.offer) at.must(1, 'move', { move: view.moves![0] });
    else assert.ok(at.tick());
  }
  assert.equal(at.view(1).phase, 'over');
  assert.equal(at.view(1).may.undo, false);
});

test('a table: a claim counts though another player answered a moment before', () => {
  const at = new TestTable(game);
  at.must(1, 'open', { seats: 3, options: { length: 'full', claim: 0 } }).must(2, 'sit').must(3, 'sit');
  for (let n = 0; n < 1500; n++) {
    const [first, second] = [1, 2, 3].filter((who) => at.view(who).yourTurn);
    const { n: seen, moves, game: hand } = at.view(first!);
    if (second && hand.offer) {
      at.must(first!, 'move', { move: { pass: true }, n: seen });
      at.must(second, 'move', { move: at.view(second).moves![0], n: seen });
      return;
    }
    at.must(first!, 'move', { move: hand.offer ? { pass: true } : moves![n % moves!.length] });
  }
  assert.fail('two were never asked at once');
});
