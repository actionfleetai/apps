import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FULL, start, testGame, TestTable } from '../../kit/test/harness.ts';
import { rngOver, seeded } from '../../kit/rules/index.ts';
import { game, leftOn, type Action, type Sheet } from './rules.ts';
import { Lines, matches, plan } from './sheet.ts';

testGame(game, import.meta.url, { longest: 1200 });

/** A game whose sheet says this: a dot is a struck digit, and a space is nothing. */
function sheet(rows: string, options: Record<string, string | number | boolean> = {}, seats = 1) {
  const at = start(game, { size: 5, ...options }, { seats });
  for (const board of at.state.boards) board.cells = [...rows.replaceAll(' ', '')].map((one) => (one === '.' ? -5 : Number(one)));
  return at;
}
const board = (at: { state: { boards: Sheet[] } }, seat = 0): Sheet => at.state.boards[seat]!;
const pairs = (at: { moves(seat?: number): Action[] }): string[] => at.moves().flatMap((one) => (one.do === 'strike' ? [`${one.a}-${one.b}`] : []));
const does = (at: { moves(seat?: number): Action[] }, what: Action['do']): boolean => at.moves().some((one) => one.do === what);

// ---------- pairs ----------

test('the classic start is 1 to 19 without 10, digit by digit', () => {
  assert.equal(board(start(game, {}, { seats: 1 })).cells.join(''), '123456789111213141516171819');
});

test('equal digits go together, and those that make ten', () => {
  assert.deepEqual(pairs(sheet('55 82 7')), ['0-1', '2-3']);
  assert.deepEqual(pairs(sheet('46 19 3')), ['0-1', '2-3']);
  assert.deepEqual(pairs(sheet('12 34 7')), [], 'three and seven have a four between them');
  assert.ok(matches(5, 5) && matches(1, 9) && !matches(1, 1 + 9) && !matches(4, 5));
});

test('only struck digits may lie between', () => {
  assert.deepEqual(pairs(sheet('7..3 1')), ['0-3']);
  assert.deepEqual(pairs(sheet('7.13 5')), []);
});

test('the line runs on from the end of a row to the next, past struck rows too', () => {
  assert.deepEqual(pairs(sheet('12344 63581')), ['3-4', '4-5']);
  assert.deepEqual(pairs(sheet('1235. ..... ..5 87')), ['3-12']);
  assert.deepEqual(pairs(sheet('12347 65881')), ['7-8'], 'the end of the sheet does not lead back to its start');
});

test('down a column, over struck digits and to a short last row', () => {
  assert.deepEqual(pairs(sheet('13245 34189')), []);
  assert.deepEqual(pairs(sheet('17245 4318')), ['1-6']);
  assert.deepEqual(pairs(sheet('17245 .8... .3')), [], 'an eight is in the way');
  assert.deepEqual(pairs(sheet('17245 ..... .3')), ['1-11']);
});

test('two that see each other twice are one pair', () => {
  // Along the writing and down the column at once.
  assert.deepEqual(pairs(sheet('12345 .....  ....5')), ['4-14']);
  assert.deepEqual(pairs(sheet('....5 ....5')), ['4-9']);
});

test('corner to corner only if asked, both ways, over struck digits, and not round the side', () => {
  const slant = (rows: string) => {
    const without = pairs(sheet(rows));
    return pairs(sheet(rows, { diagonals: true })).filter((one) => !without.includes(one));
  };
  assert.deepEqual(slant('71254 23418'), ['0-6']);
  assert.deepEqual(slant('12745 43189'), ['2-6']);
  assert.deepEqual(slant('7.... 4.... 1.3..'), ['0-12']);
  assert.deepEqual(slant('7.... 43... 1.4..'), ['0-6']);
  assert.deepEqual(slant('21213 46564 7'), [], 'below the last digit of a row, there is nothing to the right');
  assert.deepEqual(slant('71213 46564 8'), [], 'nor to the left of the first');
});

