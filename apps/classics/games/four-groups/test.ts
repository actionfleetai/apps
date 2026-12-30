import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Value } from '../../kit/rules/index.ts';
import { start, testGame, TestTable } from '../../kit/test/harness.ts';
import { dictionary } from '../../kit/words/index.ts';
import { isBlocked, isUnfit } from '../../kit/words/block.ts';
import { boardsOf, kinds, LEVELS, type Kind } from './boards.ts';
import { game, type Move, type View } from './rules.ts';

testGame(game, import.meta.url, {
  // Chance alone tries most of the 1,820 ways to pick four of sixteen.
  longest: 4000,
  games: 3,
  anyMove(view: View, rng) {
    const { left, size } = view.board;
    if (rng.chance(1, 12)) return rng.pick([{ words: [] }, { words: ['none', 'of', 'these', 'here'] }, { words: left.slice(0, size - 1) }, { words: Array(size).fill(left[0]) }, { words: 'abcd' }, {}]);
    return rng.chance(1, 400) ? { stop: true } : { words: rng.shuffle([...left]).slice(0, size) };
  },
});

const GROUPS = [
  { name: 'Trees', words: ['ash', 'elm', 'oak', 'palm'] },
  { name: 'Hands', words: ['thumb', 'nail', 'wrist', 'finger'] },
  { name: 'Birds', words: ['wren', 'robin', 'crane', 'duck'] },
  { name: 'Colours', words: ['red', 'blue', 'green', 'white'] },
];
/** A game whose groups are known. */
function hiding(options: Record<string, Value> = {}, seats = 1) {
  const at = start(game, options, { seats });
  for (const board of at.state.boards) Object.assign(board, { groups: structuredClone(GROUPS), words: GROUPS.flatMap((group) => group.words) });
  return at;
}
const pick = (at: ReturnType<typeof hiding>, words: string, seat = 0) => at.play({ words: words.split(' ') }, seat);
const all = (at: ReturnType<typeof hiding>, seat = 0) => GROUPS.forEach((group) => at.play({ words: group.words }, seat));

// ---------- the game ----------

test('a group is found whatever the order of its words, and leaves the board', () => {
  const at = hiding();
  pick(at, 'palm oak ash elm');
  const { board } = at.view(0) as View;
  assert.deepEqual(board.found, [GROUPS[0]]);
  assert.equal(board.left.length, 12);
  assert.ok(!board.left.includes('oak'));
  assert.deepEqual(board.tries, []);
  assert.equal(at.over, null);
});

test('all found: solved, and the score is the mistakes', () => {
  const at = hiding();
  pick(at, 'ash elm oak nail');
  all(at);
  assert.deepEqual(at.over, { winners: [0], reason: 'All groups found with 1 mistake', scores: [1] });
  assert.deepEqual(at.turn, []);
  const clean = hiding();
  all(clean);
  assert.equal(clean.over?.reason, 'All groups found without a mistake');
});

test('one away: all but one belong together, whatever the last one is', () => {
  const at = hiding({ mistakes: 6 });
  pick(at, 'ash elm oak nail');
  pick(at, 'ash elm thumb nail');
  pick(at, 'ash nail wren red');
  assert.deepEqual((at.view(0) as View).board.tries.map((one) => one.away), [true, false, false]);
});

test('strict: it is not said, not even in the list of moves', () => {
  const at = hiding({ away: false });
  assert.equal(game.say(at.state, 0, { words: ['ash', 'elm', 'oak', 'nail'] }), 'ash, elm, oak, nail: no');
  pick(at, 'ash elm oak nail');
  assert.equal((at.view(0) as View).board.tries[0]!.away, null);
  assert.ok(!JSON.stringify(at.notes).includes('away'));
});

test('four mistakes end it, and only then is the answer shown', () => {
  const at = hiding();
  pick(at, 'red blue green white');
  for (const last of ['nail', 'wrist', 'thumb']) pick(at, `ash elm oak ${last}`);
  const before = at.view(0) as View;
  assert.deepEqual(before.board.rest, []);
  assert.ok(!/Trees|Hands|Birds/.test(JSON.stringify(before)));
  pick(at, 'ash elm oak wren');
  assert.deepEqual(at.over, { winners: [], reason: 'Out of mistakes', scores: [4] });
  const { board } = at.view(0) as View;
  assert.deepEqual(board.rest.map((group) => group.name).sort(), ['Birds', 'Hands', 'Trees']);
  assert.deepEqual(board.left, []);
});

