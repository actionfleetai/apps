import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { build } from 'esbuild';
import { isBlocked, isPoor, isUnfit } from './block.ts';
import * as words from './index.ts';
import { answerWords, CATEGORIES, CLUES, commonness, commonWords, dictionary, fiveAnswers, isFive, QUOTES, shortDictionary, wordsFrom, wordsIn, type Dictionary, type WordNode } from './index.ts';
import { MORE, wordsOf } from './more.ts';

const timed = <T>(name: string, work: () => T): T => {
  const start = performance.now();
  const result = work();
  const ms = performance.now() - start;
  assert.ok(ms < 150, `${name} took ${Math.round(ms)} ms`);
  return result;
};
/** Every word, found by walking. */
function all(book: Dictionary): string[] {
  const found: string[] = [];
  const walk = (node: WordNode, word: string) => {
    if (book.ends(node)) found.push(word);
    for (let letter = 0; letter < 26; letter++) {
      const next = book.next(node, letter);
      if (next) walk(next, word + String.fromCharCode(97 + letter));
    }
  };
  walk(book.root, '');
  return found;
}

test('each set loads quickly', () => {
  timed('dictionary', dictionary);
  timed('shortDictionary', shortDictionary);
  timed('commonWords', () => {
    for (let length = 2; length <= 10; length++) commonWords(length);
  });
  timed('commonness', () => {
    for (let length = 2; length <= 10; length++) commonness('a'.repeat(length));
  });
  timed('fiveAnswers', () => [fiveAnswers(), isFive('zebra')]);
});

test('the dictionary knows words', () => {
  const book = dictionary();
  for (const word of ['aa', 'cat', 'qi', 'zebra', 'quiz', 'color', 'favourite', 'rhythm', 'zyzzyva', 'email', 'crossword', 'extraordinarily', 'CAT', 'swivel', 'cockpit', 'peacock', 'assess', 'analog', 'sextant', 'spice', 'titan']) assert.equal(book.isWord(word), true, word);
  for (const word of 'tech zen ew meh woah dino bling ramen chai panini churro smores treehouse nightlight gumball papercut wetsuit zipline daycare touchscreen popup wannabe hijab malware admin tweens'.split(' ')) assert.equal(book.isWord(word), true, word);
  for (const word of ['', 'a', 'x', 'catt', 'xyzzy', 'zebr', 'qwerta', 'cat ', 'c-t', 'ca\u0301t', '@at', 'cats2', 'uncharacteristically']) assert.equal(book.isWord(word), false, word);
});

test('prefixes, and walking', () => {
  const book = dictionary();
  for (const text of ['', 'q', 'qu', 'quiz', 'zyzzyv', 'crosswor', 'STR']) assert.equal(book.isPrefix(text), true, text);
  for (const text of ['qx', 'zzzz', 'quizq', 'bq', '1', 'cat!']) assert.equal(book.isPrefix(text), false, text);
  let node = book.root;
  for (const letter of 'cat') {
    const n = letter.charCodeAt(0) - 97;
    assert.ok(book.letters(node) & (1 << n));
    assert.equal(book.ends(node), false);
    node = book.next(node, n);
  }
  assert.equal(book.ends(node), true);
  assert.equal(book.next(node, 25), 0, 'catz');
  assert.equal(book.next(0, 0), 0, 'nothing follows nowhere');
});

test('the two dictionaries agree, and have no blocked word', () => {
  const book = all(dictionary());
  assert.equal(book.length, 169562);
  assert.deepEqual(all(shortDictionary()), book.filter((word) => word.length <= 8));
  assert.deepEqual(book.filter(isBlocked), []);
  // Not in the public lists either, but a grid can spell them by chance.
  assert.ok(['clit', 'fuk', 'milf', 'pube', 'wank'].every(isBlocked));
  assert.ok(book.every((word) => word.length >= 2 && word.length <= 15 && dictionary().isWord(word)));
  assert.ok(book.every((word) => word.length !== 5 || isFive(word)));
  assert.equal(isFive('zzzzz'), false);
});

test('words from a rack', () => {
  assert.deepEqual(wordsFrom('tca', dictionary(), 3), ['act', 'cat']);
  assert.ok(wordsFrom('ca?', shortDictionary(), 3).includes('cab'));
  assert.ok(wordsFrom('quizzes', dictionary()).includes('quizzes'));
});

