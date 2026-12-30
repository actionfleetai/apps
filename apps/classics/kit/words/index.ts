// Words for the word games. A game bundles only the data behind what it
// imports from here. Everything unpacks when it is first asked for.
//
//   dictionary()          every valid word of 2 to 15 letters      355 KB
//   shortDictionary()     every valid word of 2 to 8 letters       185 KB
//   commonWords(n)        common words of 2 to 10 letters          160 KB
//   answerWords(n)        those of them that are good to guess     the same
//   fiveAnswers()         answers and valid words of five letters   25 KB
//   CATEGORIES            words about one thing, for hangman        30 KB
//   QUOTES                proverbs and lines, for cryptograms       30 KB
//   CLUES                 words with clues, for crosswords         235 KB
//
// block.ts says what is left out, more.ts what is added to the public lists, and
// make.mjs makes the data.
export { dictionary, shortDictionary, wordsFrom, type Dictionary, type WordNode } from './dictionary.ts';
export { answerWords, commonness, commonWords, type Level } from './common.ts';
export { fiveAnswers, isFive } from './five.ts';
export { CATEGORIES, wordsIn, type Category } from './content/categories.ts';
export { QUOTES, type Quote } from './content/quotes.ts';
export { CLUES } from './content/clues.ts';