test('six mistakes', () => {
  const at = hiding({ mistakes: 6 });
  for (const last of ['nail', 'wrist', 'thumb', 'finger', 'wren']) pick(at, `ash elm oak ${last}`);
  assert.deepEqual(at.turn, [0]);
  pick(at, 'ash elm oak red');
  assert.equal(at.over?.reason, 'Out of mistakes');
});

test('not counted: any number of mistakes, and giving up shows the answer', () => {
  const at = hiding({ mistakes: 0 });
  for (const tree of GROUPS[0]!.words) for (const last of GROUPS[1]!.words) pick(at, ['wren', 'red', tree, last].join(' '));
  assert.deepEqual(at.turn, [0]);
  at.play({ stop: true });
  assert.equal(at.over?.reason, 'Given up');
  assert.equal((at.view(0) as View).board.rest.length, 4);
  assert.match(hiding().refused({ stop: true }), /counted/);
  for (const move of [{ stop: 'yes' }, { stop: 1, words: GROUPS[0]!.words }, { stop: true, words: GROUPS[0]!.words }]) assert.match(hiding({ mistakes: 0 }).refused(move as never), /not both/);
  assert.match(hiding({ mistakes: 0, way: 'together' }, 2).refused({ stop: true }), /together/);
});

test('what is refused costs nothing', () => {
  const at = hiding();
  pick(at, 'ash elm oak nail');
  assert.match(at.refused({ words: ['nail', 'oak', 'elm', 'ash'] }), /tried/);
  assert.match(at.refused({ words: ['ash', 'elm', 'oak'] }), /Pick 4/);
  assert.match(at.refused({ words: ['ash', 'elm', 'oak', 'oak'] }), /Pick 4/);
  assert.match(at.refused({ words: ['ash', 'elm', 'oak', 'pine'] }), /not all on the board/);
  for (const junk of [null, 'ash', 7, [], {}, { words: null }, { words: 'four' }, { words: [1, 2, 3, 4] }, { stop: false }]) at.refused(junk as never);
  pick(at, 'ash elm oak palm');
  assert.match(at.refused({ words: ['ash', 'red', 'blue', 'nail'] }), /not all on the board/);
  assert.equal((at.view(0) as View).board.tries.length, 1);
});

test('a small board: three groups of three, out of one board', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const at = start(game, { size: 3, level: 'any' }, { seats: 1, seed });
    const { groups, words } = at.state.boards[0]!;
    assert.deepEqual([groups.length, words.length, new Set(words).size], [3, 9, 9]);
    for (const group of groups) at.play({ words: group.words });
    assert.deepEqual(at.over?.winners, [0]);
  }
});

test('a race: the same words, and nobody sees what another has found', () => {
  const at = hiding({}, 3);
  pick(at, 'ash elm oak palm', 0);
  pick(at, 'ash elm oak nail', 1);
  const seen = at.view(1) as View;
  assert.equal(seen.board.left.length, 16);
  assert.deepEqual(seen.progress.map((one) => [one.done, one.score]), [[1, 0], [0, 1], [0, 0]]);
  assert.ok(!JSON.stringify(seen).includes('Trees'));
  assert.ok(!JSON.stringify(at.view(null)).includes('Trees'), 'someone watching could pass it on');
  assert.equal(game.say(at.state, 0, { words: GROUPS[1]!.words }), 'Found a group');
  assert.equal(game.say(at.state, 2, { words: ['ash', 'elm', 'oak', 'nail'] }), 'Not a group');
  assert.ok(at.notes.every((note) => note.only?.length === 1));
});

test('a race: the fewest mistakes win, once everyone has finished', () => {
  const at = hiding({}, 3);
  pick(at, 'ash elm oak nail', 1);
  all(at, 1);
  assert.equal(at.over, null);
  assert.deepEqual(at.turn, [0, 2]);
  for (const last of ['nail', 'wrist', 'thumb', 'red']) pick(at, `ash elm oak ${last}`, 2);
  all(at, 0);
  assert.deepEqual(at.over, { winners: [0], reason: 'Fewest mistakes', scores: [0, 1, 4] });
  assert.equal((at.view(2) as View).board.rest.length, 4, 'once it is over all is shown');
});

test('a race: level on mistakes, the first to finish wins; giving up never does; nobody may', () => {
  const level = hiding({}, 2);
  all(level, 1);
  all(level, 0);
  assert.deepEqual(level.over, { winners: [1], reason: 'As few mistakes, and sooner', scores: [0, 0] });
  const up = hiding({ mistakes: 0 }, 2);
  up.play({ stop: true }, 0);
  pick(up, 'ash elm oak nail', 1);
  all(up, 1);
  assert.deepEqual(up.over, { winners: [1], reason: 'Fewest mistakes', scores: [2, 1] });
  const none = hiding({ mistakes: 0 }, 2);
  none.play({ stop: true }, 0).play({ stop: true }, 1);
  assert.deepEqual(none.over?.winners, []);
});

