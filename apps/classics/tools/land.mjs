// Lands games on an Actionfleet, each as an App of its own, and launches them.
// It works as whoever `af` is signed in as.
//   node tools/land.mjs [--note="What changed"] [chess …]     every game, if none is named
//   node tools/land.mjs chess@3    this takes in Version 3, landed from another folder.
//                                  Refused if somebody has landed a newer one since.
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { buildGame, games, home } from './build.mjs';

const run = promisify(execFile);
/** The host now and then never answers a landing. Three minutes are plenty for one that goes well. */
const LONGEST = 180_000;
const signedIn = async (...args) => (await run(process.env.AF_BIN ?? 'af', args, { maxBuffer: 1 << 24, timeout: LONGEST })).stdout.trim();

/** Builds a game, adds its App if there is none, lands the Version and launches it. */
export async function landGame(id, { af = signedIn, note = '', from = '' } = {}) {
  const info = JSON.parse(await readFile(join(home, 'games', id, 'game.json'), 'utf8'));
  const out = await buildGame(id);
  try {
    await af('app', id, info.title);
  } catch (error) {
    if (!/taken|exists|already/i.test(`${error.stderr}${error.stdout}`)) throw error;
  }
  return af('land', id, out, '--rules', 'rules.js', '--launch', ...(note ? ['--note', note] : []), ...(from ? ['--from', from] : []));
}

if (process.argv[1] === import.meta.filename) {
  const note = process.argv.find((one) => one.startsWith('--note='))?.slice(7);
  const asked = process.argv.slice(2).filter((one) => !one.startsWith('--'));
  const queue = asked.length ? asked : await games();
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      while (queue.length) {
        const [id, from] = queue.shift().split('@');
        try {
          // Once more if it was cut off. Should the first have arrived after all, the host refuses the second: it is not based on the newest.
          const land = () => landGame(id, { note, from });
          console.log(`${id}: ${await land().catch((error) => (error.killed ? land() : Promise.reject(error)))}`);
        } catch (error) {
          process.exitCode = 1;
          console.log(`${id}: NOT LANDED. ${error.stderr || error.message}`);
        }
      }
    }),
  );
}
