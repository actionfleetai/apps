import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Rng, Value } from '../../kit/rules/index.ts';
import { start, testGame, TestTable } from '../../kit/test/harness.ts';
import { busy, JUNK } from '../../kit/test/trial.ts';
import { dictionary } from '../../kit/words/index.ts';
import { bagOf, bonuses, middleOf, read, type Laid } from './board.ts';
import { findPlays } from './finder.ts';
import { game, type Move, type View } from './rules.ts';

const words = dictionary();
/** A play picked at random of all there are; or a swap, a pass, or nonsense. */
function anyMove(view: View, rng: Rng): unknown {
  const { o, cells, rack } = view;
  if (view.final) return { do: rng.pick(['accept', 'challenge', 'pass']) };
  if (view.open && rng.chance(1, 6)) return { do: 'challenge' };
  if (rng.chance(1, 12)) return rng.pick([{ do: 'play', laid: [] }, { do: 'swap', letters: 'zz' }, { do: 'accept' }, { do: 'play', laid: [{ at: -1, letter: 'a' }] }, { do: 'play', laid: [{ at: 0, letter: rack[0] ?? 'a' }] }]);
  if (view.maySwap && rng.chance(1, 15)) return { do: 'swap', letters: rack.slice(0, 1 + rng.below(3)) };
  let some: Laid[] | null = null;
  let n = 0;
  findPlays({ cells, size: o.size, bonus: bonuses(o.size, 'plain'), letters: rack, rack: o.rack }, words, 20_000, (found) => {
    if (rng.chance(1, ++n)) some = found.laid();
  });
  return some ? { do: 'play', laid: some } : { do: 'pass' };
}
testGame(game, import.meta.url, { longest: 400, anyMove });

// ---------- helpers ----------

const MIDDLE = middleOf(15);
/** Letters from a square on, across or down. A capital is a blank. */
const lay = (text: string, at: number, step = 1): Laid[] => [...text].map((one, k) => ({ at: at + k * step, letter: one.toLowerCase(), ...(one !== one.toLowerCase() && { blank: true }) }));
const word = (text: string, at: number, step = 1): Move => ({ do: 'play', laid: lay(text, at, step) });
/** A game with known racks, and with a known bag if one is given: it is drawn from the end. */
function dealt(racks: string[], options: Record<string, Value> = {}, bag?: string) {
  const at = start(game, options, { seats: racks.length });
  at.state.racks = [...racks];
  if (bag !== undefined) at.state.bag = bag;
  return at;
}

/** The words of the last play, each with its points. */
const made = (at: ReturnType<typeof dealt>) => (at.state.last?.did === 'play' ? at.state.last.words.map((one) => `${one.word} ${one.score}`) : []);

// ---------- the board and the bag ----------

test('the bag: 105 letters or 62, blanks as asked', () => {
  assert.deepEqual([bagOf(15, 2).length, bagOf(11, 2).length, bagOf(15, 0).length], [105, 62, 103]);
  for (const size of [15, 11]) assert.equal(new Set(bagOf(size, 1)).size, 27, 'every letter is there');
  const at = start(game, {}, { seats: 4 });
  assert.deepEqual(at.state.racks.map((rack) => rack.length), [7, 7, 7, 7]);
  assert.equal(at.state.bag.length, 105 - 28);
  assert.deepEqual([...at.state.bag, ...at.state.racks.join('')].sort(), [...bagOf(15, 2)].sort());
});

test('bonus squares: the same from every side, none beside another, none in the middle', () => {
  for (const size of [15, 11]) {
    for (const layout of ['classic', 'open'] as const) {
      const bonus = bonuses(size, layout);
      for (let at = 0; at < size * size; at++) {
        const [x, y] = [at % size, Math.floor(at / size)];
        assert.equal(bonus[at], bonus[x * size + (size - 1 - y)]);
        if (bonus[at] && x < size - 1) assert.equal(bonus[at + 1], 0);
      }
      assert.equal(bonus[middleOf(size)], 0);
    }
  }
  assert.ok(bonuses(15, 'plain').every((one) => one === 0));
});

