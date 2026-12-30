import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Value } from '../../kit/rules/index.ts';
import { busy, start as begin } from '../../kit/test/trial.ts';
import { testGame, TestTable } from '../../kit/test/harness.ts';
import { game, type Move } from './rules.ts';
import { headline } from './seats.ts';
import { wordFor, wordsWith } from './words.ts';

testGame(game, import.meta.url, { longest: 900 });

const start = (options: Record<string, Value> = {}, seats = 2) => begin(game, options, { seats });
/** Adds these letters, each by whoever is to play. */
const add = (at: ReturnType<typeof start>, letters: string) => [...letters].forEach((one) => at.play({ add: one }));
const challenge: Move = { challenge: true };
const go: Move = { go: true };
/** The round goes to `loser`: whoever is to play can always lose it by a challenge. */
function lose(at: ReturnType<typeof start>, loser: number) {
  for (const one of 'zyzzyva') {
    if (at.state.letters.length > 1 && at.turn[0] === loser) break;
    at.play({ add: one });
  }
  at.play(challenge);
}

test('a word of four letters ends the round for whoever finishes it', () => {
  const at = start();
  add(at, 'gam');
  assert.equal(at.state.told, false);
  add(at, 'e');
  assert.deepEqual(at.state.end, { how: 'word', loser: 1, word: 'game', letters: 'game', by: -1 });
  assert.deepEqual(at.state.lost, [0, 1]);
  assert.equal(at.over, null);
});

test('three letters are harmless, unless they count', () => {
  const at = start();
  add(at, 'catt');
  assert.equal(at.state.told, false);
  const three = start({ shortest: 3 });
  add(three, 'cat');
  assert.equal(three.state.end?.word, 'cat');
  const five = start({ shortest: 5 });
  add(five, 'game');
  assert.equal(five.state.told, false);
  add(five, 's');
  assert.equal(five.state.end?.word, 'games');
});

test('a challenge that is answered with a word costs the challenger', () => {
  const at = start();
  add(at, 'gho');
  at.play(challenge);
  assert.deepEqual(at.state.end, { how: 'named', loser: 1, word: 'ghost', letters: 'gho', by: 1 });
});

test('a challenge that finds a bluff costs whoever added the last letter', () => {
  const at = start({}, 3);
  add(at, 'gzq');
  assert.deepEqual(at.turn, [0]);
  at.play(challenge);
  assert.deepEqual(at.state.end, { how: 'none', loser: 2, word: '', letters: 'gzq', by: 0 });
});

test('a word that is named must be long enough to count', () => {
  for (const [shortest, how] of [[4, 'named'], [5, 'none']] as const) {
    const at = start({ shortest });
    add(at, 'cwm');
    at.play(challenge);
    assert.equal(at.state.end?.how, how, 'CWMS has four letters, and nothing longer begins so');
  }
});

test('what is told of a round is true, also where only words too short to count go on', () => {
  const told = (options: Record<string, Value>, letters: string, ...then: Move[]) => {
    const at = start(options);
    add(at, letters);
    then.forEach((move) => at.play(move));
    return headline(at.state);
  };
  assert.equal(told({}, 'game'), 'GAME is a word');
  assert.equal(told({}, 'gho', challenge), 'GHOST begins with GHO');
  assert.equal(told({}, 'gzqx', challenge), 'No word goes on from GZQX');
  assert.equal(told({}, 'nt', challenge), 'No word of 4 letters or more goes on from NT', 'there is NTH');
  assert.equal(told({ shortest: 5 }, 'cwm', challenge), 'No word of 5 letters or more goes on from CWM', 'there is CWMS');
  assert.equal(told({ front: true }, 'gzqx', challenge), 'No word has GZQX in it');
  assert.equal(told({ front: true }, 'hos', { add: 'g', front: true }, challenge), 'GHOST has GHOS in it');
});

test('no challenge before two letters', () => {
  const at = start();
  assert.match(at.refused(challenge), /two letters/);
  add(at, 'x');
  assert.match(at.refused(challenge), /two letters/);
  add(at, 'x');
  at.play(challenge);
});