test('together: one board, and all win or lose as one', () => {
  const at = hiding({ way: 'together' }, 3);
  GROUPS.forEach((group, n) => at.play({ words: group.words }, n % 3));
  assert.deepEqual(at.over, { winners: [0, 1, 2], reason: 'All groups found without a mistake', scores: [0, 0, 0] });
  const lost = hiding({ way: 'together' }, 2);
  ['nail', 'wrist', 'thumb', 'red'].forEach((last, n) => pick(lost, `ash elm oak ${last}`, n % 2));
  assert.deepEqual(lost.over?.winners, []);
  assert.equal(game.say(hiding({ way: 'together' }, 2).state, 0, { words: ['ash', 'elm', 'oak', 'nail'] }), 'ash, elm, oak, nail: one away');
});

test('the puzzle of the day is the same for everyone', () => {
  const words = [1, 2].map((who) => {
    const table = new TestTable(game).must(who, 'open', { name: 'Day', options: { ...at.options, level: 'any' }, clock: null, seats: 1, bots: 0, day: '2027-01-14' });
    return (table.view(who).game as View).board.left;
  });
  assert.deepEqual(words[0], words[1]);
});
const at = start(game);

test('computer players: hard solves every board, easy only some', () => {
  const solved = ([1, 2, 3] as const).map((level) => {
    let won = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const one = start(game, { level: 'any' }, { seats: 1, seed });
      const { rng } = one.ctx();
      while (!one.over) one.play(game.bot(one.view(0), { seat: 0, level, options: one.options as never, moves: null, rng })!);
      if (one.over.winners.length) won++;
    }
    return won;
  });
  assert.ok(solved[2]! >= 58, `hard solved ${solved[2]} of 60`);
  assert.ok(solved[1]! > solved[0]! && solved[2]! > solved[1]!, `solved: ${solved}`);
  assert.ok(solved[0]! >= 6 && solved[0]! <= 40, `easy solved ${solved[0]} of 60`);
});

// ---------- the boards ----------

const boards = LEVELS.flatMap((level) => boardsOf(level).map((board, n) => ({ board, at: `${level} ${n + 1}, ${board.map((kind) => kind.name).join(' / ')}` })));

/** In how many ways the words can be shared out, up to two. */
function answers(board: Kind[]): number {
  const fits = board.flatMap(({ words, also }, line) => words.map((_, n) => [line, ...also[n]!]));
  const room = [4, 4, 4, 4];
  const from = (n: number): number => {
    if (n === fits.length) return 1;
    let found = 0;
    for (const line of fits[n]!) {
      if (!room[line] || found > 1) continue;
      room[line]!--;
      found += from(n + 1);
      room[line]!++;
    }
    return found;
  };
  return Math.min(from(0), 2);
}
/** What the word games of the tricky boards play with. */
const THINGS: Record<string, string[]> = Object.fromEntries(Object.entries({
  number: 'one two three four five six seven eight nine ten',
  tree: 'ash oak elm pine fir yew beech birch palm',
  animal: 'cat dog cow pig hen goat rat ant bat ape owl fox bee emu eel boar bear bull crab deer dogs hare lamb lion mare mole seal wolf eagle horse mouse sheep tiger',
  bird: 'rook owl coot raven swan crow gull duck hen wren robin hawk dove',
  fruit: 'apple pear plum peach lime lemon fig melon mango',
  colour: 'red blue green brown pink grey gold tan teal rose white black',
  'part of the body': 'arm arms leg legs knee heart chin elbow hand head toe toes ear eye lip hip shin nose',
  vehicle: 'car van bus train tram cab bike plane taxi ship lorry',
  food: 'bun soup pea oat cake pie fish ham bread egg jam rice',
  drink: 'tea cola milk water cocoa coffee',
}).map(([thing, words]) => [thing, words.split(' ')]));
const PLAYS: [RegExp, (word: string, thing: string) => boolean][] = [
  [/^An? (.*) hides inside$/, (word, thing) => word !== thing && word.includes(thing)],
  [/^Starts with (?:an? )?(.*)$/, (word, thing) => word !== thing && word.startsWith(thing)],
  [/^Ends with (?:an? )?(.*)$/, (word, thing) => word !== thing && word.endsWith(thing)],
  [/^Lose the first letter to get (?:an? )?(.*)$/, (word, thing) => word.slice(1) === thing],
  [/^Lose the last letter to get (?:an? )?(.*)$/, (word, thing) => word.slice(0, -1) === thing],
  [/^Mix the letters to get (?:an? )?(.*)$/, (word, thing) => word !== thing && [...word].sort().join() === [...thing].sort().join()],
  [/^Change a letter to get (?:an? )?(.*)$/, (word, thing) => word.length === thing.length && [...word].filter((letter, n) => letter !== thing[n]).length === 1],
];
/** Whether a word surely fits a kind: another board has it there, or the name says how to tell. */
function fitsKind(word: string, name: string): boolean {
  if (kinds().get(name)!.has(word)) return true;
  const [, where, part] = /^(Before|After) “(.*)”$/.exec(name) ?? [];
  if (where) return dictionary().isWord(where === 'Before' ? word + part : part + word);
  const [, twice] = /^Double ([A-Z])$/.exec(name) ?? [];
  if (twice) return word.includes(twice.toLowerCase().repeat(2));
  const [, front] = /^Add ([A-Z]) in front$/.exec(name) ?? [];
  if (front) return dictionary().isWord(front.toLowerCase() + word);
  for (const [says, fits] of PLAYS) {
    const thing = says.exec(name)?.[1];
    if (thing) return THINGS[thing]!.some((one) => fits(word, one));
  }
  const back = [...word].reverse().join('');
  if (name === 'Another word backwards') return back !== word && dictionary().isWord(back);
  return (name === 'Double letters' && /(.)\1/.test(word)) || (name === 'Reads the same backwards' && back === word) || (name === 'Silent K' && word.startsWith('kn'));
}