// ---------- laying a word ----------

test('the first word: over the middle, two letters or more, in one line without a gap', () => {
  const at = dealt(['cranest', 'aeiouls']);
  assert.match(at.refused(word('crane', 0)), /middle/);
  assert.match(at.refused(word('a', MIDDLE)), /two letters/);
  assert.match(at.refused({ do: 'play', laid: [...lay('ca', MIDDLE), ...lay('t', MIDDLE + 3)] }), /gap/);
  assert.match(at.refused({ do: 'play', laid: [...lay('ca', MIDDLE), ...lay('t', MIDDLE + 17)] }), /one line/);
  assert.match(at.refused({ do: 'play', laid: [] }), /letter/);
  assert.match(at.refused(word('zoo', MIDDLE)), /do not have/);
  assert.match(at.refused(word('nac', MIDDLE)), /“NAC” is not in the word list/);
  at.play(word('crane', MIDDLE - 2));
  // C and E each lie on a letter that counts twice.
  assert.equal(at.state.scores[0], 3 * 2 + 1 + 1 + 1 + 1 * 2);
  assert.deepEqual(at.turn, [1]);
});

test('anything that is not a move is refused, and says so in words', () => {
  const at = dealt(['cranest', 'aeiouls']);
  const odd = [undefined, 'ab', [null], [{ at: '112', letter: 'a' }], [{ at: 112.5, letter: 'a' }], [{ at: 225, letter: 'a' }], [{ at: 112, letter: 'A' }], [{ at: 112, letter: '?', blank: true }], [{ at: 112, letter: 'a', blank: 1 }, { at: 113, letter: 'n' }], Array(8).fill({ at: 112, letter: 'a' })].map((laid) => ({ do: 'play', laid }));
  const back = [undefined, ['c'], '__proto__', 'C', 5].map((letters) => ({ do: 'swap', letters }));
  for (const junk of [...JUNK, ...odd, ...back, { do: 'accept' }, { do: 'challenge' }]) assert.doesNotMatch(at.refused(junk as Move), /Error/, JSON.stringify(junk));
});

test('later words join on, and every word they make is read and scored', () => {
  const at = dealt(['cranest', 'aeiouls', 'tarxyzz']);
  at.play(word('crane', MIDDLE - 2));
  assert.match(at.refused(word('is', 0)), /Join/);
  assert.match(at.refused(word('s', MIDDLE)), /taken/);
  assert.match(at.refused(word('as', MIDDLE + 15 - 2)), /“CA” and “RS” are not/);
  at.play(word('s', MIDDLE + 3));
  assert.deepEqual(made(at), ['cranes 8'], 'squares under letters that lay there count no more');
  at.play(word('tar', MIDDLE + 15));
  assert.deepEqual(made(at), ['tar 3', 'at 2', 'na 2', 'er 2']);
  assert.equal(at.state.scores[2], 9);
});

test('words do not go round the edge of the board', () => {
  const cells = Array<string>(225).fill('');
  for (const [k, letter] of [...'cat'].entries()) cells[12 + k] = letter;
  assert.equal(read(cells, 15, bonuses(15, 'plain'), lay('s', 15), 7), 'Join a word on the board.');
  assert.equal(read(cells, 15, bonuses(15, 'plain'), [...lay('s', 29), ...lay('t', 30)], 7), 'Letters go in one line, across or down.');
});

test('a bonus counts for both words of a letter, and word bonuses multiply each other', () => {
  const cells = Array<string>(225).fill('');
  cells[MIDDLE] = 'a';
  const bonus = Array(225).fill(0);
  bonus[MIDDLE + 1] = 3;
  bonus[MIDDLE + 16] = 2;
  const twice = read(cells, 15, bonus, lay('xu', MIDDLE + 1, 15), 7);
  assert.ok(typeof twice !== 'string');
  assert.deepEqual(twice.words.map((one) => one.score), [(9 + 2 * 3) * 2, (1 + 9) * 2]);
  bonus[MIDDLE + 2] = 4;
  const both = read(cells, 15, bonus, lay('xe', MIDDLE + 1), 7);
  assert.ok(typeof both !== 'string');
  assert.equal(both.score, (1 + 9 + 1) * 2 * 3);
});