/** The rule once more, slowly and by its words. */
function slowly(cells: number[], cols: number, diagonals: boolean): string[] {
  const found: string[] = [];
  for (let b = 1; b < cells.length; b++) {
    for (let a = 0; a < b; a++) {
      if (cells[a]! < 0 || cells[b]! < 0 || !(cells[a] === cells[b] || cells[a]! + cells[b]! === 10)) continue;
      const [down, over] = [Math.floor(b / cols) - Math.floor(a / cols), (b % cols) - (a % cols)];
      const free = (step: number) => { for (let at = a + step; at < b; at += step) if (cells[at]! > 0) return false; return true; };
      if (free(1) || (over === 0 && free(cols)) || (diagonals && down > 0 && Math.abs(over) === down && free(cols + Math.sign(over)))) found.push(`${a}-${b}`);
    }
  }
  return found.sort();
}
test('the quick way finds the pairs that the slow way finds, all through a game', () => {
  const rng = rngOver(seeded(1, 2, 3, 4));
  for (let k = 0; k < (FULL ? 60 : 12); k++) {
    const at = start(game, { size: [5, 7, 9][k % 3]!, diagonals: k % 2 === 0, start: 'random' }, { seats: 1, seed: k + 1 });
    for (let n = 0; n < 90 && !at.over; n++) {
      const { cells, cols, diagonals } = board(at);
      assert.deepEqual([...pairs(at)].sort(), slowly(cells, cols, diagonals));
      const strike = at.moves().filter((one: Action) => one.do === 'strike');
      at.play(strike.length ? rng.pick(strike) : at.moves()[0]!);
    }
  }
});
test('struck one after another, the lines stay what they would be from the start', () => {
  const rng = rngOver(seeded(5, 2, 3, 4));
  for (let k = 0; k < 20; k++) {
    const lines = new Lines(Array.from({ length: 80 }, () => rng.roll(9)), 9, k % 2 === 0);
    for (let pair = lines.any(rng); pair; pair = lines.any(rng)) {
      lines.strike(pair);
      assert.deepEqual(lines.pairs(), new Lines(lines.digits, 9, k % 2 === 0).pairs());
    }
    assert.equal(lines.left, lines.digits.filter(Boolean).length);
  }
});

// ---------- playing ----------

test('only pairs are struck, and the first written comes first', () => {
  const at = sheet('55 82 7');
  for (const [a, b] of [[1, 0], [0, 2], [2, 4], [0, 0], [-1, 1], [0, 9], [0.5, 1]] as const) at.refused({ do: 'strike', a, b });
  at.refused({ do: 'jump' } as never);
  at.play({ do: 'strike', a: 0, b: 1 });
  assert.deepEqual(board(at).cells, [-5, -5, 8, 2, 7]);
  assert.deepEqual(at.notes.at(-1)!.data, { a: 0, b: 1 });
  at.refused({ do: 'strike', a: 0, b: 1 });
});

test('writing again copies what is left, in order, right after the last digit', () => {
  const at = sheet('1.35. 7');
  at.play({ do: 'write' });
  assert.deepEqual(board(at).cells, [1, -5, 3, 5, -5, 7, 1, 3, 5, 7]);
  assert.deepEqual(board(at).from, [0, 6]);
  assert.deepEqual(at.notes.at(-1), { kind: 'deal', data: { from: 6 } });
});

test('writing again is allowed with pairs left; stopping is not', () => {
  const at = sheet('5512 3');
  assert.ok(does(at, 'write'));
  assert.ok(!does(at, 'stop'));
  at.refused({ do: 'stop' });
  at.play({ do: 'write' });
  assert.equal(leftOn(board(at)), 10);
});

test('so many writings and no more', () => {
  for (const most of [3, 5]) {
    const at = sheet('12', { writes: most });
    for (let n = 0; n < most; n++) {
      board(at).cells = [1, 2];
      at.play({ do: 'write' });
    }
    board(at).cells = [1, 2];
    assert.deepEqual(at.moves(), [{ do: 'stop' }]);
    at.refused({ do: 'write' });
  }
});

