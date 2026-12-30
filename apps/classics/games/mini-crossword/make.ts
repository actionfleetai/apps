// Makes the grids in grids.ts: `node games/mini-crossword/make.ts`. It takes a
// few minutes, and the same seed makes the same grids. Every square is in a word
// across and in one down, every word has at least three letters and a clue of its
// own, and no clue in a grid gives away another of its words.
import { writeFileSync } from 'node:fs';
import { rngOver, seededBy, type Rng } from '../../kit/rules/index.ts';
import { CLUES } from '../../kit/words/index.ts';
import { slotsOf } from './grid.ts';

/** How many grids of each size, how many black squares at most, how often one word may be used in that size, and how many more tries a pattern gets for each grid it gave. */
const WANTED: Record<number, { grids: number; black: number; often: number; keen: number }> = {
  5: { grids: 200, black: 8, often: 7, keen: 1 },
  6: { grids: 130, black: 12, often: 6, keen: 1 },
  7: { grids: 150, black: 17, often: 12, keen: 5 },
};
/** Two grids of a size share no more words than this. */
const SHARED = 2;
/** Tries before a grid is given up. */
const PATIENCE = 1500;
/** A pattern is left alone after so many tries in vain. */
const GIVE_UP = 24;
/** Good words, but dull or odd to meet in a grid that anyone may play. */
const LEFT_OUT = new Set('ado age ago aye coy cox cob cod cog die died dead dying ebb era ere gin god gnu gun guns her him his huh irk nab nil nit nod oaf ode opt orb pep per pew ply rue sin thy tis urn vat vie wed wee wry yap yay yen yep ails axe hem hew hoe hoes imp ire kill kills lop mew mob pub rum rob sag sue swore swears'.split(' '));

const words = new Map<number, string[]>();
for (const word of Object.keys(CLUES)) if (!LEFT_OUT.has(word)) words.set(word.length, [...(words.get(word.length) ?? []), word]);

// ---------- the pattern ----------

/** Rows of a size that have no word shorter than three. */
function rowsOf(size: number): string[] {
  const all = Array.from({ length: 2 ** size }, (_, n) => [...n.toString(2).padStart(size, '0')].map((bit) => (bit === '1' ? '#' : '.')).join(''));
  return all.filter((row) => row.includes('.') && row.split('#').every((run) => !run || run.length >= 3));
}
/** Every pattern that is the same turned half round and whose words all have three letters or more. */
function patternsOf(size: number, black: number): string[] {
  const rows = rowsOf(size);
  const turned = (row: string) => [...row].reverse().join('');
  const found: string[] = [];
  const half = Math.ceil(size / 2);
  const grow = (top: string[]): void => {
    if (top.length < half) {
      for (const row of rows) if (size % 2 === 0 || top.length < half - 1 || row === turned(row)) grow([...top, row]);
      return;
    }
    const grid = [...top, ...top.slice(0, size - half).reverse().map(turned)];
    const columns = grid.map((_, x) => grid.map((row) => row[x]).join(''));
    const text = grid.join('');
    if (text.split('#').length - 1 <= black && columns.every((column) => rows.includes(column)) && whole(text, size)) found.push(text);
  };
  grow([]);
  return found;
}
function whole(text: string, size: number): boolean {
  const seen = new Set<number>();
  const go = (at: number, x: number): void => {
    if (at < 0 || at >= text.length || x < 0 || x >= size || text[at] === '#' || seen.has(at)) return;
    seen.add(at);
    go(at - size, x);
    go(at + size, x);
    go(at - 1, x - 1);
    go(at + 1, x + 1);
  };
  const first = text.indexOf('.');
  go(first, first % size);
  return seen.size === [...text].filter((one) => one === '.').length;
}

// ---------- the words ----------

/** For each length, place and letter: which words have it there, as bits. */
const having = new Map<number, Uint32Array[][]>();
for (const [length, list] of words) {
  const wide = Math.ceil(list.length / 32);
  const table = Array.from({ length }, () => Array.from({ length: 26 }, () => new Uint32Array(wide)));
  list.forEach((word, n) => [...word].forEach((letter, at) => (table[at]![letter.charCodeAt(0) - 97]![n >> 5]! |= 1 << (n & 31))));
  having.set(length, table);
}
const every = (length: number): Uint32Array => {
  const count = words.get(length)!.length;
  return Uint32Array.from({ length: Math.ceil(count / 32) }, (_, n) => ((n + 1) * 32 <= count ? 0xffffffff : 2 ** (count % 32) - 1));
};
const bitsIn = (set: Uint32Array): number[] => [...set].flatMap((bits, n) => Array.from({ length: 32 }, (_, k) => k).flatMap((k) => ((bits >>> k) & 1 ? [n * 32 + k] : [])));
const count = (set: Uint32Array): number => {
  let sum = 0;
  for (let bits of set) for (; bits; bits &= bits - 1) sum++;
  return sum;
};

