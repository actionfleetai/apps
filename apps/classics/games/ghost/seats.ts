// Who is in and what they have collected. The page needs this too, so it is
// apart from the rules, which bring the dictionary along.
import type { State } from './rules.ts';

/** What a player collects, a letter for each round lost, by how many it takes. One round needs none. */
export const SPELLS: Record<number, string> = { 5: 'GHOST', 3: 'BOO', 1: '' };

export const isOut = (state: State, seat: number): boolean => state.lost[seat]! >= state.o.lives;

export function nextOf(state: State, seat: number): number {
  let next = seat;
  do next = (next + 1) % state.lost.length;
  while (isOut(state, next));
  return next;
}

/** Whoever lost begins the next round, or if that made them a ghost the player after them. To choose where it goes is a small help. */
export const begins = (state: State): number => (isOut(state, state.end!.loser) ? nextOf(state, state.end!.loser) : state.end!.loser);

/** What ended the round, in a line. Letters that only a word too short to count goes on from are not said to lead nowhere. */
export function headline({ o, end }: State): string {
  const [word, letters] = [end!.word.toUpperCase(), end!.letters.toUpperCase()];
  if (end!.how === 'word') return `${word} is a word`;
  if (word) return `${word} ${o.front ? `has ${letters} in it` : `begins with ${letters}`}`;
  const none = letters.length + 1 < o.shortest ? `No word of ${o.shortest} letters or more` : 'No word';
  return `${none} ${o.front ? `has ${letters} in it` : `goes on from ${letters}`}`;
}
