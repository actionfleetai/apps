// Writes the word data in data/ from two public lists:
//
//   node kit/words/make.mjs            writes them
//   node kit/words/make.mjs --stars    prints what each word* in block.ts takes
//
// ENABLE says which words are valid, and SCOWL which of them are common. more.ts
// puts right what the two lack, block.ts says which words are left out, and
// forms.ts which are only a form of another. The lists are kept in a cache outside the repository; WORDS_CACHE names another
// folder for it.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { isBlocked, isPoor, isUnfit, STARS } from './block.ts';
import { COMPARES, NO_VERBS, STANDS, stemsOf, VERBS } from './forms.ts';
import { MORE, wordsOf } from './more.ts';
import { DIGITS, MARKS, MIDDLE, NEAR } from './pack.ts';

const HERE = import.meta.dirname;
const CACHE = process.env.WORDS_CACHE ?? path.join(homedir(), '.cache', 'classics-words');
const SOURCES = {
  enable: { url: 'https://raw.githubusercontent.com/dolph/dictionary/master/enable1.txt', sha256: '3f16130220645692ed49c7134e24a18504c2ca55b3c012f7290e3e77c63b1a89' },
  scowl: { url: 'https://registry.npmjs.org/wordlist-english/-/wordlist-english-1.2.1.tgz', sha256: '478eb732b831172d8212d26628fab33df08585b821fcfffa871760e060c76432' },
};

async function source(name) {
  const { url, sha256 } = SOURCES[name];
  const file = path.join(CACHE, path.basename(url));
  let bytes = await readFile(file).catch(() => null);
  if (!bytes) {
    const answer = await fetch(url);
    if (!answer.ok) throw new Error(`${url}: ${answer.status}`);
    bytes = Buffer.from(await answer.arrayBuffer());
    await mkdir(CACHE, { recursive: true });
    await writeFile(file, bytes);
  }
  // Another list would quietly change every puzzle of the day.
  const found = createHash('sha256').update(bytes).digest('hex');
  if (found !== sha256) throw new Error(`${file} is not the list this was written for: ${found}`);
  return bytes;
}

