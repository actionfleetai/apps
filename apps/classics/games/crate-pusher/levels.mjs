// Makes the levels, and proves them:
//   node games/crate-pusher/levels.mjs          reads levels.ts and solves every level again
//   node games/crate-pusher/levels.mjs make     draws them all anew, in about half an hour, and writes levels.ts
// A level is played backwards from its end, so a solution comes with it. The
// same dice are thrown each time: the same levels come out.
import { readFileSync, writeFileSync } from 'node:fs';
import { seeded, rngOver } from '../../kit/rules/index.ts';
import { build, read, shapeOf, solve, unwind } from './logic.ts';

const file = new URL('levels.ts', import.meta.url);
const SIGNS = 'rdlu';

/** "23r3 41u": the crate in cell 23 goes three to the right, the one in 41 one up. */
function write(pushes, cols) {
  const steps = [1, cols, -1, -cols];
  const runs = [];
  for (const [cell, way] of pushes) {
    const last = runs.at(-1);
    if (last && last.way === way && last.cell + steps[way] * last.times === cell) last.times++;
    else runs.push({ cell, way, times: 1 });
  }
  return runs.map(({ cell, way, times }) => `${cell}${SIGNS[way]}${times > 1 ? times : ''}`).join(' ');
}

// What the first levels teach, one thing each: push, walk round, turn a corner, one after another.
const BY_HAND = ['#######/#.....#/#@.x.o#/#.....#/#######', '######/#....#/#o.x.#/#.@..#/######', '######/#@...#/#.x..#/#....#/#...o#/######', '#######/#..o..#/#.x@x.#/#..o..#/#######'];

/** Each step of a set: crates, size, blocks, and about how many turns the way home should take. */
const SETS = {
  first: { seed: 11, rooms: 400, most: 4000, steps: (n) => ({ crates: n < 3 ? 1 : n < 10 ? 2 : 3, cols: [4, 5], rows: [4, 5], blocks: [1, 4], turns: 3 + Math.round(n * 0.45) }) },
  easy: { seed: 23, rooms: 250, most: 20000, steps: (n) => ({ crates: n < 5 ? 2 : 3, cols: [4, 6], rows: [5, 7], blocks: [2, 5], turns: 7 + Math.round(n * 0.45) }) },
  medium: { seed: 35, rooms: 130, most: 50000, steps: (n) => ({ crates: n < 6 ? 3 : 4, cols: [5, 6], rows: [6, 8], blocks: [3, 6], turns: 13 + Math.round(n * 0.6) }) },
  hard: { seed: 47, rooms: 60, most: 150000, steps: (n) => ({ crates: n < 8 ? 4 : 5, cols: [5, 7], rows: [7, 9], blocks: [4, 8], turns: 21 + n }) },
};

function make() {
  const sets = {};
  for (const [name, { seed, rooms, most, steps }] of Object.entries(SETS)) {
    const rng = rngOver(seeded(seed, 2, 3, 4));
    const made = [];
    if (name === 'first') {
      for (const map of BY_HAND) {
        const room = read(map);
        made.push({ map, cols: room.cols, pushes: solve(room, room.crates, room.walker, 1e6) });
      }
    }
    for (let n = 0; made.length < 16; n++) {
      const { crates, cols, rows, blocks, turns } = steps(n);
      let best = null;
      let most_ = 0;
      for (let tries = 0; tries < rooms; ) {
        const between = ([low, high]) => low + rng.below(high - low + 1);
        const room = build({ cols: between(cols), rows: between(rows), blocks: between(blocks), crates, together: rng.chance(1, 2) }, rng);
        if (!room) continue;
        tries++;
        const one = unwind(room, most, (_, count, home) => (count > turns ? 0 : count * 4 + 1 - home * 3), rng);
        if (!one) continue;
        // Small rooms where much happens are better than long walks: turns count, floor and long pushes cost.
        const floor = room.wall.filter((full) => !full).length;
        const value = 1000 - Math.abs(turns - one.turns) * 40 - floor * 2 - (one.pushes.length - one.turns) * 1.5;
        if (value > most_ && !made.some(({ map }) => shapeOf(map) === shapeOf(one.map))) [best, most_] = [one, value];
      }
      made.push({ map: best.map, cols: read(best.map).cols, pushes: best.pushes });
      console.log(name, made.length, `${best.turns} turns, ${best.pushes.length} pushes\n${best.map.replaceAll('/', '\n')}\n`);
    }
    sets[name] = made.map(({ map, cols, pushes }) => [map, write(pushes, cols)]);
  }
  const text = Object.entries(sets).map(([name, levels]) => `  ${name}: [\n${levels.map(([map, way]) => `    ['${map}', '${way}'],`).join('\n')}\n  ],`).join('\n');
  writeFileSync(file, `// Written by levels.mjs: do not change it by hand. Each level is its map, in the
// letters of \`read\` in logic.ts, and one of its shortest solutions: "23r3 41u"
// pushes the crate in cell 23 three to the right, then the one in 41 one up.
export const LEVELS = {\n${text}\n} as const;\n`);
}

if (process.argv[2] === 'make') make();
else {
  const { LEVELS } = await import(file.href);
  let wrong = 0;
  for (const [name, levels] of Object.entries(LEVELS)) {
    levels.forEach(([map, way], n) => {
      const room = read(map);
      const pushes = way.split(' ').reduce((sum, run) => sum + Number(/\d*$/.exec(run)[0] || 1), 0);
      const found = solve(room, room.crates, room.walker, 3e6);
      const same = Array.isArray(found) && found.length === pushes;
      if (!same) wrong++;
      console.log(`${name} ${n + 1}: ${room.crates.length} crates, ${way.split(' ').length} turns, ${pushes} pushes${same ? '' : `, but the search says ${Array.isArray(found) ? found.length : found}`}`);
    });
  }
  console.log(`${readFileSync(file, 'utf8').length} characters, ${wrong ? `${wrong} wrong` : 'every level can be solved, and none in fewer pushes'}`);
  process.exitCode = wrong ? 1 : 0;
}