test('the sheet is fifty rows long', () => {
  const at = sheet('12');
  board(at).cells = Array.from({ length: 248 }, (_, n) => (n < 247 ? -5 : 1));
  assert.ok(does(at, 'write'));
  board(at).cells.push(-5, 2);
  assert.deepEqual(at.moves(), [{ do: 'stop' }]);
  at.refused({ do: 'write' });
});

test('a row that is struck out is told, but not on a slant, and not one still being written', () => {
  const told = (rows: string, options = {}) => {
    const at = sheet(rows, options);
    at.play(at.moves()[0]!);
    return at.notes.filter((note) => note.kind === 'score').map((note) => note.data);
  };
  assert.deepEqual(told('..55. 12'), [{ rows: [0] }]);
  assert.deepEqual(told('....5 5.... 1'), [{ rows: [0, 1] }]);
  assert.deepEqual(told('..55. 12', { diagonals: true }), []);
  assert.deepEqual(told('12345 .55'), []);
});

// ---------- the end ----------

test('it is over when nothing is left: the writings are the score', () => {
  const at = sheet('5');
  at.play({ do: 'write' }).play({ do: 'strike', a: 0, b: 1 });
  assert.deepEqual(at.over, { winners: [0], reason: 'Cleared, written again once', scores: [1] });
});

test('the result says how often it was written again', () => {
  const said = (times: number) => {
    const at = sheet('55');
    for (let n = 0; n < times; n++) {
      at.state.boards[0]!.cells = [5, 5];
      at.play({ do: 'write' });
    }
    at.state.boards[0]!.cells = [5, 5];
    return at.play({ do: 'strike', a: 0, b: 1 }).over?.reason;
  };
  assert.equal(said(0), 'Cleared without writing again');
  assert.equal(said(2), 'Cleared, written again twice');
  assert.equal(said(3), 'Cleared, written again 3 times');
});

test('it is over when the player stops: each digit left counts a hundred', () => {
  const at = sheet('12', { writes: 3 });
  at.play({ do: 'stop' });
  assert.deepEqual(at.over, { winners: [], reason: '2 digits left', scores: [200] });
  assert.equal(game.turn(at.state).length, 0);
});

test('with no pair left it is not over yet: the last strike can still be taken back', () => {
  const table = new TestTable(game);
  assert.ok(table.send(1, 'open', { seats: 1, options: { writes: 3 } }).ok);
  for (;;) {
    const strike = table.view(1).moves!.find((one: Action) => one.do !== 'stop');
    if (!strike) break;
    assert.ok(table.send(1, 'move', { move: strike }).ok);
  }
  assert.deepEqual(table.view(1).moves, [{ do: 'stop' }]);
  assert.equal(table.view(1).phase, 'play');
  assert.ok(table.view(1).may.undo);
  assert.ok(table.send(1, 'undo').ok);
  assert.ok(table.view(1).moves!.length > 0);
});

test('a race: the same digits, sheets of their own, and the lowest wins, not the first', () => {
  const at = start(game, { start: 'random', size: 5 }, { seats: 3 });
  assert.deepEqual(board(at, 0), board(at, 2));
  for (const [seat, rows] of ['5', '12', '46'].entries()) board(at, seat).cells = [...rows].map(Number);
  at.play({ do: 'write' }, 0);
  assert.deepEqual(at.notes.at(-1)!.only, [0]);
  assert.equal(game.say(at.state, 0, { do: 'write' }), '');
  at.play({ do: 'strike', a: 0, b: 1 }, 0);
  assert.equal(at.over, null);
  assert.deepEqual(at.turn, [1, 2]);
  at.play({ do: 'stop' }, 1);
  at.play({ do: 'strike', a: 0, b: 1 }, 2);
  assert.deepEqual(at.over, { winners: [2], reason: 'Everyone has finished', scores: [1, 200, 0] });
});