test('a letter goes in front only in Superghost', () => {
  const at = start();
  add(at, 'o');
  assert.match(at.refused({ add: 'h', front: true }), /at the end/);
  const both = start({ front: true });
  assert.match(both.refused({ add: 'h', front: true }), /at the end/, 'the first letter has no front');
  assert.equal(both.moves().length, 26);
  add(both, 'o');
  assert.equal(both.moves().length, 52);
  both.play({ add: 'h', front: true });
  assert.equal(both.state.letters, 'ho');
  add(both, 's');
  both.play({ add: 'g', front: true });
  assert.equal(both.state.told, false);
  add(both, 't');
  assert.equal(both.state.end?.word, 'ghost');
});

test('Superghost: a word with the letters anywhere in it answers a challenge', () => {
  const at = start({ front: true });
  add(at, 'rrh');
  at.play(challenge);
  assert.equal(at.state.end?.how, 'named');
  assert.ok(at.state.end!.word.includes('rrh'));
  const plain = start();
  add(plain, 'rrh');
  plain.play(challenge);
  assert.equal(plain.state.end?.how, 'none');
});

test('easy words: a rare word does not end a round, and still answers a challenge', () => {
  const full = start();
  add(full, 'plat');
  assert.equal(full.state.end?.word, 'plat');
  const at = start({ words: 'common' });
  add(at, 'plat');
  assert.equal(at.state.told, false);
  add(at, 'e');
  assert.equal(at.state.end?.word, 'plate');
  const rare = start({ words: 'common' });
  add(rare, 'zyz');
  rare.play(challenge);
  assert.equal(rare.state.end?.word, 'zyzzyva');
});

test('fifteen letters: nothing is left but a challenge', () => {
  const at = start();
  add(at, 'qqqqqqqqqqqqqqq');
  assert.deepEqual(at.moves(), [challenge]);
  assert.match(at.refused({ add: 'q' }), /longer/);
  at.play(challenge);
  assert.equal(at.state.end?.loser, 0);
});

test('between rounds anyone may go on, and whoever lost begins', () => {
  const at = start({}, 3);
  add(at, 'gam');
  add(at, 'e');
  assert.deepEqual(at.turn, [0, 1, 2]);
  assert.match(at.refused({ add: 'a' }), /over/);
  at.play(go, 2);
  assert.deepEqual([at.turn, at.state.letters, at.state.round], [[0], '', 2]);
  assert.equal(at.state.end?.word, 'game', 'the last word can still be read');
  at.refused(go);
});

test('out with all the letters: the next in begins, and a ghost has no more turns', () => {
  const at = start({ lives: 3 }, 3);
  for (let n = 0; n < 3; n++) {
    lose(at, 1);
    if (n < 2) at.play(go, 0);
  }
  assert.deepEqual(at.state.lost, [0, 3, 0]);
  assert.equal(at.over, null);
  assert.equal(at.notes.at(-1)?.kind, 'bust');
  assert.equal(at.turn.length, 3, 'a ghost may still go on to the next round');
  at.play(go, 1);
  assert.deepEqual(at.turn, [2]);
  add(at, 'c');
  assert.deepEqual(at.turn, [0]);
  add(at, 'a');
  assert.deepEqual(at.turn, [2]);
});

test('the last player left wins, by each number of letters', () => {
  for (const [lives, reason] of [[5, 'The other side spelled GHOST'], [3, 'The other side spelled BOO'], [1, 'The other side lost a round']] as const) {
    const at = start({ lives });
    for (let n = 0; n < lives; n++) {
      if (n) at.play(go, 0);
      lose(at, 1);
    }
    assert.deepEqual(at.over, { winners: [0], reason });
    assert.deepEqual(at.turn, []);
  }
  const many = start({ lives: 1 }, 3);
  lose(many, 0);
  many.play(go, 1);
  lose(many, 2);
  assert.deepEqual(many.over, { winners: [1], reason: 'Everyone else lost a round' });
});

test('what is not a move is refused', () => {
  const at = start({ front: true });
  add(at, 'ca');
  for (const junk of [null, 'a', 7, [], {}, { add: 'A' }, { add: 'ab' }, { add: '' }, { add: 5 }, { add: 'a', front: false }, { add: 'a', front: 1 }, { add: 'a', challenge: true }, { challenge: false }, { challenge: true, front: true }, { front: true }, go]) at.refused(junk as never);
});

