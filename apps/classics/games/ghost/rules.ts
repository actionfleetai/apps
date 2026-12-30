// Ghost: letters make a string that must always be on its way to a word, and
// nobody wants to be the one who gets there.
import { choice, defineGame, flag, refuse, type Values } from '../../kit/rules/index.ts';
import { think } from './bot.ts';
import { begins, isOut, nextOf, SPELLS } from './seats.ts';
import { isIn, LONGEST, wordFor } from './words.ts';

const options = {
  shortest: choice('Words count from', [[3, '3 letters'], [4, '4 letters'], [5, '5 letters']], 4, 'Shorter words are harmless: play goes on through them.'),
  front: flag('In front too', false, 'A letter may go before the others as well as after them, and a challenge asks for a word with the letters anywhere in it.'),
  lives: choice('Out after', [[5, 'G-H-O-S-T'], [3, 'B-O-O'], [1, 'One round']], 5, 'Each round you lose gives you a letter. With all of them you are a ghost, and out.'),
  words: choice('Words that end a round', [['full', 'All'], ['common', 'Common ones']], 'full', 'Common ones: a rare word does not end a round. It still answers a challenge.'),
};
export type O = Values<typeof options>;

/** Exactly one of: a letter, in front of the others or after them; a challenge; on to the next round. */
export interface Move {
  add?: string;
  front?: true;
  challenge?: true;
  go?: true;
}
/** How a round ended. */
export interface End {
  /** `word`: the loser finished one. `named`: the challenge was answered with one. `none`: there was none to name. */
  how: 'word' | 'named' | 'none';
  loser: number;
  /** The word that was finished or named, or ''. */
  word: string;
  /** The letters as they stood. */
  letters: string;
  /** Who challenged, or -1. */
  by: number;
}
export interface State {
  o: O;
  letters: string;
  /** How many of the letters were added in front, so that the page knows each one again when more go before it. */
  before: number;
  turn: number;
  /** Who added the last letter, and at which end. null before the first. */
  last: { seat: number; front: boolean } | null;
  /** Rounds lost, by seat. */
  lost: number[];
  round: number;
  /** The round is over, and its word is on the table. */
  told: boolean;
  /** How the last round ended, until the next one does. */
  end: End | null;
}

const alive = (state: State): number[] => state.lost.flatMap((_, seat) => (isOut(state, seat) ? [] : [seat]));
/** Every single letter begins a word, so one is not to be challenged. */
const mayChallenge = (state: State): boolean => state.letters.length > 1;
const finishes = (o: O, letters: string): boolean => letters.length >= o.shortest && isIn(o.words === 'full' ? 4 : 3, letters);

function legal(state: State): Move[] {
  if (state.told) return [{ go: true }];
  const moves: Move[] = [];
  if (state.letters.length < LONGEST) {
    for (const add of 'abcdefghijklmnopqrstuvwxyz') {
      moves.push({ add });
      if (state.o.front && state.letters) moves.push({ add, front: true });
    }
  }
  if (mayChallenge(state)) moves.push({ challenge: true });
  return moves;
}

const joined = (state: State, move: Move): string => (move.front ? move.add + state.letters : state.letters + move.add);

/** What this move ends the round with, or null if play goes on. */
function endOf(state: State, seat: number, move: Move): End | null {
  if (move.challenge) {
    const { letters } = state;
    const word = wordFor(letters, state.o.front, state.o.shortest);
    return { how: word ? 'named' : 'none', loser: word ? seat : state.last!.seat, word: word ?? '', letters, by: seat };
  }
  const letters = joined(state, move);
  return finishes(state.o, letters) ? { how: 'word', loser: seat, word: letters, letters, by: -1 } : null;
}

function next(state: State): void {
  state.turn = begins(state);
  state.round++;
  state.letters = '';
  state.before = 0;
  state.last = null;
  state.told = false;
}

export const game = defineGame<typeof options, State, Move>({
  options,
  seats: [2, 6],
  setup: (o, seats) => ({ o, letters: '', before: 0, turn: 0, last: null, lost: Array(seats).fill(0), round: 1, told: false, end: null }),
  // Once the word is read anyone may go on, also those who are out: they are still watching.
  turn: (state) => (state.told ? state.lost.map((_, seat) => seat) : [state.turn]),
  moves: legal,
  play(state, seat, move, ctx) {
    if (!move || typeof move !== 'object' || Object.keys(move).length !== ('front' in move && 'add' in move ? 2 : 1)) return refuse('move', 'Add a letter, or challenge.');
    if (state.told) {
      if (move.go !== true) return refuse('told', 'This round is over. Go on to the next.');
      next(state);
      return ctx.note('slide');
    }
    if (move.challenge === true) {
      if (!mayChallenge(state)) return refuse('early', 'Every letter begins some word. Challenge from two letters on.');
    } else {
      if (typeof move.add !== 'string' || !/^[a-z]$/.test(move.add)) return refuse('letter', 'Add one letter, or challenge.');
      if (state.letters.length >= LONGEST) return refuse('long', 'No word is longer than this. Challenge.');
      if (move.front !== undefined && (move.front !== true || !state.o.front || !state.letters)) return refuse('front', 'Letters go at the end.');
    }
    const end = endOf(state, seat, move);
    if (!move.challenge) {
      state.letters = joined(state, move);
      state.last = { seat, front: move.front === true };
      if (move.front) state.before++;
      ctx.note('place', { seat });
    }
    if (!end) {
      state.turn = nextOf(state, seat);
      return;
    }
    if (move.challenge) ctx.note('check', { seat });
    state.lost[end.loser]!++;
    state.end = end;
    state.told = true;
    ctx.note(isOut(state, end.loser) ? 'bust' : 'wrong', { seat: end.loser });
  },
  over(state) {
    const left = alive(state);
    if (left.length > 1) return null;
    const word = SPELLS[state.o.lives]!;
    const others = state.lost.length > 2 ? 'Everyone else' : 'The other side';
    return { winners: left, reason: word ? `${others} spelled ${word}` : `${others} lost a round` };
  },
  bot: (state, { level, rng }) => (state.told ? { go: true } : think(state.o, state.letters, alive(state).length, level, rng)),
  pace(state, seat) {
    // Whoever begins next goes on by itself, late enough to read the word; the others leave it to them.
    if (state.told) return seat === begins(state) ? 6000 : 60_000;
    return 1100 + 130 * Math.min(6, state.letters.length) + 90 * seat;
  },
  say(state, seat, move) {
    if (move.go) return '';
    const end = endOf(state, seat, move);
    if (move.challenge) return end!.word ? `Challenge: ${end!.word.toUpperCase()}` : `Challenge: no word`;
    return `${joined(state, move).toUpperCase()}${end ? ', a word' : ''}`;
  },
  undo: 'ask',
});