test('a race that nobody clears still has a winner', () => {
  const at = start(game, {}, { seats: 2 });
  for (const [seat, rows] of ['12', '1243'].entries()) board(at, seat).cells = [...rows].map(Number);
  at.play({ do: 'stop' }, 0).play({ do: 'stop' }, 1);
  assert.deepEqual(at.over, { winners: [0], reason: 'Nobody cleared the sheet, and the lowest score wins', scores: [200, 400] });
});

/** Two in a race who have written again so many times, the first with one pair to go and the second with these digits. */
function racing(wrote: [number, number], rival: string) {
  const at = start(game, {}, { seats: 2 });
  for (const [seat, times] of wrote.entries()) {
    board(at, seat).from = Array.from({ length: times + 1 }, () => 0);
    board(at, seat).cells = [...(seat ? rival : '46')].map(Number);
  }
  return at;
}
const last = { do: 'strike', a: 0, b: 1 } as const;

test('a race is over once a rival has written as often as the winner, and of equals the first wins', () => {
  assert.deepEqual(racing([2, 2], '55').play(last, 0).over, { winners: [0], reason: 'Nobody else can do better', scores: [2, 202] });
  assert.deepEqual(racing([2, 3], '55').play(last, 0).over?.winners, [0]);
});

test('a rival who has written less often plays on, until the lead is safe or lost', () => {
  const at = racing([2, 1], '5512').play(last, 0);
  assert.equal(at.over, null);
  assert.deepEqual(at.turn, [1]);
  at.play({ do: 'write' }, 1);
  assert.deepEqual(at.over, { winners: [0], reason: 'Nobody else can do better', scores: [2, 802] });
  assert.deepEqual(racing([2, 1], '55').play(last, 0).play(last, 1).over, { winners: [1], reason: 'Everyone has finished', scores: [2, 1] });
});

test('one who stops with digits left ends the race for nobody else', () => {
  const at = racing([4, 0], '12').play({ do: 'stop' }, 1);
  assert.equal(at.over, null);
  assert.deepEqual(at.turn, [0]);
  assert.deepEqual(at.play(last, 0).over?.winners, [0]);
});

test('whoever is done does not wait long for a computer player', () => {
  // The most there can be to wait for: the player is done before the other has begun.
  for (const end of ['clears', 'stops']) {
    for (let seed = 1; seed <= (FULL ? 60 : 12); seed++) {
      const at = start(game, { start: 'random' }, { seats: 2, seed });
      const { rng } = at.ctx();
      board(at).from = Array.from({ length: 7 }, () => 0);
      board(at).cells = end === 'clears' ? [4, 6] : [1, 2];
      at.play(end === 'clears' ? last : { do: 'stop' }, 0);
      let wait = 0;
      while (!at.over) {
        wait += Math.max(50, game.pace!(at.state, 1, 1));
        at.play(game.bot(at.view(1), { seat: 1, level: 1, options: at.options as never, moves: at.moves(1), rng })!, 1);
      }
      assert.ok(wait < 30_000, `${end} ${seed}: ${wait} ms`);
    }
  }
});

test('who clears the sheet beats who does not, however often it was written again', () => {
  const at = start(game, {}, { seats: 2 });
  for (let n = 0; n < 30; n++) {
    board(at, 0).cells = [1, 2];
    at.play({ do: 'write' }, 0);
  }
  board(at, 0).cells = [4, 6];
  board(at, 1).cells = [1, 2];
  at.play({ do: 'strike', a: 0, b: 1 }, 0).play({ do: 'stop' }, 1);
  assert.deepEqual(at.over, { winners: [0], reason: 'Everyone has finished', scores: [30, 200] });
});

test('together: one sheet, and everyone wins', () => {
  const at = start(game, { way: 'together' }, { seats: 2 });
  assert.equal(at.state.boards.length, 1);
  board(at).cells = [4, 6];
  assert.equal(game.say(at.state, 1, { do: 'strike', a: 0, b: 1 }), '4 and 6');
  at.play({ do: 'strike', a: 0, b: 1 }, 1);
  assert.deepEqual(at.over?.winners, [0, 1]);
});