test('common words are valid, fit, and in order', () => {
  for (let length = 2; length <= 10; length++) {
    const some = commonWords(length);
    const book = dictionary();
    assert.equal(new Set(some).size, some.length);
    assert.deepEqual(some.filter((word) => word.length !== length || !book.isWord(word) || isUnfit(word)), []);
    assert.deepEqual(commonWords(length, 1), some.slice(0, commonWords(length, 1).length));
    assert.ok(answerWords(length).every((word) => some.includes(word)));
  }
  assert.deepEqual(commonWords(11), []);
  assert.deepEqual(['house', 'walrus', 'meerkat', 'aah', 'xyzzy'].map(commonness), [1, 2, 3, 0, 0]);
  for (const word of 'laptop website app internet emails grey colour favourite pyjamas ninja'.split(' ')) assert.ok(commonness(word), word);
});

test('the levels are true', () => {
  const at = (level: number, words: string) => assert.deepEqual(words.trim().split(/\s+/).filter((word) => commonness(word) !== level), [], `level ${level}`);
  at(1, `
    apple baby ball banana bath bear bed bird birthday boat book bread breakfast brother butter cake cat cheese chicken cow daughter
    doctor dog dream duck egg elephant fish flower garden horse kitchen lion lunch milk monkey moon mother orange pencil rabbit
    rain school sheep shoe sister snow spoon star sugar summer table teacher tiger tree water window winter`);
  // Words of the office, the computer and the study, which the lists behind these data think are everyday words.
  at(3, `
    algorithm alias causal concur cursor ditto empirical extant feasible fiscal glean harrow heuristic integer invoke
    iterate kernel lexical linear matrix parity parse printout protocol redundant semantic stringent subset suffice syntax
    tacit vector verbose`);
});

test('nobody says these', () => {
  for (const word of `
    numbest rubiest rubier sourest tannest bluffest swellest trimmest barbered leftest lefter punkest purpler wronger wryest medias
    phonying voodooed snailing cindered busheled anybodies alibied`.trim().split(/\s+/)) assert.equal(commonness(word), 0, word);
  for (const word of 'bigger tallest happier sleepiest narrower bearded trucking dreamed'.split(' ')) assert.ok(commonness(word), word);
});

test('no wildcard takes an innocent word', () => {
  for (const word of 'buckram spermaceti tit tits titter liquorice subscription savage knacker'.split(' ')) if (word !== 'tits') assert.ok(dictionary().isWord(word), word);
  for (const word of 'gestapo nazi'.split(' ')) assert.ok(!dictionary().isWord(word), word);
  for (const word of 'titter liquorice'.split(' ')) assert.ok(commonness(word), word);
  for (const word of 'tit knacker paddy geld gelding sods sodding humping humped savages inbred'.split(' ')) assert.equal(commonness(word), 0, word);
});

test('no word is in more.ts twice', () => {
  const said = new Map<string, number>();
  for (const level of [0, 1, 2, 3] as const) for (const word of wordsOf(MORE[level])) {
    assert.ok(!said.has(word), `${word} at ${said.get(word)} and ${level}`);
    said.set(word, level);
  }
});

test('answers are fit to guess', () => {
  const answers = new Set([2, 3, 4, 5, 6, 7, 8, 9, 10].flatMap((length) => answerWords(length, 3)));
  for (const word of 'princess teeth geese dressing runner'.split(' ')) assert.ok(answers.has(word), word);
  for (const word of 'dogs walked bigger hes cant favourite colour thorougher stealthier unkindlier'.split(' ')) assert.ok(!answers.has(word), word);
  // One spelling of each, and no learned plural.
  for (const pair of 'flyer/flier adviser/advisor analog/analogue disk/disc jibe/gibe thrash/thresh bobsled/bobsleigh dialogue/dialog doughnut/donut'.split(' ')) {
    const [stays, goes] = pair.split('/') as [string, string];
    assert.deepEqual([answers.has(stays), answers.has(goes)], [true, false], pair);
  }
  for (const word of 'styes chilies indices vertices matrices appendices curricula spectra strata genera optima criteria phenomena stimuli cacti woodlice'.split(' ')) assert.ok(!answers.has(word), word);
  for (const word of 'cuppa dunno gimme gonna gotcha kinda sorta wanna merch skort'.split(' ')) assert.ok(!answers.has(word), word);
  // These only look like a form of an unfit word.
  const looks = 'assess brass butter canter clothes clothing hover luster mass modest peer pending physics ranger shatter titter tweed';
  const stems = (word: string) =>
    ['s', 'es', 'ed', 'ing', 'er', 'est']
      .filter((ending) => word.endsWith(ending))
      .map((ending) => word.slice(0, -ending.length))
      .flatMap((stem) => [stem, `${stem}e`, stem.replace(/i$/, 'y'), stem.replace(/(.)\1$/, '$1')])
      .filter((stem) => stem.length > 1 && stem !== word);
  assert.deepEqual([...answers].filter((word) => stems(word).some(isUnfit)).sort(), looks.split(' '));
});