test('a blank counts nothing, and keeps its letter', () => {
  const at = dealt(['zoo?xyz', 'aeiouls'], { layout: 'plain' });
  assert.match(at.refused(word('zooS', MIDDLE - 5)), /middle/);
  assert.match(at.refused(word('zoos', MIDDLE)), /do not have/);
  at.play(word('zooS', MIDDLE));
  assert.equal(at.state.scores[0], 8 + 1 + 1);
  assert.equal(at.state.cells[MIDDLE + 3], 'S');
  at.play(word('o', MIDDLE + 18, 15));
  assert.deepEqual(made(at), ['so 1']);
});

test('the whole rack in one turn: 50 more, and only for a whole rack', () => {
  const at = dealt(['cranest', 'aeiouls', 'xxxxxxx'], { layout: 'plain' }, 'bdfghjkmpqb');
  at.play(word('nectars', MIDDLE - 3));
  assert.equal(at.state.scores[0], 9 + 50);
  assert.equal(at.state.racks[0], 'fghjkmpqb'.slice(-7), 'seven new letters, from the end of the bag');
  assert.ok(at.notes.some((note) => note.kind === 'chime'));
  const eight = dealt(['cranestt', 'aeioulsx'], { rack: 8, layout: 'plain' });
  eight.play(word('nectars', MIDDLE - 3));
  assert.equal(eight.state.scores[0], 9);
});

test('whoever plays draws up to a full rack, and at the end what there is', () => {
  const at = dealt(['cranest', 'aeiouls'], {}, 'bdf');
  at.play(word('crane', MIDDLE - 2));
  assert.deepEqual([at.state.racks[0], at.state.bag], ['stbdf', '']);
});

// ---------- swap and pass ----------

test('a swap: other letters for as many, and the turn is over', () => {
  const at = dealt(['qvvwest', 'aeiouls'], {}, 'zzzzzbdf');
  assert.match(at.refused({ do: 'swap', letters: '' }), /Choose/);
  assert.match(at.refused({ do: 'swap', letters: 'vvv' }), /do not have/);
  at.play({ do: 'swap', letters: 'qvv' });
  assert.equal(at.state.racks[0], 'westbdf', 'never one of those just put back');
  assert.deepEqual([...at.state.bag].sort().join(''), 'qvvzzzzz');
  assert.deepEqual([at.turn, at.state.dry], [[1], 1]);
  assert.deepEqual(at.state.last, { did: 'swap', seat: 0, many: 3 });
});

test('no swap when the bag has less than a rack', () => {
  const at = dealt(['qvvwest', 'aeiouls'], {}, 'zzzzzb');
  assert.equal(at.view(0).maySwap, false);
  assert.match(at.refused({ do: 'swap', letters: 'q' }), /bag needs 7/);
});

// ---------- the end ----------

test('it ends when the bag is empty and someone is out: they get what the others have left', () => {
  const at = dealt(['crane', 'aez', 'q?'], { layout: 'plain' }, '');
  at.play(word('crane', MIDDLE - 2));
  assert.deepEqual(at.over, { winners: [0], reason: 'All letters are laid', scores: [7 + 10 + 12, -10, -12] });
  assert.deepEqual([at.turn, at.state.end?.before], [[], [7, 0, 0]]);
  assert.deepEqual(at.view(1).racks, ['', 'aez', 'q?'], 'then all is shown');
});

