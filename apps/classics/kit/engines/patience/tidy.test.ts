import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf, type Card } from '../../rules/index.ts';
import { building, BUILDING, type Board } from './building.ts';
import { STOCK } from './kind.ts';
import { numbered } from './patience.ts';
import { BUILDS } from './samples.ts';
import { tidy } from './tidy.ts';

const how = building({ ...BUILDS['spider, four suits']!, columns: [[1, 0], [1, 0], [1, 0], [1, 0]] });
const cards = (names: string): Card[] => (names ? names.split(' ').map((name) => cardOf('cdhs'.indexOf(name[1]!), 'A234567890JQK'.indexOf(name[0]!))) : []);
const laid = (columns: string[], more: Partial<Board> = {}): Board => ({ ...BUILDING.lay(how, numbered(how, 1)), stock: [], columns: columns.map(cards), closed: columns.map(() => 0), ...more });

test('runs are joined in their suit rather than in another', () => {
  assert.deepEqual(tidy(BUILDING, laid(['8h', '9s', '9h', 'Kc']), 400), { from: 0, to: 2, n: 1 });
});
test('what turns up a card comes first, and a way of several steps is found', () => {
  // The queen goes on the king, then the jack that lay under it on the queen.
  const board = laid(['4c Jh Qd', '3s Kd', 'As', '9c'], { closed: [1, 1, 0, 0], stock: cards('2c 2c 2c 2c') });
  const first = tidy(BUILDING, board, 400)!;
  assert.deepEqual(first, { from: 0, to: 1, n: 1 });
  assert.deepEqual(tidy(BUILDING, BUILDING.after(board, first), 400), { from: 0, to: 1, n: 1 });
});
test('nothing better: a row is dealt, and a gap in its way is filled', () => {
  const stock = cards('2c 2c 2c 2c');
  assert.equal(tidy(BUILDING, laid(['Kc', 'Kh', 'Ks', 'Kd'], { stock }), 400), null);
  const step = tidy(BUILDING, laid(['Kc 5c', 'Kh', 'Ks', ''], { stock }), 400)!;
  assert.deepEqual(step, { from: 0, to: 3, n: 1 });
  assert.equal(BUILDING.plan!(laid(['Kc', 'Kh', 'Ks', 'Kd'], { stock }), 400)?.from, STOCK, 'the plan is then to deal it');
});
