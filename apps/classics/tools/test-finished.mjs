// Runs the tests of the kit and of every finished game: all but those that unfinished.txt names.
//   SHARD=1/4 node tools/test-finished.mjs     a quarter of them
import { spawnSync } from 'node:child_process';
import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

process.chdir(join(import.meta.dirname, '..'));
const unfinished = new Set(readFileSync('unfinished.txt', 'utf8').split('\n').filter(Boolean));
const files = [...globSync('kit/**/*.test.ts'), ...globSync('games/*/test.ts').filter((file) => !unfinished.has(file.split('/')[1]))].sort();
const shard = process.env.SHARD ? [`--test-shard=${process.env.SHARD}`] : [];
process.exit(spawnSync(process.execPath, ['--test', ...shard, ...files], { stdio: 'inherit' }).status ?? 1);