function fill(pattern: string, size: number, used: Map<string, number>, often: number, rng: Rng): string | null {
  const slots = slotsOf(pattern, size);
  const crossing = slots.map((slot, n) => slot.cells.map((cell, at) => {
    const other = slots.findIndex((one, k) => k !== n && one.cells.includes(cell));
    return { at, other, there: slots[other]!.cells.indexOf(cell) };
  }));
  const chosen: (string | null)[] = slots.map(() => null);
  let tries = 0;
  const step = (open: Uint32Array[]): boolean => {
    let next = -1;
    let least = Infinity;
    for (let n = 0; n < slots.length; n++) {
      if (chosen[n]) continue;
      const left = count(open[n]!);
      if (!left) return false;
      if (left < least) [next, least] = [n, left];
    }
    if (next < 0) return true;
    const list = words.get(slots[next]!.cells.length)!;
    const able = bitsIn(open[next]!).map((n) => ({ word: list[n]!, cost: (used.get(list[n]!) ?? 0) * 3 + rng.below(6) })).filter(({ word }) => !chosen.includes(word) && (used.get(word) ?? 0) < often);
    able.sort((a, b) => a.cost - b.cost);
    for (const { word } of able.slice(0, 40)) {
      if (++tries > PATIENCE) return false;
      chosen[next] = word;
      const after = [...open];
      let good = true;
      for (const { at, other, there } of crossing[next]!) {
        if (chosen[other]) continue;
        const has = having.get(slots[other]!.cells.length)![there]![word.charCodeAt(at) - 97]!;
        const was = after[other]!;
        const left = new Uint32Array(was.length);
        let any = 0;
        for (let n = 0; n < was.length; n++) any |= left[n] = was[n]! & has[n]!;
        after[other] = left;
        if (!any) {
          good = false;
          break;
        }
      }
      if (good && step(after)) return true;
      chosen[next] = null;
    }
    return false;
  };
  if (!step(slots.map((slot) => every(slot.cells.length)))) return null;
  const cells = [...pattern];
  slots.forEach((slot, n) => slot.cells.forEach((cell, at) => (cells[cell] = chosen[n]![at]!)));
  return cells.join('');
}

/** Words that say the same thing twice, such as "farm" and "farmer". */
const kin = (a: string, b: string): boolean => a !== b && (a.startsWith(b) || b.startsWith(a)) && Math.abs(a.length - b.length) <= 2;
const said = (word: string): Set<string> => new Set(CLUES[word]!.join(' ').toLowerCase().split(/[^a-z]+/));
function fair(list: string[]): boolean {
  return list.every((word) => {
    const clue = said(word);
    return list.every((other) => other === word || (!kin(word, other) && !clue.has(other) && !clue.has(`${other}s`)));
  });
}

// ---------- the making ----------

const out: Record<number, string[]> = {};
for (const [name, { grids, black, often, keen }] of Object.entries(WANTED)) {
  const size = Number(name);
  const rng = rngOver(seededBy(`mini crossword ${size}`));
  const patterns = patternsOf(size, black).map((pattern) => ({ pattern, made: 0, missed: 0 }));
  const used = new Map<string, number>();
  const kept: { grid: string; words: string[] }[] = [];
  while (kept.length < grids) {
    // The patterns take turns. One that never fills is soon left alone.
    const open = rng.shuffle(patterns.filter(({ made, missed }) => missed < GIVE_UP + made * keen && made < grids / 4));
    if (!open.length) break;
    const one = open.reduce((best, each) => (each.made < best.made ? each : best));
    const grid = fill(one.pattern, size, used, often, rng);
    one.missed++;
    if (!grid) continue;
    const list = slotsOf(grid, size).map(({ cells }) => cells.map((cell) => grid[cell]).join(''));
    if (!fair(list) || kept.some((other) => other.words.filter((word) => list.includes(word)).length > SHARED)) continue;
    one.made++;
    one.missed = 0;
    for (const word of list) used.set(word, (used.get(word) ?? 0) + 1);
    kept.push({ grid, words: list });
  }
  console.log(`${size} × ${size}: ${kept.length} grids from ${patterns.filter((one) => one.made).length} of ${patterns.length} patterns, ${used.size} words, the longest used ${Math.max(...used.values())} times`);
  out[size] = kept.map(({ grid }) => grid);
}
writeFileSync(new URL('./grids.ts', import.meta.url), `// Made by make.ts: do not edit. Each grid row by row, with # for a black square.
export const GRIDS: Readonly<Record<number, string>> = {
${Object.entries(out).map(([size, grids]) => `  ${size}: '${grids.join(' ')}',`).join('\n')}
};
`);