test('answers of five letters', () => {
  assert.deepEqual(answerWords(5), fiveAnswers());
  for (const level of [1, 2, 3] as const) assert.deepEqual(answerWords(5, level), fiveAnswers(level));
  assert.ok(fiveAnswers(1).length > 500 && fiveAnswers().length > 1000, `${fiveAnswers(1).length} ${fiveAnswers().length}`);
  const answers = fiveAnswers(3);
  assert.equal(new Set(answers).size, answers.length);
  assert.deepEqual(answers.filter((word) => !/^[a-z]{5}$/.test(word) || !isFive(word) || isUnfit(word) || isPoor(word)), []);
  // The one word that only looks like a plural.
  assert.deepEqual(answers.filter((word) => /[^s]s$/.test(word) && dictionary().isWord(word.slice(0, -1))).sort(), ['chaos']);
});

test('categories', () => {
  assert.ok(CATEGORIES.length >= 24);
  assert.equal(new Set(CATEGORIES.map(({ id }) => id)).size, CATEGORIES.length);
  for (const category of CATEGORIES) {
    const list = wordsIn(category);
    assert.ok(list.length >= 40, `${category.id}: ${list.length}`);
    assert.deepEqual(list, [...new Set(list)].sort(), category.id);
    assert.deepEqual(wordsIn(category, 5), list.filter((word) => word.length >= 5));
    assert.ok(wordsIn(category, 5).length > 40, category.id);
    assert.deepEqual(list.filter((word) => !/^[a-z]{3,14}$/.test(word) || !dictionary().isWord(word) || isUnfit(word)), [], category.id);
  }
});

test('a category has nothing twice', () => {
  // Two spellings of one word come out the same: plough and plow, timpani and tympani.
  const spelled = (word: string) =>
    word
      .replace(/ough/, 'ow')
      .replace(/ou/, 'u')
      .replace(/re$/, 'er')
      .replace(/ph/, 'f')
      .replace(/rh/, 'r')
      .replace(/[ao]e/, 'e')
      .replace(/y/g, 'i')
      .replace(/z/g, 's')
      .replace(/(.)\1/g, '$1');
  const pairs = ['bosun boatswain', 'donut doughnut', 'pajamas pyjamas', 'grey gray', 'ax axe', 'mom mum', 'aluminum aluminium', 'airplane aeroplane', 'ladybug ladybird', 'beet beetroot'];
  for (const category of CATEGORIES) {
    const list = wordsIn(category);
    const has = new Set(list);
    assert.equal(new Set(list.map(spelled)).size, list.length, `${category.id}: ${list.filter((word, at) => list.findIndex((other) => spelled(other) === spelled(word)) !== at)}`);
    assert.deepEqual(pairs.filter((pair) => pair.split(' ').every((word) => has.has(word))), [], category.id);
    const plurals = (word: string) => [`${word}s`, `${word}es`, word.replace(/y$/, 'ies'), word.replace(/fe?$/, 'ves')].filter((plural) => plural !== word);
    assert.deepEqual(list.filter((word) => plurals(word).some((plural) => has.has(plural))), [], category.id);
  }
  // The lists keep to words that Britain and America share.
  const all = new Set(CATEGORIES.flatMap((category) => wordsIn(category)));
  for (const word of 'lorry motorway letterbox dungarees arugula rutabaga broiler streetcar plow plough jeweler pajamas pyjamas color colour theater theatre'.split(' ')) assert.ok(!all.has(word), word);
  const animals = wordsIn(CATEGORIES.find(({ id }) => id === 'animals')!);
  for (const word of 'dog cat monkey rat snake lizard crocodile tortoise kitten puppy'.split(' ')) assert.ok(animals.includes(word), word);
});