test('it ends when nobody lays a word for two rounds; everyone loses what they have left', () => {
  const at = dealt(['crane', 'aez'], {});
  at.play({ do: 'pass' });
  at.play({ do: 'swap', letters: 'z' });
  at.play(word('crane', MIDDLE - 2));
  assert.equal(at.state.dry, 0, 'a word starts the count again');
  at.state.racks = ['ee', 'q'];
  for (let n = 0; n < 3; n++) at.play({ do: 'pass' });
  assert.equal(at.over, null);
  at.play({ do: 'pass' });
  assert.deepEqual(at.over, { winners: [0], reason: 'Two rounds without a new word', scores: [11 - 2, -12] });
});

test('level at the end: whoever had more before the last letters; if that is level too, nobody', () => {
  const at = dealt(['ee', 'q'], {});
  at.state.scores = [30, 40];
  for (let n = 0; n < 4; n++) at.play({ do: 'pass' });
  assert.deepEqual(at.over, { winners: [1], reason: 'Two rounds without a new word. Level on points, and ahead before the last letters', scores: [28, 28] });
  const even = dealt(['ee', 'aa'], {});
  for (let n = 0; n < 4; n++) even.play({ do: 'pass' });
  assert.deepEqual(even.over, { winners: [], reason: 'Two rounds without a new word, and the points are level', scores: [-2, -2] });
});

// ---------- challenges ----------

const BLUFF = { words: 'challenge', layout: 'plain' };

test('a challenge that is right: the word and its points go back, and the challenger plays on', () => {
  const at = dealt(['nacrest', 'aeiouls'], BLUFF, 'bdfghjk');
  assert.match(at.refused({ do: 'challenge' }), /no word/);
  at.play(word('nac', MIDDLE));
  assert.equal(at.state.scores[0], 5);
  assert.equal(at.state.racks[0], 'rest', 'no letters are drawn while the word can be challenged');
  assert.ok(!/wrong/.test(JSON.stringify(at.view(1))), 'nobody is told that it is wrong');
  at.play({ do: 'challenge' });
  assert.deepEqual([at.state.scores, at.state.racks[0], at.state.bag], [[0, 0], 'nacrest', 'bdfghjk']);
  assert.ok(at.state.cells.every((cell) => !cell));
  assert.deepEqual([at.turn, at.state.dry], [[1], 1]);
  assert.deepEqual(at.state.last?.did === 'challenge' && at.state.last.wrong, ['nac']);
});

test('a challenge that is wrong: the word stands and the challenger loses the turn', () => {
  const at = dealt(['cranest', 'aeiouls', 'ttttttt'], BLUFF, 'bdfghjk');
  at.play(word('crane', MIDDLE - 2));
  at.play({ do: 'challenge' });
  assert.deepEqual(at.state.scores, [7, 0, 0]);
  assert.deepEqual([at.state.racks[0], at.turn], ['stfghjk', [2]]);
  assert.match(at.refused({ do: 'challenge' }), /no word/);
});

test('whoever plays on lets the word stand, wrong or not', () => {
  const at = dealt(['nacrest', 'aeiouls'], BLUFF, 'bdfghjk');
  at.play(word('nac', MIDDLE));
  assert.match(at.refused({ do: 'accept' }), /nothing/);
  at.play({ do: 'pass' });
  assert.equal(at.state.racks[0]!.length, 7);
  assert.match(at.refused({ do: 'challenge' }), /no word/);
});

test('a swap counts what whoever played last is still to draw', () => {
  const at = dealt(['cranest', 'aeiouls'], BLUFF, 'bdfghjkbbb');
  at.play(word('crane', MIDDLE - 2));
  assert.equal(at.view(1).maySwap, false);
  assert.match(at.refused({ do: 'swap', letters: 'a' }), /bag/);
});

test('the last word can be challenged before the game ends', () => {
  const last = (text: string) => {
    const at = dealt([text, 'aez'], BLUFF, '');
    at.play(word(text, MIDDLE - 2));
    assert.equal(at.over, null);
    assert.equal(at.view(1).final, true);
    assert.match(at.refused({ do: 'pass' }), /accept/);
    return at;
  };
  const kept = last('crane');
  kept.play({ do: 'accept' });
  assert.deepEqual(kept.over?.scores, [17, -10]);
  const vain = last('crane');
  vain.play({ do: 'challenge' });
  assert.deepEqual(vain.over?.scores, [17, -10]);
  const caught = last('enarc');
  caught.play({ do: 'challenge' });
  assert.deepEqual([caught.over, caught.state.racks[0], caught.turn], [null, 'enarc', [1]]);
});