/** The files in a .tgz, by name. */
function untar(bytes) {
  const tar = gunzipSync(bytes);
  const files = new Map();
  for (let at = 0; tar[at]; ) {
    const field = (from, to) => tar.toString('latin1', at + from, at + to).replace(/\0.*$/s, '').trim();
    const size = parseInt(field(124, 136), 8);
    files.set(field(0, 100), tar.subarray(at + 512, at + 512 + size));
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return files;
}

// --- Packing ----------------------------------------------------------------

/**
 * Words as a graph in which equal endings are kept once. A node is written
 * after the nodes it leads to, so the way to one is a distance back. For each
 * letter that can follow: the letter, and whether a word ends there; then the
 * distance, and whether it is the node's last letter.
 */
function packGraph(words) {
  const nodes = [[]];
  const known = new Map([['', 0]]);
  // `from` to `to` are the words that share their first `depth` letters.
  const add = (from, to, depth) => {
    const steps = [];
    for (let at = words[from].length === depth ? from + 1 : from; at < to; ) {
      const letter = words[at].charCodeAt(depth);
      let end = at + 1;
      while (end < to && words[end].charCodeAt(depth) === letter) end++;
      steps.push({ letter: letter - 97, ends: words[at].length === depth + 1 ? 1 : 0, node: add(at, end, depth + 1) });
      at = end;
    }
    const key = steps.map((step) => `${step.letter},${step.ends},${step.node}`).join(' ');
    if (!known.has(key)) known.set(key, nodes.push(steps) - 1);
    return known.get(key);
  };
  add(0, words.length, 0);
  let text = '';
  nodes.forEach((steps, at) => {
    steps.forEach(({ letter, ends, node }, n) => {
      const back = node === 0 ? 0 : at - node;
      const last = n === steps.length - 1 ? 1 : 0;
      const digits = [letter + 26 * ends];
      if (back < NEAR) digits.push(2 * back + last);
      else if (back < NEAR + MIDDLE * 91) digits.push(2 * (NEAR + Math.floor((back - NEAR) / 91)) + last, (back - NEAR) % 91);
      else digits.push(2 * (NEAR + MIDDLE + Math.floor(back / 8281)) + last, Math.floor(back / 91) % 91, back % 91);
      text += digits.map((digit) => DIGITS[digit]).join('');
    });
  });
  return { text, nodes: nodes.length, steps: nodes.reduce((sum, steps) => sum + steps.length, 0) };
}

/** Words of one length: a mark, then the letters that differ from the word before. */
function packList(words, kindOf = () => 0) {
  let before = '';
  let text = '';
  for (const word of [...words].sort()) {
    let same = 0;
    while (same < before.length && word[same] === before[same]) same++;
    text += MARKS[10 * kindOf(word) + same] + word.slice(same);
    before = word;
  }
  return text;
}

// --- Choosing ---------------------------------------------------------------

const scowl = untar(await source('scowl'));
const scowlOf = (kind, size) => JSON.parse(scowl.get(`package/${kind}-words-${size}.json`).toString());
const enable = (await source('enable')).toString('latin1').split(/\s+/);
// ENABLE is American. "Favourite" and "realise" are not wrong.
const british = [10, 20, 35, 40, 50].flatMap((size) => scowlOf('british', size));
const more = Object.values(MORE).flatMap(wordsOf);
const sources = [...new Set([...enable, ...more, ...british])].filter((word) => /^[a-z]{2,15}$/.test(word)).sort();
const isValid = new Set(sources.filter((word) => !isBlocked(word)));
const valid = [...isValid];

/**
 * How common a word is: 1 is the commonest. This has the unfit words too, and
 * those of any length, or their forms would pass for words of their own.
 */
const levels = new Map();
/** British spellings: common, but not to be guessed by those who write "color". */
const spellings = new Set();
for (const [n, size] of [10, 20, 35].entries()) {
  for (const word of [...scowlOf('english', size), ...scowlOf('american', size)]) if (!levels.has(word)) levels.set(word, n + 1);
}
for (const [n, size] of [10, 20, 35].entries()) {
  for (const word of scowlOf('british', size)) {
    if (levels.has(word)) continue;
    levels.set(word, n + 1);
    spellings.add(word);
  }
}
const known = new Set([...levels.keys(), ...more]);

const stemsKnown = (word) => stemsOf(word).filter((stem) => known.has(stem));
/** Bigg-er only beside bigg-est: a runner is a word of its own. */
const isCompared = (word) =>
  (word.endsWith('er') && isValid.has(`${word.slice(0, -2)}est`)) || (word.endsWith('est') && isValid.has(`${word.slice(0, -3)}er`));
/** Plurals, past tenses and the like of another common word. They are poor things to guess. */
const isForm = (word) => !STANDS.has(word) && (!/(er|est)$/.test(word) || isCompared(word)) && stemsKnown(word).length > 0;
/** Forms that nobody says: "rubiest", "snailing". */
const isFreak = (word) =>
  isForm(word) &&
  ((isCompared(word) && !stemsKnown(word).some((stem) => COMPARES.has(stem))) ||
    (/(ed|ing)$/.test(word) && !VERBS.has(word) && stemsKnown(word).every((stem) => NO_VERBS.has(stem))));

const moved = new Set();
for (const level of [1, 2, 3]) {
  for (const word of wordsOf(MORE[level])) {
    levels.set(word, level);
    moved.add(word);
    spellings.delete(word);
  }
}
// "Ferries" goes where "ferry" went.
for (const word of levels.keys()) {
  const from = moved.has(word) || !isForm(word) ? undefined : stemsOf(word).find((stem) => moved.has(stem));
  if (from) levels.set(word, levels.get(from));
}

/** Every common word, with its level. */
const common = new Map([...levels].filter(([word]) => word.length <= 10 && isValid.has(word) && !isUnfit(word) && !isFreak(word)));
const isAnswer = (word) => common.has(word) && !spellings.has(word) && !isForm(word) && !isPoor(word);

if (process.argv.includes('--stars')) {
  for (const [list, stems] of Object.entries(STARS)) {
    for (const stem of stems) {
      // An unfit word stays valid, so only the common ones matter.
      const taken = sources.filter((word) => word.startsWith(stem) && (list === 'never' ? isBlocked(word) : known.has(word) && isUnfit(word)));
      console.log(`${list} ${stem}*: ${taken.join(' ') || '-'}`);
    }
  }
  process.exit();
}

// --- Writing ----------------------------------------------------------------

async function write(name, about, code) {
  const text = `// Made by make.mjs: do not edit. ${about}\n${code}`;
  await writeFile(path.join(HERE, 'data', name), text);
  console.log(`${name.padEnd(16)} ${(text.length / 1024).toFixed(1).padStart(6)} KB`);
}

for (const [file, name, longest] of [['valid.ts', 'VALID', 15], ['valid-short.ts', 'VALID_SHORT', 8]]) {
  const words = valid.filter((word) => word.length <= longest);
  const { text, nodes, steps } = packGraph(words);
  await write(file, `${words.length} words of 2 to ${longest} letters.`, `export const ${name} = { nodes: ${nodes}, steps: ${steps}, text: "${text}" };\n`);
}

const byLength = [];
for (let length = 2; length <= 10; length++) {
  const words = [...common.keys()].filter((word) => word.length === length);
  byLength.push(`  ${length}: "${packList(words, (word) => 2 * common.get(word) - (isAnswer(word) ? 2 : 1))}",`);
}
await write('common.ts', `${common.size} words, by length. The kinds are: the answers at level 1, the others at level 1, and so for levels 2 and 3.`, `export const COMMON: Readonly<Record<number, string>> = {\n${byLength.join('\n')}\n};\n`);

const allFives = valid.filter((word) => word.length === 5);
const fives = allFives.filter(isAnswer);
await write(
  'five.ts',
  `All ${allFives.length} valid words of five letters. The kinds are: not an answer, then the ${fives.length} answers at levels 1 to 3.`,
  `export const FIVE =\n  "${packList(allFives, (word) => (isAnswer(word) ? common.get(word) : 0))}";\n`,
);