test('quotations', () => {
  assert.ok(QUOTES.length >= 150);
  assert.equal(new Set(QUOTES.map(({ text }) => text)).size, QUOTES.length);
  for (const { text, by } of QUOTES) {
    assert.ok(text.length >= 40 && text.length <= 160, text);
    assert.match(text, /^[ -~]+$/);
    assert.ok(by);
    assert.ok(!text.toLowerCase().split(/[^a-z]+/).some(isBlocked), text);
  }
});

test('clues', () => {
  const list = Object.entries(CLUES);
  for (const [length, least] of [[3, 400], [4, 1000], [5, 1100], [6, 500], [7, 600]] as const) assert.ok(list.filter(([word]) => word.length === length).length > least, `${length} letters`);
  assert.deepEqual(list.map(([word]) => word).filter((word) => !/^[a-z]{3,7}$/.test(word) || !dictionary().isWord(word) || isUnfit(word)), []);
  assert.deepEqual([3, 4, 5].flatMap((length) => answerWords(length, 1)).filter((word) => !CLUES[word]), ['turf']);
  const said = new Map<string, string>();
  for (const [word, clues] of list) {
    assert.equal(clues.length, 2, word);
    for (const clue of clues) {
      assert.ok(clue.length >= 2 && clue.length <= 48, clue);
      assert.match(clue, /^[ -~]+$/);
      assert.ok(!clue.toLowerCase().split(/[^a-z]+/).some(isBlocked), clue);
      const own = (part: string) => part === word || (word.length > 3 && part.startsWith(word));
      assert.ok(!clue.toLowerCase().split(/[^a-z]+/).some(own), `${word}: ${clue}`);
      const plain = clue.toLowerCase().replace(/[^a-z0-9_]+/g, ' ').trim();
      assert.ok(!said.has(plain), `${word} and ${said.get(plain)}: ${clue}`);
      said.set(plain, word);
    }
  }
});

test('no two words of one length have clues that say the same', () => {
  // Words that change nothing: "Small stream" and "Little stream" are one clue.
  const empty = new Set(
    `a an the of in on at to for or and with is are be it its as you your one some by from that this what who which where when can does do has
    have small little tiny big large great long short thin light very up down out off for example perhaps often maybe usually kind sort`.split(/\s+/),
  );
  const core = (clue: string): string[] => {
    // A gap to fill is a sentence, and every word of it counts.
    if (clue.includes('___')) return [clue];
    const parts = clue.toLowerCase().replace(/'s\b/g, '').split(/[^a-z0-9]+/).filter(Boolean);
    const full = parts.filter((part) => !empty.has(part));
    return [...new Set(full.length ? full : parts)];
  };
  const byLength = new Map<number, { word: string; clue: string; parts: Set<string> }[]>();
  for (const [word, clues] of Object.entries(CLUES)) for (const clue of clues) byLength.set(word.length, [...(byLength.get(word.length) ?? []), { word, clue, parts: new Set(core(clue)) }]);
  const twins: string[] = [];
  // A clue inside a longer one points to both words: "Bed cover" and "Patchwork bed cover".
  for (const list of byLength.values()) for (const one of list) for (const two of list) {
    if (one.word === two.word || one.parts.size > two.parts.size || (one.parts.size === 1 && two.parts.size > 1)) continue;
    if ([...one.parts].every((part) => two.parts.has(part))) twins.push(`${one.word} "${one.clue}", ${two.word} "${two.clue}"`);
  }
  assert.deepEqual(twins, []);
});

test('sizes, and a game bundles only what it uses', async () => {
  const kb = (file: string) => readFileSync(new URL(`data/${file}.ts`, import.meta.url)).length / 1024;
  assert.ok(kb('valid') < 400 && kb('valid-short') < 200 && kb('common') < 170 && kb('five') < 30);
  const bundle = async (code: string) => {
    const { outputFiles } = await build({ stdin: { contents: code, resolveDir: import.meta.dirname, loader: 'ts' }, bundle: true, minify: true, write: false, format: 'iife' });
    return outputFiles[0]!.contents.length / 1024;
  };
  const uses = (names: string) => bundle(`import { ${names} } from './index.ts'; globalThis.used = [${names}];`);
  assert.ok((await uses('isFive')) < 30);
  assert.ok((await uses('commonness')) < 170);
  assert.ok((await uses('shortDictionary')) < 200);
  assert.ok((await uses('QUOTES')) < 60);
  assert.ok((await uses(Object.keys(words).join(', '))) < 1100);
});