test('boards: at least 200, each of sixteen different words of a length that can be read', () => {
  assert.ok(boards.length >= 200, `${boards.length} boards`);
  for (const level of LEVELS) assert.ok(boardsOf(level).length >= 60, `${level} has ${boardsOf(level).length}`);
  for (const { board, at } of boards) {
    assert.deepEqual(board.map((kind) => kind.words.length), [4, 4, 4, 4], at);
    assert.equal(new Set(board.flatMap((kind) => kind.words)).size, 16, `${at}: a word is there twice`);
    assert.equal(new Set(board.map((kind) => kind.name)).size, 4, at);
    for (const kind of board) {
      assert.ok(kind.name.length <= 42, `${at}: ${kind.name} is long`);
      for (const word of kind.words) assert.match(word, /^[a-z]{2,11}$/, at);
    }
  }
});

test('boards: every word can be read on the tag of a small phone', () => {
  // Wide letters count: `marshmallow` came out at 8 px.
  for (const { board, at } of boards) for (const { words } of board) for (const word of words) assert.ok(word.length + (word.match(/[mw]/g) ?? []).length * 0.55 - (word.match(/[ijlfrt]/g) ?? []).length * 0.35 <= 11.2, `${at}: ${word} is too wide`);
});

test('boards: no group comes twice, and no word too often', () => {
  const seen = new Map<string, string>();
  const often = new Map<string, number>();
  for (const { board, at } of boards) {
    for (const { words } of board) {
      const key = [...words].sort().join();
      assert.ok(!seen.has(key), `${at}: ${key} is also in ${seen.get(key)}`);
      seen.set(key, at);
      for (const word of words) often.set(word, (often.get(word) ?? 0) + 1);
    }
  }
  for (const [word, times] of often) assert.ok(times <= 10, `${word} is on ${times} boards`);
});

test('boards: every word that fits two lines is marked, and there is one answer', () => {
  // All of them at once, for whoever writes boards.
  const wrong: string[] = [];
  for (const { board, at } of boards) {
    board.forEach(({ name, words, also }, line) => words.forEach((word, n) => board.forEach((other, k) => {
      if (k === line ? also[n]!.includes(k) : !also[n]!.includes(k) && fitsKind(word, other.name)) wrong.push(`${at}: ${word} (${name}) ${k === line ? 'is marked for its own line' : `also fits ${other.name}. Mark it ${word}>${k + 1}`}`);
    })));
    assert.ok(also(board).every((line) => line >= 0 && line < 4), `${at}: a mark names no line`);
    if (answers(board) !== 1) wrong.push(`${at}: there is more than one answer`);
  }
  assert.deepEqual(wrong, []);
});
const also = (board: Kind[]) => board.flatMap((kind) => kind.also.flat());

test('boards: fit for children', () => {
  // Bent in the word lists only because they are dull to guess letter by letter.
  const plain = new Set(['french']);
  for (const { board, at } of boards) for (const { words } of board) for (const word of words) assert.ok(!isBlocked(word) && (plain.has(word) || !isUnfit(word)), `${at}: ${word}`);
});