test('the list of moves tells what happened', () => {
  const at = start({ front: true });
  add(at, 'ho');
  assert.equal(game.say(at.state, 0, { add: 'w', front: true }), 'WHO');
  add(at, 'm');
  assert.equal(game.say(at.state, 1, { add: 'e' }), 'HOME, a word');
  assert.equal(game.say(at.state, 1, challenge), 'Challenge: HOME');
});

test('words: by beginning, by any part, each once, the best known named first', () => {
  assert.ok(wordsWith(4, 'ghos', false, 4).every((word) => word.startsWith('ghos')));
  assert.deepEqual(wordsWith(3, 'ghost', false, 4).filter((word) => word === 'ghost'), [], 'the letters themselves are no answer');
  const both = wordsWith(4, 'an', true, 4);
  assert.equal(new Set(both).size, both.length);
  assert.ok(both.includes('banana'));
  assert.equal(wordFor('hous', false, 4), 'house');
  assert.equal(wordFor('zzz', true, 4), null);
});

test('hard never challenges a word that is there, nor lets a bluff pass', () => {
  for (const front of [false, true]) {
    for (const letters of ['gho', 'pla', 'qo', 'zyz', 'gzq', 'thx', 'vvk']) {
      const at = start({ front });
      add(at, letters);
      const move = game.bot(at.state, { seat: at.turn[0]!, level: 3, options: at.options as never, moves: at.moves(), rng: at.ctx().rng })!;
      assert.equal(move.challenge === true, wordFor(letters, front, 4) === null, `${letters}, front ${front}`);
    }
  }
});

test('hard sees the end coming: it leaves no way out where there is none', () => {
  // After LLA only MA goes on. With two players that M is safe and the A is not.
  const at = start();
  add(at, 'lla');
  assert.deepEqual(game.bot(at.state, { seat: 1, level: 3, options: at.options as never, moves: null, rng: at.ctx().rng }), { add: 'm' });
});

test('a harder computer player wins more', () => {
  const rounds = (better: 1 | 2 | 3, worse: 1 | 2 | 3, options: Record<string, Value>) => {
    let won = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const at = begin(game, { lives: 3, ...options }, { seats: 2, seed });
      while (!at.over) at.play(at.state.told ? go : game.bot(at.state, { seat: at.turn[0]!, level: at.turn[0] === seed % 2 ? better : worse, options: at.options as never, moves: null, rng: at.ctx().rng })!, at.turn[0]);
      if (at.over.winners[0] === seed % 2) won++;
    }
    return won;
  };
  for (const options of [{}, { front: true }, { words: 'common' }] as Record<string, Value>[]) {
    const said = [rounds(2, 1, options), rounds(3, 2, options)];
    assert.ok(said.every((won) => won >= 15), `${JSON.stringify(options)}: ${said} of 24`);
  }
});

test('the first call, which unpacks the words, is in time', () => {
  const from = busy();
  const at = start({ front: true }, 6);
  add(at, 'er');
  game.bot(at.state, { seat: 2, level: 3, options: at.options as never, moves: null, rng: at.ctx().rng });
  assert.ok(busy() - from < 400);
});

test('at a table: a round, on to the next, and the losing letter taken back', () => {
  const table = new TestTable(game);
  assert.ok(table.send(1, 'open', { options: {}, seats: 2 }).ok);
  assert.ok(table.send(2, 'sit').ok);
  const letters = (text: string) => [...text].forEach((one, n) => assert.ok(table.send(1 + (n % 2), 'move', { move: { add: one } }).ok));
  letters('game');
  assert.ok(table.send(2, 'undo').ok);
  assert.ok(table.send(1, 'undo').ok);
  assert.equal((table.view(1).game as { letters: string }).letters, 'gam');
  assert.ok(table.send(2, 'move', { move: challenge }).ok);
  assert.ok(table.send(1, 'move', { move: go }).ok, 'also whoever won the round may go on');
  assert.deepEqual(table.view(1).turn, [1]);
});