// ---------- alone ----------

test('alone: a goal in points, a pass ends it, and so do three swaps in a row', () => {
  const at = start(game, { goal: 250 });
  assert.equal(at.seats, 1);
  at.state.racks = ['ee'];
  at.state.scores = [252];
  at.play({ do: 'pass' });
  assert.deepEqual(at.over, { winners: [0], reason: 'Goal of 250 reached with 250 points', scores: [250] });
  const swaps = start(game, { goal: 250 });
  for (let n = 0; n < 3; n++) swaps.play({ do: 'swap', letters: swaps.state.racks[0]![0]! });
  assert.deepEqual(swaps.over?.winners, []);
  assert.match(swaps.over!.reason, /^-\d+ points, and the goal was 250$/);
  assert.match(game.check!({ ...at.options, words: 'challenge' } as never)!, /Alone/);
});

test('time: alone what is laid counts; of two, whoever runs out loses', () => {
  const solo = new TestTable(game);
  assert.ok(solo.send(1, 'open', { options: { goal: 250 }, clock: { base: 60_000, plus: 0 } }).ok);
  assert.ok(solo.tick());
  assert.deepEqual(solo.view(1).result, { winners: [], reason: 'Time is up: 0 points, and the goal was 250', scores: [0] });
  const two = new TestTable(game);
  assert.ok(two.send(1, 'open', { same: true, seats: 2, clock: { base: 60_000, plus: 0 } }).ok);
  assert.ok(two.tick());
  assert.deepEqual(two.view(1).result?.winners, [1]);
});

test('given up or out of time, it shows what was on the racks, and not before', () => {
  for (const [stop, clock] of [['resign', null], ['flag', { base: 60_000, plus: 0 }]] as const) {
    const table = new TestTable(game).must(1, 'open', { bots: 1, clock });
    const seen = () => table.view(1).game as View;
    assert.equal(seen().racks, null);
    if (stop === 'resign') table.must(1, stop);
    else while (table.view(1).phase === 'play') table.tick();
    assert.deepEqual([seen().racks?.map((rack) => rack.length), seen().end], [seen().counts, null]);
  }
});

test('the letters of the day are the same for everyone', () => {
  const day = (who: number) => {
    const table = new TestTable(game);
    assert.ok(table.send(who, 'open', { day: '2026-12-25', options: { size: 11, goal: 250 } }).ok);
    return (table.view(who).game as View).rack;
  };
  assert.equal(day(1), day(2));
});

// ---------- what is hidden, and the computer player ----------

test('nobody sees the bag or the letters of others, and words stand for good', () => {
  const at = start(game, {}, { seats: 3 });
  for (const seat of [0, 1, 2, null]) {
    const view = at.view(seat);
    assert.equal(view.rack, seat === null ? '' : at.state.racks[seat]);
    assert.deepEqual([view.racks, view.bag, view.counts], [null, 84, [7, 7, 7]]);
  }
  assert.equal(game.undo, 'never');
});

