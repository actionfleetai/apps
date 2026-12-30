import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { importsOf, partOf } from './imports.ts';

const home = join(import.meta.dirname, '../..');
/** What each part may import, besides itself. */
const MAY: [part: RegExp, may: RegExp][] = [
  [/^games\//, /^kit\//],
  [/^kit\/engines\//, /^kit\/(rules|web|words)$/],
  [/^kit\/web$/, /^kit\/rules$/],
  [/^kit\/test$/, /^kit\/(rules|web)$/],
];

test('imports go one way: games, engines, then the rest of the kit', () => {
  const files = ['kit', 'games'].flatMap((folder) => readdirSync(join(home, folder), { recursive: true, encoding: 'utf8' }).map((file) => join(home, folder, file)));
  const code = files.filter((file) => /\.tsx?$/.test(file));
  assert.ok(code.length > 30);
  const wrong = [];
  for (const file of code) {
    const part = partOf(file);
    const may = MAY.find(([one]) => one.test(part))?.[1];
    // A test may use the harness, wherever it is.
    for (const one of importsOf(file)) if (partOf(one.file) !== part && !may?.test(partOf(one.file)) && !(file.endsWith('.test.ts') && partOf(one.file) === 'kit/test')) wrong.push(`${file.slice(home.length + 1)} imports ${one.file.slice(home.length + 1)}`);
  }
  assert.deepEqual(wrong, []);
});