// ---------- starts, hints and computer players ----------

test('every start can be cleared with three writings, with any options', () => {
  const rng = rngOver(seeded(9, 2, 3, 4));
  for (const size of [5, 7, 9]) {
    for (const diagonals of [false, true]) {
      for (const from of ['classic', 'random']) {
        for (let seed = 1; seed <= (from === 'classic' ? 1 : FULL ? 25 : 4); seed++) {
          const { cells } = board(start(game, { size, diagonals, start: from }, { seats: 1, seed }));
          if (from === 'random') assert.equal(cells.length, size * 4);
          const found = plan(cells, size, diagonals, 3, size * 50, { tries: 1500, keep: 40 }, rng);
          assert.equal(found.left, 0, `${from} ${size} ${diagonals} ${seed}`);
        }
      }
    }
  }
});

test('a start is made in time', () => {
  for (const size of [5, 7, 9]) {
    const from = process.cpuUsage().user;
    for (let seed = 1; seed <= 20; seed++) start(game, { size, start: 'random' }, { seats: 1, seed });
    const each = (process.cpuUsage().user - from) / 20_000;
    assert.ok(each < 125, `${size} wide takes ${Math.round(each)} ms`);
  }
});

test('a hint comes in time on a sheet played without a plan', () => {
  // Long sheets with many digits left take the longest, most of all when the first way was left.
  let [worst, tried] = [0, 0];
  for (const seed of [1, 2]) {
    const at = start(game, {}, { seats: 1, seed });
    const { rng } = at.ctx();
    while (!at.over && board(at).cells.length < 170) {
      const strike = at.moves().filter((one: Action) => one.do === 'strike');
      if (board(at).cells.length > 45 && tried++ % 5 === 0) {
        const ask = { seat: 0, level: 3 as const, options: at.options as never, moves: at.moves(), rng };
        // The better of two: other work on the machine is not the game's.
        const times = [0, 1].map(() => {
          const from = process.cpuUsage().user;
          game.bot(at.view(0), ask);
          return (process.cpuUsage().user - from) / 1000;
        });
        worst = Math.max(worst, Math.min(...times));
      }
      at.play(strike.length ? rng.pick(strike) : at.moves()[0]!);
    }
  }
  assert.ok(worst < 240, `${Math.round(worst)} ms`);
});

const alone = (level: 1 | 2 | 3, options: object, seed: number): number => {
  const at = start(game, options as never, { seats: 1, seed });
  const { rng } = at.ctx();
  for (let n = 0; n < 1000 && !at.over; n++) at.play(game.bot(at.view(0), { seat: 0, level, options: at.options as never, moves: at.moves(), rng })!);
  return at.over!.scores![0]!;
};
test('hard clears the sheet, and each level does better than the one below', () => {
  const mean = (level: 1 | 2 | 3) => {
    const all = Array.from({ length: FULL ? 20 : 6 }, (_, k) => alone(level, k % 2 ? { start: 'random' } : {}, k + 1));
    if (level === 3) for (const score of all) assert.ok(score <= 5, `hard was left with ${score}`);
    return all.reduce((sum, one) => sum + one, 0) / all.length;
  };
  const [easy, medium, hard] = [mean(1), mean(2), mean(3)];
  assert.ok(easy > medium && medium > hard, `${easy} ${medium} ${hard}`);
});

test('following every hint clears a sheet with three writings', () => {
  for (const options of [{ writes: 3 }, { writes: 3, start: 'random' }, { writes: 3, start: 'random', diagonals: true }, { writes: 3, start: 'random', size: 5 }]) assert.ok(alone(3, options, 4) <= 3, JSON.stringify(options));
});

test('the puzzle of the day is the same for everyone', () => {
  const boards = [1, 2].map((who) => {
    const table = new TestTable(game);
    assert.ok(table.send(who, 'open', { day: '2026-12-25', options: game.daily!.options }).ok);
    return table.view(who).game.board;
  });
  assert.deepEqual(boards[0], boards[1]);
});