test('the search finds every play there is, and scores it as the rules do', () => {
  const at = dealt(['cranest', 'aeiouls'], { size: 11 });
  at.play(word('crane', middleOf(11) - 2));
  const { cells, o } = at.state;
  const bonus = bonuses(11, 'classic');
  const found = new Set<string>();
  const key = (laid: Laid[]) => laid.map((one) => `${one.at}${one.letter}${one.blank ? '*' : ''}`).sort().join();
  findPlays({ cells, size: 11, bonus, letters: 'st?a', rack: o.rack }, words, 1e9, (one) => {
    const reading = read(cells, 11, bonus, one.laid(), o.rack);
    assert.ok(typeof reading !== 'string');
    assert.equal(reading.score, one.score);
    assert.deepEqual(reading.words.map((each) => each.word).sort(), [one.main(), ...one.across()].sort());
    found.add(key(one.laid()));
  });
  // The same by trying every word of up to six letters in every place.
  const all = new Set<string>();
  const every: string[] = [];
  const walk = (node: number, text: string): void => {
    if (text.length > 1 && words.ends(node)) every.push(text);
    if (text.length < 6) for (let k = 0; k < 26; k++) if (words.next(node, k)) walk(words.next(node, k), text + String.fromCharCode(97 + k));
  };
  walk(words.root, '');
  for (const text of every) {
    for (const step of [1, 11]) {
      for (let from = 0; from < 121; from++) {
        if ((step === 1 ? from % 11 : Math.floor(from / 11)) + text.length > 11) continue;
        let left = 'st?a';
        const laid: Laid[] = [];
        const fits = [...text].every((letter, k) => {
          const to = from + k * step;
          if (cells[to]) return cells[to] === letter;
          const blank = !left.includes(letter);
          if (!left.includes(blank ? '?' : letter)) return false;
          left = left.replace(blank ? '?' : letter, '');
          return laid.push({ at: to, letter, ...(blank && { blank }) });
        });
        if (!fits || !laid.length) continue;
        const reading = read(cells, 11, bonus, laid, o.rack);
        if (typeof reading !== 'string' && reading.words.every((one) => words.isWord(one.word))) all.add(key(laid));
      }
    }
  }
  assert.ok(all.size > 300, `${all.size} plays`);
  assert.deepEqual([...all].filter((one) => !found.has(one)), []);
});

test('a hard computer player catches a wrong word and lets a right one stand', () => {
  for (const [text, does] of [['nac', 'challenge'], ['can', 'play']] as const) {
    const at = dealt(['nacrest', 'aeiouls'], BLUFF);
    at.play(word(text, MIDDLE));
    assert.equal(game.bot(at.view(1), { seat: 1, level: 3, options: at.options as never, moves: null, rng: at.ctx().rng })!.do, does);
  }
});

test('a hard computer player goes out when it can', () => {
  const at = dealt(['cranest', 'st'], {}, '');
  at.play(word('crane', MIDDLE - 2));
  at.play(game.bot(at.view(1), { seat: 1, level: 3, options: at.options as never, moves: null, rng: at.ctx().rng })!);
  assert.equal(at.state.end?.out, 1);
});

test('eight letters with two blanks take no level too long', () => {
  const at = start(game, { rack: 8, layout: 'open' }, { seats: 2, seed: 5 });
  for (let n = 0; n < 12; n++) {
    for (const level of [1, 2, 3] as const) {
      const ask = { seat: 0, level, options: at.options as never, moves: null, rng: at.ctx().rng };
      const from = busy();
      game.bot({ ...at.view(at.turn[0]!), rack: 'e?i?rsta' }, ask);
      assert.ok(busy() - from < 300, `level ${level}, move ${n}: ${Math.round(busy() - from)} ms`);
    }
    at.play(game.bot(at.view(at.turn[0]!), { seat: at.turn[0]!, level: 2, options: at.options as never, moves: null, rng: at.ctx().rng })!);
  }
});

test('each level scores more than the one below', () => {
  const average = ([1, 2, 3] as const).map((level) => {
    let [points, turns] = [0, 0];
    for (let seed = 1; seed <= 4; seed++) {
      const at = start(game, {}, { seats: 2, seed });
      while (!at.over) {
        at.play(game.bot(at.view(at.turn[0]!), { seat: at.turn[0]!, level, options: at.options as never, moves: null, rng: at.ctx().rng })!);
        turns++;
      }
      points += at.state.end!.before[0]! + at.state.end!.before[1]!;
    }
    return points / turns;
  });
  assert.ok(average[1]! > average[0]! + 4 && average[2]! > average[1]! + 6, average.map((one) => one.toFixed(1)).join(', '));
});
